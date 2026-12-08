export const NAVIGATION_ENGINE_UCA_ID = 'engine-navigation';

export const NAVIGATION_OFFSCREEN_UCA_ID = 'offscreen-navigation';

export const NAVIGATION_AIM =
  'Deterministic browser navigation (tabs and windows) and NavigationSession persistence over Storage.';

export const NAVIGATION_SESSION_STORAGE_KEY = 'nhiko:navigation:session';

export const NAVIGATION_MAX_HISTORY_ENTRIES = 50;

export const NAVIGATION_MAX_OPEN_TABS = 20;

export const NAVIGATION_DEDUPE_IN_PLAN_TOOLS = ['navigate'] as const;

export const NAVIGATION_HISTORY_TOOLS = [
  'navigate',
  'open_tab',
  'search',
  'go_back',
  'go_forward',
  'reload',
  'open_window',
] as const;

export const SignalType = {
  EXECUTE: 'navigation.execute',
  CANCEL: 'navigation.cancel',
  NAVIGATE: 'navigation.navigate',
  SEARCH: 'navigation.search',
  GO_BACK: 'navigation.go-back',
  GO_FORWARD: 'navigation.go-forward',
  RELOAD: 'navigation.reload',
  OPEN_TAB: 'navigation.open-tab',
  CLOSE_TAB: 'navigation.close-tab',
  FOCUS_TAB: 'navigation.focus-tab',
  GET_TABS: 'navigation.get-tabs',
  GET_ACTIVE_TAB: 'navigation.get-active-tab',
  CAPTURE_VISIBLE: 'navigation.capture-visible',
  OPEN_WINDOW: 'navigation.open-window',
  CLOSE_WINDOW: 'navigation.close-window',
  FOCUS_WINDOW: 'navigation.focus-window',
  GET_WINDOWS: 'navigation.get-windows',
  GET_CURRENT_WINDOW: 'navigation.get-current-window',
  GET_SESSION: 'navigation.get-session',
  SET_SESSION: 'navigation.set-session',
  DELETE_SESSION: 'navigation.delete-session',
  SYNC_BROWSER_STATE: 'navigation.sync-browser-state',

  COMPLETED: 'navigation.completed',
  PAGE_CHANGED: 'navigation.page-changed',
  SESSION_UPDATED: 'navigation.session-updated',
  CANCELLED: 'navigation.cancelled',
  FAILED: 'navigation.failed',
} as const;

export const DataType = {
  BODY: 'navigation.body',
  EXECUTE_PAYLOAD: 'navigation.execute.payload',
  CANCEL_PAYLOAD: 'navigation.cancel.payload',
  NAVIGATE_PAYLOAD: 'navigation.navigate.payload',
  SEARCH_PAYLOAD: 'navigation.search.payload',
  GO_BACK_PAYLOAD: 'navigation.go-back.payload',
  GO_FORWARD_PAYLOAD: 'navigation.go-forward.payload',
  RELOAD_PAYLOAD: 'navigation.reload.payload',
  OPEN_TAB_PAYLOAD: 'navigation.open-tab.payload',
  CLOSE_TAB_PAYLOAD: 'navigation.close-tab.payload',
  FOCUS_TAB_PAYLOAD: 'navigation.focus-tab.payload',
  GET_TABS_PAYLOAD: 'navigation.get-tabs.payload',
  GET_ACTIVE_TAB_PAYLOAD: 'navigation.get-active-tab.payload',
  CAPTURE_VISIBLE_PAYLOAD: 'navigation.capture-visible.payload',
  OPEN_WINDOW_PAYLOAD: 'navigation.open-window.payload',
  CLOSE_WINDOW_PAYLOAD: 'navigation.close-window.payload',
  FOCUS_WINDOW_PAYLOAD: 'navigation.focus-window.payload',
  GET_WINDOWS_PAYLOAD: 'navigation.get-windows.payload',
  GET_CURRENT_WINDOW_PAYLOAD: 'navigation.get-current-window.payload',
  GET_SESSION_PAYLOAD: 'navigation.get-session.payload',
  SET_SESSION_PAYLOAD: 'navigation.set-session.payload',
  DELETE_SESSION_PAYLOAD: 'navigation.delete-session.payload',
  SYNC_BROWSER_STATE_PAYLOAD: 'navigation.sync-browser-state.payload',

  COMPLETED_RESULT: 'navigation.completed.result',
  PAGE_CHANGED_RESULT: 'navigation.page-changed.result',
  SESSION_UPDATED_RESULT: 'navigation.session-updated.result',
  CANCELLED_RESULT: 'navigation.cancelled.result',
  FAILED_RESULT: 'navigation.failed.result',
} as const;

export const NAVIGATION_SIGNAL_TO_TOOL = {
  [SignalType.NAVIGATE]: 'navigate',
  [SignalType.SEARCH]: 'search',
  [SignalType.GO_BACK]: 'go_back',
  [SignalType.GO_FORWARD]: 'go_forward',
  [SignalType.RELOAD]: 'reload',
  [SignalType.OPEN_TAB]: 'open_tab',
  [SignalType.CLOSE_TAB]: 'close_tab',
  [SignalType.FOCUS_TAB]: 'focus_tab',
  [SignalType.GET_TABS]: 'get_tabs',
  [SignalType.GET_ACTIVE_TAB]: 'get_active_tab',
  [SignalType.CAPTURE_VISIBLE]: 'capture_visible',
  [SignalType.OPEN_WINDOW]: 'open_window',
  [SignalType.CLOSE_WINDOW]: 'close_window',
  [SignalType.FOCUS_WINDOW]: 'focus_window',
  [SignalType.GET_WINDOWS]: 'get_windows',
  [SignalType.GET_CURRENT_WINDOW]: 'get_current_window',
} as const;

export const NAVIGATION_STORAGE_EVENTS = {
  CALL: 'navigation.call',
  RESULT: 'navigation.result',
  EVENT: 'navigation.event',
  TOOLS: 'navigation.tools',
} as const;

export const NAVIGATION_TOOL_NAMES = [
  'navigate',
  'search',
  'go_back',
  'go_forward',
  'reload',
  'open_tab',
  'close_tab',
  'focus_tab',
  'get_tabs',
  'get_active_tab',
  'capture_visible',
  'open_window',
  'close_window',
  'focus_window',
  'get_windows',
  'get_current_window',
  'get_session',
  'set_session',
  'delete_session',
] as const;

export const NAVIGATION_READ_ONLY_TOOLS = [
  'get_tabs',
  'get_active_tab',
  'capture_visible',
  'get_windows',
  'get_current_window',
  'get_session',
] as const;

export const NAVIGATION_SESSION_TOOLS = [
  'get_session',
  'set_session',
  'delete_session',
] as const;

export const NAVIGATION_TOOL_SCOPES = ['turn_plan', 'turn_plan_followup'] as const;

export const NAVIGATION_TOOL_DESCRIPTIONS = {
  navigate: 'Navigate the active tab (or specified tabId/windowId) to an http(s) URL.',
  search: 'Search the web using the browser default search engine.',
  go_back: 'Navigate one step back in the browser history of the target or active tab.',
  go_forward: 'Navigate one step forward in the browser history of the target or active tab.',
  reload: 'Reload the target or active browser tab.',
  open_tab: 'Open a new browser tab inside the target or active window with an optional http(s) URL.',
  close_tab: 'Close a browser tab by tabId or close the active tab.',
  focus_tab: 'Activate and focus a browser tab by tabId and bring its hosting window to front.',
  get_tabs: 'List open browser tabs, optionally filtered by windowId or active state.',
  get_active_tab: 'Get the currently active http(s) tab for the current or specified window.',
  capture_visible:
    'Capture a visual screenshot of the active browser tab viewport to inspect what is currently on screen.',
  open_window: 'Open a new normal browser window, optionally loading an http(s) URL.',
  close_window: 'Close a browser window by windowId or close the current window.',
  focus_window: 'Focus and bring a browser window to the front by windowId.',
  get_windows: 'List open normal browser windows with optional populated tabs.',
  get_current_window: 'Get the current normal browser window and its metadata.',
  get_session:
    'Read persisted NavigationSession (currentWindowId, currentTabId, currentUrl, currentTitle, openTabs, history).',
  set_session: 'Update or append a visit entry to persisted NavigationSession in Storage.',
  delete_session: 'Reset and clear persisted NavigationSession in Storage.',
} as const;

export const NAVIGATION_TOOL_ANNOTATIONS = {
  navigate: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  search: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  go_back: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  go_forward: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  reload: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  open_tab: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  close_tab: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
  focus_tab: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  get_tabs: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
  get_active_tab: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
  capture_visible: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
  open_window: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  close_window: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
  focus_window: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  get_windows: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
  get_current_window: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
  get_session: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
  set_session: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  delete_session: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
} as const;

export const NAVIGATION_ENUMS = {
  NavigationToolName: NAVIGATION_TOOL_NAMES,
} as const;
