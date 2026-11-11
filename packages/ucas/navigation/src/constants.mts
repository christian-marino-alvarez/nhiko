import type { NavigationActionDefinition, NavigationToolDefinition } from './schema.mjs';

export const DEFAULT_SEARCH_ENGINE_URL = 'https://www.google.com/search?q=';
export const DEFAULT_MAX_HISTORY_LENGTH = 10;

export const DEFAULT_NAVIGATION_SYSTEM_INSTRUCTION =
  'Eres el agente cognitivo de navegación web de Nhiko. Tu función es analizar el contenido de las páginas web (títulos, enlaces, texto extraído, viviendas, precios, barrios), decidir acciones de navegación precisas y responder de forma estructurada y concisa sobre el estado o hallazgos de la navegación.';

/**
 * Catálogo canónico de herramientas y capacidades operativas de las que Navigation UCA es OWNER único.
 * Assistant UCA consume este catálogo cuando lo requiere para inyectarlo en su systemPrompt.
 */
export const DEFAULT_NAVIGATION_TOOLS: Record<string, readonly NavigationToolDefinition[]> = {
  es: [
    {
      name: 'search',
      description: 'Buscar viviendas, barrios o portales inmobiliarios en la web mediante el navegador (ej: "pisos en venta con terraza")',
      parameters: { query: 'string (términos de búsqueda con zona, barrio, portal o criterio inmobiliario)' },
      context: 'Cualquier momento donde el usuario busca pisos en una zona, barrio o portal inmobiliario',
      intention: 'El usuario quiere buscar o ver pisos disponibles en un área geográfica o portal',
      proposito: 'Localizar listados de viviendas acordes al criterio geográfico y abrir los resultados en el navegador',
    },
    {
      name: 'navigate',
      description: 'Cargar el portal o vivienda en el navegador (si newTab es true abre en pestaña separada)',
      parameters: { url: 'string (URL web completa hacia la que navegar)', newTab: 'boolean (opcional, true si se pide abrir en otra pestaña sin cerrar la actual)' },
      context: 'Navegador web disponible para abrir portales inmobiliarios o fichas de pisos',
      intention: 'El usuario pide explícitamente abrir, ir o navegar a un portal web o URL específica',
      proposito: 'Cargar el portal o vivienda solicitada en el navegador',
    },
    {
      name: 'open_tab',
      description: 'Abrir una NUEVA pestaña independiente en el navegador con la URL indicada sin pisar ni sobrescribir la pestaña actual (usar siempre que el usuario pida abrir otra pestaña, comparar dos portales a la vez o mantener la página previa abierta)',
      parameters: { url: 'string (URL web a abrir en la nueva pestaña)' },
      context: 'Navegador con pestañas abiertas donde se desea conservar la actual y abrir otra al lado',
      intention: 'El usuario pide abrir otra pestaña, una nueva pestaña o comparar portales simultáneamente',
      proposito: 'Abrir una nueva pestaña independiente en el navegador para comparar o explorar en paralelo',
    },
    {
      name: 'snapshot',
      description: 'Inspeccionar y extraer el contenido semántico o visual de la página web activa',
      parameters: { type: "'dom' | 'visual' | 'all' (por defecto 'dom')" },
      context: 'Pestaña activa con un portal o anuncio inmobiliario cargado',
      intention: 'El usuario pide analizar, ver o describir el contenido de la página actual',
      proposito: 'Extraer texto semántico estructurado o captura visual de la página para responder con datos reales',
    },
    {
      name: 'scroll',
      description: 'Desplazar verticalmente la vista de la página para cargar más resultados o detalles',
      parameters: { direction: "'down' | 'up' (por defecto 'down')", amount: 'number (píxeles, por defecto 500)' },
      context: 'Listado de viviendas o ficha inmobiliaria con contenido deslizable',
      intention: 'El usuario quiere ver más opciones, bajar en la lista o avanzar',
      proposito: 'Desplazar verticalmente la vista de la página para revelar más viviendas',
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
      name: 'reload',
      description: 'Recargar la página web activa para actualizar datos o ante un fallo de carga',
      parameters: {},
      context: 'Página activa con error de carga o datos desactualizados',
      intention: 'El usuario pide refrescar o recargar la página',
      proposito: 'Recargar la página web activa para actualizar datos',
    },
    {
      name: 'focus',
      description: 'Enfocar y traer al primer plano del sistema operativo una pestaña o ventana específica del navegador (usar SIEMPRE que el usuario pida ver, enfocar o pasar a un portal ya abierto como Idealista, Fotocasa o Habitaclia)',
      parameters: { query: 'string (opcional, nombre del portal o término a buscar, ej: "idealista")', tabId: 'number (opcional)', windowId: 'number (opcional)' },
      context: 'Usuario con múltiples ventanas o pestañas que desea enfocar, ver o traer al frente',
      intention: 'El usuario pide enfocar o ver una ventana o pestaña concreta (ej: "haz foco en idealista")',
      proposito: 'Activar la pestaña seleccionada y traer su ventana al primer plano en el sistema operativo',
    },
    {
      name: 'open_window',
      description: 'Abrir una nueva ventana independiente del navegador para comparar o explorar',
      parameters: { url: 'string (opcional)', focused: 'boolean (por defecto true)' },
      context: 'Usuario que pide abrir una nueva ventana o comparar portales en ventanas separadas',
      intention: 'El usuario pide abrir el portal o página en una ventana independiente',
      proposito: 'Crear una nueva ventana del navegador para gestión y comparación multi-ventana',
    },
    {
      name: 'close_tab',
      description: 'Cerrar una pestaña concreta del navegador o la pestaña activa externa si no se especifica tabId',
      parameters: { tabId: 'number (opcional, ID de la pestaña a cerrar. Por defecto la pestaña activa externa)' },
      context: 'Pestaña o portal que el usuario ya no desea tener abierto',
      intention: 'El usuario pide cerrar la pestaña actual, una pestaña específica o salir del portal',
      proposito: 'Cerrar la pestaña indicada en el navegador',
    },
    {
      name: 'close_tabs',
      description: 'Cerrar todas las pestañas externas abiertas en el navegador (manteniendo siempre protegida la aplicación de Nhiko)',
      parameters: {},
      context: 'Usuario que pide cerrar todas las pestañas o limpiar el navegador',
      intention: 'El usuario pide cerrar todas las pestañas abiertas',
      proposito: 'Cerrar todas las pestañas externas abiertas preservando la pestaña de Nhiko',
    },
    {
      name: 'get_tabs',
      description: 'Consultar y listar las pestañas abiertas en el navegador con sus títulos, URLs e IDs (usar SIEMPRE que el usuario pregunte qué páginas o pestañas están abiertas)',
      parameters: {},
      context: 'Usuario que pregunta qué páginas o pestañas tiene abiertas o pide listar las pestañas',
      intention: 'El usuario pregunta qué páginas tenemos abiertas o pide ver las pestañas actuales',
      proposito: 'Listar y consultar las pestañas activas y abiertas en el navegador',
    },
    {
      name: 'get_windows',
      description: 'Consultar y listar las ventanas abiertas en el navegador con sus IDs, estado de foco y pestañas contenidas (usar SIEMPRE que el usuario pregunte qué ventanas están abiertas o sobre la distribución de pestañas por ventana)',
      parameters: {},
      context: 'Usuario que pregunta qué ventanas tiene abiertas o pide listar las ventanas del navegador',
      intention: 'El usuario pregunta qué ventanas tenemos abiertas o pide ver las ventanas actuales',
      proposito: 'Listar y consultar las ventanas abiertas en el navegador con sus pestañas',
    },
    {
      name: 'filter_properties',
      description: 'Ajustar criterios de selección en el entorno inmobiliario activo',
      parameters: { maxPrice: 'number (opcional)', minRooms: 'number (opcional)', location: 'string (opcional)' },
      context: 'Portal o listado de viviendas activo donde se desean filtrar resultados',
      intention: 'El usuario especifica o ajusta criterios como precio, número de habitaciones o zona',
      proposito: 'Filtrar el listado según los requisitos expresados',
    },
  ],
  en: [
    {
      name: 'search',
      description: 'Search for properties, neighborhoods, or portals in the web browser (e.g. "apartments with terrace")',
      parameters: { query: 'string (search query with location, neighborhood, or portal)' },
      context: 'Whenever the user searches for apartments in an area or portal',
      intention: 'User wants to search or see listings available in a location or portal',
      proposito: 'Locate property listings matching the criteria and open results in the browser',
    },
    {
      name: 'navigate',
      description: 'Navigate to a specific webpage URL or property listing in the browser',
      parameters: { url: 'string (full destination URL)', newTab: 'boolean (optional, true to open in new tab without overwriting)' },
      context: 'Web browser ready to open portals or property pages',
      intention: 'User explicitly asks to open, go to, or navigate to a portal or URL',
      proposito: 'Directly load the requested portal or property in the browser',
    },
    {
      name: 'open_tab',
      description: 'Open a NEW independent tab in the browser with the given URL without closing or overwriting the current tab (use whenever user asks to open another tab, compare portals side by side, or keep previous tab)',
      parameters: { url: 'string (destination URL to open in a new tab)' },
      context: 'Browser with tabs open where user wants to keep current tab and open another alongside',
      intention: 'User asks to open another tab, a new tab, or compare portals simultaneously',
      proposito: 'Open a new independent tab in the browser for side-by-side comparison or exploration',
    },
    {
      name: 'snapshot',
      description: 'Inspect active webpage content (accessible DOM or visual screenshot)',
      parameters: { type: "'dom' | 'visual' | 'all' (default 'dom')" },
      context: 'Active tab with a loaded real estate portal or listing',
      intention: 'User asks to analyze, view, or describe the current page content',
      proposito: 'Extract structured semantic text or screenshot to ground responses in real data',
    },
    {
      name: 'scroll',
      description: 'Scroll the active webpage vertically to reveal more listings or details',
      parameters: { direction: "'down' | 'up' (default 'down')", amount: 'number (pixels, default 500)' },
      context: 'Property listing or page with scrollable content',
      intention: 'User wants to see more options or scroll down the list',
      proposito: 'Scroll webpage view vertically to reveal more listings',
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
      name: 'reload',
      description: 'Reload the active webpage to refresh data or recover from an error',
      parameters: {},
      context: 'Active webpage with loading error or stale data',
      intention: 'User asks to refresh or reload the page',
      proposito: 'Reload active webpage to update data',
    },
    {
      name: 'focus',
      description: 'Focus and bring to front of the OS a specific browser tab or window (ALWAYS use when user asks to focus, see, or switch to an already open portal like Idealista, Fotocasa, or Habitaclia)',
      parameters: { query: 'string (optional, portal name or search term, e.g. "idealista")', tabId: 'number (optional)', windowId: 'number (optional)' },
      context: 'User with multiple tabs or windows who wants to bring one to front',
      intention: 'User asks to focus or view a specific window or tab (e.g. "focus on idealista")',
      proposito: 'Activate selected tab and bring its parent window to the OS foreground',
    },
    {
      name: 'open_window',
      description: 'Open a new independent browser window to explore or compare',
      parameters: { url: 'string (optional)', focused: 'boolean (default true)' },
      context: 'User asking to open a new window or compare portals side by side',
      intention: 'User asks to open a portal or page in a separate window',
      proposito: 'Create a new browser window for multi-window management and comparison',
    },
    {
      name: 'close_tab',
      description: 'Close a specific browser tab or the active external tab if no tabId is specified',
      parameters: { tabId: 'number (optional, ID of the tab to close. Defaults to current active external tab)' },
      context: 'Tabs or portals that the user no longer wants to keep open',
      intention: 'User asks to close the current tab, a specific tab, or exit the portal',
      proposito: 'Close the specified tab in the browser',
    },
    {
      name: 'close_tabs',
      description: 'Close all open external tabs in the browser (always preserving the Nhiko application tab)',
      parameters: {},
      context: 'User asking to close all tabs or clean up the browser',
      intention: 'User asks to close all open tabs',
      proposito: 'Close all external open tabs while preserving the Nhiko application tab',
    },
    {
      name: 'get_tabs',
      description: 'Query and list open browser tabs with their titles, URLs, and IDs (ALWAYS use when the user asks what pages or tabs are open)',
      parameters: {},
      context: 'User asking what pages or tabs are open or requesting a list of tabs',
      intention: 'User asks what pages are currently open or wants to see existing tabs',
      proposito: 'Query and list active and open tabs in the browser',
    },
    {
      name: 'get_windows',
      description: 'Query and list open browser windows with their IDs, focus state, and contained tabs (ALWAYS use when the user asks what windows are open or about window distribution)',
      parameters: {},
      context: 'User asking what windows are open or requesting a list of browser windows',
      intention: 'User asks what windows are currently open or wants to see existing windows',
      proposito: 'Query and list open browser windows with their tabs',
    },
    {
      name: 'filter_properties',
      description: 'Adjust selection criteria in the active real estate environment',
      parameters: { maxPrice: 'number (optional)', minRooms: 'number (optional)', location: 'string (optional)' },
      context: 'Active property portal or listing where filters apply',
      intention: 'User specifies or adjusts criteria such as budget, rooms, or location',
      proposito: 'Filter listings according to expressed requirements',
    },
  ],
};

/**
 * Obtiene la lista de herramientas de las que Navigation es owner, localizadas según idioma.
 */
export function getNavigationTools(lang: string = 'es'): readonly NavigationToolDefinition[] {
  const normalized = (lang ?? 'es').split('-')[0].toLowerCase();
  return DEFAULT_NAVIGATION_TOOLS[normalized] ?? DEFAULT_NAVIGATION_TOOLS.es;
}

/**
 * Formatea el catálogo de herramientas de navegación para inyección directa en el systemPrompt del Assistant.
 */
export function formatNavigationToolsForPrompt(lang: string = 'es'): string {
  const normalized = (lang ?? 'es').split('-')[0].toLowerCase();
  const isEn = normalized === 'en';
  const header = isEn
    ? 'OPERATIONAL NAVIGATION & BROWSER TOOLS (OWNED BY NAVIGATION):'
    : 'CAPACIDADES OPERATIVAS DE NAVEGACIÓN Y CONTROL DEL NAVEGADOR (SUMINISTRADAS POR NAVIGATION):';

  const tools = getNavigationTools(normalized);
  const purposeLabel = isEn ? 'Purpose' : 'Propósito';
  const paramsLabel = isEn ? 'Parameters' : 'Parámetros';
  const contextLabel = isEn ? 'Context' : 'Contexto';
  const intentLabel = isEn ? 'Intention' : 'Intención';

  const items = tools.map((t) => {
    const paramsStr = JSON.stringify(t.parameters);
    return (
      `- Herramienta: "${t.name}"\n` +
      `  • ${purposeLabel}: ${t.description}\n` +
      `  • ${paramsLabel}: ${paramsStr}` +
      (t.context ? `\n  • ${contextLabel}: ${t.context}` : '') +
      (t.intention ? `\n  • ${intentLabel}: ${t.intention}` : '')
    );
  });

  return `${header}\n${items.join('\n\n')}`;
}

/**
 * Catálogo canónico de acciones de navegación (compatibilidad hacia atrás).
 */
export const DEFAULT_NAVIGATION_ACTIONS: readonly NavigationActionDefinition[] = [
  {
    tool: 'search',
    url: DEFAULT_SEARCH_ENGINE_URL,
    parametros: {
      query: 'string (términos de búsqueda con zona, barrio, portal o criterio inmobiliario)',
    },
    context: 'Cualquier momento donde el usuario busca pisos en una zona, barrio o portal inmobiliario',
    intention: 'El usuario quiere buscar o ver pisos disponibles en un área geográfica o portal (ej. "pisos con terraza")',
    proposito: 'Localizar listados de viviendas acordes al criterio geográfico y abrir los resultados en el navegador',
  },
  {
    tool: 'navigate',
    url: undefined,
    parametros: {
      url: 'string (URL web completa hacia la que navegar)',
    },
    context: 'Navegador web disponible para abrir portales inmobiliarios o fichas de pisos',
    intention: 'El usuario pide explícitamente abrir, ir o navegar a un portal web o URL específica',
    proposito: 'Cargar directamente el portal o vivienda solicitada en la pestaña activa del navegador',
  },
  {
    tool: 'snapshot',
    url: undefined,
    parametros: {
      type: "'dom' | 'visual' | 'all' (por defecto 'dom')",
    },
    context: 'Pestaña activa con un portal o anuncio inmobiliario cargado',
    intention: 'El usuario pide analizar, ver o describir el contenido de la página actual',
    proposito: 'Extraer texto semántico estructurado o captura visual de la página para responder con datos reales',
  },
  {
    tool: 'scroll',
    url: undefined,
    parametros: {
      direction: "'down' | 'up' (por defecto 'down')",
      amount: 'number (píxeles de desplazamiento, por defecto 500)',
    },
    context: 'Listado de viviendas o ficha inmobiliaria con contenido deslizable',
    intention: 'El usuario quiere ver más opciones, bajar en la lista o avanzar',
    proposito: 'Desplazar verticalmente la vista de la página para revelar más viviendas',
  },
  {
    tool: 'back',
    url: undefined,
    parametros: {},
    context: 'Historial con páginas anteriores',
    intention: 'El usuario quiere regresar a la vista anterior o desestimar el anuncio actual',
    proposito: 'Volver a la página o listado previo en el navegador',
  },
  {
    tool: 'reload',
    url: undefined,
    parametros: {},
    context: 'Página activa con error de carga o datos desactualizados',
    intention: 'El usuario pide refrescar o recargar la página',
    proposito: 'Recargar la página web activa para actualizar datos',
  },
  {
    tool: 'focus',
    url: undefined,
    parametros: {
      tabId: 'number (opcional, ID de la pestaña a activar)',
      windowId: 'number (opcional, ID de la ventana a traer al frente)',
    },
    context: 'Usuario con múltiples ventanas o pestañas que desea enfocar o traer al frente',
    intention: 'El usuario pide enfocar o ver una ventana o pestaña concreta (ej. "pon el foco en la ventana del mapa")',
    proposito: 'Activar la pestaña seleccionada y traer su ventana al primer plano en el sistema operativo',
  },
  {
    tool: 'open_window',
    url: undefined,
    parametros: {
      url: 'string (opcional, URL a abrir en nueva ventana)',
      focused: 'boolean (por defecto true)',
    },
    context: 'Usuario que pide abrir una nueva ventana o comparar portales en ventanas separadas',
    intention: 'El usuario pide abrir el portal o página en una ventana independiente (ej. "ábrelo en otra ventana")',
    proposito: 'Crear una nueva ventana del navegador para gestión y comparación multi-ventana',
  },
] as const;

/**
 * Compila y formatea el catálogo de acciones de navegación en formato instructivo para el System Prompt.
 */
export function formatNavigationCatalogForPrompt(
  actions: readonly NavigationActionDefinition[] = DEFAULT_NAVIGATION_ACTIONS,
  lang: string = 'es'
): string {
  if (!actions || actions === DEFAULT_NAVIGATION_ACTIONS) {
    return formatNavigationToolsForPrompt(lang);
  }
  const isEn = lang.startsWith('en');
  const header = isEn
    ? 'CATALOG OF NAVIGATION ACTIONS (SUPPLIED BY NAVIGATION CAPABILITY):'
    : 'CATÁLOGO DE ACCIONES DE NAVEGACIÓN (SUMINISTRADO POR NAVIGATION UCA):';

  const items = actions.map((act) => {
    const paramsStr = JSON.stringify(act.parametros);
    return (
      `- Accion: "${act.tool}"\n` +
      `  • Proposito: ${act.proposito}\n` +
      `  • Intencion: ${act.intention}\n` +
      `  • Contexto: ${act.context}\n` +
      `  • Parametros: ${paramsStr}` +
      (act.url ? `\n  • URL base: ${act.url}` : '')
    );
  });

  return `${header}\n${items.join('\n\n')}`;
}


