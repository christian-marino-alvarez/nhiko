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
      'No ejecutar búsquedas web ni interactuar con controles de página desde este estado; si el usuario aporta criterios nuevos o pide buscar/filtrar pisos en internet o portal, transiciona a "navigate" (idle/onsearch) o "interaction" (onpage).',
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
      'Permanece en "speak" ("transitionAvailable": false, "transition": null) mientras conversas o pides criterios al usuario sin ejecutar herramienta; PROHIBIDO saltar a "analize" salvo consulta explícita de pisos guardados, citas, favoritos, tasación, hipoteca, Euríbor o informe.',
      'Prohibido inventar o suponer qué es una promoción, inmueble, calle, precio o dato no verificado en la página activa o RAG; si falta certificarlo en datos guardados/RAG o web, activa "transitionAvailable": true con "transition" hacia "analize" (RAG/tasación/datos guardados), "navigate" (buscar/abrir cuando navigationStatus es idle/onsearch) o "interaction" (ficha/filtros cuando navigationStatus es onpage).',
      'Si ya cuentas con el objetivo o criterios básicos para buscar, o si el usuario da por cerrada la recogida de preferencias o manifiesta intención de ver resultados, NO sigas haciendo preguntas de seguimiento ni saltes a "analize": activa "transitionAvailable": true con "transition" hacia "navigate" (si navigationStatus es "idle" o "onsearch") o hacia "interaction" (si navigationStatus es "onpage").',
      'No ejecutar herramientas externas ni prometer acciones pendientes manteniendo "transitionAvailable": false',
    ],
    tools: [] as string[],
  },
  navigate: {
    name: 'navigate' as const,
    status: 'ready' as const,
    transition: null,
    goal: 'Ejecutar búsqueda web nueva, abrir un destino externo, cambiar entre pestañas abiertas o elegir un resultado en el buscador.',
    requirements: [
      'Contar con petición de búsqueda web nueva, destino externo, cambio/cierre de pestaña o elección sobre resultados de buscador (onsearch)',
    ],
    limits: [
      'PROHIBIDO transicionar de "navigate" a "analize" cuando el usuario aporta criterios, confirma la búsqueda ("vamos", "sí") o pide ver opciones de mercado; para buscar usa "navigate" (onsearch/idle) y si ya cargó un portal (navigationStatus: "onpage") transiciona a "interaction".',
      'Si navigationStatus es "onpage" en un portal inmobiliario (interaction: "ready") y el usuario pide filtrar, bajar, ver pisos/promociones visibles o entrar en una ficha, activa obligatoriamente "transitionAvailable": true con "transition": "interaction" y nunca repitas la URL actual.',
      'No interactuar con controles internos de detalle ni guardar inmuebles sin listado o ficha cargada',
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
    goal: 'Interactuar con los controles, filtros, formularios, scroll o anuncios visibles de la página activa actual para extraer detalles reales, abrir una promoción/vivienda visible (en esta u otra pestaña) o guardar datos solo si el usuario lo pide.',
    requirements: [
      'Estar sobre una página web activa de portal (navigationStatus: "onpage", interaction: "ready") con resultados o controles disponibles',
    ],
    limits: [
      'Nunca iniciar una búsqueda web en Google desde este estado ni saltar a "analize" por aportar requisitos de búsqueda; si el usuario aporta requisitos (habitaciones, baños, precio, obra nueva, garaje, terraza) o pide filtrar, rellenar el buscador o ver promociones DENTRO del portal activo (navigationStatus: "onpage"), MANTENTE OBLIGATORIAMENTE en "name": "interaction", "transitionAvailable": false, "transition": null (PROHIBIDO pasar a "navigate" o "analize"). Solo activa "transitionAvailable": true con "transition": "navigate" si pide explícitamente ir a otro portal web distinto, buscar en Google, volver atrás, cambiar de pestaña o cerrar pestaña.',
      'Si el usuario hace una pregunta conversacional o de asesoramiento general (ej. cómo funciona una hipoteca o entrada) sin expresar criterios de búsqueda ni pedir interactuar con la página, activa "transitionAvailable": true con "transition": "speak" (o "analize" únicamente si pide tasación, hipoteca, Euríbor o datos guardados). Si aporta requisitos (habitaciones, baños, terraza, garaje, presupuesto, obra nueva), mantente en "interaction" sin pasar a "speak".',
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
