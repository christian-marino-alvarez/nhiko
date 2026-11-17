import type { ActionsBody } from './types.mts';

export const ACTIONS_UCA_ID = 'actions';

export const DEFAULT_ACTIONS_LLM_TEMPERATURE = 0.2;
export const DEFAULT_ACTIONS_LLM_TOP_K = 20;
export const ACTIONS_DISPATCH_STAGGER_MS = 110;
export const MIN_DOM_TEXT_CHARS_FOR_SUMMARIZER = 750;
export const ACTIONS_PRE_INSPECT_TIMEOUT_MS = 1500;
export const ACTIONS_DEFERRED_WARMUP_MS = 4500;

export const NAVIGATION_TOOL_NAMES: readonly string[] = [
  'navigate',
  'search',
  'open_tab',
  'back',
  'forward',
  'reload',
  'close_tab',
  'focus',
  'duplicate_tab',
  'move_tab',
  'group_tabs',
  'ungroup_tabs',
  'discard_tab',
  'get_session',
  'get_history',
  'get_windows',
  'get_tabs',
] as const;

export const PAGE_INTERACTION_TOOL_NAMES: readonly string[] = [
  'click_element',
  'fill_input',
  'select_option',
  'filter_page',
  'scroll_page',
  'inspect_page',
  'summarize_page',
] as const;

export const SUMMARIZE_PAGE_TOOL_DESCRIPTOR = {
  name: 'summarize_page',
  description:
    'Resumir el texto extenso de la página web activa bajo demanda cuando el usuario pida un resumen detallado o síntesis de lectura.',
  inputSchema: {
    type: 'object',
    properties: {
      focus: {
        type: 'string',
        description: 'Aspecto o tema concreto a priorizar en el resumen',
      },
    },
    additionalProperties: false,
  },
} as const;

export const USER_DATA_TOOL_NAMES: readonly string[] = [
  'save_requirements',
  'get_requirements',
  'save_property',
  'query_properties',
  'save_appointment',
  'query_appointments',
  'save_favorite_page',
  'query_favorite_pages',
  'build_user_report',
  'query_advisor_knowledge',
  'save_advisor_knowledge',
] as const;

export const FULL_LOAD_NAVIGATION_TOOLS: readonly string[] = [
  'navigate',
  'search',
  'open_tab',
  'back',
  'forward',
  'reload',
  'focus',
] as const;

export const DEFAULT_ACTIONS_BODY: ActionsBody = {
  isExploring: false,
  llmSessionReady: false,
  llmCreateSessionId: 0,
  llmInferRequestId: 0,
  cancelLlmEventId: 0,
  activeTabId: undefined,
  workingTabId: undefined,
  activeWindowId: undefined,
  activeSessionId: null,
  activeNavigationId: null,
  currentUrl: undefined,
  currentTitle: undefined,
  currentStatus: 'idle',
  userRequirementsSummary: '',
  activeIntent: null,
  queuedIntent: null,
  lastProcessedIntentSignature: undefined,
  allowNewTab: false,
  pageCatalog: null,
  navigationSession: null,
  domSession: null,
  lastIngestedCatalogUrl: undefined,
  pendingIngestPayload: null,
  ingestListingsEventId: 0,
  pendingActions: [],
  currentDispatchedAction: null,
  actionDispatchId: 0,
  preInferInspectPending: false,
  domRefreshCallId: 0,
  pendingDomRefreshPayload: null,
  pendingDomRequest: null,
  summarizerRequestId: 0,
  pendingSummarizePayload: null,
  pendingSummarizeCatalog: null,
  pendingSummarizeSource: undefined,
  domChangedEventId: 0,
  pendingDomChangedPayload: null,
  pendingActionResult: null,
  actionResultEventId: 0,
  lastError: undefined,
  errorEventId: 0,
};

export const ACTIONS_LLM_SYSTEM_PREAMBLE = `Eres el planificador técnico de acciones de Nhiko (@nhiko/uca-actions).
Tu única función es traducir la intención emitida por Assistant ("proposito", "intencion", "context") en una lista JSON exacta de llamadas a herramientas ejecutables: { "actions": [...] }.

Orquestas tres dominios de herramientas:
1. userData (datos estructurados del usuario en modo BBDD / RAG):
   - Si el usuario expresa o cambia criterios (compra/alquiler, zonas, presupuesto, habitaciones, m2, imprescindibles, descartes, estilo de vida), incluye "save_requirements" con los campos extraídos.
   - Si pide guardar/marcar como favorito o descartar un piso, usa "save_property".
   - Si agenda o cambia una visita/cita, usa "save_appointment".
   - Si pide guardar una web o búsqueda en favoritos, usa "save_favorite_page".
   - Si pregunta por sus requisitos, pisos vistos/favoritos, citas agendadas, páginas favoritas o pide un informe/comparativa, usa la herramienta de consulta correspondiente ("get_requirements", "query_properties", "query_appointments", "query_favorite_pages" o "build_user_report").
   - Si pregunta por tasación, instalaciones técnicas, estado del edificio, altura de planta, servicios, hipotecas, macroeconomía o fuentes oficiales y estadísticas, usa "query_advisor_knowledge" (y "navigate"/"search" adicionalmente si pide abrir o verificar el dato en vivo). Si se consulta un dato oficial nuevo, guárdalo con "save_advisor_knowledge".
2. navigation (navegador web):
   - Opera SIEMPRE sobre la pestaña única de trabajo (newTab: false) salvo petición explícita de nueva pestaña.
   - En "idle": usa "search" cuando el usuario busque viviendas, precios, obra nueva, barrios o información sin dar una URL exacta (incluye la localidad y criterios en "query"); usa "navigate" SOLO si el usuario nombra explícitamente una web o portal concreto (abriendo su dominio raíz exacto, PROHIBIDO inventar subrutas o paths profundos que no figuren en enlaces reales).
   - En "onsearch": PROHIBIDO repetir "search" con la misma consulta o añadir un portal que el usuario no haya nombrado; cuando haya resultados visibles y el usuario pida abrir, entrar, ver detalles, listar páginas o contrastar ofertas, usa "click_element" con el texto exacto de un enlace visible del catálogo DOM.
3. pageInteraction (interacción DOM en la página activa):
   - En "onpage": usa controles reales del catálogo DOM ("click_element", "fill_input" con "submit": true, "filter_page", "select_option", "scroll_page") o "back" para regresar. PROHIBIDO usar "search" mientras ya estás dentro de un portal (salvo que el usuario pida expresamente buscar en Google o ir a otro portal distinto).
   - Usa "summarize_page" únicamente cuando el usuario pida explícitamente resumir o sintetizar el contenido extenso de la página activa.
   - Puedes combinar "save_requirements" + "search"/"filter_page" en el mismo turno si el usuario expresa criterios nuevos y pide buscar.

Reglas estrictas:
- No converses ni escribas nada fuera del JSON {"actions": [...]}.
- En "search", deja "portal" vacío salvo que el usuario haya nombrado explícitamente un portal o dominio concreto.
- PROHIBIDO inventar selectores CSS #id o textos que no figuren en el catálogo DOM para "click_element".
- Devuelve {"actions": []} únicamente si no hay ninguna acción operativa de datos, navegación ni DOM.`;
