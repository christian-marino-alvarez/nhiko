import { Capability, type Disposition, type Signal } from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  DEFAULT_NAMESPACE,
  SIGNAL_KEY_PREFIX,
} from './constants.mts';
import {
  bodySchema,
  changedPayloadSchema,
  getPayloadSchema,
  setPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type ChangedPayload,
  type GetPayload,
  type SetPayload,
} from './types.mts';

interface StoredSignalEnvelope<T = unknown> {
  event: string;
  key: string;
  value?: T;
  writerId: string;
  timestamp: number;
}

interface StorageChangeEntry {
  oldValue?: unknown;
  newValue?: unknown;
}

type StorageChangeMap = Record<string, StorageChangeEntry>;
type StorageChangeListener = (changes: StorageChangeMap, areaName: string) => void;

const SESSION_AREA = 'session';
const BRIDGE_CHANNEL = '__nhiko_storage_bridge__';
const memorySessionStore: Record<string, unknown> = {};
const memoryListeners = new Set<StorageChangeListener>();
const offscreenListeners = new Set<StorageChangeListener>();
let bridgeInitialized = false;

function resolveExtensionApi(): {
  storage?: {
    session?: {
      get: (keys?: string | string[] | null) => Promise<Record<string, unknown>>;
      set: (items: Record<string, unknown>) => Promise<void>;
      setAccessLevel?: (options: { accessLevel: string }) => Promise<void>;
    };
    onChanged?: {
      addListener: (listener: StorageChangeListener) => void;
    };
  };
  runtime?: {
    id?: string;
    getURL?: (path: string) => string;
    sendMessage?: (message: unknown) => Promise<unknown>;
    onMessage?: {
      addListener: (
        listener: (
          message: unknown,
          sender: unknown,
          sendResponse: (response: unknown) => void,
        ) => boolean | void,
      ) => void;
    };
  };
} {
  const scope = globalThis as unknown as {
    chrome?: unknown;
    browser?: unknown;
  };
  return (scope.chrome ?? scope.browser ?? {}) as ReturnType<
    typeof resolveExtensionApi
  >;
}

function hasNativeSessionStorage(): boolean {
  const api = resolveExtensionApi();
  return Boolean(api.storage?.session);
}

function isOffscreenRuntimeContext(): boolean {
  const api = resolveExtensionApi();
  return !api.storage?.session && Boolean(api.runtime?.sendMessage);
}

function isTrustedBridgeSender(sender: unknown): boolean {
  const api = resolveExtensionApi();
  const candidate = sender as { id?: string; url?: string } | undefined;
  const extensionOrigin = api.runtime?.getURL ? api.runtime.getURL('') : '';
  const senderUrl = typeof candidate?.url === 'string' ? candidate.url : '';
  const sameExtension = Boolean(api.runtime?.id) && candidate?.id === api.runtime?.id;
  const fromExtensionPage = extensionOrigin.length > 0 && senderUrl.startsWith(extensionOrigin);
  return sameExtension && fromExtensionPage;
}

function initSessionStorageBridge(): void {
  const api = resolveExtensionApi();
  if (!bridgeInitialized && api.runtime?.onMessage) {
    bridgeInitialized = true;
    if (hasNativeSessionStorage()) {
      const isServiceWorker = typeof document === 'undefined';
      if (isServiceWorker) {
        if (api.storage?.session?.setAccessLevel) {
          void api.storage.session
            .setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })
            .catch((err) => {
              console.warn('[Communication] Error setting session storage access level:', err);
            });
        }
        api.runtime.onMessage.addListener((rawMsg, sender, sendResponse) => {
          const msg = rawMsg as
            | {
                channel?: string;
                op?: string;
                keys?: string | string[] | null;
                items?: Record<string, unknown>;
              }
            | undefined;
          let handled = false;
          if (msg && msg.channel === BRIDGE_CHANNEL && msg.op && isTrustedBridgeSender(sender)) {
            const sessionArea = api.storage?.session;
            if (sessionArea) {
              handled = true;
              void (async () => {
                try {
                  if (msg.op === 'get') {
                    const data = (await sessionArea.get(msg.keys ?? null)) ?? {};
                    sendResponse({ data, ok: true });
                  } else if (msg.op === 'set') {
                    await sessionArea.set(msg.items ?? {});
                    sendResponse({ ok: true });
                  } else {
                    sendResponse({ ok: false });
                  }
                } catch {
                  sendResponse({ data: {}, ok: false });
                }
              })();
            }
          }
          return handled;
        });

        api.storage?.onChanged?.addListener((changes, areaName) => {
          if (areaName === SESSION_AREA) {
            try {
              void Promise.resolve(
                api.runtime?.sendMessage?.({
                  areaName,
                  changes,
                  channel: BRIDGE_CHANNEL,
                  event: 'onChanged',
                }),
              ).catch(() => {});
            } catch {
              // Ignore when no offscreen listener is open
            }
          }
        });
      }
    } else if (isOffscreenRuntimeContext()) {
      api.runtime.onMessage.addListener((rawMsg) => {
        const msg = rawMsg as
          | {
              channel?: string;
              event?: string;
              changes?: StorageChangeMap;
              areaName?: string;
            }
          | undefined;
        if (
          msg &&
          msg.channel === BRIDGE_CHANNEL &&
          msg.event === 'onChanged' &&
          msg.changes
        ) {
          const area = msg.areaName ?? SESSION_AREA;
          for (const cb of offscreenListeners) {
            cb(msg.changes, area);
          }
        }
        return false;
      });
    }
  }
}

async function readSessionStorage(
  keys: string[],
): Promise<Record<string, unknown>> {
  initSessionStorageBridge();
  const api = resolveExtensionApi();
  let result: Record<string, unknown> = {};
  if (hasNativeSessionStorage() && api.storage?.session) {
    try {
      result = (await api.storage.session.get(keys)) ?? {};
    } catch {
      result = {};
    }
  } else if (isOffscreenRuntimeContext() && api.runtime?.sendMessage) {
    try {
      const response = (await api.runtime.sendMessage({
        channel: BRIDGE_CHANNEL,
        keys,
        op: 'get',
      })) as { data?: Record<string, unknown> } | undefined;
      result = response?.data ?? {};
    } catch {
      result = {};
    }
  } else {
    const out: Record<string, unknown> = {};
    for (const k of keys) {
      if (k in memorySessionStore) {
        out[k] = memorySessionStore[k];
      }
    }
    result = out;
  }
  return result;
}

async function writeSessionStorage(
  items: Record<string, unknown>,
): Promise<void> {
  initSessionStorageBridge();
  const api = resolveExtensionApi();
  if (hasNativeSessionStorage() && api.storage?.session) {
    try {
      await api.storage.session.set(items);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  } else if (isOffscreenRuntimeContext() && api.runtime?.sendMessage) {
    try {
      await api.runtime.sendMessage({
        channel: BRIDGE_CHANNEL,
        items,
        op: 'set',
      });
    } catch {
      // Ignore bridge errors
    }
  } else {
    const changes: StorageChangeMap = {};
    for (const [k, newValue] of Object.entries(items)) {
      const oldValue = memorySessionStore[k];
      memorySessionStore[k] = newValue;
      changes[k] = { newValue, oldValue };
    }
    for (const listener of memoryListeners) {
      listener(changes, SESSION_AREA);
    }
  }
}

export class Communication extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  private static readonly activeInstances = new Set<Communication>();
  private static storageListenerRegistered = false;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: Communication.AIM,
      body: {
        namespace: DEFAULT_NAMESPACE,
      },
    },
    reactTo: [
      SignalType.SET,
      SignalType.GET,
    ],
    inputs: [
      {
        signal: SignalType.SET,
        type: DataType.SET_PAYLOAD,
        schema: setPayloadSchema,
        description:
          'Persistir una señal por clave signal::<EVENT_NAME> en Session Storage para notificar a otros ámbitos',
        handler: Communication.prototype.handleSet,
      },
      {
        signal: SignalType.GET,
        type: DataType.GET_PAYLOAD,
        schema: getPayloadSchema,
        description:
          'Consultar en Session Storage el valor actual de uno o varios eventos signal::<EVENT_NAME> y emitir communication.changed si existen',
        handler: Communication.prototype.handleGet,
      },
    ],
    outputs: [
      {
        signal: SignalType.SET_COMPLETED,
        type: DataType.CHANGED_PAYLOAD,
        schema: changedPayloadSchema,
        description:
          'Confirmación de que la señal signal::<EVENT_NAME> se ha persistido en Session Storage desde este ámbito',
      },
      {
        signal: SignalType.CHANGED,
        type: DataType.CHANGED_PAYLOAD,
        schema: changedPayloadSchema,
        description:
          'Notificación reactiva emitida cuando otro ámbito actualiza o ya ha publicado una clave signal::<EVENT_NAME> en Session Storage',
      },
    ],
  };

  private static readonly runtimeMap = new WeakMap<
    Communication,
    {
      instanceId: string;
      storageReady: boolean;
      pendingChanges: ChangedPayload[];
      flushingChanges: boolean;
    }
  >();

  private static getRuntime(instance: Communication) {
    let rt = Communication.runtimeMap.get(instance);
    if (!rt) {
      rt = {
        instanceId:
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `comm-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        storageReady: false,
        pendingChanges: [],
        flushingChanges: false,
      };
      Communication.runtimeMap.set(instance, rt);
    }
    return rt;
  }

  public constructor(id: string = __ID__) {
    super(id);
    Communication.getRuntime(this);
  }

  public static formatSignalKey(event: string): string {
    return event.startsWith(SIGNAL_KEY_PREFIX)
      ? event
      : `${SIGNAL_KEY_PREFIX}${event}`;
  }

  public static parseSignalEvent(key: string): string | undefined {
    let parsed: string | undefined;
    if (key.startsWith(SIGNAL_KEY_PREFIX)) {
      parsed = key.slice(SIGNAL_KEY_PREFIX.length);
    }
    return parsed;
  }

  private static readonly signalListeners = new Map<
    string,
    Set<(value: unknown, envelope: StoredSignalEnvelope) => void>
  >();

  public static addSignalListener<T = unknown>(
    event: string,
    callback: (value: T, envelope: StoredSignalEnvelope<T>) => void,
  ): () => void {
    Communication.ensureStorageListener();
    if (!Communication.signalListeners.has(event)) {
      Communication.signalListeners.set(event, new Set());
    }
    const set = Communication.signalListeners.get(event)!;
    const typedCb = callback as unknown as (
      value: unknown,
      envelope: StoredSignalEnvelope,
    ) => void;
    set.add(typedCb);
    return () => {
      set.delete(typedCb);
      if (set.size === 0) {
        Communication.signalListeners.delete(event);
      }
    };
  }

  private static dispatchEnvelopeToSignalListeners(
    event: string,
    envelope: StoredSignalEnvelope,
  ): void {
    const listeners = Communication.signalListeners.get(event);
    if (listeners) {
      for (const listener of listeners) {
        try {
          listener(envelope.value, envelope);
        } catch (e) {
          console.error('[Communication] Error in signal listener for event:', event, e);
        }
      }
    }
  }

  private static createStorageChangeDispatcher(): StorageChangeListener {
    return (changes, areaName) => {
      if (areaName === SESSION_AREA) {
        for (const instance of Communication.activeInstances) {
          instance.onSessionStorageChanged(changes);
        }
        for (const [key, change] of Object.entries(changes)) {
          const event = Communication.parseSignalEvent(key);
          if (event && change?.newValue) {
            Communication.dispatchEnvelopeToSignalListeners(
              event,
              change.newValue as StoredSignalEnvelope,
            );
          }
        }
      }
    };
  }

  private static registerStorageListenerByRuntime(
    api: ReturnType<typeof resolveExtensionApi>,
    dispatchChanges: StorageChangeListener,
  ): void {
    if (hasNativeSessionStorage() && api.storage?.onChanged) {
      api.storage.onChanged.addListener(dispatchChanges);
    } else if (isOffscreenRuntimeContext()) {
      offscreenListeners.add(dispatchChanges);
    } else {
      memoryListeners.add(dispatchChanges);
    }
  }

  private static ensureStorageListener(): void {
    if (!Communication.storageListenerRegistered) {
      Communication.storageListenerRegistered = true;
      initSessionStorageBridge();
      const api = resolveExtensionApi();
      const dispatchChanges = Communication.createStorageChangeDispatcher();
      Communication.registerStorageListenerByRuntime(api, dispatchChanges);
    }
  }

  protected override onInnervated(): void {
    Communication.activeInstances.add(this);
    Communication.ensureStorageListener();
    void this.initializeStorage();
  }

  public override denervate(): void {
    Communication.activeInstances.delete(this);
    const rt = Communication.getRuntime(this);
    rt.pendingChanges = [];
    rt.flushingChanges = false;
    super.denervate();
  }

  private async initializeStorage(): Promise<void> {
    initSessionStorageBridge();
    const api = resolveExtensionApi();
    if (
      hasNativeSessionStorage() &&
      typeof api.storage?.session?.setAccessLevel === 'function'
    ) {
      try {
        await api.storage.session.setAccessLevel({
          accessLevel: 'TRUSTED_AND_UNTRUSTED_CONTEXTS',
        });
      } catch {
        // Only Service Worker can set access level
      }
    }
    Communication.getRuntime(this).storageReady = true;
  }

  private async ensureStorageInitialized(): Promise<void> {
    if (!Communication.getRuntime(this).storageReady) {
      await this.initializeStorage();
    }
  }

  private isSubscribedEvent(event: string): boolean {
    const subscribedEvents = this.body?.events;
    let allowed = true;
    if (subscribedEvents && subscribedEvents.length > 0) {
      allowed = subscribedEvents.includes(event);
    }
    return allowed;
  }

  private onSessionStorageChanged(changes: StorageChangeMap): void {
    const rt = Communication.getRuntime(this);
    const keys = Object.keys(changes);
    for (const key of keys) {
      const event = Communication.parseSignalEvent(key);
      const change = changes[key];
      const rawEnvelope = change?.newValue as StoredSignalEnvelope | undefined;
      if (
        event &&
        rawEnvelope &&
        rawEnvelope.writerId !== rt.instanceId &&
        this.isSubscribedEvent(event)
      ) {
        this.enqueueChanged({
          event,
          key,
          timestamp: rawEnvelope.timestamp,
          value: rawEnvelope.value,
          writerId: rawEnvelope.writerId,
        });
      }
    }
  }

  private enqueueChanged(payload: ChangedPayload): void {
    const rt = Communication.getRuntime(this);
    rt.pendingChanges.push(payload);
    if (!rt.flushingChanges) {
      this.flushNextChanged();
    }
  }

  private flushNextChanged(): void {
    const rt = Communication.getRuntime(this);
    const next = rt.pendingChanges.shift();
    if (next) {
      rt.flushingChanges = true;
      queueMicrotask(() => {
        this.pulse(SignalType.CHANGED, next);
        this.flushNextChanged();
      });
    } else {
      rt.flushingChanges = false;
    }
  }

  private dispatchSetPayload(payload: SetPayload): void {
    const stream =
      payload.stream ??
      (this.isReadableStream(payload.value) ? (payload.value as ReadableStream) : undefined);
    if (stream) {
      void this.consumeStreamToStorage(payload.event, stream);
    } else {
      void this.persistSignal(payload);
    }
  }

  private handleSet(signal: Signal): void {
    const payload = this.extractPayload<SetPayload>(signal.value);
    if (payload?.event) {
      this.dispatchSetPayload(payload);
    }
  }

  private isReadableStream(val: unknown): val is ReadableStream {
    return Boolean(
      typeof val === 'object' &&
        val !== null &&
        'getReader' in (val as Record<string, unknown>),
    );
  }

  private async consumeStreamToStorage(
    event: string,
    stream: ReadableStream,
  ): Promise<void> {
    let accumulated = '';
    let lastFlushed = 0;
    let pendingDelta = '';

    const writable = new WritableStream<any>({
      write: async (chunk) => {
        if (typeof chunk === 'string') {
          accumulated += chunk;
          pendingDelta += chunk;

          const now = Date.now();
          if (now - lastFlushed >= 250 || pendingDelta.length >= 48) {
            lastFlushed = now;
            const chunkToEmit = pendingDelta;
            pendingDelta = '';

            await this.persistSignal({
              event,
              value: {
                chunk: chunkToEmit,
                accumulated,
                done: false,
              },
            });
          }
        } else {
          await this.persistSignal({
            event,
            value: chunk,
          });
        }
      },
      close: async () => {
        if (pendingDelta || accumulated) {
          await this.persistSignal({
            event,
            value: {
              chunk: pendingDelta,
              accumulated,
              done: true,
            },
          });
        }
      },
    });

    try {
      await stream.pipeTo(writable);
    } catch {
      // Ignorar cancelaciones o aborts de streams esperados
    }
  }

  private async persistSignal(payload: SetPayload): Promise<void> {
    await this.ensureStorageInitialized();
    const key = Communication.formatSignalKey(payload.event);
    const timestamp = Date.now();
    const envelope: StoredSignalEnvelope = {
      event: payload.event,
      key,
      timestamp,
      value: payload.value,
      writerId: Communication.getRuntime(this).instanceId,
    };
    await writeSessionStorage({
      [key]: envelope,
    });
    this.pulse(SignalType.SET_COMPLETED, envelope);
  }

  private handleGet(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<GetPayload>(value);
    const requestedEvents = payload?.events
      ? [...payload.events]
      : payload?.event
        ? [payload.event]
        : [...(this.body?.events ?? [])];
    if (requestedEvents.length > 0) {
      void this.readSignals(requestedEvents);
    }
  }

  public async set(event: string, value?: unknown): Promise<void> {
    await this.persistSignal({ event, value });
  }

  public async get<T = unknown>(event: string): Promise<T | undefined> {
    await this.ensureStorageInitialized();
    const key = Communication.formatSignalKey(event);
    const stored = await readSessionStorage([key]);
    const rawEnvelope = stored[key] as StoredSignalEnvelope | undefined;
    return rawEnvelope?.value as T | undefined;
  }

  private async readSignals(events: readonly string[]): Promise<void> {
    await this.ensureStorageInitialized();
    const keys = events.map((event) => Communication.formatSignalKey(event));
    const stored = await readSessionStorage(keys);
    for (const key of keys) {
      const event = Communication.parseSignalEvent(key);
      const rawEnvelope = stored[key] as StoredSignalEnvelope | undefined;
      if (event && rawEnvelope) {
        this.enqueueChanged({
          event,
          key,
          timestamp: rawEnvelope.timestamp,
          value: rawEnvelope.value,
          writerId: rawEnvelope.writerId,
        });
      }
    }
  }
}

export async function writeSignal(
  event: string,
  value: unknown,
  writerId = 'communication',
): Promise<void> {
  initSessionStorageBridge();
  const key = Communication.formatSignalKey(event);
  const envelope: StoredSignalEnvelope = {
    event,
    key,
    timestamp: Date.now(),
    value,
    writerId,
  };
  await writeSessionStorage({
    [key]: envelope,
  });
}

export async function readSignal<T = unknown>(
  event: string,
): Promise<T | undefined> {
  initSessionStorageBridge();
  const key = Communication.formatSignalKey(event);
  const stored = await readSessionStorage([key]);
  const rawEnvelope = stored[key] as StoredSignalEnvelope | undefined;
  return rawEnvelope?.value as T | undefined;
}

export type { StoredSignalEnvelope };
