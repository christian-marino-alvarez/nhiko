import {
  type Cooky,
  type Disposition,
  type Signal,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import { EngineTabs } from '@nhiko/capability-tabs/engine';
import { EngineWindows } from '@nhiko/capability-windows/engine';
import {
  Communication,
  SignalType as CommunicationSignalType,
  onStorageChanged,
  readSignal,
} from '@nhiko/capability-communication/engine';
import { EngineStorage } from '@nhiko/capability-storage/engine';
import { storage } from '@nhiko/capability-storage/facade';
import { BaseNavigationUca } from '../base.mts';
import {
  NAVIGATION_UCA_ID,
  DEFAULT_NAVIGATION_BODY,
  DEFAULT_MAX_HISTORY_ENTRIES,
  DEFAULT_SEARCH_ENGINE_URL,
  NAVIGATION_STORAGE_KEY,
  KNOWN_REAL_ESTATE_PORTAL_URLS,
  INVALID_SEARCH_PORTAL_PLACEHOLDERS,
} from '../constants.mts';

const NAVIGATION_SESSION_STORAGE_KEY = 'nhiko:navigation:session';
import {
  SignalType,
  type NavigationBody,
  type NavigationPendingLoad,
  type NavigationHistoryEntry,
  type NavigationTabSummary,
  type NavigationSession,
  type NavigationChangedPayload,
  type NavigationError,
  type NavigationNavigatePayload,
  type NavigationSearchPayload,
  type NavigationBackPayload,
  type NavigationForwardPayload,
  type NavigationReloadPayload,
  type NavigationOpenPayload,
  type NavigationClosePayload,
  type NavigationFocusPayload,
  type NavigationDuplicatePayload,
  type NavigationMovePayload,
  type NavigationGroupPayload,
  type NavigationUngroupPayload,
  type NavigationDiscardPayload,
  type NavigationGetSessionPayload,
  type NavigationGetTabsPayload,
  type NavigationGetWindowsPayload,
  type NavigationGetHistoryPayload,
  type NavigationClearHistoryPayload,
} from '../types.mts';
import {
  navigationNavigateSchema,
  navigationSearchSchema,
  navigationBackSchema,
  navigationForwardSchema,
  navigationReloadSchema,
  navigationOpenSchema,
  navigationCloseSchema,
  navigationFocusSchema,
  navigationDuplicateSchema,
  navigationMoveSchema,
  navigationGroupSchema,
  navigationUngroupSchema,
  navigationDiscardSchema,
  navigationGetTabsSchema,
  navigationGetWindowsSchema,
  navigationGetHistorySchema,
  extractDomainFromUrl,
  inferNavigationStatusFromUrl,
  sanitizeNavigationToolCall,
  type NavigationTurnGroundingContext,
} from '../schema.mts';

export class EngineNavigationUca extends BaseNavigationUca {
  public static override readonly __ID__: string = NAVIGATION_UCA_ID;
  public static override disposition: Disposition<NavigationBody> = {
    ...BaseNavigationUca.disposition,
    reactTo: [
      ...(BaseNavigationUca.disposition.reactTo ?? []),
      'communication.changed',
      'tabs.queried',
      'tabs.created',
      'tabs.captured-visible',
      'tabs.on-activated',
      'tabs.on-updated',
      'tabs.on-created',
      'tabs.on-removed',
      'windows.all',
      'windows.on-created',
      'windows.on-removed',
      'windows.on-focus-changed',
    ],
    inputs: [
      ...(BaseNavigationUca.disposition.inputs ?? []),
      {
        signal: 'communication.changed',
        type: 'communication.changed.event',
        handler: EngineNavigationUca.prototype.handleCommunicationChanged as any,
        description: 'Recepción de llamadas de navegación (navigation.call, assistant.call) y ciclo de exploración',
      },
      {
        signal: 'tabs.queried',
        type: 'tabs.queried.result',
        handler: EngineNavigationUca.prototype.handleTabsQueried as any,
        description: 'Sincronización de pestañas abiertas desde EngineTabs',
      },
      {
        signal: 'tabs.created',
        type: 'tabs.created.result',
        handler: EngineNavigationUca.prototype.handleTabCreatedResult as any,
        description: 'Confirmación de pestaña creada desde EngineTabs',
      },
      {
        signal: 'tabs.captured-visible',
        type: 'tabs.captured-visible.result',
        handler: EngineNavigationUca.prototype.handleTabsCapturedVisible as any,
        description: 'Captura visual visible completada desde EngineTabs',
      },
      {
        signal: 'tabs.on-activated',
        type: 'tabs.on-activated.event',
        handler: EngineNavigationUca.prototype.handleTabActivated as any,
        description: 'Cambio de pestaña activa en Chrome',
      },
      {
        signal: 'tabs.on-updated',
        type: 'tabs.on-updated.event',
        handler: EngineNavigationUca.prototype.handleTabUpdated as any,
        description: 'Actualización de estado/URL/título de pestaña en Chrome',
      },
      {
        signal: 'tabs.on-created',
        type: 'tabs.on-created.event',
        handler: EngineNavigationUca.prototype.handleTabCreated as any,
        description: 'Creación de nueva pestaña en Chrome',
      },
      {
        signal: 'tabs.on-removed',
        type: 'tabs.on-removed.event',
        handler: EngineNavigationUca.prototype.handleTabRemoved as any,
        description: 'Cierre de pestaña en Chrome',
      },
      {
        signal: 'windows.all',
        type: 'windows.all.result',
        handler: EngineNavigationUca.prototype.handleWindowsAll as any,
        description: 'Snapshot de todas las ventanas abiertas',
      },
      {
        signal: 'windows.on-created',
        type: 'windows.on-created.event',
        handler: EngineNavigationUca.prototype.handleWindowLifecycleChanged as any,
        description: 'Nueva ventana creada en Chrome',
      },
      {
        signal: 'windows.on-removed',
        type: 'windows.on-removed.event',
        handler: EngineNavigationUca.prototype.handleWindowLifecycleChanged as any,
        description: 'Ventana cerrada en Chrome',
      },
      {
        signal: 'windows.on-focus-changed',
        type: 'windows.on-focus-changed.event',
        handler: EngineNavigationUca.prototype.handleWindowFocusChanged as any,
        description: 'Cambio de foco entre ventanas en Chrome (detecta selección de PiP)',
      },
    ],
    outputs: [
      ...(BaseNavigationUca.disposition.outputs ?? []),
      { signal: 'communication.set', type: 'communication.set.payload' },
      { signal: 'tabs.query', type: 'tabs.query.payload' },
      { signal: 'tabs.create', type: 'tabs.create.payload' },
      { signal: 'tabs.update', type: 'tabs.update.payload' },
      { signal: 'tabs.remove', type: 'tabs.remove.payload' },
      { signal: 'tabs.reload', type: 'tabs.reload.payload' },
      { signal: 'tabs.go-back', type: 'tabs.go-back.payload' },
      { signal: 'tabs.go-forward', type: 'tabs.go-forward.payload' },
      { signal: 'tabs.duplicate', type: 'tabs.duplicate.payload' },
      { signal: 'tabs.move', type: 'tabs.move.payload' },
      { signal: 'tabs.group', type: 'tabs.group.payload' },
      { signal: 'tabs.ungroup', type: 'tabs.ungroup.payload' },
      { signal: 'tabs.discard', type: 'tabs.discard.payload' },
      { signal: 'windows.get-all', type: 'windows.get-all.payload' },
      { signal: 'windows.update', type: 'windows.update.payload' },
    ],
  };

  public constructor(id: string = 'engine-navigation') {
    super(id);
  }

  public override catalog(): Cooky {
    return [
      this.addToCatalog(EngineTabs),
      this.addToCatalog(EngineWindows),
      this.addToCatalog(Communication),
      this.addToCatalog(EngineStorage),
    ];
  }

  protected override async onReady(): Promise<void> {
    const [savedHistory, savedSession, isExploring] = await Promise.all([
      this.restorePersistedHistory(),
      this.restorePersistedSession(),
      this.restoreExploringSessionFlag(),
    ]);
    this.updateDisposition({
      ...(savedHistory ? { history: savedHistory } : {}),
      ...(savedSession ? { lastSessionSnapshot: savedSession } : {}),
      ...(isExploring ? { isExploring: true } : {}),
      windowLifecycleSyncAt: Date.now(),
    });
  }

  private async restorePersistedSession(): Promise<NavigationSession | undefined> {
    let restored: NavigationSession | undefined;
    try {
      const saved = await storage.get<NavigationSession>(NAVIGATION_SESSION_STORAGE_KEY);
      if (saved && typeof saved === 'object' && typeof saved.status === 'string') {
        restored = saved;
      }
    } catch {
      restored = undefined;
    }
    return restored;
  }

  private async restorePersistedHistory(): Promise<NavigationHistoryEntry[] | undefined> {
    let capped: NavigationHistoryEntry[] | undefined;
    try {
      const saved = await storage.get<NavigationHistoryEntry[]>(NAVIGATION_STORAGE_KEY);
      if (Array.isArray(saved) && saved.length > 0) {
        capped = saved.slice(-DEFAULT_MAX_HISTORY_ENTRIES);
      }
    } catch {
      capped = undefined;
    }
    return capped;
  }

  private async restoreExploringSessionFlag(): Promise<boolean> {
    let isExploring = false;
    try {
      const exploringVal = await readSignal<{ exploring?: boolean } | boolean>('navigation.exploring');
      isExploring =
        typeof exploringVal === 'boolean' ? exploringVal : Boolean(exploringVal?.exploring);
    } catch {
      isExploring = false;
    }
    return isExploring;
  }

  private computeDomSessionId(tabId?: number, url?: string): string | null {
    let sessionId: string | null = null;
    if (tabId && url && /^https?:\/\//i.test(url)) {
      let hash = 0;
      for (let i = 0; i < url.length; i++) {
        hash = (hash * 31 + url.charCodeAt(i)) | 0;
      }
      sessionId = `dom-${tabId}-${(hash >>> 0).toString(36)}`;
    }
    return sessionId;
  }

  private getOpenWebTabs(tabs?: NavigationTabSummary[]): NavigationTabSummary[] {
    const source = tabs ?? this.body?.openTabs ?? [];
    const webTabs = source.filter(
      (t: NavigationTabSummary) =>
        this.isWebTab({ url: t.url }) && !this.isInternalOrProtectedUrl(t.url),
    );
    return webTabs.slice(-12);
  }

  private buildSessionSnapshot(
    overrides: Partial<NavigationSession> & { tabStatus?: 'loading' | 'complete' },
    historyCount: number,
    timestamp: number,
  ): NavigationSession {
    const url = overrides.url ?? overrides.currentUrl;
    const title = overrides.title ?? overrides.currentTitle;
    const tabId = overrides.tabId ?? overrides.activeTabId ?? overrides.workingTabId ?? null;
    const windowId = overrides.windowId ?? overrides.activeWindowId ?? null;
    const status: NavigationSession['status'] = inferNavigationStatusFromUrl(url);
    const openTabs = overrides.openTabs ?? this.getOpenWebTabs(this.body?.openTabs);
    const history = (this.body?.history ?? [])
      .slice(0, 20)
      .map((entry) => ({
        url: entry.url,
        title: entry.title ?? '',
        timestamp: entry.timestamp,
      }));
    const pendingNavigation =
      overrides.pendingNavigation !== undefined
        ? overrides.pendingNavigation
        : this.body?.pendingNavigation;

    return {
      sessionId: this.body?.sessionId ?? this.body?.lastSessionSnapshot?.sessionId ?? null,
      status,
      tabId,
      windowId,
      url,
      title,
      domSessionId: this.computeDomSessionId(tabId ?? undefined, url),
      history,
      openTabs,
      activeTabId: overrides.activeTabId,
      workingTabId: overrides.workingTabId,
      activeWindowId: overrides.activeWindowId,
      currentUrl: url,
      currentTitle: title,
      currentDomain: extractDomainFromUrl(url),
      tabStatus: overrides.tabStatus,
      ...(pendingNavigation ? { pendingNavigation } : {}),
      openTabsCount: overrides.openTabsCount ?? openTabs.length,
      historyCount,
      timestamp,
    };
  }

  private buildPendingNavigationStartPatch(params: {
    tabId?: number;
    url?: string;
    tool: string;
    createdNewTab?: boolean;
  }): Partial<NavigationBody> {
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const now = Date.now();
    const pendingNavigation: NavigationPendingLoad = {
      active: true,
      ...(typeof params.tabId === 'number' ? { tabId: params.tabId } : {}),
      ...(params.url ? { url: params.url } : {}),
      ...(body.currentUrl ? { previousUrl: body.currentUrl } : {}),
      tool: params.tool,
      ...(params.createdNewTab !== undefined ? { createdNewTab: params.createdNewTab } : {}),
      startedAt: now,
    };
    const snapshot = this.buildSessionSnapshot(
      {
        activeTabId: params.tabId ?? body.activeTabId,
        workingTabId: params.tabId ?? body.workingTabId ?? body.activeTabId,
        activeWindowId: body.activeWindowId,
        currentUrl: body.currentUrl,
        currentTitle: body.currentTitle,
        tabStatus: 'loading',
        pendingNavigation,
      },
      body.history.length,
      now,
    );
    return {
      status: 'loading',
      pendingNavigation,
      cancelledNavigationAt: undefined,
      cancelledTabId: undefined,
      cancelledUrl: undefined,
      lastSessionSnapshot: snapshot,
    };
  }

  private buildCancelNavigationPatch(
    extraPatch?: Partial<NavigationBody>,
  ): Partial<NavigationBody> {
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const now = Date.now();
    const pending = body.pendingNavigation;
    const targetTabId =
      pending?.tabId ?? this.getActiveWebTabId() ?? body.workingTabId ?? body.activeTabId;
    const clearedPending: NavigationPendingLoad = {
      active: false,
      ...(typeof targetTabId === 'number' ? { tabId: targetTabId } : {}),
      startedAt: now,
    };
    const nextTabs = body.openTabs.map((t: NavigationTabSummary) =>
      typeof targetTabId === 'number' && t.tabId === targetTabId && t.status === 'loading'
        ? { ...t, status: 'complete' }
        : t,
    );
    const snapshot = this.buildSessionSnapshot(
      {
        activeTabId: body.activeTabId,
        workingTabId: body.workingTabId ?? body.activeTabId,
        activeWindowId: body.activeWindowId,
        currentUrl: body.currentUrl,
        currentTitle: body.currentTitle,
        tabStatus: 'complete',
        openTabs: this.getOpenWebTabs(nextTabs),
        pendingNavigation: clearedPending,
      },
      body.history.length,
      now,
    );
    const shouldCloseNewTab = Boolean(
      pending?.active && pending?.createdNewTab && typeof pending?.tabId === 'number',
    );
    const shouldRevertExistingTab =
      !shouldCloseNewTab &&
      Boolean(pending?.active && typeof targetTabId === 'number') &&
      Boolean(pending?.previousUrl && body.currentUrl && pending.previousUrl !== body.currentUrl) &&
      pending?.tool !== 'back' &&
      pending?.tool !== 'forward';
    const nextSeq = (body.pendingEngineCommand?.sequenceId ?? 0) + 1;
    const commandPatch: Partial<NavigationBody> =
      shouldCloseNewTab && typeof pending?.tabId === 'number'
        ? {
            pendingEngineCommand: {
              signal: 'tabs.remove',
              payload: { tabIds: [pending.tabId] },
              sequenceId: nextSeq,
            },
          }
        : shouldRevertExistingTab && typeof targetTabId === 'number'
          ? {
              pendingEngineCommand: {
                signal: 'tabs.go-back',
                payload: { tabId: targetTabId },
                sequenceId: nextSeq,
              },
            }
          : {};

    console.log(
      `[NavWorkflow] 🛑 Cancelación de navegación ejecutada (tab=${targetTabId ?? 'none'}, closeNew=${shouldCloseNewTab}, goBack=${shouldRevertExistingTab}).`,
    );

    return {
      ...extraPatch,
      ...commandPatch,
      openTabs: nextTabs,
      status: 'complete',
      pendingCreatedUrl: undefined,
      pendingTabAction: undefined,
      pendingNavigation: clearedPending,
      cancelledNavigationAt: now,
      cancelledTabId: targetTabId,
      cancelledUrl: pending?.url ?? body.currentUrl,
      lastSessionSnapshot: snapshot,
    };
  }

  @onDispositionChanged('lastSessionSnapshot')
  public handleSessionSnapshotChanged(snapshot?: NavigationSession): void {
    if (snapshot) {
      void storage.set(NAVIGATION_SESSION_STORAGE_KEY, snapshot);
      this.pulse('communication.set', {
        event: SignalType.SESSION,
        value: snapshot,
      });
    }
  }

  @onDispositionChanged('sessionResultEventId')
  public handleSessionResultEventEmit(eventId?: number): void {
    if (eventId && this.body?.lastSessionSnapshot) {
      this.pulse(SignalType.SESSION, this.body.lastSessionSnapshot);
    }
  }

  @onDispositionChanged('tabsResultEventId')
  public handleTabsResultEventEmit(eventId?: number): void {
    if (eventId && this.body?.lastTabsResult) {
      this.pulse(SignalType.TABS, this.body.lastTabsResult);
    }
  }

  @onDispositionChanged('tabsResultEventId')
  public handleTabsResultStorageSync(eventId?: number): void {
    if (eventId && this.body?.lastTabsResult) {
      this.pulse('communication.set', {
        event: SignalType.TABS,
        value: this.body.lastTabsResult,
      });
    }
  }

  @onDispositionChanged('historyResultEventId')
  public handleHistoryResultEmit(eventId?: number): void {
    if (eventId && this.body?.lastHistoryResult) {
      this.pulse(SignalType.HISTORY, this.body.lastHistoryResult);
    }
  }

  @onDispositionChanged('historyResultEventId')
  public handleHistoryResultStorageSync(eventId?: number): void {
    if (eventId && this.body?.lastHistoryResult) {
      this.pulse('communication.set', {
        event: SignalType.HISTORY,
        value: this.body.lastHistoryResult,
      });
    }
  }

  @onDispositionChanged('historyClearedEventId')
  public handleHistoryClearedEmit(eventId?: number): void {
    if (eventId) {
      this.pulse(SignalType.HISTORY_CLEARED, {
        cleared: true,
        timestamp: Date.now(),
      });
    }
  }

  @onDispositionChanged('pendingEngineCommand')
  public handlePendingEngineCommandChanged(
    cmd?: { signal: string; payload: Record<string, unknown>; sequenceId: number },
  ): void {
    if (cmd) {
      this.pulse(cmd.signal, cmd.payload);
    }
  }

  @onDispositionChanged('pendingWindowFocus')
  public handlePendingWindowFocusChanged(
    focus?: { windowId: number; sequenceId: number },
  ): void {
    if (focus && typeof focus.windowId === 'number' && focus.windowId > 0) {
      this.pulse('windows.update', { windowId: focus.windowId, focused: true });
    }
  }

  @onDispositionChanged('lastNavigationChanged')
  public handleNavigationChangedEmit(changed?: NavigationChangedPayload): void {
    if (changed) {
      this.pulse(SignalType.CHANGED, changed);
    }
  }

  @onDispositionChanged('lastNavigationChanged')
  public handleNavigationChangedStorage(changed?: NavigationChangedPayload): void {
    if (changed) {
      console.log(
        `[NavWorkflow] 4. NAV_CHANGED | tab=${changed.tabId} | event=${changed.eventType ?? 'navigated'} | openTabs=${this.getOpenWebTabs(this.body?.openTabs).length} | url=${changed.url} | status=${changed.status}`,
      );
      this.pulse('communication.set', {
        event: SignalType.CHANGED,
        value: changed,
      });
    }
  }

  @onDispositionChanged('lastRecordedEntry')
  public handleLastRecordedEntryChanged(entry?: NavigationHistoryEntry): void {
    if (entry) {
      this.pulse(SignalType.RECORDED, entry);
    }
  }

  @onDispositionChanged('windowLifecycleSyncAt')
  public handleWindowLifecycleSyncChanged(syncAt?: number): void {
    if (typeof syncAt === 'number') {
      this.pulse('tabs.query', {});
    }
  }

  @onDispositionChanged('lastOpenedTab')
  public handleLastOpenedTabChanged(opened?: { tabId: number; windowId?: number; url?: string }): void {
    if (opened) {
      this.pulse(SignalType.OPENED, opened);
    }
  }

  @onDispositionChanged('pendingTabAction')
  public handlePendingTabActionChanged(
    action?: {
      mode: 'create' | 'update';
      tabId?: number;
      url?: string;
      active: boolean;
      pinned?: boolean;
      sequenceId: number;
    },
  ): void {
    if (action) {
      const isUpdate = action.mode === 'update' && typeof action.tabId === 'number';
      const targetBrowserWindowId = this.resolvePreferredBrowserWindowId(undefined, this.body);
      this.pulse(
        isUpdate ? 'tabs.update' : 'tabs.create',
        isUpdate
          ? {
              tabId: action.tabId,
              ...(action.url ? { url: action.url } : {}),
              active: action.active,
              ...(typeof action.pinned === 'boolean' ? { pinned: action.pinned } : {}),
            }
          : {
              url: action.url ?? 'about:blank',
              active: action.active,
              ...(typeof targetBrowserWindowId === 'number'
                ? { windowId: targetBrowserWindowId }
                : {}),
              ...(typeof action.pinned === 'boolean' ? { pinned: action.pinned } : {}),
            },
      );
    }
  }

  @onDispositionChanged('lastError')
  public handleLastErrorChanged(err?: NavigationError): void {
    if (err) {
      this.pulse(SignalType.ERROR, err);
    }
  }

  @onDispositionChanged<number>('visualCaptureEventId')
  public handleVisualCaptureEventIdChanged(eventId?: number): void {
    const capture = this.body?.pendingVisualCapture;
    if (eventId && capture) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'navigation.visual-capture',
        value: capture,
      });
    }
  }

  private isPipWindowDescriptor(
    win?: {
      id?: number;
      type?: string;
      alwaysOnTop?: boolean;
      width?: number;
      focused?: boolean;
      tabs?: Array<{ url?: string; pendingUrl?: string }>;
    },
    bodyArg?: NavigationBody,
  ): boolean {
    const body = bodyArg ?? this.body ?? DEFAULT_NAVIGATION_BODY;
    const hasHttpTab = Boolean(
      win?.tabs?.some((t) => this.isWebTab({ url: t?.url ?? t?.pendingUrl })),
    );
    const isPipType = (win?.type as string | undefined) === 'picture-in-picture';
    const isSmallExploringPopup =
      win?.type === 'popup' &&
      typeof win?.width === 'number' &&
      win.width <= 480 &&
      (Boolean(body.isExploring) || win.focused === false);

    return (
      typeof win?.id === 'number' &&
      !hasHttpTab &&
      (isPipType || Boolean(win?.alwaysOnTop) || isSmallExploringPopup)
    );
  }

  private resolvePreferredBrowserWindowId(
    candidateWinId?: number,
    bodyArg?: NavigationBody,
  ): number | undefined {
    const body = bodyArg ?? this.body ?? DEFAULT_NAVIGATION_BODY;
    const pipWinId = body.pipWindowId;
    const candidates = [
      candidateWinId,
      body.lastNormalWindowId,
      body.activeWindowId,
      ...this.getOpenWebTabs(body.openTabs).map((t) => t.windowId),
    ];
    return candidates.find(
      (id): id is number => typeof id === 'number' && id > 0 && id !== pipWinId,
    );
  }

  private buildWindowFocusPatch(tabId?: number): Partial<NavigationBody> {
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const matchedTab =
      typeof tabId === 'number'
        ? body.openTabs.find((t: NavigationTabSummary) => t.tabId === tabId)
        : undefined;
    const windowId = this.resolvePreferredBrowserWindowId(matchedTab?.windowId, body);
    const nextSeq = (body.pendingWindowFocus?.sequenceId ?? 0) + 1;
    return typeof windowId === 'number' && windowId > 0
      ? { pendingWindowFocus: { windowId, sequenceId: nextSeq } }
      : {};
  }

  private queueEngineCommand(
    signalName: string,
    payload: Record<string, unknown>,
    extraPatch?: Partial<NavigationBody>,
  ): void {
    const nextSeq = (this.body?.pendingEngineCommand?.sequenceId ?? 0) + 1;
    this.updateDisposition({
      ...extraPatch,
      pendingEngineCommand: {
        signal: signalName,
        payload,
        sequenceId: nextSeq,
      },
    });
  }

  private reportError(operation: string, message: string): void {
    this.updateDisposition({
      lastError: { operation, message },
    });
  }

  private isRecentProgrammaticTabAction(tabId: number, now: number): boolean {
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    return (
      typeof body.lastProgrammaticTabActionAt === 'number' &&
      now - body.lastProgrammaticTabActionAt < 2500 &&
      (typeof body.lastProgrammaticTabId !== 'number' || body.lastProgrammaticTabId === tabId)
    );
  }

  private buildCompletedChangedPatch(
    tabId: number,
    windowId: number | undefined,
    url: string,
    title: string | undefined,
    timestamp: number,
    extra?: {
      eventType?: 'navigated' | 'tab-switched' | 'tab-left' | 'tab-closed';
      previousTabId?: number;
      previousUrl?: string;
      programmatic?: boolean;
    },
  ): Partial<NavigationBody> {
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const resolvedWindowId = windowId ?? body.activeWindowId ?? 0;
    const resolvedTitle = title ?? '';
    const key = `${tabId}|${url}|${resolvedTitle}|${extra?.eventType ?? 'navigated'}`;
    const lastTs = body.lastNavigationChanged?.timestamp ?? 0;
    const isDuplicate = key === body.lastNavigationChangedKey && timestamp - lastTs < 600;

    return isDuplicate
      ? {}
      : {
          lastNavigationChangedKey: key,
          lastNavigationChanged: {
            url,
            title: resolvedTitle,
            timestamp,
            tabId,
            windowId: resolvedWindowId,
            status: 'complete',
            ...(extra?.eventType ? { eventType: extra.eventType } : {}),
            ...(typeof extra?.previousTabId === 'number' ? { previousTabId: extra.previousTabId } : {}),
            ...(extra?.previousUrl ? { previousUrl: extra.previousUrl } : {}),
            ...(extra?.programmatic ? { programmatic: true } : {}),
          },
        };
  }

  public handleTabsQueried(signal: Signal<any>): void {
    const rawTabs = (signal?.value?.tabs ?? signal?.value ?? []) as Array<{
      id?: number;
      windowId?: number;
      url?: string;
      title?: string;
      active?: boolean;
      pinned?: boolean;
      groupId?: number;
      status?: string;
    }>;

    if (Array.isArray(rawTabs)) {
      const summaries: NavigationTabSummary[] = rawTabs
        .filter((t) => typeof t.id === 'number' && typeof t.windowId === 'number')
        .map((t) => ({
          tabId: t.id as number,
          windowId: t.windowId as number,
          url: t.url ?? '',
          title: t.title,
          active: Boolean(t.active),
          pinned: t.pinned,
          groupId: t.groupId,
          status: t.status,
        }));

      const webTabs = summaries.filter(
        (t) => this.isWebTab({ url: t.url }) && !this.isInternalOrProtectedUrl(t.url),
      );
      const activeTab =
        webTabs.find((t) => t.active) ?? webTabs[webTabs.length - 1];
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      const now = Date.now();

      let patch: Partial<NavigationBody>;
      if (activeTab?.url) {
        const isTabComplete = activeTab.status !== 'loading';
        const resolvedWorkingTabId =
          typeof body.workingTabId === 'number' &&
          webTabs.some((t) => t.tabId === body.workingTabId)
            ? body.workingTabId
            : activeTab.tabId;
        const safeWinId = this.resolvePreferredBrowserWindowId(activeTab.windowId, body);
        const snapshot = this.buildSessionSnapshot(
          {
            activeTabId: activeTab.tabId,
            workingTabId: resolvedWorkingTabId,
            activeWindowId: safeWinId,
            currentUrl: activeTab.url,
            currentTitle: activeTab.title,
            tabStatus: isTabComplete ? 'complete' : 'loading',
            openTabs: this.getOpenWebTabs(summaries),
            openTabsCount: webTabs.length,
          },
          body.history.length,
          now,
        );
        const changedPatch = isTabComplete
          ? this.buildCompletedChangedPatch(
              activeTab.tabId,
              safeWinId ?? activeTab.windowId,
              activeTab.url,
              activeTab.title,
              now,
            )
          : {};

        patch = {
          openTabs: summaries,
          activeTabId: snapshot.activeTabId,
          activeWindowId: snapshot.activeWindowId,
          ...(typeof safeWinId === 'number' ? { lastNormalWindowId: safeWinId } : {}),
          workingTabId: resolvedWorkingTabId,
          currentUrl: snapshot.currentUrl,
          currentTitle: snapshot.currentTitle,
          currentDomain: snapshot.currentDomain,
          lastSessionSnapshot: snapshot,
          ...changedPatch,
        };
      } else {
        const safeWinId = this.resolvePreferredBrowserWindowId(
          summaries.find((t) => t.windowId !== body.pipWindowId && !t.url.startsWith('about:'))?.windowId,
          body,
        );
        const emptySnapshot = this.buildSessionSnapshot(
          {
            activeWindowId: safeWinId,
            openTabs: [],
            openTabsCount: 0,
          },
          body.history.length,
          now,
        );
        patch = {
          openTabs: summaries,
          ...(typeof safeWinId === 'number'
            ? { activeWindowId: safeWinId, lastNormalWindowId: safeWinId }
            : {}),
          activeTabId: undefined,
          workingTabId: undefined,
          currentUrl: undefined,
          currentTitle: undefined,
          currentDomain: undefined,
          lastSessionSnapshot: emptySnapshot,
        };
      }
      this.updateDisposition(patch);
    }
  }

  public handleTabCreatedResult(signal: Signal<any>): void {
    const tab = signal?.value?.tab ?? signal?.value;
    if (tab && typeof tab.id === 'number') {
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      const resolvedUrl =
        (typeof tab.url === 'string' && tab.url) ||
        (typeof tab.pendingUrl === 'string' && tab.pendingUrl) ||
        body.pendingCreatedUrl ||
        '';

      const summary: NavigationTabSummary = {
        tabId: tab.id,
        windowId: typeof tab.windowId === 'number' ? tab.windowId : (body.activeWindowId ?? 0),
        url: resolvedUrl,
        title: tab.title,
        active: Boolean(tab.active),
        pinned: tab.pinned,
        groupId: tab.groupId,
        status: tab.status ?? 'loading',
      };

      const filteredTabs = body.openTabs
        .filter((t: NavigationTabSummary) => t.tabId !== tab.id)
        .map((t: NavigationTabSummary) => (summary.active ? { ...t, active: false } : t));

      const isWorkingWeb =
        (this.isWebTab({ url: resolvedUrl }) || Boolean(body.pendingCreatedUrl)) &&
        (summary.active || typeof body.workingTabId !== 'number');
      const safeWinId = this.resolvePreferredBrowserWindowId(summary.windowId, body);
      const nextPendingNav =
        body.pendingNavigation?.active && (summary.active || isWorkingWeb)
          ? {
              ...body.pendingNavigation,
              tabId: tab.id,
              ...(resolvedUrl && resolvedUrl !== 'about:blank' ? { url: resolvedUrl } : {}),
            }
          : body.pendingNavigation;
      this.updateDisposition({
        openTabs: [...filteredTabs, summary],
        ...(summary.active
          ? {
              activeTabId: tab.id,
              ...(typeof safeWinId === 'number'
                ? { activeWindowId: safeWinId, lastNormalWindowId: safeWinId }
                : {}),
            }
          : {}),
        ...(isWorkingWeb ? { workingTabId: tab.id } : {}),
        ...(nextPendingNav !== body.pendingNavigation ? { pendingNavigation: nextPendingNav } : {}),
        pendingCreatedUrl: undefined,
        lastOpenedTab: {
          tabId: tab.id,
          windowId: tab.windowId,
          url: tab.url ?? tab.pendingUrl,
        },
      });
    }
  }

  public handleTabActivated(signal: Signal<any>): void {
    const { tabId, windowId } = (signal?.value ?? {}) as { tabId?: number; windowId?: number };
    if (typeof tabId === 'number') {
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      const updatedTabs = body.openTabs.map((t: NavigationTabSummary) => ({
        ...t,
        active: t.tabId === tabId,
      }));
      const matched = updatedTabs.find((t: NavigationTabSummary) => t.tabId === tabId);
      const isWebUrl = Boolean(
        matched?.url &&
          !this.isInternalOrProtectedUrl(matched.url) &&
          this.isWebTab({ url: matched.url }),
      );

      let patch: Partial<NavigationBody>;
      if (isWebUrl && matched?.url) {
        const now = Date.now();
        const isTabComplete = matched.status !== 'loading';
        const resolvedWinId = this.resolvePreferredBrowserWindowId(
          windowId ?? matched.windowId,
          body,
        );
        const webCount = updatedTabs.filter(
          (t) => this.isWebTab({ url: t.url }) && !this.isInternalOrProtectedUrl(t.url),
        ).length;
        const snapshot = this.buildSessionSnapshot(
          {
            activeTabId: tabId,
            workingTabId: tabId,
            activeWindowId: resolvedWinId,
            currentUrl: matched.url,
            currentTitle: matched.title ?? body.currentTitle,
            tabStatus: isTabComplete ? 'complete' : 'loading',
            openTabs: this.getOpenWebTabs(updatedTabs),
            openTabsCount: webCount,
          },
          body.history.length,
          now,
        );
        const programmatic = this.isRecentProgrammaticTabAction(tabId, now);
        const changedPatch = isTabComplete
          ? this.buildCompletedChangedPatch(
              tabId,
              resolvedWinId,
              matched.url,
              matched.title ?? body.currentTitle,
              now,
              {
                eventType: body.activeTabId !== tabId ? 'tab-switched' : 'navigated',
                previousTabId: body.activeTabId,
                previousUrl: body.currentUrl,
                programmatic,
              },
            )
          : {};

        patch = {
          openTabs: updatedTabs,
          activeTabId: tabId,
          workingTabId: tabId,
          activeWindowId: snapshot.activeWindowId,
          ...(typeof resolvedWinId === 'number'
            ? {
                lastNormalWindowId: resolvedWinId,
                lastFocusedWindowId: resolvedWinId,
              }
            : {}),
          currentUrl: snapshot.currentUrl,
          currentTitle: snapshot.currentTitle,
          currentDomain: snapshot.currentDomain,
          lastSessionSnapshot: snapshot,
          ...changedPatch,
        };
      } else {
        const now = Date.now();
        const rawWinId = windowId ?? matched?.windowId;
        const isPipActivation =
          typeof body.pipWindowId === 'number' &&
          (rawWinId === body.pipWindowId || tabId === body.pipTabId);
        const resolvedWinId = this.resolvePreferredBrowserWindowId(
          isPipActivation ? undefined : rawWinId,
          body,
        ) ?? 0;

        if (isPipActivation) {
          patch = {
            openTabs: updatedTabs,
            pipTabId: tabId,
            ...(resolvedWinId > 0 ? { activeWindowId: resolvedWinId } : {}),
          };
        } else {
          const leftActiveWebTab =
            typeof body.activeTabId === 'number' &&
            body.activeTabId !== tabId &&
            Boolean(body.currentUrl && this.isWebTab({ url: body.currentUrl }));
          const snapshot = this.buildSessionSnapshot(
            {
              activeTabId: tabId,
              workingTabId: body.workingTabId,
              activeWindowId: resolvedWinId || undefined,
              currentUrl: body.currentUrl,
              currentTitle: body.currentTitle,
              tabStatus: undefined,
              openTabs: this.getOpenWebTabs(updatedTabs),
              openTabsCount: updatedTabs.filter(
                (t) => this.isWebTab({ url: t.url }) && !this.isInternalOrProtectedUrl(t.url),
              ).length,
            },
            body.history.length,
            now,
          );
          patch = {
            openTabs: updatedTabs,
            activeTabId: tabId,
            ...(resolvedWinId > 0 ? { activeWindowId: resolvedWinId } : {}),
            lastSessionSnapshot: snapshot,
            ...(leftActiveWebTab
              ? {
                  lastNavigationChangedKey: `${tabId}|left|${now}`,
                  lastNavigationChanged: {
                    url: matched?.url ?? '',
                    title: matched?.title ?? '',
                    timestamp: now,
                    tabId,
                    windowId: resolvedWinId,
                    status: 'left' as const,
                    eventType: 'tab-left' as const,
                    previousTabId: body.activeTabId,
                    previousUrl: body.currentUrl,
                    ...(this.isRecentProgrammaticTabAction(tabId, now) ? { programmatic: true } : {}),
                  },
                }
              : {}),
          };
        }
      }
      this.updateDisposition(patch);
    }
  }

  public handleTabCreated(signal: Signal<any>): void {
    const tab = (signal?.value?.tab ?? signal?.value ?? {}) as {
      id?: number;
      windowId?: number;
      url?: string;
      pendingUrl?: string;
      title?: string;
      active?: boolean;
      pinned?: boolean;
      groupId?: number;
      status?: string;
    };

    if (typeof tab.id === 'number' && typeof tab.windowId === 'number') {
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      const summary: NavigationTabSummary = {
        tabId: tab.id,
        windowId: tab.windowId,
        url: tab.url ?? tab.pendingUrl ?? '',
        title: tab.title,
        active: Boolean(tab.active),
        pinned: tab.pinned,
        groupId: tab.groupId,
        status: tab.status,
      };
      const filtered = body.openTabs.filter((t: NavigationTabSummary) => t.tabId !== tab.id);
      this.updateDisposition({ openTabs: [...filtered, summary] });
    }
  }

  public async handleTabUpdated(signal: Signal<any>): Promise<void> {
    const { tabId, changeInfo, tab } = (signal?.value ?? {}) as {
      tabId?: number;
      changeInfo?: { status?: string; url?: string; title?: string };
      tab?: {
        id?: number;
        windowId?: number;
        url?: string;
        title?: string;
        active?: boolean;
        pinned?: boolean;
        groupId?: number;
        status?: string;
      };
    };

    if (typeof tabId === 'number') {
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      const resolvedUrl = changeInfo?.url ?? tab?.url;
      const resolvedTitle = changeInfo?.title ?? tab?.title;
      const resolvedStatus = changeInfo?.status ?? tab?.status;

      const exists = body.openTabs.some((t: NavigationTabSummary) => t.tabId === tabId);
      const nextTabs = exists
        ? body.openTabs.map((t: NavigationTabSummary) =>
            t.tabId === tabId
              ? {
                  ...t,
                  url: resolvedUrl ?? t.url,
                  title: resolvedTitle ?? t.title,
                  status: resolvedStatus ?? t.status,
                  active: tab?.active ?? t.active,
                  pinned: tab?.pinned ?? t.pinned,
                  groupId: tab?.groupId ?? t.groupId,
                }
              : t,
          )
        : typeof tab?.windowId === 'number'
          ? [
              ...body.openTabs,
              {
                tabId,
                windowId: tab.windowId,
                url: resolvedUrl ?? '',
                title: resolvedTitle,
                active: Boolean(tab.active),
                pinned: tab.pinned,
                groupId: tab.groupId,
                status: resolvedStatus,
              },
            ]
          : body.openTabs;

      const now = Date.now();
      const isComplete = resolvedStatus === 'complete';
      const fallbackTab = nextTabs.find((t: NavigationTabSummary) => t.tabId === tabId);
      const effectiveUrl = resolvedUrl ?? fallbackTab?.url;
      const effectiveTitle = resolvedTitle ?? fallbackTab?.title;
      const effectiveWinId = tab?.windowId ?? fallbackTab?.windowId ?? body.activeWindowId;
      const isActiveOrWorkingTab =
        tabId === body.workingTabId || tabId === body.activeTabId || Boolean(tab?.active);
      const isWebOrPending =
        !effectiveUrl ||
        (!this.isInternalOrProtectedUrl(effectiveUrl) && this.isWebTab({ url: effectiveUrl }));
      const isRecentCancellation = Boolean(
        body.cancelledNavigationAt && now - body.cancelledNavigationAt < 1500,
      );
      const wasCancelledComplete =
        isComplete &&
        Boolean(
          body.cancelledNavigationAt &&
            now - body.cancelledNavigationAt < 8000 &&
            (body.cancelledTabId === tabId ||
              (body.cancelledUrl && effectiveUrl === body.cancelledUrl)),
        );
      const isValidWebComplete =
        isComplete &&
        !wasCancelledComplete &&
        Boolean(effectiveUrl) &&
        !this.isInternalOrProtectedUrl(effectiveUrl) &&
        this.isWebTab({ url: effectiveUrl });
      const shouldRecord =
        isValidWebComplete && Boolean(effectiveUrl) && this.shouldRecordUrl(tabId, effectiveUrl as string);

      if (shouldRecord && effectiveUrl) {
        await this.commitRecordedNavigation(
          tabId,
          effectiveUrl,
          effectiveTitle,
          effectiveWinId,
          'navigation',
          nextTabs,
        );
      } else {
        const loadingPending: NavigationPendingLoad | undefined =
          resolvedStatus === 'loading' &&
          isActiveOrWorkingTab &&
          isWebOrPending &&
          !isRecentCancellation
            ? {
                active: true,
                tabId,
                ...(effectiveUrl ? { url: effectiveUrl } : {}),
                ...(body.pendingNavigation?.previousUrl || body.currentUrl
                  ? { previousUrl: body.pendingNavigation?.previousUrl ?? body.currentUrl }
                  : {}),
                tool: body.pendingNavigation?.tool ?? 'navigation',
                createdNewTab: body.pendingNavigation?.createdNewTab ?? false,
                startedAt: body.pendingNavigation?.startedAt ?? now,
              }
            : undefined;
        const shouldClearPending =
          isComplete &&
          Boolean(body.pendingNavigation?.active) &&
          (body.pendingNavigation?.tabId === tabId ||
            !body.pendingNavigation?.tabId ||
            isActiveOrWorkingTab);
        const clearedPending: NavigationPendingLoad | undefined = shouldClearPending
          ? { active: false, tabId, startedAt: now }
          : undefined;
        const nextPending = loadingPending ?? clearedPending;
        const snapshotOverride = nextPending
          ? {
              lastSessionSnapshot: this.buildSessionSnapshot(
                {
                  activeTabId: body.activeTabId,
                  workingTabId: body.workingTabId ?? body.activeTabId,
                  activeWindowId: body.activeWindowId,
                  currentUrl: body.currentUrl,
                  currentTitle: body.currentTitle,
                  tabStatus: loadingPending ? 'loading' : 'complete',
                  openTabs: this.getOpenWebTabs(nextTabs),
                  pendingNavigation: nextPending,
                },
                body.history.length,
                now,
              ),
            }
          : {};
        const changedPatch =
          isValidWebComplete && effectiveUrl
            ? this.buildCompletedChangedPatch(
                tabId,
                effectiveWinId,
                effectiveUrl,
                effectiveTitle,
                now,
              )
            : {};
        const clearedMisclassifiedPip =
          isValidWebComplete &&
          typeof effectiveWinId === 'number' &&
          effectiveWinId === body.pipWindowId;
        this.updateDisposition({
          openTabs: nextTabs,
          status: resolvedStatus === 'loading' ? 'loading' : isComplete ? 'complete' : body.status,
          ...(nextPending ? { pendingNavigation: nextPending } : {}),
          ...snapshotOverride,
          ...(clearedMisclassifiedPip
            ? { pipWindowId: undefined, pipTabId: undefined, lastNormalWindowId: effectiveWinId }
            : {}),
          ...changedPatch,
        });
      }
    }
  }

  public handleTabRemoved(signal: Signal<any>): void {
    const { tabId } = (signal?.value ?? {}) as { tabId?: number };
    if (typeof tabId === 'number') {
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      const nextTabs = body.openTabs.filter((t: NavigationTabSummary) => t.tabId !== tabId);
      const webTabs = nextTabs.filter(
        (t: NavigationTabSummary) =>
          this.isWebTab({ url: t.url }) && !this.isInternalOrProtectedUrl(t.url),
      );
      const fallbackWebTab =
        webTabs.find((t: NavigationTabSummary) => t.active) ?? webTabs[webTabs.length - 1];
      const nextWorkingTabId =
        body.workingTabId === tabId
          ? fallbackWebTab?.tabId
          : typeof body.workingTabId === 'number' &&
              webTabs.some((t: NavigationTabSummary) => t.tabId === body.workingTabId)
            ? body.workingTabId
            : fallbackWebTab?.tabId;
      const nextActiveTabId =
        body.activeTabId === tabId
          ? fallbackWebTab?.tabId
          : typeof body.activeTabId === 'number' &&
              webTabs.some((t: NavigationTabSummary) => t.tabId === body.activeTabId)
            ? body.activeTabId
            : fallbackWebTab?.tabId;
      const effectiveTab =
        webTabs.find(
          (t: NavigationTabSummary) => t.tabId === (nextWorkingTabId ?? nextActiveTabId),
        ) ?? fallbackWebTab;
      const now = Date.now();
      const closedWasActiveOrWorking = body.activeTabId === tabId || body.workingTabId === tabId;
      const clearedPending =
        body.pendingNavigation?.active &&
        (body.pendingNavigation.tabId === tabId || closedWasActiveOrWorking || webTabs.length === 0)
          ? { active: false, tabId, startedAt: now }
          : undefined;
      const snapshot = this.buildSessionSnapshot(
        {
          activeTabId: effectiveTab?.tabId,
          workingTabId: nextWorkingTabId,
          activeWindowId: effectiveTab?.windowId ?? body.activeWindowId,
          currentUrl: effectiveTab?.url,
          currentTitle: effectiveTab?.title,
          tabStatus: effectiveTab
            ? effectiveTab.status === 'loading'
              ? 'loading'
              : 'complete'
            : undefined,
          openTabs: this.getOpenWebTabs(nextTabs),
          openTabsCount: webTabs.length,
          ...(clearedPending ? { pendingNavigation: clearedPending } : {}),
        },
        body.history.length,
        now,
      );

      this.updateDisposition({
        openTabs: nextTabs,
        workingTabId: nextWorkingTabId,
        activeTabId: snapshot.activeTabId,
        currentUrl: snapshot.currentUrl,
        currentTitle: snapshot.currentTitle,
        currentDomain: snapshot.currentDomain,
        ...(clearedPending ? { pendingNavigation: clearedPending } : {}),
        lastSessionSnapshot: snapshot,
        ...(closedWasActiveOrWorking
          ? {
              lastNavigationChangedKey: `${tabId}|closed|${now}`,
              lastNavigationChanged: {
                url: effectiveTab?.url ?? '',
                title: effectiveTab?.title ?? '',
                timestamp: now,
                tabId: effectiveTab?.tabId ?? tabId,
                windowId: effectiveTab?.windowId ?? body.activeWindowId ?? 0,
                status: effectiveTab ? ('complete' as const) : ('closed' as const),
                eventType: 'tab-closed' as const,
                previousTabId: tabId,
                previousUrl: body.currentUrl,
              },
            }
          : {}),
      });
    }
  }

  public handleWindowsAll(signal: Signal<any>): void {
    const windows = (signal?.value?.windows ?? signal?.value ?? []) as Array<{
      id?: number;
      focused?: boolean;
      type?: string;
      alwaysOnTop?: boolean;
      width?: number;
      tabs?: Array<{
        id?: number;
        windowId?: number;
        url?: string;
        pendingUrl?: string;
        title?: string;
        active?: boolean;
        pinned?: boolean;
        groupId?: number;
        status?: string;
      }>;
    }>;

    if (Array.isArray(windows)) {
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      const pipWin = windows.find((w) => this.isPipWindowDescriptor(w, body));
      const normalWin =
        windows.find((w) => typeof w.id === 'number' && w.type === 'normal' && w.focused) ??
        windows.find((w) => typeof w.id === 'number' && w.type === 'normal');
      const summaries: NavigationTabSummary[] = windows.flatMap((w) =>
        (w.tabs ?? [])
          .filter((t) => typeof t.id === 'number')
          .map((t) => ({
            tabId: t.id as number,
            windowId: (t.windowId ?? w.id ?? 0) as number,
            url: t.url ?? '',
            title: t.title,
            active: Boolean(t.active && w.focused),
            pinned: t.pinned,
            groupId: t.groupId,
            status: t.status,
          })),
      );

      this.updateDisposition({
        openTabs: summaries,
        ...(typeof pipWin?.id === 'number' ? { pipWindowId: pipWin.id } : {}),
        ...(typeof normalWin?.id === 'number' ? { lastNormalWindowId: normalWin.id } : {}),
      });
    }
  }

  public handleWindowLifecycleChanged(signal: Signal<any>): void {
    const raw = (signal?.value ?? {}) as {
      windowId?: number;
      id?: number;
      type?: string;
      alwaysOnTop?: boolean;
      width?: number;
      focused?: boolean;
      tabs?: Array<{ id?: number; url?: string; pendingUrl?: string }>;
      window?: {
        id?: number;
        type?: string;
        alwaysOnTop?: boolean;
        width?: number;
        focused?: boolean;
        tabs?: Array<{ id?: number; url?: string; pendingUrl?: string }>;
      };
    };
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const removedWindowId = typeof raw.windowId === 'number' ? raw.windowId : undefined;
    const createdWin = raw.window ?? (typeof raw.id === 'number' ? raw : undefined);
    const createdWindowId = typeof createdWin?.id === 'number' ? createdWin.id : undefined;
    const now = Date.now();

    let pipPatch: Partial<NavigationBody> = {};
    if (typeof removedWindowId === 'number') {
      pipPatch = {
        ...(removedWindowId === body.pipWindowId
          ? { pipWindowId: undefined, pipTabId: undefined, pipWindowCreatedAt: undefined }
          : {}),
        ...(removedWindowId === body.lastNormalWindowId ? { lastNormalWindowId: undefined } : {}),
      };
    } else if (typeof createdWindowId === 'number') {
      if (this.isPipWindowDescriptor(createdWin, body)) {
        pipPatch = {
          pipWindowId: createdWindowId,
          pipTabId: createdWin?.tabs?.[0]?.id,
          pipWindowCreatedAt: now,
        };
      } else if (createdWin?.type === 'normal') {
        pipPatch = {
          lastNormalWindowId: createdWindowId,
          ...(!body.activeWindowId || body.activeWindowId === body.pipWindowId
            ? { activeWindowId: createdWindowId }
            : {}),
        };
      }
    }

    this.updateDisposition({
      ...pipPatch,
      windowLifecycleSyncAt: now,
      windowLifecycleSyncId: createdWindowId ?? removedWindowId,
    });
  }

  public handleWindowFocusChanged(signal: Signal<{ windowId?: number }>): void {
    const windowId = signal?.value?.windowId;
    if (typeof windowId === 'number' && windowId > 0) {
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      const isPipWindow = typeof body.pipWindowId === 'number' && windowId === body.pipWindowId;
      const now = Date.now();

      if (isPipWindow) {
        const pastCreationGrace =
          typeof body.pipWindowCreatedAt === 'number' ? now - body.pipWindowCreatedAt > 2500 : true;
        const shouldEmitPipSelected =
          Boolean(body.isExploring) && pastCreationGrace && body.lastFocusedWindowId !== windowId;
        const safeBrowserWinId = this.resolvePreferredBrowserWindowId(undefined, body);

        this.updateDisposition({
          lastFocusedWindowId: windowId,
          ...(typeof safeBrowserWinId === 'number' ? { activeWindowId: safeBrowserWinId } : {}),
          ...(shouldEmitPipSelected
            ? {
                lastNavigationChangedKey: `${windowId}|pip-selected|${now}`,
                lastNavigationChanged: {
                  url: 'nhiko://pip',
                  title: 'Ventana flotante PiP de Nhiko',
                  timestamp: now,
                  tabId: body.workingTabId ?? body.activeTabId ?? body.pipTabId ?? 0,
                  windowId,
                  status: 'left' as const,
                  eventType: 'pip-selected' as const,
                  ...(typeof body.activeTabId === 'number'
                    ? { previousTabId: body.activeTabId }
                    : {}),
                  ...(body.currentUrl ? { previousUrl: body.currentUrl } : {}),
                },
              }
            : {}),
        });
      } else {
        this.updateDisposition({
          lastFocusedWindowId: windowId,
          lastNormalWindowId: windowId,
          activeWindowId: windowId,
        });
      }
    }
  }

  private isInternalOrProtectedUrl(url?: string): boolean {
    let blocked = false;
    if (url) {
      const lower = url.trim().toLowerCase();
      blocked =
        lower.startsWith('chrome://') ||
        lower.startsWith('chrome-extension://') ||
        lower.startsWith('edge://') ||
        lower.startsWith('about:') ||
        lower.startsWith('devtools://') ||
        lower.startsWith('view-source:');
    }
    return blocked;
  }

  private isWebTab(tab?: { url?: string; pendingUrl?: string } | null): boolean {
    const candidate = tab?.url ?? tab?.pendingUrl ?? '';
    return candidate.startsWith('http://') || candidate.startsWith('https://');
  }

  private shouldRecordUrl(tabId: number, url: string): boolean {
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const isInternal = this.isInternalOrProtectedUrl(url) || !this.isWebTab({ url });
    const lastEntry = body.history[body.history.length - 1];
    const isConsecutiveDuplicate =
      Boolean(lastEntry) &&
      lastEntry.url === url &&
      lastEntry.tabId === tabId &&
      Date.now() - lastEntry.timestamp < 2000;

    return !isInternal && !isConsecutiveDuplicate;
  }

  private async commitRecordedNavigation(
    tabId: number,
    url: string,
    title: string | undefined,
    windowId: number | undefined,
    transition: 'navigation' | 'search' | 'activation' | 'restoration',
    nextTabs?: NavigationTabSummary[],
  ): Promise<void> {
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const now = Date.now();
    const entry: NavigationHistoryEntry = {
      id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
      tabId,
      windowId,
      url,
      title,
      timestamp: now,
      transition,
    };
    const capped = [...body.history, entry].slice(-DEFAULT_MAX_HISTORY_ENTRIES);
    const tabsList = nextTabs ?? body.openTabs;
    const webTabs = this.getOpenWebTabs(tabsList);
    const matchedTab = tabsList.find((t: NavigationTabSummary) => t.tabId === tabId);
    const isActiveTab =
      Boolean(matchedTab?.active) ||
      tabId === body.activeTabId ||
      typeof body.activeTabId !== 'number';
    const resolvedWorkingTabId = isActiveTab ? tabId : (body.workingTabId ?? body.activeTabId);
    const resolvedActiveTabId = isActiveTab ? tabId : body.activeTabId;
    const effectiveCurrentUrl = isActiveTab ? url : body.currentUrl;
    const effectiveCurrentTitle = isActiveTab ? title : body.currentTitle;
    const shouldClearPending =
      Boolean(body.pendingNavigation?.active) &&
      (isActiveTab ||
        !body.pendingNavigation?.tabId ||
        body.pendingNavigation?.tabId === tabId ||
        body.pendingNavigation?.url === url);
    const clearedPending: NavigationPendingLoad | undefined = shouldClearPending
      ? { active: false, tabId, startedAt: now }
      : undefined;
    const sessionSnapshot = this.buildSessionSnapshot(
      {
        activeTabId: resolvedActiveTabId,
        workingTabId: resolvedWorkingTabId,
        activeWindowId: isActiveTab ? (windowId ?? body.activeWindowId) : body.activeWindowId,
        currentUrl: effectiveCurrentUrl,
        currentTitle: effectiveCurrentTitle,
        tabStatus: 'complete',
        openTabs: webTabs,
        openTabsCount: Math.max(1, webTabs.length),
        ...(clearedPending ? { pendingNavigation: clearedPending } : {}),
      },
      capped.length,
      now,
    );

    const changedPatch = isActiveTab
      ? this.buildCompletedChangedPatch(
          tabId,
          windowId ?? body.activeWindowId,
          url,
          title,
          now,
        )
      : {};

    this.updateDisposition({
      openTabs: tabsList,
      history: capped,
      status: 'complete',
      ...(clearedPending ? { pendingNavigation: clearedPending } : {}),
      ...(typeof resolvedWorkingTabId === 'number' ? { workingTabId: resolvedWorkingTabId } : {}),
      ...(typeof resolvedActiveTabId === 'number' ? { activeTabId: resolvedActiveTabId } : {}),
      currentUrl: sessionSnapshot.currentUrl,
      currentTitle: sessionSnapshot.currentTitle,
      currentDomain: sessionSnapshot.currentDomain,
      lastRecordedEntry: entry,
      lastSessionSnapshot: sessionSnapshot,
      ...changedPatch,
    });

    await this.persistHistorySafely(capped);
  }

  private async persistHistorySafely(history: NavigationHistoryEntry[]): Promise<void> {
    try {
      await storage.set(NAVIGATION_STORAGE_KEY, history);
    } catch {
      // Ignorar fallo puntual de almacenamiento
    }
  }

  private getActiveWebTabId(): number | undefined {
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    let result: number | undefined;

    const workingWeb =
      typeof body.workingTabId === 'number'
        ? body.openTabs.find(
            (t: NavigationTabSummary) =>
              t.tabId === body.workingTabId && this.isWebTab({ url: t.url }),
          )
        : undefined;
    const activeWeb =
      workingWeb ??
      body.openTabs.find(
        (t: NavigationTabSummary) => t.active && this.isWebTab({ url: t.url }),
      );
    if (activeWeb) {
      result = activeWeb.tabId;
    } else {
      const windowWebTabs = body.openTabs.filter(
        (t: NavigationTabSummary) =>
          this.isWebTab({ url: t.url }) &&
          (body.activeWindowId === undefined || t.windowId === body.activeWindowId),
      );
      const fallbackPool =
        windowWebTabs.length > 0
          ? windowWebTabs
          : body.openTabs.filter((t: NavigationTabSummary) => this.isWebTab({ url: t.url }));
      const lastWebTab = fallbackPool[fallbackPool.length - 1];
      if (lastWebTab) {
        result = lastWebTab.tabId;
      }
    }

    return result;
  }

  private resolveTargetWebTabId(explicitTabId?: number): number | undefined {
    let targetTabId = explicitTabId;
    if (typeof targetTabId !== 'number') {
      targetTabId = this.getActiveWebTabId();
    }
    if (typeof targetTabId !== 'number') {
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      targetTabId = body.activeTabId;
    }
    return targetTabId;
  }

  private findExistingTabIdByUrl(url: string): number | undefined {
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const summary = body.openTabs.find((t: NavigationTabSummary) => t.url === url);
    return summary?.tabId;
  }

  private canUpdateTabWithUrl(tabId?: number): boolean {
    let navigable = typeof tabId === 'number';
    if (navigable) {
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      const summary = body.openTabs.find((t: NavigationTabSummary) => t.tabId === tabId);
      if (summary && this.isInternalOrProtectedUrl(summary.url)) {
        navigable = false;
      }
    }
    return navigable;
  }

  private navigateOrCreateTab(
    url: string,
    explicitTabId?: number,
    newTab?: boolean,
    extraPatch?: Partial<NavigationBody>,
    toolName: string = 'navigate',
  ): void {
    let targetTabId: number | undefined;
    if (typeof explicitTabId === 'number') {
      if (this.canUpdateTabWithUrl(explicitTabId)) {
        targetTabId = explicitTabId;
      }
    } else if (newTab !== true) {
      targetTabId = this.getActiveWebTabId();
    }

    const nextSequence = (this.body?.pendingTabAction?.sequenceId ?? 0) + 1;
    const isUpdate = typeof targetTabId === 'number';
    const focusPatch = this.buildWindowFocusPatch(targetTabId);
    const pendingPatch = this.buildPendingNavigationStartPatch({
      tabId: targetTabId,
      url,
      tool: toolName,
      createdNewTab: !isUpdate,
    });
    const now = Date.now();
    this.updateDisposition(
      isUpdate
        ? {
            ...extraPatch,
            ...focusPatch,
            ...pendingPatch,
            lastProgrammaticTabActionAt: now,
            lastProgrammaticTabId: targetTabId,
            pendingTabAction: {
              mode: 'update',
              tabId: targetTabId,
              url,
              active: true,
              sequenceId: nextSequence,
            },
          }
        : {
            ...extraPatch,
            ...focusPatch,
            ...pendingPatch,
            lastProgrammaticTabActionAt: now,
            lastProgrammaticTabId: undefined,
            pendingCreatedUrl: url,
            pendingTabAction: {
              mode: 'create',
              url,
              active: true,
              sequenceId: nextSequence,
            },
          },
    );
  }

  private resolvePortalOrHttpUrl(rawUrl?: string, portal?: string): string | undefined {
    let resolved: string | undefined;
    const candidate = (rawUrl ?? portal ?? '').trim();
    if (candidate) {
      const lower = candidate.toLowerCase();
      if (KNOWN_REAL_ESTATE_PORTAL_URLS[lower]) {
        resolved = KNOWN_REAL_ESTATE_PORTAL_URLS[lower];
      } else if (candidate.startsWith('http://') || candidate.startsWith('https://')) {
        resolved = candidate;
      } else if (candidate.includes('.') && !candidate.includes(' ')) {
        resolved = `https://${candidate}`;
      }
    }
    return resolved;
  }

  public override async handleNavigate(signal: Signal<NavigationNavigatePayload>): Promise<void> {
    const parsed = navigationNavigateSchema.safeParse(signal?.value);
    if (parsed.success) {
      const resolvedUrl =
        this.resolvePortalOrHttpUrl(parsed.data.url, parsed.data.portal) ??
        `https://${parsed.data.url.trim()}`;
      this.navigateOrCreateTab(resolvedUrl, parsed.data.tabId, parsed.data.newTab);
    } else {
      this.reportError('navigate', parsed.error.message);
    }
  }

  private buildDeduplicatedSearchQuery(query: string, location?: string, portal?: string): string {
    const base = query.trim();
    const normalizeWord = (word: string): string =>
      word
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    const seenWords = new Set(
      base
        .split(/\s+/)
        .map(normalizeWord)
        .filter((word) => word.length > 0),
    );
    const rawPortal = portal?.trim() ?? '';
    const sanitizedPortal =
      rawPortal && !INVALID_SEARCH_PORTAL_PLACEHOLDERS.includes(rawPortal.toLowerCase())
        ? rawPortal
        : '';
    const extraWords: string[] = [];
    for (const source of [location?.trim(), sanitizedPortal]) {
      if (!source) continue;
      for (const word of source.split(/\s+/)) {
        const normalized = normalizeWord(word);
        if (!normalized || seenWords.has(normalized)) continue;
        seenWords.add(normalized);
        extraWords.push(word);
      }
    }
    return [base, ...extraWords].filter(Boolean).join(' ');
  }

  public override async handleSearch(signal: Signal<NavigationSearchPayload>): Promise<void> {
    const parsed = navigationSearchSchema.safeParse(signal?.value);
    if (parsed.success) {
      const { query, location, portal, engineUrl, newTab } = parsed.data;
      const fullQuery = this.buildDeduplicatedSearchQuery(query, location, portal);
      const baseEngine = engineUrl ?? DEFAULT_SEARCH_ENGINE_URL;
      const searchUrl = `${baseEngine}${encodeURIComponent(fullQuery)}`;
      this.navigateOrCreateTab(searchUrl, undefined, newTab, undefined, 'search');
    } else {
      this.reportError('search', parsed.error.message);
    }
  }

  public override async handleBack(signal: Signal<NavigationBackPayload>): Promise<void> {
    const parsed = navigationBackSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const tabId = this.resolveTargetWebTabId(parsed.data.tabId);
      if (typeof tabId === 'number') {
        this.queueEngineCommand(
          'tabs.go-back',
          { tabId },
          this.buildPendingNavigationStartPatch({ tabId, tool: 'back', createdNewTab: false }),
        );
      }
    } else {
      this.reportError('back', parsed.error.message);
    }
  }

  public override async handleForward(signal: Signal<NavigationForwardPayload>): Promise<void> {
    const parsed = navigationForwardSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const tabId = this.resolveTargetWebTabId(parsed.data.tabId);
      if (typeof tabId === 'number') {
        this.queueEngineCommand(
          'tabs.go-forward',
          { tabId },
          this.buildPendingNavigationStartPatch({ tabId, tool: 'forward', createdNewTab: false }),
        );
      }
    } else {
      this.reportError('forward', parsed.error.message);
    }
  }

  public override async handleReload(signal: Signal<NavigationReloadPayload>): Promise<void> {
    const parsed = navigationReloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const tabId = this.resolveTargetWebTabId(parsed.data.tabId);
      if (typeof tabId === 'number') {
        this.queueEngineCommand(
          'tabs.reload',
          {
            tabId,
            ...(typeof parsed.data.bypassCache === 'boolean'
              ? { bypassCache: parsed.data.bypassCache }
              : {}),
          },
          this.buildPendingNavigationStartPatch({ tabId, tool: 'reload', createdNewTab: false }),
        );
      }
    } else {
      this.reportError('reload', parsed.error.message);
    }
  }

  private normalizeMatchText(value?: string): string {
    return (value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();
  }

  private findOpenWebTabMatch(
    tabId?: number,
    query?: string,
    url?: string,
  ): NavigationTabSummary | undefined {
    const webTabs = this.getOpenWebTabs();
    let matched: NavigationTabSummary | undefined;

    if (typeof tabId === 'number') {
      matched = webTabs.find((t: NavigationTabSummary) => t.tabId === tabId);
    }
    if (!matched && (query || url)) {
      const term = this.normalizeMatchText(query ?? url);
      if (term) {
        matched = webTabs.find(
          (t: NavigationTabSummary) =>
            this.normalizeMatchText(t.url).includes(term) ||
            this.normalizeMatchText(t.title).includes(term),
        );
      }
    }

    return matched;
  }

  private buildOpenTabActionPatch(
    rawUrl: string | undefined,
    active: boolean,
    pinned: boolean | undefined,
    extraPatch?: Partial<NavigationBody>,
  ): Partial<NavigationBody> {
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const normalizedUrl = this.resolvePortalOrHttpUrl(rawUrl);
    const existingTabId = normalizedUrl ? this.findExistingTabIdByUrl(normalizedUrl) : undefined;
    const nextSequence = (body.pendingTabAction?.sequenceId ?? 0) + 1;
    let patch: Partial<NavigationBody>;

    if (typeof existingTabId === 'number') {
      const matchedTab = body.openTabs.find((t: NavigationTabSummary) => t.tabId === existingTabId);
      const needsManualSwitchFeedback =
        active &&
        Boolean(matchedTab?.active) &&
        matchedTab?.status !== 'loading' &&
        Boolean(matchedTab?.url) &&
        this.isWebTab({ url: matchedTab?.url });
      const switchFeedbackPatch =
        needsManualSwitchFeedback && matchedTab?.url
          ? this.buildCompletedChangedPatch(
              existingTabId,
              matchedTab.windowId,
              matchedTab.url,
              matchedTab.title,
              Date.now(),
              {
                eventType: 'tab-switched',
                previousTabId: body.activeTabId,
                previousUrl: body.currentUrl,
                programmatic: true,
              },
            )
          : {};
      patch = {
        ...extraPatch,
        ...(active ? this.buildWindowFocusPatch(existingTabId) : {}),
        ...(active
          ? {
              workingTabId: existingTabId,
              lastProgrammaticTabActionAt: Date.now(),
              lastProgrammaticTabId: existingTabId,
            }
          : {}),
        ...switchFeedbackPatch,
        pendingTabAction: {
          mode: 'update',
          tabId: existingTabId,
          active,
          pinned,
          sequenceId: nextSequence,
        },
      };
    } else {
      patch = {
        ...extraPatch,
        ...(active && normalizedUrl
          ? this.buildPendingNavigationStartPatch({
              url: normalizedUrl,
              tool: 'open_tab',
              createdNewTab: true,
            })
          : {}),
        ...(active
          ? {
              ...this.buildWindowFocusPatch(),
              lastProgrammaticTabActionAt: Date.now(),
              lastProgrammaticTabId: undefined,
            }
          : {}),
        pendingCreatedUrl: normalizedUrl,
        pendingTabAction: {
          mode: 'create',
          url: normalizedUrl ?? 'about:blank',
          active,
          pinned,
          sequenceId: nextSequence,
        },
      };
    }

    return patch;
  }

  private buildFocusTabCommand(
    tabId?: number,
    query?: string,
    url?: string,
    extraPatch?: Partial<NavigationBody>,
  ): { tabId: number; patch: Partial<NavigationBody> } | undefined {
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const matched = this.findOpenWebTabMatch(tabId, query, url);
    const targetTabId = matched?.tabId ?? tabId;
    let result: { tabId: number; patch: Partial<NavigationBody> } | undefined;

    if (typeof targetTabId === 'number') {
      const tabSummary =
        matched ?? body.openTabs.find((t: NavigationTabSummary) => t.tabId === targetTabId);
      const isAlreadyActiveWeb =
        Boolean(tabSummary?.active) &&
        tabSummary?.status !== 'loading' &&
        Boolean(tabSummary?.url) &&
        this.isWebTab({ url: tabSummary?.url });
      const switchFeedbackPatch =
        isAlreadyActiveWeb && tabSummary?.url
          ? this.buildCompletedChangedPatch(
              targetTabId,
              tabSummary.windowId,
              tabSummary.url,
              tabSummary.title,
              Date.now(),
              {
                eventType: 'tab-switched',
                previousTabId: body.activeTabId,
                previousUrl: body.currentUrl,
                programmatic: true,
              },
            )
          : {};
      result = {
        tabId: targetTabId,
        patch: {
          ...extraPatch,
          workingTabId: targetTabId,
          lastProgrammaticTabActionAt: Date.now(),
          lastProgrammaticTabId: targetTabId,
          ...this.buildWindowFocusPatch(targetTabId),
          ...switchFeedbackPatch,
        },
      };
    }

    return result;
  }

  public override async handleOpen(signal: Signal<NavigationOpenPayload>): Promise<void> {
    const parsed = navigationOpenSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const active = parsed.data.active ?? true;
      this.updateDisposition(
        this.buildOpenTabActionPatch(parsed.data.url, active, parsed.data.pinned),
      );
    } else {
      this.reportError('open', parsed.error.message);
    }
  }

  public override async handleClose(signal: Signal<NavigationClosePayload>): Promise<void> {
    const parsed = navigationCloseSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      let targetTabId = parsed.data.tabId;
      if (typeof targetTabId !== 'number' && parsed.data.query?.trim()) {
        const term = parsed.data.query.trim().toLowerCase();
        const found = body.openTabs.find(
          (t) =>
            this.isWebTab({ url: t.url }) &&
            (t.url.toLowerCase().includes(term) || Boolean(t.title?.toLowerCase().includes(term))),
        );
        targetTabId = found?.tabId;
      }
      if (typeof targetTabId !== 'number') {
        targetTabId = this.getActiveWebTabId() ?? body.activeTabId;
      }
      if (typeof targetTabId === 'number') {
        this.queueEngineCommand('tabs.remove', { tabIds: [targetTabId] });
      }
    } else {
      this.reportError('close', parsed.error.message);
    }
  }

  public override async handleFocus(signal: Signal<NavigationFocusPayload>): Promise<void> {
    const parsed = navigationFocusSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const { tabId, query, url } = parsed.data;
      const focusCmd = this.buildFocusTabCommand(tabId, query, url);
      if (focusCmd) {
        this.queueEngineCommand('tabs.update', { tabId: focusCmd.tabId, active: true }, focusCmd.patch);
      }
    } else {
      this.reportError('focus', parsed.error.message);
    }
  }

  public override async handleDuplicate(signal: Signal<NavigationDuplicatePayload>): Promise<void> {
    const parsed = navigationDuplicateSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const tabId = this.resolveTargetWebTabId(parsed.data.tabId);
      if (typeof tabId === 'number') {
        this.queueEngineCommand('tabs.duplicate', { tabId });
      }
    } else {
      this.reportError('duplicate', parsed.error.message);
    }
  }

  public override async handleMove(signal: Signal<NavigationMovePayload>): Promise<void> {
    const parsed = navigationMoveSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const tabId = this.resolveTargetWebTabId(parsed.data.tabId);
      if (typeof tabId === 'number') {
        this.queueEngineCommand('tabs.move', {
          tabIds: [tabId],
          index: parsed.data.index,
          ...(typeof parsed.data.windowId === 'number' ? { windowId: parsed.data.windowId } : {}),
        });
      }
    } else {
      this.reportError('move', parsed.error.message);
    }
  }

  public override async handleGroup(signal: Signal<NavigationGroupPayload>): Promise<void> {
    const parsed = navigationGroupSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      let tabIds = parsed.data.tabIds ?? [];
      if (tabIds.length === 0 && parsed.data.query?.trim()) {
        const term = parsed.data.query.trim().toLowerCase();
        tabIds = body.openTabs
          .filter(
            (t) =>
              this.isWebTab({ url: t.url }) &&
              (t.url.toLowerCase().includes(term) || Boolean(t.title?.toLowerCase().includes(term))),
          )
          .map((t) => t.tabId);
      }
      if (tabIds.length > 0) {
        this.queueEngineCommand('tabs.group', {
          tabIds,
          ...(typeof parsed.data.groupId === 'number' ? { groupId: parsed.data.groupId } : {}),
        });
      }
    } else {
      this.reportError('group', parsed.error.message);
    }
  }

  public override async handleUngroup(signal: Signal<NavigationUngroupPayload>): Promise<void> {
    const parsed = navigationUngroupSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const tabIds =
        parsed.data.tabIds && parsed.data.tabIds.length > 0
          ? parsed.data.tabIds
          : typeof this.body?.workingTabId === 'number'
            ? [this.body.workingTabId]
            : [];
      if (tabIds.length > 0) {
        this.queueEngineCommand('tabs.ungroup', { tabIds });
      }
    } else {
      this.reportError('ungroup', parsed.error.message);
    }
  }

  public override async handleDiscard(signal: Signal<NavigationDiscardPayload>): Promise<void> {
    const parsed = navigationDiscardSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const tabId = parsed.data.tabId;
      if (typeof tabId === 'number') {
        this.queueEngineCommand('tabs.discard', { tabId });
      }
    } else {
      this.reportError('discard', parsed.error.message);
    }
  }

  public override async handleGetSession(_signal: Signal<NavigationGetSessionPayload>): Promise<void> {
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const webTabs = this.getOpenWebTabs(body.openTabs);
    const session = this.buildSessionSnapshot(
      {
        activeTabId: body.activeTabId,
        workingTabId: body.workingTabId,
        activeWindowId: body.activeWindowId,
        currentUrl: body.currentUrl,
        currentTitle: body.currentTitle,
        tabStatus: body.status,
        openTabs: webTabs,
        openTabsCount: webTabs.length,
      },
      body.history.length,
      Date.now(),
    );
    this.updateDisposition({
      lastSessionSnapshot: session,
      sessionResultEventId: (body.sessionResultEventId ?? 0) + 1,
    });
  }

  public override async handleGetTabs(signal: Signal<NavigationGetTabsPayload>): Promise<void> {
    const parsed = navigationGetTabsSchema.safeParse(signal?.value ?? {});
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const queryTerm = parsed.success ? (parsed.data?.query ?? '').trim().toLowerCase() : '';
    const domainTerm = parsed.success ? (parsed.data?.domain ?? '').trim().toLowerCase() : '';

    const webTabs = body.openTabs.filter((t) => {
      const isWeb = this.isWebTab({ url: t.url }) && !this.isInternalOrProtectedUrl(t.url);
      const queryOk =
        !queryTerm ||
        t.url.toLowerCase().includes(queryTerm) ||
        Boolean(t.title?.toLowerCase().includes(queryTerm));
      const domainOk = !domainTerm || t.url.toLowerCase().includes(domainTerm);
      return isWeb && queryOk && domainOk;
    });

    this.updateDisposition({
      lastTabsResult: {
        tabs: webTabs,
        total: webTabs.length,
      },
      tabsResultEventId: (body.tabsResultEventId ?? 0) + 1,
    });
  }

  public override async handleGetWindows(signal: Signal<NavigationGetWindowsPayload>): Promise<void> {
    const parsed = navigationGetWindowsSchema.safeParse(signal?.value ?? {});
    const populate = parsed.success ? (parsed.data?.populate ?? true) : true;
    this.queueEngineCommand('windows.get-all', { populate });
  }

  public override async handleGetHistory(signal: Signal<NavigationGetHistoryPayload>): Promise<void> {
    const parsed = navigationGetHistorySchema.safeParse(signal?.value ?? {});
    const limit = parsed.success ? (parsed.data?.limit ?? 10) : 10;
    const queryTerm = parsed.success ? (parsed.data?.query ?? '').trim().toLowerCase() : '';
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;

    const filtered = queryTerm
      ? body.history.filter(
          (h) =>
            h.url.toLowerCase().includes(queryTerm) ||
            Boolean(h.title?.toLowerCase().includes(queryTerm)),
        )
      : body.history;

    this.updateDisposition({
      lastHistoryResult: {
        history: filtered.slice(-limit),
        total: filtered.length,
      },
      historyResultEventId: (body.historyResultEventId ?? 0) + 1,
    });
  }

  public override async handleClearHistory(_signal: Signal<NavigationClearHistoryPayload>): Promise<void> {
    this.updateDisposition({
      history: [],
      lastRecordedEntry: undefined,
      historyClearedEventId: (this.body?.historyClearedEventId ?? 0) + 1,
    });

    try {
      await storage.remove(NAVIGATION_STORAGE_KEY);
    } catch {
      // Ignorar fallo puntual de almacenamiento
    }
  }

  @onStorageChanged<{ exploring?: boolean } | boolean>('navigation.exploring')
  public handleExploringStorageChanged(signal: Signal<any>): void {
    const val = signal.value;
    const isExploring = typeof val === 'boolean' ? val : Boolean(val?.exploring);
    if (isExploring !== Boolean(this.body?.isExploring)) {
      this.updateDisposition({ isExploring });
    }
  }

  @onStorageChanged<{ completed?: boolean } | boolean>('nhiko.setup.completed')
  public handleSetupCompletedStorageChanged(signal: Signal<any>): void {
    const val = signal.value;
    const completed = typeof val === 'boolean' ? val : Boolean(val?.completed);
    if (completed && !this.body?.isExploring) {
      this.updateDisposition({ isExploring: true });
    }
  }

  @onStorageChanged<Record<string, unknown>>(SignalType.CALL)
  public handleNavigationCallStorageChanged(signal: Signal<any>): void {
    void this.handleToolCall(signal);
  }

  @onStorageChanged<Record<string, unknown>>('assistant.call')
  public handleAssistantCallStorageChanged(signal: Signal<any>): void {
    void this.handleToolCall(signal);
  }

  @onStorageChanged<Record<string, unknown>>('navigation.capture-tab')
  public handleCaptureTabStorageChanged(signal: Signal<any>): void {
    const req = signal?.value as
      | { tabId?: number; windowId?: number; url?: string; requestId?: string }
      | undefined;
    if (req?.requestId) {
      const targetWindowId =
        typeof req.windowId === 'number' && req.windowId > 0
          ? req.windowId
          : this.body?.activeWindowId;
      this.updateDisposition({
        pendingEngineCommand: {
          signal: 'tabs.capture-visible',
          payload: {
            ...(typeof targetWindowId === 'number' && targetWindowId > 0
              ? { windowId: targetWindowId }
              : {}),
            format: 'jpeg',
            quality: 65,
            tabId: req.tabId ?? this.body?.workingTabId ?? this.body?.activeTabId,
            url: req.url ?? this.body?.currentUrl ?? '',
            requestId: req.requestId,
          },
          sequenceId: (this.body?.pendingEngineCommand?.sequenceId ?? 0) + 1,
        },
      });
    }
  }

  public handleTabsCapturedVisible(signal: Signal): void {
    const payload = this.extractPayload<{
      dataUrl?: string;
      tabId?: number;
      windowId?: number;
      url?: string;
      requestId?: string;
    }>(signal?.value);
    if (payload?.dataUrl && payload?.requestId) {
      this.updateDisposition({
        pendingVisualCapture: {
          tabId: payload.tabId ?? this.body?.workingTabId ?? this.body?.activeTabId,
          windowId: payload.windowId ?? this.body?.activeWindowId,
          url: payload.url ?? this.body?.currentUrl ?? '',
          requestId: payload.requestId,
          dataUrl: payload.dataUrl,
          timestamp: Date.now(),
        },
        visualCaptureEventId: (this.body?.visualCaptureEventId ?? 0) + 1,
      });
    }
  }

  public handleCommunicationChanged(signal: Signal): void {
    this.handleExploringStorageChanged(signal);
    this.handleSetupCompletedStorageChanged(signal);
    this.handleNavigationCallStorageChanged(signal);
    this.handleAssistantCallStorageChanged(signal);
    this.handleCaptureTabStorageChanged(signal);
  }

  public override async handleToolCall(signal: Signal): Promise<void> {
    const payload = signal?.value as
      | {
          callId?: string;
          sessionId?: string | null;
          navigationId?: string | null;
          name?: string;
          args?: Record<string, unknown>;
          tool?: string;
          arguments?: Record<string, unknown>;
          params?: Record<string, unknown>;
          turnContext?: NavigationTurnGroundingContext;
        }
      | undefined;

    const rawTool = (payload?.name ?? payload?.tool ?? '').trim();
    const callId = payload?.callId;
    const isDuplicate = Boolean(callId && callId === this.body?.lastProcessedCallId);

    if (rawTool && !isDuplicate && this.body?.isExploring) {
      const rawParams = payload?.args ?? payload?.arguments ?? payload?.params ?? {};
      const sanitizedCall = payload?.turnContext
        ? sanitizeNavigationToolCall(rawTool, rawParams, {
            ...payload.turnContext,
            navigationStatus:
              payload.turnContext.navigationStatus ??
              inferNavigationStatusFromUrl(this.body?.currentUrl),
            openTabsUrls: this.getOpenWebTabs(this.body?.openTabs).map(
              (t) => `${t.title ?? ''} ${t.url}`,
            ),
          })
        : { tool: rawTool, args: rawParams };
      const tool = sanitizedCall.tool;
      const params = sanitizedCall.args;
      const isTabOpening = tool === 'open_tab' || tool === 'new_tab' || tool === 'open';
      const isNavigation =
        tool === 'navigate' ||
        tool === 'open_url' ||
        tool === 'open_website' ||
        tool === 'open_site' ||
        tool === 'open_page' ||
        tool === 'browse' ||
        tool === 'portal';
      const isSearch =
        tool === 'search' ||
        tool === 'search_google' ||
        tool === 'search_details' ||
        tool === 'search_properties' ||
        tool === 'search_portal' ||
        tool === 'find';

      const isNavDomain =
        isTabOpening ||
        isNavigation ||
        isSearch ||
        tool === 'back' ||
        tool === 'forward' ||
        tool === 'reload' ||
        tool === 'close_tab' ||
        tool === 'close' ||
        tool === 'cancel_navigation' ||
        tool === 'cancel' ||
        tool === 'focus' ||
        tool === 'duplicate_tab' ||
        tool === 'move_tab' ||
        tool === 'group_tabs' ||
        tool === 'ungroup_tabs' ||
        tool === 'discard_tab' ||
        tool === 'get_session' ||
        tool === 'get_history' ||
        tool === 'get_windows' ||
        tool === 'list_windows' ||
        tool === 'windows' ||
        tool === 'get_tabs' ||
        tool === 'list_tabs' ||
        tool === 'tabs';

      if (isNavDomain) {
        const tabRef = this.body?.workingTabId ?? this.body?.activeTabId ?? 'new';
        const openTabsCount = this.getOpenWebTabs(this.body?.openTabs).length;
        const callPatch: Partial<NavigationBody> = {
          ...(callId ? { lastProcessedCallId: callId } : {}),
          ...(payload?.sessionId !== undefined ? { sessionId: payload.sessionId } : {}),
        };
        console.log(
          `[NavWorkflow] 3. EXEC | tool=${tool} | tab=${tabRef} | openTabs=${openTabsCount} | args=${JSON.stringify(params)}`,
        );

        if (isTabOpening) {
          const rawUrl = (params.url || params.targetUrl || params.link || params.site || params.website || params.query) as string | undefined;
          const active = typeof params.active === 'boolean' ? params.active : true;
          this.updateDisposition(
            this.buildOpenTabActionPatch(rawUrl, active, params.pinned as boolean | undefined, callPatch),
          );
        } else if (isNavigation) {
          const rawUrl = (params.url || params.targetUrl || params.link || params.site || params.website) as string | undefined;
          const portal = params.portal as string | undefined;
          const resolvedUrl = this.resolvePortalOrHttpUrl(rawUrl, portal);
          if (resolvedUrl) {
            this.navigateOrCreateTab(
              resolvedUrl,
              params.tabId as number | undefined,
              params.newTab as boolean | undefined,
              callPatch,
              tool,
            );
          } else {
            this.updateDisposition({
              ...callPatch,
              lastError: { operation: 'navigate', message: 'Se requiere una URL o portal válido para navegar.' },
            });
          }
        } else if (isSearch) {
          const query = (params.query || params.q || params.terms || params.search || '') as string;
          if (query.trim()) {
            const fullQuery = this.buildDeduplicatedSearchQuery(
              query,
              typeof params.location === 'string' ? params.location : undefined,
              typeof params.portal === 'string' ? params.portal : undefined,
            );
            const searchUrl = `${DEFAULT_SEARCH_ENGINE_URL}${encodeURIComponent(fullQuery)}`;
            this.navigateOrCreateTab(
              searchUrl,
              undefined,
              params.newTab as boolean | undefined,
              callPatch,
              'search',
            );
          } else {
            this.updateDisposition({
              ...callPatch,
              lastError: { operation: 'search', message: 'Se requiere un texto de búsqueda en query.' },
            });
          }
        } else if (tool === 'cancel_navigation' || tool === 'cancel') {
          this.updateDisposition(this.buildCancelNavigationPatch(callPatch));
        } else if (tool === 'back') {
          const tabId = this.resolveTargetWebTabId(params.tabId as number | undefined);
          if (typeof tabId === 'number') {
            this.queueEngineCommand('tabs.go-back', { tabId }, {
              ...callPatch,
              ...this.buildPendingNavigationStartPatch({ tabId, tool: 'back', createdNewTab: false }),
            });
          }
        } else if (tool === 'forward') {
          const tabId = this.resolveTargetWebTabId(params.tabId as number | undefined);
          if (typeof tabId === 'number') {
            this.queueEngineCommand('tabs.go-forward', { tabId }, {
              ...callPatch,
              ...this.buildPendingNavigationStartPatch({ tabId, tool: 'forward', createdNewTab: false }),
            });
          }
        } else if (tool === 'reload') {
          const tabId = this.resolveTargetWebTabId(params.tabId as number | undefined);
          if (typeof tabId === 'number') {
            this.queueEngineCommand(
              'tabs.reload',
              {
                tabId,
                ...(typeof params.bypassCache === 'boolean' ? { bypassCache: params.bypassCache } : {}),
              },
              {
                ...callPatch,
                ...this.buildPendingNavigationStartPatch({ tabId, tool: 'reload', createdNewTab: false }),
              },
            );
          }
        } else if (tool === 'close_tab' || tool === 'close') {
          const body = this.body ?? DEFAULT_NAVIGATION_BODY;
          let targetTabId = params.tabId as number | undefined;
          if (typeof targetTabId !== 'number' && typeof params.query === 'string' && params.query.trim()) {
            const term = params.query.trim().toLowerCase();
            targetTabId = body.openTabs.find(
              (t) =>
                this.isWebTab({ url: t.url }) &&
                (t.url.toLowerCase().includes(term) || Boolean(t.title?.toLowerCase().includes(term))),
            )?.tabId;
          }
          if (typeof targetTabId !== 'number') {
            targetTabId = this.getActiveWebTabId() ?? body.activeTabId;
          }
          if (typeof targetTabId === 'number') {
            this.queueEngineCommand('tabs.remove', { tabIds: [targetTabId] }, callPatch);
          }
        } else if (tool === 'focus') {
          const focusCmd = this.buildFocusTabCommand(
            params.tabId as number | undefined,
            params.query as string | undefined,
            params.url as string | undefined,
            callPatch,
          );
          if (focusCmd) {
            this.queueEngineCommand('tabs.update', { tabId: focusCmd.tabId, active: true }, focusCmd.patch);
          }
        } else if (tool === 'duplicate_tab') {
          const tabId = this.resolveTargetWebTabId(params.tabId as number | undefined);
          if (typeof tabId === 'number') {
            this.queueEngineCommand('tabs.duplicate', { tabId }, callPatch);
          }
        } else if (tool === 'move_tab') {
          const tabId = this.resolveTargetWebTabId(params.tabId as number | undefined);
          if (typeof tabId === 'number') {
            this.queueEngineCommand(
              'tabs.move',
              {
                tabIds: [tabId],
                index: typeof params.index === 'number' ? params.index : -1,
              },
              callPatch,
            );
          }
        } else if (tool === 'group_tabs') {
          const body = this.body ?? DEFAULT_NAVIGATION_BODY;
          let tabIds = Array.isArray(params.tabIds) ? (params.tabIds as number[]) : [];
          if (tabIds.length === 0 && typeof params.query === 'string' && params.query.trim()) {
            const term = params.query.trim().toLowerCase();
            tabIds = body.openTabs
              .filter(
                (t) =>
                  this.isWebTab({ url: t.url }) &&
                  (t.url.toLowerCase().includes(term) || Boolean(t.title?.toLowerCase().includes(term))),
              )
              .map((t) => t.tabId);
          }
          if (tabIds.length > 0) {
            this.queueEngineCommand('tabs.group', { tabIds }, callPatch);
          }
        } else if (tool === 'ungroup_tabs') {
          const tabIds = Array.isArray(params.tabIds)
            ? (params.tabIds as number[])
            : typeof this.body?.workingTabId === 'number'
              ? [this.body.workingTabId]
              : [];
          if (tabIds.length > 0) {
            this.queueEngineCommand('tabs.ungroup', { tabIds }, callPatch);
          }
        } else if (tool === 'discard_tab') {
          const tabId = params.tabId as number | undefined;
          if (typeof tabId === 'number') {
            this.queueEngineCommand('tabs.discard', { tabId }, callPatch);
          }
        } else if (tool === 'get_session') {
          if (callId) {
            this.updateDisposition(callPatch);
          } else {
            await this.handleGetSession({ ...signal, value: {} });
          }
        } else if (tool === 'get_history') {
          const body = this.body ?? DEFAULT_NAVIGATION_BODY;
          const limit = typeof params.limit === 'number' ? params.limit : 10;
          this.updateDisposition({
            ...callPatch,
            lastHistoryResult: {
              history: body.history.slice(-limit),
              total: body.history.length,
            },
            historyResultEventId: (body.historyResultEventId ?? 0) + 1,
          });
        } else if (tool === 'get_windows' || tool === 'list_windows' || tool === 'windows') {
          this.queueEngineCommand(
            'windows.get-all',
            { populate: typeof params.populate === 'boolean' ? params.populate : true },
            callPatch,
          );
        } else if (tool === 'get_tabs' || tool === 'list_tabs' || tool === 'tabs') {
          const body = this.body ?? DEFAULT_NAVIGATION_BODY;
          const webTabs = body.openTabs.filter(
            (t) => this.isWebTab({ url: t.url }) && !this.isInternalOrProtectedUrl(t.url),
          );
          this.updateDisposition({
            ...callPatch,
            lastTabsResult: { tabs: webTabs, total: webTabs.length },
            tabsResultEventId: (body.tabsResultEventId ?? 0) + 1,
          });
        }
      }
    }
  }
}

export { EngineNavigationUca as NavigationUca };
