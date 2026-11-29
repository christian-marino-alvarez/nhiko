import { INTERACTION_PAGE_STORAGE_EVENTS } from '@nhiko/capability-interaction-page/constants';
import {
  DISPATCHER_ENUMS,
  DISPATCHER_PERSISTENCE_TOOLS,
  DISPATCHER_READ_ONLY_TOOLS,
  DISPATCHER_TOOL_NAMES,
} from '@nhiko/uca-dispatcher/constants';
import {
  NAVIGATION_INSPECTION_TOOL_NAMES,
} from '@nhiko/uca-navigation/constants';

export const BRAIN_UCA_ID = 'offscreen-brain';

export const BRAIN_DEFAULT_LANGUAGE = 'es';

export const MAX_BRAIN_TURN_QUEUE = 4;

export const MAX_BRAIN_RECENT_DIALOGS = 8;

export const MAX_BRAIN_ACTIONS_PER_TURN = 3;

export const BRAIN_NOOP_TOOL_NAME = 'none';

export const BRAIN_EVALUATE_TURN_PURPOSE = 'evaluate_user_turn';

export const BRAIN_PAGE_LOAD_SUMMARY_PURPOSE = 'page_loaded_summary';

export const BRAIN_VISUAL_ANALYSIS_PURPOSE = 'visual_analysis';

export const BRAIN_REASONING_PURPOSE = 'reasoning_analysis';

export const BRAIN_PHOTO_PATH_SUFFIX_PATTERN =
  /\/(?:fotos?|imagenes?|photos?|images?|multimedia|galeria|gallery)\/\d+\/?$/i;

export const SignalType = {
  TURN: 'brain.turn',
  CANCEL: 'brain.cancel',
  SET_SYNC: 'brain.set-sync',
  GET_SESSION: 'brain.get-session',

  COMPLETED: 'brain.completed',
  PAGE_CHANGED: 'brain.page-changed',
  SESSION_UPDATED: 'brain.session-updated',
  SYNC_UPDATED: 'brain.sync-updated',
  CANCELLED: 'brain.cancelled',
  FAILED: 'brain.failed',
} as const;

export const DataType = {
  TURN_PAYLOAD: 'brain.turn.payload',
  CANCEL_PAYLOAD: 'brain.cancel.payload',
  SET_SYNC_PAYLOAD: 'brain.set-sync.payload',
  GET_SESSION_PAYLOAD: 'brain.get-session.payload',

  COMPLETED_RESULT: 'brain.completed.result',
  PAGE_CHANGED_RESULT: 'brain.page-changed.result',
  SESSION_UPDATED_RESULT: 'brain.session-updated.result',
  SYNC_UPDATED_RESULT: 'brain.sync-updated.result',
  CANCELLED_RESULT: 'brain.cancelled.result',
  FAILED_RESULT: 'brain.failed.result',
} as const;

export const BRAIN_STORAGE_EVENTS = {
  ASSISTANT_LISTEN: 'assistant.listen',
  USER_DATA_SNAPSHOT: 'user-data.snapshot',
  INTERACTION_PAGE_MAP: INTERACTION_PAGE_STORAGE_EVENTS.MAP,
} as const;

export const BRAIN_NAVIGATION_TOOL_NAMES = [
  'get_tabs',
  'get_active_tab',
  'get_windows',
  'get_current_window',
  'get_navigation_history',
  'capture_screen',
  'search',
  'navigate',
  'open_tab',
  'close_tab',
  'focus_tab',
  'back',
  'forward',
  'reload',
  'duplicate_tab',
  'group_tabs',
  'open_window',
  'focus_window',
  'close_window',
] as const;

export const BRAIN_INITIAL_NAVIGATION_TOOL_NAMES = [
  'search',
  'navigate',
  'open_tab',
  'get_tabs',
  'get_navigation_history',
] as const;

export const BRAIN_FOLLOWUP_NAVIGATION_TOOL_NAMES = [
  'search',
  'navigate',
  'open_tab',
] as const;

export const BRAIN_FOLLOWUP_PORTAL_TOOL_NAMES = [
  'page_click',
  'page_fill_field',
  'page_select_dropdown',
  'back',
  'search',
  'navigate',
] as const;

export const BRAIN_ACTIVE_NAVIGATION_TOOL_NAMES = [
  'search',
  'navigate',
  'open_tab',
  'capture_screen',
  'back',
  'reload',
  'focus_tab',
  'close_tab',
  'get_tabs',
  'get_navigation_history',
] as const;

export const BRAIN_SERP_PAGE_TOOL_NAMES = [
  'page_click',
  'page_read_text',
  'page_list_links',
  'page_scroll',
] as const;

export const BRAIN_ACTIVE_PAGE_TOOL_NAMES = [
  'page_click',
  'page_read_text',
  'page_list_links',
  'page_scroll',
  'page_select_dropdown',
  'page_fill_field',
  'page_fill_form',
  'page_list_form_items',
] as const;

export const BRAIN_PAGE_CLICK_ASSISTED_WINDOW_MS = 6000;

export const BRAIN_DISPATCHER_TOOL_NAMES = DISPATCHER_TOOL_NAMES;

export const BRAIN_READ_ANALYSIS_TOOLS = [
  ...DISPATCHER_READ_ONLY_TOOLS,
  ...NAVIGATION_INSPECTION_TOOL_NAMES,
] as const;

export const BRAIN_PERSISTENCE_TOOLS = DISPATCHER_PERSISTENCE_TOOLS;

export const BRAIN_ENUMS = {
  ...DISPATCHER_ENUMS,
} as const;

export const DEFAULT_BRAIN_BODY = {
  language: BRAIN_DEFAULT_LANGUAGE,
  llmSessionReady: false,
  autoSummarizeEnabled: false,
  llmMode: 'idle' as const,
  cancelledTurnPersistenceOnly: false,
  latestRequirements: null,
  lastAssistantSpeech: null,
  lastUserMessage: null,
  recentDialogs: [],
  navigationSession: null,
  pageMap: null,
  pendingAutoPageMap: null,
  lastAutoSummarizedPageKey: null,
  lastPageClickAt: null,
  lastPageClickLabel: null,
  activeTurn: null,
  pendingTurnQueue: [],
  activeAction: null,
  pendingActions: [],
  pendingAnalysisContext: null,
  pendingLlmInferPayload: null,
  llmConfigureEventId: 0,
  llmInferEventId: 0,
  llmCancelEventId: 0,
  pendingDispatcherExecutePayload: null,
  dispatcherExecuteEventId: 0,
  pendingDispatcherCancelPayload: null,
  dispatcherCancelEventId: 0,
  pendingNavigationExecutePayload: null,
  navigationExecuteEventId: 0,
  pendingNavigationCancelPayload: null,
  navigationCancelEventId: 0,
  pendingNavigationSetSyncPayload: null,
  navigationSetSyncEventId: 0,
  navigationGetSessionEventId: 0,
  pendingCompletedResult: null,
  completedEventId: 0,
  pendingPageChangedResult: null,
  pageChangedEventId: 0,
  pendingSessionUpdatedResult: null,
  sessionUpdatedEventId: 0,
  pendingSyncUpdatedResult: null,
  syncUpdatedEventId: 0,
  pendingCancelledResult: null,
  cancelledEventId: 0,
  pendingFailedResult: null,
  failedEventId: 0,
} as const;
