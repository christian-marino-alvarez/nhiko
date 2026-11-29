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

  public async handleGet(signal: Signal<StorageGetPayload>): Promise<void> {
    const rawPayload = signal?.value;
    const parsed = getPayloadSchema.safeParse(rawPayload);

    if (!parsed.success) {
      const errPayload: StorageErrorPayload = {
        operation: 'get',
        message: `Invalid get payload: ${parsed.error.message}`,
      };
      this.pulse(SignalType.ERROR, errPayload);
    } else {
      const payload = parsed.data;
      try {
        if ('key' in payload && payload.key) {
          const val = await storage.get(payload.key);
          const gotPayload: StorageGotPayload = {
            key: payload.key,
            value: val,
          };
          this.pulse(SignalType.GOT, gotPayload);
        } else if ('keys' in payload && Array.isArray(payload.keys)) {
          const entries = await storage.getMultiple(payload.keys);
          const gotPayload: StorageGotPayload = {
            entries,
          };
          this.pulse(SignalType.GOT, gotPayload);
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        const errPayload: StorageErrorPayload = {
          operation: 'get',
          message,
        };
        this.pulse(SignalType.ERROR, errPayload);
      }
    }
  }

  public async handleSet(signal: Signal<StorageSetPayload>): Promise<void> {
    const rawPayload = signal?.value;
    const parsed = setPayloadSchema.safeParse(rawPayload);

    if (!parsed.success) {
      const errPayload: StorageErrorPayload = {
        operation: 'set',
        message: `Invalid set payload: ${parsed.error.message}`,
      };
      this.pulse(SignalType.ERROR, errPayload);
    } else {
      const payload = parsed.data;
      try {
        if ('key' in payload && payload.key) {
          await storage.set(payload.key, payload.value);
          const completedPayload: StorageSetCompletedPayload = {
            key: payload.key,
            timestamp: Date.now(),
          };
          this.pulse(SignalType.SET_COMPLETED, completedPayload);
        } else if ('entries' in payload && payload.entries) {
          await storage.setMultiple(payload.entries);
          const completedPayload: StorageSetCompletedPayload = {
            entries: payload.entries,
            timestamp: Date.now(),
          };
          this.pulse(SignalType.SET_COMPLETED, completedPayload);
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        const errPayload: StorageErrorPayload = {
          operation: 'set',
          message,
        };
        this.pulse(SignalType.ERROR, errPayload);
      }
    }
  }

  public async handleRemove(signal: Signal<StorageRemovePayload>): Promise<void> {
    const rawPayload = signal?.value;
    const parsed = removePayloadSchema.safeParse(rawPayload);

    if (!parsed.success) {
      const errPayload: StorageErrorPayload = {
        operation: 'remove',
        message: `Invalid remove payload: ${parsed.error.message}`,
      };
      this.pulse(SignalType.ERROR, errPayload);
    } else {
      const payload = parsed.data;
      try {
        if ('key' in payload && payload.key) {
          await storage.remove(payload.key);
          const removedPayload: StorageRemovedPayload = {
            key: payload.key,
            timestamp: Date.now(),
          };
          this.pulse(SignalType.REMOVED, removedPayload);
        } else if ('keys' in payload && Array.isArray(payload.keys)) {
          await storage.remove(payload.keys);
          const removedPayload: StorageRemovedPayload = {
            keys: payload.keys,
            timestamp: Date.now(),
          };
          this.pulse(SignalType.REMOVED, removedPayload);
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        const errPayload: StorageErrorPayload = {
          operation: 'remove',
          message,
        };
        this.pulse(SignalType.ERROR, errPayload);
      }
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

