import { INTERACTION_PAGE_STORAGE_EVENTS } from '@nhiko/capability-interaction-page/constants';
import { SIDE_PANEL_STORAGE_EVENTS } from '@nhiko/capability-side-panel/constants';
import { NAVIGATION_STORAGE_EVENTS } from '@nhiko/uca-navigation/constants';
import { USER_DATA_STORAGE_EVENTS } from '@nhiko/uca-user-data/constants';

export const BRAIN_UCA_ID = 'offscreen-brain';

export const BRAIN_DEFAULT_LANGUAGE = 'es';

export const MAX_BRAIN_TURN_QUEUE = 4;

export const MAX_BRAIN_RECENT_DIALOGS = 8;

export const BRAIN_MAX_FLOW_STEPS = 12;

export const BRAIN_MAX_PLAN_ROUNDS = 3;

export const BRAIN_SEQUENTIAL_VISUAL_STEP_DELAY_MS = 1_800;

export const BRAIN_VISUAL_PACED_TOOLS = ['page.click', 'page.scroll', 'page.press_key'] as const;

export const BRAIN_IDEMPOTENT_DEDUPE_TOOLS = ['navigate'] as const;

export const BRAIN_NOOP_TOOL_NAME = 'none';

export const BRAIN_EVALUATE_TURN_PURPOSE = 'evaluate_user_turn';

export const BRAIN_PAGE_LOAD_SUMMARY_PURPOSE = 'page_loaded_summary';

export const BRAIN_PAGE_SUMMARY_GOAL =
  'Summarize the newly loaded page for the user in sessionLanguage by prioritizing what is visually seen in the attached viewport screenshot and cross-checking it with the extracted DOM text to produce a corrected factual mix: describe prominent visible photos/interiors/exteriors or visual layouts alongside concrete named options, locations, titles, and prices relevant to the active requirements, and always preserve organic named entities from the extracted DOM data even when sponsored headers or search chrome occupy part of the visible viewport.';

export const BRAIN_ASSISTED_SCROLL_SUMMARY_GOAL =
  'The page or gallery view just changed as requested. Prioritize what is visually visible in the attached screenshot over repeated card/DOM text: describe the actual visible photograph or newly exposed visual content (room type, layout, finishes, light, exterior/interior details, or visual changes) combined with any new concrete facts not already in priorPageContext, without repeating already-mentioned listings or text.';

export const BRAIN_USER_SCROLL_SUMMARY_GOAL =
  'The user manually scrolled the page. Prioritize what is visually visible in the attached screenshot combined with newly exposed facts not already in priorPageContext, describing visible photos, interiors, or newly visible options concisely in sessionLanguage without repeating already-mentioned items.';

export const BRAIN_USER_SCROLL_MIN_INTERVAL_MS = 2_500;

export const BRAIN_MAX_PAGE_CONTEXT_CHARS = 1_500;

export const BRAIN_REASONING_PURPOSE = 'reasoning_analysis';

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
  NAVIGATION_TOOLS: NAVIGATION_STORAGE_EVENTS.TOOLS,
  USER_DATA_TOOLS: USER_DATA_STORAGE_EVENTS.TOOLS,
  INTERACTION_PAGE_TOOLS: INTERACTION_PAGE_STORAGE_EVENTS.TOOLS,
  SIDE_PANEL_TOOLS: SIDE_PANEL_STORAGE_EVENTS.TOOLS,
  USER_DATA_CALL: USER_DATA_STORAGE_EVENTS.USER_DATA_CALL,
  USER_DATA_RESULT: USER_DATA_STORAGE_EVENTS.USER_DATA_RESULT,
  USER_DATA_ERROR: USER_DATA_STORAGE_EVENTS.USER_DATA_ERROR,
  INTERACTION_PAGE_CALL: INTERACTION_PAGE_STORAGE_EVENTS.CALL,
  INTERACTION_PAGE_RESULT: INTERACTION_PAGE_STORAGE_EVENTS.RESULT,
  INTERACTION_PAGE_ERROR: INTERACTION_PAGE_STORAGE_EVENTS.ERROR,
  SIDE_PANEL_CALL: SIDE_PANEL_STORAGE_EVENTS.CALL,
  SIDE_PANEL_RESULT: SIDE_PANEL_STORAGE_EVENTS.RESULT,
  SIDE_PANEL_ERROR: SIDE_PANEL_STORAGE_EVENTS.ERROR,
} as const;

export const BRAIN_DOMAIN_TOOL_EVENTS = [
  BRAIN_STORAGE_EVENTS.NAVIGATION_TOOLS,
  BRAIN_STORAGE_EVENTS.USER_DATA_TOOLS,
  BRAIN_STORAGE_EVENTS.INTERACTION_PAGE_TOOLS,
  BRAIN_STORAGE_EVENTS.SIDE_PANEL_TOOLS,
] as const;

export const BRAIN_DOMAIN_CALL_EVENT_MAP = {
  'user-data': BRAIN_STORAGE_EVENTS.USER_DATA_CALL,
  'interaction-page': BRAIN_STORAGE_EVENTS.INTERACTION_PAGE_CALL,
  'side-panel': BRAIN_STORAGE_EVENTS.SIDE_PANEL_CALL,
} as const;

export const BRAIN_NOOP_TOOL_DESC =
  'MUST be selected ONLY when userMessage makes no action/search/persistence request AND assistantSpeech made no concrete action commitment (an unconfirmed offer or question awaiting user reply is NOT a commitment; never return "none" after assistantSpeech promised to execute an immediate browser action, scroll, search, or inspection).';

export const BRAIN_PLAN_RULES = {
  ROLE: 'Cognitive execution planner (Sistema 2) converting user turns and conversation context into minimal ordered tool sequences.',
  OBJECTIVE:
    'Analyze [BRAIN_REQUEST] and invoke authorized native TOOLS functionDeclarations (or literal "none" with {}).',
  INPUTS:
    'Read userMessage, assistantSpeech, previousAssistantQuestion, activePageTitle, requirements, navigationSession, activePageContext, and recentDialogs.',
  EXECUTION_MODEL:
    'Build minimal ordered sequences up to 12 calls per turn whenever userMessage requests an action or criteria update or assistantSpeech commits to executing an immediate action (never treat an unconfirmed offer or question asking whether the user wants to search or navigate as an action commitment; account for phonetic voice/STT typos). When the user states or refines search criteria without naming an explicit URL while either no http(s) page is open OR the active page is a search-engine results page (without portal filter controls): you MUST include BOTH save_user_data (collection "requirements", canonical English keys/enums, free-text values in sessionLanguage) AND search in the SAME turn (disposition "NEW_TAB" if no http(s) page is open yet; "CURRENT_TAB" when an http(s) tab is already open unless the user asks for a new tab). Compose search queries strictly from the user active criteria and current intent; never carry over names of previously seen providers, brands, or listings into a new or broadened search unless explicitly requested by the user, and NEVER repeat search with a query already loaded in navigationSession.currentUrl when the user asks to open or inspect a visible result—use page.click instead. Only skip search when already inside a destination site or portal where on-page links or controls handle the request directly, or when opening a visible search result via page.click (use page.read_list/page.read_form before page.fill/page.select, page.press_key for media galleries/overlays, page when the user asks to inspect what is currently visible on screen, page.scroll only when the user asks to scroll). When focusing or managing tabs, if navigationSession.currentTabId or priorStepResults already provides the target tabId, call focus_tab directly and NEVER repeat an identical read-only call (such as get_tabs) already present in priorStepResults. Use open_tab or navigate only when the user names an explicit URL/site or when copying a URL verbatim from navigationSession or priorStepResults. When priorStepResults are present, either complete the remaining browser action or return "none" if the goal is already answered.',
  LIMITS:
    'Authorized native TOOLS only; never invent tool names, CSS selectors, or URLs; return "none" ONLY when userMessage makes no action/criteria request and assistantSpeech only poses an unconfirmed offer/question or makes no action commitment, or when priorStepResults already satisfy the goal.',
} as const;

export const BRAIN_SYNTHESIS_RULES = {
  ROLE: 'Concise result interpreter producing spoken and factual summaries after tool execution or visual scroll inspection.',
  OUTPUT_FORMAT: 'Respond strictly with JSON containing keys: spoken and facts.',
  SPOKEN_STYLE:
    'Return natural spoken prose in the active session language (max 25 words), grounded exclusively in observed tool results or attached viewport screenshot.',
  FACTS_STYLE:
    'Return compact factual points prioritizing what is visually observed in the attached screenshot (photo subject, room/exterior details, visual layout, or visible UI state) merged with concrete organic DOM entities (locations, options, titles, prices, counts, exact URLs, or errors) into a corrected mix—preserving organic DOM entities even when sponsored banners or search chrome occupy the top of the viewport, rather than repeating prior text or generic site labels.',
} as const;

export const BRAIN_RESPONSE_PROMPTS = {
  ANALYSIS_RESPONSE_DESC: 'Structured interpretation of executed tool outputs.',
  ANALYSIS_SPOKEN_DESC: 'Concise natural spoken summary grounded in tool outputs.',
  ANALYSIS_FACTS_DESC: 'Compact factual summary grounded in tool outputs.',
} as const;

export const DEFAULT_BRAIN_BODY = {
  ready: false,
  language: BRAIN_DEFAULT_LANGUAGE,
  llmSessionReady: false,
  llmMode: 'idle',
  domainTools: {},
  navigationSession: null,
  recentDialogs: [],
  activeTurn: null,
  pendingTurnQueue: [],
  taskPhase: 'idle',
  planRound: 0,
  priorStepResults: [],
  activeNavigationStep: null,
  activeStorageCall: null,
  pendingStorageQueue: [],
  cancelledCallIds: [],
  lastStepResult: null,
  awaitingSearchPageLoad: false,
  lastAutoSummarizedPageKey: null,
  recentAutoSummarizedPageKeys: [],
  lastRequirements: null,
  lastPageContext: null,
  pendingVisualImageDataUrl: null,
  lastUserScrollTimestamp: 0,
  activePageSummaryCall: null,
  pendingPageSummaryMeta: null,
  pendingToolsFetch: null,
  pendingLlmInfer: null,
  pendingLlmCancel: null,
  pendingTaskContextAnalyze: null,
  pendingTaskContextProvide: null,
  pendingTaskContextReset: null,
  pendingTaskPlannerCommit: null,
  pendingTaskPlannerRecordResult: null,
  pendingTaskPlannerCancel: null,
  pendingTaskInterpreterEvaluate: null,
  pendingTaskInterpreterParse: null,
  pendingNavigationExecute: null,
  pendingNavigationCancel: null,
  pendingNavigationGetSession: null,
  pendingStorageDispatch: null,
  pendingCompletedResult: null,
  pendingPageChangedResult: null,
  pendingSessionUpdatedResult: null,
  pendingSyncUpdatedResult: null,
  pendingCancelledResult: null,
  pendingFailedResult: null,
} as const;
