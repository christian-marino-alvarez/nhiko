import {
  Capability,
  type Disposition,
  type Signal,
} from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_MAX_ENTRIES,
  DEFAULT_NAMESPACE,
} from './constants.mts';
import {
  clearedResultSchema,
  clearPayloadSchema,
  errorResultSchema,
  foundResultSchema,
  getPayloadSchema,
  removedResultSchema,
  removePayloadSchema,
  savedResultSchema,
  savePayloadSchema,
  templateRecordSchema,
  type Body,
  type GetPayload,
  type RemovePayload,
  type SavePayload,
  type TemplateRecord,
} from './schema.mts';
import {
  DataType,
  SignalType,
} from './types.mts';

const memoryLocalStore: Record<string, unknown> = {};

function resolveLocalStorageArea(): {
  get: (key: string) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
  remove: (key: string) => Promise<void>;
} {
  const scope = globalThis as unknown as {
    chrome?: {
      storage?: {
        local?: {
          get: (key: string) => Promise<Record<string, unknown>>;
          set: (items: Record<string, unknown>) => Promise<void>;
          remove: (key: string) => Promise<void>;
        };
      };
    };
    browser?: {
      storage?: {
        local?: {
          get: (key: string) => Promise<Record<string, unknown>>;
          set: (items: Record<string, unknown>) => Promise<void>;
          remove: (key: string) => Promise<void>;
        };
      };
    };
  };
  const nativeLocal =
    scope.chrome?.storage?.local ?? scope.browser?.storage?.local;
  return {
    get: async (key: string) => {
      let data: Record<string, unknown> = {};
      if (nativeLocal) {
        try {
          data = (await nativeLocal.get(key)) ?? {};
        } catch {
          data = {};
        }
      } else if (key in memoryLocalStore) {
        data = { [key]: memoryLocalStore[key] };
      }
      return data;
    },
    remove: async (key: string) => {
      if (nativeLocal) {
        try {
          await nativeLocal.remove(key);
        } catch {
          // Ignore storage remove errors
        }
      } else {
        delete memoryLocalStore[key];
      }
    },
    set: async (items: Record<string, unknown>) => {
      if (nativeLocal) {
        try {
          await nativeLocal.set(items);
        } catch {
          // Ignore storage set errors
        }
      } else {
        for (const [k, v] of Object.entries(items)) {
          memoryLocalStore[k] = v;
        }
      }
    },
  };
}

export class Memory extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  private static readonly cache = new Map<string, TemplateRecord>();

  public static override disposition: Disposition<Body> = {
    aim: {
      description: Memory.AIM,
      body: {
        maxEntries: DEFAULT_MAX_ENTRIES,
        namespace: DEFAULT_NAMESPACE,
      },
    },
    reactTo: [
      SignalType.GET,
      SignalType.SAVE,
      SignalType.REMOVE,
      SignalType.CLEAR,
    ],
    inputs: [
      {
        signal: SignalType.GET,
        type: DataType.GET_PAYLOAD,
        schema: getPayloadSchema,
        description:
          'Consultar si existe una plantilla de componentes Web UCA cacheada para la clave o especificación solicitada',
        handler: Memory.prototype.handleGet,
      },
      {
        signal: SignalType.SAVE,
        type: DataType.SAVE_PAYLOAD,
        schema: savePayloadSchema,
        description:
          'Persistir y cachear en memoria local una plantilla de componentes Web UCA una vez creada',
        handler: Memory.prototype.handleSave,
      },
      {
        signal: SignalType.REMOVE,
        type: DataType.REMOVE_PAYLOAD,
        schema: removePayloadSchema,
        description: 'Eliminar una plantilla específica de la caché y del almacenamiento local',
        handler: Memory.prototype.handleRemove,
      },
      {
        signal: SignalType.CLEAR,
        type: DataType.CLEAR_PAYLOAD,
        schema: clearPayloadSchema,
        description: 'Vaciar todas las plantillas cacheadas del espacio de nombres',
        handler: Memory.prototype.handleClear,
      },
    ],
    outputs: [
      {
        signal: SignalType.FOUND,
        type: DataType.FOUND_RESULT,
        schema: foundResultSchema,
        description:
          'Resultado de la consulta de caché (hit: true con la plantilla encontrada o hit: false)',
      },
      {
        signal: SignalType.SAVED,
        type: DataType.SAVED_RESULT,
        schema: savedResultSchema,
        description:
          'Confirmación de plantilla guardada en caché y en Storage.local',
      },
      {
        signal: SignalType.REMOVED,
        type: DataType.REMOVED_RESULT,
        schema: removedResultSchema,
        description: 'Confirmación de plantilla eliminada de la caché',
      },
      {
        signal: SignalType.CLEARED,
        type: DataType.CLEARED_RESULT,
        schema: clearedResultSchema,
        description: 'Confirmación de limpieza total de la caché de plantillas',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR,
        schema: errorResultSchema,
        description: 'Error emitido durante la lectura o escritura en la memoria de plantillas',
      },
    ],
  };

  private hydrated = false;

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    void this.ensureHydrated();
  }

  private async handleGet(signal: Signal): Promise<void> {
    const {
      source: replyTo,
      value,
    } = signal;
    const payload = this.extractPayload<GetPayload>(value) ?? {};
    const key = this.resolveTemplateKey(payload);
    try {
      await this.ensureHydrated();
      const template = Memory.cache.get(key);
      this.pulse(
        SignalType.FOUND,
        {
          hit: Boolean(template),
          key,
          ...(template && { template }),
        },
        replyTo,
      );
    } catch (error) {
      this.pulse(
        SignalType.ERROR,
        {
          error: String(error),
          key,
        },
        replyTo,
      );
    }
  }

  private async handleSave(signal: Signal): Promise<void> {
    const {
      source: replyTo,
      value,
    } = signal;
    const rawPayload = this.extractPayload<SavePayload>(value);
    const parsed = savePayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      this.pulse(
        SignalType.ERROR,
        {
          error: 'Invalid template save payload',
        },
        replyTo,
      );
    } else {
      const payload = parsed.data;
      const key = this.resolveTemplateKey(payload);
      const record: TemplateRecord = {
        components: payload.components,
        ...(payload.intention && { intention: payload.intention }),
        key,
        ...(payload.language && { language: payload.language }),
        ...(payload.limits && { limits: payload.limits }),
        ...(payload.purpose && { purpose: payload.purpose }),
        ...(payload.rootElementId && { rootElementId: payload.rootElementId }),
        ...(payload.title && { title: payload.title }),
        updatedAt: Date.now(),
      };
      try {
        await this.ensureHydrated();
        Memory.cache.set(key, record);
        this.enforceMaxEntries();
        await this.persistCache();
        this.pulse(
          SignalType.SAVED,
          {
            key,
            saved: true,
            template: record,
          },
          replyTo,
        );
      } catch (error) {
        this.pulse(
          SignalType.ERROR,
          {
            error: String(error),
            key,
          },
          replyTo,
        );
      }
    }
  }

  private async handleRemove(signal: Signal): Promise<void> {
    const {
      source: replyTo,
      value,
    } = signal;
    const payload = this.extractPayload<RemovePayload>(value);
    if (payload?.key) {
      await this.ensureHydrated();
      const removed = Memory.cache.delete(payload.key);
      await this.persistCache();
      this.pulse(
        SignalType.REMOVED,
        {
          key: payload.key,
          removed,
        },
        replyTo,
      );
    }
  }

  private async handleClear(signal: Signal): Promise<void> {
    const {
      source: replyTo,
    } = signal;
    Memory.cache.clear();
    const namespace = this.resolveNamespace();
    await resolveLocalStorageArea().remove(namespace);
    this.pulse(
      SignalType.CLEARED,
      {
        cleared: true,
      },
      replyTo,
    );
  }

  private async ensureHydrated(): Promise<void> {
    if (!this.hydrated) {
      this.hydrated = true;
      const namespace = this.resolveNamespace();
      try {
        const stored = await resolveLocalStorageArea().get(namespace);
        const rawMap = stored?.[namespace];
        if (rawMap && typeof rawMap === 'object') {
          for (const [key, entry] of Object.entries(
            rawMap as Record<string, unknown>,
          )) {
            const parsed = templateRecordSchema.safeParse(entry);
            if (parsed.success && !Memory.cache.has(key)) {
              Memory.cache.set(key, parsed.data);
            }
          }
        }
      } catch {
        /* Fallback to in-memory cache if storage is unavailable */
      }
    }
  }

  private async persistCache(): Promise<void> {
    const namespace = this.resolveNamespace();
    const serialized = Object.fromEntries(Memory.cache.entries());
    await resolveLocalStorageArea().set({
      [namespace]: serialized,
    });
  }

  private enforceMaxEntries(): void {
    const maxEntries = this.body?.maxEntries ?? DEFAULT_MAX_ENTRIES;
    let canTrim = Memory.cache.size > maxEntries;
    while (canTrim) {
      const oldestKey = Memory.cache.keys().next().value;
      if (!oldestKey) {
        canTrim = false;
      } else {
        Memory.cache.delete(oldestKey);
        canTrim = Memory.cache.size > maxEntries;
      }
    }
  }

  private resolveNamespace(): string {
    return this.body?.namespace ?? DEFAULT_NAMESPACE;
  }

  private resolveTemplateKey(
    payload: Pick<
      GetPayload,
      'key' | 'rootElementId' | 'language' | 'purpose' | 'intention' | 'limits'
    >,
  ): string {
    let resolvedKey: string;
    if (payload.key) {
      resolvedKey = payload.key;
    } else {
      const locale =
        (payload.language ?? 'es').toLowerCase().split(/[-_]/)[0] || 'es';
      const rootId = payload.rootElementId ?? 'root';
      const signature = JSON.stringify({
        intention: payload.intention ?? '',
        limits: payload.limits ?? [],
        locale,
        purpose: payload.purpose ?? '',
        rootId,
      });
      resolvedKey = `${rootId}:${locale}:${this.hashString(signature)}`;
    }
    return resolvedKey;
  }

  private hashString(value: string): string {
    const hash = Array.from(value).reduce(
      (acc, char) => ((acc << 5) - acc + char.charCodeAt(0)) | 0,
      0,
    );
    return Math.abs(hash).toString(36);
  }
}

