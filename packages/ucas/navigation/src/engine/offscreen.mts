import {
  Uca,
  onDispositionChanged,
  type Cooky,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  Communication,
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine/offscreen';
import {
  DataType as StorageDataType,
  SignalType as StorageSignalType,
} from '@nhiko/capability-storage/constants';
import { OffscreenStorage } from '@nhiko/capability-storage/engine/offscreen';
import {
  AIM,
  DataType,
  NAVIGATION_DEFAULT_LANGUAGE,
  NAVIGATION_INTERNAL_CALL_NAMES,
  NAVIGATION_SESSION_STORAGE_KEY,
  NAVIGATION_STORAGE_EVENTS,
  NAVIGATION_SYNC_STORAGE_KEY,
  OFFSCREEN_ID,
  SignalType,
} from '../constants.mjs';
import {
  appendOrUpdateNavigationVisit,
  createDefaultNavigationSyncState,
  createEmptyNavigationSession,
  getLatestSearchQuery,
  normalizeNavigationSession,
  normalizeNavigationSyncState,
  recordNavigationHistoryInterpretation,
  resolvePreviousHistoryUrl,
  summarizeNavigationActionOutcome,
  summarizeNavigationPageUpdate,
} from '../helpers.mjs';
import {
  navigationCancelPayloadSchema,
  navigationCancelledResultSchema,
  navigationCompletedResultSchema,
  navigationEngineEventSchema,
  navigationEngineResultSchema,
  navigationExecutePayloadSchema,
  navigationFailedResultSchema,
  navigationGetSessionPayloadSchema,
  navigationPageChangedResultSchema,
  navigationRecordInterpretationPayloadSchema,
  navigationSessionUpdatedResultSchema,
  navigationSetSyncPayloadSchema,
  navigationSyncUpdatedResultSchema,
} from '../schema.mjs';
import type {
  NavigationCancelPayload,
  NavigationEngineEvent,
  NavigationEngineResult,
  NavigationExecutePayload,
  NavigationQueuedStorageOp,
  NavigationRecordInterpretationPayload,
  NavigationSessionData,
  NavigationSetSyncPayload,
  NavigationSyncState,
  NavigationToolName,
  OffscreenNavigationBody,
} from '../types.mjs';

function isPageLoadingTool(tool: NavigationToolName): boolean {
  return (
    tool === 'search' ||
    tool === 'navigate' ||
    tool === 'open_tab' ||
    tool === 'back' ||
    tool === 'forward' ||
    tool === 'reload'
  );
}

export class OffscreenNavigationUca extends Uca<OffscreenNavigationBody> {
  static readonly __ID__: string = OFFSCREEN_ID;
  static readonly AIM: string = AIM;

  static override disposition: Disposition<OffscreenNavigationBody> = {
    aim: {
      description: OffscreenNavigationUca.AIM,
      body: {} as OffscreenNavigationBody,
    },
    reactTo: [
      SignalType.EXECUTE,
      SignalType.CANCEL,
      SignalType.SET_SYNC,
      SignalType.GET_SESSION,
      SignalType.RECORD_INTERPRETATION,
      StorageSignalType.GOT,
      StorageSignalType.SET_COMPLETED,
      StorageSignalType.ERROR,
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      {
        signal: SignalType.EXECUTE,
        type: DataType.EXECUTE_PAYLOAD,
        schema: navigationExecutePayloadSchema,
        description: 'Execute a concrete browser navigation or tab/window tool deterministically',
        handler: OffscreenNavigationUca.prototype.handleExecute,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        schema: navigationCancelPayloadSchema,
        description: 'Abort active navigation load and clear pending Assistant sync flag',
        handler: OffscreenNavigationUca.prototype.handleCancel,
      },
      {
        signal: SignalType.SET_SYNC,
        type: DataType.SET_SYNC_PAYLOAD,
        schema: navigationSetSyncPayloadSchema,
        description: 'Persist or clear pendingAssistantInference flag in nhiko:navigation:sync Storage',
        handler: OffscreenNavigationUca.prototype.handleSetSync,
      },
      {
        signal: SignalType.GET_SESSION,
        type: DataType.GET_SESSION_PAYLOAD,
        schema: navigationGetSessionPayloadSchema,
        description: 'Emit current NavigationSession and sync state snapshot',
        handler: OffscreenNavigationUca.prototype.handleGetSession,
      },
      {
        signal: SignalType.RECORD_INTERPRETATION,
        type: DataType.RECORD_INTERPRETATION_PAYLOAD,
        schema: navigationRecordInterpretationPayloadSchema,
        description: 'Persist visual and DOM interpretation into the matching NavigationSession history entry',
        handler: OffscreenNavigationUca.prototype.handleRecordInterpretation,
      },
      {
        signal: StorageSignalType.GOT,
        type: StorageDataType.GOT,
        description: 'Hydrate persisted NavigationSession and sync state from Storage capability',
        handler: OffscreenNavigationUca.prototype.handleStorageGot,
      },
      {
        signal: StorageSignalType.SET_COMPLETED,
        type: StorageDataType.SET_COMPLETED,
        description: 'React to persisted NavigationSession and sync writes from Storage capability',
        handler: OffscreenNavigationUca.prototype.handleStorageSetCompleted,
      },
      {
        signal: StorageSignalType.ERROR,
        type: StorageDataType.ERROR,
        description: 'Log Navigation Storage capability errors',
        handler: OffscreenNavigationUca.prototype.handleStorageError,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Receive navigation.result and navigation.event signals from EngineNavigationUca',
        handler: OffscreenNavigationUca.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      {
        signal: SignalType.COMPLETED,
        type: DataType.COMPLETED_RESULT,
        schema: navigationCompletedResultSchema,
        description: 'Emit completed navigation or live tab/window/history query outcome to Brain',
      },
      {
        signal: SignalType.PAGE_CHANGED,
        type: DataType.PAGE_CHANGED_RESULT,
        schema: navigationPageChangedResultSchema,
        description: 'Emit settled assisted or manual page visit with NavigationSession to Brain',
      },
      {
        signal: SignalType.SESSION_UPDATED,
        type: DataType.SESSION_UPDATED_RESULT,
        schema: navigationSessionUpdatedResultSchema,
        description: 'Emit NavigationSession state change (hydration or active ref cleanup)',
      },
      {
        signal: SignalType.SYNC_UPDATED,
        type: DataType.SYNC_UPDATED_RESULT,
        schema: navigationSyncUpdatedResultSchema,
        description: 'Emit nhiko:navigation:sync flag update to Brain',
      },
      {
        signal: SignalType.CANCELLED,
        type: DataType.CANCELLED_RESULT,
        schema: navigationCancelledResultSchema,
        description: 'Confirm navigation cancellation cleanly',
      },
      {
        signal: SignalType.FAILED,
        type: DataType.FAILED_RESULT,
        schema: navigationFailedResultSchema,
        description: 'Emit deterministic Chrome API failure to Brain',
      },
      {
        signal: StorageSignalType.GET,
        type: StorageDataType.GET,
        description: 'Hydrate NavigationSession and sync state from Storage capability',
      },
      {
        signal: StorageSignalType.SET,
        type: StorageDataType.SET,
        description: 'Persist NavigationSession and sync state via Storage capability',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Dispatch navigation.call commands to EngineNavigationUca via Session Storage',
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenStorage),
    ];
  }

  public constructor(id: string = OffscreenNavigationUca.__ID__) {
    super(id);
  }

  private buildDispatchOrQueuePatch(
    op: NavigationQueuedStorageOp,
  ): Partial<OffscreenNavigationBody> {
    const hasActiveOp = Boolean(this.body?.activeStorageOp);
    const currentQueue = this.body?.pendingStorageQueue ?? [];
    let patch: Partial<OffscreenNavigationBody>;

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

  private buildAdvanceStorageQueuePatch(): Partial<OffscreenNavigationBody> {
    const queue = this.body?.pendingStorageQueue ?? [];
    let patch: Partial<OffscreenNavigationBody> = {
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

  protected override onReady(): void {
    const sessionKey = this.body?.sessionKey ?? NAVIGATION_SESSION_STORAGE_KEY;
    const syncKey = this.body?.syncKey ?? NAVIGATION_SYNC_STORAGE_KEY;
    const op: NavigationQueuedStorageOp = {
      kind: 'get',
      operation: 'hydrate',
      storagePayload: { keys: [sessionKey, syncKey] },
    };
    this.updateDisposition(this.buildDispatchOrQueuePatch(op));
  }

  private buildExecutePatch(payload: NavigationExecutePayload): Partial<OffscreenNavigationBody> {
    return this.body?.activeCallId
      ? { pendingQueue: [...(this.body?.pendingQueue ?? []), payload] }
      : this.buildStartExecutionPatch(payload, [...(this.body?.pendingQueue ?? [])]);
  }

  private handleExecute(signal: Signal): void {
    const parsed = navigationExecutePayloadSchema.safeParse(signal?.value);
    const session = this.body?.session ?? createEmptyNavigationSession();
    const patch: Partial<OffscreenNavigationBody> = parsed.success
      ? this.buildExecutePatch(parsed.data)
      : {
          pendingFailedResult: {
            operation: 'navigation.execute',
            message: parsed.error.message,
            session,
            timestamp: Date.now(),
          },
          failedEventId: (this.body?.failedEventId ?? 0) + 1,
        };
    this.updateDisposition(patch);
  }

  private isDuplicateActiveSearch(
    payload: NavigationExecutePayload,
    session: NavigationSessionData,
  ): boolean {
    const lastQuery = (session.history[session.history.length - 1]?.query ?? '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
    const nextQuery =
      payload.tool === 'search' && typeof payload.args.query === 'string'
        ? payload.args.query.trim().toLowerCase().replace(/\s+/g, ' ')
        : '';
    return Boolean(
      payload.tool === 'search' &&
        session.currentTabId !== null &&
        !payload.args.newTab &&
        nextQuery.length > 0 &&
        nextQuery === lastQuery,
    );
  }

  private buildSkippedNavigationPatch(params: {
    payload: NavigationExecutePayload;
    lang: string;
    nextToken: number;
    remainingQueue: NavigationExecutePayload[];
    session: NavigationSessionData;
    sync: NavigationSyncState;
    data: Record<string, unknown>;
  }): Partial<OffscreenNavigationBody> {
    return {
      language: params.lang,
      requestToken: params.nextToken,
      ...this.buildAdvanceExecutionQueuePatch(params.remainingQueue, params.session),
      pendingCompletedResult: {
        ...(params.payload.requestId ? { requestId: params.payload.requestId } : {}),
        tool: params.payload.tool,
        args: params.payload.tool === 'none' ? {} : params.payload.args,
        summary: '',
        session: { ...params.session, aim: null },
        sync: params.sync,
        data: params.data,
        timestamp: Date.now(),
      },
      completedEventId: (this.body?.completedEventId ?? 0) + 1,
    };
  }

  private buildHistoryQueryPatch(params: {
    payload: NavigationExecutePayload;
    lang: string;
    nextToken: number;
    remainingQueue: NavigationExecutePayload[];
    session: NavigationSessionData;
    sync: NavigationSyncState;
  }): Partial<OffscreenNavigationBody> {
    const limit =
      typeof params.payload.args.limit === 'number' && Number.isInteger(params.payload.args.limit)
        ? params.payload.args.limit
        : params.session.history.length;
    const slicedHistory = limit > 0 ? params.session.history.slice(-limit) : [];
    const liveData: Record<string, unknown> = {
      history: slicedHistory,
      lastQuery: getLatestSearchQuery(params.session),
      currentTabId: params.session.currentTabId,
      currentWindowId: params.session.currentWindowId,
    };
    return {
      language: params.lang,
      requestToken: params.nextToken,
      ...this.buildAdvanceExecutionQueuePatch(params.remainingQueue, params.session),
      pendingCompletedResult: {
        ...(params.payload.requestId ? { requestId: params.payload.requestId } : {}),
        tool: 'get_navigation_history',
        args: params.payload.args,
        summary: summarizeNavigationActionOutcome('get_navigation_history', liveData, params.lang),
        session: { ...params.session, aim: null },
        sync: params.sync,
        data: liveData,
        timestamp: Date.now(),
      },
      completedEventId: (this.body?.completedEventId ?? 0) + 1,
    };
  }

  private buildEngineCallExecutionPatch(params: {
    payload: NavigationExecutePayload;
    lang: string;
    nextToken: number;
    remainingQueue: NavigationExecutePayload[];
    session: NavigationSessionData;
  }): Partial<OffscreenNavigationBody> {
    const visitContext = params.payload.context?.trim() || params.payload.tool;
    const callId = `nav_call_${Date.now()}_${params.nextToken}`;
    const query =
      params.payload.tool === 'search' && typeof params.payload.args.query === 'string'
        ? params.payload.args.query.trim()
        : null;
    const fallbackUrl =
      params.payload.tool === 'back' && typeof params.payload.args.fallbackUrl !== 'string'
        ? resolvePreviousHistoryUrl(params.session)
        : null;
    const effectiveArgs: Record<string, unknown> = fallbackUrl
      ? { ...params.payload.args, fallbackUrl }
      : params.payload.args;
    const sessionWithAim: NavigationSessionData = {
      ...params.session,
      aim: visitContext,
    };
    console.info(
      `[OffscreenNavigation] ⚡ execute ${params.payload.tool}:`,
      JSON.stringify(effectiveArgs),
    );
    return {
      language: params.lang,
      requestToken: params.nextToken,
      session: sessionWithAim,
      activeExecute: params.payload,
      pendingQueue: params.remainingQueue,
      activeCallId: callId,
      activeTool: params.payload.tool,
      activeArgs: effectiveArgs,
      pendingVisitContext: visitContext,
      pendingQuery: query,
      pendingEngineCall: {
        callId,
        requestId: params.payload.requestId,
        name: params.payload.tool,
        args: effectiveArgs,
        context: visitContext,
        query,
        timestamp: Date.now(),
      },
      engineCallEventId: (this.body?.engineCallEventId ?? 0) + 1,
    };
  }

  private buildStartExecutionPatch(
    payload: NavigationExecutePayload,
    remainingQueue: NavigationExecutePayload[],
    sessionOverride?: NavigationSessionData,
  ): Partial<OffscreenNavigationBody> {
    const lang = payload.language ?? this.body?.language ?? NAVIGATION_DEFAULT_LANGUAGE;
    const nextToken = (this.body?.requestToken ?? 0) + 1;
    const session = sessionOverride ?? this.body?.session ?? createEmptyNavigationSession();
    const sync = this.body?.sync ?? createDefaultNavigationSyncState();

    return payload.tool === 'none'
      ? this.buildSkippedNavigationPatch({
          payload,
          lang,
          nextToken,
          remainingQueue,
          session,
          sync,
          data: { skipped: true },
        })
      : payload.tool === 'get_navigation_history'
        ? this.buildHistoryQueryPatch({
            payload,
            lang,
            nextToken,
            remainingQueue,
            session,
            sync,
          })
        : this.isDuplicateActiveSearch(payload, session)
          ? this.buildSkippedNavigationPatch({
              payload,
              lang,
              nextToken,
              remainingQueue,
              session,
              sync,
              data: { skipped: true, duplicateSearch: true },
            })
          : this.buildEngineCallExecutionPatch({
              payload,
              lang,
              nextToken,
              remainingQueue,
              session,
            });
  }

  private buildAdvanceExecutionQueuePatch(
    queue: NavigationExecutePayload[],
    session: NavigationSessionData,
  ): Partial<OffscreenNavigationBody> {
    let patch: Partial<OffscreenNavigationBody>;
    if (queue.length > 0) {
      const [nextPayload, ...rest] = queue;
      patch = this.buildStartExecutionPatch(nextPayload, rest, session);
    } else {
      patch = {
        session: { ...session, aim: null },
        activeExecute: null,
        pendingQueue: [],
        activeCallId: null,
        activeTool: null,
        activeArgs: null,
        pendingVisitContext: null,
        pendingQuery: null,
      };
    }
    return patch;
  }

  private buildPersistSessionOp(
    operation: 'update-active-ref' | 'record-visit' | 'record-interpretation',
    session: NavigationSessionData,
  ): NavigationQueuedStorageOp {
    const sessionKey = this.body?.sessionKey ?? NAVIGATION_SESSION_STORAGE_KEY;
    return {
      kind: 'set',
      operation,
      storagePayload: { key: sessionKey, value: session },
    };
  }

  private buildPersistSyncOp(
    nextSync: NavigationSyncState,
    timestamp: number,
  ): NavigationQueuedStorageOp {
    const syncKey = this.body?.syncKey ?? NAVIGATION_SYNC_STORAGE_KEY;
    return {
      kind: 'set',
      operation: 'set-sync',
      storagePayload: { key: syncKey, value: nextSync },
      syncUpdatedResult: { sync: nextSync, timestamp },
    };
  }

  private handleCancel(signal: Signal): void {
    const payload = (signal?.value ?? {}) as NavigationCancelPayload;
    const reason = payload?.reason ?? 'user-cancelled';
    const nextToken = (this.body?.requestToken ?? 0) + 1;
    const timestamp = Date.now();
    const session = {
      ...(this.body?.session ?? createEmptyNavigationSession()),
      aim: null,
    };
    const currentSync = this.body?.sync ?? createDefaultNavigationSyncState();
    const nextSync: NavigationSyncState = {
      pendingAssistantInference: false,
      revision: currentSync.revision + 1,
      reason,
      updatedAt: timestamp,
    };
    const priorRequestId = this.body?.activeExecute?.requestId;

    console.info('[OffscreenNavigation] 🛑 cancel:', reason);

    this.updateDisposition({
      session,
      requestToken: nextToken,
      activeExecute: null,
      pendingQueue: [],
      activeCallId: null,
      activeTool: null,
      activeArgs: null,
      pendingVisitContext: null,
      pendingQuery: null,
      sync: nextSync,
      ...this.buildDispatchOrQueuePatch(this.buildPersistSyncOp(nextSync, timestamp)),
      pendingEngineCall: {
        callId: `nav_cancel_${timestamp}_${nextToken}`,
        requestId: priorRequestId,
        name: NAVIGATION_INTERNAL_CALL_NAMES.CANCEL_NAVIGATION,
        args: { reason },
        timestamp,
      },
      engineCallEventId: (this.body?.engineCallEventId ?? 0) + 1,
      pendingCancelledResult: {
        ...(priorRequestId ? { requestId: priorRequestId } : {}),
        reason,
        session,
        sync: nextSync,
        timestamp,
      },
      cancelledEventId: (this.body?.cancelledEventId ?? 0) + 1,
    });
  }

  private buildSetSyncPatch(payload: NavigationSetSyncPayload): Partial<OffscreenNavigationBody> {
    const currentSync = this.body?.sync ?? createDefaultNavigationSyncState();
    const timestamp = Date.now();
    const isPipOpened = payload.reason === 'pip-opened';
    const nextToken = (this.body?.requestToken ?? 0) + 1;
    const nextSync: NavigationSyncState = {
      pendingAssistantInference: payload.pendingAssistantInference,
      revision: currentSync.revision + 1,
      reason: payload.reason !== undefined ? payload.reason : currentSync.reason,
      updatedAt: timestamp,
    };
    const syncOp = this.buildPersistSyncOp(nextSync, timestamp);
    let patch: Partial<OffscreenNavigationBody>;

    if (isPipOpened) {
      const currentSession = this.body?.session ?? createEmptyNavigationSession();
      const resetSession: NavigationSessionData = {
        ...currentSession,
        aim: null,
        currentTabId: null,
        currentWindowId: null,
        history: [],
      };
      const sessionOp = this.buildPersistSessionOp('update-active-ref', resetSession);
      const hasActiveOp = Boolean(this.body?.activeStorageOp);
      const currentQueue = this.body?.pendingStorageQueue ?? [];
      const storagePatch: Partial<OffscreenNavigationBody> = hasActiveOp
        ? { pendingStorageQueue: [...currentQueue, syncOp, sessionOp] }
        : {
            activeStorageOp: syncOp,
            pendingStorageQueue: [...currentQueue, sessionOp],
            pendingStorageSetPayload: syncOp.storagePayload,
            storageSetEventId: (this.body?.storageSetEventId ?? 0) + 1,
          };

      patch = {
        session: resetSession,
        sync: nextSync,
        requestToken: nextToken,
        ...storagePatch,
        pendingEngineCall: {
          callId: `nav_reset_${timestamp}_${nextToken}`,
          name: NAVIGATION_INTERNAL_CALL_NAMES.RESET_EXPLORE_CONTEXT,
          args: { reason: 'pip-opened' },
          timestamp,
        },
        engineCallEventId: (this.body?.engineCallEventId ?? 0) + 1,
        pendingSessionUpdatedResult: {
          session: resetSession,
          sync: nextSync,
          reason: 'pip-opened',
          timestamp,
        },
        sessionUpdatedEventId: (this.body?.sessionUpdatedEventId ?? 0) + 1,
      };
    } else {
      patch = {
        sync: nextSync,
        ...this.buildDispatchOrQueuePatch(syncOp),
      };
    }

    return patch;
  }

  private handleSetSync(signal: Signal): void {
    const parsed = navigationSetSyncPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      this.updateDisposition(this.buildSetSyncPatch(parsed.data as NavigationSetSyncPayload));
    }
  }

  private handleGetSession(_signal: Signal): void {
    const session = this.body?.session ?? createEmptyNavigationSession();
    const sync = this.body?.sync ?? createDefaultNavigationSyncState();
    this.updateDisposition({
      pendingSessionUpdatedResult: {
        session,
        sync,
        reason: 'session-requested',
        timestamp: Date.now(),
      },
      sessionUpdatedEventId: (this.body?.sessionUpdatedEventId ?? 0) + 1,
    });
  }

  private buildRecordInterpretationPatch(
    payload: NavigationRecordInterpretationPayload,
  ): Partial<OffscreenNavigationBody> | null {
    const session = this.body?.session ?? createEmptyNavigationSession();
    const sync = this.body?.sync ?? createDefaultNavigationSyncState();
    const { session: nextSession, updated } = recordNavigationHistoryInterpretation(
      session,
      payload,
    );
    return updated
      ? {
          session: nextSession,
          ...this.buildDispatchOrQueuePatch(
            this.buildPersistSessionOp('record-interpretation', nextSession),
          ),
          pendingSessionUpdatedResult: {
            session: nextSession,
            sync,
            reason: 'interpretation-recorded',
            timestamp: Date.now(),
          },
          sessionUpdatedEventId: (this.body?.sessionUpdatedEventId ?? 0) + 1,
        }
      : null;
  }

  private handleRecordInterpretation(signal: Signal): void {
    const parsed = navigationRecordInterpretationPayloadSchema.safeParse(signal?.value);
    const patch = parsed.success ? this.buildRecordInterpretationPatch(parsed.data) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleStorageGot(signal: Signal): void {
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
    const sanitizedSession =
      session.currentTabId !== null && session.currentWindowId === session.currentTabId
        ? { ...session, currentWindowId: null }
        : session;
    const sync = normalizeNavigationSyncState(entries[syncKey]);

    this.updateDisposition({
      session: sanitizedSession,
      sync,
      pendingSessionUpdatedResult: {
        session: sanitizedSession,
        sync,
        reason: 'hydrated',
        timestamp: Date.now(),
      },
      sessionUpdatedEventId: (this.body?.sessionUpdatedEventId ?? 0) + 1,
      ...this.buildAdvanceStorageQueuePatch(),
    });
  }

  private handleStorageSetCompleted(_signal: Signal): void {
    const activeOp = this.body?.activeStorageOp;
    if (activeOp && activeOp.kind === 'set') {
      const advancePatch = this.buildAdvanceStorageQueuePatch();
      this.updateDisposition(
        activeOp.syncUpdatedResult
          ? {
              pendingSyncUpdatedResult: activeOp.syncUpdatedResult,
              syncUpdatedEventId: (this.body?.syncUpdatedEventId ?? 0) + 1,
              ...advancePatch,
            }
          : advancePatch,
      );
    }
  }

  private handleStorageError(signal: Signal): void {
    const activeOp = this.body?.activeStorageOp;
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    if (err?.message) {
      console.warn(
        `[OffscreenNavigation] Storage error (${activeOp?.operation ?? err.operation ?? 'unknown'}):`,
        err.message,
      );
    }
    this.updateDisposition(this.buildAdvanceStorageQueuePatch());
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleEngineResultStorageChanged(signal as Signal<NavigationEngineResult>);
    this.handleEngineEventStorageChanged(signal as Signal<NavigationEngineEvent>);
  }

  private buildEngineFailurePatch(
    result: NavigationEngineResult,
    activeTool: NavigationToolName,
    activeExecute: NavigationExecutePayload | null | undefined,
    remainingQueue: NavigationExecutePayload[],
    nextSession: NavigationSessionData,
  ): Partial<OffscreenNavigationBody> {
    return {
      ...this.buildAdvanceExecutionQueuePatch(remainingQueue, nextSession),
      pendingFailedResult: {
        ...(activeExecute?.requestId ? { requestId: activeExecute.requestId } : {}),
        tool: activeTool,
        operation: activeTool,
        message: result.error ?? 'Browser navigation command failed',
        session: { ...nextSession, aim: null },
        timestamp: result.timestamp,
      },
      failedEventId: (this.body?.failedEventId ?? 0) + 1,
    };
  }

  private buildImmediateActionCompletedPatch(
    result: NavigationEngineResult,
    activeTool: NavigationToolName,
    activeExecute: NavigationExecutePayload | null | undefined,
    remainingQueue: NavigationExecutePayload[],
    nextSession: NavigationSessionData,
    sync: NavigationSyncState,
  ): Partial<OffscreenNavigationBody> {
    const clearedSession: NavigationSessionData = { ...nextSession, aim: null };
    const shouldPersistSession = activeTool !== 'capture_screen';
    return {
      ...(shouldPersistSession
        ? this.buildDispatchOrQueuePatch(this.buildPersistSessionOp('update-active-ref', clearedSession))
        : {}),
      ...this.buildAdvanceExecutionQueuePatch(remainingQueue, clearedSession),
      pendingCompletedResult: {
        ...(activeExecute?.requestId ? { requestId: activeExecute.requestId } : {}),
        tool: activeTool,
        args: this.body?.activeArgs ?? {},
        summary: summarizeNavigationActionOutcome(
          activeTool,
          result.data,
          this.body?.language ?? NAVIGATION_DEFAULT_LANGUAGE,
        ),
        session: clearedSession,
        sync,
        data: result.data,
        timestamp: result.timestamp,
      },
      completedEventId: (this.body?.completedEventId ?? 0) + 1,
    };
  }

  private buildMatchedEngineResultPatch(
    result: NavigationEngineResult,
    activeTool: NavigationToolName,
  ): Partial<OffscreenNavigationBody> {
    const session = this.body?.session ?? createEmptyNavigationSession();
    const sync = this.body?.sync ?? createDefaultNavigationSyncState();
    const nextSession: NavigationSessionData = {
      ...session,
      currentTabId: result.tabId !== undefined ? result.tabId : session.currentTabId,
      currentWindowId:
        result.windowId !== undefined ? result.windowId : session.currentWindowId,
    };
    const remainingQueue = [...(this.body?.pendingQueue ?? [])];
    const awaitsPageLoad =
      isPageLoadingTool(activeTool) && result.data?.immediateComplete !== true;
    return !result.ok
      ? this.buildEngineFailurePatch(
          result,
          activeTool,
          this.body?.activeExecute,
          remainingQueue,
          nextSession,
        )
      : awaitsPageLoad
        ? {
            session: nextSession,
            ...this.buildDispatchOrQueuePatch(
              this.buildPersistSessionOp('update-active-ref', nextSession),
            ),
          }
        : this.buildImmediateActionCompletedPatch(
            result,
            activeTool,
            this.body?.activeExecute,
            remainingQueue,
            nextSession,
            sync,
          );
  }

  @onStorageChanged<NavigationEngineResult>(NAVIGATION_STORAGE_EVENTS.RESULT)
  private handleEngineResultStorageChanged(signal: Signal<NavigationEngineResult>): void {
    const parsed = navigationEngineResultSchema.safeParse(signal?.value);
    const activeTool = this.body?.activeTool;
    const isMatchingCall = Boolean(
      parsed.success && this.body?.activeCallId && parsed.data.callId === this.body.activeCallId,
    );
    if (parsed.success && isMatchingCall && activeTool) {
      this.updateDisposition(this.buildMatchedEngineResultPatch(parsed.data, activeTool));
    }
  }

  private buildEnginePageChangedPatch(
    event: NavigationEngineEvent,
    session: NavigationSessionData,
    sync: NavigationSyncState,
  ): Partial<OffscreenNavigationBody> {
    const url = event.url ?? '';
    const isAssisted =
      event.source === 'assisted' &&
      (!event.assistedCallId || event.assistedCallId === this.body?.activeCallId);
    const title = event.title?.trim() || url;
    const query = event.query ?? (isAssisted ? (this.body?.pendingQuery ?? null) : null);
    const context = isAssisted
      ? (this.body?.pendingVisitContext?.trim() || `Assisted navigation to ${title}`)
      : query
        ? `Manual user search: ${query}`
        : `Manual user visit to ${title}`;
    const remainingQueue = isAssisted ? [...(this.body?.pendingQueue ?? [])] : [];
    const { session: updatedSession } = appendOrUpdateNavigationVisit(session, {
      aim: isAssisted && remainingQueue.length === 0 ? null : session.aim,
      tabId: event.tabId,
      windowId: event.windowId,
      url,
      title,
      query,
      context,
    });
    const summary = summarizeNavigationPageUpdate({
      source: isAssisted ? 'assisted' : 'manual',
      title,
      url,
      query,
      context,
      language: this.body?.language,
    });

    return {
      session: updatedSession,
      ...(isAssisted ? this.buildAdvanceExecutionQueuePatch(remainingQueue, updatedSession) : {}),
      ...this.buildDispatchOrQueuePatch(this.buildPersistSessionOp('record-visit', updatedSession)),
      pendingPageChangedResult: {
        source: isAssisted ? 'assisted' : 'manual',
        tabId: event.tabId,
        windowId: event.windowId,
        url,
        title,
        query,
        context,
        summary,
        session: updatedSession,
        sync,
        timestamp: event.timestamp,
      },
      pageChangedEventId: (this.body?.pageChangedEventId ?? 0) + 1,
    };
  }

  private buildEngineRemovedRefPatch(
    event: NavigationEngineEvent,
    session: NavigationSessionData,
    sync: NavigationSyncState,
  ): Partial<OffscreenNavigationBody> {
    const updatedSession: NavigationSessionData = {
      ...session,
      currentTabId: event.tabId,
      currentWindowId: event.windowId,
    };
    return {
      session: updatedSession,
      ...this.buildDispatchOrQueuePatch(
        this.buildPersistSessionOp('update-active-ref', updatedSession),
      ),
      pendingSessionUpdatedResult: {
        session: updatedSession,
        sync,
        reason: event.kind,
        timestamp: event.timestamp,
      },
      sessionUpdatedEventId: (this.body?.sessionUpdatedEventId ?? 0) + 1,
    };
  }

  @onStorageChanged<NavigationEngineEvent>(NAVIGATION_STORAGE_EVENTS.EVENT)
  private handleEngineEventStorageChanged(signal: Signal<NavigationEngineEvent>): void {
    const parsed = navigationEngineEventSchema.safeParse(signal?.value);
    const event = parsed.success ? parsed.data : null;
    const session = this.body?.session ?? createEmptyNavigationSession();
    const sync = this.body?.sync ?? createDefaultNavigationSyncState();

    if (event?.kind === 'page-changed' && event.url) {
      this.updateDisposition(this.buildEnginePageChangedPatch(event, session, sync));
    } else if (event?.kind === 'tab-removed' || event?.kind === 'window-removed') {
      this.updateDisposition(this.buildEngineRemovedRefPatch(event, session, sync));
    }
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

  @onDispositionChanged<number>('engineCallEventId')
  private onEngineCallEventIdChanged(eventId?: number): void {
    const call = this.body?.pendingEngineCall;
    if (eventId && call) {
      this.pulse(CommunicationSignalType.SET, {
        event: NAVIGATION_STORAGE_EVENTS.CALL,
        value: call,
      });
    }
  }

  @onDispositionChanged<number>('completedEventId')
  private onCompletedEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingCompletedResult;
    if (eventId && result) {
      this.pulse(SignalType.COMPLETED, result);
    }
  }

  @onDispositionChanged<number>('pageChangedEventId')
  private onPageChangedEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingPageChangedResult;
    if (eventId && result) {
      this.pulse(SignalType.PAGE_CHANGED, result);
    }
  }

  @onDispositionChanged<number>('sessionUpdatedEventId')
  private onSessionUpdatedEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingSessionUpdatedResult;
    if (eventId && result) {
      this.pulse(SignalType.SESSION_UPDATED, result);
    }
  }

  @onDispositionChanged<number>('syncUpdatedEventId')
  private onSyncUpdatedEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingSyncUpdatedResult;
    if (eventId && result) {
      this.pulse(SignalType.SYNC_UPDATED, result);
    }
  }

  @onDispositionChanged<number>('cancelledEventId')
  private onCancelledEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingCancelledResult;
    if (eventId && result) {
      this.pulse(SignalType.CANCELLED, result);
    }
  }

  @onDispositionChanged<number>('failedEventId')
  private onFailedEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingFailedResult;
    if (eventId && result) {
      this.pulse(SignalType.FAILED, result);
    }
  }
}

export default OffscreenNavigationUca;
