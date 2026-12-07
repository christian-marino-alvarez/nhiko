export const ENGINE_INTERACTION_PAGE_CAPABILITY_ID = 'engine-interaction-page';

export const INTERACTION_PAGE_AIM =
  'Inject lightweight page event observers (load, scroll, click, error) and execute deterministic coordinate-based DOM actions on the active http(s) tab without screenshots or visual summaries';

export const INTERACTION_PAGE_DEFAULT_SCROLL_AMOUNT = 600;
export const INTERACTION_PAGE_SCROLL_SETTLE_MS = 320;
export const INTERACTION_PAGE_EVENT_SCROLL_DEBOUNCE_MS = 700;
export const INTERACTION_PAGE_EVENT_SCROLL_MIN_DELTA_PX = 180;
export const INTERACTION_PAGE_EVENT_CLICK_DEBOUNCE_MS = 350;
export const INTERACTION_PAGE_ASSISTED_GUARD_MS = 1_200;
export const INTERACTION_PAGE_MAX_DOM_ELEMENTS = 50;
export const INTERACTION_PAGE_MAX_TEXT_CHARS = 8_000;
export const INTERACTION_PAGE_CLICK_SNAP_RADIUS_PX = 36;
export const INTERACTION_PAGE_POST_ACTION_SNAPSHOT_DELAY_MS = 280;

export const SignalType = {
  OBSERVE: 'interaction.page.observe',
  CLICK_AT: 'interaction.page.click-at',
  FILL_AT: 'interaction.page.fill-at',
  SCROLL: 'interaction.page.scroll',
  PRESS_KEY: 'interaction.page.press-key',
  READ_TEXT: 'interaction.page.read-text',

  RESULT: 'interaction.page.result',
  ERROR: 'interaction.page.error',
} as const;

export const DataType = {
  OBSERVE_PAYLOAD: 'interaction.page.observe.payload',
  CLICK_AT_PAYLOAD: 'interaction.page.click-at.payload',
  FILL_AT_PAYLOAD: 'interaction.page.fill-at.payload',
  SCROLL_PAYLOAD: 'interaction.page.scroll.payload',
  PRESS_KEY_PAYLOAD: 'interaction.page.press-key.payload',
  READ_TEXT_PAYLOAD: 'interaction.page.read-text.payload',

  RESULT_PAYLOAD: 'interaction.page.result.payload',
  ERROR_RESULT: 'interaction.page.error.result',
} as const;

export const INTERACTION_PAGE_STORAGE_EVENTS = {
  CALL: 'interaction.page.call',
  RESULT: 'interaction.page.result',
  ERROR: 'interaction.page.error',
  TOOLS: 'interaction.page.tools',
  PAGE_EVENT: 'interaction.page.event',
} as const;

export const INTERACTION_PAGE_EVENT_MESSAGE_TYPE = 'nhiko:interaction:page-event';

export const INTERACTION_PAGE_EVENT_KINDS = ['load', 'scroll', 'click', 'error'] as const;
export const INTERACTION_PAGE_EVENT_SOURCES = ['user', 'assisted'] as const;
export const INTERACTION_PAGE_SCROLL_DIRECTIONS = ['up', 'down', 'top', 'bottom'] as const;
export const INTERACTION_PAGE_SCROLL_BEHAVIORS = ['smooth', 'instant', 'auto'] as const;

export const InteractionPageTool = {
  OBSERVE: 'page.observe',
  CLICK_AT: 'page.click_at',
  FILL_AT: 'page.fill_at',
  SCROLL: 'page.scroll',
  PRESS_KEY: 'page.press_key',
  READ_TEXT: 'page.read_text',
} as const;

export const INTERACTION_PAGE_TOOL_NAMES = [
  InteractionPageTool.OBSERVE,
  InteractionPageTool.CLICK_AT,
  InteractionPageTool.FILL_AT,
  InteractionPageTool.SCROLL,
  InteractionPageTool.PRESS_KEY,
  InteractionPageTool.READ_TEXT,
] as const;

export const INTERACTION_PAGE_INTERNAL_TOOLS = [InteractionPageTool.OBSERVE] as const;

export const INTERACTION_PAGE_TOOL_TO_SIGNAL = {
  'page.observe': SignalType.OBSERVE,
  'page.click_at': SignalType.CLICK_AT,
  'page.fill_at': SignalType.FILL_AT,
  'page.scroll': SignalType.SCROLL,
  'page.press_key': SignalType.PRESS_KEY,
  'page.read_text': SignalType.READ_TEXT,
} as const;

export const INTERACTION_PAGE_SIGNAL_TO_TOOL = {
  [SignalType.OBSERVE]: 'page.observe',
  [SignalType.CLICK_AT]: 'page.click_at',
  [SignalType.FILL_AT]: 'page.fill_at',
  [SignalType.SCROLL]: 'page.scroll',
  [SignalType.PRESS_KEY]: 'page.press_key',
  [SignalType.READ_TEXT]: 'page.read_text',
} as const;

export const INTERACTION_PAGE_TOOL_SCOPES = ['active', 'serp', 'followup_portal'] as const;
export const INTERACTION_PAGE_INTERNAL_SCHEMA_FIELDS = ['callId', 'tabId', 'confirmed'] as const;
export const INTERACTION_PAGE_VISUAL_PACED_TOOLS = [
  'page.click_at',
  'page.fill_at',
  'page.scroll',
  'page.press_key',
] as const;
export const INTERACTION_PAGE_DIRECT_CAPTURE_TOOLS = [
  'page.scroll',
  'page.fill_at',
  'page.press_key',
] as const;
export const INTERACTION_PAGE_CONFIRMATION_ARG_BY_TOOL = {
  'page.fill_at': 'submit',
} as const;

export const INTERACTION_PAGE_TOOL_PRIORITIES = {
  'page.observe': 10,
  'page.read_text': 38,
  'page.click_at': 42,
  'page.fill_at': 44,
  'page.scroll': 40,
  'page.press_key': 41,
} as const;

export const INTERACTION_PAGE_TOOL_ANNOTATIONS = {
  'page.observe': {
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
  'page.click_at': {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  'page.fill_at': {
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
} as const;

export const DEFAULT_INTERACTION_PAGE_BODY = {
  ready: false,
  lastProcessedCallId: null,
  pendingCallDispatch: null,
  pendingResult: null,
  pendingError: null,
  pendingPageEvent: null,
} as const;
