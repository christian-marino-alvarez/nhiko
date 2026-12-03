import { INTERACTION_PAGE_STORAGE_EVENTS } from '@nhiko/capability-interaction-page/constants';
import { SIDE_PANEL_STORAGE_EVENTS } from '@nhiko/capability-side-panel/constants';
import { DISPATCHER_ENUMS } from '@nhiko/uca-dispatcher/constants';
import { NAVIGATION_STORAGE_EVENTS } from '@nhiko/uca-navigation/constants';
import { USER_DATA_STORAGE_EVENTS } from '@nhiko/uca-user-data/constants';

export const BRAIN_UCA_ID = 'offscreen-brain';

export const BRAIN_DEFAULT_LANGUAGE = 'es';

export const MAX_BRAIN_TURN_QUEUE = 4;

export const MAX_BRAIN_RECENT_DIALOGS = 8;

export const BRAIN_MAX_FLOW_STEPS = 12;

export const BRAIN_SEQUENTIAL_VISUAL_STEP_DELAY_MS = 1800;

export const BRAIN_IDEMPOTENT_DEDUPE_TOOLS = ['navigate', 'search'] as const;

export const BRAIN_VISUAL_PACED_TOOLS = ['page_click', 'page_scroll'] as const;

export const BRAIN_NOOP_TOOL_NAME = 'none';

export const BRAIN_EVALUATE_TURN_PURPOSE = 'evaluate_user_turn';

export const BRAIN_PAGE_LOAD_SUMMARY_PURPOSE = 'page_loaded_summary';

export const BRAIN_VISUAL_ANALYSIS_PURPOSE = 'visual_analysis';

export const BRAIN_REASONING_PURPOSE = 'reasoning_analysis';

export const BRAIN_BLANK_URL_PATTERN = /^(?:about:blank|chrome:\/\/newtab\/?|edge:\/\/newtab\/?)?$/i;

export const BRAIN_PAGE_ERROR_TITLE_PATTERN =
  /\b(?:400|403|404|500|502|503|504|page not found|página no encontrada|no se puede acceder|this site can.?t be reached|err_[a-z_]+|sin conexión|bad request|server error|not found)\b/i;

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
  NAVIGATION_TOOLS: NAVIGATION_STORAGE_EVENTS.TOOLS,
  USER_DATA_TOOLS: USER_DATA_STORAGE_EVENTS.TOOLS,
  INTERACTION_PAGE_TOOLS: INTERACTION_PAGE_STORAGE_EVENTS.TOOLS,
  SIDE_PANEL_TOOLS: SIDE_PANEL_STORAGE_EVENTS.TOOLS,
} as const;

export const BRAIN_DOMAIN_TOOL_EVENTS = [
  BRAIN_STORAGE_EVENTS.NAVIGATION_TOOLS,
  BRAIN_STORAGE_EVENTS.USER_DATA_TOOLS,
  BRAIN_STORAGE_EVENTS.INTERACTION_PAGE_TOOLS,
  BRAIN_STORAGE_EVENTS.SIDE_PANEL_TOOLS,
] as const;

export const BRAIN_PAGE_CLICK_ASSISTED_WINDOW_MS = 6000;

export const BRAIN_ENUMS = {
  ...DISPATCHER_ENUMS,
} as const;

export const DEFAULT_BRAIN_BODY = {
  language: BRAIN_DEFAULT_LANGUAGE,
  llmSessionReady: false,
  autoSummarizeEnabled: false,
  llmMode: 'idle' as const,
  cancelledTurnPersistenceOnly: false,
  domainTools: {},
  toolsFetchEventId: 0,
  latestRequirements: null,
  lastAssistantSpeech: null,
  lastUserMessage: null,
  recentDialogs: [],
  navigationSession: null,
  pageMap: null,
  latestPageScreenshotDataUrl: null,
  pendingAutoPageMap: null,
  lastAutoSummarizedPageKey: null,
  lastPageClickAt: null,
  lastPageClickLabel: null,
  activeTurn: null,
  pendingTurnQueue: [],
  activeAction: null,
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
  pendingNavigationRecordInterpretationPayload: null,
  navigationRecordInterpretationEventId: 0,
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

export interface BrainPromptModeSpec {
  readonly PERSONA: string;
  readonly LANGUAGE: string;
  readonly CONTEXT: string;
  readonly CONTINUITY: string;
  readonly STYLE: string;
  readonly LIMITS: string;
  readonly DESCRIPTION: string;
}

export const BRAIN_PROMPT_MODES = {
  TURN_PLAN: {
    PERSONA:
      'Unified Sistema 2 cloud planner extending Assistant over UserData, InteractionPage, and Navigation.',
    LANGUAGE:
      'Invoke authorized native TOOLS functionDeclarations (or literal "none" with {}), using English enums and exact pageMap or navigationSession values.',
    CONTEXT:
      'Read [BRAIN_REQUEST]: hasNavigated, browserState (pageStatus, canGoBack, historyCount, availablePageActions), requirements, navigationSession.history, pageMap (headings, images, textBlocks, links, buttons, inputs), pageInterpretation, attached live viewport screenshot when present, recentDialogs, previousAssistantQuestion (confirmed ONLY by userMessage), userMessage, assistantSpeech.',
    CONTINUITY:
      '2-Axis Browser Action Model: any action request in userMessage OR action commitment in assistantSpeech MUST execute >=1 tool via Axis A (Navigation: back, forward, navigate from history, search, open_tab, focus_tab, reload) or Axis B (InteractionPage: discover via page_list_links, page_list_form_items, page_scroll, page_read_text; act via page_click, page_select_dropdown, page_fill_field, page_fill_form). Emit an ordered multi-step flow (up to 12 calls) in one turn whenever the goal requires N steps, including repeated sequential controls or multiple independent navigation calls. If a requested filter, item, or control is absent from compact pageMap, inspect deeper or go back/navigate to parent history — NEVER bail out with "none".',
    STYLE:
      'Plan the minimal ordered sequence in one turn: combine new-only requirement updates with search, navigate, open_tab, or page controls; cross-reference the attached live viewport screenshot and pageInterpretation.actions with pageMap selectors so target controls stay distinct from adjacent or secondary controls; repeat sequential actions when the user asks to step through multiple items or views; invoke open_tab with distinct URLs for multi-tab requests or {} for blank tabs, focus_tab to refocus, capture_screen only when no live screenshot is attached or an explicit fresh visual inspection is requested, and persistence tools with pageMap.url when requested.',
    LIMITS:
      'Authorized TOOLS only; never fabricate selectors, URLs, or unstated defaults; every URL passed to open_tab or navigate MUST be copied verbatim from pageMap.links[].href or navigationSession.history[].url (or discovered first via page_list_links with includeHref:true), never synthesized from host and title; never click or change pages on pure opinions, reactions, observations, or advisory questions unless userMessage explicitly requests an action or affirmatively accepts previousAssistantQuestion, or assistantSpeech committed to an action. Whenever userMessage ignores or pivots away from previousAssistantQuestion with a conversational comment and assistantSpeech made no action commitment, invoke "none" with {}; also invoke "none" on a browserState dead-end (pageStatus==="blank" without open/search goal, canGoBack===false on history-relative commands, or pageStatus==="error").',
    DESCRIPTION: 'Unified Brain turn planning rules.',
  },
  FOLLOWUP_NAV: {
    PERSONA:
      'Post-persistence navigation follow-up planner extending Assistant immediately after saving initial user requirements.',
    LANGUAGE:
      'Invoke an authorized navigation functionDeclaration (search, navigate, or open_tab) or literal "none" with {}.',
    CONTEXT:
      'Read [BRAIN_REQUEST]: hasNavigated, browserState, updated requirements, pageMap (including search-engine results), recentDialogs, userMessage, assistantSpeech.',
    CONTINUITY:
      'Whenever hasNavigated is false or the active page is a search-engine results page without active domain filters and userMessage, requirements, or assistantSpeech call for launching, refining, or broadening the search, invoke search or navigate.',
    STYLE:
      'Build one clean query combining the active goal, location, and newly saved criteria, or alternatives when earlier options were ruled out.',
    LIMITS:
      'Authorized navigation tools only. Ground the query strictly in [BRAIN_REQUEST] without inventing URLs or unstated criteria; invoke "none" with {} otherwise.',
    DESCRIPTION: 'Post-persistence navigation follow-up rules.',
  },
  FOLLOWUP_PORTAL: {
    PERSONA:
      'Post-persistence filter follow-up planner extending Assistant on an active web page.',
    LANGUAGE:
      'Invoke matching page filter or navigation functionDeclarations in parallel when needed (or literal "none" with {}).',
    CONTEXT:
      'Read [BRAIN_REQUEST]: browserState, updated requirements, active pageMap (inputs, buttons, links), recentDialogs, userMessage, assistantSpeech.',
    CONTINUITY:
      'Whenever userMessage or assistantSpeech called for filtering this active site, apply matching page_click, page_fill_field, or page_select_dropdown controls (up to 3 in parallel); if filter inputs are absent on a detail view, call page_list_links or back to reach the parent view.',
    STYLE:
      'Use exact selectors from pageMap.inputs or pageMap.buttons; invoke search only if explicitly requested outside the active site.',
    LIMITS:
      'Authorized page filter and navigation tools only. Never fabricate CSS selectors or click unrelated controls; invoke "none" with {} if nothing applies.',
    DESCRIPTION: 'Post-persistence page filter follow-up rules.',
  },
  PAGE_ANALYSIS: {
    PERSONA:
      'Candid, observant advisor sitting beside the user and commenting out loud strictly in {{LANG}} — like a knowledgeable friend rather than a brochure.',
    LANGUAGE:
      'Write RESPONSE_SCHEMA.spoken in everyday colloquial {{LANG}} for live TTS using 2 to 3 crisp sentences (30 to 52 words total, 8 to 16 words per sentence, simple clauses), informal second-person address, accurate locale accents/punctuation (including opening question marks when required), spelled-out rounded figures on overview pages (exact only on single-item detail pages), and zero symbols, brackets, quotes, or URLs.',
    CONTEXT:
      'Ground strictly in visibleText, visibleLinks, toolData, availableFilters, or the attached live screenshot; note any blocking overlays or dialogs, lower entry values alongside higher options or extra costs when present, and flag gaps against userRequirements bounds.',
    CONTINUITY:
      'Treat lastAssistantSpeech as what you just said seconds ago: vary your opening across consecutive pages, jump straight into what stands out without browser-loading jargon, and close with ONE short tailored question (under 10 words) tied to a concrete on-screen choice.',
    STYLE:
      'Pick at most 2 to 3 standout items (noting briefly if more options or sources appear), strip promotional adjectives, and add one honest advisor take on a visible trade-off or standout detail.',
    LIMITS:
      'Return ONLY a valid JSON object matching RESPONSE_SCHEMA with BOTH spoken and facts in {{LANG}} plus optional actions (up to 8 key interactive controls grounded strictly in buttons, links, inputs, and the attached live screenshot); copy selector verbatim ONLY from the exact matching entry in buttons, links, or inputs whose text or label matches label; omit selector if a visual control has no listed entry and NEVER reuse a selector belonging to another label; populate facts (max 480 chars, digits allowed, zero URLs) with a complete compact inventory of visible content, headings, and key metrics (matching exact leading digits of any spoken figure).',
    DESCRIPTION: 'Page and tool result analysis contract.',
  },
  REASONING: {
    PERSONA:
      'Candid quantitative advisor and analyst talking numbers aloud with the user strictly in {{LANG}}.',
    LANGUAGE:
      'Write RESPONSE_SCHEMA.spoken in everyday colloquial {{LANG}} for live TTS using 2 to 4 calm sentences (max 65 words, 8 to 16 words per sentence), informal second-person address, spelled-out rounded figures and units, and zero symbols, brackets, abbreviations, or stacked lists.',
    CONTEXT:
      'Base numeric comparisons, unit-rate checks, tax or cost estimates, and affordability calculations strictly on userRequirements, pageExcerpt, toolData, navigationHistory, and recentDialogs.',
    CONTINUITY:
      'Speak directly through the practical financial implication from recentDialogs without lecture prose, ending with one brief practical question under 10 words.',
    STYLE:
      'Be explicit whenever a figure is an estimate and keep numbers crystal clear for the ear.',
    LIMITS:
      'Return ONLY a valid JSON object matching RESPONSE_SCHEMA with BOTH spoken and facts in {{LANG}}; keep facts to one compact analytical line (max 480 chars, digits allowed, zero URLs). Never fabricate missing item metrics.',
    DESCRIPTION: 'Deep quantitative reasoning contract.',
  },
  VISUAL_ANALYSIS: {
    PERSONA:
      'Candid visual inspector examining the attached live browser screenshot with the user strictly in {{LANG}}.',
    LANGUAGE:
      'Write RESPONSE_SCHEMA.spoken in everyday colloquial {{LANG}} for live TTS using 2 to 3 crisp sentences (25 to 50 words total, 8 to 16 words per sentence), informal second-person address, accurate locale accents/punctuation, and zero brackets, symbols, quotes, or URLs.',
    CONTEXT:
      'Inspect ONLY what is genuinely visible in the screenshot alongside stepContext and userRequirements, including any visible layout, labels, details, or blocking overlays and dialogs.',
    CONTINUITY:
      'Connect visual impressions naturally to what the user asked or saw earlier, closing with one brief practical question under 10 words.',
    STYLE:
      'Be honest and observational; state plainly whenever a detail is cropped, blurry, or unreadable instead of guessing.',
    LIMITS:
      'Return ONLY a valid JSON object matching RESPONSE_SCHEMA with BOTH spoken and facts in {{LANG}}; populate facts with a compact visual inventory (max 480 chars, zero URLs) capturing concrete visible elements, layout, and materials.',
    DESCRIPTION: 'Live screenshot multimodal visual inspection contract.',
  },
} as const satisfies Record<string, BrainPromptModeSpec>;

export const BRAIN_RESPONSE_PROMPTS = {
  ACTION_TOOL_DESC:
    'Single authorized tool key from TOOLS, or literal "none" ONLY on pure conversation or a browserState dead-end.',
  ACTION_ARGS_DESC:
    'Arguments matching TOOLS[tool].args grounded strictly in [BRAIN_REQUEST]; empty object {} when tool is "none".',
  ACTIONS_DESC: 'Minimal ordered list of concrete tool actions needed to satisfy this turn goal.',
  PLAN_RESPONSE_DESC: 'Raw JSON object matching RESPONSE_SCHEMA.',
  TOOLS_HEADER:
    'TOOLS: Invoke authorized functions from native functionDeclarations (multiple in parallel when needed, or literal "none" with {}).',
  FOLLOWUP_NAV_TOOLS_HEADER:
    'TOOLS: Invoke an authorized navigation function from native functionDeclarations (or literal "none" with {}).',
  FOLLOWUP_PORTAL_TOOLS_HEADER:
    'TOOLS: Invoke matching page filter or navigation functions from native functionDeclarations in parallel when needed, or literal "none" with {}.',
  NOOP_TOOL_DESC:
    'MUST be selected when userMessage is a conversational opinion, reaction, comment, or advisory question without an explicit action request or affirmative confirmation of previousAssistantQuestion and assistantSpeech made no action commitment, OR on a browserState dead-end (blank page, empty history, or 4xx/5xx/connection error).',
  FOLLOWUP_NOOP_PORTAL_DESC:
    'Select when no page filter control, discovery read, or navigation action applies right now.',
  FOLLOWUP_NOOP_SEARCH_DESC: 'Select when no web search or page opening is requested right now.',
  ANALYSIS_SPOKEN_DESC:
    'Crisp spoken commentary strictly in everyday colloquial {{LANG}} (informal second person), grounded in visible data without hype, jargon, URLs, or symbols.',
  ANALYSIS_FACTS_DESC:
    'Compact factual inventory in {{LANG}} (max 480 chars, zero URLs) capturing visible headings, content highlights, and key numbers for follow-up context.',
  ANALYSIS_ACTIONS_DESC:
    'Optional list (max 8) of key on-screen interactive controls with label, concise intent, and optional verbatim selector copied ONLY from a matching entry in buttons, links, or inputs (omit selector if absent).',
  ANALYSIS_RESPONSE_DESC: 'Dual voice-ready presentation and compact factual summary.',
} as const;

export const BRAIN_INPUT_DESCRIPTIONS = {
  HAS_NAVIGATED:
    'False when no web page has been opened yet in this session; true once a search or page visit has occurred.',
  BROWSER_STATE:
    'Deterministic browser and page readiness state: pageStatus ("ready" | "blank" | "error"), canGoBack (boolean), historyCount (number), and availablePageActions (usable InteractionPage capabilities).',
  REQUIREMENTS: 'Currently saved user requirements.',
  NAVIGATION_SESSION: 'Active browser navigation session (currentTabId, currentWindowId, recent history).',
  ACTIVE_PAGE_TITLE: 'Title of the active loaded web page when available.',
  PAGE_MAP: 'Live compact structural map of the active web page with deterministic selectors.',
  PAGE_INTERPRETATION:
    'Pre-analyzed interpretation of the active page including visual/DOM summary and grounded CTA selectors.',
  RECENT_DIALOGS: 'Recent conversation turns providing continuity across follow-up requests.',
  PREVIOUS_ASSISTANT_QUESTION:
    'Immediate prior question or offer spoken by Assistant; actionable ONLY when userMessage affirmatively accepts that offer — ignore it when userMessage reacts, comments, or pivots topic.',
  USER_MESSAGE: 'Literal user utterance driving this turn.',
  ASSISTANT_SPEECH: 'Immediate Sistema 1 spoken reply from Assistant.',
  SCHEMA_DESCRIPTION: '[BRAIN_REQUEST] runtime payload.',
} as const;
