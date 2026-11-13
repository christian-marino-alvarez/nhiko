import {
  type Cooky,
  type Signal,
  type Disposition,
  onDispositionChanged,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import { EngineTabs } from '@nhiko/capability-tabs/engine';
import { EngineWindows } from '@nhiko/capability-windows/engine';
import { Communication } from '@nhiko/capability-communication/engine';
import { EngineStorage } from '@nhiko/capability-storage/engine';
import { storage } from '@nhiko/capability-storage/facade';
import { BaseNavigationUca } from '../base.mts';
import {
  NAVIGATION_UCA_ID,
  DEFAULT_SEARCH_ENGINE_URL,
  DEFAULT_MAX_HISTORY_ENTRIES,
  NAVIGATION_STORAGE_KEY,
  DEFAULT_NAVIGATION_BODY,
} from '../constants.mts';
import {
  SignalType,
  type NavigationBody,
  type NavigationHistoryEntry,
  type NavigationTabSummary,
  type NavigationSession,
  type NavigationNavigatePayload,
  type NavigationSearchPayload,
  type NavigationBackPayload,
  type NavigationForwardPayload,
  type NavigationReloadPayload,
  type NavigationOpenPayload,
  type NavigationClosePayload,
  type NavigationFocusPayload,
  type NavigationGetSessionPayload,
  type NavigationGetHistoryPayload,
  type NavigationClearHistoryPayload,
  type NavigationNavigatedPayload,
  type NavigationLoadedPayload,
  type NavigationRecordedPayload,
  type NavigationHistoryPayload,
  type NavigationHistoryClearedPayload,
  type NavigationOpenedPayload,
  type NavigationClosedPayload,
  type NavigationFocusedPayload,
  type NavigationReloadedPayload,
  type NavigationError,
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
  navigationGetHistorySchema,
} from '../schema.mts';

interface CallQueueState {
  controller: ReadableStreamDefaultController<Signal>;
  lastSignature?: string;
  lastTimestamp?: number;
}

const callQueueStates = new WeakMap<EngineNavigationUca, CallQueueState>();

export class EngineNavigationUca extends BaseNavigationUca {
  public static readonly __ID__: string = NAVIGATION_UCA_ID;
  public static override disposition: Disposition<NavigationBody> = {
    ...BaseNavigationUca.disposition,
    reactTo: [
      ...(BaseNavigationUca.disposition.reactTo ?? []),
      'communication.changed',
      'tabs.on-activated',
      'tabs.on-updated',
      'tabs.on-created',
      'tabs.on-removed',
      'windows.all',
      'windows.on-created',
      'windows.on-removed',
    ],
    inputs: [
      ...(BaseNavigationUca.disposition.inputs ?? []),
      {
        signal: 'communication.changed',
        type: 'communication.changed.event',
        handler: EngineNavigationUca.prototype.handleCommunicationChanged as any,
        description: 'Recepción de cambios en Session Storage (assistant.call y navigation.exploring)',
      },
      {
        signal: 'assistant.call',
        type: 'assistant.call.result',
        handler: EngineNavigationUca.prototype.handleAssistantCall as any,
        description: 'Interpretar y ejecutar llamadas a herramientas de navegación emitidas por Assistant',
      },
      {
        signal: 'tabs.on-activated',
        type: 'tabs.on-activated.event',
        handler: EngineNavigationUca.prototype.handleTabActivated as any,
        description: 'Reacción al cambio de pestaña activa del usuario',
      },
      {
        signal: 'tabs.on-updated',
        type: 'tabs.on-updated.event',
        handler: EngineNavigationUca.prototype.handleTabUpdated as any,
        description: 'Reacción a la actualización de URL o estado de carga de pestaña',
      },
      {
        signal: 'tabs.on-created',
        type: 'tabs.on-created.event',
        handler: EngineNavigationUca.prototype.handleTabCreated as any,
        description: 'Reacción a la creación de una nueva pestaña por el usuario',
      },
      {
        signal: 'tabs.on-removed',
        type: 'tabs.on-removed.event',
        handler: EngineNavigationUca.prototype.handleTabRemoved as any,
        description: 'Reacción al cierre de pestaña',
      },
      {
        signal: 'tabs.queried',
        type: 'tabs.queried.result',
        handler: EngineNavigationUca.prototype.handleTabsQueried as any,
        description: 'Recepción del listado inicial o actualizado de pestañas abiertas',
      },
      {
        signal: 'tabs.created',
        type: 'tabs.created.result',
        handler: EngineNavigationUca.prototype.handleTabCreatedResult as any,
        description: 'Recepción de confirmación de pestaña creada',
      },
      {
        signal: 'windows.all',
        type: 'windows.list.result',
        handler: EngineNavigationUca.prototype.handleWindowsAll as any,
        description: 'Recepción del listado de ventanas abiertas con sus pestañas',
      },
      {
        signal: 'windows.on-created',
        type: 'windows.window.result',
        handler: EngineNavigationUca.prototype.handleWindowLifecycleChanged as any,
        description: 'Reacción a la creación de una ventana del navegador',
      },
      {
        signal: 'windows.on-removed',
        type: 'windows.window-id.result',
        handler: EngineNavigationUca.prototype.handleWindowLifecycleChanged as any,
        description: 'Reacción al cierre de una ventana del navegador',
      },
    ],
  };

  public constructor() {
    super('engine-navigation');
  }

  public override catalog(): Cooky {
    return [
      this.addToCatalog(EngineTabs),
      this.addToCatalog(EngineWindows),
      this.addToCatalog(Communication),
      this.addToCatalog(EngineStorage),
    ];
  }

  protected override onInnervated(): void {
    super.onInnervated();
    this.initCallQueuePipeline();
  }

  public override denervate(): void {
    const state = callQueueStates.get(this);
    if (state) {
      try {
        state.controller.close();
      } catch {
        // Ignorar si ya está cerrado
      }
      callQueueStates.delete(this);
    }
    super.denervate();
  }

  private initCallQueuePipeline(): CallQueueState | null {
    const existing = callQueueStates.get(this);
    if (existing) {
      return existing;
    }

    let streamController: ReadableStreamDefaultController<Signal> | null = null;
    const inputStream = new ReadableStream<Signal>({
      start: (controller) => {
        streamController = controller;
      },
      cancel: () => {
        callQueueStates.delete(this);
      },
    });

    if (!streamController) {
      return null;
    }

    const queueState: CallQueueState = { controller: streamController };
    callQueueStates.set(this, queueState);

    const dedupAndValidateTransform = new TransformStream<Signal, Signal>({
      transform: (signal, controller) => {
        const payload = signal?.value as { tool?: string; arguments?: Record<string, unknown>; callId?: string } | undefined;
        if (payload?.tool) {
          const signature = payload.callId
            ? `id:${payload.callId}`
            : `cmd:${payload.tool}:${JSON.stringify(payload.arguments ?? {})}`;
          const now = Date.now();
          const isDuplicate =
            signature === queueState.lastSignature &&
            now - (queueState.lastTimestamp ?? 0) < 1500;
          if (isDuplicate) {
            console.log('[EngineNavigationUca] 🧹 Descartando comando duplicado en cola:', signature);
          } else {
            queueState.lastSignature = signature;
            queueState.lastTimestamp = now;
            controller.enqueue(signal);
          }
        }
      },
    });

    const executionSink = new WritableStream<Signal>({
      write: async (signal) => {
        await this.executeQueuedAssistantCall(signal);
      },
    });

    void inputStream
      .pipeThrough(dedupAndValidateTransform)
      .pipeTo(executionSink)
      .catch((err) => {
        console.warn('[EngineNavigationUca] ⚠️ Pipeline de cola navigation finalizado con error:', err);
      });

    return queueState;
  }

  protected override async onReady(): Promise<void> {
    await this.restorePersistedHistory();
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.session) {
        const sessionData = await chrome.storage.session.get(['navigation.exploring', 'nhiko.setup.completed']);
        if (
          sessionData &&
          ((sessionData as any)['navigation.exploring']?.exploring ||
            (sessionData as any)['nhiko.setup.completed']?.setupCompleted)
        ) {
          this.updateDisposition({ isExploring: true });
        }
      }
    } catch {
      // Ignorar fallo de storage session
    }
    this.pulse('tabs.query', {});
  }

  public handleWindowsAll(signal: Signal<Array<{ id?: number; focused: boolean; type?: string; tabs?: Array<{ id?: number; windowId?: number; url?: string; title?: string; active?: boolean; status?: string }> }>>): void {
    const windows = Array.isArray(signal?.value) ? signal.value : [];
    const summary = {
      windowsCount: windows.length,
      windows: windows.map((w) => ({
        windowId: w.id,
        focused: w.focused,
        type: w.type,
        tabsCount: w.tabs?.length ?? 0,
        tabs: (w.tabs ?? []).map((t) => ({
          tabId: t.id,
          title: t.title,
          url: t.url,
          active: Boolean(t.active),
        })),
      })),
      timestamp: Date.now(),
    };
    this.pulse('communication.set', { event: 'navigation.windows', value: summary });
  }

  public handleWindowLifecycleChanged(_signal: Signal): void {
    const now = Date.now();
    const lastSyncAt = this.body?.windowLifecycleSyncAt ?? 0;
    if (now - lastSyncAt >= 250) {
      this.updateDisposition({
        windowLifecycleSyncAt: now,
        windowLifecycleSyncId: (this.body?.windowLifecycleSyncId ?? 0) + 1,
      });
    }
  }

  @onDispositionChanged<number>('windowLifecycleSyncId')
  private onWindowLifecycleSyncChanged(syncId?: number): void {
    if (syncId) {
      this.pulse('windows.get-all', { populate: true });
    }
  }

  private async restorePersistedHistory(): Promise<void> {
    try {
      const persisted = await storage.get<NavigationHistoryEntry[]>(NAVIGATION_STORAGE_KEY);
      if (Array.isArray(persisted)) {
        this.updateDisposition({
          history: persisted.slice(-DEFAULT_MAX_HISTORY_ENTRIES),
        });
      }
    } catch {
      // Ignorar fallo de restauración en arranque
    }
  }

  @onDispositionPresent('lastRecordedEntry')
  public onRecordedEntryPresent(entry?: NavigationHistoryEntry): void {
    if (entry) {
      const payload: NavigationRecordedPayload = { entry };
      this.pulse(SignalType.RECORDED, payload);
    }
  }

  @onDispositionPresent('lastSessionSnapshot')
  public onSessionSnapshotPresent(session?: NavigationSession): void {
    if (session) {
      this.pulse(SignalType.SESSION, session);
    }
  }

  public async handleTabActivated(signal: Signal<{ tabId: number; windowId: number }>): Promise<void> {
    const { tabId, windowId } = signal.value;
    this.updateDisposition({
      activeTabId: tabId,
      activeWindowId: windowId,
    });

    if (typeof chrome !== 'undefined' && chrome.tabs?.get) {
      try {
        const tab = await chrome.tabs.get(tabId);
        if (tab.url) {
          await this.recordNavigation(tabId, tab.url, tab.title, windowId, 'activation');
        }
      } catch {
        // Pestaña cerrada o inaccesible
      }
    }
  }

  public async handleTabUpdated(
    signal: Signal<{
      tabId: number;
      changeInfo: { status?: string; url?: string; title?: string };
      tab: { url?: string; title?: string; status?: string; windowId?: number };
    }>
  ): Promise<void> {
    const { tabId, changeInfo, tab } = signal.value;
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const isCurrentActive = tabId === body.activeTabId;

    const newUrl = changeInfo.url ?? tab.url;
    const newTitle = changeInfo.title ?? tab.title;
    const newStatus = (changeInfo.status ?? tab.status) as 'loading' | 'complete' | undefined;

    if (isCurrentActive) {
      this.updateDisposition({
        currentUrl: newUrl ?? body.currentUrl,
        currentTitle: newTitle ?? body.currentTitle,
        status: newStatus ?? body.status,
      });
    }

    if (newUrl && (changeInfo.url || changeInfo.status === 'complete')) {
      await this.recordNavigation(tabId, newUrl, newTitle, tab.windowId, 'navigation');

      if (changeInfo.status === 'complete') {
        const loadedPayload: NavigationLoadedPayload = {
          tabId,
          url: newUrl,
          title: newTitle,
          timestamp: Date.now(),
        };
        this.pulse(SignalType.LOADED, loadedPayload);
      }
    }
  }

  public async handleTabCreated(
    signal: Signal<{ id?: number; windowId?: number; url?: string; title?: string }>
  ): Promise<void> {
    const tab = signal.value;
    if (tab.id && tab.url) {
      await this.recordNavigation(tab.id, tab.url, tab.title, tab.windowId, 'navigation');
    }
  }

  public async handleTabRemoved(
    signal: Signal<{ tabId: number; removeInfo: { windowId: number; isWindowClosing: boolean } }>
  ): Promise<void> {
    const { tabId } = signal.value;
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const filteredTabs = body.openTabs.filter((t: NavigationTabSummary) => t.tabId !== tabId);
    const wasActive = body.activeTabId === tabId;

    this.updateDisposition({
      activeTabId: wasActive ? undefined : body.activeTabId,
      currentUrl: wasActive ? undefined : body.currentUrl,
      currentTitle: wasActive ? undefined : body.currentTitle,
      openTabs: filteredTabs,
    });
  }

  public async handleTabsQueried(
    signal: Signal<Array<{ id?: number; windowId?: number; url?: string; title?: string; active?: boolean; status?: string }>>
  ): Promise<void> {
    const tabs = signal.value;
    if (Array.isArray(tabs)) {
      const summaries: NavigationTabSummary[] = tabs
        .filter((t) => typeof t.id === 'number')
        .map((t) => ({
          tabId: t.id!,
          windowId: t.windowId ?? 0,
          url: t.url ?? '',
          title: t.title,
          active: Boolean(t.active),
          status: t.status,
        }));

      const activeTab = summaries.find((t: NavigationTabSummary) => t.active);
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;

      this.updateDisposition({
        openTabs: summaries,
        activeTabId: activeTab?.tabId ?? body.activeTabId,
        activeWindowId: activeTab?.windowId ?? body.activeWindowId,
        currentUrl: activeTab?.url ?? body.currentUrl,
        currentTitle: activeTab?.title ?? body.currentTitle,
      });

      if (activeTab && activeTab.url) {
        void this.recordNavigation(activeTab.tabId, activeTab.url, activeTab.title, activeTab.windowId, 'activation');
      }
    }
  }

  public async handleTabCreatedResult(
    signal: Signal<{ id?: number; windowId?: number; url?: string }>
  ): Promise<void> {
    const tab = signal.value;
    if (tab.id) {
      const openedPayload: NavigationOpenedPayload = {
        tabId: tab.id,
        url: tab.url,
        timestamp: Date.now(),
      };
      this.pulse(SignalType.OPENED, openedPayload);
    }
  }

  private async recordNavigation(
    tabId: number,
    url: string,
    title?: string,
    windowId?: number,
    transition: 'navigation' | 'search' | 'activation' | 'restoration' = 'navigation'
  ): Promise<void> {
    if (this.isRecordableNavigation(tabId, url)) {
      await this.commitRecordedNavigation(tabId, url, title, windowId, transition);
    }
  }

  private isRecordableNavigation(tabId: number, url: string): boolean {
    const isInternalUrl =
      !url ||
      url.startsWith('chrome://') ||
      url.startsWith('chrome-extension://') ||
      url.startsWith('devtools://') ||
      url === 'about:blank';

    const history = (this.body ?? DEFAULT_NAVIGATION_BODY).history;
    const lastEntry = history[history.length - 1];
    const isConsecutiveDuplicate =
      Boolean(lastEntry) &&
      lastEntry.url === url &&
      lastEntry.tabId === tabId &&
      Date.now() - lastEntry.timestamp < 2000;

    return !isInternalUrl && !isConsecutiveDuplicate;
  }

  private buildNavigationRecord(
    tabId: number,
    url: string,
    title: string | undefined,
    windowId: number | undefined,
    transition: 'navigation' | 'search' | 'activation' | 'restoration'
  ): {
    entry: NavigationHistoryEntry;
    capped: NavigationHistoryEntry[];
    sessionSnapshot: NavigationSession;
  } {
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const now = Date.now();
    const entry: NavigationHistoryEntry = {
      id: String(now) + '-' + Math.random().toString(36).slice(2, 7),
      tabId,
      windowId,
      url,
      title,
      timestamp: now,
      transition,
    };
    const capped = [...body.history, entry].slice(-DEFAULT_MAX_HISTORY_ENTRIES);
    const isActiveTab = tabId === (body.activeTabId ?? tabId);
    const sessionSnapshot: NavigationSession = {
      activeTabId: body.activeTabId,
      activeWindowId: body.activeWindowId,
      currentUrl: isActiveTab ? url : body.currentUrl,
      currentTitle: isActiveTab ? title : body.currentTitle,
      status: body.status,
      openTabsCount: body.openTabs.length,
      historyCount: capped.length,
      timestamp: now,
    };

    return { entry, capped, sessionSnapshot };
  }

  private async commitRecordedNavigation(
    tabId: number,
    url: string,
    title: string | undefined,
    windowId: number | undefined,
    transition: 'navigation' | 'search' | 'activation' | 'restoration'
  ): Promise<void> {
    const { entry, capped, sessionSnapshot } = this.buildNavigationRecord(
      tabId,
      url,
      title,
      windowId,
      transition
    );

    this.updateDisposition({
      history: capped,
      currentUrl: sessionSnapshot.currentUrl,
      currentTitle: sessionSnapshot.currentTitle,
      lastRecordedEntry: entry,
      lastSessionSnapshot: sessionSnapshot,
    });

    await this.persistHistorySafely(capped);
  }

  private async persistHistorySafely(history: NavigationHistoryEntry[]): Promise<void> {
    try {
      await storage.set(NAVIGATION_STORAGE_KEY, history);
    } catch {
      // Ignorar fallo de almacenamiento
    }
  }

  public override async handleNavigate(signal: Signal<NavigationNavigatePayload>): Promise<void> {
    const parsed = navigationNavigateSchema.safeParse(signal?.value);

    if (parsed.success) {
      this.dispatchTabNavigation(parsed.data);
    } else {
      const err: NavigationError = { operation: 'navigate', message: parsed.error.message };
      this.pulse(SignalType.ERROR, err);
    }
  }

  private dispatchTabNavigation(payload: NavigationNavigatePayload): void {
    const normalizedUrl = this.normalizeHttpUrl(payload.url);
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const targetTabId = payload.tabId ?? body.activeTabId;

    if (payload.newTab || !targetTabId) {
      this.pulse('tabs.create', { url: normalizedUrl, active: true });
    } else {
      this.pulse('tabs.update', { tabId: targetTabId, url: normalizedUrl });
    }
  }

  private normalizeHttpUrl(url: string): string {
    const hasProtocol = url.startsWith('http://') || url.startsWith('https://');
    return hasProtocol ? url : 'https://' + url;
  }

  public override async handleSearch(signal: Signal<NavigationSearchPayload>): Promise<void> {
    const parsed = navigationSearchSchema.safeParse(signal?.value);

    if (parsed.success) {
      const { query, engineUrl, newTab } = parsed.data;
      const baseEngine = engineUrl ?? DEFAULT_SEARCH_ENGINE_URL;
      const searchUrl = baseEngine + encodeURIComponent(query);
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      const targetTabId = body.activeTabId;

      if (newTab || !targetTabId) {
        this.pulse('tabs.create', { url: searchUrl, active: true });
      } else {
        this.pulse('tabs.update', { tabId: targetTabId, url: searchUrl });
      }
    } else {
      const err: NavigationError = { operation: 'search', message: parsed.error.message };
      this.pulse(SignalType.ERROR, err);
    }
  }

  public override async handleBack(signal: Signal<NavigationBackPayload>): Promise<void> {
    const parsed = navigationBackSchema.safeParse(signal?.value ?? {});

    if (parsed.success) {
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      const tabId = parsed.data.tabId ?? body.activeTabId;
      if (tabId) {
        this.pulse('tabs.go-back', { tabId });
      }
    } else {
      const err: NavigationError = { operation: 'back', message: parsed.error.message };
      this.pulse(SignalType.ERROR, err);
    }
  }

  public override async handleForward(signal: Signal<NavigationForwardPayload>): Promise<void> {
    const parsed = navigationForwardSchema.safeParse(signal?.value ?? {});

    if (parsed.success) {
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      const tabId = parsed.data.tabId ?? body.activeTabId;
      if (tabId) {
        this.pulse('tabs.go-forward', { tabId });
      }
    } else {
      const err: NavigationError = { operation: 'forward', message: parsed.error.message };
      this.pulse(SignalType.ERROR, err);
    }
  }

  public override async handleReload(signal: Signal<NavigationReloadPayload>): Promise<void> {
    const parsed = navigationReloadSchema.safeParse(signal?.value ?? {});

    if (parsed.success) {
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      const tabId = parsed.data.tabId ?? body.activeTabId;
      if (tabId) {
        this.pulse('tabs.reload', { tabId, bypassCache: parsed.data.bypassCache });
      }
    } else {
      const err: NavigationError = { operation: 'reload', message: parsed.error.message };
      this.pulse(SignalType.ERROR, err);
    }
  }

  public override async handleOpen(signal: Signal<NavigationOpenPayload>): Promise<void> {
    const parsed = navigationOpenSchema.safeParse(signal?.value ?? {});

    if (parsed.success) {
      this.pulse('tabs.create', {
        url: parsed.data.url,
        active: parsed.data.active ?? true,
      });
    } else {
      const err: NavigationError = { operation: 'open', message: parsed.error.message };
      this.pulse(SignalType.ERROR, err);
    }
  }

  public override async handleClose(signal: Signal<NavigationClosePayload>): Promise<void> {
    const parsed = navigationCloseSchema.safeParse(signal?.value ?? {});

    if (parsed.success) {
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      const targetTabId = parsed.data.tabId ?? body.activeTabId;
      if (targetTabId) {
        this.pulse('tabs.remove', { tabIds: [targetTabId] });
      }
    } else {
      const err: NavigationError = { operation: 'close', message: parsed.error.message };
      this.pulse(SignalType.ERROR, err);
    }
  }

  public override async handleFocus(signal: Signal<NavigationFocusPayload>): Promise<void> {
    const parsed = navigationFocusSchema.safeParse(signal?.value ?? {});

    if (parsed.success) {
      const { tabId, windowId, query, url } = parsed.data;
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;

      let targetTabId = tabId;
      let targetWindowId = windowId;

      if (!targetTabId && (query || url)) {
        const searchTerm = (query ?? url ?? '').toLowerCase();
        const match = body.openTabs.find(
          (t: NavigationTabSummary) =>
            t.url.toLowerCase().includes(searchTerm) ||
            Boolean(t.title && t.title.toLowerCase().includes(searchTerm))
        );
        if (match) {
          targetTabId = match.tabId;
          targetWindowId = match.windowId;
        }
      }

      if (targetTabId) {
        this.pulse('tabs.update', { tabId: targetTabId, active: true });
        if (typeof chrome !== 'undefined' && targetWindowId && chrome.windows?.update) {
          chrome.windows.update(targetWindowId, { focused: true });
        }
      }
    } else {
      const err: NavigationError = { operation: 'focus', message: parsed.error.message };
      this.pulse(SignalType.ERROR, err);
    }
  }

  public override async handleGetSession(_signal: Signal<NavigationGetSessionPayload>): Promise<void> {
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const session: NavigationSession = {
      activeTabId: body.activeTabId,
      activeWindowId: body.activeWindowId,
      currentUrl: body.currentUrl,
      currentTitle: body.currentTitle,
      status: body.status,
      openTabsCount: body.openTabs.length,
      historyCount: body.history.length,
      timestamp: Date.now(),
    };
    this.pulse(SignalType.SESSION, session);
  }

  public override async handleGetHistory(signal: Signal<NavigationGetHistoryPayload>): Promise<void> {
    const parsed = navigationGetHistorySchema.safeParse(signal?.value ?? {});
    const limit = parsed.success ? parsed.data?.limit ?? 10 : 10;
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    const sliced = body.history.slice(-limit);

    const historyPayload: NavigationHistoryPayload = {
      history: sliced,
      total: body.history.length,
    };
    this.pulse(SignalType.HISTORY, historyPayload);
  }

  public override async handleClearHistory(_signal: Signal<NavigationClearHistoryPayload>): Promise<void> {
    this.updateDisposition({
      history: [],
      lastRecordedEntry: undefined,
    });

    try {
      await storage.remove(NAVIGATION_STORAGE_KEY);
    } catch {
      // Ignorar fallo de almacenamiento
    }

    const clearedPayload: NavigationHistoryClearedPayload = {
      timestamp: Date.now(),
    };
    this.pulse(SignalType.HISTORY_CLEARED, clearedPayload);
  }

  @onStorageChanged<{ exploring?: boolean }>('navigation.exploring')
  public handleExploringStorageChanged(signal: Signal<any>): void {
    const payload = signal.value as { exploring?: boolean } | undefined;
    if (payload?.exploring) {
      console.log('[EngineNavigationUca] 🌟 navigation.exploring confirmado desde Communication');
      this.updateDisposition({ isExploring: true });
    }
  }

  @onStorageChanged<{ setupCompleted?: boolean }>('nhiko.setup.completed')
  public handleSetupCompletedStorageChanged(signal: Signal<any>): void {
    const payload = signal.value as { setupCompleted?: boolean } | undefined;
    if (payload?.setupCompleted) {
      console.log('[EngineNavigationUca] 🌟 nhiko.setup.completed confirmado desde Communication');
      this.updateDisposition({ isExploring: true });
    }
  }

  @onStorageChanged<{ tool?: string; arguments?: Record<string, unknown>; callId?: string }>('assistant.call')
  public handleAssistantCallStorageChanged(signal: Signal<any>): void {
    console.log('[EngineNavigationUca] 🚀 assistant.call recibido directamente desde Communication:', signal.value);
    this.handleAssistantCall(signal);
  }

  public handleCommunicationChanged(signal: Signal): void {
    this.handleExploringStorageChanged(signal);
    this.handleSetupCompletedStorageChanged(signal);
    this.handleAssistantCallStorageChanged(signal);
  }

  public handleAssistantCall(signal: Signal): void {
    const state = callQueueStates.get(this) ?? this.initCallQueuePipeline();
    if (!state) {
      console.warn('[EngineNavigationUca] ⚠️ No se pudo inicializar la cola de navegación.');
      return;
    }
    try {
      state.controller.enqueue(signal);
    } catch (err) {
      console.warn('[EngineNavigationUca] ⚠️ No se pudo encolar petición de navegación:', err);
    }
  }

  private async executeQueuedAssistantCall(signal: Signal): Promise<void> {
    const payload = signal.value as { tool?: string; arguments?: Record<string, unknown> } | undefined;
    if (payload?.tool) {
      if (!this.body?.isExploring) {
        console.warn(
          `[EngineNavigationUca] ⏸️ Ignorando comando "${payload.tool}" de Assistant: el foco se mantiene en Nhiko hasta que el usuario explore.`
        );
      } else {
        const tool = payload.tool;
        const params = payload.arguments ?? {};
        console.log(`[EngineNavigationUca] 🧭 Ejecutando llamada de herramienta "${tool}":`, params);

    const isTabOpening =
      tool === 'open_tab' ||
      tool === 'new_tab' ||
      tool === 'open' ||
      params.newTab === true;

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

    if (isTabOpening) {
      const rawUrl = (params.url || params.targetUrl || params.link || params.site || params.website || params.query) as string | undefined;
      const normalizedUrl = this.normalizePortalUrl(rawUrl);
      await this.handleOpen({ ...signal, value: { url: normalizedUrl, active: true } });
    } else if (isNavigation) {
      const rawUrl = (params.url || params.targetUrl || params.link || params.site || params.website || params.query) as string | undefined;
      const normalizedUrl = this.normalizePortalUrl(rawUrl);
      if (normalizedUrl) {
        await this.handleNavigate({ ...signal, value: { url: normalizedUrl, newTab: params.newTab as boolean | undefined } });
      } else if (rawUrl) {
        await this.handleSearch({ ...signal, value: { query: rawUrl } });
      } else {
        await this.handleOpen({ ...signal, value: { url: undefined } });
      }
    } else if (isSearch) {
      const query = (params.query || params.terms || params.q || params.search || params.details || params.location || '') as string;
      if (query) {
        await this.handleSearch({ ...signal, value: { query } });
      } else if (params.url || params.targetUrl || params.link || params.site) {
        const rawUrl = (params.url || params.targetUrl || params.link || params.site) as string;
        const normalizedUrl = this.normalizePortalUrl(rawUrl);
        await this.handleNavigate({ ...signal, value: { url: normalizedUrl ?? rawUrl } });
      }
    } else if (tool === 'back') {
      await this.handleBack({ ...signal, value: {} });
    } else if (tool === 'forward') {
      await this.handleForward({ ...signal, value: {} });
    } else if (tool === 'reload') {
      await this.handleReload({ ...signal, value: {} });
    } else if (tool === 'close_tab' || tool === 'close') {
      await this.handleClose({ ...signal, value: {} });
    } else if (tool === 'focus') {
      await this.handleFocus({ ...signal, value: params as any });
    } else if (tool === 'get_history') {
      await this.handleGetHistory({ ...signal, value: params as any });
    } else if (tool === 'get_windows' || tool === 'list_windows' || tool === 'windows') {
      this.pulse('windows.get-all', { populate: (params.populate as boolean | undefined) ?? true });
    } else if (tool === 'get_tabs' || tool === 'list_tabs' || tool === 'tabs') {
      this.pulse('tabs.query', {});
    }
      }
    }
  }

  private normalizePortalUrl(raw?: string): string | undefined {
    if (!raw) return undefined;
    const trimmed = raw.trim();
    const lower = trimmed.toLowerCase();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
    if (lower === 'idealista' || lower.startsWith('idealista.')) {
      return 'https://www.idealista.com';
    }
    if (lower === 'fotocasa' || lower.startsWith('fotocasa.')) {
      return 'https://www.fotocasa.es';
    }
    if (lower === 'pisos.com' || lower === 'pisoscom' || lower === 'pisos') {
      return 'https://www.pisos.com';
    }
    if (lower === 'habitaclia' || lower.startsWith('habitaclia.')) {
      return 'https://www.habitaclia.com';
    }
    if (lower.includes('.') && !lower.includes(' ')) {
      return `https://${trimmed}`;
    }
    return undefined;
  }
}

export { EngineNavigationUca as NavigationUca };
