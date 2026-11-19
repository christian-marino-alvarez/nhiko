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
};

export const DEFAULT_NAVIGATION_TOOLS: Record<string, readonly NavigationToolDefinition[]> = {
  es: [
    {
      name: 'navigate',
      description: 'Cargar directamente una dirección web completa (URL) o portal inmobiliario conocido en la pestaña de trabajo',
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
      parameters: {
        url: 'string (URL completa o dominio web a abrir)',
        portal: 'string (opcional, nombre de portal inmobiliario solo si el usuario lo indicó explícitamente)',
        newTab: 'boolean (opcional, false por defecto para reutilizar la pestaña de trabajo)',
      },
      context: 'Se conoce la URL exacta o el portal web concreto al que se quiere ir',
      intention: 'El usuario pide abrir una web, portal o enlace con dirección conocida',
      proposito: 'Navegar directamente al destino web actualizando el objeto de sesión de navegación',
    },
    {
      name: 'search',
      description: 'Buscar viviendas o portales en el buscador web combinando consulta, localidad y portal si fueron indicados',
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
      parameters: {
        query: 'string (criterios de búsqueda inmobiliaria en texto)',
        location: 'string (opcional, barrio o ciudad para enriquecer la búsqueda)',
        portal: 'string (opcional, portal objetivo para acotar la búsqueda)',
        newTab: 'boolean (opcional, false por defecto)',
      },
      context: 'El usuario pide buscar pisos online o ir a una zona/portal sin URL exacta',
      intention: 'Ejecutar búsqueda web inmobiliaria en el navegador',
      proposito: 'Localizar listados y portales acordes a los criterios solicitados',
    },
    {
      name: 'open_tab',
      description: 'Abrir 1 o N pestañas adicionales de comparación con la URL indicada (en primer plano o segundo plano) o enfocarla si ya existe abierta',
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
      parameters: {
        url: 'string (URL a abrir en pestaña independiente)',
        active: 'boolean (opcional, true por defecto; false para abrir pestañas adicionales de comparación en segundo plano)',
        pinned: 'boolean (opcional, fijar pestaña)',
      },
      context: 'El usuario desea abrir una o varias opciones en pestañas separadas para compararlas sin perder la pestaña actual',
      intention: 'Abrir una o N pestañas adicionales o enfocar una coincidente',
      proposito: 'Gestionar comparación en múltiples pestañas cuando el usuario lo decide',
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
      parameters: {
        tabId: 'number (opcional)',
      },
      context: 'El usuario está viendo un anuncio o subpágina y quiere volver atrás al listado',
      intention: 'Volver a la página previa',
      proposito: 'Retroceder en el historial de la pestaña',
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
      parameters: {
        tabId: 'number (opcional)',
      },
      context: 'El usuario retrocedió previamente y quiere volver hacia adelante',
      intention: 'Avanzar a la página siguiente',
      proposito: 'Avanzar en el historial de la pestaña',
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
      parameters: {
        bypassCache: 'boolean (opcional, recarga limpia sin caché)',
      },
      context: 'Página bloqueada o con precios/anuncios por refrescar',
      intention: 'Recargar la página actual',
      proposito: 'Refrescar el contenido de la pestaña activa',
    },
    {
      name: 'close_tab',
      description: 'Cerrar una pestaña concreta por ID, por coincidencia de nombre/URL o la pestaña activa',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
          query: { type: 'string' },
        },
        additionalProperties: false,
      },
      parameters: {
        tabId: 'number (opcional, ID exacto de la pestaña)',
        query: 'string (opcional, texto de portal o título de la pestaña a cerrar)',
      },
      context: 'El usuario pide cerrar la pestaña actual o una pestaña concreta',
      intention: 'Cerrar pestaña del navegador',
      proposito: 'Liberar y cerrar la pestaña indicada',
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
      parameters: {
        tabId: 'number (opcional)',
        windowId: 'number (opcional)',
        query: 'string (opcional, título o portal a enfocar)',
        url: 'string (opcional, URL parcial a enfocar)',
      },
      context: 'Varias pestañas abiertas y el usuario pide pasar a una de ellas',
      intention: 'Enfocar pestaña o ventana abierta',
      proposito: 'Traer al frente la pestaña solicitada y fijarla como pestaña de trabajo',
    },
    {
      name: 'duplicate_tab',
      description: 'Duplicar la pestaña web activa para conservar un piso abierto mientras se sigue explorando',
      inputSchema: {
        type: 'object',
        properties: {
          tabId: { type: 'number' },
        },
        additionalProperties: false,
      },
      parameters: {
        tabId: 'number (opcional)',
      },
      context: 'El usuario quiere dejar un anuncio abierto en copia y seguir buscando',
      intention: 'Duplicar pestaña actual',
      proposito: 'Clonar la pestaña en el navegador',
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
      parameters: {
        tabIds: 'number[] (opcional, IDs de pestañas a agrupar)',
        query: 'string (opcional, agrupar pestañas cuyo título o URL contenga este término)',
      },
      context: 'Varias pestañas de pisos abiertas que el usuario desea organizar',
      intention: 'Agrupar pestañas relacionadas',
      proposito: 'Organizar pestañas en un grupo de Chrome',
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
      parameters: {
        limit: 'number (opcional, máximo de entradas)',
        query: 'string (opcional, filtrar historial por portal o zona)',
      },
      context: 'El usuario pregunta por qué webs o anuncios pasó antes',
      intention: 'Recuperar historial de navegación',
      proposito: 'Consultar entradas recientes de navegación',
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
      parameters: {
        query: 'string (opcional, filtrar por título o URL)',
        domain: 'string (opcional, filtrar por dominio)',
      },
      context: 'El usuario pregunta qué pestañas tiene abiertas',
      intention: 'Inspeccionar pestañas abiertas',
      proposito: 'Obtener listado estructurado de pestañas web abiertas',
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
      parameters: {
        populate: 'boolean (opcional, incluir pestañas)',
      },
      context: 'El usuario consulta las ventanas abiertas',
      intention: 'Listar ventanas del navegador',
      proposito: 'Obtener estado de ventanas del navegador',
    },
  ],
  en: [
    {
      name: 'navigate',
      description: 'Directly load a known full URL or real-estate portal in the working tab',
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string' },
          portal: { type: 'string' },
          newTab: { type: 'boolean' },
        },
        required: ['url'],
        additionalProperties: false,
      },
      parameters: {
        url: 'string (target URL)',
        newTab: 'boolean (optional)',
      },
      context: 'Exact URL or known portal requested',
      intention: 'Navigate to target URL',
      proposito: 'Load URL in working tab',
    },
    {
      name: 'search',
      description: 'Search the web for properties combining query, location, and portal',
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
      parameters: {
        query: 'string (search terms)',
      },
      context: 'User wants to search properties online',
      intention: 'Run browser web search',
      proposito: 'Open search results in working tab',
    },
  ],
};
