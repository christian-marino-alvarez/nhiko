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
import { dispatchStorageChanged, onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  DataType as StorageDataType,
  SignalType as StorageSignalType,
} from '@nhiko/capability-storage/constants';
import { OffscreenStorage } from '@nhiko/capability-storage/engine/offscreen';
import {
  NAVIGATION_AIM,
  NAVIGATION_HISTORY_TOOLS,
  NAVIGATION_MAX_HISTORY_ENTRIES,
  NAVIGATION_MAX_OPEN_TABS,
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
  type NavigationCommunicationRead,
  type NavigationCompletedResult,
  type NavigationExecutePayload,
  type NavigationFailedResult,
  type NavigationHistoryEntry,
  type NavigationOpenTab,
  type NavigationPageChangedResult,
  type NavigationSessionData,
  type NavigationSessionUpdatedResult,
  type NavigationStorageRead,
  type NavigationStorageWrite,
  type OffscreenNavigationBody,
} from '../types.mts';

let offscreenNavTokenSequence = 0;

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
      {
        signal: CommunicationSignalType.GET,
        type: 'communication.get.payload',
        description: 'Read initial navigation.event snapshot',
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
      pendingCommunicationRead: this.createCommunicationRead([NAVIGATION_STORAGE_EVENTS.EVENT]),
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
      activeGoBackFallback: null,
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
      const storageWrite = this.createStorageWrite(NAVIGATION_SESSION_STORAGE_KEY, nextSession);
      patch = {
        session: nextSession,
        pendingStorageWrite: storageWrite,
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
    const live = this.body?.session;
    const hasLiveState = Boolean(
      live &&
        (live.currentWindowId !== null || live.currentTabId !== null || live.openTabs.length > 0),
    );
    const mergedHistory =
      hasLiveState && live
        ? this.mergeHydratedHistory(hydrated.history, live.history)
        : hydrated.history;
    const merged: NavigationSessionData = hasLiveState && live
      ? {
          ...live,
          history: mergedHistory,
        }
      : {
          ...hydrated,
          currentWindowId: null,
          currentTabId: null,
          currentUrl: null,
          currentTitle: null,
          isCurrentTabVisible: false,
          openTabs: [],
        };
    this.updateDisposition({
      hydrated: true,
      pendingStorageRead: null,
      session: merged,
      lastSessionUpdated: {
        session: merged,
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
    dispatchStorageChanged(this, signal);
  }

  private createEmptySession(): NavigationSessionData {
    return {
      currentWindowId: null,
      currentTabId: null,
      currentUrl: null,
      currentTitle: null,
      isCurrentTabVisible: false,
      openTabs: [],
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
        isCurrentTabVisible:
          typeof rec.isCurrentTabVisible === 'boolean' ? rec.isCurrentTabVisible : false,
        openTabs: [],
        history: Array.isArray(rec.history) ? rec.history.slice(-NAVIGATION_MAX_HISTORY_ENTRIES) : [],
        updatedAt: typeof rec.updatedAt === 'number' ? rec.updatedAt : Date.now(),
      };
    }
    return session;
  }

  private resolveSession(): NavigationSessionData {
    return this.body?.session ?? this.createEmptySession();
  }

  private createCommunicationRead(events: string[]): NavigationCommunicationRead {
    return {
      token: `comm_read:${Date.now()}:${++offscreenNavTokenSequence}`,
      events,
    };
  }

  private createStorageRead(keys: string[]): NavigationStorageRead {
    return {
      token: `read:${Date.now()}:${++offscreenNavTokenSequence}`,
      keys,
    };
  }

  private createStorageWrite(key: string, value: unknown): NavigationStorageWrite {
    return {
      token: `write:${key}:${Date.now()}:${++offscreenNavTokenSequence}`,
      entries: { [key]: value },
    };
  }

  private mergeHydratedHistory(
    hydratedHistory: NavigationHistoryEntry[],
    liveHistory: NavigationHistoryEntry[],
  ): NavigationHistoryEntry[] {
    let merged = hydratedHistory;
    for (const entry of liveHistory) {
      merged = this.appendHistoryVisit(merged, entry);
    }
    return merged;
  }

  private normalizeNavigationBaseUrl(rawUrl: string): string {
    const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    let normalized = '';
    try {
      const parsed = new URL(trimmed);
      normalized = `${parsed.origin}${parsed.pathname}${parsed.search}`;
    } catch {
      normalized = trimmed.split('#')[0] ?? '';
    }
    return normalized;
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
    const lastBaseUrl = last ? this.normalizeNavigationBaseUrl(last.url) : '';
    const entryBaseUrl = this.normalizeNavigationBaseUrl(entry.url);
    const isSameBaseAsLast = Boolean(last && lastBaseUrl.length > 0 && lastBaseUrl === entryBaseUrl);
    const nextHistory =
      isSameBaseAsLast && last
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
      isCurrentTabVisible?: boolean;
      openTabs?: NavigationOpenTab[];
      replaceHistory?: NavigationHistoryEntry[];
      appendVisit?: { url: string; title?: string; tabId?: number; windowId?: number; visitedAt?: number };
    },
  ): NavigationSessionData {
    const visit = input.appendVisit;
    const history =
      input.replaceHistory !== undefined
        ? input.replaceHistory.slice(-NAVIGATION_MAX_HISTORY_ENTRIES)
        : visit
          ? this.appendHistoryVisit(base.history, visit)
          : base.history;
    const openTabs =
      input.openTabs !== undefined ? input.openTabs.slice(0, NAVIGATION_MAX_OPEN_TABS) : base.openTabs;
    const isCurrentTabVisible =
      input.isCurrentTabVisible !== undefined
        ? input.isCurrentTabVisible
        : base.isCurrentTabVisible;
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
      ...(isCurrentTabVisible !== undefined ? { isCurrentTabVisible } : {}),
      openTabs,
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
    const callId = `nav_call_${Date.now()}_${++offscreenNavTokenSequence}`;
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

  private mapRawTabResultToOpenTab(item: unknown): NavigationOpenTab | null {
    const rec = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>;
    const tabId = typeof rec.id === 'number' ? rec.id : 0;
    const windowId = typeof rec.windowId === 'number' ? rec.windowId : 0;
    const url = typeof rec.url === 'string' ? rec.url.trim() : '';
    const isValid =
      tabId > 0 &&
      windowId > 0 &&
      (url.startsWith('http://') || url.startsWith('https://'));
    const rawTitle = typeof rec.title === 'string' ? rec.title.trim() : '';
    return isValid
      ? {
          tabId,
          windowId,
          url,
          title: rawTitle || url,
          active: Boolean(rec.active),
        }
      : null;
  }

  private extractOpenTabsFromGetTabsResult(
    result: NavigationCallResultPayload,
  ): NavigationOpenTab[] | undefined {
    let extracted: NavigationOpenTab[] | undefined = undefined;
    const rawTabs = result.ok && result.name === 'get_tabs' ? result.data?.tabs : undefined;
    if (Array.isArray(rawTabs)) {
      extracted = rawTabs
        .map((item) => this.mapRawTabResultToOpenTab(item))
        .filter((item): item is NavigationOpenTab => item !== null)
        .slice(0, NAVIGATION_MAX_OPEN_TABS);
    }
    return extracted;
  }

  private isEmptyHistoryBackError(error?: string): boolean {
    const text = typeof error === 'string' ? error : '';
    return /cannot find a next page in history|no .*history/i.test(text);
  }

  private isDistinctNavigableUrl(url: string, currentUrl: string): boolean {
    const isHttp = url.startsWith('http://') || url.startsWith('https://');
    const candidateBase = this.normalizeNavigationBaseUrl(url);
    const currentBase = this.normalizeNavigationBaseUrl(currentUrl);
    return isHttp && candidateBase.length > 0 && candidateBase !== currentBase;
  }

  private findLastHistoryIndex(
    history: NavigationHistoryEntry[],
    targetBaseUrl: string,
    requiredTabId: number | null,
  ): number {
    const reverseIdx = [...history].reverse().findIndex((entry) => {
      const entryBaseUrl = this.normalizeNavigationBaseUrl(entry.url);
      const matchesTab = requiredTabId === null || entry.tabId === requiredTabId;
      return matchesTab && entryBaseUrl === targetBaseUrl;
    });
    return reverseIdx >= 0 ? history.length - 1 - reverseIdx : -1;
  }

  private truncateHistoryToFallbackTarget(
    history: NavigationHistoryEntry[],
    targetUrl: string,
    targetTabId: number | null,
  ): NavigationHistoryEntry[] {
    const targetBaseUrl = this.normalizeNavigationBaseUrl(targetUrl);
    const sameTabIdx =
      targetTabId !== null && targetBaseUrl.length > 0
        ? this.findLastHistoryIndex(history, targetBaseUrl, targetTabId)
        : -1;
    const resolvedIdx =
      sameTabIdx >= 0
        ? sameTabIdx
        : targetBaseUrl.length > 0
          ? this.findLastHistoryIndex(history, targetBaseUrl, null)
          : -1;
    return resolvedIdx >= 0 ? history.slice(0, resolvedIdx + 1) : history;
  }

  private findLastDistinctHistoryUrl(
    history: NavigationHistoryEntry[],
    currentUrl: string,
    requiredTabId: number | null,
  ): string | null {
    const found = [...history].reverse().find((entry) => {
      const candidate = typeof entry?.url === 'string' ? entry.url.trim() : '';
      const matchesTab = requiredTabId === null || entry?.tabId === requiredTabId;
      return matchesTab && this.isDistinctNavigableUrl(candidate, currentUrl);
    });
    return found ? found.url.trim() : null;
  }

  private resolvePreviousHistoryUrl(
    session: NavigationSessionData,
    targetTabId: number | null,
  ): string | null {
    const currentUrl = typeof session.currentUrl === 'string' ? session.currentUrl.trim() : '';
    const sameTabUrl =
      targetTabId !== null
        ? this.findLastDistinctHistoryUrl(session.history, currentUrl, targetTabId)
        : null;
    const resolved = sameTabUrl
      ? sameTabUrl
      : this.findLastDistinctHistoryUrl(session.history, currentUrl, null);
    return resolved;
  }

  private buildGoBackFallbackPatch(
    fallbackUrl: string,
    targetTabId: number | null,
    requestId?: string,
  ): Partial<OffscreenNavigationBody> {
    const callId = `nav_call_${Date.now()}_${++offscreenNavTokenSequence}`;
    return {
      activeGoBackFallback: {
        previousUrl: fallbackUrl,
        tabId: targetTabId,
        ...(requestId ? { requestId } : {}),
      },
      pendingEngineCall: {
        callId,
        ...(requestId ? { requestId } : {}),
        name: 'navigate',
        args: {
          url: fallbackUrl,
          ...(targetTabId ? { tabId: targetTabId } : {}),
        },
      },
    };
  }

  private buildSettledOutcomePatch(
    result: NavigationCallResultPayload,
    session: NavigationSessionData,
    activeFallback: OffscreenNavigationBody['activeGoBackFallback'],
    reqId?: string,
  ): Partial<OffscreenNavigationBody> {
    const tool = activeFallback ? 'go_back' : result.name;
    const summary = activeFallback
      ? 'go_back restored previous URL from session history.'
      : `${result.name} completed.`;
    const data =
      activeFallback && result.ok
        ? {
            ...(result.data ?? {}),
            restoredFromHistory: true,
            url: activeFallback.previousUrl,
          }
        : result.data;
    let patch: Partial<OffscreenNavigationBody>;
    if (result.ok) {
      patch = {
        lastCompleted: {
          ...(reqId ? { requestId: reqId } : {}),
          tool,
          summary,
          session,
          ...(data ? { data } : {}),
          timestamp: Date.now(),
        },
      };
    } else {
      patch = {
        lastFailed: {
          ...(reqId ? { requestId: reqId } : {}),
          tool,
          operation: tool,
          message: result.error ?? 'Navigation failed',
          session,
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  private buildNormalResultSettledPatch(
    result: NavigationCallResultPayload,
    baseSession: NavigationSessionData,
    activeFallback: OffscreenNavigationBody['activeGoBackFallback'],
    reqId?: string,
  ): Partial<OffscreenNavigationBody> {
    const settledUrl =
      result.url ?? (activeFallback && result.ok ? activeFallback.previousUrl : undefined);
    const refreshedTabs = this.extractOpenTabsFromGetTabsResult(result);
    const isHistoryTool = (NAVIGATION_HISTORY_TOOLS as readonly string[]).includes(result.name);
    const hasHttpUrl = Boolean(settledUrl && settledUrl.startsWith('http'));
    const shouldAppend = Boolean(result.ok && isHistoryTool && hasHttpUrl);
    const visibilityUpdate =
      result.ok && (isHistoryTool || result.name === 'focus_tab' || result.name === 'focus_window')
        ? { isCurrentTabVisible: hasHttpUrl || result.name === 'search' }
        : {};
    const isFallbackSuccess = Boolean(activeFallback && result.ok);
    const fallbackTargetUrl = isFallbackSuccess
      ? (activeFallback?.previousUrl ?? settledUrl ?? '')
      : '';
    const settledTabId =
      result.tabId ?? activeFallback?.tabId ?? baseSession.currentTabId ?? null;
    const truncatedHistory = isFallbackSuccess
      ? this.truncateHistoryToFallbackTarget(
          baseSession.history,
          fallbackTargetUrl,
          settledTabId,
        )
      : undefined;
    const historyUpdatePatch =
      truncatedHistory !== undefined
        ? { replaceHistory: truncatedHistory }
        : shouldAppend && settledUrl
        ? {
            appendVisit: {
              url: settledUrl,
              ...(result.title ? { title: result.title } : {}),
              ...(typeof result.tabId === 'number' ? { tabId: result.tabId } : {}),
              ...(typeof result.windowId === 'number' ? { windowId: result.windowId } : {}),
            },
          }
        : {};
    const nextSession = this.applySetSessionPatch(baseSession, {
      ...(result.ok && result.windowId !== undefined ? { currentWindowId: result.windowId } : {}),
      ...(result.ok && result.tabId !== undefined ? { currentTabId: result.tabId } : {}),
      ...(result.ok && settledUrl ? { currentUrl: settledUrl } : {}),
      ...(result.ok && result.title ? { currentTitle: result.title } : {}),
      ...visibilityUpdate,
      ...(refreshedTabs !== undefined ? { openTabs: refreshedTabs } : {}),
      ...historyUpdatePatch,
    });
    const sessionChanged =
      nextSession.currentTabId !== baseSession.currentTabId ||
      nextSession.currentWindowId !== baseSession.currentWindowId ||
      nextSession.currentUrl !== baseSession.currentUrl ||
      nextSession.isCurrentTabVisible !== baseSession.isCurrentTabVisible ||
      nextSession.history.length !== baseSession.history.length ||
      refreshedTabs !== undefined;
    const queue = this.body?.pendingExecuteQueue ?? [];
    const nextQueued = queue[0];
    const remainingQueue = queue.slice(1);
    const nextExecutePatch: Partial<OffscreenNavigationBody> = nextQueued
      ? this.buildStartEngineExecutePatch(nextQueued, remainingQueue)
      : { activeExecute: null, pendingEngineCall: null };
    const settledSession = sessionChanged ? nextSession : baseSession;
    const outcomePatch = this.buildSettledOutcomePatch(
      result,
      settledSession,
      activeFallback,
      reqId,
    );
    return {
      activeGoBackFallback: null,
      ...nextExecutePatch,
      ...(sessionChanged
        ? {
            session: nextSession,
            pendingStorageWrite: this.createStorageWrite(NAVIGATION_SESSION_STORAGE_KEY, nextSession),
          }
        : {}),
      ...outcomePatch,
    };
  }

  private buildEngineResultSettledPatch(
    result: NavigationCallResultPayload,
  ): Partial<OffscreenNavigationBody> {
    const baseSession = this.resolveSession();
    const activeFallback = this.body?.activeGoBackFallback ?? null;
    const activeExecute = this.body?.activeExecute;
    const reqId = activeFallback?.requestId ?? result.requestId ?? activeExecute?.requestId;
    const targetTabId = result.tabId ?? baseSession.currentTabId ?? null;
    const canAttemptFallback =
      result.name === 'go_back' &&
      !result.ok &&
      !activeFallback &&
      this.isEmptyHistoryBackError(result.error);
    const fallbackUrl = canAttemptFallback
      ? this.resolvePreviousHistoryUrl(baseSession, targetTabId)
      : null;

    let patch: Partial<OffscreenNavigationBody>;
    if (fallbackUrl) {
      patch = this.buildGoBackFallbackPatch(fallbackUrl, targetTabId, reqId);
    } else {
      patch = this.buildNormalResultSettledPatch(result, baseSession, activeFallback, reqId);
    }
    return patch;
  }

  private upsertActiveOpenTab(
    tabs: NavigationOpenTab[],
    tab: NavigationOpenTab,
  ): NavigationOpenTab[] {
    const deactivated = tabs
      .filter((item) => item.tabId !== tab.tabId)
      .map((item) => (item.windowId === tab.windowId ? { ...item, active: false } : item));
    return [tab, ...deactivated].slice(0, NAVIGATION_MAX_OPEN_TABS);
  }

  private activateExistingOpenTab(
    tabs: NavigationOpenTab[],
    event: NavigationBrowserEventPayload,
  ): NavigationOpenTab[] {
    let result = tabs;
    const hasIds = typeof event.tabId === 'number' && typeof event.windowId === 'number';
    const url = typeof event.url === 'string' ? event.url : '';
    const isHttpUrl = url.startsWith('http://') || url.startsWith('https://');
    if (hasIds && isHttpUrl) {
      const entry: NavigationOpenTab = {
        tabId: event.tabId as number,
        windowId: event.windowId as number,
        url,
        title: event.title ?? url,
        active: true,
      };
      result = this.upsertActiveOpenTab(tabs, entry);
    } else if (hasIds) {
      result = tabs.map((item) => {
        const sameWindow = item.windowId === event.windowId;
        return sameWindow ? { ...item, active: item.tabId === event.tabId } : item;
      });
    }
    return result;
  }

  private reconcileFocusChangedTabs(
    currentTabs: NavigationOpenTab[],
    event: NavigationBrowserEventPayload,
  ): NavigationOpenTab[] {
    let nextTabs: NavigationOpenTab[];
    if (Array.isArray(event.openTabs)) {
      nextTabs = event.openTabs.slice(0, NAVIGATION_MAX_OPEN_TABS);
    } else if (event.isCurrentTabVisible === false) {
      nextTabs = currentTabs.map((item) =>
        event.windowId === null || event.windowId === undefined || item.windowId === event.windowId
          ? { ...item, active: false }
          : item,
      );
    } else {
      nextTabs = this.activateExistingOpenTab(currentTabs, event);
    }
    return nextTabs;
  }

  private reconcileOpenTabs(
    currentTabs: NavigationOpenTab[],
    event: NavigationBrowserEventPayload,
  ): NavigationOpenTab[] {
    let nextTabs = currentTabs;
    switch (event.kind) {
      case 'session-sync':
        nextTabs = Array.isArray(event.openTabs)
          ? event.openTabs.slice(0, NAVIGATION_MAX_OPEN_TABS)
          : currentTabs;
        break;
      case 'page-changed': {
        const hasTarget =
          typeof event.tabId === 'number' &&
          typeof event.windowId === 'number' &&
          Boolean(event.url);
        nextTabs = Array.isArray(event.openTabs)
          ? event.openTabs.slice(0, NAVIGATION_MAX_OPEN_TABS)
          : hasTarget
            ? this.upsertActiveOpenTab(currentTabs, {
                tabId: event.tabId as number,
                windowId: event.windowId as number,
                url: event.url as string,
                title: event.title ?? (event.url as string),
                active: true,
              })
            : currentTabs;
        break;
      }
      case 'focus-changed':
        nextTabs = this.reconcileFocusChangedTabs(currentTabs, event);
        break;
      case 'tab-removed':
        nextTabs =
          typeof event.tabId === 'number'
            ? currentTabs.filter((item) => item.tabId !== event.tabId)
            : currentTabs;
        break;
      case 'window-removed':
        nextTabs =
          typeof event.windowId === 'number'
            ? currentTabs.filter((item) => item.windowId !== event.windowId)
            : currentTabs;
        break;
    }
    return nextTabs;
  }

  private resolveCurrentPointerPatch(
    baseSession: NavigationSessionData,
    event: NavigationBrowserEventPayload,
  ): {
    currentWindowId?: number | null;
    currentTabId?: number | null;
    currentUrl?: string | null;
    currentTitle?: string | null;
    isCurrentTabVisible?: boolean;
  } {
    const isRemoval = event.kind === 'tab-removed' || event.kind === 'window-removed';
    const removedCurrentTab =
      event.kind === 'tab-removed' &&
      typeof event.tabId === 'number' &&
      event.tabId === baseSession.currentTabId;
    const removedCurrentWindow =
      event.kind === 'window-removed' &&
      typeof event.windowId === 'number' &&
      event.windowId === baseSession.currentWindowId;
    let pointerPatch: {
      currentWindowId?: number | null;
      currentTabId?: number | null;
      currentUrl?: string | null;
      currentTitle?: string | null;
      isCurrentTabVisible?: boolean;
    } = {};
    if (removedCurrentTab || removedCurrentWindow) {
      pointerPatch = {
        ...(removedCurrentWindow ? { currentWindowId: null } : {}),
        currentTabId: null,
        currentUrl: null,
        currentTitle: null,
        isCurrentTabVisible: false,
      };
    } else if (!isRemoval) {
      const nextVisible =
        event.isCurrentTabVisible !== undefined
          ? event.isCurrentTabVisible
          : event.kind === 'page-changed'
            ? true
            : baseSession.isCurrentTabVisible;
      pointerPatch = {
        ...(event.windowId !== undefined ? { currentWindowId: event.windowId } : {}),
        ...(event.tabId !== undefined ? { currentTabId: event.tabId } : {}),
        ...(event.url !== undefined ? { currentUrl: event.url } : {}),
        ...(event.title !== undefined ? { currentTitle: event.title } : {}),
        ...(nextVisible !== undefined ? { isCurrentTabVisible: nextVisible } : {}),
      };
    }
    return pointerPatch;
  }

  private buildBrowserEventPatch(
    event: NavigationBrowserEventPayload,
  ): Partial<OffscreenNavigationBody> {
    const baseSession = this.resolveSession();
    const isPageChange = event.kind === 'page-changed' && Boolean(event.url);
    const hasHttpEventUrl =
      Boolean(event.url) &&
      (event.url!.startsWith('http://') || event.url!.startsWith('https://'));
    const activeFallback = this.body?.activeGoBackFallback ?? null;
    const eventBaseUrl = event.url ? this.normalizeNavigationBaseUrl(event.url) : '';
    const fallbackBaseUrl = activeFallback
      ? this.normalizeNavigationBaseUrl(activeFallback.previousUrl)
      : '';
    const isPendingFallbackPageChange = Boolean(
      isPageChange &&
        activeFallback &&
        eventBaseUrl.length > 0 &&
        eventBaseUrl === fallbackBaseUrl,
    );
    const shouldAppendVisit =
      !isPendingFallbackPageChange &&
      (isPageChange ||
        ((event.kind === 'session-sync' || event.kind === 'focus-changed') &&
          event.isCurrentTabVisible !== false &&
          hasHttpEventUrl));
    const nextOpenTabs = this.reconcileOpenTabs(baseSession.openTabs, event);
    const currentPointerPatch = this.resolveCurrentPointerPatch(baseSession, event);
    const nextSession = this.applySetSessionPatch(baseSession, {
      ...currentPointerPatch,
      openTabs: nextOpenTabs,
      ...(shouldAppendVisit && event.url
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
      pendingCommunicationRead: null,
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

  @onDispositionPresent<NavigationCommunicationRead>('pendingCommunicationRead')
  private onPendingCommunicationReadPresent(read: NavigationCommunicationRead): void {
    this.pulse(CommunicationSignalType.GET, { events: read.events });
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
