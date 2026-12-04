import {
  Uca,
  onDispositionPresent,
  type Cooky,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine/offscreen';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  DataType as StorageDataType,
  SignalType as StorageSignalType,
} from '@nhiko/capability-storage/constants';
import { OffscreenStorage } from '@nhiko/capability-storage/engine/offscreen';
import {
  NAVIGATION_AIM,
  NAVIGATION_MAX_HISTORY_ENTRIES,
  NAVIGATION_OFFSCREEN_UCA_ID,
  NAVIGATION_SESSION_STORAGE_KEY,
  NAVIGATION_SESSION_TOOLS,
  NAVIGATION_STORAGE_EVENTS,
  NAVIGATION_TOOL_DESCRIPTIONS,
} from '../constants.mts';
import {
  deleteSessionInputSchema,
  getSessionInputSchema,
  navigationBrowserEventPayloadSchema,
  navigationCallResultPayloadSchema,
  navigationCancelledResultSchema,
  navigationCancelPayloadSchema,
  navigationCompletedResultSchema,
  navigationExecutePayloadSchema,
  navigationFailedResultSchema,
  navigationGetSessionPayloadSchema,
  navigationPageChangedResultSchema,
  navigationSessionUpdatedResultSchema,
  setSessionInputSchema,
} from '../schema.mts';
import {
  DataType,
  SignalType,
  type NavigationBrowserEventPayload,
  type NavigationCallPayload,
  type NavigationCallResultPayload,
  type NavigationCancelledResult,
  type NavigationCompletedResult,
  type NavigationExecutePayload,
  type NavigationFailedResult,
  type NavigationHistoryEntry,
  type NavigationPageChangedResult,
  type NavigationSessionData,
  type NavigationSessionUpdatedResult,
  type NavigationStorageRead,
  type NavigationStorageWrite,
  type OffscreenNavigationBody,
} from '../types.mts';

export class OffscreenNavigationUca extends Uca<OffscreenNavigationBody> {
  public static readonly __ID__: string = NAVIGATION_OFFSCREEN_UCA_ID;
  public static override purpose: string = NAVIGATION_AIM;

  public static override disposition: Disposition<OffscreenNavigationBody> = {
    aim: {
      description: NAVIGATION_AIM,
      body: {} as OffscreenNavigationBody,
    },
    reactTo: [
      SignalType.EXECUTE,
      SignalType.CANCEL,
      SignalType.GET_SESSION,
      SignalType.SET_SESSION,
      SignalType.DELETE_SESSION,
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
        description: 'Execute a deterministic navigation, tab, window, or session primitive',
        handler: OffscreenNavigationUca.prototype.handleExecute as never,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        schema: navigationCancelPayloadSchema,
        description: 'Cancel pending navigation queue',
        handler: OffscreenNavigationUca.prototype.handleCancel as never,
      },
      {
        signal: SignalType.GET_SESSION,
        type: DataType.GET_SESSION_PAYLOAD,
        schema: navigationGetSessionPayloadSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.get_session,
        handler: OffscreenNavigationUca.prototype.handleGetSession as never,
      },
      {
        signal: SignalType.SET_SESSION,
        type: DataType.SET_SESSION_PAYLOAD,
        schema: setSessionInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.set_session,
        handler: OffscreenNavigationUca.prototype.handleSetSession as never,
      },
      {
        signal: SignalType.DELETE_SESSION,
        type: DataType.DELETE_SESSION_PAYLOAD,
        schema: deleteSessionInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.delete_session,
        handler: OffscreenNavigationUca.prototype.handleDeleteSession as never,
      },
      {
        signal: StorageSignalType.GOT,
        type: StorageDataType.GOT,
        description: 'Hydrate persisted NavigationSession from Storage',
        handler: OffscreenNavigationUca.prototype.handleStorageGot as never,
      },
      {
        signal: StorageSignalType.SET_COMPLETED,
        type: StorageDataType.SET_COMPLETED,
        description: 'Confirm NavigationSession write completion',
        handler: OffscreenNavigationUca.prototype.handleStorageSetCompleted as never,
      },
      {
        signal: StorageSignalType.ERROR,
        type: StorageDataType.ERROR,
        description: 'Handle Storage read/write error',
        handler: OffscreenNavigationUca.prototype.handleStorageError as never,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: 'communication.changed.event',
        description: 'Receive navigation.result and navigation.event from EngineNavigationUca',
        handler: OffscreenNavigationUca.prototype.handleCommunicationChanged as never,
      },
    ],
    outputs: [
      {
        signal: SignalType.COMPLETED,
        type: DataType.COMPLETED_RESULT,
        schema: navigationCompletedResultSchema,
        description: 'Structured result of a completed navigation tool execution',
      },
      {
        signal: SignalType.PAGE_CHANGED,
        type: DataType.PAGE_CHANGED_RESULT,
        schema: navigationPageChangedResultSchema,
        description: 'Settled browser page change event with updated NavigationSession',
      },
      {
        signal: SignalType.SESSION_UPDATED,
        type: DataType.SESSION_UPDATED_RESULT,
        schema: navigationSessionUpdatedResultSchema,
        description: 'Current persisted NavigationSession snapshot',
      },
      {
        signal: SignalType.CANCELLED,
        type: DataType.CANCELLED_RESULT,
        schema: navigationCancelledResultSchema,
        description: 'Notification that queued navigation calls were cancelled',
      },
      {
        signal: SignalType.FAILED,
        type: DataType.FAILED_RESULT,
        schema: navigationFailedResultSchema,
        description: 'Notification that a navigation operation failed',
      },
      { signal: StorageSignalType.GET, type: StorageDataType.GET, description: 'Read session' },
      { signal: StorageSignalType.SET, type: StorageDataType.SET, description: 'Write session' },
      {
        signal: CommunicationSignalType.SET,
        type: 'communication.set.payload',
        description: 'Publish navigation.call commands to EngineNavigationUca',
      },
    ],
  };

  public constructor(id: string = OffscreenNavigationUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenStorage),
    ];
  }

  protected override onReady(): void {
    this.updateDisposition({
      ready: true,
      session: this.createEmptySession(),
      pendingStorageRead: this.createStorageRead([NAVIGATION_SESSION_STORAGE_KEY]),
    });
  }

  private handleExecute(signal: Signal): void {
    const payload = this.extractPayload(signal?.value);
    const parsed = navigationExecutePayloadSchema.safeParse(payload);
    const patch = parsed.success
      ? this.buildExecutePatch(parsed.data)
      : this.buildFailedPatch('execute', parsed.error.message);
    this.updateDisposition(patch);
  }

  private handleCancel(signal: Signal): void {
    const parsed = navigationCancelPayloadSchema.safeParse(this.extractPayload(signal?.value) ?? {});
    const reason = parsed.success ? parsed.data.reason : undefined;
    const cancelledTools = [
      ...(this.body?.activeExecute ? [this.body.activeExecute.tool] : []),
      ...(this.body?.pendingExecuteQueue ?? []).map((item) => item.tool),
    ];
    this.updateDisposition({
      activeExecute: null,
      pendingExecuteQueue: [],
      pendingEngineCall: null,
      lastCancelled: {
        ...(reason ? { reason } : {}),
        ...(cancelledTools.length > 0 ? { cancelledTools } : {}),
        session: this.resolveSession(),
        timestamp: Date.now(),
      },
    });
  }

  private handleGetSession(signal: Signal): void {
    const parsed = navigationGetSessionPayloadSchema.safeParse(this.extractPayload(signal?.value) ?? {});
    const requestId = parsed.success ? parsed.data.requestId : undefined;
    const parsedInput = getSessionInputSchema.safeParse({});
    if (parsedInput.success) {
      this.updateDisposition({
        lastSessionUpdated: {
          ...(requestId ? { requestId } : {}),
          session: this.resolveSession(),
          timestamp: Date.now(),
        },
      });
    }
  }

  private handleSetSession(signal: Signal): void {
    const payload = this.extractPayload(signal?.value);
    const parsed = setSessionInputSchema.safeParse(payload);
    let patch: Partial<OffscreenNavigationBody>;
    if (parsed.success) {
      const currentSession = this.resolveSession();
      const nextSession = this.applySetSessionPatch(currentSession, parsed.data);
      patch = {
        session: nextSession,
        pendingStorageWrite: this.createStorageWrite(NAVIGATION_SESSION_STORAGE_KEY, nextSession),
        lastSessionUpdated: {
          session: nextSession,
          timestamp: Date.now(),
        },
      };
    } else {
      patch = this.buildFailedPatch('set_session', parsed.error.message, 'set_session');
    }
    this.updateDisposition(patch);
  }

  private handleDeleteSession(_signal: Signal): void {
    const cleared = this.createEmptySession();
    this.updateDisposition({
      session: cleared,
      pendingStorageWrite: this.createStorageWrite(NAVIGATION_SESSION_STORAGE_KEY, cleared),
      lastSessionUpdated: {
        session: cleared,
        timestamp: Date.now(),
      },
    });
  }

  private handleStorageGot(signal: Signal): void {
    const payload = (this.extractPayload(signal?.value) ?? {}) as { entries?: Record<string, unknown> };
    const stored = (payload.entries ?? {})[NAVIGATION_SESSION_STORAGE_KEY];
    const hydrated = this.normalizeSession(stored);
    this.updateDisposition({
      hydrated: true,
      pendingStorageRead: null,
      session: hydrated,
      lastSessionUpdated: {
        session: hydrated,
        timestamp: Date.now(),
      },
    });
  }

  private handleStorageSetCompleted(_signal: Signal): void {
    if (this.body?.pendingStorageWrite) {
      this.updateDisposition({ pendingStorageWrite: null });
    }
  }

  private handleStorageError(signal: Signal): void {
    const err = (this.extractPayload(signal?.value) ?? {}) as { message?: string };
    this.updateDisposition({
      pendingStorageRead: null,
      pendingStorageWrite: null,
      lastFailed: {
        operation: 'storage',
        message: err.message ?? 'Storage error',
        session: this.resolveSession(),
        timestamp: Date.now(),
      },
    });
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleEngineResultFromStorage(signal as Signal<NavigationCallResultPayload>);
    this.handleEngineEventFromStorage(signal as Signal<NavigationBrowserEventPayload>);
  }

  private createEmptySession(): NavigationSessionData {
    return {
      currentWindowId: null,
      currentTabId: null,
      currentUrl: null,
      currentTitle: null,
      history: [],
      updatedAt: Date.now(),
    };
  }

  private normalizeSession(raw: unknown): NavigationSessionData {
    let session = this.createEmptySession();
    if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
      const rec = raw as Partial<NavigationSessionData>;
      session = {
        currentWindowId: typeof rec.currentWindowId === 'number' ? rec.currentWindowId : null,
        currentTabId: typeof rec.currentTabId === 'number' ? rec.currentTabId : null,
        currentUrl: typeof rec.currentUrl === 'string' ? rec.currentUrl : null,
        currentTitle: typeof rec.currentTitle === 'string' ? rec.currentTitle : null,
        history: Array.isArray(rec.history) ? rec.history.slice(-NAVIGATION_MAX_HISTORY_ENTRIES) : [],
        updatedAt: typeof rec.updatedAt === 'number' ? rec.updatedAt : Date.now(),
      };
    }
    return session;
  }

  private resolveSession(): NavigationSessionData {
    return this.body?.session ?? this.createEmptySession();
  }

  private createStorageRead(keys: string[]): NavigationStorageRead {
    return {
      token: `read:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`,
      keys,
    };
  }

  private createStorageWrite(key: string, value: unknown): NavigationStorageWrite {
    return {
      token: `write:${key}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`,
      entries: { [key]: value },
    };
  }

  private appendHistoryVisit(
    history: NavigationHistoryEntry[],
    visit: { url: string; title?: string; tabId?: number; windowId?: number; visitedAt?: number },
  ): NavigationHistoryEntry[] {
    const entry: NavigationHistoryEntry = {
      url: visit.url,
      ...(visit.title ? { title: visit.title } : {}),
      ...(visit.tabId ? { tabId: visit.tabId } : {}),
      ...(visit.windowId ? { windowId: visit.windowId } : {}),
      visitedAt: visit.visitedAt ?? Date.now(),
    };
    const last = history[history.length - 1];
    const nextHistory =
      last && last.url === entry.url
        ? [...history.slice(0, -1), { ...last, ...entry }]
        : [...history, entry];
    return nextHistory.slice(-NAVIGATION_MAX_HISTORY_ENTRIES);
  }

  private applySetSessionPatch(
    base: NavigationSessionData,
    input: {
      currentWindowId?: number | null;
      currentTabId?: number | null;
      currentUrl?: string | null;
      currentTitle?: string | null;
      appendVisit?: { url: string; title?: string; tabId?: number; windowId?: number; visitedAt?: number };
    },
  ): NavigationSessionData {
    const visit = input.appendVisit;
    const history = visit ? this.appendHistoryVisit(base.history, visit) : base.history;
    return {
      currentWindowId:
        input.currentWindowId !== undefined
          ? input.currentWindowId
          : visit?.windowId ?? base.currentWindowId,
      currentTabId:
        input.currentTabId !== undefined ? input.currentTabId : visit?.tabId ?? base.currentTabId,
      currentUrl: input.currentUrl !== undefined ? input.currentUrl : visit?.url ?? base.currentUrl,
      currentTitle:
        input.currentTitle !== undefined ? input.currentTitle : visit?.title ?? base.currentTitle,
      history,
      updatedAt: Date.now(),
    };
  }

  private buildExecutePatch(payload: NavigationExecutePayload): Partial<OffscreenNavigationBody> {
    const isSessionTool = (NAVIGATION_SESSION_TOOLS as readonly string[]).includes(payload.tool);
    let patch: Partial<OffscreenNavigationBody>;
    if (isSessionTool) {
      patch = this.buildExecuteSessionToolPatch(payload);
    } else if (this.body?.activeExecute) {
      patch = { pendingExecuteQueue: [...(this.body.pendingExecuteQueue ?? []), payload] };
    } else {
      patch = this.buildStartEngineExecutePatch(payload, this.body?.pendingExecuteQueue ?? []);
    }
    return patch;
  }

  private buildSetSessionExecutePatch(
    payload: NavigationExecutePayload,
  ): Partial<OffscreenNavigationBody> {
    const parsed = setSessionInputSchema.safeParse(payload.args ?? {});
    let patch: Partial<OffscreenNavigationBody>;
    if (parsed.success) {
      const currentSession = this.resolveSession();
      const session = this.applySetSessionPatch(currentSession, parsed.data);
      patch = {
        session,
        pendingStorageWrite: this.createStorageWrite(NAVIGATION_SESSION_STORAGE_KEY, session),
        lastCompleted: {
          ...(payload.requestId ? { requestId: payload.requestId } : {}),
          tool: 'set_session',
          summary: 'NavigationSession updated.',
          session,
          timestamp: Date.now(),
        },
      };
    } else {
      patch = this.buildFailedPatch('set_session', parsed.error.message, 'set_session', payload.requestId);
    }
    return patch;
  }

  private buildExecuteSessionToolPatch(
    payload: NavigationExecutePayload,
  ): Partial<OffscreenNavigationBody> {
    let patch: Partial<OffscreenNavigationBody>;
    switch (payload.tool) {
      case 'delete_session': {
        const session = this.createEmptySession();
        patch = {
          session,
          pendingStorageWrite: this.createStorageWrite(NAVIGATION_SESSION_STORAGE_KEY, session),
          lastCompleted: {
            ...(payload.requestId ? { requestId: payload.requestId } : {}),
            tool: 'delete_session',
            summary: 'NavigationSession cleared.',
            session,
            timestamp: Date.now(),
          },
        };
        break;
      }
      case 'set_session':
        patch = this.buildSetSessionExecutePatch(payload);
        break;
      default: {
        const session = this.resolveSession();
        patch = {
          lastCompleted: {
            ...(payload.requestId ? { requestId: payload.requestId } : {}),
            tool: 'get_session',
            summary: `Session tab=${session.currentTabId ?? 'none'} window=${session.currentWindowId ?? 'none'} (${session.history.length} visits).`,
            session,
            data: { session },
            timestamp: Date.now(),
          },
        };
        break;
      }
    }
    return patch;
  }

  private buildStartEngineExecutePatch(
    payload: NavigationExecutePayload,
    remainingQueue: NavigationExecutePayload[],
  ): Partial<OffscreenNavigationBody> {
    const callId = `nav_call_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    return {
      activeExecute: payload,
      pendingExecuteQueue: remainingQueue,
      pendingEngineCall: {
        callId,
        ...(payload.requestId ? { requestId: payload.requestId } : {}),
        name: payload.tool,
        args: payload.args ?? {},
      },
    };
  }

  private buildFailedPatch(
    operation: string,
    message: string,
    tool?: NavigationExecutePayload['tool'],
    requestId?: string,
  ): Partial<OffscreenNavigationBody> {
    return {
      lastFailed: {
        ...(requestId ? { requestId } : {}),
        ...(tool ? { tool } : {}),
        operation,
        message,
        session: this.resolveSession(),
        timestamp: Date.now(),
      },
    };
  }

  private buildEngineResultSettledPatch(
    result: NavigationCallResultPayload,
  ): Partial<OffscreenNavigationBody> {
    const baseSession = this.resolveSession();
    const shouldAppend = Boolean(result.url && result.url.startsWith('http'));
    const nextSession = this.applySetSessionPatch(baseSession, {
      ...(result.windowId !== undefined ? { currentWindowId: result.windowId } : {}),
      ...(result.tabId !== undefined ? { currentTabId: result.tabId } : {}),
      ...(result.url ? { currentUrl: result.url } : {}),
      ...(result.title ? { currentTitle: result.title } : {}),
      ...(shouldAppend && result.url
        ? {
            appendVisit: {
              url: result.url,
              ...(result.title ? { title: result.title } : {}),
              ...(typeof result.tabId === 'number' ? { tabId: result.tabId } : {}),
              ...(typeof result.windowId === 'number' ? { windowId: result.windowId } : {}),
            },
          }
        : {}),
    });
    const sessionChanged =
      nextSession.currentTabId !== baseSession.currentTabId ||
      nextSession.currentWindowId !== baseSession.currentWindowId ||
      nextSession.currentUrl !== baseSession.currentUrl;
    const queue = this.body?.pendingExecuteQueue ?? [];
    const nextQueued = queue[0];
    const remainingQueue = queue.slice(1);
    const nextExecutePatch: Partial<OffscreenNavigationBody> = nextQueued
      ? this.buildStartEngineExecutePatch(nextQueued, remainingQueue)
      : { activeExecute: null, pendingEngineCall: null };
    const activeExecute = this.body?.activeExecute;
    const reqId = result.requestId ?? activeExecute?.requestId;

    return {
      ...nextExecutePatch,
      ...(sessionChanged
        ? {
            session: nextSession,
            pendingStorageWrite: this.createStorageWrite(NAVIGATION_SESSION_STORAGE_KEY, nextSession),
          }
        : {}),
      ...(result.ok
        ? {
            lastCompleted: {
              ...(reqId ? { requestId: reqId } : {}),
              tool: result.name,
              summary: `${result.name} completed.`,
              session: sessionChanged ? nextSession : baseSession,
              ...(result.data ? { data: result.data } : {}),
              timestamp: Date.now(),
            },
          }
        : {
            lastFailed: {
              ...(reqId ? { requestId: reqId } : {}),
              tool: result.name,
              operation: result.name,
              message: result.error ?? 'Navigation failed',
              session: sessionChanged ? nextSession : baseSession,
              timestamp: Date.now(),
            },
          }),
    };
  }

  private buildBrowserEventPatch(
    event: NavigationBrowserEventPayload,
  ): Partial<OffscreenNavigationBody> {
    const baseSession = this.resolveSession();
    const isPageChange = event.kind === 'page-changed' && Boolean(event.url);
    const nextSession = this.applySetSessionPatch(baseSession, {
      ...(event.windowId !== undefined ? { currentWindowId: event.windowId } : {}),
      ...(event.tabId !== undefined ? { currentTabId: event.tabId } : {}),
      ...(event.url ? { currentUrl: event.url } : {}),
      ...(event.title ? { currentTitle: event.title } : {}),
      ...(isPageChange && event.url
        ? {
            appendVisit: {
              url: event.url,
              ...(event.title ? { title: event.title } : {}),
              ...(typeof event.tabId === 'number' ? { tabId: event.tabId } : {}),
              ...(typeof event.windowId === 'number' ? { windowId: event.windowId } : {}),
            },
          }
        : {}),
    });
    const url = event.url ?? nextSession.currentUrl ?? '';
    const title = event.title ?? nextSession.currentTitle ?? url;
    return {
      session: nextSession,
      pendingStorageWrite: this.createStorageWrite(NAVIGATION_SESSION_STORAGE_KEY, nextSession),
      ...(isPageChange
        ? {
            lastPageChanged: {
              tabId: nextSession.currentTabId,
              windowId: nextSession.currentWindowId,
              url,
              title,
              source: event.source ?? 'manual',
              summary: `Loaded ${title || url}.`,
              session: nextSession,
              timestamp: Date.now(),
            },
          }
        : {
            lastSessionUpdated: { session: nextSession, timestamp: Date.now() },
          }),
    };
  }

  @onStorageChanged<NavigationCallResultPayload>(NAVIGATION_STORAGE_EVENTS.RESULT)
  private handleEngineResultFromStorage(signal: Signal<NavigationCallResultPayload>): void {
    const parsed = navigationCallResultPayloadSchema.safeParse(signal?.value);
    const activeCall = this.body?.pendingEngineCall;
    if (parsed.success && (!activeCall || parsed.data.callId === activeCall.callId)) {
      const patch = this.buildEngineResultSettledPatch(parsed.data);
      this.updateDisposition(patch);
    }
  }

  @onStorageChanged<NavigationBrowserEventPayload>(NAVIGATION_STORAGE_EVENTS.EVENT)
  private handleEngineEventFromStorage(signal: Signal<NavigationBrowserEventPayload>): void {
    const parsed = navigationBrowserEventPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const patch = this.buildBrowserEventPatch(parsed.data);
      this.updateDisposition(patch);
    }
  }

  @onDispositionPresent<NavigationCallPayload>('pendingEngineCall')
  private onPendingEngineCallPresent(call: NavigationCallPayload): void {
    this.pulse(CommunicationSignalType.SET, {
      event: NAVIGATION_STORAGE_EVENTS.CALL,
      value: call,
    });
  }

  @onDispositionPresent<NavigationStorageRead>('pendingStorageRead')
  private onPendingStorageReadPresent(read: NavigationStorageRead): void {
    this.pulse(StorageSignalType.GET, { keys: read.keys });
  }

  @onDispositionPresent<NavigationStorageWrite>('pendingStorageWrite')
  private onPendingStorageWritePresent(write: NavigationStorageWrite): void {
    this.pulse(StorageSignalType.SET, { entries: write.entries });
  }

  @onDispositionPresent<NavigationCompletedResult>('lastCompleted')
  private onCompletedPresent(result: NavigationCompletedResult): void {
    this.pulse(SignalType.COMPLETED, result);
  }

  @onDispositionPresent<NavigationPageChangedResult>('lastPageChanged')
  private onPageChangedPresent(event: NavigationPageChangedResult): void {
    this.pulse(SignalType.PAGE_CHANGED, event);
  }

  @onDispositionPresent<NavigationSessionUpdatedResult>('lastSessionUpdated')
  private onSessionUpdatedPresent(updated: NavigationSessionUpdatedResult): void {
    this.pulse(SignalType.SESSION_UPDATED, updated);
  }

  @onDispositionPresent<NavigationCancelledResult>('lastCancelled')
  private onCancelledPresent(cancelled: NavigationCancelledResult): void {
    this.pulse(SignalType.CANCELLED, cancelled);
  }

  @onDispositionPresent<NavigationFailedResult>('lastFailed')
  private onFailedPresent(failed: NavigationFailedResult): void {
    this.pulse(SignalType.FAILED, failed);
  }
}

export default OffscreenNavigationUca;
