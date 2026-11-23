export const __ID__ = 'workflow';

export const AIM =
  'Gestionar la máquina de estados del workflow conversacional y operativo (analize, speak, navigate, interaction), sus transiciones válidas, requisitos y sincronización con navegación';

export const SignalType = {
  CONFIGURE: 'workflow.configure',
  TRANSITION: 'workflow.transition',
  SYNC_NAVIGATION: 'workflow.sync-navigation',
  PREPARE_TURN: 'workflow.prepare-turn',
  RESET: 'workflow.reset',
  STATE: 'workflow.state',
  TRANSITIONED: 'workflow.transitioned',
  TURN_READY: 'workflow.turn-ready',
  ERROR: 'workflow.error',
} as const;

export const DataType = {
  BODY: 'workflow.body',
  CONFIGURE_PAYLOAD: 'workflow.configure.payload',
  TRANSITION_PAYLOAD: 'workflow.transition.payload',
  SYNC_NAVIGATION_PAYLOAD: 'workflow.sync-navigation.payload',
  PREPARE_TURN_PAYLOAD: 'workflow.prepare-turn.payload',
  STATE_RESULT: 'workflow.state.result',
  TURN_READY_RESULT: 'workflow.turn-ready.result',
  ERROR_RESULT: 'workflow.error.result',
} as const;

export const WORKFLOW_STATE_NAMES = ['analize', 'speak', 'navigate', 'interaction'] as const;
export const WORKFLOW_STATE_STATUSES = ['pending', 'ready', 'done', 'blocked'] as const;
export const WORKFLOW_ONPAGE_SEARCH_CHOICE_VALUES = ['new_tab', 'replace', 'filter'] as const;

export const DEFAULT_WORKFLOW_STATES = {
  analize: {
    name: 'analize' as const,
    status: 'ready' as const,
    transition: null,
    goal: 'Estado EXCLUSIVO para consultar pisos, citas o favoritos ya guardados en la base local, generar un informe guardado o consultar conocimiento técnico RAG (tasación oficial ECO, hipoteca, Euríbor, gastos o ITE). NUNCA usar para buscar en la web ni para guardar o validar requisitos de búsqueda.',
    requirements: [
      'Contar con petición explícita del usuario sobre datos ya guardados (mis pisos, favoritos, citas, informe) o duda técnica de tasación, hipoteca, Euríbor, impuestos o ITE',
    ],
    limits: [
      'No ejecutar búsquedas web ni interactuar con controles de página desde este estado; si el usuario aporta criterios nuevos o pide buscar/filtrar pisos en internet o portal, transiciona a "navigate" (nueva búsqueda o idle) o "interaction" (enlaces/controles en página activa onsearch/onpage).',
    ],
    tools: [
      'save_requirements',
      'save_user_data',
      'get_requirements',
      'query_properties',
      'query_appointments',
      'query_favorite_pages',
      'build_user_report',
      'query_advisor_knowledge',
      'save_advisor_knowledge',
    ],
  },
  speak: {
    name: 'speak' as const,
    status: 'ready' as const,
    transition: null,
    goal: 'Responder, explicar o preguntar al usuario con la información ya verificada en la página activa, RAG o conversación.',
    requirements: [
      'Disponer en el contexto activo o RAG de la información verificada necesaria para responder sin suponer',
    ],
    limits: [
      'Mantén speak mientras conversas sin ejecutar herramientas; usa analize solo para consultas explícitas de datos guardados o RAG técnico.',
      'No inventes inmuebles ni precios no verificados; transiciona a navigate para nueva búsqueda o a interaction para pulsar enlaces o controles en página activa.',
    ],
    tools: [] as string[],
  },
  navigate: {
    name: 'navigate' as const,
    status: 'ready' as const,
    transition: null,
    goal: 'Ejecutar búsqueda web nueva, cargar un dominio externo explícito, controlar el historial o gestionar pestañas abiertas.',
    requirements: [
      'Contar con petición de búsqueda web nueva, dominio externo explícito, historial o cambio/cierre de pestaña',
    ],
    limits: [
      'Usa navigate únicamente para búsquedas web nuevas, dominios explícitos, historial o pestañas.',
      'Para abrir enlaces o resultados visibles en la página cargada o aplicar filtros/scroll, transiciona a interaction.',
    ],
    tools: [
      'search',
      'navigate',
      'open_tab',
      'close_tab',
      'focus',
      'back',
      'forward',
      'reload',
      'duplicate_tab',
      'group_tabs',
      'get_history',
      'get_tabs',
    ],
  },
  interaction: {
    name: 'interaction' as const,
    status: 'pending' as const,
    transition: null,
    goal: 'Interactuar mediante acciones DOM con enlaces visibles, resultados de búsqueda, controles, filtros, formularios, scroll o anuncios de la página web activa actual (onsearch u onpage), o guardar datos solo si el usuario lo pide.',
    requirements: [
      'Estar sobre una página web activa cargada (navigationStatus: "onsearch" u "onpage", interaction: "ready") con enlaces, resultados o controles disponibles',
    ],
    limits: [
      'Mantén interaction para pulsar enlaces visibles, resultados, filtros o scroll en la página actual; transiciona a navigate solo para nueva búsqueda externa, otro dominio, historial o pestañas.',
      'Si los filtros o controles visibles de la página activa no cubren todos los criterios solicitados por el usuario, aplica solo los compatibles o notifica los criterios faltantes para que Assistant pregunte al usuario cómo proceder.',
      'Transiciona a speak ante preguntas conversacionales generales o a analize solo para tasación, hipoteca, Euríbor o datos guardados.',
    ],
    tools: [
      'click_element',
      'fill_input',
      'select_option',
      'filter_page',
      'scroll_page',
      'inspect_page',
      'open_tab',
      'focus',
      'save_property',
      'save_appointment',
      'save_favorite_page',
    ],
  },
};

export const DEFAULT_WORKFLOW_BODY = {
  machine: {
    current: 'speak' as const,
    states: DEFAULT_WORKFLOW_STATES,
  },
  stateEventId: 0,
  transitionEventId: 0,
  turnEventId: 0,
  errorEventId: 0,
};

export const EXPLICIT_EXTERNAL_NAVIGATE_KEYWORDS: readonly string[] = [
  'google',
  'buscador',
  'nueva búsqueda',
  'nueva busqueda',
  'otra búsqueda',
  'otra busqueda',
  'volver',
  'atrás',
  'atras',
  'página anterior',
  'pagina anterior',
  'otro portal',
  'otra web',
  'otra página',
  'otra pagina',
  'cambia de pestaña',
  'cambiar de pestaña',
  'cierra pestaña',
  'cerrar pestaña',
  'cerrar la pestaña',
];

export const EXPLICIT_ANALIZE_INTENT_KEYWORDS: readonly string[] = [
  'guardado',
  'guardados',
  'guardada',
  'guardadas',
  'mis pisos',
  'mis viviendas',
  'favorito',
  'favoritos',
  'favorita',
  'favoritas',
  'cita',
  'citas',
  'agenda',
  'agendada',
  'calendario',
  'visita',
  'visitas',
  'informe',
  'reporte',
  'base de datos',
  'teniamos guardado',
  'teníamos guardado',
  'habiamos visto',
  'habíamos visto',
  'tasacion',
  'tasación',
  'tasar',
  'hipoteca',
  'euribor',
  'euríbor',
  'financiacion',
  'financiación',
  'cuota mensual',
  'gastos de compra',
  'impuestos',
  'itp',
  'notaria',
  'notaría',
  'catastro',
  'derrama',
  'derramas',
  'ite',
  'macroeconomia',
  'macroeconomía',
];

export const ACTIONABLE_HOUSING_TURN_KEYWORDS: readonly string[] = [
  'busca',
  'buscar',
  'busco',
  'encontrar',
  'encuentra',
  'muestra',
  'muéstrame',
  'enseña',
  'enséñame',
  'ver',
  'opciones',
  'mercado',
  'vamos',
  'adelante',
  'entra',
  'entrar',
  'abre',
  'abrir',
  'filtra',
  'filtrar',
  'filtro',
  'baja',
  'scroll',
  'sube',
  'ordena',
  'ordenar',
  'guarda este',
  'guardar este',
  'piso',
  'pisos',
  'vivienda',
  'viviendas',
  'casa',
  'chalet',
  'ático',
  'atico',
  'dúplex',
  'duplex',
  'obra nueva',
  'promocion',
  'promoción',
  'habitacion',
  'habitación',
  'habitaciones',
  'dormitorio',
  'dormitorios',
  'baño',
  'baños',
  'terraza',
  'garaje',
  'ascensor',
  'piscina',
  'trastero',
  'euro',
  'euros',
  'presupuesto',
  'precio',
  'barato',
  'baratos',
  'caro',
  'caros',
  'metros',
];

export const WORKFLOW_KNOWN_PORTAL_BRANDS: readonly string[] = [
  'idealista',
  'fotocasa',
  'pisos.com',
  'habitaclia',
  'yaencontre',
  'milanuncios',
  'neinor',
  'aedas',
];

export const WORKFLOW_CONVERSATIONAL_QUESTION_PREFIXES: readonly string[] = [
  'que opinas',
  'qué opinas',
  'como funciona',
  'cómo funciona',
  'explicame',
  'explícame',
  'por que ',
  'por qué ',
  'que diferencia',
  'qué diferencia',
  'me recomiendas',
  'que consejo',
  'qué consejo',
];

export const WORKFLOW_ACTION_CONFIRMATION_WORDS: readonly string[] = [
  'si',
  'sí',
  'vale',
  'ok',
  'perfecto',
  'adelante',
  'dale',
  'hazlo',
  'venga',
  'claro',
  'vamos',
];

export const WORKFLOW_PLANNED_ACTION_DIRECTIVE_TEMPLATE =
  '[DECISIÓN DETERMINISTA DE WORKFLOW]: Estado operativo resuelto="{targetState}". Emite "state": {"name":"{currentState}","status":"ready","transitionAvailable":true,"transition":"{targetState}"} y en "speech" responde SOLO con 1 frase declarativa breve (5-10 palabras) confirmando la acción sin hacer preguntas.';

export const WORKFLOW_ONPAGE_SEARCH_CHOICE_DIRECTIVE =
  '[DECISIÓN DETERMINISTA DE WORKFLOW]: El usuario ha cambiado o añadido criterios estando en una página activa ("onpage"). Permanece en "speak" ("transitionAvailable": false, "transition": null) y en "speech" pregúntale con naturalidad en 1 frase breve si prefiere: hacer una nueva búsqueda en una pestaña nueva manteniendo esta, buscarlo aquí mismo reemplazando esta página, o aplicar filtros directamente en la página.';

export const DEFAULT_WORKFLOW_DISPATCH_INSTRUCTIONS: Record<
  'analize' | 'speak' | 'navigate' | 'interaction',
  string
> = {
  navigate:
    'Workflow state NAVIGATE: Choose "search" using the current requirements to run a web search (set newTab: true if context.searchTabMode is "new_tab", or newTab: false if context.searchTabMode is "replace"). Choose "navigate" or "open_tab" ONLY when the user explicitly requested a domain or literal URL. Choose "focus", "close_tab", "back", "forward", or "reload" to switch/close tabs or navigate browser history. NEVER guess URLs or follow in-page links from NAVIGATE.',
  interaction:
    'Workflow state INTERACTION: Choose one of click_element (pass the visible text of a link, search result, button, tab, or listing from context.links or context.clickable — NEVER pass URLs or hrefs), fill_input (type into a visible field), select_option (pick an option), filter_page (apply ONLY property filters supported by TURN CONTEXT.filters or fillable; NEVER invent unsupported filters; ONLY pass minPrice when user explicitly requested a minimum > 0, NEVER duplicate maxPrice into minPrice as an equal pair), scroll_page (scroll up/down), focus, or save_property/save_appointment/save_favorite_page when explicitly requested. Before choosing filter_page, verify TURN CONTEXT.filters and fillable: if SOME requested criteria are supported and others are missing on the page, call filter_page with ONLY the supported criteria and list the unsupported criteria in "missingFilters"; if NONE of the requested filter criteria exist in TURN CONTEXT.filters or fillable, choose tool "report_missing_filters" with args: {} and list all missing criteria in "missingFilters". NEVER choose inspect_page when TURN CONTEXT already lists links, filters, forms, clickable controls, or listings unless the user explicitly asks to re-read/describe the page.',
  analize:
    'Workflow state ANALIZE: Choose one of get_requirements (read saved requirements), query_properties (query saved listings), query_appointments (query scheduled visits), query_favorite_pages (query saved bookmarks), query_advisor_knowledge (query appraisal, mortgage, Euribor, or technical inspection RAG), build_user_report (consolidated report), save_user_data (persist personal profile/contact/notes), save_requirements, or save_advisor_knowledge.',
  speak: '',
};
