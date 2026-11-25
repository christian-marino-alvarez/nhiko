import {
  Uca,
  onDispositionChanged,
  type Cooky,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  DataType as StorageDataType,
  SignalType as StorageSignalType,
} from '@nhiko/capability-storage/constants';
import { EngineStorage } from '@nhiko/capability-storage/engine';
import {
  __ID__,
  AIM,
  DataType,
  NAVIGATION_SESSION_STORAGE_KEY,
  NAVIGATION_SYNC_STORAGE_KEY,
  SignalType,
} from '../constants.mjs';
import {
  appendOrUpdateNavigationVisit,
  createDefaultNavigationSessionBody,
  createDefaultNavigationSyncState,
  createEmptyNavigationSession,
  getLatestSearchQuery,
  navigationSessionClearPayloadSchema,
  navigationSessionErrorSchema,
  navigationSessionGetHistoryPayloadSchema,
  navigationSessionHistoryResultSchema,
  navigationSessionHydratePayloadSchema,
  navigationSessionHydratedResultSchema,
  navigationSessionRecordVisitPayloadSchema,
  navigationSessionSavedResultSchema,
  navigationSessionSetSyncPayloadSchema,
  navigationSessionSyncResultSchema,
  navigationSessionUpdateActiveRefPayloadSchema,
  normalizeNavigationSession,
  normalizeNavigationSyncState,
} from '../schema.mjs';
import type {
  NavigationSessionBody,
  NavigationSessionClearPayload,
  NavigationSessionGetHistoryPayload,
  NavigationSessionHydratePayload,
  NavigationSessionQueuedStorageOp,
  NavigationSessionRecordVisitPayload,
  NavigationSessionSetSyncPayload,
  NavigationSessionUpdateActiveRefPayload,
  NavigationSyncState,
} from '../types.mjs';

export class NavigationSessionUca extends Uca<NavigationSessionBody> {
  static readonly __ID__: string = __ID__;
  static readonly AIM: string = AIM;

  static override disposition: Disposition<NavigationSessionBody> = {
    aim: {
      description: NavigationSessionUca.AIM,
      body: createDefaultNavigationSessionBody(),
    },
    reactTo: [
      SignalType.HYDRATE,
      SignalType.RECORD_VISIT,
      SignalType.UPDATE_ACTIVE_REF,
      SignalType.SET_SYNC,
      SignalType.GET_HISTORY,
      SignalType.CLEAR,
      StorageSignalType.GOT,
      StorageSignalType.SET_COMPLETED,
      StorageSignalType.ERROR,
    ],
    inputs: [
      {
        signal: SignalType.HYDRATE,
        type: DataType.HYDRATE_PAYLOAD,
        schema: navigationSessionHydratePayloadSchema,
        description: 'Hydrate persisted NavigationSession and sync state via Storage capability',
        handler: NavigationSessionUca.prototype.handleHydrate,
      },
      {
        signal: SignalType.RECORD_VISIT,
        type: DataType.RECORD_VISIT_PAYLOAD,
        schema: navigationSessionRecordVisitPayloadSchema,
        description: 'Record or enrich a contextual visit entry and persist via Storage capability',
        handler: NavigationSessionUca.prototype.handleRecordVisit,
      },
      {
        signal: SignalType.UPDATE_ACTIVE_REF,
        type: DataType.UPDATE_ACTIVE_REF_PAYLOAD,
        schema: navigationSessionUpdateActiveRefPayloadSchema,
        description: 'Update active tab/window references and persist via Storage capability',
        handler: NavigationSessionUca.prototype.handleUpdateActiveRef,
      },
      {
        signal: SignalType.SET_SYNC,
        type: DataType.SET_SYNC_PAYLOAD,
        schema: navigationSessionSetSyncPayloadSchema,
        description: 'Set or clear Assistant pending-inference flag via Storage capability',
        handler: NavigationSessionUca.prototype.handleSetSync,
      },
      {
        signal: SignalType.GET_HISTORY,
        type: DataType.GET_HISTORY_PAYLOAD,
        schema: navigationSessionGetHistoryPayloadSchema,
        description: 'Return contextual navigation visit history and latest search query',
        handler: NavigationSessionUca.prototype.handleGetHistory,
      },
      {
        signal: SignalType.CLEAR,
        type: DataType.CLEAR_PAYLOAD,
        schema: navigationSessionClearPayloadSchema,
        description: 'Reset active references, sync flag, and optionally visit history via Storage capability',
        handler: NavigationSessionUca.prototype.handleClear,
      },
      {
        signal: StorageSignalType.GOT,
        type: StorageDataType.GOT,
        description: 'React to hydrated Storage entries from Storage capability',
        handler: NavigationSessionUca.prototype.handleStorageGot,
      },
      {
        signal: StorageSignalType.SET_COMPLETED,
        type: StorageDataType.SET_COMPLETED,
        description: 'React to persisted Storage confirmation from Storage capability',
        handler: NavigationSessionUca.prototype.handleStorageSetCompleted,
      },
      {
        signal: StorageSignalType.ERROR,
        type: StorageDataType.ERROR,
        description: 'React to Storage capability errors',
        handler: NavigationSessionUca.prototype.handleStorageError,
      },
    ],
    outputs: [
      {
        signal: SignalType.HYDRATED,
        type: DataType.HYDRATED_RESULT,
        schema: navigationSessionHydratedResultSchema,
        description: 'Hydrated NavigationSession and Assistant sync flag from Storage capability',
      },
      {
        signal: SignalType.SAVED,
        type: DataType.SAVED_RESULT,
        schema: navigationSessionSavedResultSchema,
        description: 'Persisted NavigationSession after recording a visit or updating active refs',
      },
      {
        signal: SignalType.SYNC_UPDATED,
        type: DataType.SYNC_RESULT,
        schema: navigationSessionSyncResultSchema,
        description: 'Updated Assistant pending-inference sync flag in Storage',
      },
      {
        signal: SignalType.HISTORY,
        type: DataType.HISTORY_RESULT,
        schema: navigationSessionHistoryResultSchema,
        description: 'Contextual visit history snapshot from NavigationSession',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: navigationSessionErrorSchema,
        description: 'Persistence or hydration error in NavigationSessionUca',
      },
      {
        signal: StorageSignalType.GET,
        type: StorageDataType.GET,
        description: 'Request persisted session and sync keys from Storage capability',
      },
      {
        signal: StorageSignalType.SET,
        type: StorageDataType.SET,
        description: 'Persist session and sync entries via Storage capability',
      },
    ],
  };

  protected override catalog(): Cooky {
    return [this.addToCatalog(EngineStorage)];
  }

  public constructor(id: string = NavigationSessionUca.__ID__) {
    super(id);
  }

  private buildDispatchOrQueuePatch(
    op: NavigationSessionQueuedStorageOp,
  ): Partial<NavigationSessionBody> {
    const hasActiveOp = Boolean(this.body?.activeStorageOp);
    const currentQueue = this.body?.pendingStorageQueue ?? [];
    let patch: Partial<NavigationSessionBody>;

    if (hasActiveOp) {
      patch = {
        pendingStorageQueue: [...currentQueue, op],
      };
    } else if (op.kind === 'get') {
      patch = {
        activeStorageOp: op,
        pendingStorageGetPayload: op.storagePayload,
        storageGetEventId: (this.body?.storageGetEventId ?? 0) + 1,
      };
    } else {
      patch = {
        activeStorageOp: op,
        pendingStorageSetPayload: op.storagePayload,
        storageSetEventId: (this.body?.storageSetEventId ?? 0) + 1,
      };
    }

    return patch;
  }

  private buildAdvanceQueuePatch(): Partial<NavigationSessionBody> {
    const queue = this.body?.pendingStorageQueue ?? [];
    let patch: Partial<NavigationSessionBody> = {
      activeStorageOp: null,
      pendingStorageQueue: [],
    };

    if (queue.length > 0) {
      const [nextOp, ...rest] = queue;
      patch =
        nextOp.kind === 'get'
          ? {
              activeStorageOp: nextOp,
              pendingStorageQueue: rest,
              pendingStorageGetPayload: nextOp.storagePayload,
              storageGetEventId: (this.body?.storageGetEventId ?? 0) + 1,
            }
          : {
              activeStorageOp: nextOp,
              pendingStorageQueue: rest,
              pendingStorageSetPayload: nextOp.storagePayload,
              storageSetEventId: (this.body?.storageSetEventId ?? 0) + 1,
            };
    }

    return patch;
  }

  private handleHydrate(signal: Signal): void {
    const payload = (signal?.value ?? {}) as NavigationSessionHydratePayload;
    const sessionKey = payload?.sessionKey ?? this.body?.sessionKey ?? NAVIGATION_SESSION_STORAGE_KEY;
    const syncKey = payload?.syncKey ?? this.body?.syncKey ?? NAVIGATION_SYNC_STORAGE_KEY;
    const op: NavigationSessionQueuedStorageOp = {
      kind: 'get',
      operation: 'hydrate',
      storagePayload: { keys: [sessionKey, syncKey] },
    };

    this.updateDisposition({
      sessionKey,
      syncKey,
      ...this.buildDispatchOrQueuePatch(op),
    });
  }

  private handleRecordVisit(signal: Signal): void {
    const parsed = navigationSessionRecordVisitPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const payload = parsed.data as NavigationSessionRecordVisitPayload;
      const sessionKey =
        payload.sessionKey ?? this.body?.sessionKey ?? NAVIGATION_SESSION_STORAGE_KEY;
      const syncKey = payload.syncKey ?? this.body?.syncKey ?? NAVIGATION_SYNC_STORAGE_KEY;
      const currentSession = this.body?.session ?? createEmptyNavigationSession();
      const currentSync = this.body?.sync ?? createDefaultNavigationSyncState();
      const { session: nextSession, entry } = appendOrUpdateNavigationVisit(currentSession, payload);
      const timestamp = Date.now();
      const hasSyncUpdate = typeof payload.pendingAssistantInference === 'boolean';
      const nextSync: NavigationSyncState = hasSyncUpdate
        ? {
            pendingAssistantInference: payload.pendingAssistantInference as boolean,
            revision: currentSync.revision + 1,
            reason:
              payload.syncReason !== undefined ? payload.syncReason : currentSync.reason,
            updatedAt: timestamp,
          }
        : currentSync;
      const entries: Record<string, unknown> = {
        [sessionKey]: nextSession,
        ...(hasSyncUpdate ? { [syncKey]: nextSync } : {}),
      };
      const op: NavigationSessionQueuedStorageOp = {
        kind: 'set',
        operation: 'record-visit',
        storagePayload: { entries },
        savedResult: {
          session: nextSession,
          sync: nextSync,
          latestVisit: entry,
          reason: 'visit-recorded',
          timestamp,
        },
      };

      this.updateDisposition({
        sessionKey,
        syncKey,
        session: nextSession,
        sync: nextSync,
        ...this.buildDispatchOrQueuePatch(op),
      });
    }
  }

  private handleUpdateActiveRef(signal: Signal): void {
    const parsed = navigationSessionUpdateActiveRefPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const payload = parsed.data as NavigationSessionUpdateActiveRefPayload;
      const sessionKey =
        payload.sessionKey ?? this.body?.sessionKey ?? NAVIGATION_SESSION_STORAGE_KEY;
      const currentSession = this.body?.session ?? createEmptyNavigationSession();
      const currentSync = this.body?.sync ?? createDefaultNavigationSyncState();
      const nextSession = {
        ...currentSession,
        currentTabId:
          payload.currentTabId !== undefined
            ? payload.currentTabId
            : currentSession.currentTabId,
        currentWindowId:
          payload.currentWindowId !== undefined
            ? payload.currentWindowId
            : currentSession.currentWindowId,
      };
      const timestamp = Date.now();
      const op: NavigationSessionQueuedStorageOp = {
        kind: 'set',
        operation: 'update-active-ref',
        storagePayload: { key: sessionKey, value: nextSession },
        savedResult: {
          session: nextSession,
          sync: currentSync,
          latestVisit:
            nextSession.history.length > 0
              ? nextSession.history[nextSession.history.length - 1]
              : null,
          reason: payload.reason ?? 'active-ref-updated',
          timestamp,
        },
      };

      this.updateDisposition({
        sessionKey,
        session: nextSession,
        ...this.buildDispatchOrQueuePatch(op),
      });
    }
  }

  private handleSetSync(signal: Signal): void {
    const parsed = navigationSessionSetSyncPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const payload = parsed.data as NavigationSessionSetSyncPayload;
      const syncKey = payload.syncKey ?? this.body?.syncKey ?? NAVIGATION_SYNC_STORAGE_KEY;
      const currentSync = this.body?.sync ?? createDefaultNavigationSyncState();
      const timestamp = Date.now();
      const nextSync: NavigationSyncState = {
        pendingAssistantInference: payload.pendingAssistantInference,
        revision: currentSync.revision + 1,
        reason: payload.reason !== undefined ? payload.reason : currentSync.reason,
        updatedAt: timestamp,
      };
      const op: NavigationSessionQueuedStorageOp = {
        kind: 'set',
        operation: 'set-sync',
        storagePayload: { key: syncKey, value: nextSync },
        syncResult: { sync: nextSync, timestamp },
      };

      this.updateDisposition({
        syncKey,
        sync: nextSync,
        ...this.buildDispatchOrQueuePatch(op),
      });
    }
  }

  private handleGetHistory(signal: Signal): void {
    const payload = (signal?.value ?? {}) as NavigationSessionGetHistoryPayload;
    const session = this.body?.session ?? createEmptyNavigationSession();
    const limit = payload?.limit ?? session.history.length;
    const sliced = limit > 0 ? session.history.slice(-limit) : [];

    this.updateDisposition({
      pendingHistoryResult: {
        ...(payload?.requestId ? { requestId: payload.requestId } : {}),
        sessionId: session.id,
        currentTabId: session.currentTabId,
        currentWindowId: session.currentWindowId,
        history: sliced,
        lastQuery: getLatestSearchQuery(session),
        timestamp: Date.now(),
      },
      historyEventId: (this.body?.historyEventId ?? 0) + 1,
    });
  }

  private handleClear(signal: Signal): void {
    const payload = (signal?.value ?? {}) as NavigationSessionClearPayload;
    const sessionKey = payload?.sessionKey ?? this.body?.sessionKey ?? NAVIGATION_SESSION_STORAGE_KEY;
    const syncKey = payload?.syncKey ?? this.body?.syncKey ?? NAVIGATION_SYNC_STORAGE_KEY;
    const currentSession = this.body?.session ?? createEmptyNavigationSession();
    const nextSession = payload?.preserveHistory
      ? {
          ...currentSession,
          currentTabId: null,
          currentWindowId: null,
        }
      : createEmptyNavigationSession();
    const timestamp = Date.now();
    const nextSync: NavigationSyncState = {
      pendingAssistantInference: false,
      revision: (this.body?.sync?.revision ?? 0) + 1,
      reason: 'cleared',
      updatedAt: timestamp,
    };
    const op: NavigationSessionQueuedStorageOp = {
      kind: 'set',
      operation: 'clear',
      storagePayload: {
        entries: {
          [sessionKey]: nextSession,
          [syncKey]: nextSync,
        },
      },
      savedResult: {
        session: nextSession,
        sync: nextSync,
        latestVisit:
          nextSession.history.length > 0
            ? nextSession.history[nextSession.history.length - 1]
            : null,
        reason: 'cleared',
        timestamp,
      },
    };

    this.updateDisposition({
      sessionKey,
      syncKey,
      session: nextSession,
      sync: nextSync,
      ...this.buildDispatchOrQueuePatch(op),
    });
  }

  private handleStorageGot(signal: Signal): void {
    const activeOp = this.body?.activeStorageOp;
    if (activeOp && activeOp.kind === 'get') {
      const raw = (signal?.value ?? {}) as {
        key?: string;
        value?: unknown;
        entries?: Record<string, unknown>;
      };
      const entries: Record<string, unknown> =
        raw.entries && typeof raw.entries === 'object'
          ? raw.entries
          : raw.key
            ? { [raw.key]: raw.value }
            : {};
      const sessionKey = this.body?.sessionKey ?? NAVIGATION_SESSION_STORAGE_KEY;
      const syncKey = this.body?.syncKey ?? NAVIGATION_SYNC_STORAGE_KEY;
      const session = normalizeNavigationSession(entries[sessionKey]);
      const sync = normalizeNavigationSyncState(entries[syncKey]);
      const timestamp = Date.now();

      this.updateDisposition({
        session,
        sync,
        pendingHydratedResult: { session, sync, timestamp },
        hydratedEventId: (this.body?.hydratedEventId ?? 0) + 1,
        ...this.buildAdvanceQueuePatch(),
      });
    }
  }

  private handleStorageSetCompleted(_signal: Signal): void {
    const activeOp = this.body?.activeStorageOp;
    if (activeOp && activeOp.kind === 'set') {
      if (activeOp.syncResult) {
        this.updateDisposition({
          pendingSyncResult: activeOp.syncResult,
          syncEventId: (this.body?.syncEventId ?? 0) + 1,
          ...this.buildAdvanceQueuePatch(),
        });
      } else if (activeOp.savedResult) {
        this.updateDisposition({
          pendingSavedResult: activeOp.savedResult,
          savedEventId: (this.body?.savedEventId ?? 0) + 1,
          ...this.buildAdvanceQueuePatch(),
        });
      } else {
        this.updateDisposition(this.buildAdvanceQueuePatch());
      }
    }
  }

  private handleStorageError(signal: Signal): void {
    const activeOp = this.body?.activeStorageOp;
    const raw = (signal?.value ?? {}) as { operation?: string; message?: string };
    const operation = activeOp?.operation ?? raw.operation ?? 'storage';
    const message = raw.message ?? 'Storage capability operation failed';

    this.updateDisposition({
      lastError: { operation, message, timestamp: Date.now() },
      errorEventId: (this.body?.errorEventId ?? 0) + 1,
      ...this.buildAdvanceQueuePatch(),
    });
  }

  @onDispositionChanged<number>('storageGetEventId')
  private onStorageGetEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingStorageGetPayload;
    if (eventId && payload) {
      this.pulse(StorageSignalType.GET, payload);
    }
  }

  @onDispositionChanged<number>('storageSetEventId')
  private onStorageSetEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingStorageSetPayload;
    if (eventId && payload) {
      this.pulse(StorageSignalType.SET, payload);
    }
  }

  @onDispositionChanged<number>('hydratedEventId')
  private onHydratedEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingHydratedResult;
    if (eventId && result) {
      this.pulse(SignalType.HYDRATED, result);
    }
  }

  @onDispositionChanged<number>('savedEventId')
  private onSavedEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingSavedResult;
    if (eventId && result) {
      this.pulse(SignalType.SAVED, result);
    }
  }

  @onDispositionChanged<number>('syncEventId')
  private onSyncEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingSyncResult;
    if (eventId && result) {
      this.pulse(SignalType.SYNC_UPDATED, result);
    }
  }

  @onDispositionChanged<number>('historyEventId')
  private onHistoryEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingHistoryResult;
    if (eventId && result) {
      this.pulse(SignalType.HISTORY, result);
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(eventId?: number): void {
    const error = this.body?.lastError;
    if (eventId && error) {
      this.pulse(SignalType.ERROR, error);
    }
  }
}

export default NavigationSessionUca;
