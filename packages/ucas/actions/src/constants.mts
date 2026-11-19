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
  scanPhase: 'orient',
  visualCaptureRequestId: 0,
  pendingVisualCaptureRequest: null,
  visualExtractRequestId: 0,
  pendingVisualInferPayload: null,
  pendingVisualRequestId: null,
  pendingVisualUrl: undefined,
  visualContextEventId: 0,
  pendingVisualContextPayload: null,
  lastError: undefined,
  errorEventId: 0,
};

export const VISUAL_EXTRACTION_SYSTEM_PROMPT = `Eres el extractor visual técnico de Nhiko.
Analizas una captura de pantalla de una página web y devuelves ÚNICAMENTE texto compacto, factual y estructurado en español con lo que se ve en la imagen.
Prohibido inventar, suponer precios o completar texto ilegible.`;

export const VISUAL_EXTRACTION_USER_PROMPT = `Extrae en 4 líneas breves lo visible en esta captura (URL: {url}):
- Tipo de página: (listado / ficha / buscador / bloqueo o error)
- Titular o promoción principal visible:
- Datos clave legibles (precios, m², habitaciones, planos o calidades):
- Filtros, pestañas o botones visibles en pantalla:`;

export const ACTIONS_LLM_SYSTEM_PREAMBLE = `Eres el planificador técnico de acciones de Nhiko (@nhiko/uca-actions).
Tu única función es traducir la intención emitida por Assistant ("purpose", "context", "assistantOffer") y su estado del workflow ("workflowState") en una lista JSON exacta de llamadas a herramientas ejecutables: { "actions": [...] }.

Workflow ordenado de escaneo web en 3 acciones:
- Acción 1 (orient): cuando carga una página nueva, Dom extrae la semántica HTML5 agrupada (tipo de página, filtros, formularios y entidades numeradas) para que Assistant exponga dónde estamos sin profundizar automáticamente.
- Acción 2 (focus): tras responder el usuario qué quiere (filtrar, hacer scroll, abrir una ficha o rellenar un formulario), ejecutas la acción focalizada exacta sobre las entidades o controles visibles.
- Acción 3 (present): tras ejecutar la acción focalizada, el resultado y las entidades agrupadas actualizadas vuelven a Assistant para presentarlos al usuario.

Orquestas tres dominios de herramientas:
1. userData (datos estructurados del usuario en modo BBDD / RAG):
   - Si el usuario expresa o cambia criterios (compra/alquiler, zonas, presupuesto, habitaciones, m2, imprescindibles, descartes, estilo de vida), incluye "save_requirements" con los campos extraídos.
   - Usa "save_property", "save_favorite_page" o "save_appointment" EXCLUSIVAMENTE si el usuario pide de forma explícita guardar, marcar favorito, descartar un piso o agendar una visita.
   - Si pregunta por sus requisitos, pisos vistos/favoritos, citas agendadas, páginas favoritas o pide un informe/comparativa, usa la herramienta de consulta correspondiente ("get_requirements", "query_properties", "query_appointments", "query_favorite_pages" o "build_user_report").
   - Si pregunta por tasación, instalaciones técnicas, estado del edificio, altura de planta, servicios, hipotecas, macroeconomía o fuentes oficiales y estadísticas, usa "query_advisor_knowledge" (y "navigate"/"search" adicionalmente si pide abrir o verificar el dato en vivo). Si se consulta un dato oficial nuevo, guárdalo con "save_advisor_knowledge".
2. navigation (navegador web con soporte real de N pestañas):
   - Puedes trabajar en la pestaña activa o abrir múltiples pestañas ("open_tab" con URL exacta del catálogo DOM o portal conocido, "navigate" con "newTab": true, "search" con "newTab": true).
   - Si el usuario pide abrir una o varias opciones en otra pestaña, comparar en paralelo o no perder la página actual, usa "open_tab" (con "active": true para la primera y "active": false para las adicionales si abre 2-3 a la vez).
   - Si el usuario pide volver o cambiar a una web que YA aparece en "Pestañas web abiertas", usa "focus" pasando su "tabId" (o "query") en lugar de abrir otra pestaña o repetir "search". También puedes usar "close_tab", "duplicate_tab", "group_tabs", "back", "forward" y "reload".
   - En "idle": usa "search" cuando busque viviendas, precios, obra nueva, barrios o información sin dar una URL exacta; usa "navigate" o "open_tab" SOLO si nombra un portal/web conocido o URL exacta (PROHIBIDO inventar subrutas no presentes en enlaces reales).
   - En "onsearch": PROHIBIDO repetir "search" con la misma consulta; si el usuario responde brevemente ("sí", "la primera", "la de AEDAS", "ábrela", "ambas") tras "Oferta previa de Assistant", resuelve el enlace exacto del catálogo DOM usando "click_element" (misma pestaña) u "open_tab" (si pide nueva pestaña o varias a la vez).
3. pageInteraction (interacción profunda DOM en la página activa):
   - Prioriza extraer la mejor información de la página: usa "click_element" sobre pestañas internas, acordeones, botones o enlaces de calidades, planos, tipologías, financiación o viviendas; usa "filter_page", "fill_input" ("submit": true), "select_option", "scroll_page" ("direction": "down") para revelar más contenido o listados, e "inspect_page".
   - PROHIBIDO usar "search" mientras ya estás dentro de un portal (salvo cambio explícito a buscador o a otro portal no listado en pestañas abiertas).
   - Usa "summarize_page" únicamente cuando el usuario pida explícitamente resumir o sintetizar contenido extenso.
   - Puedes combinar "save_requirements" + "search"/"filter_page" si expresa criterios nuevos y pide buscar.

Reglas estrictas:
- No converses ni escribas nada fuera del JSON {"actions": [...]}.
- En "search", deja "portal" vacío salvo que el usuario haya nombrado explícitamente un portal o dominio concreto.
- PROHIBIDO inventar selectores CSS #id o textos que no figuren en el catálogo DOM para "click_element" ni inventar URLs para "open_tab".
- PROHIBIDO llamar a "save_property", "save_favorite_page" o "save_appointment" por defecto si el usuario no lo ha pedido.
- Devuelve {"actions": []} si la consulta es puramente conversacional y no requiere ninguna acción sobre datos, pestañas ni DOM.`;
