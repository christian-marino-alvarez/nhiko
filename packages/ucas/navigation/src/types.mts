export interface NavigationHistoryEntry {
  id: string;
  tabId: number;
  windowId?: number;
  url: string;
  title?: string;
  timestamp: number;
  transition?: 'navigation' | 'search' | 'activation' | 'restoration';
}

export interface NavigationTabSummary {
  tabId: number;
  windowId: number;
  url: string;
  title?: string;
  active: boolean;
  status?: string;
}

export interface NavigationSession {
  activeTabId?: number;
  activeWindowId?: number;
  currentUrl?: string;
  currentTitle?: string;
  status?: 'loading' | 'complete';
  openTabsCount: number;
  historyCount: number;
  timestamp: number;
}

export interface NavigationError {
  operation: string;
  message: string;
}

export interface NavigationBody {
  activeTabId?: number;
  activeWindowId?: number;
  currentUrl?: string;
  currentTitle?: string;
  status?: 'loading' | 'complete';
  history: NavigationHistoryEntry[];
  openTabs: NavigationTabSummary[];
  lastRecordedEntry?: NavigationHistoryEntry;
  lastSessionSnapshot?: NavigationSession;
  lastError?: NavigationError;
  isExploring?: boolean;
  callStreamController?: ReadableStreamDefaultController<any> | null;
  lastCallSignature?: string | null;
  lastCallTimestamp?: number;
  windowLifecycleSyncAt?: number;
  windowLifecycleSyncId?: number;
}

export interface NavigationNavigatePayload {
  url: string;
  tabId?: number;
  newTab?: boolean;
}

export interface NavigationSearchPayload {
  query: string;
  engineUrl?: string;
  newTab?: boolean;
}

export interface NavigationBackPayload {
  tabId?: number;
}

export interface NavigationForwardPayload {
  tabId?: number;
}

export interface NavigationReloadPayload {
  tabId?: number;
  bypassCache?: boolean;
}

export interface NavigationOpenPayload {
  url?: string;
  active?: boolean;
}

export interface NavigationClosePayload {
  tabId?: number;
}

export interface NavigationFocusPayload {
  tabId?: number;
  windowId?: number;
  query?: string;
  url?: string;
}

export interface NavigationGetSessionPayload {
  readonly timestamp?: number;
}

export interface NavigationGetHistoryPayload {
  limit?: number;
}

export interface NavigationClearHistoryPayload {
  readonly timestamp?: number;
}

export interface NavigationNavigatedPayload {
  tabId?: number;
  url: string;
  timestamp: number;
}

export interface NavigationLoadedPayload {
  tabId: number;
  url: string;
  title?: string;
  timestamp: number;
}

export interface NavigationRecordedPayload {
  entry: NavigationHistoryEntry;
}

export interface NavigationHistoryPayload {
  history: readonly NavigationHistoryEntry[];
  total: number;
}

export interface NavigationHistoryClearedPayload {
  timestamp: number;
}

export interface NavigationOpenedPayload {
  tabId: number;
  url?: string;
  timestamp: number;
}

export interface NavigationClosedPayload {
  tabId: number;
  timestamp: number;
}

export interface NavigationFocusedPayload {
  tabId: number;
  windowId?: number;
  timestamp: number;
}

export interface NavigationReloadedPayload {
  tabId: number;
  timestamp: number;
}

export const SignalType = {
  NAVIGATE: 'navigation.navigate',
  SEARCH: 'navigation.search',
  BACK: 'navigation.back',
  FORWARD: 'navigation.forward',
  RELOAD: 'navigation.reload',
  OPEN: 'navigation.open',
  CLOSE: 'navigation.close',
  FOCUS: 'navigation.focus',
  GET_SESSION: 'navigation.get-session',
  GET_HISTORY: 'navigation.get-history',
  CLEAR_HISTORY: 'navigation.clear-history',

  NAVIGATED: 'navigation.navigated',
  LOADED: 'navigation.loaded',
  RECORDED: 'navigation.recorded',
  SESSION: 'navigation.session',
  HISTORY: 'navigation.history',
  HISTORY_CLEARED: 'navigation.history-cleared',
  OPENED: 'navigation.opened',
  CLOSED: 'navigation.closed',
  FOCUSED: 'navigation.focused',
  RELOADED: 'navigation.reloaded',
  ERROR: 'navigation.error',
} as const;

export type SignalTypeValue = (typeof SignalType)[keyof typeof SignalType];

export const DataType = {
  BODY: 'navigation.body',

  NAVIGATE_PAYLOAD: 'navigation.navigate.payload',
  SEARCH_PAYLOAD: 'navigation.search.payload',
  BACK_PAYLOAD: 'navigation.back.payload',
  FORWARD_PAYLOAD: 'navigation.forward.payload',
  RELOAD_PAYLOAD: 'navigation.reload.payload',
  OPEN_PAYLOAD: 'navigation.open.payload',
  CLOSE_PAYLOAD: 'navigation.close.payload',
  FOCUS_PAYLOAD: 'navigation.focus.payload',
  GET_SESSION_PAYLOAD: 'navigation.get-session.payload',
  GET_HISTORY_PAYLOAD: 'navigation.get-history.payload',
  CLEAR_HISTORY_PAYLOAD: 'navigation.clear-history.payload',

  NAVIGATED_RESULT: 'navigation.navigated.result',
  LOADED_RESULT: 'navigation.loaded.result',
  RECORDED_RESULT: 'navigation.recorded.result',
  SESSION_RESULT: 'navigation.session.result',
  HISTORY_RESULT: 'navigation.history.result',
  HISTORY_CLEARED_RESULT: 'navigation.history-cleared.result',
  OPENED_RESULT: 'navigation.opened.result',
  CLOSED_RESULT: 'navigation.closed.result',
  FOCUSED_RESULT: 'navigation.focused.result',
  RELOADED_RESULT: 'navigation.reloaded.result',
  ERROR_RESULT: 'navigation.error.result',
} as const;

export type DataTypeValues = (typeof DataType)[keyof typeof DataType];
