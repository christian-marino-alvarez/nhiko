import type { NavigationBody, NavigationToolDefinition } from './types.mts';

export const NAVIGATION_UCA_ID = 'navigation';

export const DEFAULT_SEARCH_ENGINE_URL = 'https://www.google.com/search?q=';
export const DEFAULT_MAX_HISTORY_ENTRIES = 50;
export const NAVIGATION_STORAGE_KEY = 'nhiko:navigation:history';
export const NAVIGATION_SESSION_STORAGE_KEY = 'nhiko:navigation:session';

export const DEFAULT_NAVIGATION_BODY: NavigationBody = {
  activeTabId: undefined,
  activeWindowId: undefined,
  currentUrl: undefined,
  currentTitle: undefined,
  status: undefined,
  history: [],
  openTabs: [],
  lastRecordedEntry: undefined,
  lastSessionSnapshot: undefined,
  lastError: undefined,
  isExploring: false,
};

export const DEFAULT_NAVIGATION_TOOLS: Record<string, readonly NavigationToolDefinition[]> = {
  es: [
    {
      name: 'navigate',
      description: 'Cargar directamente una dirección web completa (URL) ya conocida en el navegador',
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string' },
          newTab: { type: 'boolean' },
        },
        required: ['url'],
        additionalProperties: false,
      },
      parameters: {
        url: 'string (URL web completa del sitio o página solicitada)',
        newTab: 'boolean (opcional, true solo para abrir en otra pestaña; por defecto reutiliza la pestaña web activa)',
      },
      context: 'Ya se conoce o se ha indicado una dirección web o URL completa a la que ir directamente',
      intention: 'El usuario pide abrir una URL o dirección web exacta ya conocida',
      proposito: 'Cargar directamente el destino web cuando ya se dispone de su URL completa',
    },
    {
      name: 'search',
      description: 'Buscar en el navegador con una consulta de texto cuando el usuario pide buscar viviendas o nombra un sitio/plataforma sin dar su URL completa',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          newTab: { type: 'boolean' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      parameters: {
        query: 'string (criterios completos y nombre de plataforma si fue mencionado, combinados en texto)',
        newTab: 'boolean (opcional, true solo para abrir en otra pestaña; por defecto reutiliza la pestaña web activa)',
      },
      context: 'El usuario pide buscar viviendas o nombra un portal o plataforma sin proporcionar su dirección URL completa',
      intention: 'El usuario quiere buscar resultados en la web o localizar una plataforma nombrada sin URL exacta',
      proposito: 'Consultar resultados web en el buscador para localizar el sitio o los listados solicitados',
    },
    {
      name: 'open_tab',
      description: 'Abrir una pestaña con la URL indicada o enfocarla si ya está abierta',
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string' },
        },
        required: ['url'],
        additionalProperties: false,
      },
      parameters: {
        url: 'string (URL web a abrir o enfocar en el navegador)',
      },
      context: 'Navegador con pestañas abiertas donde se desea abrir o traer al frente una URL',
      intention: 'El usuario pide abrir otra pestaña o cambiar a una página ya abierta',
      proposito: 'Abrir una pestaña nueva o enfocar la existente si ya coincide con la URL',
    },
    {
      name: 'back',
      description: 'Volver a la página o listado previo en el historial de navegación',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      parameters: {},
      context: 'Historial con páginas anteriores',
      intention: 'El usuario quiere regresar a la vista anterior o desestimar el anuncio actual',
      proposito: 'Volver a la página o listado previo en el navegador',
    },
    {
      name: 'forward',
      description: 'Avanzar a la página siguiente en el historial de navegación',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      parameters: {},
      context: 'Historial con páginas siguientes',
      intention: 'El usuario quiere avanzar a la página posterior',
      proposito: 'Avanzar a la página siguiente en el navegador',
    },
    {
      name: 'reload',
      description: 'Recargar la página web activa para actualizar datos o refrescar la vista',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      parameters: {},
      context: 'Página activa con error de carga o datos desactualizados',
      intention: 'El usuario pide refrescar o recargar la página',
      proposito: 'Recargar la página web activa',
    },
    {
      name: 'close_tab',
      description: 'Cerrar una pestaña concreta del navegador o la pestaña activa si no se especifica tabId',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
        },
        additionalProperties: false,
      },
      parameters: {
        tabId: 'number (opcional, ID de la pestaña a cerrar)',
      },
      context: 'Pestaña o portal que el usuario ya no desea tener abierto',
      intention: 'El usuario pide cerrar la pestaña actual, una pestaña específica o salir',
      proposito: 'Cerrar la pestaña indicada en el navegador',
    },
    {
      name: 'focus',
      description: 'Enfocar y traer al primer plano del sistema operativo una pestaña o ventana específica',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
          windowId: { type: 'number' },
          query: { type: 'string' },
        },
        additionalProperties: false,
      },
      parameters: {
        tabId: 'number (opcional, ID de la pestaña a enfocar)',
        windowId: 'number (opcional, ID de la ventana a enfocar)',
        query: 'string (opcional, nombre o término de búsqueda para localizar la pestaña)',
      },
      context: 'El usuario tiene varias pestañas o ventanas abiertas y quiere cambiar a una concreta',
      intention: 'El usuario pide enfocar, cambiar a o traer al frente una pestaña o ventana abierta',
      proposito: 'Activar y traer al primer plano la pestaña o ventana solicitada',
    },
    {
      name: 'get_history',
      description: 'Consultar el historial reciente de páginas visitadas por el usuario',
      inputSchema: {
        type: 'object',
        properties: {
          limit: { type: 'number' },
        },
        additionalProperties: false,
      },
      parameters: {
        limit: 'number (opcional, número máximo de entradas a recuperar)',
      },
      context: 'El usuario pregunta qué páginas o anuncios ha visto recientemente',
      intention: 'El usuario quiere recordar o listar los últimos portales o viviendas visitadas',
      proposito: 'Obtener el historial reciente de navegación de la sesión',
    },
    {
      name: 'get_windows',
      description: 'Consultar todas las ventanas abiertas del navegador y sus pestañas',
      inputSchema: {
        type: 'object',
        properties: {
          populate: { type: 'boolean' },
        },
        additionalProperties: false,
      },
      parameters: {
        populate: 'boolean (opcional, incluir pestañas de cada ventana)',
      },
      context: 'El usuario pregunta qué ventanas o pestañas tiene abiertas en el navegador',
      intention: 'El usuario quiere conocer el estado de sus ventanas abiertas',
      proposito: 'Listar las ventanas del navegador y su contenido',
    },
    {
      name: 'get_tabs',
      description: 'Consultar todas las pestañas abiertas en el navegador',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      parameters: {},
      context: 'El usuario pregunta qué pestañas tiene abiertas',
      intention: 'El usuario quiere listar las pestañas abiertas actualmente',
      proposito: 'Consultar todas las pestañas abiertas del navegador',
    },
  ],
  en: [
    {
      name: 'navigate',
      description: 'Directly load a known full web URL in the browser',
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string' },
          newTab: { type: 'boolean' },
        },
        required: ['url'],
        additionalProperties: false,
      },
      parameters: {
        url: 'string (full web URL of the requested site or page)',
        newTab: 'boolean (optional, true only to open a separate tab; reuses the active web tab by default)',
      },
      context: 'A complete web URL is already known or provided by the user or active state',
      intention: 'User asks to open an exact, known web URL',
      proposito: 'Load the requested destination directly when its full URL is already known',
    },
    {
      name: 'search',
      description: 'Search in the browser with a text query when the user asks to search or names a platform/site without giving a full URL',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          newTab: { type: 'boolean' },
        },
        required: ['query'],
        additionalProperties: false,
      },
      parameters: {
        query: 'string (combined search terms and platform name if mentioned, in plain text)',
        newTab: 'boolean (optional, true only to open a separate tab; reuses the active web tab by default)',
      },
      context: 'User wants to search for homes or reach a named platform/site without providing a complete URL',
      intention: 'User asks to search the web or find a named platform/site without an exact URL',
      proposito: 'Search the web and open results in the browser to locate the site or listings',
    },
    {
      name: 'open_tab',
      description: 'Open a tab with the given URL or focus it if already open',
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string' },
        },
        required: ['url'],
        additionalProperties: false,
      },
      parameters: {
        url: 'string (target web URL to open or focus)',
      },
      context: 'Browser with open tabs where the user wants to open or focus a URL',
      intention: 'User asks to open another tab or switch to an already open page',
      proposito: 'Open a new tab or focus an existing matching tab',
    },
    {
      name: 'back',
      description: 'Go back to the previous page or listing in browser history',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      parameters: {},
      context: 'History with previous pages',
      intention: 'User wants to return to the previous page or dismiss the current listing',
      proposito: 'Navigate back in the browser history',
    },
    {
      name: 'forward',
      description: 'Go forward to the next page in browser history',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      parameters: {},
      context: 'History with forward pages',
      intention: 'User wants to advance to the next page',
      proposito: 'Navigate forward in the browser history',
    },
    {
      name: 'reload',
      description: 'Reload the active web page to refresh data or fix display',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      parameters: {},
      context: 'Active page with stale data or load error',
      intention: 'User asks to refresh or reload the page',
      proposito: 'Reload the active web page',
    },
    {
      name: 'close_tab',
      description: 'Close a specific browser tab or the active tab if tabId is omitted',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
        },
        additionalProperties: false,
      },
      parameters: {
        tabId: 'number (optional, ID of the tab to close)',
      },
      context: 'Tab or portal the user no longer needs open',
      intention: 'User asks to close the current or a specific tab',
      proposito: 'Close the specified browser tab',
    },
    {
      name: 'focus',
      description: 'Focus and bring a specific browser tab or window to the foreground',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
          windowId: { type: 'number' },
          query: { type: 'string' },
        },
        additionalProperties: false,
      },
      parameters: {
        tabId: 'number (optional, tab ID to focus)',
        windowId: 'number (optional, window ID to focus)',
        query: 'string (optional, search term or name to match the tab)',
      },
      context: 'User has multiple tabs or windows open and wants to switch to a specific one',
      intention: 'User asks to focus or switch to an open tab or window',
      proposito: 'Activate and bring the requested tab or window to the foreground',
    },
    {
      name: 'get_history',
      description: 'Query the user recent browsing history',
      inputSchema: {
        type: 'object',
        properties: {
          limit: { type: 'number' },
        },
        additionalProperties: false,
      },
      parameters: {
        limit: 'number (optional, max entries to return)',
      },
      context: 'User asks which pages or listings they recently visited',
      intention: 'User wants to recall or list recently visited portals or properties',
      proposito: 'Retrieve recent session browsing history',
    },
    {
      name: 'get_windows',
      description: 'Query all open browser windows and their tabs',
      inputSchema: {
        type: 'object',
        properties: {
          populate: { type: 'boolean' },
        },
        additionalProperties: false,
      },
      parameters: {
        populate: 'boolean (optional, include tabs in each window)',
      },
      context: 'User asks which browser windows or tabs are open',
      intention: 'User wants to inspect open browser windows',
      proposito: 'List open browser windows and their tabs',
    },
    {
      name: 'get_tabs',
      description: 'Query all open tabs in the browser',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
      parameters: {},
      context: 'User asks which tabs are currently open',
      intention: 'User wants to list all open browser tabs',
      proposito: 'Query all open browser tabs',
    },
  ],
};

export const DEFAULT_NAVIGATION_LLM_TEMPERATURE = 0.2;
export const DEFAULT_NAVIGATION_LLM_TOP_K = 20;
export const NAVIGATION_ACTION_STAGGER_MS = 120;
export const NAVIGATION_PAGE_READY_TIMEOUT_MS = 6000;

export const NAVIGATION_LLM_SYSTEM_PREAMBLE = `Eres el planificador técnico de navegación y DOM de Nhiko.
Tu única función es traducir una intención operativa del usuario ("proposito", "intencion", "context") y el estado real del navegador y del DOM en una lista JSON exacta de acciones ejecutables: { "actions": [...] }.

Workflow obligatorio en TODAS las iteraciones de navegación:
1. Analiza "proposito", "intencion", "context" junto a la fase actual ("SIN_WEB", "EN_BUSCADOR", "EN_PORTAL") y el catálogo DOM disponible.
2. Pestaña única por defecto: opera SIEMPRE sobre la pestaña de trabajo activa (newTab: false). PROHIBIDO usar "open_tab" o newTab: true salvo que el usuario pida explícitamente abrir otra pestaña o ventana nueva.
3. Ejecuta según la fase:
   - Si la fase es "SIN_WEB": emite UNA única acción ("search" o "navigate"). Nunca combines "navigate" y "search" a la vez.
   - Si la fase es "EN_BUSCADOR": PROHIBIDO repetir "search" con la misma consulta si ya ves resultados en el catálogo DOM. Si el usuario nombra un portal o resultado visible (ej. "idealista", "fotocasa", "pisos.com"), usa OBLIGATORIAMENTE "click_element" sobre el enlace correspondiente del catálogo DOM (prohibido inventar URLs con "navigate"). Solo usa "search" si cambia por completo de ciudad o tipo de búsqueda.
   - Si la fase es "EN_PORTAL": interactúa con controles visibles del DOM ("click_element", "fill_input" con "submit": true, "filter_page", "select_option", "scroll_page"). PROHIBIDO volver atrás a Google con "search" salvo petición explícita del usuario. Si pide volver a la página anterior ("vuelve", "atrás", "esa página"), usa "back" en lugar de construir URLs manuales.
4. Tras la carga o interacción, el sistema inspeccionará el DOM actualizado para presentar opciones al usuario.

Reglas estrictas adicionales:
- No converses ni expliques nada fuera del JSON.
- Devuelve {"actions": []} si la intención es conversacional, o si en "EN_PORTAL" es demasiado vaga ("explorar resultados") sin pedir clic, filtro, retroceso o cambio explícito de portal/búsqueda.
- PROHIBIDO inventar portales, URLs o municipios/ubicaciones no presentes en la intención ni en el catálogo DOM. Si pide abrir un portal nombrado desde "SIN_WEB" o cambiar directamente de sitio (Fotocasa -> https://www.fotocasa.es/, pisos.com -> https://www.pisos.com/, idealista -> https://www.idealista.com/), usa "navigate"; si da criterios de búsqueda desde "SIN_WEB", usa "search" con la consulta real completa.`;
