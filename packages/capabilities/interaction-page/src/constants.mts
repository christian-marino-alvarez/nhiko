export const ENGINE_INTERACTION_PAGE_CAPABILITY_ID = 'engine-interaction-page';

export const INTERACTION_PAGE_AIM =
  'Execute deterministic coordinate-based DOM actions (click_at, drag_drop, fill_at, scroll, press_key) and emit unified DOM page events (DOMContentLoaded, load, focus, click, scroll, drag, drop, storage) on the active http(s) tab without screenshots or visual summaries';

export const INTERACTION_PAGE_DEFAULT_SCROLL_AMOUNT = 850;
export const INTERACTION_PAGE_VIEWPORT_SCROLL_RATIO = 0.85;
export const INTERACTION_PAGE_SCROLL_SETTLE_MS = 320;
export const INTERACTION_PAGE_CLICK_SNAP_RADIUS_PX = 36;
export const INTERACTION_PAGE_DRAG_DEFAULT_STEPS = 6;
export const INTERACTION_PAGE_ASSISTED_ACTION_TTL_MS = 1500;
export const INTERACTION_PAGE_SCROLL_DEBOUNCE_MS = 250;
export const INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS = 500;
export const INTERACTION_PAGE_USER_SCROLL_MIN_INTERVAL_MS = 800;
export const INTERACTION_PAGE_USER_SCROLL_MIN_DELTA_PX = 80;
export const INTERACTION_PAGE_DRAG_THROTTLE_MS = 400;
export const INTERACTION_PAGE_FOCUS_THROTTLE_MS = 200;
export const INTERACTION_PAGE_USER_FOCUS_THROTTLE_MS = 2000;
export const INTERACTION_PAGE_USER_FOCUS_DEDUPE_MS = 10_000;
export const INTERACTION_PAGE_USER_FOCUS_BAND_PX = 400;
export const INTERACTION_PAGE_SHARD_SCRIPT_PATH = 'app/shards/page-events.js';
export const INTERACTION_PAGE_RUNTIME_EVENT_CHANNEL = 'nhiko.interaction.page.event';
export const INTERACTION_PAGE_RUNTIME_INSPECT_VIEWPORT_CHANNEL =
  'nhiko:interaction-page:inspect-viewport';
export const INTERACTION_PAGE_SENSITIVE_INPUT_TYPES = ['password', 'email', 'tel'] as const;
export const INTERACTION_PAGE_SENSITIVE_AUTOCOMPLETE_TOKENS = [
  'email',
  'tel',
  'tel-national',
  'tel-country-code',
  'street-address',
  'address-line1',
  'address-line2',
  'postal-code',
  'bday',
  'username',
  'new-password',
  'current-password',
  'one-time-code',
] as const;
export const INTERACTION_PAGE_OUTLINE_MAX_SECTIONS = 16;
export const INTERACTION_PAGE_OUTLINE_MAX_HEADING_CHARS = 80;
export const INTERACTION_PAGE_OUTLINE_MIN_DOC_Y_GAP = 40;
export const INTERACTION_PAGE_OUTLINE_MAX_SNIPPET_CHARS = 220;
export const INTERACTION_PAGE_OUTLINE_MAX_SNIPPET_TEXT_NODES = 60;
export const INTERACTION_PAGE_OUTLINE_STICKY_HEADER_MAX_PX = 160;
export const INTERACTION_PAGE_OUTLINE_STICKY_HEADER_TOP_PX = 16;
export const INTERACTION_PAGE_OUTLINE_HEADING_MARGIN_PX = 24;
export const INTERACTION_PAGE_OUTLINE_EVENT_TYPES = [
  'DOMContentLoaded',
  'load',
  'scroll',
  'focus',
] as const;
export const INTERACTION_PAGE_POST_CLICK_SETTLE_MS = 250;
export const INTERACTION_PAGE_SCROLL_RECENTER_THRESHOLD_PX = 40;
export const INTERACTION_PAGE_OUTLINE_SELECTOR =
  'h1,h2,h3,header,nav,main,aside,section,article,form,footer,[role="main"],[role="navigation"],[role="search"],[role="dialog"]';
export const INTERACTION_PAGE_VIEWPORT_MAX_CONTROLS = 32;
export const INTERACTION_PAGE_VIEWPORT_MAX_CONTROL_TEXT_CHARS = 60;
export const INTERACTION_PAGE_VIEWPORT_MAX_CONTROL_VALUE_CHARS = 48;
export const INTERACTION_PAGE_VIEWPORT_MAX_TEXT_CHARS = 1400;
export const INTERACTION_PAGE_VIEWPORT_MIN_TEXT_CHARS = 40;
export const INTERACTION_PAGE_VIEWPORT_MAX_TEXT_NODES = 400;
export const INTERACTION_PAGE_VIEWPORT_MAX_SHADOW_DEPTH = 4;
export const INTERACTION_PAGE_VIEWPORT_MAX_SHADOW_SCAN_NODES = 400;
export const INTERACTION_PAGE_VIEWPORT_CONTROL_DEDUPE_DELTA = 8;
export const INTERACTION_PAGE_VIEWPORT_OVERLAY_MIN_SIZE_PX = 40;
export const INTERACTION_PAGE_VIEWPORT_MEDIA_MIN_WIDTH_PX = 120;
export const INTERACTION_PAGE_VIEWPORT_MEDIA_MIN_HEIGHT_PX = 80;
export const INTERACTION_PAGE_VIEWPORT_CANVAS_MIN_SIZE_PX = 80;
export const INTERACTION_PAGE_VIEWPORT_CONTROL_SELECTOR =
  'a[href],button,input,select,textarea,summary,[role="button"],[role="link"],[role="tab"],[role="option"],[role="menuitem"],[role="checkbox"],[role="radio"],[role="combobox"],[role="searchbox"],[role="switch"],[role="slider"],[role="textbox"]';
export const INTERACTION_PAGE_VIEWPORT_OVERLAY_SELECTOR =
  '[role="dialog"],[aria-modal="true"],dialog[open],[role="listbox"],[role="menu"]';
export const INTERACTION_PAGE_VIEWPORT_MODAL_SELECTOR =
  '[role="dialog"],[aria-modal="true"],dialog[open]';
export const INTERACTION_PAGE_VIEWPORT_MEDIA_SELECTOR = 'img,canvas,video,svg';
export const INTERACTION_PAGE_VIEWPORT_EVENT_TYPES = [
  'DOMContentLoaded',
  'load',
  'scroll',
  'focus',
] as const;

export const INTERACTION_PAGE_CONTROL_CATEGORIES = [
  'filter',
  'form_fill',
  'form_submit',
  'navigation',
] as const;
export const INTERACTION_PAGE_PAGE_CONTROLS_MAX = 45;
export const INTERACTION_PAGE_PAGE_CONTROLS_MAX_OPTIONS = 10;
export const INTERACTION_PAGE_PAGE_CONTROLS_MAX_OPTION_CHARS = 40;
export const INTERACTION_PAGE_PAGE_CONTROLS_MAX_LABEL_CHARS = 60;
export const INTERACTION_PAGE_PAGE_CONTROLS_MAX_GROUP_CHARS = 40;
export const INTERACTION_PAGE_PAGE_CONTROLS_EVENT_TYPES = [
  'DOMContentLoaded',
  'load',
  'focus',
] as const;
export const INTERACTION_PAGE_PAGE_CONTROLS_SELECTOR =
  'input,select,textarea,button,a[href],[role="checkbox"],[role="radio"],[role="switch"],[role="option"],[role="combobox"],[role="slider"],[role="button"],[role="link"],[role="tab"],[role="menuitem"]';
export const INTERACTION_PAGE_PAGE_CONTROLS_FILTER_REGION_SELECTOR =
  'aside,form,fieldset,[role="search"],[role="region"],[role="group"],[role="radiogroup"]';
export const INTERACTION_PAGE_POST_ACTION_NAV_PROBE_MS = 140;
export const INTERACTION_PAGE_POST_ACTION_NAV_TIMEOUT_MS = 2500;
export const INTERACTION_PAGE_POST_ACTION_NAV_POLL_MS = 120;

export const SignalType = {
  CLICK_AT: 'interaction.page.click-at',
  DRAG_DROP: 'interaction.page.drag-drop',
  FILL_AT: 'interaction.page.fill-at',
  SCROLL: 'interaction.page.scroll',
  PRESS_KEY: 'interaction.page.press-key',
  INSPECT_VIEWPORT: 'interaction.page.inspect-viewport',

  RESULT: 'interaction.page.result',
  EVENT: 'interaction.page.event',
  VIEWPORT_INSPECTED: 'interaction.page.viewport-inspected',
  ERROR: 'interaction.page.error',
} as const;

export const DataType = {
  CLICK_AT_PAYLOAD: 'interaction.page.click-at.payload',
  DRAG_DROP_PAYLOAD: 'interaction.page.drag-drop.payload',
  FILL_AT_PAYLOAD: 'interaction.page.fill-at.payload',
  SCROLL_PAYLOAD: 'interaction.page.scroll.payload',
  PRESS_KEY_PAYLOAD: 'interaction.page.press-key.payload',
  INSPECT_VIEWPORT_PAYLOAD: 'interaction.page.inspect-viewport.payload',

  RESULT_PAYLOAD: 'interaction.page.result.payload',
  EVENT_PAYLOAD: 'interaction.page.event.payload',
  VIEWPORT_INSPECTED_RESULT: 'interaction.page.viewport-inspected.result',
  ERROR_RESULT: 'interaction.page.error.result',
} as const;

export const INTERACTION_PAGE_STORAGE_EVENTS = {
  CALL: 'interaction.page.call',
  RESULT: 'interaction.page.result',
  EVENT: 'interaction.page.event',
  INSPECT_VIEWPORT: 'interaction.page.inspect-viewport',
  VIEWPORT_INSPECTED: 'interaction.page.viewport-inspected',
  ERROR: 'interaction.page.error',
  TOOLS: 'interaction.page.tools',
} as const;

export const INTERACTION_PAGE_EVENT_TYPES = [
  'DOMContentLoaded',
  'load',
  'focus',
  'click',
  'scroll',
  'drag',
  'drop',
  'storage',
] as const;

export const INTERACTION_PAGE_EVENT_ORIGINS = ['assisted', 'user'] as const;

export const INTERACTION_PAGE_GROUP_KINDS = ['list', 'form'] as const;

export const INTERACTION_PAGE_SCROLL_DIRECTIONS = ['up', 'down', 'top', 'bottom', 'to'] as const;
export const INTERACTION_PAGE_SCROLL_BEHAVIORS = ['smooth', 'instant', 'auto'] as const;

export const InteractionPageTool = {
  CLICK_AT: 'page.click_at',
  DRAG_DROP: 'page.drag_drop',
  FILL_AT: 'page.fill_at',
  SCROLL: 'page.scroll',
  PRESS_KEY: 'page.press_key',
} as const;

export const INTERACTION_PAGE_TOOL_NAMES = [
  InteractionPageTool.CLICK_AT,
  InteractionPageTool.DRAG_DROP,
  InteractionPageTool.FILL_AT,
  InteractionPageTool.SCROLL,
  InteractionPageTool.PRESS_KEY,
] as const;

export const INTERACTION_PAGE_TOOL_TO_SIGNAL = {
  'page.click_at': SignalType.CLICK_AT,
  'page.drag_drop': SignalType.DRAG_DROP,
  'page.fill_at': SignalType.FILL_AT,
  'page.scroll': SignalType.SCROLL,
  'page.press_key': SignalType.PRESS_KEY,
} as const;

export const INTERACTION_PAGE_SIGNAL_TO_TOOL = {
  [SignalType.CLICK_AT]: 'page.click_at',
  [SignalType.DRAG_DROP]: 'page.drag_drop',
  [SignalType.FILL_AT]: 'page.fill_at',
  [SignalType.SCROLL]: 'page.scroll',
  [SignalType.PRESS_KEY]: 'page.press_key',
} as const;

export const INTERACTION_PAGE_TOOL_SCOPES = ['active', 'serp', 'followup_portal'] as const;
export const INTERACTION_PAGE_INTERNAL_SCHEMA_FIELDS = [
  'callId',
  'tabId',
  'confirmed',
  'actionHash',
] as const;
export const INTERACTION_PAGE_CONFIRMATION_ARG_BY_TOOL = {
  'page.fill_at': 'submit',
} as const;

export const INTERACTION_PAGE_TOOL_PRIORITIES = {
  'page.click_at': 42,
  'page.drag_drop': 43,
  'page.fill_at': 44,
  'page.scroll': 40,
  'page.press_key': 41,
} as const;

export const INTERACTION_PAGE_TOOL_ANNOTATIONS = {
  'page.click_at': {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  'page.drag_drop': {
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
  recentCallIds: [] as string[],
  pendingCallDispatch: null,
  pendingInspectViewport: null,
  pendingViewportInspected: null,
  pendingResult: null,
  pendingEvent: null,
  pendingError: null,
} as const;
