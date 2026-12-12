import {
  Capability,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  CACHE_CAPABILITY_ID,
  DataType,
  DEFAULT_CACHE_BODY,
  SignalType,
} from './constants.mts';
import {
  cacheBodySchema,
  deletePayloadSchema,
  deletedResultSchema,
  errorResultSchema,
  inspectPayloadSchema,
  inspectedResultSchema,
} from './schema.mts';
import type {
  CacheBody,
  DeletePayload,
  DeletedResult,
  ErrorResult,
  InspectPayload,
  InspectedResult,
} from './types.mts';

export abstract class BaseCache extends Capability<CacheBody> {
  public static readonly __ID__: string = CACHE_CAPABILITY_ID;
  public static readonly AIM: string =
    'Inspect and delete browser Cache Storage entries without creating empty caches';

  public static override disposition: Disposition<CacheBody> = {
    aim: {
      description: BaseCache.AIM,
      body: { ...DEFAULT_CACHE_BODY },
    },
    reactTo: [SignalType.INSPECT, SignalType.DELETE],
    inputs: [
      {
        signal: SignalType.INSPECT,
        type: DataType.INSPECT_PAYLOAD,
        schema: inspectPayloadSchema,
        handler: BaseCache.prototype.handleInspect as any,
        description: 'Inspect an existing named Cache Storage bucket and return its raw URL keys',
      },
      {
        signal: SignalType.DELETE,
        type: DataType.DELETE_PAYLOAD,
        schema: deletePayloadSchema,
        handler: BaseCache.prototype.handleDelete as any,
        description: 'Delete a named Cache Storage bucket',
      },
    ],
    outputs: [
      {
        signal: SignalType.INSPECTED,
        type: DataType.INSPECTED_RESULT,
        schema: inspectedResultSchema,
        description: 'Inspection result reporting cache existence, entry count, and raw URL keys',
      },
      {
        signal: SignalType.DELETED,
        type: DataType.DELETED_RESULT,
        schema: deletedResultSchema,
        description: 'Deletion result reporting whether the named cache existed and was deleted',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: errorResultSchema,
        description: 'Error raised during a Cache Storage inspect or delete operation',
      },
    ],
  };

  public constructor(id: string = BaseCache.__ID__) {
    super(id);
  }

  private handleInspect(signal: Signal): void {
    const raw = this.extractPayload(signal.value);
    const parsed = inspectPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      const cacheName = this.resolveCacheNameFromRaw(raw);
      this.commitPendingError('inspect', parsed.error.message, cacheName);
    } else {
      void this.executeInspect(parsed.data);
    }
  }

  private handleDelete(signal: Signal): void {
    const raw = this.extractPayload(signal.value);
    const parsed = deletePayloadSchema.safeParse(raw);
    if (!parsed.success) {
      const cacheName = this.resolveCacheNameFromRaw(raw);
      this.commitPendingError('delete', parsed.error.message, cacheName);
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

  protected buildClearedPendingSlotsPatch(): Partial<CacheBody> {
    const patch: Partial<CacheBody> = {
      pendingInspected: null,
      pendingDeleted: null,
      pendingError: null,
    };
    return patch;
  }

  protected commitPendingError(
    operation: 'inspect' | 'delete',
    message: string,
    cacheName?: string,
  ): void {
    const clearPatch = this.buildClearedPendingSlotsPatch();
    const timestamp = this.nextTimestamp();
    const errorPayload: ErrorResult = {
      ...(cacheName !== undefined ? { cacheName } : {}),
      operation,
      message,
      timestamp,
    };
    const patch: Partial<CacheBody> = {
      ...clearPatch,
      pendingError: errorPayload,
    };
    this.updateDisposition(patch);
  }

  private async executeInspect(payload: InspectPayload): Promise<void> {
    const clearPatch = this.buildClearedPendingSlotsPatch();
    let patch: Partial<CacheBody>;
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
          cacheName: payload.cacheName,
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
    let patch: Partial<CacheBody>;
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
          cacheName: payload.cacheName,
          operation: 'delete',
          message,
          timestamp,
        },
      };
    }
    this.updateDisposition(patch);
  }

  private resolveCacheNameFromRaw(raw: unknown): string | undefined {
    const record = raw !== null && typeof raw === 'object' ? (raw as { cacheName?: unknown }) : null;
    const candidate = record?.cacheName;
    let cacheName: string | undefined;
    if (typeof candidate === 'string' && candidate.length > 0) {
      cacheName = candidate;
    }
    return cacheName;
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

export { SignalType, DataType, DEFAULT_CACHE_BODY } from './constants.mts';
export { cacheBodySchema };
export * from './schema.mts';
export * from './types.mts';
