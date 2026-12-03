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
} from '@nhiko/capability-communication/engine';
import { EngineTabs } from '@nhiko/capability-tabs/engine';
import { SignalType as TabsSignalType } from '@nhiko/capability-tabs/types';
import { SignalType as WindowsSignalType } from '@nhiko/capability-windows/constants';
import { EngineWindows } from '@nhiko/capability-windows/engine';
import {
  AIM,
  ENGINE_ID,
  MAX_CANCELLED_CALL_IDS,
  NAVIGATION_CAPTURE_MIN_INTERVAL_MS,
  NAVIGATION_CAPTURE_QUALITY,
  NAVIGATION_INTERNAL_CALL_NAMES,
  NAVIGATION_STORAGE_EVENTS,
} from '../constants.mjs';
import {
  buildNavigationToolsCatalog,
  buildSearchUrlFromQuery,
  extractSearchQueryFromUrl,
  isNavigableHttpUrl,
  normalizeDestinationUrl,
  normalizeNavigationHistoryUrl,
} from '../helpers.mjs';
import { navigationCallPayloadSchema } from '../schema.mjs';
import type {
  EngineNavigationBody,
  NavigationCallPayload,
  NavigationEngineEvent,
  NavigationEngineResult,
  RawBrowserTab,
  RawBrowserWindow,
} from '../types.mjs';

function toPositiveInt(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

function extractTabId(tab?: RawBrowserTab | null): number | null {
  return toPositiveInt(tab?.id);
}

function extractTabWindowId(tab?: RawBrowserTab | null): number | null {
  return toPositiveInt(tab?.windowId);
}

function extractBrowserWindowId(win?: RawBrowserWindow | null): number | null {
  return toPositiveInt(win?.id);
}

function resolveTabUrl(tab?: RawBrowserTab | null): string {
  const primary = typeof tab?.url === 'string' ? tab.url.trim() : '';
  const pending = typeof tab?.pendingUrl === 'string' ? tab.pendingUrl.trim() : '';
  return isNavigableHttpUrl(primary) ? primary : isNavigableHttpUrl(pending) ? pending : primary;
}

export class EngineNavigationUca extends Uca<EngineNavigationBody> {
  static readonly __ID__: string = ENGINE_ID;
  static readonly AIM: string = AIM;

  static override disposition: Disposition<EngineNavigationBody> = {
    aim: {
      description: EngineNavigationUca.AIM,
      body: {} as EngineNavigationBody,
    },
    reactTo: [
      CommunicationSignalType.CHANGED,
      TabsSignalType.CREATED,
      TabsSignalType.GOT,
      TabsSignalType.QUERIED,
      TabsSignalType.UPDATED,
      TabsSignalType.REMOVED,
      TabsSignalType.RELOADED,
      TabsSignalType.DUPLICATED,
      TabsSignalType.WENT_BACK,
      TabsSignalType.WENT_FORWARD,
      TabsSignalType.GROUPED,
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
    ],
    inputs: [
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Receive navigation.call commands from OffscreenNavigationUca via Session Storage',
        handler: EngineNavigationUca.prototype.handleCommunicationChanged,
      },
      {
        signal: TabsSignalType.CREATED,
        type: TabsSignalType.CREATED,
        description: 'Complete tab-creating navigation actions',
        handler: EngineNavigationUca.prototype.handleTabMutated,
      },
      {
        signal: TabsSignalType.UPDATED,
        type: TabsSignalType.UPDATED,
        description: 'Complete tab-updating navigation actions',
        handler: EngineNavigationUca.prototype.handleTabMutated,
      },
      {
        signal: TabsSignalType.DUPLICATED,
        type: TabsSignalType.DUPLICATED,
        description: 'Complete tab duplication actions',
        handler: EngineNavigationUca.prototype.handleTabMutated,
      },
      {
        signal: TabsSignalType.GOT,
        type: TabsSignalType.GOT,
        description: 'Handle live tabs.get results for get_active_tab or activation probe',
        handler: EngineNavigationUca.prototype.handleTabGot,
      },
      {
        signal: TabsSignalType.QUERIED,
        type: TabsSignalType.QUERIED,
        description: 'Handle live tabs.query results for get_tabs or get_active_tab',
        handler: EngineNavigationUca.prototype.handleTabsQueried,
      },
      {
        signal: TabsSignalType.REMOVED,
        type: TabsSignalType.REMOVED,
        description: 'Complete close_tab action',
        handler: EngineNavigationUca.prototype.handleSimpleTabActionCompleted,
      },
      {
        signal: TabsSignalType.RELOADED,
        type: TabsSignalType.RELOADED,
        description: 'Complete reload action',
        handler: EngineNavigationUca.prototype.handleSimpleTabActionCompleted,
      },
      {
        signal: TabsSignalType.WENT_BACK,
        type: TabsSignalType.WENT_BACK,
        description: 'Complete back action',
        handler: EngineNavigationUca.prototype.handleSimpleTabActionCompleted,
      },
      {
        signal: TabsSignalType.WENT_FORWARD,
        type: TabsSignalType.WENT_FORWARD,
        description: 'Complete forward action',
        handler: EngineNavigationUca.prototype.handleSimpleTabActionCompleted,
      },
      {
        signal: TabsSignalType.GROUPED,
        type: TabsSignalType.GROUPED,
        description: 'Complete group_tabs action',
        handler: EngineNavigationUca.prototype.handleSimpleTabActionCompleted,
      },
      {
        signal: TabsSignalType.CAPTURED_VISIBLE,
        type: TabsSignalType.CAPTURED_VISIBLE,
        description: 'Complete capture_screen action with JPEG data URL',
        handler: EngineNavigationUca.prototype.handleTabCapturedVisible,
      },
      {
        signal: TabsSignalType.ERROR,
        type: TabsSignalType.ERROR,
        description: 'Handle chrome.tabs errors with safe fallback-create when updating stale tab',
        handler: EngineNavigationUca.prototype.handleTabsError,
      },
      {
        signal: TabsSignalType.ON_UPDATED,
        type: TabsSignalType.ON_UPDATED,
        description: 'Observe settled page loads on http(s) tabs',
        handler: EngineNavigationUca.prototype.handleTabOnUpdated,
      },
      {
        signal: TabsSignalType.ON_ACTIVATED,
        type: TabsSignalType.ON_ACTIVATED,
        description: 'Observe manual user tab switches and probe active http(s) tab',
        handler: EngineNavigationUca.prototype.handleTabOnActivated,
      },
      {
        signal: TabsSignalType.ON_REMOVED,
        type: TabsSignalType.ON_REMOVED,
        description: 'Clear currentTabId immediately when tracked tab closes',
        handler: EngineNavigationUca.prototype.handleTabOnRemoved,
      },
      {
        signal: WindowsSignalType.GOT,
        type: WindowsSignalType.GOT,
        description: 'Handle chrome.windows.get probe or query',
        handler: EngineNavigationUca.prototype.handleWindowGot,
      },
      {
        signal: WindowsSignalType.CURRENT,
        type: WindowsSignalType.CURRENT,
        description: 'Complete get_current_window tool',
        handler: EngineNavigationUca.prototype.handleWindowSingleResult,
      },
      {
        signal: WindowsSignalType.ALL,
        type: WindowsSignalType.ALL,
        description: 'Complete get_windows tool',
        handler: EngineNavigationUca.prototype.handleWindowsAllResult,
      },
      {
        signal: WindowsSignalType.CREATED,
        type: WindowsSignalType.CREATED,
        description: 'Complete open_window tool',
        handler: EngineNavigationUca.prototype.handleWindowSingleResult,
      },
      {
        signal: WindowsSignalType.UPDATED,
        type: WindowsSignalType.UPDATED,
        description: 'Complete focus_window tool',
        handler: EngineNavigationUca.prototype.handleWindowSingleResult,
      },
      {
        signal: WindowsSignalType.REMOVED,
        type: WindowsSignalType.REMOVED,
        description: 'Complete close_window tool',
        handler: EngineNavigationUca.prototype.handleWindowRemovedResult,
      },
      {
        signal: WindowsSignalType.ERROR,
        type: WindowsSignalType.ERROR,
        description: 'Handle chrome.windows operation errors',
        handler: EngineNavigationUca.prototype.handleWindowsError,
      },
      {
        signal: WindowsSignalType.ON_FOCUS_CHANGED,
        type: WindowsSignalType.ON_FOCUS_CHANGED,
        description: 'Track normal Chrome window focus while ignoring PiP and non-normal windows',
        handler: EngineNavigationUca.prototype.handleWindowOnFocusChanged,
      },
      {
        signal: WindowsSignalType.ON_REMOVED,
        type: WindowsSignalType.ON_REMOVED,
        description: 'Clear active window/tab references when tracked Chrome window closes',
        handler: EngineNavigationUca.prototype.handleWindowOnRemoved,
      },
    ],
    outputs: [
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Publish navigation.result and navigation.event snapshots to OffscreenNavigationUca',
      },
      {
        signal: TabsSignalType.CREATE,
        type: TabsSignalType.CREATE,
        description: 'Create browser tab via EngineTabs',
      },
      {
        signal: TabsSignalType.GET,
        type: TabsSignalType.GET,
        description: 'Inspect a single browser tab via EngineTabs',
      },
      {
        signal: TabsSignalType.QUERY,
        type: TabsSignalType.QUERY,
        description: 'Query live browser tabs via EngineTabs',
      },
      {
        signal: TabsSignalType.UPDATE,
        type: TabsSignalType.UPDATE,
        description: 'Update or focus a browser tab via EngineTabs',
      },
      {
        signal: TabsSignalType.REMOVE,
        type: TabsSignalType.REMOVE,
        description: 'Close a browser tab via EngineTabs',
      },
      {
        signal: TabsSignalType.RELOAD,
        type: TabsSignalType.RELOAD,
        description: 'Reload a browser tab via EngineTabs',
      },
      {
        signal: TabsSignalType.DUPLICATE,
        type: TabsSignalType.DUPLICATE,
        description: 'Duplicate a browser tab via EngineTabs',
      },
      {
        signal: TabsSignalType.GO_BACK,
        type: TabsSignalType.GO_BACK,
        description: 'Go back in tab history via EngineTabs',
      },
      {
        signal: TabsSignalType.GO_FORWARD,
        type: TabsSignalType.GO_FORWARD,
        description: 'Go forward in tab history via EngineTabs',
      },
      {
        signal: TabsSignalType.GROUP,
        type: TabsSignalType.GROUP,
        description: 'Group browser tabs via EngineTabs',
      },
      {
        signal: TabsSignalType.CAPTURE_VISIBLE,
        type: TabsSignalType.CAPTURE_VISIBLE,
        description: 'Capture live visible tab screenshot via EngineTabs',
      },
      {
        signal: WindowsSignalType.GET,
        type: WindowsSignalType.GET,
        description: 'Inspect a single Chrome window via EngineWindows',
      },
      {
        signal: WindowsSignalType.GET_CURRENT,
        type: WindowsSignalType.GET_CURRENT,
        description: 'Query active Chrome window via EngineWindows',
      },
      {
        signal: WindowsSignalType.GET_ALL,
        type: WindowsSignalType.GET_ALL,
        description: 'Query all open normal Chrome windows via EngineWindows',
      },
      {
        signal: WindowsSignalType.CREATE,
        type: WindowsSignalType.CREATE,
        description: 'Create a normal Chrome window via EngineWindows',
      },
      {
        signal: WindowsSignalType.UPDATE,
        type: WindowsSignalType.UPDATE,
        description: 'Focus or update a Chrome window via EngineWindows',
      },
      {
        signal: WindowsSignalType.REMOVE,
        type: WindowsSignalType.REMOVE,
        description: 'Close a Chrome window via EngineWindows',
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(EngineTabs, { source: `${this.id}:engine-tabs` }),
      this.addToCatalog(EngineWindows, { source: `${this.id}:engine-windows` }),
    ];
  }

  public constructor(id: string = EngineNavigationUca.__ID__) {
    super(id);
  }

  protected override onReady(): void {
    this.updateDisposition({
      toolsPublishId: (this.body?.toolsPublishId ?? 0) + 1,
    });
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleNavigationCallStorageChanged(signal as Signal<NavigationCallPayload>);
  }

  private buildCancelNavigationCallPatch(call: NavigationCallPayload): Partial<EngineNavigationBody> {
    const nextCancelled = [
      ...(this.body?.cancelledCallIds ?? []),
      ...(this.body?.activeCall?.callId ? [this.body.activeCall.callId] : []),
      ...(this.body?.pendingAssistedCallId ? [this.body.pendingAssistedCallId] : []),
    ];
    return {
      activeCall: null,
      activeCallStage: 'idle',
      pendingAssistedTabId: null,
      pendingAssistedCallId: null,
      pendingAssistedQuery: null,
      cancelledCallIds: nextCancelled.slice(-MAX_CANCELLED_CALL_IDS),
      pendingResultPublish: {
        callId: call.callId,
        requestId: call.requestId,
        name: call.name,
        ok: true,
        data: { cancelled: true },
        tabId: this.body?.currentTabId ?? null,
        windowId: this.body?.currentWindowId ?? null,
        timestamp: Date.now(),
      },
      resultPublishId: (this.body?.resultPublishId ?? 0) + 1,
    };
  }

  private buildResetExploreContextPatch(call: NavigationCallPayload): Partial<EngineNavigationBody> {
    return {
      currentTabId: null,
      currentWindowId: null,
      previousTabId: null,
      previousUrl: null,
      probingTabId: null,
      probingWindowId: null,
      pendingAssistedTabId: null,
      pendingAssistedCallId: null,
      pendingAssistedQuery: null,
      lastReportedTabId: null,
      lastReportedUrl: null,
      lastReportedTitle: null,
      activeCall: call,
      activeCallStage: 'executing',
      pendingWindowCommand: {
        signal: WindowsSignalType.GET_ALL,
        payload: { populate: true, windowTypes: ['normal'] },
      },
      windowCommandId: (this.body?.windowCommandId ?? 0) + 1,
    };
  }

  @onStorageChanged<NavigationCallPayload>(NAVIGATION_STORAGE_EVENTS.CALL)
  private handleNavigationCallStorageChanged(signal: Signal<NavigationCallPayload>): void {
    const parsed = navigationCallPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const call = parsed.data;
      switch (call.name) {
        case NAVIGATION_INTERNAL_CALL_NAMES.CANCEL_NAVIGATION:
          this.updateDisposition(this.buildCancelNavigationCallPatch(call));
          break;
        case NAVIGATION_INTERNAL_CALL_NAMES.RESET_EXPLORE_CONTEXT:
          this.updateDisposition(this.buildResetExploreContextPatch(call));
          break;
        default:
          this.dispatchNavigationCall(call);
          break;
      }
    }
  }

  private resolveNextPreviousTabId(nextTabId: number | null): number | null {
    const current = this.body?.currentTabId ?? null;
    return nextTabId !== null && current !== null && current !== nextTabId
      ? current
      : (this.body?.previousTabId ?? null);
  }

  private resolveNextPreviousUrl(nextUrl?: string | null): string | null {
    const current = this.body?.lastReportedUrl ?? null;
    const trimmed = typeof nextUrl === 'string' ? nextUrl.trim() : '';
    return isNavigableHttpUrl(trimmed) && current && current !== trimmed
      ? current
      : (this.body?.previousUrl ?? null);
  }

  private resolveBackFallbackUrl(call: NavigationCallPayload): string | null {
    const argUrl = normalizeDestinationUrl(
      typeof call.args.fallbackUrl === 'string' ? call.args.fallbackUrl : '',
    );
    const bodyPrevUrl = normalizeDestinationUrl(this.body?.previousUrl ?? '');
    const currentUrl = this.body?.lastReportedUrl ?? null;
    const candidate =
      argUrl && argUrl !== currentUrl
        ? argUrl
        : bodyPrevUrl && bodyPrevUrl !== currentUrl
          ? bodyPrevUrl
          : null;
    return candidate;
  }

  private planCaptureScreenCall(
    call: NavigationCallPayload,
    currentTabId: number | null,
    currentWindowId: number | null,
  ): {
    tabCommand?: { signal: string; payload: Record<string, unknown> };
    nextStage?: EngineNavigationBody['activeCallStage'];
    immediateSkipData?: Record<string, unknown>;
  } {
    const args = call.args ?? {};
    const isAuto = args.auto === true;
    const lastCaptureAt = this.body?.lastCaptureAt ?? 0;
    const isThrottled =
      isAuto && lastCaptureAt > 0 && Date.now() - lastCaptureAt < NAVIGATION_CAPTURE_MIN_INTERVAL_MS;
    const targetWindowId = toPositiveInt(args.windowId) ?? currentWindowId;

    return isThrottled
      ? { immediateSkipData: { skipped: true, throttled: true } }
      : targetWindowId !== null
        ? {
            tabCommand: {
              signal: TabsSignalType.CAPTURE_VISIBLE,
              payload: {
                windowId: targetWindowId,
                format: 'jpeg',
                quality: NAVIGATION_CAPTURE_QUALITY,
                ...(currentTabId !== null ? { tabId: currentTabId } : {}),
                ...(call.requestId ? { requestId: call.requestId } : {}),
              },
            },
          }
        : {
            nextStage: 'resolving-tab',
            tabCommand: {
              signal: TabsSignalType.QUERY,
              payload: { active: true, windowType: 'normal' },
            },
          };
  }

  private planSearchCall(
    args: Record<string, unknown>,
    currentTabId: number | null,
    currentWindowId: number | null,
  ): {
    tabCommand?: { signal: string; payload: Record<string, unknown> };
    immediateError?: string;
    assistedQuery?: string;
  } {
    const queryText = typeof args.query === 'string' ? args.query.trim() : '';
    const searchUrl = queryText ? buildSearchUrlFromQuery(queryText) : '';
    const openInNewTab = args.newTab === true || currentTabId === null;
    const targetWindowId = toPositiveInt(args.windowId) ?? currentWindowId;

    return !queryText
      ? { immediateError: 'Missing search query' }
      : {
          assistedQuery: queryText,
          tabCommand: openInNewTab
            ? {
                signal: TabsSignalType.CREATE,
                payload: {
                  url: searchUrl,
                  active: true,
                  ...(targetWindowId !== null ? { windowId: targetWindowId } : {}),
                },
              }
            : {
                signal: TabsSignalType.UPDATE,
                payload: { tabId: currentTabId, url: searchUrl, active: true },
              },
        };
  }

  private planNavigateCall(
    args: Record<string, unknown>,
    currentTabId: number | null,
    currentWindowId: number | null,
  ): {
    tabCommand?: { signal: string; payload: Record<string, unknown> };
    immediateError?: string;
    assistedQuery?: string | null;
  } {
    const url = normalizeDestinationUrl(typeof args.url === 'string' ? args.url : '');
    const openInNewTab = args.newTab === true || currentTabId === null;
    const currentReportedUrl = this.body?.lastReportedUrl ?? null;
    const normalizeExactUrl = (raw: string): string =>
      raw.replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();
    const isSameActiveUrl =
      Boolean(url) &&
      !openInNewTab &&
      currentTabId !== null &&
      Boolean(currentReportedUrl) &&
      normalizeExactUrl(url as string) === normalizeExactUrl(currentReportedUrl as string);
    const targetWindowId = toPositiveInt(args.windowId) ?? currentWindowId;

    return !url
      ? { immediateError: 'Invalid or protected destination URL' }
      : isSameActiveUrl && currentTabId !== null
        ? {
            tabCommand: {
              signal: TabsSignalType.UPDATE,
              payload: { tabId: currentTabId, active: true },
            },
          }
        : {
            assistedQuery: extractSearchQueryFromUrl(url),
            tabCommand: openInNewTab
              ? {
                  signal: TabsSignalType.CREATE,
                  payload: {
                    url,
                    active: true,
                    ...(targetWindowId !== null ? { windowId: targetWindowId } : {}),
                  },
                }
              : {
                  signal: TabsSignalType.UPDATE,
                  payload: { tabId: currentTabId, url, active: true },
                },
          };
  }

  private planOpenTabCall(
    args: Record<string, unknown>,
    currentWindowId: number | null,
  ): {
    tabCommand?: { signal: string; payload: Record<string, unknown> };
    immediateError?: string;
    assistedQuery?: string | null;
  } {
    const rawUrl = typeof args.url === 'string' ? args.url.trim() : '';
    const url = rawUrl.length > 0 ? normalizeDestinationUrl(rawUrl) : null;
    const targetWindowId = toPositiveInt(args.windowId) ?? currentWindowId;

    return rawUrl.length > 0 && !url
      ? { immediateError: 'Invalid or protected URL for open_tab' }
      : {
          assistedQuery: url ? extractSearchQueryFromUrl(url) : null,
          tabCommand: {
            signal: TabsSignalType.CREATE,
            payload: {
              ...(url ? { url } : {}),
              active: args.active !== false,
              ...(targetWindowId !== null ? { windowId: targetWindowId } : {}),
            },
          },
        };
  }

  private resolveNavigationCallPlan(
    call: NavigationCallPayload,
    currentTabId: number | null,
    currentWindowId: number | null,
  ): {
    tabCommand?: { signal: string; payload: Record<string, unknown> };
    windowCommand?: { signal: string; payload: Record<string, unknown> };
    nextStage?: EngineNavigationBody['activeCallStage'];
    immediateError?: string;
    immediateSkipData?: Record<string, unknown>;
    assistedQuery?: string | null;
  } {
    const args = call.args ?? {};
    let plan: {
      tabCommand?: { signal: string; payload: Record<string, unknown> };
      windowCommand?: { signal: string; payload: Record<string, unknown> };
      nextStage?: EngineNavigationBody['activeCallStage'];
      immediateError?: string;
      immediateSkipData?: Record<string, unknown>;
      assistedQuery?: string | null;
    };

    switch (call.name) {
      case 'get_tabs': {
        const winFilter =
          typeof args.windowId === 'number' && Number.isInteger(args.windowId)
            ? { windowId: args.windowId }
            : {};
        plan = { tabCommand: { signal: TabsSignalType.QUERY, payload: winFilter } };
        break;
      }
      case 'get_active_tab':
        plan = {
          tabCommand:
            currentTabId !== null
              ? { signal: TabsSignalType.GET, payload: { tabId: currentTabId } }
              : { signal: TabsSignalType.QUERY, payload: { active: true } },
        };
        break;
      case 'get_windows':
        plan = {
          windowCommand: {
            signal: WindowsSignalType.GET_ALL,
            payload: { populate: true, windowTypes: ['normal'] },
          },
        };
        break;
      case 'get_current_window':
        plan = {
          windowCommand: {
            signal: WindowsSignalType.GET_CURRENT,
            payload: { populate: true },
          },
        };
        break;
      case 'capture_screen':
        plan = this.planCaptureScreenCall(call, currentTabId, currentWindowId);
        break;
      case 'search':
        plan = this.planSearchCall(args, currentTabId, currentWindowId);
        break;
      case 'navigate':
        plan = this.planNavigateCall(args, currentTabId, currentWindowId);
        break;
      case 'open_tab':
        plan = this.planOpenTabCall(args, currentWindowId);
        break;
      case 'close_tab': {
        const targetTabId = toPositiveInt(args.tabId) ?? currentTabId;
        plan =
          targetTabId === null
            ? { immediateError: 'No active tab available to close' }
            : { tabCommand: { signal: TabsSignalType.REMOVE, payload: { tabIds: targetTabId } } };
        break;
      }
      case 'focus_tab': {
        const targetTabId = toPositiveInt(args.tabId) ?? currentTabId;
        plan =
          targetTabId === null
            ? { immediateError: 'No active tab available for focus_tab' }
            : {
                tabCommand: {
                  signal: TabsSignalType.UPDATE,
                  payload: { tabId: targetTabId, active: true },
                },
              };
        break;
      }
      case 'back': {
        const targetTabId = toPositiveInt(args.tabId) ?? currentTabId;
        plan =
          targetTabId === null
            ? {
                nextStage: 'resolving-tab',
                tabCommand: { signal: TabsSignalType.QUERY, payload: { active: true } },
              }
            : { tabCommand: { signal: TabsSignalType.GO_BACK, payload: { tabId: targetTabId } } };
        break;
      }
      case 'forward': {
        const targetTabId = toPositiveInt(args.tabId) ?? currentTabId;
        plan =
          targetTabId === null
            ? { immediateError: 'No active tab available for forward navigation' }
            : {
                tabCommand: { signal: TabsSignalType.GO_FORWARD, payload: { tabId: targetTabId } },
              };
        break;
      }
      case 'reload': {
        const targetTabId = toPositiveInt(args.tabId) ?? currentTabId;
        plan =
          targetTabId === null
            ? { immediateError: 'No active tab available to reload' }
            : { tabCommand: { signal: TabsSignalType.RELOAD, payload: { tabId: targetTabId } } };
        break;
      }
      case 'duplicate_tab': {
        const targetTabId = toPositiveInt(args.tabId) ?? currentTabId;
        plan =
          targetTabId === null
            ? { immediateError: 'No active tab available to duplicate' }
            : { tabCommand: { signal: TabsSignalType.DUPLICATE, payload: { tabId: targetTabId } } };
        break;
      }
      case 'group_tabs': {
        const rawIds = Array.isArray(args.tabIds)
          ? args.tabIds.filter((id): id is number => typeof id === 'number' && Number.isInteger(id))
          : [];
        plan =
          rawIds.length === 0
            ? { immediateError: 'Missing tabIds for group_tabs' }
            : { tabCommand: { signal: TabsSignalType.GROUP, payload: { tabIds: rawIds } } };
        break;
      }
      case 'open_window': {
        const rawUrl = typeof args.url === 'string' ? args.url.trim() : '';
        const url = rawUrl ? normalizeDestinationUrl(rawUrl) : undefined;
        plan = {
          windowCommand: {
            signal: WindowsSignalType.CREATE,
            payload: { ...(url ? { url } : {}), focused: true },
          },
        };
        break;
      }
      case 'focus_window': {
        const targetWindowId = toPositiveInt(args.windowId);
        plan =
          targetWindowId === null
            ? { immediateError: 'Missing windowId for focus_window' }
            : {
                windowCommand: {
                  signal: WindowsSignalType.UPDATE,
                  payload: { windowId: targetWindowId, focused: true },
                },
              };
        break;
      }
      case 'close_window': {
        const targetWindowId = toPositiveInt(args.windowId);
        plan =
          targetWindowId === null
            ? { immediateError: 'Missing windowId for close_window' }
            : {
                windowCommand: {
                  signal: WindowsSignalType.REMOVE,
                  payload: { windowId: targetWindowId },
                },
              };
        break;
      }
      default:
        plan = { immediateError: `Unsupported navigation tool: ${call.name}` };
        break;
    }
    return plan;
  }

  private dispatchNavigationCall(call: NavigationCallPayload): void {
    const currentTabId = this.body?.currentTabId ?? null;
    const currentWindowId = this.body?.currentWindowId ?? null;
    const plan = this.resolveNavigationCallPlan(call, currentTabId, currentWindowId);
    const patch: Partial<EngineNavigationBody> | null = plan.immediateError
      ? {
          activeCall: null,
          activeCallStage: 'idle',
          pendingResultPublish: {
            callId: call.callId,
            requestId: call.requestId,
            name: call.name,
            ok: false,
            error: plan.immediateError,
            tabId: currentTabId,
            windowId: currentWindowId,
            timestamp: Date.now(),
          },
          resultPublishId: (this.body?.resultPublishId ?? 0) + 1,
        }
      : plan.immediateSkipData
        ? {
            activeCall: null,
            activeCallStage: 'idle',
            pendingResultPublish: {
              callId: call.callId,
              requestId: call.requestId,
              name: call.name,
              ok: true,
              data: plan.immediateSkipData,
              tabId: currentTabId,
              windowId: currentWindowId,
              timestamp: Date.now(),
            },
            resultPublishId: (this.body?.resultPublishId ?? 0) + 1,
          }
        : plan.tabCommand
          ? {
              activeCall: call,
              activeCallStage: plan.nextStage ?? 'executing',
              pendingAssistedCallId: call.callId,
              pendingAssistedQuery: plan.assistedQuery ?? call.query ?? null,
              pendingTabCommand: plan.tabCommand,
              tabCommandId: (this.body?.tabCommandId ?? 0) + 1,
            }
          : plan.windowCommand
            ? {
                activeCall: call,
                activeCallStage: 'executing',
                pendingAssistedCallId: call.callId,
                pendingAssistedQuery: plan.assistedQuery ?? call.query ?? null,
                pendingWindowCommand: plan.windowCommand,
                windowCommandId: (this.body?.windowCommandId ?? 0) + 1,
              }
            : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleTabMutated(signal: Signal): void {
    const activeCall = this.body?.activeCall;
    const tab = (signal?.value ?? null) as RawBrowserTab | null;
    if (activeCall && tab) {
      const tabId = extractTabId(tab);
      const windowId = extractTabWindowId(tab) ?? this.body?.currentWindowId ?? null;
      const url = resolveTabUrl(tab);
      const title = typeof tab.title === 'string' && tab.title.trim() ? tab.title.trim() : url;
      const query = this.body?.pendingAssistedQuery ?? extractSearchQueryFromUrl(url);
      const isNavigable = isNavigableHttpUrl(url);
      const isBackFocusFallback =
        activeCall.name === 'back' && this.body?.activeCallStage === 'fallback-focus-previous';
      const isBackUrlFallback =
        activeCall.name === 'back' &&
        (this.body?.activeCallStage === 'fallback-back' ||
          this.body?.activeCallStage === 'fallback-create');
      const shouldResetLastReported =
        isBackUrlFallback ||
        activeCall.name === 'navigate' ||
        activeCall.name === 'search' ||
        activeCall.name === 'open_tab';

      const isFocusAction = activeCall.name === 'focus_tab' || isBackFocusFallback;
      const isBlankOpenTab = activeCall.name === 'open_tab' && !isNavigable;
      const isSameUrlNavigateFocus =
        activeCall.name === 'navigate' &&
        tab.status === 'complete' &&
        isNavigable &&
        typeof activeCall.args.url === 'string' &&
        url.replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase() ===
          activeCall.args.url.replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();
      const isImmediateFocus = isFocusAction || isSameUrlNavigateFocus;
      const isImmediateComplete = isImmediateFocus || isBlankOpenTab;
      const shouldFocusWindow = isImmediateComplete && windowId !== null;
      const shouldTrackTab = isNavigable || isBlankOpenTab;

      this.updateDisposition({
        ...(tabId !== null && shouldTrackTab
          ? {
              previousTabId: this.resolveNextPreviousTabId(tabId),
              currentTabId: tabId,
            }
          : {}),
        ...(windowId !== null && shouldTrackTab ? { currentWindowId: windowId } : {}),
        ...(shouldResetLastReported && !isImmediateFocus
          ? { lastReportedUrl: null, lastReportedTitle: null }
          : {}),
        pendingAssistedTabId: isImmediateComplete ? null : tabId,
        activeCall: null,
        activeCallStage: 'idle',
        ...(shouldFocusWindow
          ? {
              pendingWindowCommand: {
                signal: WindowsSignalType.UPDATE,
                payload: { windowId, focused: true },
              },
              windowCommandId: (this.body?.windowCommandId ?? 0) + 1,
            }
          : {}),
        pendingResultPublish: {
          callId: activeCall.callId,
          requestId: activeCall.requestId,
          name: activeCall.name,
          ok: true,
          tabId,
          windowId,
          ...(isNavigable ? { url, title } : {}),
          query,
          data: {
            tabId,
            windowId,
            ...(isNavigable ? { url, title } : {}),
            status: tab.status ?? (isImmediateComplete ? 'complete' : 'loading'),
            ...(isBackFocusFallback ? { focusedPreviousTab: true } : {}),
            ...(isSameUrlNavigateFocus ? { sameUrl: true } : {}),
            ...(isBlankOpenTab ? { blankTab: true } : {}),
            ...(isImmediateComplete ? { immediateComplete: true } : {}),
          },
          timestamp: Date.now(),
        },
        resultPublishId: (this.body?.resultPublishId ?? 0) + 1,
      });
    }
  }

  private buildActiveTabGotPatch(
    activeCall: NavigationCallPayload,
    tab: RawBrowserTab | null,
    tabId: number | null,
    windowId: number | null,
    url: string,
    title: string,
    isNavigable: boolean,
  ): Partial<EngineNavigationBody> {
    return {
      ...(tabId !== null && isNavigable ? { currentTabId: tabId } : {}),
      ...(windowId !== null && isNavigable ? { currentWindowId: windowId } : {}),
      activeCall: null,
      activeCallStage: 'idle',
      pendingResultPublish: {
        callId: activeCall.callId,
        requestId: activeCall.requestId,
        name: activeCall.name,
        ok: true,
        tabId: isNavigable ? tabId : null,
        windowId: isNavigable ? windowId : this.body?.currentWindowId ?? null,
        ...(isNavigable ? { url, title } : {}),
        query: isNavigable ? extractSearchQueryFromUrl(url) : null,
        data: {
          activeTab: isNavigable
            ? { id: tabId, windowId, url, title, status: tab?.status ?? 'complete' }
            : null,
        },
        timestamp: Date.now(),
      },
      resultPublishId: (this.body?.resultPublishId ?? 0) + 1,
    };
  }

  private buildProbedTabGotPatch(
    tabId: number | null,
    windowId: number | null,
    url: string,
    title: string,
    isNavigable: boolean,
  ): Partial<EngineNavigationBody> {
    const sameAsLast =
      tabId === this.body?.lastReportedTabId &&
      url === this.body?.lastReportedUrl &&
      title === this.body?.lastReportedTitle;
    return isNavigable && tabId !== null && !sameAsLast
      ? {
          probingTabId: null,
          previousTabId: this.resolveNextPreviousTabId(tabId),
          previousUrl: this.resolveNextPreviousUrl(url),
          currentTabId: tabId,
          ...(windowId !== null ? { currentWindowId: windowId } : {}),
          lastReportedTabId: tabId,
          lastReportedUrl: url,
          lastReportedTitle: title,
          pendingEventPublish: {
            kind: 'page-changed',
            tabId,
            windowId: windowId ?? this.body?.currentWindowId ?? null,
            url,
            title,
            query: extractSearchQueryFromUrl(url),
            source: 'manual',
            timestamp: Date.now(),
          },
          eventPublishId: (this.body?.eventPublishId ?? 0) + 1,
        }
      : { probingTabId: null };
  }

  private handleTabGot(signal: Signal): void {
    const tab = (signal?.value ?? null) as RawBrowserTab | null;
    const activeCall = this.body?.activeCall;
    const tabId = extractTabId(tab);
    const windowId = extractTabWindowId(tab);
    const url = resolveTabUrl(tab);
    const title = typeof tab?.title === 'string' && tab.title.trim() ? tab.title.trim() : url;
    const isNavigable = isNavigableHttpUrl(url);

    if (activeCall && activeCall.name === 'get_active_tab') {
      this.updateDisposition(
        this.buildActiveTabGotPatch(activeCall, tab, tabId, windowId, url, title, isNavigable),
      );
    } else if (typeof this.body?.probingTabId === 'number' && tabId === this.body.probingTabId) {
      this.updateDisposition(
        this.buildProbedTabGotPatch(tabId, windowId, url, title, isNavigable),
      );
    }
  }

  private buildCaptureScreenResolveTabPatch(
    activeCall: NavigationCallPayload,
    activeWebTab: { id: number | null; windowId: number | null } | null,
  ): Partial<EngineNavigationBody> {
    return activeWebTab?.windowId
      ? {
          ...(activeWebTab.id ? { currentTabId: activeWebTab.id } : {}),
          currentWindowId: activeWebTab.windowId,
          activeCallStage: 'executing',
          pendingTabCommand: {
            signal: TabsSignalType.CAPTURE_VISIBLE,
            payload: {
              windowId: activeWebTab.windowId,
              format: 'jpeg',
              quality: NAVIGATION_CAPTURE_QUALITY,
              ...(activeWebTab.id ? { tabId: activeWebTab.id } : {}),
              ...(activeCall.requestId ? { requestId: activeCall.requestId } : {}),
            },
          },
          tabCommandId: (this.body?.tabCommandId ?? 0) + 1,
        }
      : {
          activeCall: null,
          activeCallStage: 'idle',
          pendingResultPublish: {
            callId: activeCall.callId,
            requestId: activeCall.requestId,
            name: activeCall.name,
            ok: false,
            error: 'No active web tab window available to capture',
            tabId: this.body?.currentTabId ?? null,
            windowId: this.body?.currentWindowId ?? null,
            timestamp: Date.now(),
          },
          resultPublishId: (this.body?.resultPublishId ?? 0) + 1,
        };
  }

  private buildBackResolveTabPatch(
    activeCall: NavigationCallPayload,
    activeWebTab: { id: number | null; windowId: number | null } | null,
  ): Partial<EngineNavigationBody> {
    const fallbackUrl = this.resolveBackFallbackUrl(activeCall);
    return activeWebTab?.id
      ? {
          currentTabId: activeWebTab.id,
          ...(activeWebTab.windowId ? { currentWindowId: activeWebTab.windowId } : {}),
          activeCallStage: 'executing',
          pendingTabCommand: {
            signal: TabsSignalType.GO_BACK,
            payload: { tabId: activeWebTab.id },
          },
          tabCommandId: (this.body?.tabCommandId ?? 0) + 1,
        }
      : fallbackUrl
        ? {
            activeCallStage: 'fallback-create',
            pendingTabCommand: {
              signal: TabsSignalType.CREATE,
              payload: {
                url: fallbackUrl,
                active: true,
                ...(typeof this.body?.currentWindowId === 'number'
                  ? { windowId: this.body.currentWindowId }
                  : {}),
              },
            },
            tabCommandId: (this.body?.tabCommandId ?? 0) + 1,
          }
        : {
            activeCall: null,
            activeCallStage: 'idle',
            pendingResultPublish: {
              callId: activeCall.callId,
              requestId: activeCall.requestId,
              name: activeCall.name,
              ok: false,
              error: 'No active tab available for back navigation',
              tabId: this.body?.currentTabId ?? null,
              windowId: this.body?.currentWindowId ?? null,
              timestamp: Date.now(),
            },
            resultPublishId: (this.body?.resultPublishId ?? 0) + 1,
          };
  }

  private handleTabsQueried(signal: Signal): void {
    const activeCall = this.body?.activeCall;
    const isRelevantCall = Boolean(
      activeCall &&
        (activeCall.name === 'get_tabs' ||
          activeCall.name === 'get_active_tab' ||
          ((activeCall.name === 'back' || activeCall.name === 'capture_screen') &&
            this.body?.activeCallStage === 'resolving-tab')),
    );
    if (isRelevantCall && activeCall) {
      const rawTabs = Array.isArray(signal?.value) ? (signal.value as RawBrowserTab[]) : [];
      const webTabs = rawTabs
        .filter((tab) => isNavigableHttpUrl(resolveTabUrl(tab)))
        .map((tab) => {
          const url = resolveTabUrl(tab);
          return {
            id: extractTabId(tab),
            windowId: extractTabWindowId(tab),
            url,
            title: typeof tab.title === 'string' && tab.title.trim() ? tab.title.trim() : url,
            active: Boolean(tab.active),
            index: typeof tab.index === 'number' ? tab.index : 0,
          };
        });
      const activeWebTab = webTabs.find((t) => t.active) ?? webTabs[0] ?? null;
      const nextTabId = activeWebTab?.id ?? this.body?.currentTabId ?? null;
      const nextWindowId = activeWebTab?.windowId ?? this.body?.currentWindowId ?? null;

      const patch =
        activeCall.name === 'capture_screen' && this.body?.activeCallStage === 'resolving-tab'
          ? this.buildCaptureScreenResolveTabPatch(activeCall, activeWebTab)
          : activeCall.name === 'back' && this.body?.activeCallStage === 'resolving-tab'
            ? this.buildBackResolveTabPatch(activeCall, activeWebTab)
            : {
                ...(activeWebTab?.id ? { currentTabId: activeWebTab.id } : {}),
                ...(activeWebTab?.windowId ? { currentWindowId: activeWebTab.windowId } : {}),
                activeCall: null,
                activeCallStage: 'idle' as const,
                pendingResultPublish: {
                  callId: activeCall.callId,
                  requestId: activeCall.requestId,
                  name: activeCall.name,
                  ok: true,
                  tabId: nextTabId,
                  windowId: nextWindowId,
                  ...(activeWebTab ? { url: activeWebTab.url, title: activeWebTab.title } : {}),
                  data:
                    activeCall.name === 'get_active_tab'
                      ? { activeTab: activeWebTab }
                      : { tabs: webTabs, count: webTabs.length },
                  timestamp: Date.now(),
                },
                resultPublishId: (this.body?.resultPublishId ?? 0) + 1,
              };
      this.updateDisposition(patch);
    }
  }

  private handleSimpleTabActionCompleted(signal: Signal): void {
    const activeCall = this.body?.activeCall;
    if (activeCall) {
      const isCloseTab = activeCall.name === 'close_tab';
      const isPageReloadOrHistory =
        activeCall.name === 'back' ||
        activeCall.name === 'forward' ||
        activeCall.name === 'reload';
      const explicitTabId = toPositiveInt(activeCall.args.tabId);
      const closedTabId = isCloseTab ? explicitTabId ?? this.body?.currentTabId ?? null : null;
      const clearingCurrent =
        closedTabId !== null && closedTabId === this.body?.currentTabId;
      const targetTabId = !isCloseTab
        ? explicitTabId ?? this.body?.currentTabId ?? null
        : null;
      const valueObj =
        signal?.value && typeof signal.value === 'object'
          ? (signal.value as Record<string, unknown>)
          : {};

      this.updateDisposition({
        ...(clearingCurrent
          ? {
              currentTabId: null,
              lastReportedTabId: null,
              lastReportedUrl: null,
              lastReportedTitle: null,
            }
          : targetTabId !== null
            ? {
                currentTabId: targetTabId,
                ...(isPageReloadOrHistory
                  ? {
                      pendingAssistedTabId: targetTabId,
                      lastReportedUrl: null,
                      lastReportedTitle: null,
                    }
                  : {}),
              }
            : {}),
        activeCall: null,
        activeCallStage: 'idle',
        pendingResultPublish: {
          callId: activeCall.callId,
          requestId: activeCall.requestId,
          name: activeCall.name,
          ok: true,
          tabId: clearingCurrent ? null : targetTabId,
          windowId: this.body?.currentWindowId ?? null,
          data: valueObj,
          timestamp: Date.now(),
        },
        resultPublishId: (this.body?.resultPublishId ?? 0) + 1,
      });
    }
  }

  private logTabCapturedVisible(dataUrl: string, isAuto: boolean): void {
    if (dataUrl) {
      console.info(
        `[EngineNavigation] 📸 Captured visible tab (${Math.round(dataUrl.length / 1024)} KB, mode=${isAuto ? 'auto-page-load' : 'capture_screen'})`,
      );
    }
  }

  private handleTabCapturedVisible(signal: Signal): void {
    const activeCall = this.body?.activeCall;
    const raw = (signal?.value ?? {}) as {
      dataUrl?: string;
      windowId?: number;
      tabId?: number;
      url?: string;
    };
    const dataUrl = typeof raw.dataUrl === 'string' ? raw.dataUrl.trim() : '';

    if (activeCall && activeCall.name === 'capture_screen') {
      const now = Date.now();
      const targetTabId = toPositiveInt(raw.tabId) ?? this.body?.currentTabId ?? null;
      const targetWindowId = toPositiveInt(raw.windowId) ?? this.body?.currentWindowId ?? null;
      const focus = typeof activeCall.args?.focus === 'string' ? activeCall.args.focus.trim() : '';
      const isAuto = activeCall.args?.auto === true;
      this.logTabCapturedVisible(dataUrl, isAuto);

      this.updateDisposition({
        ...(dataUrl ? { lastCaptureAt: now } : {}),
        activeCall: null,
        activeCallStage: 'idle',
        pendingResultPublish: {
          callId: activeCall.callId,
          requestId: activeCall.requestId,
          name: activeCall.name,
          ok: Boolean(dataUrl),
          ...(dataUrl ? {} : { error: 'Empty screenshot data URL returned by captureVisibleTab' }),
          tabId: targetTabId,
          windowId: targetWindowId,
          ...(this.body?.lastReportedUrl ? { url: this.body.lastReportedUrl } : {}),
          ...(this.body?.lastReportedTitle ? { title: this.body.lastReportedTitle } : {}),
          data: {
            captured: Boolean(dataUrl),
            ...(dataUrl ? { imageDataUrl: dataUrl } : {}),
            ...(focus ? { focus } : {}),
            ...(isAuto ? { auto: true } : {}),
          },
          timestamp: now,
        },
        resultPublishId: (this.body?.resultPublishId ?? 0) + 1,
      });
    }
  }

  private buildTabsErrorFailurePatch(
    activeCall: NavigationCallPayload,
    message: string,
  ): Partial<EngineNavigationBody> {
    return {
      activeCall: null,
      activeCallStage: 'idle',
      pendingResultPublish: {
        callId: activeCall.callId,
        requestId: activeCall.requestId,
        name: activeCall.name,
        ok: false,
        error: message,
        tabId: this.body?.currentTabId ?? null,
        windowId: this.body?.currentWindowId ?? null,
        timestamp: Date.now(),
      },
      resultPublishId: (this.body?.resultPublishId ?? 0) + 1,
    };
  }

  private buildFallbackCreateTabsErrorPatch(
    activeCall: NavigationCallPayload,
    message: string,
  ): Partial<EngineNavigationBody> {
    const fallbackUrl =
      activeCall.name === 'search'
        ? buildSearchUrlFromQuery(String(activeCall.args.query ?? ''))
        : normalizeDestinationUrl(String(activeCall.args.url ?? ''));
    return fallbackUrl
      ? {
          currentTabId: null,
          activeCallStage: 'fallback-create',
          pendingTabCommand: {
            signal: TabsSignalType.CREATE,
            payload: {
              url: fallbackUrl,
              active: true,
              ...(typeof this.body?.currentWindowId === 'number'
                ? { windowId: this.body.currentWindowId }
                : {}),
            },
          },
          tabCommandId: (this.body?.tabCommandId ?? 0) + 1,
        }
      : this.buildTabsErrorFailurePatch(activeCall, message);
  }

  private buildRetryCreateWithoutWindowPatch(): Partial<EngineNavigationBody> {
    const payload = this.body?.pendingTabCommand?.payload ?? {};
    const { windowId: _staleWindowId, ...payloadWithoutWindowId } = payload;
    return {
      currentWindowId: null,
      activeCallStage: 'fallback-create',
      pendingTabCommand: {
        signal: TabsSignalType.CREATE,
        payload: payloadWithoutWindowId,
      },
      tabCommandId: (this.body?.tabCommandId ?? 0) + 1,
    };
  }

  private buildActiveCallTabsErrorPatch(
    activeCall: NavigationCallPayload,
    message: string,
  ): Partial<EngineNavigationBody> {
    const stage = this.body?.activeCallStage;
    const pendingSignal = this.body?.pendingTabCommand?.signal;
    const shouldFallbackCreate =
      stage === 'executing' &&
      (activeCall.name === 'search' || activeCall.name === 'navigate') &&
      pendingSignal === TabsSignalType.UPDATE;
    const shouldRetryCreateWithoutWindowId =
      (stage === 'executing' || stage === 'fallback-create') &&
      pendingSignal === TabsSignalType.CREATE &&
      this.body?.pendingTabCommand?.payload?.windowId !== undefined;
    const shouldRetryCaptureResolveWindow =
      activeCall.name === 'capture_screen' &&
      stage === 'executing' &&
      pendingSignal === TabsSignalType.CAPTURE_VISIBLE &&
      this.body?.pendingTabCommand?.payload?.windowId !== undefined;
    const backFallbackUrl =
      activeCall.name === 'back' ? this.resolveBackFallbackUrl(activeCall) : null;
    const backTargetTabId =
      activeCall.name === 'back'
        ? (toPositiveInt(activeCall.args.tabId) ?? this.body?.currentTabId ?? null)
        : null;
    const previousTabId = this.body?.previousTabId ?? null;
    const shouldFallbackBackToUrl =
      activeCall.name === 'back' &&
      stage === 'executing' &&
      backFallbackUrl !== null &&
      backTargetTabId !== null;
    const shouldFallbackBackCreate =
      activeCall.name === 'back' &&
      (stage === 'executing' || stage === 'fallback-back') &&
      backFallbackUrl !== null &&
      (stage === 'fallback-back' || backTargetTabId === null);
    const shouldFallbackBackFocusPrevious =
      activeCall.name === 'back' &&
      stage === 'executing' &&
      backFallbackUrl === null &&
      previousTabId !== null &&
      previousTabId !== backTargetTabId;

    return shouldFallbackCreate
      ? this.buildFallbackCreateTabsErrorPatch(activeCall, message)
      : shouldFallbackBackToUrl && backFallbackUrl && backTargetTabId !== null
        ? {
            activeCallStage: 'fallback-back',
            pendingAssistedTabId: backTargetTabId,
            lastReportedUrl: null,
            lastReportedTitle: null,
            pendingTabCommand: {
              signal: TabsSignalType.UPDATE,
              payload: { tabId: backTargetTabId, url: backFallbackUrl, active: true },
            },
            tabCommandId: (this.body?.tabCommandId ?? 0) + 1,
          }
        : shouldFallbackBackCreate && backFallbackUrl
          ? {
              currentTabId: null,
              activeCallStage: 'fallback-create',
              lastReportedUrl: null,
              lastReportedTitle: null,
              pendingTabCommand: {
                signal: TabsSignalType.CREATE,
                payload: {
                  url: backFallbackUrl,
                  active: true,
                  ...(typeof this.body?.currentWindowId === 'number'
                    ? { windowId: this.body.currentWindowId }
                    : {}),
                },
              },
              tabCommandId: (this.body?.tabCommandId ?? 0) + 1,
            }
          : shouldFallbackBackFocusPrevious && previousTabId !== null
            ? {
                activeCallStage: 'fallback-focus-previous',
                pendingTabCommand: {
                  signal: TabsSignalType.UPDATE,
                  payload: { tabId: previousTabId, active: true },
                },
                tabCommandId: (this.body?.tabCommandId ?? 0) + 1,
              }
            : shouldRetryCaptureResolveWindow
              ? {
                  currentWindowId: null,
                  activeCallStage: 'resolving-tab',
                  pendingTabCommand: {
                    signal: TabsSignalType.QUERY,
                    payload: { active: true, windowType: 'normal' },
                  },
                  tabCommandId: (this.body?.tabCommandId ?? 0) + 1,
                }
              : shouldRetryCreateWithoutWindowId && this.body?.pendingTabCommand
                ? this.buildRetryCreateWithoutWindowPatch()
                : this.buildTabsErrorFailurePatch(activeCall, message);
  }

  private handleTabsError(signal: Signal): void {
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    const message = err?.message ?? 'Chrome tabs operation failed';
    const activeCall = this.body?.activeCall;

    if (typeof this.body?.probingTabId === 'number' && !activeCall) {
      this.updateDisposition({ probingTabId: null });
    } else if (activeCall) {
      this.updateDisposition(this.buildActiveCallTabsErrorPatch(activeCall, message));
    }
  }

  private handleTabOnUpdated(signal: Signal): void {
    const raw = (signal?.value ?? {}) as {
      tabId?: number;
      changeInfo?: { status?: string; url?: string; title?: string };
      tab?: RawBrowserTab;
    };
    const tab = raw.tab;
    const tabId = toPositiveInt(raw.tabId) ?? extractTabId(tab);
    const windowId = extractTabWindowId(tab) ?? this.body?.currentWindowId ?? null;
    const url = resolveTabUrl(tab);
    const title = typeof tab?.title === 'string' && tab.title.trim() ? tab.title.trim() : url;
    const isSettled =
      raw.changeInfo?.status === 'complete' ||
      (Boolean(raw.changeInfo?.url) && tab?.status === 'complete');
    const isRelevantTab =
      tabId !== null &&
      (tabId === this.body?.pendingAssistedTabId ||
        tabId === this.body?.currentTabId ||
        Boolean(tab?.active));
    const assistedCallId =
      tabId === this.body?.pendingAssistedTabId ? this.body?.pendingAssistedCallId : null;
    const isCancelledAssisted = Boolean(
      assistedCallId && (this.body?.cancelledCallIds ?? []).includes(assistedCallId),
    );
    const sameAsLast =
      tabId === this.body?.lastReportedTabId &&
      url === this.body?.lastReportedUrl &&
      title === this.body?.lastReportedTitle;

    if (
      tabId !== null &&
      isSettled &&
      isRelevantTab &&
      isNavigableHttpUrl(url) &&
      !isCancelledAssisted &&
      !sameAsLast
    ) {
      const isAssisted = Boolean(assistedCallId);
      const query = isAssisted
        ? (this.body?.pendingAssistedQuery ?? extractSearchQueryFromUrl(url))
        : extractSearchQueryFromUrl(url);

      this.updateDisposition({
        previousTabId: this.resolveNextPreviousTabId(tabId),
        previousUrl: this.resolveNextPreviousUrl(url),
        currentTabId: tabId,
        ...(windowId !== null ? { currentWindowId: windowId } : {}),
        ...(isAssisted
          ? {
              pendingAssistedTabId: null,
              pendingAssistedCallId: null,
              pendingAssistedQuery: null,
            }
          : {}),
        lastReportedTabId: tabId,
        lastReportedUrl: url,
        lastReportedTitle: title,
        pendingEventPublish: {
          kind: 'page-changed',
          tabId,
          windowId,
          url,
          title,
          query,
          source: isAssisted ? 'assisted' : 'manual',
          ...(assistedCallId ? { assistedCallId } : {}),
          timestamp: Date.now(),
        },
        eventPublishId: (this.body?.eventPublishId ?? 0) + 1,
      });
    }
  }

  private handleTabOnActivated(signal: Signal): void {
    const raw = (signal?.value ?? {}) as { tabId?: number; windowId?: number };
    const tabId = typeof raw.tabId === 'number' && Number.isInteger(raw.tabId) ? raw.tabId : null;
    if (tabId !== null && !this.body?.activeCall && tabId !== this.body?.currentTabId) {
      this.updateDisposition({
        probingTabId: tabId,
        pendingTabCommand: { signal: TabsSignalType.GET, payload: { tabId } },
        tabCommandId: (this.body?.tabCommandId ?? 0) + 1,
      });
    }
  }

  private handleTabOnRemoved(signal: Signal): void {
    const raw = (signal?.value ?? {}) as { tabId?: number };
    const tabId = typeof raw.tabId === 'number' && Number.isInteger(raw.tabId) ? raw.tabId : null;
    if (tabId !== null && tabId === this.body?.currentTabId) {
      this.updateDisposition({
        currentTabId: null,
        ...(tabId === this.body?.previousTabId ? { previousTabId: null } : {}),
        ...(tabId === this.body?.pendingAssistedTabId
          ? {
              pendingAssistedTabId: null,
              pendingAssistedCallId: null,
              pendingAssistedQuery: null,
            }
          : {}),
        lastReportedTabId: null,
        lastReportedUrl: null,
        lastReportedTitle: null,
        pendingEventPublish: {
          kind: 'tab-removed',
          tabId: null,
          windowId: this.body?.currentWindowId ?? null,
          source: 'manual',
          timestamp: Date.now(),
        },
        eventPublishId: (this.body?.eventPublishId ?? 0) + 1,
      });
    } else if (tabId !== null && tabId === this.body?.previousTabId) {
      this.updateDisposition({ previousTabId: null });
    }
  }

  private handleWindowGot(signal: Signal): void {
    const win = (signal?.value ?? null) as RawBrowserWindow | null;
    const windowId = extractBrowserWindowId(win);
    if (typeof this.body?.probingWindowId === 'number' && windowId === this.body.probingWindowId) {
      const isNormal = !win?.type || win.type === 'normal';
      const webTabs = (win?.tabs ?? []).filter((t) => isNavigableHttpUrl(resolveTabUrl(t)));
      const activeWebTab = webTabs.find((t) => t.active) ?? null;
      const activeTabId = extractTabId(activeWebTab);
      this.updateDisposition({
        probingWindowId: null,
        ...(isNormal && windowId !== null ? { currentWindowId: windowId } : {}),
        ...(isNormal && activeTabId !== null
          ? {
              previousTabId: this.resolveNextPreviousTabId(activeTabId),
              currentTabId: activeTabId,
            }
          : {}),
      });
    }
  }

  private handleWindowSingleResult(signal: Signal): void {
    const activeCall = this.body?.activeCall;
    const win = (signal?.value ?? null) as RawBrowserWindow | null;
    if (activeCall) {
      const windowId = extractBrowserWindowId(win);
      const isNormal = !win?.type || win.type === 'normal';
      const webTabs = (win?.tabs ?? []).filter((t) => isNavigableHttpUrl(resolveTabUrl(t)));
      const activeWebTab = webTabs.find((t) => t.active) ?? webTabs[0];
      const activeWebTabId = extractTabId(activeWebTab);
      const tabId = activeWebTabId ?? this.body?.currentTabId ?? null;

      this.updateDisposition({
        ...(isNormal && windowId !== null ? { currentWindowId: windowId } : {}),
        ...(isNormal && activeWebTabId !== null ? { currentTabId: activeWebTabId } : {}),
        activeCall: null,
        activeCallStage: 'idle',
        pendingResultPublish: {
          callId: activeCall.callId,
          requestId: activeCall.requestId,
          name: activeCall.name,
          ok: true,
          tabId,
          windowId: isNormal ? windowId : this.body?.currentWindowId ?? null,
          data: {
            window: win
              ? {
                  id: windowId,
                  type: win.type ?? 'normal',
                  focused: Boolean(win.focused),
                  state: win.state ?? 'normal',
                  tabCount: (win.tabs ?? []).filter((t) => isNavigableHttpUrl(resolveTabUrl(t))).length,
                }
              : null,
          },
          timestamp: Date.now(),
        },
        resultPublishId: (this.body?.resultPublishId ?? 0) + 1,
      });
    }
  }

  private handleWindowsAllResult(signal: Signal): void {
    const activeCall = this.body?.activeCall;
    if (activeCall && activeCall.name === 'get_windows') {
      const rawWindows = Array.isArray(signal?.value) ? (signal.value as RawBrowserWindow[]) : [];
      const normalWindows = rawWindows
        .filter((win) => !win.type || win.type === 'normal')
        .map((win) => {
          const webTabs = (win.tabs ?? []).filter((t) => isNavigableHttpUrl(resolveTabUrl(t)));
          const activeTab = webTabs.find((t) => t.active) ?? webTabs[0];
          return {
            id: extractBrowserWindowId(win),
            focused: Boolean(win.focused),
            state: win.state ?? 'normal',
            tabCount: webTabs.length,
            activeTab: activeTab
              ? {
                  id: extractTabId(activeTab),
                  url: resolveTabUrl(activeTab),
                  title: activeTab.title ?? resolveTabUrl(activeTab),
                }
              : null,
          };
        });
      const focusedWindow = normalWindows.find((w) => w.focused) ?? normalWindows[0] ?? null;

      this.updateDisposition({
        ...(focusedWindow?.id ? { currentWindowId: focusedWindow.id } : {}),
        activeCall: null,
        activeCallStage: 'idle',
        pendingResultPublish: {
          callId: activeCall.callId,
          requestId: activeCall.requestId,
          name: activeCall.name,
          ok: true,
          tabId: focusedWindow?.activeTab?.id ?? this.body?.currentTabId ?? null,
          windowId: focusedWindow?.id ?? this.body?.currentWindowId ?? null,
          data: { windows: normalWindows, count: normalWindows.length },
          timestamp: Date.now(),
        },
        resultPublishId: (this.body?.resultPublishId ?? 0) + 1,
      });
    } else if (
      activeCall &&
      activeCall.name === NAVIGATION_INTERNAL_CALL_NAMES.RESET_EXPLORE_CONTEXT
    ) {
      const rawWindows = Array.isArray(signal?.value) ? (signal.value as RawBrowserWindow[]) : [];
      const normalWindows = rawWindows.filter((win) => !win.type || win.type === 'normal');
      const isExtTab = (tab: RawBrowserTab): boolean =>
        (tab.url ?? tab.pendingUrl ?? '').startsWith('chrome-extension://');
      const activeExtWin = normalWindows.find((win) =>
        (win.tabs ?? []).some((t) => Boolean(t.active) && isExtTab(t)),
      );
      const anyExtWin = normalWindows.find((win) => (win.tabs ?? []).some((t) => isExtTab(t)));
      const focusedWin = normalWindows.find((win) => Boolean(win.focused)) ?? normalWindows[0] ?? null;
      const anchorWindowId = extractBrowserWindowId(activeExtWin ?? anyExtWin ?? focusedWin);

      this.updateDisposition({
        currentTabId: null,
        currentWindowId: anchorWindowId,
        activeCall: null,
        activeCallStage: 'idle',
        pendingEventPublish: {
          kind: 'window-focused',
          tabId: null,
          windowId: anchorWindowId,
          source: 'assisted',
          timestamp: Date.now(),
        },
        eventPublishId: (this.body?.eventPublishId ?? 0) + 1,
      });
    }
  }

  private handleWindowRemovedResult(_signal: Signal): void {
    const activeCall = this.body?.activeCall;
    if (activeCall) {
      const closedWindowId = toPositiveInt(activeCall.args.windowId);
      const clearingCurrent =
        closedWindowId !== null && closedWindowId === this.body?.currentWindowId;

      this.updateDisposition({
        ...(clearingCurrent ? { currentWindowId: null, currentTabId: null } : {}),
        activeCall: null,
        activeCallStage: 'idle',
        pendingResultPublish: {
          callId: activeCall.callId,
          requestId: activeCall.requestId,
          name: activeCall.name,
          ok: true,
          tabId: clearingCurrent ? null : this.body?.currentTabId ?? null,
          windowId: clearingCurrent ? null : this.body?.currentWindowId ?? null,
          data: { closedWindowId },
          timestamp: Date.now(),
        },
        resultPublishId: (this.body?.resultPublishId ?? 0) + 1,
      });
    }
  }

  private handleWindowsError(signal: Signal): void {
    const err = signal?.value as { message?: string } | undefined;
    const message = err?.message ?? 'Chrome windows operation failed';
    const activeCall = this.body?.activeCall;

    if (typeof this.body?.probingWindowId === 'number' && !activeCall) {
      this.updateDisposition({ probingWindowId: null });
    } else if (activeCall) {
      this.updateDisposition({
        activeCall: null,
        activeCallStage: 'idle',
        pendingResultPublish: {
          callId: activeCall.callId,
          requestId: activeCall.requestId,
          name: activeCall.name,
          ok: false,
          error: message,
          tabId: this.body?.currentTabId ?? null,
          windowId: this.body?.currentWindowId ?? null,
          timestamp: Date.now(),
        },
        resultPublishId: (this.body?.resultPublishId ?? 0) + 1,
      });
    }
  }

  private handleWindowOnFocusChanged(signal: Signal): void {
    const raw = (signal?.value ?? {}) as { windowId?: number };
    const windowId = toPositiveInt(raw.windowId);
    if (windowId !== null && !this.body?.activeCall && windowId !== this.body?.currentWindowId) {
      this.updateDisposition({
        probingWindowId: windowId,
        pendingWindowCommand: {
          signal: WindowsSignalType.GET,
          payload: { windowId, populate: true },
        },
        windowCommandId: (this.body?.windowCommandId ?? 0) + 1,
      });
    }
  }

  private handleWindowOnRemoved(signal: Signal): void {
    const raw = (signal?.value ?? {}) as { windowId?: number };
    const windowId = toPositiveInt(raw.windowId);
    if (windowId !== null && windowId === this.body?.currentWindowId) {
      this.updateDisposition({
        currentWindowId: null,
        currentTabId: null,
        lastReportedTabId: null,
        lastReportedUrl: null,
        lastReportedTitle: null,
        pendingEventPublish: {
          kind: 'window-removed',
          tabId: null,
          windowId: null,
          source: 'manual',
          timestamp: Date.now(),
        },
        eventPublishId: (this.body?.eventPublishId ?? 0) + 1,
      });
    }
  }

  @onDispositionChanged<number>('tabCommandId')
  private onTabCommandIdChanged(commandId?: number): void {
    const command = this.body?.pendingTabCommand;
    if (commandId && command) {
      this.pulse(command.signal, command.payload);
    }
  }

  @onDispositionChanged<number>('windowCommandId')
  private onWindowCommandIdChanged(commandId?: number): void {
    const command = this.body?.pendingWindowCommand;
    if (commandId && command) {
      this.pulse(command.signal, command.payload);
    }
  }

  @onDispositionChanged<number>('resultPublishId')
  private onResultPublishIdChanged(publishId?: number): void {
    const result = this.body?.pendingResultPublish;
    if (publishId && result) {
      this.pulse(CommunicationSignalType.SET, {
        event: NAVIGATION_STORAGE_EVENTS.RESULT,
        value: result,
      });
    }
  }

  @onDispositionChanged<number>('eventPublishId')
  private onEventPublishIdChanged(publishId?: number): void {
    const event = this.body?.pendingEventPublish;
    if (publishId && event) {
      this.pulse(CommunicationSignalType.SET, {
        event: NAVIGATION_STORAGE_EVENTS.EVENT,
        value: event,
      });
    }
  }

  @onDispositionChanged<number>('toolsPublishId')
  private onToolsPublishIdChanged(publishId?: number): void {
    if (publishId) {
      this.pulse(CommunicationSignalType.SET, {
        event: NAVIGATION_STORAGE_EVENTS.TOOLS,
        value: buildNavigationToolsCatalog(),
      });
    }
  }
}

export default EngineNavigationUca;
