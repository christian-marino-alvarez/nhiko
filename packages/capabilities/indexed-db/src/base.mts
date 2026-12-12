import {
  Capability,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  DataType,
  DEFAULT_INDEXED_DB_BODY,
  INDEXED_DB_CAPABILITY_ID,
  SignalType,
} from './constants.mts';
import {
  deletePayloadSchema,
  deletedResultSchema,
  errorResultSchema,
  indexedDbBodySchema,
  inspectPayloadSchema,
  inspectedResultSchema,
} from './schema.mts';
import type {
  DeletePayload,
  DeletedResult,
  ErrorResult,
  IndexedDbBody,
  InspectPayload,
  InspectedResult,
} from './types.mts';

export abstract class BaseIndexedDb extends Capability<IndexedDbBody> {
  public static readonly __ID__: string = INDEXED_DB_CAPABILITY_ID;
  public static readonly AIM: string =
    'Inspect and delete browser IndexedDB databases without creating empty databases';

  public static override disposition: Disposition<IndexedDbBody> = {
    aim: {
      description: BaseIndexedDb.AIM,
      body: { ...DEFAULT_INDEXED_DB_BODY },
    },
    reactTo: [SignalType.INSPECT, SignalType.DELETE],
    inputs: [
      {
        signal: SignalType.INSPECT,
        type: DataType.INSPECT_PAYLOAD,
        schema: inspectPayloadSchema,
        handler: BaseIndexedDb.prototype.handleInspect as any,
        description: 'Inspect an existing IndexedDB database and count records per object store',
      },
      {
        signal: SignalType.DELETE,
        type: DataType.DELETE_PAYLOAD,
        schema: deletePayloadSchema,
        handler: BaseIndexedDb.prototype.handleDelete as any,
        description: 'Delete an IndexedDB database by name while handling blocked connections cleanly',
      },
    ],
    outputs: [
      {
        signal: SignalType.INSPECTED,
        type: DataType.INSPECTED_RESULT,
        schema: inspectedResultSchema,
        description: 'Inspection result reporting database existence and object store counts',
      },
      {
        signal: SignalType.DELETED,
        type: DataType.DELETED_RESULT,
        schema: deletedResultSchema,
        description: 'Deletion result reporting deleted or blocked status',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: errorResultSchema,
        description: 'Error raised during an IndexedDB inspect or delete operation',
      },
    ],
  };

  public constructor(id: string = BaseIndexedDb.__ID__) {
    super(id);
  }

  private handleInspect(signal: Signal): void {
    const raw = this.extractPayload(signal.value);
    const parsed = inspectPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      const dbName = this.resolveDbNameFromRaw(raw);
      this.commitPendingError('inspect', parsed.error.message, dbName);
    } else {
      void this.executeInspect(parsed.data);
    }
  }

  private handleDelete(signal: Signal): void {
    const raw = this.extractPayload(signal.value);
    const parsed = deletePayloadSchema.safeParse(raw);
    if (!parsed.success) {
      const dbName = this.resolveDbNameFromRaw(raw);
      this.commitPendingError('delete', parsed.error.message, dbName);
    } else {
      void this.executeDelete(parsed.data);
    }
  }

  protected abstract onInspect(payload: InspectPayload): Promise<InspectedResult>;

  protected abstract onDelete(payload: DeletePayload): Promise<DeletedResult>;

  protected nextTimestamp(): number {
    const timestamp = Date.now();
    return timestamp;
  }

  protected buildClearedPendingSlotsPatch(): Partial<IndexedDbBody> {
    const patch: Partial<IndexedDbBody> = {
      pendingInspected: null,
      pendingDeleted: null,
      pendingError: null,
    };
    return patch;
  }

  protected commitPendingError(
    operation: 'inspect' | 'delete',
    message: string,
    dbName?: string,
  ): void {
    const clearPatch = this.buildClearedPendingSlotsPatch();
    const timestamp = this.nextTimestamp();
    const errorPayload: ErrorResult = {
      ...(dbName !== undefined ? { dbName } : {}),
      operation,
      message,
      timestamp,
    };
    const patch: Partial<IndexedDbBody> = {
      ...clearPatch,
      pendingError: errorPayload,
    };
    this.updateDisposition(patch);
  }

  private async executeInspect(payload: InspectPayload): Promise<void> {
    const clearPatch = this.buildClearedPendingSlotsPatch();
    let patch: Partial<IndexedDbBody>;
    try {
      const result = await this.onInspect(payload);
      patch = {
        ...clearPatch,
        pendingInspected: result,
      };
    } catch (err: unknown) {
      const message = this.resolveErrorMessage(err);
      const timestamp = this.nextTimestamp();
      patch = {
        ...clearPatch,
        pendingError: {
          dbName: payload.dbName,
          operation: 'inspect',
          message,
          timestamp,
        },
      };
    }
    this.updateDisposition(patch);
  }

  private async executeDelete(payload: DeletePayload): Promise<void> {
    const clearPatch = this.buildClearedPendingSlotsPatch();
    let patch: Partial<IndexedDbBody>;
    try {
      const result = await this.onDelete(payload);
      patch = {
        ...clearPatch,
        pendingDeleted: result,
      };
    } catch (err: unknown) {
      const message = this.resolveErrorMessage(err);
      const timestamp = this.nextTimestamp();
      patch = {
        ...clearPatch,
        pendingError: {
          dbName: payload.dbName,
          operation: 'delete',
          message,
          timestamp,
        },
      };
    }
    this.updateDisposition(patch);
  }

  private resolveDbNameFromRaw(raw: unknown): string | undefined {
    const record = raw !== null && typeof raw === 'object' ? (raw as { dbName?: unknown }) : null;
    const candidate = record?.dbName;
    let dbName: string | undefined;
    if (typeof candidate === 'string' && candidate.length > 0) {
      dbName = candidate;
    }
    return dbName;
  }

  private resolveErrorMessage(err: unknown): string {
    const message = err instanceof Error ? err.message : String(err);
    return message;
  }

  @onDispositionPresent<InspectedResult>('pendingInspected')
  protected emitPendingInspected(payload: InspectedResult): void {
    this.pulse(SignalType.INSPECTED, payload);
  }

  @onDispositionPresent<DeletedResult>('pendingDeleted')
  protected emitPendingDeleted(payload: DeletedResult): void {
    this.pulse(SignalType.DELETED, payload);
  }

  @onDispositionPresent<ErrorResult>('pendingError')
  protected emitPendingError(payload: ErrorResult): void {
    this.pulse(SignalType.ERROR, payload);
  }
}

export { SignalType, DataType, DEFAULT_INDEXED_DB_BODY } from './constants.mts';
export { indexedDbBodySchema };
export * from './schema.mts';
export * from './types.mts';
