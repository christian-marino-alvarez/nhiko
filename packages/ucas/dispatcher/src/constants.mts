export const __ID__ = 'offscreen-dispatcher';

export const AIM =
  'Infer WebMCP tool calls from purpose, context, workflow state, and state tools, dispatch them to domain UCAs, and return execution results or errors to Assistant';

export const SignalType = {
  DISPATCH: 'dispatcher.dispatch',
  CANCEL: 'dispatcher.cancel',
  COMPLETED: 'dispatcher.completed',
  FAILED: 'dispatcher.failed',
  PAGE_CHANGED: 'dispatcher.page-changed',
} as const;

export const DataType = {
  BODY: 'dispatcher.body',
  DISPATCH_PAYLOAD: 'dispatcher.dispatch.payload',
  CANCEL_PAYLOAD: 'dispatcher.cancel.payload',
  COMPLETED_RESULT: 'dispatcher.completed.result',
  FAILED_RESULT: 'dispatcher.failed.result',
  PAGE_CHANGED_RESULT: 'dispatcher.page-changed.result',
} as const;

export const DOMAIN_STORAGE_EVENTS = {
  USER_DATA_CALL: 'user-data.call',
  USER_DATA_RESULT: 'user-data.result',
  USER_DATA_ERROR: 'user-data.error',
  NAVIGATION_CALL: 'navigation.call',
  NAVIGATION_CHANGED: 'navigation.changed',
  NAVIGATION_SESSION: 'navigation.session',
  NAVIGATION_TABS: 'navigation.tabs',
  NAVIGATION_HISTORY: 'navigation.history',
  NAVIGATION_ERROR: 'navigation.error',
  PAGE_INTERACTION_CALL: 'page-interaction.call',
  PAGE_INTERACTION_RESULT: 'page-interaction.result',
  PAGE_INTERACTION_CATALOG: 'page-interaction.catalog',
  PAGE_INTERACTION_ERROR: 'page-interaction.error',
  DOM_CHANGED: 'dom.changed',
} as const;

export const DISPATCHER_SYSTEM_INSTRUCTION =
  'You are a deterministic WebMCP tool call builder. Given PURPOSE, WORKFLOW_STATE, CONTEXT, and AVAILABLE_TOOLS, select the single most appropriate tool from AVAILABLE_TOOLS and construct valid JSON arguments strictly matching its inputSchema. Never invent URLs or unsupported parameters.';

export const PAGE_NAVIGATION_TOOL_NAMES = [
  'search',
  'navigate',
  'open_tab',
  'back',
  'forward',
  'reload',
  'focus',
] as const;

export const DEFAULT_DISPATCHER_BODY = {
  llmSessionReady: false,
  llmSessionCreationId: 0,
  llmInferEventId: 0,
  pendingLlmInferPayload: null,
  activeDispatch: null,
  activeToolCall: null,
  awaitingPageInspectForNav: null,
  lastHandledNavSignature: '',
  storeDispatchEventId: 0,
  pendingStoreDispatch: null,
  completedEventId: 0,
  pendingCompletedResult: null,
  failedEventId: 0,
  pendingFailedResult: null,
  pageChangedEventId: 0,
  pendingPageChangedResult: null,
} as const;
