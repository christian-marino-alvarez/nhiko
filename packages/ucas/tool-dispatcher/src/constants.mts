import { INTERACTION_PAGE_STORAGE_EVENTS } from '@nhiko/capability-interaction-page/constants';
import { SIDE_PANEL_STORAGE_EVENTS } from '@nhiko/capability-side-panel/constants';
import { NAVIGATION_STORAGE_EVENTS } from '@nhiko/uca-navigation/constants';
import { USER_DATA_STORAGE_EVENTS } from '@nhiko/uca-user-data/constants';

export const TOOL_DISPATCHER_UCA_ID = 'offscreen-tool-dispatcher';

export const TOOL_DISPATCHER_AIM =
  'Deterministic 0-LLM cross-context tool registry, TaskPlanner orchestrator, confirmation coordinator, FIFO execution dispatcher, and NavigationSession bridge.';

export const TOOL_DISPATCHER_DEFAULT_LANGUAGE = 'es';
export const TOOL_DISPATCHER_MAX_FLOW_STEPS = 12;
export const TOOL_DISPATCHER_CONFIRMATION_TITLE_MAX_WORDS = 5;
export const TOOL_DISPATCHER_CONFIRMATION_TITLE_MAX_CHARS = 36;
export const TOOL_DISPATCHER_CONFIRMATION_SUMMARY_MAX_CHARS = 140;
export const TOOL_DISPATCHER_SERP_SITE_ACCESS_TOOLS = ['page.click_at', 'navigate', 'open_tab'] as const;
export const TOOL_DISPATCHER_PAGE_INTERACTION_TOOLS = [
  'page.click_at',
  'page.drag_drop',
  'page.press_key',
] as const;
export const TOOL_DISPATCHER_CROSS_ORIGIN_NAV_TOOLS = ['navigate', 'open_tab'] as const;
export const TOOL_DISPATCHER_SERP_QUERY_PARAMS = ['q', 'query', 'p', 'text', 'wd'] as const;
export const TOOL_DISPATCHER_MAX_KNOWN_SEARCH_ORIGINS = 4;
export const TOOL_DISPATCHER_SITE_PERMISSIONS_STORAGE_KEY = 'nhiko:site-permissions';
export const TOOL_DISPATCHER_PERMISSION_CATEGORIES = [
  'site_access',
  'page_interaction',
  'filters',
  'form_fill',
  'form_submit',
] as const;
export const TOOL_DISPATCHER_REMEMBERABLE_CATEGORIES = [
  'site_access',
  'page_interaction',
  'filters',
  'form_fill',
] as const;
export const TOOL_DISPATCHER_DEFAULT_ACTION_CATEGORIES = [
  'filter',
  'form_fill',
  'form_submit',
  'navigation',
] as const;

export const TOOL_DISPATCHER_CONFIRMATION_VOICE_PREFIX_BY_LANGUAGE: Readonly<Record<string, string>> = {
  es: 'Confirmo',
  en: 'Confirm',
  fr: 'Je confirme',
  de: 'Ich bestätige',
  ja: '確認します',
};

export const TOOL_DISPATCHER_CONFIRMATION_REMEMBER_SUFFIX_BY_LANGUAGE: Readonly<
  Record<string, string>
> = {
  es: 'siempre',
  en: 'always',
  fr: 'toujours',
  de: 'immer',
  ja: '毎回',
};

export const SignalType = {
  DISPATCH_TASK: 'tool-dispatcher.dispatch-task',
  ENQUEUE_TOOL: 'tool-dispatcher.enqueue-tool',
  SEAL_TASK: 'tool-dispatcher.seal-task',
  CONFIRMATION_DECISION: 'tool-dispatcher.confirmation-decision',
  CANCEL: 'tool-dispatcher.cancel',
  REFRESH_TOOLS: 'tool-dispatcher.refresh-tools',
  CAPTURE_VISIBLE: 'tool-dispatcher.capture-visible',

  TOOLS_UPDATED: 'tool-dispatcher.tools-updated',
  TASK_COMPLETED: 'tool-dispatcher.task-completed',
  TASK_CANCELLED: 'tool-dispatcher.task-cancelled',
  CONFIRMATION_REQUIRED: 'tool-dispatcher.confirmation-required',
  CONFIRMATION_RESOLVED: 'tool-dispatcher.confirmation-resolved',
  VISUAL_CAPTURED: 'tool-dispatcher.visual-captured',
  VISUAL_CAPTURE_FAILED: 'tool-dispatcher.visual-capture-failed',
  PAGE_CHANGED: 'tool-dispatcher.page-changed',
  PAGE_EVENT: 'tool-dispatcher.page-event',
  SESSION_UPDATED: 'tool-dispatcher.session-updated',
  FAILED: 'tool-dispatcher.failed',
} as const;

export const DataType = {
  DISPATCH_TASK_PAYLOAD: 'tool-dispatcher.dispatch-task.payload',
  ENQUEUE_TOOL_PAYLOAD: 'tool-dispatcher.enqueue-tool.payload',
  SEAL_TASK_PAYLOAD: 'tool-dispatcher.seal-task.payload',
  CONFIRMATION_DECISION_PAYLOAD: 'tool-dispatcher.confirmation-decision.payload',
  CANCEL_PAYLOAD: 'tool-dispatcher.cancel.payload',
  REFRESH_TOOLS_PAYLOAD: 'tool-dispatcher.refresh-tools.payload',
  CAPTURE_VISIBLE_PAYLOAD: 'tool-dispatcher.capture-visible.payload',

  TOOLS_UPDATED_RESULT: 'tool-dispatcher.tools-updated.result',
  TASK_COMPLETED_RESULT: 'tool-dispatcher.task-completed.result',
  TASK_CANCELLED_RESULT: 'tool-dispatcher.task-cancelled.result',
  CONFIRMATION_REQUIRED_RESULT: 'tool-dispatcher.confirmation-required.result',
  CONFIRMATION_RESOLVED_RESULT: 'tool-dispatcher.confirmation-resolved.result',
  VISUAL_CAPTURED_RESULT: 'tool-dispatcher.visual-captured.result',
  VISUAL_CAPTURE_FAILED_RESULT: 'tool-dispatcher.visual-capture-failed.result',
  PAGE_CHANGED_RESULT: 'tool-dispatcher.page-changed.result',
  PAGE_EVENT_RESULT: 'tool-dispatcher.page-event.result',
  SESSION_UPDATED_RESULT: 'tool-dispatcher.session-updated.result',
  FAILED_RESULT: 'tool-dispatcher.failed.result',
} as const;

export const TOOL_DISPATCHER_STORAGE_EVENTS = {
  NAVIGATION_TOOLS: NAVIGATION_STORAGE_EVENTS.TOOLS,
  USER_DATA_TOOLS: USER_DATA_STORAGE_EVENTS.TOOLS,
  INTERACTION_PAGE_TOOLS: INTERACTION_PAGE_STORAGE_EVENTS.TOOLS,
  SIDE_PANEL_TOOLS: SIDE_PANEL_STORAGE_EVENTS.TOOLS,
  USER_DATA_CALL: USER_DATA_STORAGE_EVENTS.USER_DATA_CALL,
  USER_DATA_RESULT: USER_DATA_STORAGE_EVENTS.USER_DATA_RESULT,
  USER_DATA_EVENT: USER_DATA_STORAGE_EVENTS.EVENT,
  USER_DATA_ERROR: USER_DATA_STORAGE_EVENTS.USER_DATA_ERROR,
  INTERACTION_PAGE_CALL: INTERACTION_PAGE_STORAGE_EVENTS.CALL,
  INTERACTION_PAGE_RESULT: INTERACTION_PAGE_STORAGE_EVENTS.RESULT,
  INTERACTION_PAGE_EVENT: INTERACTION_PAGE_STORAGE_EVENTS.EVENT,
  INTERACTION_PAGE_ERROR: INTERACTION_PAGE_STORAGE_EVENTS.ERROR,
  INSPECT_VIEWPORT: INTERACTION_PAGE_STORAGE_EVENTS.INSPECT_VIEWPORT,
  VIEWPORT_INSPECTED: INTERACTION_PAGE_STORAGE_EVENTS.VIEWPORT_INSPECTED,
  SIDE_PANEL_CALL: SIDE_PANEL_STORAGE_EVENTS.CALL,
  SIDE_PANEL_RESULT: SIDE_PANEL_STORAGE_EVENTS.RESULT,
  SIDE_PANEL_ERROR: SIDE_PANEL_STORAGE_EVENTS.ERROR,
  CONFIRMATION_REQUIRED: 'brain.confirmation-required',
  CONFIRMATION_RESPONSE: 'brain.confirmation-response',
} as const;

export const TOOL_DISPATCHER_DOMAIN_TOOL_EVENTS = [
  TOOL_DISPATCHER_STORAGE_EVENTS.NAVIGATION_TOOLS,
  TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_TOOLS,
  TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_TOOLS,
  TOOL_DISPATCHER_STORAGE_EVENTS.SIDE_PANEL_TOOLS,
] as const;

export const TOOL_DISPATCHER_DOMAIN_CALL_EVENT_MAP = {
  'user-data': TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL,
  'interaction-page': TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL,
  'side-panel': TOOL_DISPATCHER_STORAGE_EVENTS.SIDE_PANEL_CALL,
} as const;
