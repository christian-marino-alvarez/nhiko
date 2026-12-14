import {
  Uca,
  onDispositionEqual,
  onDispositionPresent,
  type Cooky,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { dispatchStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  Communication,
  SignalType as CommunicationSignalType,
  onStorageChanged,
} from '@nhiko/capability-communication/engine';
import { EngineTabs } from '@nhiko/capability-tabs/engine';
import {
  SignalType as TabsSignalType,
  type CapturedVisibleTabResult,
} from '@nhiko/capability-tabs/types';
import { SignalType as WindowsSignalType } from '@nhiko/capability-windows/constants';
import { EngineWindows } from '@nhiko/capability-windows/engine';
import { z } from 'zod';
import {
  NAVIGATION_AIM,
  NAVIGATION_DEDUPE_IN_PLAN_TOOLS,
  NAVIGATION_ENGINE_UCA_ID,
  NAVIGATION_MAX_OPEN_TABS,
  NAVIGATION_SIGNAL_TO_TOOL,
  NAVIGATION_STORAGE_EVENTS,
  NAVIGATION_TOOL_ANNOTATIONS,
  NAVIGATION_TOOL_DESCRIPTIONS,
  NAVIGATION_TOOL_SCOPES,
} from '../constants.mts';
import {
  captureVisibleInputSchema,
  closeTabInputSchema,
  closeWindowInputSchema,
  engineNavigationBodySchema,
  focusTabInputSchema,
  focusWindowInputSchema,
  getActiveTabInputSchema,
  getCurrentWindowInputSchema,
  getTabsInputSchema,
  getWindowsInputSchema,
  goBackInputSchema,
  goForwardInputSchema,
  navigateInputSchema,
  navigationSyncBrowserStatePayloadSchema,
  openTabInputSchema,
  openWindowInputSchema,
  reloadInputSchema,
  searchInputSchema,
} from '../schema.mts';
import {
  DataType,
  SignalType,
  type EngineNavigationBody,
  type EngineNavigationPendingCommand,
  type NavigationBrowserEventPayload,
  type NavigationCallPayload,
  type NavigationCallResultPayload,
  type NavigationOpenTab,
  type NavigationToolName,
} from '../types.mts';

interface RawBrowserTab {
  id?: number;
  windowId?: number;
  active?: boolean;
  url?: string;
  pendingUrl?: string;
  title?: string;
  status?: string;
}

interface RawBrowserWindow {
  id?: number;
  type?: string;
  focused?: boolean;
  tabs?: RawBrowserTab[];
}

let navigationTokenSequence = 0;

export class EngineNavigationUca extends Uca<EngineNavigationBody> {
  public static readonly __ID__: string = NAVIGATION_ENGINE_UCA_ID;
  public static override purpose: string = NAVIGATION_AIM;

  public static override disposition: Disposition<EngineNavigationBody> = {
    aim: {
      description: NAVIGATION_AIM,
      body: {} as EngineNavigationBody,
    },
    reactTo: [
      SignalType.NAVIGATE,
      SignalType.SEARCH,
      SignalType.GO_BACK,
      SignalType.GO_FORWARD,
      SignalType.RELOAD,
      SignalType.OPEN_TAB,
      SignalType.CLOSE_TAB,
      SignalType.FOCUS_TAB,
      SignalType.GET_TABS,
      SignalType.GET_ACTIVE_TAB,
      SignalType.CAPTURE_VISIBLE,
      SignalType.OPEN_WINDOW,
      SignalType.CLOSE_WINDOW,
      SignalType.FOCUS_WINDOW,
      SignalType.GET_WINDOWS,
      SignalType.GET_CURRENT_WINDOW,
      SignalType.SYNC_BROWSER_STATE,
      TabsSignalType.CREATED,
      TabsSignalType.GOT,
      TabsSignalType.QUERIED,
      TabsSignalType.UPDATED,
      TabsSignalType.REMOVED,
      TabsSignalType.RELOADED,
      TabsSignalType.WENT_BACK,
      TabsSignalType.WENT_FORWARD,
      TabsSignalType.SEARCHED,
      TabsSignalType.CAPTURED_VISIBLE,
      TabsSignalType.ERROR,
      TabsSignalType.ON_UPDATED,
      TabsSignalType.ON_ACTIVATED,
      TabsSignalType.ON_REMOVED,
      WindowsSignalType.GOT,
      WindowsSignalType.CURRENT,
      WindowsSignalType.ALL,
      WindowsSignalType.CREATED,
      WindowsSignalType.UPDATED,
      WindowsSignalType.REMOVED,
      WindowsSignalType.ERROR,
      WindowsSignalType.ON_FOCUS_CHANGED,
      WindowsSignalType.ON_REMOVED,
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      {
        signal: SignalType.NAVIGATE,
        type: DataType.NAVIGATE_PAYLOAD,
        schema: navigateInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.navigate,
        handler: EngineNavigationUca.prototype.handleNavigate as never,
      },
      {
        signal: SignalType.SEARCH,
        type: DataType.SEARCH_PAYLOAD,
        schema: searchInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.search,
        handler: EngineNavigationUca.prototype.handleSearch as never,
      },
      {
        signal: SignalType.GO_BACK,
        type: DataType.GO_BACK_PAYLOAD,
        schema: goBackInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.go_back,
        handler: EngineNavigationUca.prototype.handleGoBack as never,
      },
      {
        signal: SignalType.GO_FORWARD,
        type: DataType.GO_FORWARD_PAYLOAD,
        schema: goForwardInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.go_forward,
        handler: EngineNavigationUca.prototype.handleGoForward as never,
      },
      {
        signal: SignalType.RELOAD,
        type: DataType.RELOAD_PAYLOAD,
        schema: reloadInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.reload,
        handler: EngineNavigationUca.prototype.handleReload as never,
      },
      {
        signal: SignalType.OPEN_TAB,
        type: DataType.OPEN_TAB_PAYLOAD,
        schema: openTabInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.open_tab,
        handler: EngineNavigationUca.prototype.handleOpenTab as never,
      },
      {
        signal: SignalType.CLOSE_TAB,
        type: DataType.CLOSE_TAB_PAYLOAD,
        schema: closeTabInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.close_tab,
        handler: EngineNavigationUca.prototype.handleCloseTab as never,
      },
      {
        signal: SignalType.FOCUS_TAB,
        type: DataType.FOCUS_TAB_PAYLOAD,
        schema: focusTabInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.focus_tab,
        handler: EngineNavigationUca.prototype.handleFocusTab as never,
      },
      {
        signal: SignalType.GET_TABS,
        type: DataType.GET_TABS_PAYLOAD,
        schema: getTabsInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.get_tabs,
        handler: EngineNavigationUca.prototype.handleGetTabs as never,
      },
      {
        signal: SignalType.GET_ACTIVE_TAB,
        type: DataType.GET_ACTIVE_TAB_PAYLOAD,
        schema: getActiveTabInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.get_active_tab,
        handler: EngineNavigationUca.prototype.handleGetActiveTab as never,
      },
      {
        signal: SignalType.CAPTURE_VISIBLE,
        type: DataType.CAPTURE_VISIBLE_PAYLOAD,
        schema: captureVisibleInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.capture_visible,
        handler: EngineNavigationUca.prototype.handleCaptureVisible as never,
      },
      {
        signal: SignalType.OPEN_WINDOW,
        type: DataType.OPEN_WINDOW_PAYLOAD,
        schema: openWindowInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.open_window,
        handler: EngineNavigationUca.prototype.handleOpenWindow as never,
      },
      {
        signal: SignalType.CLOSE_WINDOW,
        type: DataType.CLOSE_WINDOW_PAYLOAD,
        schema: closeWindowInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.close_window,
        handler: EngineNavigationUca.prototype.handleCloseWindow as never,
      },
      {
        signal: SignalType.FOCUS_WINDOW,
        type: DataType.FOCUS_WINDOW_PAYLOAD,
        schema: focusWindowInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.focus_window,
        handler: EngineNavigationUca.prototype.handleFocusWindow as never,
      },
      {
        signal: SignalType.GET_WINDOWS,
        type: DataType.GET_WINDOWS_PAYLOAD,
        schema: getWindowsInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.get_windows,
        handler: EngineNavigationUca.prototype.handleGetWindows as never,
      },
      {
        signal: SignalType.GET_CURRENT_WINDOW,
        type: DataType.GET_CURRENT_WINDOW_PAYLOAD,
        schema: getCurrentWindowInputSchema,
        description: NAVIGATION_TOOL_DESCRIPTIONS.get_current_window,
        handler: EngineNavigationUca.prototype.handleGetCurrentWindow as never,
      },
      {
        signal: SignalType.SYNC_BROWSER_STATE,
        type: DataType.SYNC_BROWSER_STATE_PAYLOAD,
        schema: navigationSyncBrowserStatePayloadSchema,
        description: 'Synchronize live normal windows and navigable open tabs snapshot',
        handler: EngineNavigationUca.prototype.handleSyncBrowserState as never,
      },
      {
        signal: TabsSignalType.CREATED,
        type: TabsSignalType.CREATED,
        description: 'Receive created tab result from Tabs',
        handler: EngineNavigationUca.prototype.handleTabResult as never,
      },
      {
        signal: TabsSignalType.GOT,
        type: TabsSignalType.GOT,
        description: 'Receive single tab lookup result from Tabs',
        handler: EngineNavigationUca.prototype.handleTabGot as never,
      },
      {
        signal: TabsSignalType.QUERIED,
        type: TabsSignalType.QUERIED,
        description: 'Receive tab list query result from Tabs',
        handler: EngineNavigationUca.prototype.handleTabsQueried as never,
      },
      {
        signal: TabsSignalType.UPDATED,
        type: TabsSignalType.UPDATED,
        description: 'Receive updated tab result from Tabs',
        handler: EngineNavigationUca.prototype.handleTabUpdated as never,
      },
      {
        signal: TabsSignalType.REMOVED,
        type: TabsSignalType.REMOVED,
        description: 'Receive closed tab confirmation from Tabs',
        handler: EngineNavigationUca.prototype.handleSimpleTabCompleted as never,
      },
      {
        signal: TabsSignalType.RELOADED,
        type: TabsSignalType.RELOADED,
        description: 'Receive reloaded tab confirmation from Tabs',
        handler: EngineNavigationUca.prototype.handleSimpleTabCompleted as never,
      },
      {
        signal: TabsSignalType.WENT_BACK,
        type: TabsSignalType.WENT_BACK,
        description: 'Receive goBack confirmation from Tabs',
        handler: EngineNavigationUca.prototype.handleSimpleTabCompleted as never,
      },
      {
        signal: TabsSignalType.WENT_FORWARD,
        type: TabsSignalType.WENT_FORWARD,
        description: 'Receive goForward confirmation from Tabs',
        handler: EngineNavigationUca.prototype.handleSimpleTabCompleted as never,
      },
      {
        signal: TabsSignalType.SEARCHED,
        type: TabsSignalType.SEARCHED,
        description: 'Receive default-search-engine completion from Tabs',
        handler: EngineNavigationUca.prototype.handleTabsSearched as never,
      },
      {
        signal: TabsSignalType.CAPTURED_VISIBLE,
        type: TabsSignalType.CAPTURED_VISIBLE,
        description: 'Receive visible tab screenshot data URL from Tabs',
        handler: EngineNavigationUca.prototype.handleTabsCapturedVisible as never,
      },
      {
        signal: TabsSignalType.ERROR,
        type: TabsSignalType.ERROR,
        description: 'Handle Tabs error signal',
        handler: EngineNavigationUca.prototype.handleTabsError as never,
      },
      {
        signal: TabsSignalType.ON_UPDATED,
        type: TabsSignalType.ON_UPDATED,
        description: 'Observe completed tab navigation events',
        handler: EngineNavigationUca.prototype.handleTabOnUpdated as never,
      },
      {
        signal: TabsSignalType.ON_ACTIVATED,
        type: TabsSignalType.ON_ACTIVATED,
        description: 'Observe active tab switches',
        handler: EngineNavigationUca.prototype.handleTabOnActivated as never,
      },
      {
        signal: TabsSignalType.ON_REMOVED,
        type: TabsSignalType.ON_REMOVED,
        description: 'Observe closed browser tabs',
        handler: EngineNavigationUca.prototype.handleTabOnRemoved as never,
      },
      {
        signal: WindowsSignalType.GOT,
        type: WindowsSignalType.GOT,
        description: 'Receive inspected window metadata from Windows',
        handler: EngineNavigationUca.prototype.handleWindowGot as never,
      },
      {
        signal: WindowsSignalType.CURRENT,
        type: WindowsSignalType.CURRENT,
        description: 'Receive current window lookup result from Windows',
        handler: EngineNavigationUca.prototype.handleWindowCurrentOrCreated as never,
      },
      {
        signal: WindowsSignalType.ALL,
        type: WindowsSignalType.ALL,
        description: 'Receive list of all normal windows from Windows',
        handler: EngineNavigationUca.prototype.handleWindowsAll as never,
      },
      {
        signal: WindowsSignalType.CREATED,
        type: WindowsSignalType.CREATED,
        description: 'Receive created window result from Windows',
        handler: EngineNavigationUca.prototype.handleWindowCurrentOrCreated as never,
      },
      {
        signal: WindowsSignalType.UPDATED,
        type: WindowsSignalType.UPDATED,
        description: 'Receive focused/updated window result from Windows',
        handler: EngineNavigationUca.prototype.handleWindowCurrentOrCreated as never,
      },
      {
        signal: WindowsSignalType.REMOVED,
        type: WindowsSignalType.REMOVED,
        description: 'Receive removed window confirmation from Windows',
        handler: EngineNavigationUca.prototype.handleWindowRemoved as never,
      },
      {
        signal: WindowsSignalType.ERROR,
        type: WindowsSignalType.ERROR,
        description: 'Handle Windows error signal',
        handler: EngineNavigationUca.prototype.handleWindowsError as never,
      },
      {
        signal: WindowsSignalType.ON_FOCUS_CHANGED,
        type: WindowsSignalType.ON_FOCUS_CHANGED,
        description: 'Track focused normal Chrome window changes',
        handler: EngineNavigationUca.prototype.handleWindowOnFocusChanged as never,
      },
      {
        signal: WindowsSignalType.ON_REMOVED,
        type: WindowsSignalType.ON_REMOVED,
        description: 'Track closed Chrome window cleanup',
        handler: EngineNavigationUca.prototype.handleWindowOnRemoved as never,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: 'communication.changed.event',
        description: 'Receive navigation.call commands over Communication',
        handler: EngineNavigationUca.prototype.handleCommunicationChanged as never,
      },
    ],
    outputs: [
      { signal: TabsSignalType.CREATE, type: TabsSignalType.CREATE, description: 'Create tab' },
      { signal: TabsSignalType.GET, type: TabsSignalType.GET, description: 'Get tab by ID' },
      { signal: TabsSignalType.QUERY, type: TabsSignalType.QUERY, description: 'Query tabs' },
      { signal: TabsSignalType.UPDATE, type: TabsSignalType.UPDATE, description: 'Update tab' },
      { signal: TabsSignalType.REMOVE, type: TabsSignalType.REMOVE, description: 'Close tab(s)' },
      { signal: TabsSignalType.RELOAD, type: TabsSignalType.RELOAD, description: 'Reload tab' },
      { signal: TabsSignalType.GO_BACK, type: TabsSignalType.GO_BACK, description: 'Go back' },
      { signal: TabsSignalType.GO_FORWARD, type: TabsSignalType.GO_FORWARD, description: 'Go forward' },
      { signal: TabsSignalType.SEARCH, type: TabsSignalType.SEARCH, description: 'Search with default browser engine' },
      { signal: TabsSignalType.CAPTURE_VISIBLE, type: TabsSignalType.CAPTURE_VISIBLE, description: 'Capture active visible tab screenshot' },
      { signal: WindowsSignalType.GET, type: WindowsSignalType.GET, description: 'Get window' },
      { signal: WindowsSignalType.GET_CURRENT, type: WindowsSignalType.GET_CURRENT, description: 'Get current window' },
      { signal: WindowsSignalType.GET_ALL, type: WindowsSignalType.GET_ALL, description: 'List normal windows' },
      { signal: WindowsSignalType.CREATE, type: WindowsSignalType.CREATE, description: 'Create window' },
      { signal: WindowsSignalType.UPDATE, type: WindowsSignalType.UPDATE, description: 'Update window focus' },
      { signal: WindowsSignalType.REMOVE, type: WindowsSignalType.REMOVE, description: 'Close window' },
      {
        signal: CommunicationSignalType.SET,
        type: 'communication.set.payload',
        description: 'Publish navigation tools catalog, call results, and browser events',
      },
    ],
  };

  public constructor(id: string = EngineNavigationUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(EngineTabs),
      this.addToCatalog(EngineWindows),
    ];
  }

  protected override onReady(): void {
    const initialCommand = this.createCommand(WindowsSignalType.GET_ALL, {
      populate: true,
      windowTypes: ['normal'],
    });
    this.updateDisposition({
      ready: true,
      syncInFlight: true,
      pendingSyncTrigger: 'startup',
      pendingSyncRequested: null,
      pendingWindowCommand: initialCommand,
    });
  }

  private handleSyncBrowserState(signal: Signal): void {
    const rawPayload = this.extractPayload(signal?.value) ?? {};
    const parsed = navigationSyncBrowserStatePayloadSchema.safeParse(rawPayload);
    const trigger = parsed.success ? parsed.data.trigger : 'manual';
    const isBusyWithWindows =
      Boolean(this.body?.syncInFlight) || this.body?.activeCall?.name === 'get_windows';
    let patch: Partial<EngineNavigationBody>;
    if (isBusyWithWindows) {
      patch = { pendingSyncRequested: trigger };
    } else {
      const command = this.createCommand(WindowsSignalType.GET_ALL, {
        populate: true,
        windowTypes: ['normal'],
      });
      patch = {
        syncInFlight: true,
        pendingSyncTrigger: trigger,
        pendingSyncRequested: null,
        pendingWindowCommand: command,
      };
    }
    this.updateDisposition(patch);
  }

  private enqueuePortOperation(name: NavigationToolName, signal: Signal): void {
    const raw = (this.extractPayload(signal?.value) ?? {}) as Record<string, unknown>;
    const callId =
      typeof raw.callId === 'string' && raw.callId.trim()
        ? raw.callId.trim()
        : `nav_sig_${Date.now()}`;
    const args =
      typeof raw.args === 'object' && raw.args !== null && !Array.isArray(raw.args)
        ? (raw.args as Record<string, unknown>)
        : raw;
    const patch = this.buildEnqueueCallPatch({ callId, name, args });
    this.updateDisposition(patch);
  }

  private handleNavigate(signal: Signal): void {
    this.enqueuePortOperation('navigate', signal);
  }

  private handleSearch(signal: Signal): void {
    this.enqueuePortOperation('search', signal);
  }

  private handleGoBack(signal: Signal): void {
    this.enqueuePortOperation('go_back', signal);
  }

  private handleGoForward(signal: Signal): void {
    this.enqueuePortOperation('go_forward', signal);
  }

  private handleReload(signal: Signal): void {
    this.enqueuePortOperation('reload', signal);
  }

  private handleOpenTab(signal: Signal): void {
    this.enqueuePortOperation('open_tab', signal);
  }

  private handleCloseTab(signal: Signal): void {
    this.enqueuePortOperation('close_tab', signal);
  }

  private handleFocusTab(signal: Signal): void {
    this.enqueuePortOperation('focus_tab', signal);
  }

  private handleGetTabs(signal: Signal): void {
    this.enqueuePortOperation('get_tabs', signal);
  }

  private handleGetActiveTab(signal: Signal): void {
    this.enqueuePortOperation('get_active_tab', signal);
  }

  private handleCaptureVisible(signal: Signal): void {
    this.enqueuePortOperation('capture_visible', signal);
  }

  private handleOpenWindow(signal: Signal): void {
    this.enqueuePortOperation('open_window', signal);
  }

  private handleCloseWindow(signal: Signal): void {
    this.enqueuePortOperation('close_window', signal);
  }

  private handleFocusWindow(signal: Signal): void {
    this.enqueuePortOperation('focus_window', signal);
  }

  private handleGetWindows(signal: Signal): void {
    this.enqueuePortOperation('get_windows', signal);
  }

  private handleGetCurrentWindow(signal: Signal): void {
    this.enqueuePortOperation('get_current_window', signal);
  }

  private handleCommunicationChanged(signal: Signal): void {
    dispatchStorageChanged(this, signal);
  }

  private handleTabResult(signal: Signal): void {
    const activeCall = this.body?.activeCall;
    if (activeCall) {
      const tab = this.extractPayload<RawBrowserTab | null>(signal?.value) ?? null;
      const patch = this.buildTabSettlementPatch(activeCall, tab);
      this.updateDisposition(patch);
    }
  }

  private handleTabGot(signal: Signal): void {
    const tab = this.extractPayload<RawBrowserTab | null>(signal?.value) ?? null;
    const tabId = this.toPositiveInt(tab?.id);
    if (typeof this.body?.probingTabId === 'number' && tabId === this.body.probingTabId) {
      const patch = this.buildProbedTabPatch(tab, tabId);
      this.updateDisposition(patch);
    }
  }

  private handleTabsQueried(signal: Signal): void {
    const activeCall = this.body?.activeCall;
    if (activeCall) {
      const tabs = this.extractPayload<RawBrowserTab[]>(signal?.value) ?? [];
      const patch = this.buildTabsQueriedPatch(activeCall, tabs);
      this.updateDisposition(patch);
    }
  }

  private buildTabUpdatedPatch(
    activeCall: NavigationCallPayload,
    tab: RawBrowserTab | null,
  ): Partial<EngineNavigationBody> {
    const tabWinId = this.toPositiveInt(tab?.windowId);
    const shouldFocusWindow =
      activeCall.name === 'focus_tab' && tabWinId !== null && tabWinId !== this.body?.currentWindowId;
    let patch: Partial<EngineNavigationBody>;
    if (shouldFocusWindow) {
      const tabId = this.toPositiveInt(tab?.id);
      const url = this.resolveTabUrl(tab);
      const title = typeof tab?.title === 'string' ? tab.title : url;
      const isNavigable = this.isNavigableHttpUrl(url);
      const windowCmd = this.createCommand(WindowsSignalType.UPDATE, {
        windowId: tabWinId,
        focused: true,
      });
      patch = {
        ...(tabId !== null ? { currentTabId: tabId } : {}),
        currentWindowId: tabWinId,
        ...(isNavigable ? { currentUrl: url, currentTitle: title || url } : {}),
        isCurrentTabVisible: isNavigable,
        pendingWindowCommand: windowCmd,
      };
    } else {
      patch = this.buildTabSettlementPatch(activeCall, tab);
    }
    return patch;
  }

  private handleTabUpdated(signal: Signal): void {
    const activeCall = this.body?.activeCall;
    if (activeCall) {
      const tab = this.extractPayload<RawBrowserTab | null>(signal?.value) ?? null;
      const patch = this.buildTabUpdatedPatch(activeCall, tab);
      this.updateDisposition(patch);
    }
  }

  private handleSimpleTabCompleted(_signal: Signal): void {
    const activeCall = this.body?.activeCall;
    if (activeCall) {
      const targetTabId = this.toPositiveInt(activeCall.args.tabId) ?? this.body?.currentTabId ?? null;
      const patch = this.buildCompleteActiveCallPatch(activeCall, {
        tabId: targetTabId,
        windowId: this.body?.currentWindowId ?? null,
      });
      this.updateDisposition(patch);
    }
  }

  private handleTabsSearched(signal: Signal): void {
    const activeCall = this.body?.activeCall;
    if (activeCall) {
      const searchedData = this.extractPayload<Record<string, unknown>>(signal?.value) ?? {};
      const patch = this.buildCompleteActiveCallPatch(activeCall, {
        data: searchedData,
      });
      this.updateDisposition(patch);
    }
  }

  private handleTabsCapturedVisible(signal: Signal): void {
    const activeCall = this.body?.activeCall;
    if (activeCall) {
      const captured = this.extractPayload<CapturedVisibleTabResult>(signal?.value);
      const imageDataUrl = typeof captured?.dataUrl === 'string' ? captured.dataUrl : '';
      const windowId = this.toPositiveInt(captured?.windowId) ?? this.body?.currentWindowId ?? null;
      const tabId = this.body?.currentTabId ?? null;
      const url = this.body?.currentUrl ?? '';
      const title = this.body?.currentTitle ?? '';
      const patch = this.buildCompleteActiveCallPatch(activeCall, {
        ok: Boolean(imageDataUrl),
        ...(!imageDataUrl ? { error: 'Visible tab capture returned empty dataUrl' } : {}),
        tabId,
        windowId,
        ...(url ? { url } : {}),
        ...(title ? { title } : {}),
        data: {
          imageDataUrl,
          url,
          title,
          tabId,
          windowId,
        },
      });
      this.updateDisposition(patch);
    }
  }

  private handleTabsError(signal: Signal): void {
    const activeCall = this.body?.activeCall;
    const err = this.extractPayload<{ message?: string }>(signal?.value);
    const message = err?.message ?? 'Browser tab error';
    let patch: Partial<EngineNavigationBody> | null = null;
    if (typeof this.body?.probingTabId === 'number' && !activeCall) {
      patch = { probingTabId: null };
    } else if (activeCall) {
      patch = this.buildFailActiveCallPatch(activeCall, message);
    }
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleTabOnUpdated(signal: Signal): void {
    const raw = (this.extractPayload(signal?.value) ?? {}) as {
      tabId?: number;
      changeInfo?: { status?: string; url?: string };
      tab?: RawBrowserTab;
    };
    const tab = raw.tab;
    const url = this.resolveTabUrl(tab);
    const tabId = this.toPositiveInt(raw.tabId ?? tab?.id);
    const windowId = this.toPositiveInt(tab?.windowId);
    const matchesTrackedTarget =
      Boolean(tab?.active) ||
      windowId === null ||
      this.body?.currentWindowId === null ||
      windowId === this.body?.currentWindowId;
    const isComplete = raw.changeInfo?.status === 'complete';
    const isSpaUrlTransition =
      raw.changeInfo?.status !== 'loading' &&
      Boolean(raw.changeInfo?.url) &&
      tab?.status === 'complete' &&
      url !== this.body?.currentUrl;
    const shouldEmit =
      (isComplete || isSpaUrlTransition) &&
      tabId !== null &&
      this.isNavigableHttpUrl(url) &&
      matchesTrackedTarget;
    if (shouldEmit) {
      const patch = this.buildPageChangedEventPatch(tabId, windowId, url, tab?.title);
      this.updateDisposition(patch);
    }
  }

  private handleTabOnActivated(signal: Signal): void {
    const raw = (this.extractPayload(signal?.value) ?? {}) as {
      tabId?: number;
      windowId?: number;
    };
    const tabId = this.toPositiveInt(raw.tabId);
    const shouldProbe =
      tabId !== null &&
      !this.body?.activeCall &&
      (tabId !== this.body?.currentTabId || this.body?.isCurrentTabVisible === false);
    if (shouldProbe) {
      const command = this.createCommand(TabsSignalType.GET, { tabId });
      this.updateDisposition({
        probingTabId: tabId,
        pendingTabCommand: command,
      });
    }
  }

  private handleTabOnRemoved(signal: Signal): void {
    const raw = (this.extractPayload(signal?.value) ?? {}) as { tabId?: number };
    const tabId = this.toPositiveInt(raw.tabId);
    const currentOpenTabs = this.body?.openTabs ?? [];
    const isCurrent = tabId !== null && tabId === this.body?.currentTabId;
    const isTracked = tabId !== null && currentOpenTabs.some((tab) => tab.tabId === tabId);
    if (tabId !== null && (isCurrent || isTracked)) {
      const remainingTabs = currentOpenTabs.filter((tab) => tab.tabId !== tabId);
      const currentTabPatch = isCurrent
        ? {
            currentTabId: this.body?.previousTabId ?? null,
            previousTabId: null,
            isCurrentTabVisible: false,
          }
        : {};
      this.updateDisposition({
        ...currentTabPatch,
        openTabs: remainingTabs,
        pendingEventPublish: {
          kind: 'tab-removed',
          tabId,
          windowId: this.body?.currentWindowId ?? null,
          source: 'manual',
          timestamp: Date.now(),
        },
      });
    }
  }

  private handleWindowGot(signal: Signal): void {
    const win = this.extractPayload<RawBrowserWindow | null>(signal?.value) ?? null;
    const windowId = this.toPositiveInt(win?.id);
    if (typeof this.body?.probingWindowId === 'number' && windowId === this.body.probingWindowId) {
      const patch = this.buildProbedWindowPatch(win, windowId);
      this.updateDisposition(patch);
    }
  }

  private handleWindowCurrentOrCreated(signal: Signal): void {
    const activeCall = this.body?.activeCall;
    if (activeCall) {
      const win = this.extractPayload<RawBrowserWindow | null>(signal?.value) ?? null;
      const windowId = this.toPositiveInt(win?.id);
      const activeTab = (win?.tabs ?? []).find((t) => t.active) ?? win?.tabs?.[0] ?? null;
      const tabId = this.toPositiveInt(activeTab?.id);
      const activeUrl = this.resolveTabUrl(activeTab) || undefined;
      const isFocusTab = activeCall.name === 'focus_tab';
      const fallbackTab: RawBrowserTab = {
        id: tabId ?? this.body?.currentTabId ?? undefined,
        windowId: windowId ?? this.body?.currentWindowId ?? undefined,
        active: true,
        url: activeUrl ?? this.body?.currentUrl ?? '',
        title: activeTab?.title ?? this.body?.currentTitle ?? '',
        status: activeTab?.status ?? 'complete',
      };
      const responseData = isFocusTab
        ? { tab: this.serializeTab(activeTab ?? fallbackTab) }
        : { window: this.serializeWindow(win) };
      const patch = this.buildCompleteActiveCallPatch(activeCall, {
        windowId: windowId ?? this.body?.currentWindowId ?? null,
        tabId: tabId ?? this.body?.currentTabId ?? null,
        url: activeUrl ?? (isFocusTab ? (this.body?.currentUrl ?? undefined) : undefined),
        title: activeTab?.title ?? (isFocusTab ? (this.body?.currentTitle ?? undefined) : undefined),
        data: responseData,
      });
      this.updateDisposition(patch);
    }
  }

  private handleWindowsAll(signal: Signal): void {
    const windows = this.extractPayload<RawBrowserWindow[]>(signal?.value) ?? [];
    const activeCall = this.body?.activeCall;
    let patch: Partial<EngineNavigationBody>;
    if (this.body?.syncInFlight) {
      patch = this.buildBrowserStateSyncPatch(windows);
    } else if (activeCall) {
      const serializedWindows = windows.map((win) => this.serializeWindow(win));
      const completePatch = this.buildCompleteActiveCallPatch(activeCall, {
        data: { windows: serializedWindows },
      });
      const pendingTrigger = this.body?.pendingSyncRequested;
      const shouldStartSync = Boolean(pendingTrigger && !completePatch.activeCall);
      patch = shouldStartSync
        ? {
            ...completePatch,
            syncInFlight: true,
            pendingSyncTrigger: pendingTrigger,
            pendingSyncRequested: null,
            pendingWindowCommand: this.createCommand(WindowsSignalType.GET_ALL, {
              populate: true,
              windowTypes: ['normal'],
            }),
          }
        : completePatch;
    } else {
      patch = this.buildBrowserStateSyncPatch(windows);
    }
    this.updateDisposition(patch);
  }

  private handleWindowRemoved(_signal: Signal): void {
    const activeCall = this.body?.activeCall;
    if (activeCall) {
      const closedWindowId = this.toPositiveInt(activeCall.args.windowId) ?? this.body?.currentWindowId;
      const clearingCurrent = closedWindowId !== null && closedWindowId === this.body?.currentWindowId;
      this.updateDisposition({
        ...(clearingCurrent ? { currentWindowId: null, currentTabId: null } : {}),
        ...this.buildCompleteActiveCallPatch(activeCall, {
          windowId: clearingCurrent ? null : this.body?.currentWindowId ?? null,
          tabId: clearingCurrent ? null : this.body?.currentTabId ?? null,
          data: { closedWindowId },
        }),
      });
    }
  }

  private handleWindowsError(signal: Signal): void {
    const activeCall = this.body?.activeCall;
    const err = this.extractPayload<{ message?: string }>(signal?.value);
    const message = err?.message ?? 'Browser window error';
    let patch: Partial<EngineNavigationBody> | null = null;
    if (typeof this.body?.probingWindowId === 'number' && !activeCall) {
      patch = { probingWindowId: null };
    } else if (activeCall) {
      patch = this.buildFailActiveCallPatch(activeCall, message);
    }
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleWindowOnFocusChanged(signal: Signal): void {
    const raw = (this.extractPayload(signal?.value) ?? {}) as { windowId?: number };
    const windowId = this.toPositiveInt(raw.windowId);
    if (windowId !== null && !this.body?.activeCall && windowId !== this.body?.currentWindowId) {
      this.updateDisposition({
        probingWindowId: windowId,
        pendingWindowCommand: this.createCommand(WindowsSignalType.GET, {
          windowId,
          populate: true,
        }),
      });
    }
  }

  private handleWindowOnRemoved(signal: Signal): void {
    const raw = (this.extractPayload(signal?.value) ?? {}) as { windowId?: number };
    const windowId = this.toPositiveInt(raw.windowId);
    const currentOpenTabs = this.body?.openTabs ?? [];
    const isCurrent = windowId !== null && windowId === this.body?.currentWindowId;
    const isTracked = windowId !== null && currentOpenTabs.some((tab) => tab.windowId === windowId);
    if (windowId !== null && (isCurrent || isTracked)) {
      const remainingTabs = currentOpenTabs.filter((tab) => tab.windowId !== windowId);
      const currentWindowPatch = isCurrent
        ? { currentWindowId: null, currentTabId: null, isCurrentTabVisible: false }
        : {};
      this.updateDisposition({
        ...currentWindowPatch,
        openTabs: remainingTabs,
        pendingEventPublish: {
          kind: 'window-removed',
          tabId: null,
          windowId,
          source: 'manual',
          timestamp: Date.now(),
        },
      });
    }
  }

  private toPositiveInt(value: unknown): number | null {
    return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
  }

  private resolveTabUrl(tab?: RawBrowserTab | null): string {
    const candidate = tab?.url || tab?.pendingUrl || '';
    return typeof candidate === 'string' ? candidate.trim() : '';
  }

  private isNavigableHttpUrl(rawUrl?: string | null): boolean {
    const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    return trimmed.startsWith('http://') || trimmed.startsWith('https://');
  }

  private isPrivateOrLocalHost(rawUrl: string): boolean {
    let blocked = true;
    try {
      const parsed = new URL(rawUrl);
      const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
      const isLoopback =
        host === 'localhost' ||
        host === '0.0.0.0' ||
        host === '::1' ||
        host.endsWith('.local') ||
        host.endsWith('.localhost') ||
        host.startsWith('127.');
      const isPrivateV4 =
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        host.startsWith('169.254.') ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(host);
      const isPrivateV6 = /^(fc|fd|fe80):/i.test(host);
      blocked = isLoopback || isPrivateV4 || isPrivateV6;
    } catch {
      blocked = true;
    }
    return blocked;
  }

  private isSafePublicHttpUrl(rawUrl?: string | null): boolean {
    const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    return this.isNavigableHttpUrl(trimmed) && !this.isPrivateOrLocalHost(trimmed);
  }

  private isNavigableBrowserTab(tab?: RawBrowserTab | null): boolean {
    const url = this.resolveTabUrl(tab);
    return this.isNavigableHttpUrl(url);
  }

  private serializeTab(tab?: RawBrowserTab | null): Record<string, unknown> {
    return {
      id: tab?.id ?? null,
      windowId: tab?.windowId ?? null,
      active: Boolean(tab?.active),
      url: this.resolveTabUrl(tab),
      title: typeof tab?.title === 'string' ? tab.title : '',
      status: tab?.status ?? '',
    };
  }

  private serializeWindow(win?: RawBrowserWindow | null): Record<string, unknown> {
    return {
      id: win?.id ?? null,
      type: win?.type ?? 'normal',
      focused: Boolean(win?.focused),
      ...(Array.isArray(win?.tabs)
        ? { tabs: win.tabs.map((tab) => this.serializeTab(tab)) }
        : {}),
    };
  }

  private createCommand(
    signal: string,
    payload: Record<string, unknown>,
  ): EngineNavigationPendingCommand {
    return {
      token: `${signal}:${Date.now()}:${++navigationTokenSequence}`,
      signal,
      payload,
    };
  }

  private buildEnqueueCallPatch(call: NavigationCallPayload): Partial<EngineNavigationBody> {
    const shouldQueue =
      Boolean(this.body?.activeCall) ||
      (call.name === 'get_windows' && Boolean(this.body?.syncInFlight));
    let patch: Partial<EngineNavigationBody>;
    if (shouldQueue) {
      patch = { pendingQueue: [...(this.body?.pendingQueue ?? []), call] };
    } else {
      patch = this.buildStartCallPatch(call, this.body?.pendingQueue ?? []);
    }
    return patch;
  }

  private buildNextCallAdvancePatch(): Partial<EngineNavigationBody> {
    const queue = this.body?.pendingQueue ?? [];
    const nextCall = queue[0];
    const remainingQueue = queue.slice(1);
    let patch: Partial<EngineNavigationBody>;
    if (nextCall) {
      patch = this.buildStartCallPatch(nextCall, remainingQueue);
    } else if (this.body?.pendingSyncRequested && !this.body?.syncInFlight) {
      const syncCmd = this.createCommand(WindowsSignalType.GET_ALL, {
        populate: true,
        windowTypes: ['normal'],
      });
      patch = {
        activeCall: null,
        pendingTabCommand: null,
        syncInFlight: true,
        pendingSyncTrigger: this.body.pendingSyncRequested,
        pendingSyncRequested: null,
        pendingWindowCommand: syncCmd,
      };
    } else {
      patch = { activeCall: null, pendingTabCommand: null, pendingWindowCommand: null };
    }
    return patch;
  }

  private buildStartCallPatch(
    call: NavigationCallPayload,
    remainingQueue: NavigationCallPayload[],
  ): Partial<EngineNavigationBody> {
    const currentTabId = this.body?.currentTabId ?? null;
    const currentWindowId = this.body?.currentWindowId ?? null;
    const resolution = this.resolveCommandForCall(call, currentTabId, currentWindowId);
    let patch: Partial<EngineNavigationBody>;
    if (resolution.error) {
      patch = {
        ...this.buildCompleteActiveCallPatch(call, { ok: false, error: resolution.error }),
        pendingQueue: remainingQueue,
      };
    } else if (resolution.tabCommand) {
      patch = {
        activeCall: call,
        pendingQueue: remainingQueue,
        pendingTabCommand: resolution.tabCommand,
      };
    } else {
      patch = {
        activeCall: call,
        pendingQueue: remainingQueue,
        pendingWindowCommand: resolution.windowCommand ?? null,
      };
    }
    return patch;
  }

  private resolveTabActionCommand(
    call: NavigationCallPayload,
    currentTabId: number | null,
    currentWindowId: number | null,
  ): {
    tabCommand?: EngineNavigationPendingCommand;
    windowCommand?: EngineNavigationPendingCommand;
    error?: string;
  } {
    const args = call.args ?? {};
    const targetTabId = this.toPositiveInt(args.tabId) ?? currentTabId;
    const targetWindowId = this.toPositiveInt(args.windowId) ?? currentWindowId;
    let spec: { signal: string; payload: Record<string, unknown> } | undefined;
    let error: string | undefined;

    switch (call.name) {
      case 'navigate': {
        const rawUrl = typeof args.url === 'string' ? args.url.trim() : '';
        const explicitTabId = this.toPositiveInt(args.tabId);
        const currentUrl = this.body?.currentUrl ?? '';
        const reusableTabId = explicitTabId ?? (this.isNavigableHttpUrl(currentUrl) ? targetTabId : null);
        const openNew = args.newTab === true || reusableTabId === null;
        if (!this.isSafePublicHttpUrl(rawUrl)) {
          error = 'Blocked or invalid http(s) URL for navigate';
        } else {
          spec = openNew
            ? {
                signal: TabsSignalType.CREATE,
                payload: {
                  url: rawUrl,
                  active: true,
                  ...(targetWindowId !== null ? { windowId: targetWindowId } : {}),
                },
              }
            : {
                signal: TabsSignalType.UPDATE,
                payload: { tabId: reusableTabId, url: rawUrl, active: true },
              };
        }
        break;
      }
      case 'search': {
        const queryText = typeof args.query === 'string' ? args.query.trim() : '';
        const explicitDisposition =
          typeof args.disposition === 'string' ? args.disposition.trim() : '';
        const explicitTabId = this.toPositiveInt(args.tabId);
        const currentUrl = this.body?.currentUrl ?? '';
        const activeHttpTabId = this.isNavigableHttpUrl(currentUrl)
          ? this.toPositiveInt(this.body?.currentTabId)
          : null;
        const isCurrentTabAllowed =
          !explicitDisposition || explicitDisposition === 'CURRENT_TAB';
        const reusedTabId =
          !explicitTabId && isCurrentTabAllowed ? activeHttpTabId : null;
        const targetTabId = explicitTabId ?? reusedTabId;
        const safeDisposition =
          !targetTabId && explicitDisposition === 'CURRENT_TAB'
            ? 'NEW_TAB'
            : explicitDisposition || 'NEW_TAB';
        if (!queryText) {
          error = 'Missing query for search';
        } else {
          spec = {
            signal: TabsSignalType.SEARCH,
            payload: {
              text: queryText,
              ...(targetTabId ? { tabId: targetTabId } : { disposition: safeDisposition }),
            },
          };
        }
        break;
      }
      case 'open_tab': {
        const rawUrl = typeof args.url === 'string' ? args.url.trim() : '';
        if (rawUrl && !this.isSafePublicHttpUrl(rawUrl)) {
          error = 'Blocked or invalid http(s) URL for open_tab';
        } else {
          spec = {
            signal: TabsSignalType.CREATE,
            payload: {
              ...(rawUrl ? { url: rawUrl } : {}),
              active: args.active !== false,
              ...(targetWindowId !== null ? { windowId: targetWindowId } : {}),
            },
          };
        }
        break;
      }
      case 'close_tab':
        if (targetTabId) {
          spec = { signal: TabsSignalType.REMOVE, payload: { tabIds: targetTabId } };
        } else {
          error = 'No target or active tabId available to close';
        }
        break;
      case 'focus_tab': {
        const focusId = this.toPositiveInt(args.tabId) ?? targetTabId;
        if (focusId) {
          spec = { signal: TabsSignalType.UPDATE, payload: { tabId: focusId, active: true } };
        } else {
          error = 'Missing tabId for focus_tab';
        }
        break;
      }
      case 'go_back':
        if (targetTabId) {
          spec = { signal: TabsSignalType.GO_BACK, payload: { tabId: targetTabId } };
        } else {
          error = 'No target or active tabId available for go_back';
        }
        break;
      case 'go_forward':
        if (targetTabId) {
          spec = { signal: TabsSignalType.GO_FORWARD, payload: { tabId: targetTabId } };
        } else {
          error = 'No target or active tabId available for go_forward';
        }
        break;
      case 'reload':
        if (targetTabId) {
          spec = {
            signal: TabsSignalType.RELOAD,
            payload: {
              tabId: targetTabId,
              ...(args.bypassCache ? { bypassCache: true } : {}),
            },
          };
        } else {
          error = 'No target or active tabId available for reload';
        }
        break;
      case 'get_tabs':
        spec = {
          signal: TabsSignalType.QUERY,
          payload: {
            ...(targetWindowId !== null ? { windowId: targetWindowId } : {}),
            ...(typeof args.active === 'boolean' ? { active: args.active } : {}),
          },
        };
        break;
      case 'get_active_tab':
        spec = {
          signal: TabsSignalType.QUERY,
          payload: {
            active: true,
            ...(targetWindowId !== null ? { windowId: targetWindowId } : { windowType: 'normal' }),
          },
        };
        break;
      case 'capture_visible': {
        const format = args.format === 'png' ? 'png' : 'jpeg';
        const quality =
          typeof args.quality === 'number' && Number.isFinite(args.quality)
            ? Math.max(10, Math.min(100, Math.round(args.quality)))
            : 65;
        spec = {
          signal: TabsSignalType.CAPTURE_VISIBLE,
          payload: {
            ...(targetWindowId !== null ? { windowId: targetWindowId } : {}),
            ...(targetTabId !== null ? { tabId: targetTabId } : {}),
            format,
            quality,
          },
        };
        break;
      }
      default:
        error = `Unsupported navigation tool: ${call.name}`;
        break;
    }

    const tabCommand = spec ? this.createCommand(spec.signal, spec.payload) : undefined;
    return tabCommand ? { tabCommand } : { error };
  }

  private resolveCommandForCall(
    call: NavigationCallPayload,
    currentTabId: number | null,
    currentWindowId: number | null,
  ): {
    tabCommand?: EngineNavigationPendingCommand;
    windowCommand?: EngineNavigationPendingCommand;
    error?: string;
  } {
    const args = call.args ?? {};
    const targetWindowId = this.toPositiveInt(args.windowId) ?? currentWindowId;
    let spec: { signal: string; payload: Record<string, unknown> } | undefined;
    let error: string | undefined;
    let delegated: {
      tabCommand?: EngineNavigationPendingCommand;
      windowCommand?: EngineNavigationPendingCommand;
      error?: string;
    } | null = null;

    switch (call.name) {
      case 'open_window': {
        const rawUrl = typeof args.url === 'string' ? args.url.trim() : '';
        if (rawUrl && !this.isSafePublicHttpUrl(rawUrl)) {
          error = 'Blocked or invalid http(s) URL for open_window';
        } else {
          spec = {
            signal: WindowsSignalType.CREATE,
            payload: {
              ...(rawUrl ? { url: rawUrl } : {}),
              focused: args.focused !== false,
            },
          };
        }
        break;
      }
      case 'close_window':
        if (targetWindowId) {
          spec = { signal: WindowsSignalType.REMOVE, payload: { windowId: targetWindowId } };
        } else {
          error = 'No target or current windowId available to close';
        }
        break;
      case 'focus_window': {
        const winId = this.toPositiveInt(args.windowId) ?? targetWindowId;
        if (winId) {
          spec = { signal: WindowsSignalType.UPDATE, payload: { windowId: winId, focused: true } };
        } else {
          error = 'Missing windowId for focus_window';
        }
        break;
      }
      case 'get_windows':
        spec = {
          signal: WindowsSignalType.GET_ALL,
          payload: {
            populate: Boolean(args.populate),
            windowTypes: ['normal'],
          },
        };
        break;
      case 'get_current_window':
        spec = {
          signal: WindowsSignalType.GET_CURRENT,
          payload: { populate: Boolean(args.populate) },
        };
        break;
      default:
        delegated = this.resolveTabActionCommand(call, currentTabId, currentWindowId);
        break;
    }

    const windowCommand = spec ? this.createCommand(spec.signal, spec.payload) : undefined;
    return delegated ?? (windowCommand ? { windowCommand } : { error });
  }

  private buildTabSettlementPatch(
    activeCall: NavigationCallPayload,
    tab: RawBrowserTab | null,
  ): Partial<EngineNavigationBody> {
    const tabId = this.toPositiveInt(tab?.id) ?? this.body?.currentTabId ?? null;
    const windowId = this.toPositiveInt(tab?.windowId) ?? this.body?.currentWindowId ?? null;
    const url = this.resolveTabUrl(tab);
    const title = typeof tab?.title === 'string' ? tab.title : '';
    const isNavigable = this.isNavigableHttpUrl(url);
    const visibilityPatch =
      isNavigable && tab?.active !== false
        ? { isCurrentTabVisible: true }
        : activeCall.name === 'focus_tab'
          ? { isCurrentTabVisible: false }
          : {};
    const completePatch = this.buildCompleteActiveCallPatch(activeCall, {
      tabId,
      windowId,
      ...(url ? { url } : {}),
      ...(title ? { title } : {}),
      data: { tab: this.serializeTab(tab) },
    });
    return {
      ...(tabId !== null
        ? {
            previousTabId:
              this.body?.currentTabId !== undefined && this.body.currentTabId !== tabId
                ? this.body.currentTabId
                : this.body?.previousTabId ?? null,
            currentTabId: tabId,
          }
        : {}),
      ...(windowId !== null ? { currentWindowId: windowId } : {}),
      ...(isNavigable ? { currentUrl: url, currentTitle: title || url } : {}),
      ...visibilityPatch,
      ...completePatch,
    };
  }

  private buildTabsQueriedPatch(
    activeCall: NavigationCallPayload,
    tabs: RawBrowserTab[],
  ): Partial<EngineNavigationBody> {
    const activeHttpTab =
      tabs.find((t) => Boolean(t.active) && this.isNavigableBrowserTab(t)) ??
      tabs.find((t) => this.isNavigableBrowserTab(t)) ??
      tabs[0] ??
      null;
    let patch: Partial<EngineNavigationBody>;
    if (activeCall.name === 'get_active_tab') {
      const tabId = this.toPositiveInt(activeHttpTab?.id) ?? this.body?.currentTabId ?? null;
      const windowId = this.toPositiveInt(activeHttpTab?.windowId) ?? this.body?.currentWindowId ?? null;
      const url = this.resolveTabUrl(activeHttpTab);
      const title = typeof activeHttpTab?.title === 'string' ? activeHttpTab.title : '';
      patch = {
        ...(tabId !== null ? { currentTabId: tabId } : {}),
        ...(windowId !== null ? { currentWindowId: windowId } : {}),
        ...(this.isNavigableHttpUrl(url) ? { currentUrl: url, currentTitle: title || url } : {}),
        ...this.buildCompleteActiveCallPatch(activeCall, {
          tabId,
          windowId,
          ...(url ? { url } : {}),
          ...(title ? { title } : {}),
          data: { tab: activeHttpTab ? this.serializeTab(activeHttpTab) : null },
        }),
      };
    } else {
      patch = this.buildCompleteActiveCallPatch(activeCall, {
        data: { tabs: tabs.map((tab) => this.serializeTab(tab)) },
      });
    }
    return patch;
  }

  private buildOpenTabsWithVisibility(
    windowId: number | null,
    activeEntry?: NavigationOpenTab,
  ): NavigationOpenTab[] {
    const currentTabs = this.body?.openTabs ?? [];
    let nextTabs: NavigationOpenTab[];
    if (activeEntry) {
      const deactivated = currentTabs
        .filter((item) => item.tabId !== activeEntry.tabId)
        .map((item) => (item.windowId === activeEntry.windowId ? { ...item, active: false } : item));
      nextTabs = [activeEntry, ...deactivated].slice(0, NAVIGATION_MAX_OPEN_TABS);
    } else {
      nextTabs = currentTabs.map((item) =>
        windowId === null || item.windowId === windowId ? { ...item, active: false } : item,
      );
    }
    return nextTabs;
  }

  private buildProbedTabPatch(tab: RawBrowserTab | null, tabId: number): Partial<EngineNavigationBody> {
    const windowId = this.toPositiveInt(tab?.windowId) ?? this.body?.currentWindowId ?? null;
    const url = this.resolveTabUrl(tab);
    const title = typeof tab?.title === 'string' ? tab.title : url;
    const isNavigable = this.isNavigableHttpUrl(url);
    const isComplete = tab?.status === 'complete';
    let patch: Partial<EngineNavigationBody>;
    if (isNavigable) {
      const activeEntry: NavigationOpenTab | undefined =
        windowId !== null
          ? { tabId, windowId, url, title: title || url, active: true }
          : undefined;
      const nextOpenTabs = this.buildOpenTabsWithVisibility(windowId, activeEntry);
      patch = {
        probingTabId: null,
        previousTabId:
          this.body?.currentTabId !== undefined && this.body.currentTabId !== tabId
            ? this.body.currentTabId
            : this.body?.previousTabId ?? null,
        currentTabId: tabId,
        currentWindowId: windowId,
        currentUrl: url,
        currentTitle: title || url,
        isCurrentTabVisible: true,
        openTabs: nextOpenTabs,
        pendingEventPublish: isComplete
          ? {
              kind: 'page-changed',
              tabId,
              windowId,
              url,
              title: title || url,
              isCurrentTabVisible: true,
              openTabs: nextOpenTabs,
              source: 'manual',
              timestamp: Date.now(),
            }
          : {
              kind: 'focus-changed',
              tabId,
              windowId,
              url,
              title: title || url,
              isCurrentTabVisible: true,
              openTabs: nextOpenTabs,
              source: 'manual',
              timestamp: Date.now(),
            },
      };
    } else {
      const nextOpenTabs = this.buildOpenTabsWithVisibility(windowId);
      const preservedUrl = this.body?.currentUrl ?? null;
      const preservedTitle = this.body?.currentTitle ?? preservedUrl;
      patch = {
        probingTabId: null,
        ...(windowId !== null ? { currentWindowId: windowId } : {}),
        isCurrentTabVisible: false,
        openTabs: nextOpenTabs,
        pendingEventPublish: {
          kind: 'focus-changed',
          windowId,
          tabId: this.body?.currentTabId ?? null,
          ...(preservedUrl ? { url: preservedUrl, title: preservedTitle ?? preservedUrl } : {}),
          isCurrentTabVisible: false,
          openTabs: nextOpenTabs,
          source: 'manual',
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  private mergeWindowOpenTabs(win: RawBrowserWindow, windowId: number): NavigationOpenTab[] {
    const windowTabs = this.mapWindowTabs(win);
    const otherWindowTabs = (this.body?.openTabs ?? []).filter((item) => item.windowId !== windowId);
    return [...windowTabs, ...otherWindowTabs].slice(0, NAVIGATION_MAX_OPEN_TABS);
  }

  private buildProbedWindowPatch(
    win: RawBrowserWindow | null,
    windowId: number,
  ): Partial<EngineNavigationBody> {
    const isNormal = !win?.type || win.type === 'normal';
    const rawActiveTab = (win?.tabs ?? []).find((t) => Boolean(t.active)) ?? null;
    const isActiveWebTab = Boolean(rawActiveTab && this.isNavigableBrowserTab(rawActiveTab));
    let patch: Partial<EngineNavigationBody>;
    if (!isNormal) {
      patch = { probingWindowId: null };
    } else if (isActiveWebTab && rawActiveTab) {
      const activeTabId = this.toPositiveInt(rawActiveTab.id);
      const activeUrl = this.resolveTabUrl(rawActiveTab);
      const activeTitle = typeof rawActiveTab.title === 'string' ? rawActiveTab.title : activeUrl;
      const nextOpenTabs = this.mergeWindowOpenTabs(win as RawBrowserWindow, windowId);
      patch = {
        probingWindowId: null,
        currentWindowId: windowId,
        ...(activeTabId !== null ? { currentTabId: activeTabId } : {}),
        ...(activeUrl ? { currentUrl: activeUrl, currentTitle: activeTitle || activeUrl } : {}),
        isCurrentTabVisible: true,
        openTabs: nextOpenTabs,
        pendingEventPublish: {
          kind: 'focus-changed',
          windowId,
          tabId: activeTabId,
          ...(activeUrl ? { url: activeUrl, title: activeTitle || activeUrl } : {}),
          isCurrentTabVisible: true,
          openTabs: nextOpenTabs,
          source: 'manual',
          timestamp: Date.now(),
        },
      };
    } else {
      const nextOpenTabs = win
        ? this.mergeWindowOpenTabs(win, windowId)
        : this.buildOpenTabsWithVisibility(windowId);
      const preservedUrl = this.body?.currentUrl ?? null;
      const preservedTitle = this.body?.currentTitle ?? preservedUrl;
      patch = {
        probingWindowId: null,
        currentWindowId: windowId,
        isCurrentTabVisible: false,
        openTabs: nextOpenTabs,
        pendingEventPublish: {
          kind: 'focus-changed',
          windowId,
          tabId: this.body?.currentTabId ?? null,
          ...(preservedUrl ? { url: preservedUrl, title: preservedTitle ?? preservedUrl } : {}),
          isCurrentTabVisible: false,
          openTabs: nextOpenTabs,
          source: 'manual',
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  private mapWindowTabs(win: RawBrowserWindow): NavigationOpenTab[] {
    const winId = this.toPositiveInt(win.id);
    const tabs = win.tabs ?? [];
    const mapped: NavigationOpenTab[] = [];
    for (const tab of tabs) {
      const tabId = this.toPositiveInt(tab.id);
      const url = this.resolveTabUrl(tab);
      const isValid = winId !== null && tabId !== null && this.isNavigableHttpUrl(url);
      if (isValid) {
        const rawTitle = typeof tab.title === 'string' ? tab.title.trim() : '';
        mapped.push({
          tabId,
          windowId: winId,
          url,
          title: rawTitle || url,
          active: Boolean(tab.active),
        });
      }
    }
    mapped.sort((a, b) => Number(b.active) - Number(a.active));
    return mapped;
  }

  private extractOpenNavigableTabs(windows: RawBrowserWindow[]): NavigationOpenTab[] {
    const focusedWins = windows.filter((win) => Boolean(win.focused));
    const otherWins = windows.filter((win) => !win.focused);
    const orderedWins = [...focusedWins, ...otherWins];
    const collected: NavigationOpenTab[] = [];
    for (const win of orderedWins) {
      const winTabs = this.mapWindowTabs(win);
      collected.push(...winTabs);
    }
    return collected.slice(0, NAVIGATION_MAX_OPEN_TABS);
  }

  private buildBrowserStateSyncPatch(windows: RawBrowserWindow[]): Partial<EngineNavigationBody> {
    const openTabs = this.extractOpenNavigableTabs(windows);
    const focused = windows.find((win) => win.focused) ?? windows[0] ?? null;
    const rawFocusedActiveTab = (focused?.tabs ?? []).find((t) => Boolean(t.active)) ?? null;
    const isCurrentTabVisible = Boolean(
      rawFocusedActiveTab && this.isNavigableBrowserTab(rawFocusedActiveTab),
    );
    const focusedTabs = focused ? this.mapWindowTabs(focused) : [];
    const primaryTab = focusedTabs.find((tab) => tab.active) ?? focusedTabs[0] ?? openTabs[0] ?? null;
    const windowId = primaryTab?.windowId ?? this.toPositiveInt(focused?.id) ?? null;
    const tabId = primaryTab?.tabId ?? null;
    const url = primaryTab?.url ?? null;
    const title = primaryTab ? (primaryTab.title ?? primaryTab.url) : null;
    const trigger = this.body?.pendingSyncTrigger ?? 'startup';
    const nextFromQueue =
      !this.body?.activeCall && (this.body?.pendingQueue ?? []).length > 0
        ? this.buildNextCallAdvancePatch()
        : {};
    return {
      currentWindowId: windowId,
      currentTabId: tabId,
      currentUrl: url,
      currentTitle: title,
      isCurrentTabVisible,
      openTabs,
      syncInFlight: false,
      pendingSyncTrigger: null,
      pendingWindowCommand: null,
      ...nextFromQueue,
      pendingEventPublish: {
        kind: 'session-sync',
        trigger,
        windowId,
        tabId,
        url,
        title,
        isCurrentTabVisible,
        openTabs,
        source: 'manual',
        timestamp: Date.now(),
      },
    };
  }

  private buildPageChangedEventPatch(
    tabId: number,
    windowId: number | null,
    url: string,
    rawTitle?: string,
  ): Partial<EngineNavigationBody> {
    const title = typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle.trim() : url;
    return {
      currentTabId: tabId,
      ...(windowId !== null ? { currentWindowId: windowId } : {}),
      currentUrl: url,
      currentTitle: title,
      isCurrentTabVisible: true,
      pendingEventPublish: {
        kind: 'page-changed',
        tabId,
        windowId: windowId ?? this.body?.currentWindowId ?? null,
        url,
        title,
        isCurrentTabVisible: true,
        source: this.body?.activeCall ? 'assisted' : 'manual',
        timestamp: Date.now(),
      },
    };
  }

  private buildCompleteActiveCallPatch(
    activeCall: NavigationCallPayload,
    details: {
      ok?: boolean;
      error?: string;
      tabId?: number | null;
      windowId?: number | null;
      url?: string;
      title?: string;
      data?: Record<string, unknown>;
    },
  ): Partial<EngineNavigationBody> {
    return {
      ...this.buildNextCallAdvancePatch(),
      pendingResultPublish: {
        callId: activeCall.callId,
        requestId: activeCall.requestId,
        name: activeCall.name,
        ok: details.ok ?? true,
        ...(details.error ? { error: details.error } : {}),
        tabId: details.tabId ?? this.body?.currentTabId ?? null,
        windowId: details.windowId ?? this.body?.currentWindowId ?? null,
        ...(details.url ? { url: details.url } : {}),
        ...(details.title ? { title: details.title } : {}),
        ...(details.data ? { data: details.data } : {}),
        timestamp: Date.now(),
      },
    };
  }

  private buildFailActiveCallPatch(
    activeCall: NavigationCallPayload,
    message: string,
  ): Partial<EngineNavigationBody> {
    return this.buildCompleteActiveCallPatch(activeCall, {
      ok: false,
      error: message,
    });
  }

  private buildToolsCatalog(): Record<string, unknown> {
    const inputs = EngineNavigationUca.disposition.inputs ?? [];
    const navPorts = inputs.filter((port) =>
      Object.prototype.hasOwnProperty.call(NAVIGATION_SIGNAL_TO_TOOL, port.signal),
    );
    const tools = navPorts.map((port) => {
      const name = NAVIGATION_SIGNAL_TO_TOOL[
        port.signal as keyof typeof NAVIGATION_SIGNAL_TO_TOOL
      ] as NavigationToolName;
      const { $schema: _ignored, ...inputSchema } = z.toJSONSchema(
        port.schema as z.ZodType,
      ) as Record<string, unknown>;
      const description = port.description ?? '';
      const annotations = NAVIGATION_TOOL_ANNOTATIONS[name];
      return {
        name,
        signal: port.signal,
        aim: description,
        description,
        inputSchema,
        annotations: { ...annotations },
        readOnly: annotations.readOnlyHint,
        dedupeInPlan: (NAVIGATION_DEDUPE_IN_PLAN_TOOLS as readonly string[]).includes(name),
        scopes: [...NAVIGATION_TOOL_SCOPES],
        priority: 100,
      };
    });
    return {
      id: NAVIGATION_ENGINE_UCA_ID,
      aim: NAVIGATION_AIM,
      domain: 'navigation',
      executor: 'navigation',
      resource: 'page',
      tools,
    };
  }

  @onStorageChanged<NavigationCallPayload>(NAVIGATION_STORAGE_EVENTS.CALL)
  private handleNavigationCallFromStorage(signal: Signal<NavigationCallPayload>): void {
    const parsed = engineNavigationBodySchema.shape.activeCall.safeParse(signal?.value);
    if (parsed.success && parsed.data) {
      const patch = this.buildEnqueueCallPatch(parsed.data);
      this.updateDisposition(patch);
    }
  }

  @onDispositionPresent<EngineNavigationPendingCommand>('pendingTabCommand')
  private onPendingTabCommandPresent(command: EngineNavigationPendingCommand): void {
    this.pulse(command.signal, command.payload);
  }

  @onDispositionPresent<EngineNavigationPendingCommand>('pendingWindowCommand')
  private onPendingWindowCommandPresent(command: EngineNavigationPendingCommand): void {
    this.pulse(command.signal, command.payload);
  }

  @onDispositionPresent<NavigationCallResultPayload>('pendingResultPublish')
  private onPendingResultPublishPresent(result: NavigationCallResultPayload): void {
    this.pulse(CommunicationSignalType.SET, {
      event: NAVIGATION_STORAGE_EVENTS.RESULT,
      value: result,
    });
  }

  @onDispositionPresent<NavigationBrowserEventPayload>('pendingEventPublish')
  private onPendingEventPublishPresent(event: NavigationBrowserEventPayload): void {
    this.pulse(CommunicationSignalType.SET, {
      event: NAVIGATION_STORAGE_EVENTS.EVENT,
      value: event,
    });
  }

  @onDispositionEqual<boolean>('ready', true)
  private onReadyPublishTools(): void {
    const toolsCatalog = this.buildToolsCatalog();
    this.pulse(CommunicationSignalType.SET, {
      event: NAVIGATION_STORAGE_EVENTS.TOOLS,
      value: toolsCatalog,
    });
  }
}

export default EngineNavigationUca;
