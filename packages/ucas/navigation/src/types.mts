import { z } from 'zod';
import {
  navigationSessionStatusSchema,
  navigationPendingLoadSchema,
  navigationBodySchema,
  navigationHistoryEntrySchema,
  navigationTabSummarySchema,
  navigationSessionSchema,
  navigationChangedSchema,
  navigationGetDomSchema,
  navigationErrorSchema,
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
  navigationGetSessionSchema,
  navigationGetTabsSchema,
  navigationGetWindowsSchema,
  navigationGetHistorySchema,
  navigationClearHistorySchema,
  navigationNavigatedSchema,
  navigationLoadedSchema,
  navigationRecordedSchema,
  navigationTabsResultSchema,
  navigationHistorySchema,
  navigationHistoryClearedSchema,
  navigationOpenedSchema,
  navigationClosedSchema,
  navigationFocusedSchema,
  navigationReloadedSchema,
  navigationToolDefinitionSchema,
} from './schema.mts';

export const SignalType = {
  NAVIGATE: 'navigation.navigate',
  SEARCH: 'navigation.search',
  BACK: 'navigation.back',
  FORWARD: 'navigation.forward',
  RELOAD: 'navigation.reload',
  OPEN: 'navigation.open',
  CLOSE: 'navigation.close',
  FOCUS: 'navigation.focus',
  DUPLICATE: 'navigation.duplicate',
  MOVE: 'navigation.move',
  GROUP: 'navigation.group',
  UNGROUP: 'navigation.ungroup',
  DISCARD: 'navigation.discard',
  GET_SESSION: 'navigation.get-session',
  GET_DOM: 'navigation.get-dom',
  GET_TABS: 'navigation.get-tabs',
  GET_WINDOWS: 'navigation.get-windows',
  GET_HISTORY: 'navigation.get-history',
  CLEAR_HISTORY: 'navigation.clear-history',
  CALL: 'navigation.call',

  CHANGED: 'navigation.changed',
  NAVIGATED: 'navigation.navigated',
  LOADED: 'navigation.loaded',
  RECORDED: 'navigation.recorded',
  SESSION: 'navigation.session',
  TABS: 'navigation.tabs',
  HISTORY: 'navigation.history',
  HISTORY_CLEARED: 'navigation.history-cleared',
  OPENED: 'navigation.opened',
  CLOSED: 'navigation.closed',
  FOCUSED: 'navigation.focused',
  RELOADED: 'navigation.reloaded',
  ERROR: 'navigation.error',
} as const;

export type NavigationSignalType = (typeof SignalType)[keyof typeof SignalType];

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
  DUPLICATE_PAYLOAD: 'navigation.duplicate.payload',
  MOVE_PAYLOAD: 'navigation.move.payload',
  GROUP_PAYLOAD: 'navigation.group.payload',
  UNGROUP_PAYLOAD: 'navigation.ungroup.payload',
  DISCARD_PAYLOAD: 'navigation.discard.payload',
  GET_SESSION_PAYLOAD: 'navigation.get-session.payload',
  GET_DOM_PAYLOAD: 'navigation.get-dom.payload',
  GET_TABS_PAYLOAD: 'navigation.get-tabs.payload',
  GET_WINDOWS_PAYLOAD: 'navigation.get-windows.payload',
  GET_HISTORY_PAYLOAD: 'navigation.get-history.payload',
  CLEAR_HISTORY_PAYLOAD: 'navigation.clear-history.payload',
  CALL_PAYLOAD: 'navigation.call.payload',

  CHANGED_EVENT: 'navigation.changed.event',
  NAVIGATED_RESULT: 'navigation.navigated.result',
  LOADED_EVENT: 'navigation.loaded.event',
  LOADED_RESULT: 'navigation.loaded.result',
  RECORDED_EVENT: 'navigation.recorded.event',
  SESSION_SNAPSHOT: 'navigation.session.snapshot',
  SESSION_RESULT: 'navigation.session.result',
  TABS_RESULT: 'navigation.tabs.result',
  HISTORY_RESULT: 'navigation.history.result',
  HISTORY_CLEARED_RESULT: 'navigation.history-cleared.result',
  OPENED_RESULT: 'navigation.opened.result',
  CLOSED_RESULT: 'navigation.closed.result',
  FOCUSED_RESULT: 'navigation.focused.result',
  RELOADED_RESULT: 'navigation.reloaded.result',
  ERROR_EVENT: 'navigation.error.event',
} as const;

export type NavigationDataType = (typeof DataType)[keyof typeof DataType];

export type NavigationSessionStatus = z.infer<typeof navigationSessionStatusSchema>;
export type NavigationPendingLoad = z.infer<typeof navigationPendingLoadSchema>;
export type NavigationBody = z.infer<typeof navigationBodySchema>;
export type NavigationHistoryEntry = z.infer<typeof navigationHistoryEntrySchema>;
export type NavigationTabSummary = z.infer<typeof navigationTabSummarySchema>;
export type NavigationSession = z.infer<typeof navigationSessionSchema>;
export type NavigationChangedPayload = z.infer<typeof navigationChangedSchema>;
export type NavigationGetDomPayload = z.infer<typeof navigationGetDomSchema>;
export type NavigationError = z.infer<typeof navigationErrorSchema>;

export type NavigationNavigatePayload = z.infer<typeof navigationNavigateSchema>;
export type NavigationSearchPayload = z.infer<typeof navigationSearchSchema>;
export type NavigationBackPayload = z.infer<typeof navigationBackSchema>;
export type NavigationForwardPayload = z.infer<typeof navigationForwardSchema>;
export type NavigationReloadPayload = z.infer<typeof navigationReloadSchema>;
export type NavigationOpenPayload = z.infer<typeof navigationOpenSchema>;
export type NavigationClosePayload = z.infer<typeof navigationCloseSchema>;
export type NavigationFocusPayload = z.infer<typeof navigationFocusSchema>;
export type NavigationDuplicatePayload = z.infer<typeof navigationDuplicateSchema>;
export type NavigationMovePayload = z.infer<typeof navigationMoveSchema>;
export type NavigationGroupPayload = z.infer<typeof navigationGroupSchema>;
export type NavigationUngroupPayload = z.infer<typeof navigationUngroupSchema>;
export type NavigationDiscardPayload = z.infer<typeof navigationDiscardSchema>;
export type NavigationGetSessionPayload = z.infer<typeof navigationGetSessionSchema>;
export type NavigationGetTabsPayload = z.infer<typeof navigationGetTabsSchema>;
export type NavigationGetWindowsPayload = z.infer<typeof navigationGetWindowsSchema>;
export type NavigationGetHistoryPayload = z.infer<typeof navigationGetHistorySchema>;
export type NavigationClearHistoryPayload = z.infer<typeof navigationClearHistorySchema>;

export type NavigationNavigatedResult = z.infer<typeof navigationNavigatedSchema>;
export type NavigationLoadedEvent = z.infer<typeof navigationLoadedSchema>;
export type NavigationRecordedEvent = z.infer<typeof navigationRecordedSchema>;
export type NavigationTabsResult = z.infer<typeof navigationTabsResultSchema>;
export type NavigationHistoryPayload = z.infer<typeof navigationHistorySchema>;
export type NavigationHistoryClearedResult = z.infer<typeof navigationHistoryClearedSchema>;
export type NavigationOpenedResult = z.infer<typeof navigationOpenedSchema>;
export type NavigationClosedResult = z.infer<typeof navigationClosedSchema>;
export type NavigationFocusedResult = z.infer<typeof navigationFocusedSchema>;
export type NavigationReloadedResult = z.infer<typeof navigationReloadedSchema>;
export type NavigationToolDefinition = z.infer<typeof navigationToolDefinitionSchema>;
