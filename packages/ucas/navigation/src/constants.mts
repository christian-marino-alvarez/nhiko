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
      description: 'Cargar una página o portal web en el navegador (si newTab es false reutiliza la pestaña web activa)',
      parameters: {
        url: 'string (URL web completa hacia la que navegar)',
        newTab: 'boolean (opcional, false para reutilizar la pestaña web activa; por defecto abre nueva pestaña)',
      },
      context: 'Navegador web listo para abrir un portal, página o anuncio inmobiliario',
      intention: 'El usuario pide explícitamente abrir, ir o navegar a un portal web o URL específica',
      proposito: 'Cargar directamente la página web o portal solicitado en el navegador',
    },
    {
      name: 'search',
      description: 'Buscar pisos, viviendas o términos en la web mediante el navegador abriendo los resultados',
      parameters: {
        query: 'string (términos de búsqueda con zona, barrio, portal o criterio)',
        newTab: 'boolean (opcional, false para reutilizar la pestaña web activa)',
      },
      context: 'Cualquier momento donde el usuario busca pisos o información en una zona o portal',
      intention: 'El usuario quiere buscar o ver resultados disponibles en un área geográfica o portal',
      proposito: 'Buscar en la web y abrir los resultados en el navegador',
    },
    {
      name: 'open_tab',
      description: 'Abrir una pestaña con la URL indicada o enfocarla si ya está abierta',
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
      parameters: {},
      context: 'Historial con páginas anteriores',
      intention: 'El usuario quiere regresar a la vista anterior o desestimar el anuncio actual',
      proposito: 'Volver a la página o listado previo en el navegador',
    },
    {
      name: 'forward',
      description: 'Avanzar a la página siguiente en el historial de navegación',
      parameters: {},
      context: 'Historial con páginas siguientes',
      intention: 'El usuario quiere avanzar a la página posterior',
      proposito: 'Avanzar a la página siguiente en el navegador',
    },
    {
      name: 'reload',
      description: 'Recargar la página web activa para actualizar datos o refrescar la vista',
      parameters: {},
      context: 'Página activa con error de carga o datos desactualizados',
      intention: 'El usuario pide refrescar o recargar la página',
      proposito: 'Recargar la página web activa',
    },
    {
      name: 'close_tab',
      description: 'Cerrar una pestaña concreta del navegador o la pestaña activa si no se especifica tabId',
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
      parameters: {},
      context: 'El usuario pregunta qué pestañas tiene abiertas',
      intention: 'El usuario quiere listar las pestañas abiertas actualmente',
      proposito: 'Consultar todas las pestañas abiertas del navegador',
    },
  ],
  en: [
    {
      name: 'navigate',
      description: 'Load a web page or portal in the browser (set newTab=false to reuse the active web tab)',
      parameters: {
        url: 'string (full target web URL)',
        newTab: 'boolean (optional, false to reuse the active web tab; defaults to opening a new tab)',
      },
      context: 'Browser ready to open a real estate portal, listing or web page',
      intention: 'User explicitly asks to open, go to or navigate to a specific website or URL',
      proposito: 'Directly load the requested web page or portal in the browser',
    },
    {
      name: 'search',
      description: 'Search for properties, homes or terms on the web using the browser',
      parameters: {
        query: 'string (search terms including area, neighborhood, portal or criteria)',
        newTab: 'boolean (optional, false to reuse the active web tab)',
      },
      context: 'Any moment when the user searches for homes or information in an area or portal',
      intention: 'User wants to search or browse results for a location or portal',
      proposito: 'Search the web and open results in the browser',
    },
    {
      name: 'open_tab',
      description: 'Open a tab with the given URL or focus it if already open',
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
      parameters: {},
      context: 'History with previous pages',
      intention: 'User wants to return to the previous page or dismiss the current listing',
      proposito: 'Navigate back in the browser history',
    },
    {
      name: 'forward',
      description: 'Go forward to the next page in browser history',
      parameters: {},
      context: 'History with forward pages',
      intention: 'User wants to advance to the next page',
      proposito: 'Navigate forward in the browser history',
    },
    {
      name: 'reload',
      description: 'Reload the active web page to refresh data or fix display',
      parameters: {},
      context: 'Active page with stale data or load error',
      intention: 'User asks to refresh or reload the page',
      proposito: 'Reload the active web page',
    },
    {
      name: 'close_tab',
      description: 'Close a specific browser tab or the active tab if tabId is omitted',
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
      parameters: {},
      context: 'User asks which tabs are currently open',
      intention: 'User wants to list all open browser tabs',
      proposito: 'Query all open browser tabs',
    },
  ],
};
