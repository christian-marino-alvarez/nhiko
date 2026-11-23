import type { NavigationBody, NavigationToolDefinition } from './types.mts';

export const NAVIGATION_UCA_ID = 'navigation';

export const DEFAULT_SEARCH_ENGINE_URL = 'https://www.google.com/search?q=';
export const DEFAULT_MAX_HISTORY_ENTRIES = 50;
export const NAVIGATION_STORAGE_KEY = 'nhiko:navigation:history';
export const NAVIGATION_SESSION_STORAGE_KEY = 'nhiko:navigation:session';

export const KNOWN_REAL_ESTATE_PORTAL_URLS: Record<string, string> = {
  idealista: 'https://www.idealista.com/',
  fotocasa: 'https://www.fotocasa.es/',
  pisos: 'https://www.pisos.com/',
  'pisos.com': 'https://www.pisos.com/',
  habitaclia: 'https://www.habitaclia.com/',
  yaencontre: 'https://www.yaencontre.com/',
  indomio: 'https://www.indomio.es/',
  tucasa: 'https://www.tucasa.com/',
};

export const DEFAULT_NAVIGATION_BODY: NavigationBody = {
  activeTabId: undefined,
  activeWindowId: undefined,
  workingTabId: undefined,
  currentUrl: undefined,
  currentTitle: undefined,
  currentDomain: undefined,
  status: undefined,
  history: [],
  openTabs: [],
  lastRecordedEntry: undefined,
  lastSessionSnapshot: undefined,
  lastNavigationChanged: undefined,
  lastNavigationChangedKey: undefined,
  lastTabsResult: undefined,
  tabsResultEventId: 0,
  lastHistoryResult: undefined,
  historyResultEventId: 0,
  historyClearedEventId: 0,
  sessionResultEventId: 0,
  pendingEngineCommand: undefined,
  lastProcessedCallId: undefined,
  lastError: undefined,
  isExploring: false,
  pendingNavigation: undefined,
};

export const DEFAULT_NAVIGATION_TOOLS: Record<string, readonly NavigationToolDefinition[]> = {
  es: [
    {
      name: 'navigate',
      description: 'Cargar una dirección web completa (URL literal o dominio explícito) en la pestaña de trabajo',
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string' },
          portal: { type: 'string' },
          newTab: { type: 'boolean' },
          tabId: { type: 'number' },
        },
        required: ['url'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'search',
      description: 'Buscar viviendas o información en el buscador web combinando consulta, localidad y portal si se indicó',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          location: { type: 'string' },
          portal: { type: 'string' },
          newTab: { type: 'boolean' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'open_tab',
      description: 'Abrir una pestaña adicional con una URL explícita (en primer plano o segundo plano para comparar) o enfocar si ya existe',
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string' },
          active: { type: 'boolean' },
          pinned: { type: 'boolean' },
        },
        required: ['url'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'back',
      description: 'Retroceder a la página o listado anterior en el historial de la pestaña de trabajo',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'forward',
      description: 'Avanzar a la página siguiente en el historial de la pestaña de trabajo',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'reload',
      description: 'Recargar la pestaña web activa para refrescar listados o resolver fallos de carga',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
          bypassCache: { type: 'boolean' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'close_tab',
      description: 'Cerrar una pestaña concreta por ID, coincidencia de título/URL o la pestaña activa',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
          query: { type: 'string' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, consequentialHint: true },
    },
    {
      name: 'focus',
      description: 'Cambiar el foco y traer al primer plano una pestaña o ventana abierta por ID, título o dominio',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
          windowId: { type: 'number' },
          query: { type: 'string' },
          url: { type: 'string' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'duplicate_tab',
      description: 'Duplicar la pestaña web activa para conservar un anuncio abierto mientras se sigue explorando',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'group_tabs',
      description: 'Agrupar pestañas abiertas de viviendas o de un mismo portal/zona en el navegador',
      inputSchema: {
        type: 'object',
        properties: {
          tabIds: { type: 'array', items: { type: 'number' } },
          query: { type: 'string' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'get_history',
      description: 'Consultar el historial reciente de páginas y portales visitados en la sesión de navegación',
      inputSchema: {
        type: 'object',
        properties: {
          limit: { type: 'number' },
          query: { type: 'string' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'get_tabs',
      description: 'Listar las pestañas web abiertas actualmente en el navegador con su título, URL e ID',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          domain: { type: 'string' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'get_windows',
      description: 'Consultar las ventanas abiertas del navegador y sus pestañas',
      inputSchema: {
        type: 'object',
        properties: {
          populate: { type: 'boolean' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
  ],
  en: [
    {
      name: 'navigate',
      description: 'Load an explicit full URL or requested domain in the working tab',
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string' },
          portal: { type: 'string' },
          newTab: { type: 'boolean' },
          tabId: { type: 'number' },
        },
        required: ['url'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'search',
      description: 'Search the web for properties combining query, location, and explicitly requested portal',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          location: { type: 'string' },
          portal: { type: 'string' },
          newTab: { type: 'boolean' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'open_tab',
      description: 'Open an extra tab with an explicit URL (foreground or background comparison) or focus an existing matching tab',
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string' },
          active: { type: 'boolean' },
          pinned: { type: 'boolean' },
        },
        required: ['url'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, untrustedContentHint: true },
    },
    {
      name: 'back',
      description: 'Navigate back to the previous page in the working tab history',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'forward',
      description: 'Navigate forward in the working tab history',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'reload',
      description: 'Reload the active web tab',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
          bypassCache: { type: 'boolean' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'close_tab',
      description: 'Close a tab by ID, title/URL query, or the active working tab',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
          query: { type: 'string' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, consequentialHint: true },
    },
    {
      name: 'focus',
      description: 'Focus an open tab or browser window by tabId, windowId, query, or URL',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
          windowId: { type: 'number' },
          query: { type: 'string' },
          url: { type: 'string' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'duplicate_tab',
      description: 'Duplicate the active web tab to preserve a listing',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'group_tabs',
      description: 'Group open browser tabs matching IDs or query',
      inputSchema: {
        type: 'object',
        properties: {
          tabIds: { type: 'array', items: { type: 'number' } },
          query: { type: 'string' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false },
    },
    {
      name: 'get_history',
      description: 'Read recent navigation session history entries',
      inputSchema: {
        type: 'object',
        properties: {
          limit: { type: 'number' },
          query: { type: 'string' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'get_tabs',
      description: 'List currently open web tabs',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          domain: { type: 'string' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
    {
      name: 'get_windows',
      description: 'Inspect open browser windows and their tabs',
      inputSchema: {
        type: 'object',
        properties: {
          populate: { type: 'boolean' },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
    },
  ],
};

export const INVALID_SEARCH_PORTAL_PLACEHOLDERS: readonly string[] = [
  'portal',
  'web',
  'site',
  'website',
  'internet',
  'buscador',
  'search',
  'google',
  'ninguno',
  'none',
  'cualquiera',
  'any',
];

export const NAVIGATION_PORTAL_BRAND_HOSTS: readonly string[] = [
  'idealista',
  'fotocasa',
  'pisos',
  'yaencontre',
  'habitaclia',
  'tucasa',
  'indomio',
  'kyero',
  'milanuncios',
];

export const NAVIGATION_DEFAULT_FALLBACK_QUERY: Record<string, string> = {
  es: 'vivienda',
  en: 'housing',
  de: 'immobilie',
  fr: 'logement',
  ja: '住宅',
};
