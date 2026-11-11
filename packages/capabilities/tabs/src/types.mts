import type { z } from 'zod';
import type {
  openTabSchema,
  navigateTabSchema,
  getCurrentTabSchema,
  goBackTabSchema,
  goForwardTabSchema,
  reloadTabSchema,
  closeTabSchema,
  captureTabSchema,
  extractDomSchema,
  scrollTabSchema,
  tabInfoSchema,
  tabCapturedSchema,
  tabDomExtractedSchema,
  tabClosedSchema,
  errorSchema,
  focusTabSchema,
  openWindowSchema,
  windowInfoSchema,
  tabFocusedSchema,
  queryTabSchema,
  tabsQueriedSchema,
  queryWindowsSchema,
  windowsQueriedSchema,
  BrowserWindowDetail,
} from './schema.mts';

export enum SignalType {
  OPEN = 'tabs.open',
  NAVIGATE = 'tabs.navigate',
  GET_CURRENT = 'tabs.get-current',
  GO_BACK = 'tabs.go-back',
  GO_FORWARD = 'tabs.go-forward',
  RELOAD = 'tabs.reload',
  CLOSE = 'tabs.close',
  CAPTURE = 'tabs.capture',
  EXTRACT_DOM = 'tabs.extract-dom',
  SCROLL = 'tabs.scroll',
  FOCUS = 'tabs.focus',
  OPEN_WINDOW = 'tabs.open-window',
  QUERY = 'tabs.query',
  QUERY_WINDOWS = 'tabs.query-windows',

  OPENED = 'tabs.opened',
  NAVIGATED = 'tabs.navigated',
  CURRENT = 'tabs.current',
  UPDATED = 'tabs.updated',
  CLOSED = 'tabs.closed',
  CAPTURED = 'tabs.captured',
  DOM_EXTRACTED = 'tabs.dom-extracted',
  SCROLLED = 'tabs.scrolled',
  FOCUSED = 'tabs.focused',
  WINDOW_OPENED = 'tabs.window-opened',
  QUERIED = 'tabs.queried',
  WINDOWS_QUERIED = 'tabs.windows-queried',
  ERROR = 'tabs.error',
}

export enum DataType {
  OPEN = 'tabs.open.request',
  NAVIGATE = 'tabs.navigate.request',
  GET_CURRENT = 'tabs.get-current.request',
  GO_BACK = 'tabs.go-back.request',
  GO_FORWARD = 'tabs.go-forward.request',
  RELOAD = 'tabs.reload.request',
  CLOSE = 'tabs.close.request',
  CAPTURE = 'tabs.capture.request',
  EXTRACT_DOM = 'tabs.extract-dom.request',
  SCROLL = 'tabs.scroll.request',
  FOCUS = 'tabs.focus.request',
  OPEN_WINDOW = 'tabs.open-window.request',
  QUERY = 'tabs.query.request',
  QUERY_WINDOWS = 'tabs.query-windows.request',

  OPENED = 'tabs.opened.result',
  NAVIGATED = 'tabs.navigated.result',
  CURRENT = 'tabs.current.result',
  UPDATED = 'tabs.updated.result',
  CLOSED = 'tabs.closed.result',
  CAPTURED = 'tabs.captured.result',
  DOM_EXTRACTED = 'tabs.dom-extracted.result',
  SCROLLED = 'tabs.scrolled.result',
  FOCUSED = 'tabs.focused.result',
  WINDOW_OPENED = 'tabs.window-opened.result',
  QUERIED = 'tabs.queried.result',
  WINDOWS_QUERIED = 'tabs.windows-queried.result',
  ERROR = 'tabs.error.result',
}

export type OpenTab = z.infer<typeof openTabSchema>;
export type NavigateTab = z.infer<typeof navigateTabSchema>;
export type GetCurrentTab = z.infer<typeof getCurrentTabSchema>;
export type TabInfo = z.infer<typeof tabInfoSchema>;
export type TabCaptured = z.infer<typeof tabCapturedSchema>;
export type TabDomExtracted = z.infer<typeof tabDomExtractedSchema>;
export type TabClosed = z.infer<typeof tabClosedSchema>;
export type TabsError = z.infer<typeof errorSchema>;
export type FocusTab = z.infer<typeof focusTabSchema>;
export type OpenWindow = z.infer<typeof openWindowSchema>;
export type WindowInfo = z.infer<typeof windowInfoSchema>;
export type TabFocused = z.infer<typeof tabFocusedSchema>;
export type QueryTab = z.infer<typeof queryTabSchema>;
export type TabsQueried = z.infer<typeof tabsQueriedSchema>;
export type { BrowserWindowDetail };

export interface Body {
  currentTab?: TabInfo;
  activeTabId?: number;
  activeWindowId?: number;
  managedWindows?: WindowInfo[];
  openTabs?: TabInfo[];
  windows?: BrowserWindowDetail[];
}

