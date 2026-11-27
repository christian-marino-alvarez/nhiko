import {
  INTERACTION_PAGE_READ_ONLY_TOOLS,
  INTERACTION_PAGE_SCROLL_BEHAVIORS,
  INTERACTION_PAGE_SCROLL_DIRECTIONS,
  INTERACTION_PAGE_STORAGE_EVENTS,
  INTERACTION_PAGE_TOOL_NAMES,
} from '@nhiko/capability-interaction-page/constants';
import { USER_DATA_TOOL_NAMES } from '@nhiko/uca-user-data/constants';

export const DISPATCHER_UCA_ID = 'offscreen-dispatcher';

export const DISPATCHER_DEFAULT_LANGUAGE = 'es';

export const MAX_DISPATCHER_QUEUE = 4;

export const SignalType = {
  DISPATCH: 'dispatcher.dispatch',
  CANCEL: 'dispatcher.cancel',
  COMPLETED: 'dispatcher.completed',
  FAILED: 'dispatcher.failed',
} as const;

export const DataType = {
  DISPATCH_PAYLOAD: 'dispatcher.dispatch.payload',
  CANCEL_PAYLOAD: 'dispatcher.cancel.payload',
  COMPLETED_RESULT: 'dispatcher.completed.result',
  FAILED_RESULT: 'dispatcher.failed.result',
} as const;

export const DISPATCHER_STORAGE_EVENTS = {
  USER_TURN: 'dispatcher.user-turn',
  ASSISTANT_LISTEN: 'assistant.listen',
  USER_DATA_SNAPSHOT: 'user-data.snapshot',
  USER_DATA_CALL: 'user-data.call',
  USER_DATA_RESULT: 'user-data.result',
  USER_DATA_ERROR: 'user-data.error',
  INTERACTION_PAGE_CALL: INTERACTION_PAGE_STORAGE_EVENTS.CALL,
  INTERACTION_PAGE_RESULT: INTERACTION_PAGE_STORAGE_EVENTS.RESULT,
  INTERACTION_PAGE_ERROR: INTERACTION_PAGE_STORAGE_EVENTS.ERROR,
  INTERACTION_PAGE_MAP: INTERACTION_PAGE_STORAGE_EVENTS.MAP,
} as const;

export const DISPATCHER_USER_DATA_TOOL_NAMES = USER_DATA_TOOL_NAMES;

export const DISPATCHER_INTERACTION_PAGE_TOOL_NAMES = INTERACTION_PAGE_TOOL_NAMES;

export const DISPATCHER_TOOL_NAMES = [
  ...USER_DATA_TOOL_NAMES,
  ...INTERACTION_PAGE_TOOL_NAMES,
] as const;

export const DISPATCHER_ZERO_ARG_FAST_PATH_TOOLS = [
  'get_requirements',
  'build_user_report',
] as const;

export const DISPATCHER_PAGE_FAST_PATH_TOOLS = INTERACTION_PAGE_READ_ONLY_TOOLS;

export const DISPATCHER_QUERY_FAST_PATH_TOOLS = [
  'query_advisor_knowledge',
  'query_properties',
  'query_appointments',
  'query_favorite_pages',
] as const;

export const DISPATCHER_PERSISTENCE_TOOLS = [
  'save_requirements',
  'save_user_data',
  'save_property',
  'save_appointment',
  'save_favorite_page',
  'save_advisor_knowledge',
] as const;

export const DISPATCHER_NOOP_TOOL_NAME = 'none';

export const DISPATCHER_EVALUATE_TURN_PURPOSE = 'evaluate_user_turn';

export const DISPATCHER_PAGE_LOAD_SUMMARY_PURPOSE = 'page_loaded_summary';

export const DISPATCHER_ENUMS = {
  DispatcherToolName: DISPATCHER_TOOL_NAMES,
  OperationType: ['buy', 'rent', 'new_build', 'investment'],
  BuildingType: ['new_build', 'resale', 'indifferent'],
  PropertyStatus: ['seen', 'favorite', 'comparing', 'visited', 'discarded', 'all'],
  AppointmentStatus: ['scheduled', 'completed', 'cancelled', 'all'],
  FavoritePageCategory: ['portal', 'search', 'listing', 'guide', 'other'],
  ScrollDirection: INTERACTION_PAGE_SCROLL_DIRECTIONS,
  ScrollBehavior: INTERACTION_PAGE_SCROLL_BEHAVIORS,
} as const;

export const DISPATCHER_PAGE_SUMMARY_TOOLS = ['page_read_text', 'page_list_links'] as const;

export const DISPATCHER_PAGE_SUMMARY_MAX_TOKENS = 260;

export const DISPATCHER_PAGE_SUMMARY_SYSTEM_INSTRUCTION =
  'Return ONLY a valid JSON object matching { "spoken": string, "facts": string } in the requested language, with zero markdown or URLs. Rules for "spoken": write 2 to 3 short, natural conversational sentences (max 55 words, 10 to 18 words per sentence) designed for live voice synthesis in first person singular and informal second-person address (never formal register). Prioritize ONLY the 2 or 3 visible results in visibleText that best match userRequirements (discard off-target sizes, bedroom counts, or unrelated listings). Use warm spoken verbs instead of stiff written real-estate jargon, round prices naturally on search result lists (keep exact prices only on single property detail pages), keep every number strictly in the requested language with zero code-switching, never stack more than 3 names or figures, include zero brackets, placeholders, symbols, abbreviations, or repeated clauses, connect smoothly from lastAssistantSpeech when present, and end with one brief helpful next-step question. Rules for "facts": write one ultra-compact factual line (max 240 chars, digits allowed, zero URLs) capturing the key visible portals, promotions, prices, sizes, and bedrooms for follow-up context.';

export const DEFAULT_DISPATCHER_BODY = {
  llmSessionReady: false,
  autoSummarizeEnabled: false,
  latestRequirements: null,
  lastAssistantSpeech: null,
  lastUserMessage: null,
  pageMap: null,
  pendingAutoPageMap: null,
  lastAutoSummarizedPageKey: null,
  activeDispatch: null,
  activeToolCall: null,
  pendingPageSummaryResult: null,
  pendingDispatchQueue: [],
  pendingLlmInferPayload: null,
  llmConfigureEventId: 0,
  llmInferEventId: 0,
  llmCancelEventId: 0,
  pendingStoreDispatch: null,
  storeDispatchEventId: 0,
  pendingCompletedResult: null,
  completedEventId: 0,
  pendingFailedResult: null,
  failedEventId: 0,
} as const;
