import type { z } from 'zod';
import type {
  navigateInputSchema,
  getCurrentInputSchema,
  backInputSchema,
  nextInputSchema,
  searchInputSchema,
  openInputSchema,
  closeInputSchema,
  snapshotInputSchema,
  reloadInputSchema,
  scrollInputSchema,
  instructInputSchema,
  navigationStatusSchema,
  navigationStateSchema,
  navigationSnapshotResultSchema,
  navigationInstructionResultSchema,
  navigationErrorSchema,
  navigationSessionSchema,
  NavigationSession,
  NavigationGeolocation,
  focusInputSchema,
  getTabsInputSchema,
  getWindowsInputSchema,
  openWindowInputSchema,
  navigationWindowInfoSchema,
  NavigationWindowInfo,
  NavigationToolDefinition,
  NavigationActionDefinition,
  navigationOpenTabSchema,
  NavigationOpenTab,
  navigationWindowsResultSchema,
} from './schema.mts';

export enum SignalType {
  NAVIGATE = 'navigation.navigate',
  GET_CURRENT = 'navigation.get-current',
  BACK = 'navigation.back',
  NEXT = 'navigation.next',
  SEARCH = 'navigation.search',
  OPEN = 'navigation.open',
  CLOSE = 'navigation.close',
  SNAPSHOT = 'navigation.snapshot',
  RELOAD = 'navigation.reload',
  SCROLL = 'navigation.scroll',
  FOCUS = 'navigation.focus',
  OPEN_WINDOW = 'navigation.open-window',
  GET_TABS = 'navigation.get-tabs',
  GET_WINDOWS = 'navigation.get-windows',
  INSTRUCT = 'navigation.instruct',

  NAVIGATED = 'navigation.navigated',
  CURRENT = 'navigation.current',
  LOADED = 'navigation.loaded',
  SNAPSHOT_RESULT = 'navigation.snapshot-result',
  CLOSED = 'navigation.closed',
  SESSION = 'navigation.session',
  FOCUSED = 'navigation.focused',
  WINDOW_OPENED = 'navigation.window-opened',
  TABS = 'navigation.tabs',
  WINDOWS = 'navigation.windows',
  INSTRUCTION_RESULT = 'navigation.instruction-result',
  ERROR = 'navigation.error',
}

export enum DataType {
  NAVIGATE = 'navigation.navigate.request',
  GET_CURRENT = 'navigation.get-current.request',
  BACK = 'navigation.back.request',
  NEXT = 'navigation.next.request',
  SEARCH = 'navigation.search.request',
  OPEN = 'navigation.open.request',
  CLOSE = 'navigation.close.request',
  SNAPSHOT = 'navigation.snapshot.request',
  RELOAD = 'navigation.reload.request',
  SCROLL = 'navigation.scroll.request',
  FOCUS = 'navigation.focus.request',
  OPEN_WINDOW = 'navigation.open-window.request',
  GET_TABS = 'navigation.get-tabs.request',
  GET_WINDOWS = 'navigation.get-windows.request',
  INSTRUCT = 'navigation.instruct.request',

  NAVIGATED = 'navigation.navigated.result',
  CURRENT = 'navigation.current.result',
  LOADED = 'navigation.loaded.result',
  SNAPSHOT_RESULT = 'navigation.snapshot-result.result',
  CLOSED = 'navigation.closed.result',
  SESSION = 'navigation.session.result',
  FOCUSED = 'navigation.focused.result',
  WINDOW_OPENED = 'navigation.window-opened.result',
  TABS = 'navigation.tabs.result',
  WINDOWS = 'navigation.windows.result',
  INSTRUCTION_RESULT = 'navigation.instruction-result.result',
  ERROR = 'navigation.error.result',
}

export type NavigateInput = z.infer<typeof navigateInputSchema>;
export type GetCurrentInput = z.infer<typeof getCurrentInputSchema>;
export type BackInput = z.infer<typeof backInputSchema>;
export type NextInput = z.infer<typeof nextInputSchema>;
export type SearchInput = z.infer<typeof searchInputSchema>;
export type OpenInput = z.infer<typeof openInputSchema>;
export type CloseInput = z.infer<typeof closeInputSchema>;
export type SnapshotInput = z.infer<typeof snapshotInputSchema>;
export type ReloadInput = z.infer<typeof reloadInputSchema>;
export type ScrollInput = z.infer<typeof scrollInputSchema>;
export type FocusInput = z.infer<typeof focusInputSchema>;
export type OpenWindowInput = z.infer<typeof openWindowInputSchema>;
export type GetTabsInput = z.infer<typeof getTabsInputSchema>;
export type GetWindowsInput = z.infer<typeof getWindowsInputSchema>;
export type InstructInput = z.infer<typeof instructInputSchema>;
export type NavigationStatus = z.infer<typeof navigationStatusSchema>;
export type NavigationState = z.infer<typeof navigationStateSchema>;
export type NavigationSnapshotResult = z.infer<typeof navigationSnapshotResultSchema>;
export type NavigationInstructionResult = z.infer<typeof navigationInstructionResultSchema>;
export type NavigationError = z.infer<typeof navigationErrorSchema>;
export type NavigationWindowsResult = z.infer<typeof navigationWindowsResultSchema>;

export interface NavigationBody {
  currentUrl: string;
  title: string;
  tabId?: number;
  windowId?: number;
  status: NavigationStatus;
  history: string[];
  historyIndex: number;
  searchEngine: string;
  lastSnapshot?: NavigationSnapshotResult;
  geolocation?: NavigationGeolocation;
  managedWindows?: NavigationWindowInfo[];
  openTabs?: NavigationOpenTab[];
  isExploring?: boolean;
  nhikoTabId?: number;
  nhikoWindowId?: number;
  lastSyncedSessionKey?: string;
}

export type { NavigationSession, NavigationGeolocation, NavigationWindowInfo, NavigationOpenTab };

