import { Capability, type Disposition, type Signal } from '@christian-marino-alvarez/uca-core';
import {
  STORAGE_CAPABILITY_ID,
  SignalType,
  DataType,
  DEFAULT_STORAGE_BODY,
} from './constants.mts';
import type {
  StorageBody,
  StorageGetPayload,
  StorageGotPayload,
  StorageSetPayload,
  StorageSetCompletedPayload,
  StorageRemovePayload,
  StorageRemovedPayload,
  StorageClearPayload,
  StorageClearedPayload,
  StorageChangedPayload,
  StorageErrorPayload,
  StorageChanges,
} from './types.mts';
import {
  bodySchema,
  getPayloadSchema,
  gotPayloadSchema,
  setPayloadSchema,
  setCompletedPayloadSchema,
  removePayloadSchema,
  removedPayloadSchema,
  clearPayloadSchema,
  clearedPayloadSchema,
  changedPayloadSchema,
  errorPayloadSchema,
} from './schema.mts';
import { storage } from './facade.mts';

interface StorageRuntime {
  unsubscribeStorageWatcher?: () => void;
  listening: boolean;
  onStorageChanged: (changes: StorageChanges) => void;
}

const STORAGE_RUNTIME = new WeakMap<BaseStorage, StorageRuntime>();

function getStorageRuntime(instance: BaseStorage, pulseChanged: (changes: StorageChanges) => void): StorageRuntime {
  let rt = STORAGE_RUNTIME.get(instance);
  if (!rt) {
    rt = {
      listening: false,
      onStorageChanged: pulseChanged,
    };
    STORAGE_RUNTIME.set(instance, rt);
  }
  return rt;
}

export abstract class BaseStorage extends Capability<StorageBody> {
  public static override disposition: Disposition<StorageBody> = {
    aim: {
      description:
        'Persistir y consultar datos en almacenamiento local con soporte reactivo y fachada unificada',
      body: DEFAULT_STORAGE_BODY,
    },
    reactTo: [
      SignalType.GET,
      SignalType.SET,
      SignalType.REMOVE,
      SignalType.CLEAR,
    ],
    inputs: [
      {
        signal: SignalType.GET,
        type: DataType.GET,
        schema: getPayloadSchema,
        handler: BaseStorage.prototype.handleGet as any,
        description: 'Obtener un valor o múltiples valores de almacenamiento local',
      },
      {
        signal: SignalType.SET,
        type: DataType.SET,
        schema: setPayloadSchema,
        handler: BaseStorage.prototype.handleSet as any,
        description: 'Guardar un valor o múltiples entradas en almacenamiento local',
      },
      {
        signal: SignalType.REMOVE,
        type: DataType.REMOVE,
        schema: removePayloadSchema,
        handler: BaseStorage.prototype.handleRemove as any,
        description: 'Eliminar una clave o conjunto de claves de almacenamiento local',
      },
      {
        signal: SignalType.CLEAR,
        type: DataType.CLEAR,
        schema: clearPayloadSchema,
        handler: BaseStorage.prototype.handleClear as any,
        description: 'Limpiar todo el contenido de almacenamiento local',
      },
    ],
    outputs: [
      {
        signal: SignalType.GOT,
        type: DataType.GOT,
        schema: gotPayloadSchema,
        description: 'Resultado de la lectura de almacenamiento local',
      },
      {
        signal: SignalType.SET_COMPLETED,
        type: DataType.SET_COMPLETED,
        schema: setCompletedPayloadSchema,
        description: 'Confirmación de persistencia completada en almacenamiento local',
      },
      {
        signal: SignalType.REMOVED,
        type: DataType.REMOVED,
        schema: removedPayloadSchema,
        description: 'Confirmación de eliminación de claves en almacenamiento local',
      },
      {
        signal: SignalType.CLEARED,
        type: DataType.CLEARED,
        schema: clearedPayloadSchema,
        description: 'Confirmación de vaciado total de almacenamiento local',
      },
      {
        signal: SignalType.CHANGED,
        type: DataType.CHANGED,
        schema: changedPayloadSchema,
        description: 'Notificación de cambio en clave o valor de almacenamiento local',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR,
        schema: errorPayloadSchema,
        description: 'Error durante una operación de almacenamiento local',
      },
    ],
  };

  public constructor(id: string = STORAGE_CAPABILITY_ID) {
    super(id);
  }

  private emitStorageChanged(changes: StorageChanges): void {
    const keys = Object.keys(changes);
    if (keys.length === 1) {
      const key = keys[0];
      const change = changes[key];
      this.pulse(SignalType.CHANGED, {
        key,
        oldValue: change.oldValue,
        newValue: change.newValue,
        changes,
        areaName: 'local',
      });
    } else if (keys.length > 1) {
      this.pulse(SignalType.CHANGED, {
        changes,
        areaName: 'local',
      });
    }
  }

  public start(): void {
    const rt = getStorageRuntime(this, (changes) => this.emitStorageChanged(changes));
    if (!rt.listening) {
      rt.unsubscribeStorageWatcher = storage.onChanged(rt.onStorageChanged);
      rt.listening = true;
    }
  }

  public stop(): void {
    const rt = STORAGE_RUNTIME.get(this);
    if (rt?.listening) {
      rt.unsubscribeStorageWatcher?.();
      rt.unsubscribeStorageWatcher = undefined;
      rt.listening = false;
    }
  }

  protected override onInnervated(): void {
    this.start();
  }

  protected override onDenervated(): void {
    this.stop();
  }

  public override denervate(): void {
    this.stop();
    super.denervate();
  }

  private resolveGetMode(payload: StorageGetPayload): 'all' | 'key' | 'keys' | 'none' {
    let mode: 'all' | 'key' | 'keys' | 'none' = 'none';
    if ('all' in payload && payload.all === true) {
      mode = 'all';
    }
    if (mode === 'none' && 'key' in payload && Boolean(payload.key)) {
      mode = 'key';
    }
    if (mode === 'none' && 'keys' in payload && Array.isArray(payload.keys)) {
      mode = 'keys';
    }
    return mode;
  }

  private async resolveGetSignalOutcome(
    payload: StorageGetPayload,
  ): Promise<{ signal: string; value: StorageGotPayload | StorageErrorPayload } | null> {
    let outcome: { signal: string; value: StorageGotPayload | StorageErrorPayload } | null = null;
    const mode = this.resolveGetMode(payload);
    const area = payload.area ?? 'local';
    try {
      switch (mode) {
        case 'all': {
          const entries = await storage.getAll(area);
          outcome = {
            signal: SignalType.GOT,
            value: { entries, all: true, area, timestamp: Date.now() },
          };
          break;
        }
        case 'key': {
          const key = (payload as { key: string }).key;
          const val = await storage.get(key);
          outcome = { signal: SignalType.GOT, value: { key, value: val } };
          break;
        }
        case 'keys': {
          const keys = (payload as { keys: readonly string[] }).keys;
          const entries = await storage.getMultiple(keys);
          outcome = { signal: SignalType.GOT, value: { entries } };
          break;
        }
        default: {
          break;
        }
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      outcome = { signal: SignalType.ERROR, value: { operation: 'get', message } };
    }
    return outcome;
  }

  private async resolveSetSignalOutcome(
    payload: StorageSetPayload,
  ): Promise<{ signal: string; value: StorageSetCompletedPayload | StorageErrorPayload } | null> {
    let outcome:
      | { signal: string; value: StorageSetCompletedPayload | StorageErrorPayload }
      | null = null;
    try {
      if ('key' in payload && payload.key) {
        await storage.set(payload.key, payload.value);
        outcome = {
          signal: SignalType.SET_COMPLETED,
          value: { key: payload.key, timestamp: Date.now() },
        };
      } else if ('entries' in payload && payload.entries) {
        await storage.setMultiple(payload.entries);
        outcome = {
          signal: SignalType.SET_COMPLETED,
          value: { entries: payload.entries, timestamp: Date.now() },
        };
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      outcome = { signal: SignalType.ERROR, value: { operation: 'set', message } };
    }
    return outcome;
  }

  private async resolveRemoveSignalOutcome(
    payload: StorageRemovePayload,
  ): Promise<{ signal: string; value: StorageRemovedPayload | StorageErrorPayload } | null> {
    let outcome:
      | { signal: string; value: StorageRemovedPayload | StorageErrorPayload }
      | null = null;
    try {
      if ('key' in payload && payload.key) {
        await storage.remove(payload.key);
        outcome = {
          signal: SignalType.REMOVED,
          value: { key: payload.key, timestamp: Date.now() },
        };
      } else if ('keys' in payload && Array.isArray(payload.keys)) {
        await storage.remove(payload.keys);
        outcome = {
          signal: SignalType.REMOVED,
          value: { keys: payload.keys, timestamp: Date.now() },
        };
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      outcome = { signal: SignalType.ERROR, value: { operation: 'remove', message } };
    }
    return outcome;
  }

  public async handleGet(signal: Signal<StorageGetPayload>): Promise<void> {
    const parsed = getPayloadSchema.safeParse(signal?.value);
    const outcome = parsed.success
      ? await this.resolveGetSignalOutcome(parsed.data)
      : {
          signal: SignalType.ERROR,
          value: {
            operation: 'get',
            message: `Invalid get payload: ${parsed.error.message}`,
          } satisfies StorageErrorPayload,
        };
    if (outcome) {
      this.pulse(outcome.signal, outcome.value);
    }
  }

  public async handleSet(signal: Signal<StorageSetPayload>): Promise<void> {
    const parsed = setPayloadSchema.safeParse(signal?.value);
    const outcome = parsed.success
      ? await this.resolveSetSignalOutcome(parsed.data)
      : {
          signal: SignalType.ERROR,
          value: {
            operation: 'set',
            message: `Invalid set payload: ${parsed.error.message}`,
          } satisfies StorageErrorPayload,
        };
    if (outcome) {
      this.pulse(outcome.signal, outcome.value);
    }
  }

  public async handleRemove(signal: Signal<StorageRemovePayload>): Promise<void> {
    const parsed = removePayloadSchema.safeParse(signal?.value);
    const outcome = parsed.success
      ? await this.resolveRemoveSignalOutcome(parsed.data)
      : {
          signal: SignalType.ERROR,
          value: {
            operation: 'remove',
            message: `Invalid remove payload: ${parsed.error.message}`,
          } satisfies StorageErrorPayload,
        };
    if (outcome) {
      this.pulse(outcome.signal, outcome.value);
    }
  }

  public async handleClear(_signal: Signal<StorageClearPayload>): Promise<void> {
    try {
      await storage.clear();
      const clearedPayload: StorageClearedPayload = {
        timestamp: Date.now(),
      };
      this.pulse(SignalType.CLEARED, clearedPayload);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const errPayload: StorageErrorPayload = {
        operation: 'clear',
        message,
      };
      this.pulse(SignalType.ERROR, errPayload);
    }
  }
}

