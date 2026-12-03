export const __ID__ = 'navigation';
export const ENGINE_ID = 'engine-navigation';
export const OFFSCREEN_ID = 'offscreen-navigation';

export const AIM =
  'Reactively orchestrate browser navigation, live chrome.tabs and chrome.windows inspection/actions, and contextual NavigationSession persistence without caching stale tab or window arrays';

export const NAVIGATION_PURPOSE =
  'Enable web navigation and deterministic lifecycle control over the active browser navigation session.';

export const NAVIGATION_DEFAULT_LANGUAGE = 'es';
export const NAVIGATION_CANCEL_SENTINEL = 'cancel';
export const MAX_NAVIGATION_INSPECTION_STEPS = 1;
export const MAX_CANCELLED_CALL_IDS = 16;
export const NAVIGATION_CAPTURE_QUALITY = 60;
export const NAVIGATION_CAPTURE_MIN_INTERVAL_MS = 1200;
export const NAVIGATION_SUBVIEW_PATH_SUFFIX_PATTERN =
  /\/(?:fotos?|imagenes?|photos?|images?|planos?|floorplans?|multimedia|galeria|gallery|mapa|map)(?:\/\d+)?\/?$/i;

export const DEFAULT_SEARCH_ENGINE_BASE_URL = 'https://www.google.com/search?q=';

export const NAVIGATION_SESSION_STORAGE_KEY = 'nhiko:navigation:session';
export const NAVIGATION_SYNC_STORAGE_KEY = 'nhiko:navigation:sync';
export const MAX_NAVIGATION_HISTORY_ENTRIES = 100;
export const MAX_PROMPT_HISTORY_ENTRIES = 8;

export const SignalType = {
  EXECUTE: 'navigation.execute',
  CANCEL: 'navigation.cancel',
  SET_SYNC: 'navigation.set-sync',
  GET_SESSION: 'navigation.get-session',
  RECORD_INTERPRETATION: 'navigation.record-interpretation',

  COMPLETED: 'navigation.completed',
  PAGE_CHANGED: 'navigation.page-changed',
  SESSION_UPDATED: 'navigation.session-updated',
  SYNC_UPDATED: 'navigation.sync-updated',
  CANCELLED: 'navigation.cancelled',
  FAILED: 'navigation.failed',
} as const;

export const DataType = {
  BODY: 'navigation.body',
  EXECUTE_PAYLOAD: 'navigation.execute.payload',
  CANCEL_PAYLOAD: 'navigation.cancel.payload',
  SET_SYNC_PAYLOAD: 'navigation.set-sync.payload',
  GET_SESSION_PAYLOAD: 'navigation.get-session.payload',
  RECORD_INTERPRETATION_PAYLOAD: 'navigation.record-interpretation.payload',

  COMPLETED_RESULT: 'navigation.completed.result',
  PAGE_CHANGED_RESULT: 'navigation.page-changed.result',
  SESSION_UPDATED_RESULT: 'navigation.session-updated.result',
  SYNC_UPDATED_RESULT: 'navigation.sync-updated.result',
  CANCELLED_RESULT: 'navigation.cancelled.result',
  FAILED_RESULT: 'navigation.failed.result',
} as const;

export const NAVIGATION_STORAGE_EVENTS = {
  CALL: 'navigation.call',
  RESULT: 'navigation.result',
  EVENT: 'navigation.event',
  TOOLS: 'navigation.tools',
} as const;

export const NAVIGATION_TOOL_NAMES = [
  'none',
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

export const NAVIGATION_INSPECTION_TOOL_NAMES = [
  'get_tabs',
  'get_active_tab',
  'get_windows',
  'get_current_window',
  'get_navigation_history',
  'capture_screen',
] as const;

export const NAVIGATION_TOOL_METADATA: Record<
  string,
  { scopes: readonly ('initial' | 'active' | 'serp' | 'followup_nav' | 'followup_portal')[]; priority: number }
> = {
  search: { scopes: ['initial', 'active', 'followup_nav', 'followup_portal'], priority: 20 },
  navigate: { scopes: ['initial', 'active', 'followup_nav', 'followup_portal'], priority: 20 },
  open_tab: { scopes: ['initial', 'active', 'followup_nav', 'followup_portal'], priority: 20 },
  capture_screen: { scopes: ['active'], priority: 35 },
  back: { scopes: ['active', 'followup_portal'], priority: 40 },
  forward: { scopes: ['active'], priority: 60 },
  reload: { scopes: ['active'], priority: 60 },
  focus_tab: { scopes: ['active'], priority: 60 },
  close_tab: { scopes: ['active'], priority: 60 },
  get_tabs: { scopes: ['initial', 'active'], priority: 70 },
  get_navigation_history: { scopes: ['initial', 'active'], priority: 70 },
} as const;

export const NAVIGATION_INTERNAL_CALL_NAMES = {
  CANCEL_NAVIGATION: 'cancel_navigation',
  RESET_EXPLORE_CONTEXT: 'reset_explore_context',
} as const;

export const PROTECTED_URL_PREFIXES = [
  'chrome://',
  'chrome-extension://',
  'chrome-untrusted://',
  'devtools://',
  'about:',
  'edge://',
  'view-source:',
] as const;

export const SEARCH_ENGINE_HOSTS = [
  'google.',
  'bing.com',
  'duckduckgo.com',
  'ecosia.org',
  'search.yahoo.com',
] as const;

export const SEARCH_QUERY_URL_PARAMS = ['q', 'query', 'search', 'p', 'text'] as const;

export const NAVIGATION_PAGE_SUMMARY_LABELS: Record<
  string,
  {
    manualPrefix: string;
    assistedPrefix: string;
    queryPrefix: string;
    contextPrefix: string;
  }
> = {
  es: {
    manualPrefix: 'El usuario ha abierto manualmente la página',
    assistedPrefix: 'Navegación cargada',
    queryPrefix: 'Búsqueda',
    contextPrefix: 'Motivo',
  },
  en: {
    manualPrefix: 'User opened page manually',
    assistedPrefix: 'Navigation loaded page',
    queryPrefix: 'Search query',
    contextPrefix: 'Reason',
  },
};

export const NAVIGATION_ACTION_SUMMARY_LABELS: Record<
  string,
  {
    defaultTemplate: string;
    getTabsTemplate: string;
    getWindowsTemplate: string;
    getHistoryTemplate: string;
    captureScreen: string;
    closeTab: string;
    focusTab: string;
    closeWindow: string;
    focusWindow: string;
  }
> = {
  es: {
    defaultTemplate: 'Acción de navegación {tool} completada.',
    getTabsTemplate: 'Pestañas web abiertas consultadas en vivo ({count} activas).',
    getWindowsTemplate: 'Ventanas normales de Chrome consultadas en vivo ({count} activas).',
    getHistoryTemplate: 'Historial contextual de navegación recuperado ({count} visitas).',
    captureScreen: 'Captura visual de la pantalla activa obtenida.',
    closeTab: 'Pestaña cerrada según tu petición.',
    focusTab: 'Foco cambiado a la pestaña solicitada.',
    closeWindow: 'Ventana cerrada según tu petición.',
    focusWindow: 'Foco cambiado a la ventana solicitada.',
  },
  en: {
    defaultTemplate: 'Navigation action {tool} completed.',
    getTabsTemplate: 'Open web tabs queried live ({count} active).',
    getWindowsTemplate: 'Open normal Chrome windows queried live ({count} active).',
    getHistoryTemplate: 'Contextual navigation history retrieved ({count} visits).',
    captureScreen: 'Live screenshot of the visible browser page captured.',
    closeTab: 'Requested browser tab closed.',
    focusTab: 'Switched focus to requested tab.',
    closeWindow: 'Requested browser window closed.',
    focusWindow: 'Switched focus to requested window.',
  },
};

export const NAVIGATION_PURE_QUERY_PATTERN =
  /\b(cuantas|cuántas|que\s+pesta|qué\s+pesta|lista|listar|dime|mostrar|muestra|ver\s+historial|what\s+tabs|list\s+tabs|how\s+many|show\s+history)\b/i;

export const NAVIGATION_FOLLOWUP_ACTION_PATTERN =
  /\b(cierra|cerrar|close|cambia|cambiar|switch|focus|vuelve|volver|abre|abrir|open|busca|buscar|search|agrupa|group|duplica|duplicate)\b/i;

export const DEFAULT_NAVIGATION_TOOLS = {
  es: [
    {
      name: 'none',
      description:
        'Select when no browser navigation, tab, or window action is needed.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'get_tabs',
      description: 'Query live open http(s) browser tabs via chrome.tabs.',
      inputSchema: {
        type: 'object',
        properties: {
          windowId: {
            type: 'integer',
            description: 'Optional normal Chrome window ID to filter tabs.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'get_active_tab',
      description: 'Query live metadata of the active tracked http(s) tab via chrome.tabs.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'get_windows',
      description: 'Query live open normal Chrome browser windows via chrome.windows.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'get_current_window',
      description: 'Query live metadata of the active normal Chrome window via chrome.windows.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'get_navigation_history',
      description: 'Read contextual visited pages, search queries, and visit reasons from NavigationSession.',
      inputSchema: {
        type: 'object',
        properties: {
          limit: {
            type: 'integer',
            description: 'Optional maximum number of most recent history entries to return.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'capture_screen',
      description:
        'Capture a live screenshot of the visible browser viewport or active visual element for multimodal visual analysis.',
      inputSchema: {
        type: 'object',
        properties: {
          focus: {
            type: 'string',
            description:
              'Optional visual question or detail requested by the user about the active viewport.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'search',
      description: 'Execute a web search with a complete query fulfilling the assigned aim.',
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Full web search query text to execute and record in history.query.',
          },
          newTab: {
            type: 'boolean',
            description: 'Set true to open results in a new tab instead of reusing currentTabId.',
          },
          windowId: {
            type: 'integer',
            description: 'Optional normal Chrome window ID when opening results in a new tab.',
          },
        },
        required: ['query'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'navigate',
      description: 'Open a direct http(s) URL in the tracked active tab or a new tab.',
      inputSchema: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description: 'Target http(s) URL or domain to load.',
          },
          newTab: {
            type: 'boolean',
            description: 'Set true to open the URL in a new tab.',
          },
          windowId: {
            type: 'integer',
            description: 'Optional normal Chrome window ID when opening the URL in a new tab.',
          },
        },
        required: ['url'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'open_tab',
      description:
        'Create a new browser tab (with an optional http(s) URL, or a clean blank new tab when url is omitted) in the active or specified normal Chrome window.',
      inputSchema: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description:
              'Optional target http(s) URL to open in the new tab. Leave empty or omit to open a clean new tab.',
          },
          active: {
            type: 'boolean',
            description: 'Whether to focus the created tab immediately.',
          },
          windowId: {
            type: 'integer',
            description: 'Optional normal Chrome window ID where the new tab should be created.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'close_tab',
      description: 'Close the specified http(s) tab or currentTabId when explicitly requested.',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: {
            type: 'integer',
            description: 'Optional Chrome tab ID to close; defaults to currentTabId.',
          },
        },
        additionalProperties: false,
      },
      annotations: { destructiveHint: true },
    },
    {
      name: 'focus_tab',
      description: 'Switch focus to an existing Chrome tab by tabId.',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: {
            type: 'integer',
            description: 'Chrome tab ID to activate and focus.',
          },
        },
        required: ['tabId'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'back',
      description: 'Navigate backward in the tracked tab history.',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: {
            type: 'integer',
            description: 'Optional Chrome tab ID; defaults to currentTabId.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'forward',
      description: 'Navigate forward in the tracked tab history.',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: {
            type: 'integer',
            description: 'Optional Chrome tab ID; defaults to currentTabId.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'reload',
      description: 'Reload the tracked browser tab.',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: {
            type: 'integer',
            description: 'Optional Chrome tab ID; defaults to currentTabId.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'duplicate_tab',
      description: 'Duplicate the specified or active tracked tab.',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: {
            type: 'integer',
            description: 'Optional Chrome tab ID to duplicate; defaults to currentTabId.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'group_tabs',
      description: 'Group multiple open Chrome tabs together.',
      inputSchema: {
        type: 'object',
        properties: {
          tabIds: {
            type: 'array',
            items: { type: 'integer' },
            description: 'Chrome tab IDs to group together.',
          },
        },
        required: ['tabIds'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'open_window',
      description: 'Open a new normal Chrome window optionally loading a URL.',
      inputSchema: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description: 'Optional http(s) URL to open in the new normal window.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'focus_window',
      description: 'Bring an existing normal Chrome window to focus by windowId.',
      inputSchema: {
        type: 'object',
        properties: {
          windowId: {
            type: 'integer',
            description: 'Chrome normal window ID to focus.',
          },
        },
        required: ['windowId'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'close_window',
      description: 'Close a normal Chrome window by windowId when explicitly requested.',
      inputSchema: {
        type: 'object',
        properties: {
          windowId: {
            type: 'integer',
            description: 'Chrome normal window ID to close.',
          },
        },
        required: ['windowId'],
        additionalProperties: false,
      },
      annotations: { destructiveHint: true },
    },
  ],
  en: [
    {
      name: 'none',
      description:
        'Select when no browser navigation, tab, or window action is needed.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'get_tabs',
      description: 'Query live open http(s) browser tabs via chrome.tabs.',
      inputSchema: {
        type: 'object',
        properties: {
          windowId: {
            type: 'integer',
            description: 'Optional normal Chrome window ID to filter tabs.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'get_active_tab',
      description: 'Query live metadata of the active tracked http(s) tab via chrome.tabs.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'get_windows',
      description: 'Query live open normal Chrome browser windows via chrome.windows.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'get_current_window',
      description: 'Query live metadata of the active normal Chrome window via chrome.windows.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'get_navigation_history',
      description: 'Read contextual visited pages, search queries, and visit reasons from NavigationSession.',
      inputSchema: {
        type: 'object',
        properties: {
          limit: {
            type: 'integer',
            description: 'Optional maximum number of most recent history entries to return.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'capture_screen',
      description:
        'Capture a live screenshot of the visible browser viewport or active visual element for multimodal visual analysis.',
      inputSchema: {
        type: 'object',
        properties: {
          focus: {
            type: 'string',
            description:
              'Optional visual question or detail requested by the user about the active viewport.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'search',
      description: 'Execute a web search with a complete query fulfilling the assigned aim.',
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Full web search query text to execute and record in history.query.',
          },
          newTab: {
            type: 'boolean',
            description: 'Set true to open results in a new tab instead of reusing currentTabId.',
          },
          windowId: {
            type: 'integer',
            description: 'Optional normal Chrome window ID when opening results in a new tab.',
          },
        },
        required: ['query'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'navigate',
      description: 'Open a direct http(s) URL in the tracked active tab or a new tab.',
      inputSchema: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description: 'Target http(s) URL or domain to load.',
          },
          newTab: {
            type: 'boolean',
            description: 'Set true to open the URL in a new tab.',
          },
          windowId: {
            type: 'integer',
            description: 'Optional normal Chrome window ID when opening the URL in a new tab.',
          },
        },
        required: ['url'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'open_tab',
      description:
        'Create a new browser tab (with an optional http(s) URL, or a clean blank new tab when url is omitted) in the active or specified normal Chrome window.',
      inputSchema: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description:
              'Optional target http(s) URL to open in the new tab. Leave empty or omit to open a clean new tab.',
          },
          active: {
            type: 'boolean',
            description: 'Whether to focus the created tab immediately.',
          },
          windowId: {
            type: 'integer',
            description: 'Optional normal Chrome window ID where the new tab should be created.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'close_tab',
      description: 'Close the specified http(s) tab or currentTabId when explicitly requested.',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: {
            type: 'integer',
            description: 'Optional Chrome tab ID to close; defaults to currentTabId.',
          },
        },
        additionalProperties: false,
      },
      annotations: { destructiveHint: true },
    },
    {
      name: 'focus_tab',
      description: 'Switch focus to an existing Chrome tab by tabId.',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: {
            type: 'integer',
            description: 'Chrome tab ID to activate and focus.',
          },
        },
        required: ['tabId'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'back',
      description: 'Navigate backward in the tracked tab history.',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: {
            type: 'integer',
            description: 'Optional Chrome tab ID; defaults to currentTabId.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'forward',
      description: 'Navigate forward in the tracked tab history.',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: {
            type: 'integer',
            description: 'Optional Chrome tab ID; defaults to currentTabId.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'reload',
      description: 'Reload the tracked browser tab.',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: {
            type: 'integer',
            description: 'Optional Chrome tab ID; defaults to currentTabId.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'duplicate_tab',
      description: 'Duplicate the specified or active tracked tab.',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: {
            type: 'integer',
            description: 'Optional Chrome tab ID to duplicate; defaults to currentTabId.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'group_tabs',
      description: 'Group multiple open Chrome tabs together.',
      inputSchema: {
        type: 'object',
        properties: {
          tabIds: {
            type: 'array',
            items: { type: 'integer' },
            description: 'Chrome tab IDs to group together.',
          },
        },
        required: ['tabIds'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'open_window',
      description: 'Open a new normal Chrome window optionally loading a URL.',
      inputSchema: {
        type: 'object',
        properties: {
          url: {
            type: 'string',
            description: 'Optional http(s) URL to open in the new normal window.',
          },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'focus_window',
      description: 'Bring an existing normal Chrome window to focus by windowId.',
      inputSchema: {
        type: 'object',
        properties: {
          windowId: {
            type: 'integer',
            description: 'Chrome normal window ID to focus.',
          },
        },
        required: ['windowId'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'close_window',
      description: 'Close a normal Chrome window by windowId when explicitly requested.',
      inputSchema: {
        type: 'object',
        properties: {
          windowId: {
            type: 'integer',
            description: 'Chrome normal window ID to close.',
          },
        },
        required: ['windowId'],
        additionalProperties: false,
      },
      annotations: { destructiveHint: true },
    },
  ],
} as const;
