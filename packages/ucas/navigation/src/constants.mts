import type { NavigationBody } from './types.mts';
import type { NavigationToolDefinition } from './schema.mts';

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
      description: 'Cargar una página o portal web en el navegador (si newTab es true abre en pestaña separada)',
      parameters: {
        url: 'string (URL web completa hacia la que navegar)',
        newTab: 'boolean (opcional, true si se desea abrir en otra pestaña sin cerrar la actual)',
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
        newTab: 'boolean (opcional, true para abrir en nueva pestaña)',
      },
      context: 'Cualquier momento donde el usuario busca pisos o información en una zona o portal',
      intention: 'El usuario quiere buscar o ver resultados disponibles en un área geográfica o portal',
      proposito: 'Buscar en la web y abrir los resultados en el navegador',
    },
    {
      name: 'open_tab',
      description: 'Abrir una NUEVA pestaña independiente en el navegador con la URL indicada',
      parameters: {
        url: 'string (URL web a abrir en la nueva pestaña)',
      },
      context: 'Navegador con pestañas abiertas donde se desea conservar la actual y abrir otra al lado',
      intention: 'El usuario pide abrir otra pestaña, una nueva pestaña o comparar páginas simultáneamente',
      proposito: 'Abrir una nueva pestaña independiente en el navegador',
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
      context: 'Usuario con múltiples ventanas o pestañas que desea enfocar, ver o traer al frente',
      intention: 'El usuario pide enfocar o ver una ventana o pestaña concreta',
      proposito: 'Activar la pestaña seleccionada y traer su ventana al primer plano del sistema operativo',
    },
    {
      name: 'get_history',
      description: 'Consultar las páginas y portales recientemente navegados y registrados por el usuario',
      parameters: {
        limit: 'number (opcional, número máximo de entradas a recuperar, por defecto 10)',
      },
      context: 'Usuario que pregunta dónde ha estado o qué páginas ha visitado recientemente',
      intention: 'El usuario pregunta por su historial de navegación o páginas visitadas',
      proposito: 'Recuperar el registro cronológico de navegación del usuario',
    },
    {
      name: 'get_windows',
      description: 'Consultar cuántas ventanas del navegador hay abiertas y qué pestañas contiene cada ventana',
      parameters: {
        populate: 'boolean (opcional, true por defecto para incluir las pestañas de cada ventana)',
      },
      context: 'Usuario preguntando cuántas ventanas tiene abiertas o qué hay en cada ventana',
      intention: 'El usuario pide conocer las ventanas abiertas o su estado actual en el navegador',
      proposito: 'Consultar el listado real de ventanas abiertas y sus pestañas mediante chrome.windows',
    },
    {
      name: 'get_tabs',
      description: 'Consultar todas las pestañas abiertas actualmente en el navegador (título, URL, activa y ventana)',
      parameters: {},
      context: 'Usuario preguntando cuántas pestañas tiene abiertas o qué páginas están cargadas',
      intention: 'El usuario pide saber cuántas o cuáles pestañas están abiertas en el navegador',
      proposito: 'Consultar el listado real de pestañas abiertas mediante chrome.tabs',
    },
  ],
  en: [
    {
      name: 'navigate',
      description: 'Navigate to a specific webpage URL or portal in the browser',
      parameters: {
        url: 'string (full destination URL)',
        newTab: 'boolean (optional, true to open in new tab without overwriting)',
      },
      context: 'Web browser ready to open portals or property pages',
      intention: 'User explicitly asks to open, go to, or navigate to a portal or URL',
      proposito: 'Directly load the requested portal or webpage in the browser',
    },
    {
      name: 'search',
      description: 'Search for properties or topics on the web and open the results in the browser',
      parameters: {
        query: 'string (search query with location, neighborhood, or portal)',
        newTab: 'boolean (optional, true to open in new tab)',
      },
      context: 'Whenever the user searches for properties or information',
      intention: 'User wants to search or see listings available in a location or portal',
      proposito: 'Search the web and open results in the browser',
    },
    {
      name: 'open_tab',
      description: 'Open a NEW independent tab in the browser with the given URL',
      parameters: {
        url: 'string (destination URL to open in a new tab)',
      },
      context: 'Browser with tabs open where user wants to keep current tab and open another alongside',
      intention: 'User asks to open another tab, a new tab, or compare portals simultaneously',
      proposito: 'Open a new independent tab in the browser',
    },
    {
      name: 'back',
      description: 'Navigate back to the previous page in browser history',
      parameters: {},
      context: 'Browser history with prior pages',
      intention: 'User wants to go back to previous page or listing',
      proposito: 'Return to previous page or listing in browser',
    },
    {
      name: 'forward',
      description: 'Navigate forward to the next page in browser history',
      parameters: {},
      context: 'Browser history with next pages',
      intention: 'User wants to go forward in navigation history',
      proposito: 'Navigate forward to the next page in browser',
    },
    {
      name: 'reload',
      description: 'Reload the active webpage to refresh data or recover from an error',
      parameters: {},
      context: 'Active webpage with loading error or stale data',
      intention: 'User asks to refresh or reload the page',
      proposito: 'Reload active webpage to update data',
    },
    {
      name: 'close_tab',
      description: 'Close a specific browser tab or the active tab if tabId is omitted',
      parameters: {
        tabId: 'number (optional, ID of the tab to close)',
      },
      context: 'Tabs or portals that the user no longer wants to keep open',
      intention: 'User asks to close the current tab, a specific tab, or exit',
      proposito: 'Close the specified tab in the browser',
    },
    {
      name: 'focus',
      description: 'Focus and bring to front of the OS a specific browser tab or window',
      parameters: {
        tabId: 'number (optional, tab ID to focus)',
        windowId: 'number (optional, window ID to bring to front)',
        query: 'string (optional, portal name or search term)',
      },
      context: 'User with multiple tabs or windows who wants to bring one to front',
      intention: 'User asks to focus or view a specific window or tab',
      proposito: 'Activate selected tab and bring its parent window to the OS foreground',
    },
    {
      name: 'get_history',
      description: 'Retrieve recently visited and recorded pages and portals by the user',
      parameters: {
        limit: 'number (optional, max number of entries to retrieve, default 10)',
      },
      context: 'User asking where they have been or what pages they visited recently',
      intention: 'User asks about their navigation history or visited pages',
      proposito: 'Retrieve chronological user navigation record',
    },
    {
      name: 'get_windows',
      description: 'Query how many browser windows are currently open and which tabs belong to each window',
      parameters: {
        populate: 'boolean (optional, true by default to include tabs per window)',
      },
      context: 'User asking how many windows are open or what is in each window',
      intention: 'User asks about open browser windows',
      proposito: 'Query active browser windows and their tabs via chrome.windows',
    },
    {
      name: 'get_tabs',
      description: 'Query all currently open browser tabs (title, URL, active status and windowId)',
      parameters: {},
      context: 'User asking how many tabs are open or which pages are currently loaded',
      intention: 'User asks about open browser tabs',
      proposito: 'Query active browser tabs via chrome.tabs',
    },
  ],
};

export function getNavigationTools(lang: string = 'es'): readonly NavigationToolDefinition[] {
  const normalized = (lang ?? 'es').split('-')[0].toLowerCase();
  return DEFAULT_NAVIGATION_TOOLS[normalized] ?? DEFAULT_NAVIGATION_TOOLS.es;
}

export function formatNavigationToolsForPrompt(lang: string = 'es'): string {
  const normalized = (lang ?? 'es').split('-')[0].toLowerCase();
  const isEn = normalized === 'en';
  const header = isEn
    ? 'OPERATIONAL NAVIGATION & BROWSER TOOLS (OWNED BY NAVIGATION UCA):'
    : 'CAPACIDADES OPERATIVAS DE NAVEGACIÓN Y CONTROL DEL NAVEGADOR (SUMINISTRADAS POR NAVIGATION UCA):';

  const tools = getNavigationTools(normalized);
  const purposeLabel = isEn ? 'Purpose' : 'Propósito';
  const paramsLabel = isEn ? 'Parameters' : 'Parámetros';
  const contextLabel = isEn ? 'When to use' : 'Cuándo usarla';
  const intentLabel = isEn ? 'Usage guide' : 'Manual de uso';

  const items = tools.map((t) => {
    const paramsStr = JSON.stringify(t.parameters);
    return (
      '- Tool: "' + t.name + '"\n' +
      '  • ' + purposeLabel + ': ' + t.description + '\n' +
      '  • ' + paramsLabel + ': ' + paramsStr +
      (t.context ? '\n  • ' + contextLabel + ': ' + t.context : '') +
      (t.intention ? '\n  • ' + intentLabel + ': ' + t.intention + ' -> {"tool":"' + t.name + '","arguments":' + paramsStr + '}' : '')
    );
  });

  return header + '\n' + items.join('\n\n');
}
