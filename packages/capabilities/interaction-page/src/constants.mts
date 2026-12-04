export const ENGINE_INTERACTION_PAGE_CAPABILITY_ID = 'engine-interaction-page';

export const INTERACTION_PAGE_AIM =
  'Execute deterministic on-demand DOM actions, semantic reads, page summary extraction, and DOM event listeners on the active http(s) tab';

export const INTERACTION_PAGE_DEFAULT_TIMEOUT_MS = 10_000;
export const INTERACTION_PAGE_MAX_TIMEOUT_MS = 30_000;
export const INTERACTION_PAGE_DEFAULT_SCROLL_AMOUNT = 600;
export const INTERACTION_PAGE_DEFAULT_LIST_LIMIT = 40;
export const INTERACTION_PAGE_DEFAULT_TEXT_MAX_LENGTH = 4_000;
export const INTERACTION_PAGE_DEFAULT_SUMMARY_MAX_LENGTH = 1_200;
export const INTERACTION_PAGE_DEFAULT_HEADING_LEVELS = [1, 2, 3] as const;
export const INTERACTION_PAGE_SCREENSHOT_MAX_DIMENSION = 1024;
export const INTERACTION_PAGE_SCREENSHOT_QUALITY = 65;
export const INTERACTION_PAGE_SCROLL_SETTLE_MS = 380;
export const INTERACTION_PAGE_VISUAL_SETTLE_MS = 300;
export const INTERACTION_PAGE_ACTION_SETTLE_QUIET_MS = 280;
export const INTERACTION_PAGE_ACTION_SETTLE_MAX_MS = 750;
export const INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS = 700;
export const INTERACTION_PAGE_USER_SCROLL_MIN_DELTA_PX = 180;
export const INTERACTION_PAGE_ASSISTED_SCROLL_GUARD_MS = 1_000;
export const INTERACTION_PAGE_VISUAL_ACTIONS = [
  'page.click',
  'page.scroll',
  'page.press_key',
  'page.fill',
  'page.select',
] as const;

export const SignalType = {
  SUMMARY: 'interaction.page.summary',
  CLICK: 'interaction.page.click',
  SCROLL: 'interaction.page.scroll',
  PRESS_KEY: 'interaction.page.press-key',
  FILL: 'interaction.page.fill',
  SELECT: 'interaction.page.select',
  READ_FORM: 'interaction.page.read-form',
  READ_TEXT: 'interaction.page.read-text',
  READ_SECTION: 'interaction.page.read-section',
  READ_LIST: 'interaction.page.read-list',
  READ_ITEM: 'interaction.page.read-item',
  READ_ARTICLE: 'interaction.page.read-article',
  READ_TITLE: 'interaction.page.read-title',
  READ_TITLES: 'interaction.page.read-titles',
  LISTEN_EVENTS: 'interaction.page.listen-events',

  RESULT: 'interaction.page.result',
  ERROR: 'interaction.page.error',
} as const;

export const DataType = {
  SUMMARY_PAYLOAD: 'interaction.page.summary.payload',
  CLICK_PAYLOAD: 'interaction.page.click.payload',
  SCROLL_PAYLOAD: 'interaction.page.scroll.payload',
  PRESS_KEY_PAYLOAD: 'interaction.page.press-key.payload',
  FILL_PAYLOAD: 'interaction.page.fill.payload',
  SELECT_PAYLOAD: 'interaction.page.select.payload',
  READ_FORM_PAYLOAD: 'interaction.page.read-form.payload',
  READ_TEXT_PAYLOAD: 'interaction.page.read-text.payload',
  READ_SECTION_PAYLOAD: 'interaction.page.read-section.payload',
  READ_LIST_PAYLOAD: 'interaction.page.read-list.payload',
  READ_ITEM_PAYLOAD: 'interaction.page.read-item.payload',
  READ_ARTICLE_PAYLOAD: 'interaction.page.read-article.payload',
  READ_TITLE_PAYLOAD: 'interaction.page.read-title.payload',
  READ_TITLES_PAYLOAD: 'interaction.page.read-titles.payload',
  LISTEN_EVENTS_PAYLOAD: 'interaction.page.listen-events.payload',

  RESULT_PAYLOAD: 'interaction.page.result.payload',
  ERROR_RESULT: 'interaction.page.error.result',
} as const;

export const INTERACTION_PAGE_STORAGE_EVENTS = {
  CALL: 'interaction.page.call',
  RESULT: 'interaction.page.result',
  ERROR: 'interaction.page.error',
  TOOLS: 'interaction.page.tools',
  USER_SCROLL: 'interaction.page.user-scroll',
} as const;

export const INTERACTION_PAGE_USER_SCROLL_STORAGE_KEY = 'signal::interaction.page.user-scroll';

export const INTERACTION_PAGE_SCROLL_DIRECTIONS = ['up', 'down', 'top', 'bottom'] as const;
export const INTERACTION_PAGE_SCROLL_BEHAVIORS = ['smooth', 'instant', 'auto'] as const;

export const INTERACTION_PAGE_TOOL_NAMES = [
  'page',
  'page.click',
  'page.scroll',
  'page.press_key',
  'page.fill',
  'page.select',
  'page.read_form',
  'page.read_text',
  'page.read_section',
  'page.read_list',
  'page.read_item',
  'page.read_article',
  'page.read_title',
  'page.read_titles',
  'page.listen_events',
] as const;

export const INTERACTION_PAGE_TOOL_TO_SIGNAL = {
  page: SignalType.SUMMARY,
  'page.click': SignalType.CLICK,
  'page.scroll': SignalType.SCROLL,
  'page.press_key': SignalType.PRESS_KEY,
  'page.fill': SignalType.FILL,
  'page.select': SignalType.SELECT,
  'page.read_form': SignalType.READ_FORM,
  'page.read_text': SignalType.READ_TEXT,
  'page.read_section': SignalType.READ_SECTION,
  'page.read_list': SignalType.READ_LIST,
  'page.read_item': SignalType.READ_ITEM,
  'page.read_article': SignalType.READ_ARTICLE,
  'page.read_title': SignalType.READ_TITLE,
  'page.read_titles': SignalType.READ_TITLES,
  'page.listen_events': SignalType.LISTEN_EVENTS,
} as const;

export const INTERACTION_PAGE_SIGNAL_TO_TOOL = {
  [SignalType.SUMMARY]: 'page',
  [SignalType.CLICK]: 'page.click',
  [SignalType.SCROLL]: 'page.scroll',
  [SignalType.PRESS_KEY]: 'page.press_key',
  [SignalType.FILL]: 'page.fill',
  [SignalType.SELECT]: 'page.select',
  [SignalType.READ_FORM]: 'page.read_form',
  [SignalType.READ_TEXT]: 'page.read_text',
  [SignalType.READ_SECTION]: 'page.read_section',
  [SignalType.READ_LIST]: 'page.read_list',
  [SignalType.READ_ITEM]: 'page.read_item',
  [SignalType.READ_ARTICLE]: 'page.read_article',
  [SignalType.READ_TITLE]: 'page.read_title',
  [SignalType.READ_TITLES]: 'page.read_titles',
  [SignalType.LISTEN_EVENTS]: 'page.listen_events',
} as const;

export const INTERACTION_PAGE_READ_ONLY_TOOLS = [
  'page',
  'page.read_form',
  'page.read_text',
  'page.read_section',
  'page.read_list',
  'page.read_item',
  'page.read_article',
  'page.read_title',
  'page.read_titles',
  'page.listen_events',
] as const;

export const INTERACTION_PAGE_TOOL_SCOPES = ['active', 'serp', 'followup_portal'] as const;

export const INTERACTION_PAGE_INTERNAL_SCHEMA_FIELDS = ['callId', 'tabId'] as const;

export const INTERACTION_PAGE_TOOL_PRIORITIES = {
  page: 50,
  'page.click': 42,
  'page.scroll': 40,
  'page.press_key': 41,
  'page.fill': 44,
  'page.select': 46,
  'page.read_form': 80,
  'page.read_text': 80,
  'page.read_section': 80,
  'page.read_list': 80,
  'page.read_item': 80,
  'page.read_article': 80,
  'page.read_title': 80,
  'page.read_titles': 80,
  'page.listen_events': 80,
} as const;

export const INTERACTION_PAGE_TOOL_ANNOTATIONS = {
  page: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  'page.click': {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  'page.scroll': {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  'page.press_key': {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  'page.fill': {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  'page.select': {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  'page.read_form': {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  'page.read_text': {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  'page.read_section': {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  'page.read_list': {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  'page.read_item': {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  'page.read_article': {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  'page.read_title': {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  'page.read_titles': {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
  'page.listen_events': {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
} as const;

export const DEFAULT_INTERACTION_PAGE_BODY = {
  ready: false,
  lastAction: null,
  lastCallId: null,
  lastProcessedCallId: null,
  pendingCallDispatch: null,
  pendingResult: null,
  pendingError: null,
} as const;
