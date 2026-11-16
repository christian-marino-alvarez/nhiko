import {
  type Cooky,
  type Disposition,
  type Signal,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import { EngineTabs } from '@nhiko/capability-tabs/engine';
import { EngineWindows } from '@nhiko/capability-windows/engine';
import { Communication, onStorageChanged, readSignal } from '@nhiko/capability-communication/engine';
import { EngineStorage } from '@nhiko/capability-storage/engine';
import { storage } from '@nhiko/capability-storage/facade';
import { BaseNavigationUca } from '../base.mts';
import {
  NAVIGATION_UCA_ID,
  DEFAULT_NAVIGATION_BODY,
  DEFAULT_MAX_HISTORY_ENTRIES,
  DEFAULT_SEARCH_ENGINE_URL,
  NAVIGATION_STORAGE_KEY,
} from '../constants.mts';
import {
  SignalType,
  type NavigationBody,
  type NavigationHistoryEntry,
  type NavigationTabSummary,
  type NavigationSession,
  type NavigationError,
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

export class EngineNavigationUca extends BaseNavigationUca {
  public static override readonly __ID__: string = NAVIGATION_UCA_ID;
  public static override disposition: Disposition<NavigationBody> = {
    ...BaseNavigationUca.disposition,
    reactTo: [
      ...(BaseNavigationUca.disposition.reactTo ?? []),
      'communication.changed',
      'tabs.queried',
      'tabs.created',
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
        description: 'Recepción de cambios en Session Storage (assistant.call, nhiko.setup.completed y navigation.exploring)',
      },
      {
        signal: 'tabs.queried',
        type: 'tabs.queried.result',
        handler: EngineNavigationUca.prototype.handleTabsQueried as any,
        description: 'Sincronización inicial de pestañas abiertas desde EngineTabs',
      },
      {
        signal: 'tabs.created',
        type: 'tabs.created.result',
        handler: EngineNavigationUca.prototype.handleTabCreatedResult as any,
        description: 'Confirmación de pestaña creada desde EngineTabs',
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
    await this.restorePersistedHistory();
    await this.restoreExploringSessionFlag();
    this.pulse('tabs.query', {});
  }

  private async restorePersistedHistory(): Promise<void> {
    try {
      const saved = await storage.get<NavigationHistoryEntry[]>(NAVIGATION_STORAGE_KEY);
      if (Array.isArray(saved) && saved.length > 0) {
        const capped = saved.slice(-DEFAULT_MAX_HISTORY_ENTRIES);
        this.updateDisposition({ history: capped });
      }
    } catch {
      // Ignorar fallo de lectura en almacenamiento local
    }
  }

  private async restoreExploringSessionFlag(): Promise<void> {
    try {
      const exploringVal = await readSignal<{ exploring?: boolean } | boolean>('navigation.exploring');
      const isExploring =
        typeof exploringVal === 'boolean' ? exploringVal : Boolean(exploringVal?.exploring);
      if (isExploring) {
        this.updateDisposition({ isExploring: true });
      }
    } catch {
      // Ignorar fallo de lectura en session storage
    }
  }

  @onDispositionChanged('lastSessionSnapshot')
  public handleSessionSnapshotChanged(snapshot?: NavigationSession): void {
    if (snapshot) {
      this.pulse('communication.set', {
        event: 'navigation.session',
        value: snapshot,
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

  public handleTabsQueried(signal: Signal<any>): void {
    const rawTabs = (signal?.value?.tabs ?? signal?.value ?? []) as Array<{
      id?: number;
      windowId?: number;
      url?: string;
      title?: string;
      active?: boolean;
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
          status: t.status,
        }));

      const activeTab = summaries.find((t) => t.active && this.isWebTab({ url: t.url }));
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      const hasWebActive = Boolean(
        activeTab?.url && !this.isInternalOrProtectedUrl(activeTab.url)
      );

      if (hasWebActive && activeTab?.url) {
        const snapshot: NavigationSession = {
          activeTabId: activeTab.tabId,
          activeWindowId: activeTab.windowId,
          currentUrl: activeTab.url,
          currentTitle: activeTab.title,
          status: activeTab.status === 'loading' ? 'loading' : 'complete',
          openTabsCount: summaries.length,
          historyCount: body.history.length,
          timestamp: Date.now(),
        };

        this.updateDisposition({
          openTabs: summaries,
          activeTabId: snapshot.activeTabId,
          activeWindowId: snapshot.activeWindowId,
          currentUrl: snapshot.currentUrl,
          currentTitle: snapshot.currentTitle,
          lastSessionSnapshot: snapshot,
        });
      } else {
        this.updateDisposition({
          openTabs: summaries,
        });
      }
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
        status: tab.status ?? 'loading',
      };

      const filteredTabs = body.openTabs
        .filter((t: NavigationTabSummary) => t.tabId !== tab.id)
        .map((t: NavigationTabSummary) => (summary.active ? { ...t, active: false } : t));

      const isWorkingWeb = this.isWebTab({ url: resolvedUrl }) || Boolean(body.pendingCreatedUrl);
      this.updateDisposition({
        openTabs: [...filteredTabs, summary],
        ...(summary.active ? { activeTabId: tab.id, activeWindowId: summary.windowId } : {}),
        ...(isWorkingWeb ? { workingTabId: tab.id } : {}),
        pendingCreatedUrl: undefined,
        lastOpenedTab: {
          tabId: tab.id,
          windowId: tab.windowId,
          url: tab.url ?? tab.pendingUrl,
        },
      });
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
    action?: { mode: 'create' | 'update'; tabId?: number; url: string; active: boolean; sequenceId: number },
  ): void {
    if (action) {
      if (action.mode === 'update' && typeof action.tabId === 'number') {
        this.pulse('tabs.update', { tabId: action.tabId, url: action.url, active: action.active });
      } else {
        this.pulse('tabs.create', { url: action.url, active: action.active });
      }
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
          this.isWebTab({ url: matched.url })
      );

      if (isWebUrl && matched?.url) {
        const snapshot: NavigationSession = {
          activeTabId: tabId,
          activeWindowId: windowId ?? matched.windowId ?? body.activeWindowId,
          currentUrl: matched.url,
          currentTitle: matched.title ?? body.currentTitle,
          status: matched.status === 'loading' ? 'loading' : 'complete',
          openTabsCount: updatedTabs.length,
          historyCount: body.history.length,
          timestamp: Date.now(),
        };

        this.updateDisposition({
          openTabs: updatedTabs,
          activeTabId: tabId,
          activeWindowId: snapshot.activeWindowId,
          currentUrl: snapshot.currentUrl,
          currentTitle: snapshot.currentTitle,
          lastSessionSnapshot: snapshot,
        });
      } else {
        this.updateDisposition({
          openTabs: updatedTabs,
          activeTabId: tabId,
          activeWindowId: windowId ?? matched?.windowId ?? body.activeWindowId,
        });
      }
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
        status: tab.status,
      };
      const filtered = body.openTabs.filter((t: NavigationTabSummary) => t.tabId !== tab.id);
      const nextTabs = [...filtered, summary];

      this.updateDisposition({ openTabs: nextTabs });
    }
  }

  public async handleTabUpdated(signal: Signal<any>): Promise<void> {
    const { tabId, changeInfo, tab } = (signal?.value ?? {}) as {
      tabId?: number;
      changeInfo?: { status?: string; url?: string; title?: string };
      tab?: { id?: number; windowId?: number; url?: string; title?: string; active?: boolean; status?: string };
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
                }
              : t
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
                status: resolvedStatus,
              },
            ]
          : body.openTabs;

      const isComplete = resolvedStatus === 'complete';
      const shouldRecord = isComplete && Boolean(resolvedUrl) && this.shouldRecordUrl(tabId, resolvedUrl as string);

      if (shouldRecord && resolvedUrl) {
        await this.commitRecordedNavigation(
          tabId,
          resolvedUrl,
          resolvedTitle,
          tab?.windowId,
          'navigation',
          nextTabs
        );
      } else {
        this.updateDisposition({
          openTabs: nextTabs,
          status: resolvedStatus === 'loading' ? 'loading' : isComplete ? 'complete' : body.status,
        });
      }
    }
  }

  public handleTabRemoved(signal: Signal<any>): void {
    const { tabId } = (signal?.value ?? {}) as { tabId?: number };
    if (typeof tabId === 'number') {
      const body = this.body ?? DEFAULT_NAVIGATION_BODY;
      const nextTabs = body.openTabs.filter((t: NavigationTabSummary) => t.tabId !== tabId);
      const nextActiveTabId = body.activeTabId === tabId ? undefined : body.activeTabId;
      const now = Date.now();
      const snapshot: NavigationSession = {
        activeTabId: nextActiveTabId,
        activeWindowId: body.activeWindowId,
        currentUrl: nextActiveTabId ? body.currentUrl : undefined,
        currentTitle: nextActiveTabId ? body.currentTitle : undefined,
        status: body.status,
        openTabsCount: nextTabs.length,
        historyCount: body.history.length,
        timestamp: now,
      };

      this.updateDisposition({
        openTabs: nextTabs,
        activeTabId: nextActiveTabId,
        currentUrl: snapshot.currentUrl,
        currentTitle: snapshot.currentTitle,
        lastSessionSnapshot: snapshot,
      });
    }
  }

  public handleWindowsAll(signal: Signal<any>): void {
    const windows = (signal?.value?.windows ?? signal?.value ?? []) as Array<{
      id?: number;
      focused?: boolean;
      tabs?: Array<{ id?: number; windowId?: number; url?: string; title?: string; active?: boolean; status?: string }>;
    }>;

    if (Array.isArray(windows)) {
      const summaries: NavigationTabSummary[] = windows.flatMap((w) =>
        (w.tabs ?? [])
          .filter((t) => typeof t.id === 'number')
          .map((t) => ({
            tabId: t.id as number,
            windowId: (t.windowId ?? w.id ?? 0) as number,
            url: t.url ?? '',
            title: t.title,
            active: Boolean(t.active && w.focused),
            status: t.status,
          }))
      );

      this.updateDisposition({ openTabs: summaries });
    }
  }

  public handleWindowLifecycleChanged(signal: Signal<any>): void {
    const windowId = (signal?.value?.windowId ?? signal?.value?.window?.id) as number | undefined;
    this.updateDisposition({
      windowLifecycleSyncAt: Date.now(),
      windowLifecycleSyncId: windowId,
    });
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
    nextTabs?: NavigationTabSummary[]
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
    const isActiveTab = tabId === (body.activeTabId ?? tabId);
    const sessionSnapshot: NavigationSession = {
      activeTabId: body.activeTabId,
      activeWindowId: body.activeWindowId,
      currentUrl: isActiveTab ? url : body.currentUrl,
      currentTitle: isActiveTab ? title : body.currentTitle,
      status: 'complete',
      openTabsCount: tabsList.length,
      historyCount: capped.length,
      timestamp: now,
    };

    this.updateDisposition({
      openTabs: tabsList,
      history: capped,
      status: 'complete',
      workingTabId: tabId,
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

  private getActiveWebTabId(): number | undefined {
    const body = this.body ?? DEFAULT_NAVIGATION_BODY;
    let result: number | undefined;

    const workingWeb =
      typeof body.workingTabId === 'number'
        ? body.openTabs.find((t: NavigationTabSummary) => t.tabId === body.workingTabId && this.isWebTab({ url: t.url }))
        : undefined;
    const activeWeb =
      workingWeb ?? body.openTabs.find((t: NavigationTabSummary) => t.active && this.isWebTab({ url: t.url }));
    if (activeWeb) {
      result = activeWeb.tabId;
    } else {
      const windowWebTabs = body.openTabs.filter(
        (t: NavigationTabSummary) =>
          this.isWebTab({ url: t.url }) &&
          (body.activeWindowId === undefined || t.windowId === body.activeWindowId)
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

  private navigateOrCreateTab(url: string, explicitTabId?: number, newTab?: boolean): void {
    let targetTabId: number | undefined;

    if (typeof explicitTabId === 'number') {
      if (this.canUpdateTabWithUrl(explicitTabId)) {
        targetTabId = explicitTabId;
      }
    } else if (newTab !== true) {
      targetTabId = this.getActiveWebTabId();
    }

    const nextSequence = (this.body?.pendingTabAction?.sequenceId ?? 0) + 1;
    if (typeof targetTabId === 'number') {
      this.updateDisposition({
        pendingTabAction: {
          mode: 'update',
          tabId: targetTabId,
          url,
          active: true,
          sequenceId: nextSequence,
        },
      });
    } else {
      this.updateDisposition({
        pendingCreatedUrl: url,
        pendingTabAction: {
          mode: 'create',
          url,
          active: true,
          sequenceId: nextSequence,
        },
      });
    }
  }

  private normalizeHttpUrl(url: string): string {
    const hasProtocol = url.startsWith('http://') || url.startsWith('https://');
    return hasProtocol ? url : `https://${url}`;
  }

  private normalizePortalUrl(raw?: string): string | undefined {
    let resolved: string | undefined;

    if (raw) {
      const trimmed = raw.trim();
      if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        resolved = trimmed;
      } else if (trimmed.includes('.') && !trimmed.includes(' ')) {
        resolved = `https://${trimmed}`;
      }
    }

    return resolved;
  }

  public override async handleNavigate(signal: Signal<NavigationNavigatePayload>): Promise<void> {
    const parsed = navigationNavigateSchema.safeParse(signal?.value);

    if (parsed.success) {
      const normalizedUrl = this.normalizeHttpUrl(parsed.data.url);
      this.navigateOrCreateTab(normalizedUrl, parsed.data.tabId, parsed.data.newTab);
    } else {
      const err: NavigationError = { operation: 'navigate', message: parsed.error.message };
      this.pulse(SignalType.ERROR, err);
    }
  }

  public override async handleSearch(signal: Signal<NavigationSearchPayload>): Promise<void> {
    const parsed = navigationSearchSchema.safeParse(signal?.value);

    if (parsed.success) {
      const { query, engineUrl, newTab } = parsed.data;
      const baseEngine = engineUrl ?? DEFAULT_SEARCH_ENGINE_URL;
      const searchUrl = `${baseEngine}${encodeURIComponent(query.trim())}`;
      this.navigateOrCreateTab(searchUrl, undefined, newTab);
    } else {
      const err: NavigationError = { operation: 'search', message: parsed.error.message };
      this.pulse(SignalType.ERROR, err);
    }
  }

  public override async handleBack(signal: Signal<NavigationBackPayload>): Promise<void> {
    const parsed = navigationBackSchema.safeParse(signal?.value ?? {});

    if (parsed.success) {
      const tabId = this.resolveTargetWebTabId(parsed.data.tabId);
      if (typeof tabId === 'number') {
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
      const tabId = this.resolveTargetWebTabId(parsed.data.tabId);
      if (typeof tabId === 'number') {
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
      const tabId = this.resolveTargetWebTabId(parsed.data.tabId);
      if (typeof tabId === 'number') {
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
      const active = parsed.data.active ?? true;
      const rawUrl = parsed.data.url;
      const normalizedUrl = rawUrl ? this.normalizeHttpUrl(rawUrl) : undefined;
      const existingTabId = normalizedUrl ? this.findExistingTabIdByUrl(normalizedUrl) : undefined;

      if (typeof existingTabId === 'number') {
        this.pulse('tabs.update', { tabId: existingTabId, active });
      } else {
        this.pulse('tabs.create', {
          url: normalizedUrl,
          active,
        });
      }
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
      if (typeof targetTabId === 'number') {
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

      if (typeof targetTabId === 'number') {
        this.pulse('tabs.update', { tabId: targetTabId, active: true });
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

    this.pulse(SignalType.HISTORY, {
      history: sliced,
      total: body.history.length,
    });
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
  }

  @onStorageChanged<{ exploring?: boolean } | boolean>('navigation.exploring')
  public handleExploringStorageChanged(signal: Signal<any>): void {
    const val = signal.value;
    const isExploring = typeof val === 'boolean' ? val : Boolean(val?.exploring);
    if (isExploring) {
      this.updateDisposition({ isExploring: true });
    }
  }

  @onStorageChanged<{ completed?: boolean } | boolean>('nhiko.setup.completed')
  public handleSetupCompletedStorageChanged(signal: Signal<any>): void {
    const val = signal.value;
    const completed = typeof val === 'boolean' ? val : Boolean(val?.completed);
    if (completed) {
      this.updateDisposition({ isExploring: true });
    }
  }

  @onStorageChanged<{
    name?: string;
    args?: Record<string, unknown>;
    tool?: string;
    arguments?: Record<string, unknown>;
    callId?: string;
  }>('assistant.call')
  public handleAssistantCallStorageChanged(signal: Signal<any>): void {
    void this.handleAssistantCall(signal);
  }

  public handleCommunicationChanged(signal: Signal): void {
    this.handleExploringStorageChanged(signal);
    this.handleSetupCompletedStorageChanged(signal);
    this.handleAssistantCallStorageChanged(signal);
  }

  public async handleAssistantCall(signal: Signal): Promise<void> {
    const payload = signal.value as
      | {
          name?: string;
          args?: Record<string, unknown>;
          tool?: string;
          arguments?: Record<string, unknown>;
          params?: Record<string, unknown>;
        }
      | undefined;
    const resolvedTool = payload?.name ?? payload?.tool;
    if (resolvedTool) {
      if (!this.body?.isExploring) {
        console.warn(
          `[EngineNavigationUca] ⏸️ Ignorando comando "${resolvedTool}" de Assistant: el foco se mantiene en Nhiko hasta que el usuario explore.`
        );
      } else {
        const tool = resolvedTool;
        const params = payload?.args ?? payload?.arguments ?? payload?.params ?? {};
        const tabRef = this.body?.workingTabId ?? this.body?.activeTabId ?? 'new';
        console.log(`[NavWorkflow] 3. EXEC | tool=${tool} | tab=${tabRef} | args=${JSON.stringify(params)}`);

        const isTabOpening =
          tool === 'open_tab' ||
          tool === 'new_tab' ||
          tool === 'open';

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
          const rawUrl = (params.url || params.targetUrl || params.link || params.site || params.website) as string | undefined;
          const normalizedUrl = this.normalizePortalUrl(rawUrl);
          if (normalizedUrl) {
            await this.handleNavigate({ ...signal, value: { url: normalizedUrl, newTab: params.newTab as boolean | undefined } });
          } else {
            this.pulse(SignalType.ERROR, {
              operation: 'navigate',
              message: 'Se requiere una URL web válida para navegar.',
            });
          }
        } else if (isSearch) {
          const query = (params.query || params.q || params.terms || params.search || '') as string;
          if (query.trim()) {
            await this.handleSearch({ ...signal, value: { query, newTab: params.newTab as boolean | undefined } });
          } else {
            this.pulse(SignalType.ERROR, {
              operation: 'search',
              message: 'Se requiere un texto de búsqueda en query.',
            });
          }
        } else if (tool === 'back') {
          await this.handleBack({ ...signal, value: {} });
        } else if (tool === 'forward') {
          await this.handleForward({ ...signal, value: {} });
        } else if (tool === 'reload') {
          await this.handleReload({ ...signal, value: {} });
        } else if (tool === 'close_tab' || tool === 'close') {
          await this.handleClose({ ...signal, value: { tabId: params.tabId as number | undefined } });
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
}

export { EngineNavigationUca as NavigationUca };
