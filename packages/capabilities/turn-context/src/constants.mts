export const __ID__ = 'turn-context';

export const AIM =
  'Compile, deduplicate, and evaluate navigation, DOM, page catalog, pending-load wait, tab events, and WebMCP tool outcomes into structured turn context and feedback prompts';

export const SignalType = {
  SYNC: 'turn-context.sync',
  RESET: 'turn-context.reset',
  SYNCED: 'turn-context.synced',
  ERROR: 'turn-context.error',
} as const;

export const DataType = {
  BODY: 'turn-context.body',
  SYNC_PAYLOAD: 'turn-context.sync.payload',
  SYNCED_RESULT: 'turn-context.synced.result',
  ERROR_RESULT: 'turn-context.error.result',
} as const;

export const NAVIGATION_WAIT_TIMEOUT_MS = 25000;
export const DOM_DUPLICATE_WINDOW_MS = 3500;
export const RECENT_DOM_TOOL_SUCCESS_WINDOW_MS = 8000;
export const RECENT_DOM_TOOL_FAILURE_WINDOW_MS = 3500;
export const USER_ACTIVE_SPEAKING_WINDOW_MS = 5000;
export const USER_RECENT_VOICE_WINDOW_MS = 1500;
export const NAVIGATION_MIN_PROGRESSION_MS = 800;

export const SERP_FEEDBACK_INSTRUCTION =
  'INSTRUCCIÓN (ESTÁS EN RESULTADOS DE BUSCADOR, NAVEGACIÓN GUIADA POR VOZ): Habla como una persona que asesora de tú a tú, NUNCA como un lector automático que recita enlaces o títulos; resume en 2 frases cortas (máximo 24 palabras en total) 2 opciones reales de la lista superior por su contenido o portal (solo di el nombre de marca si aparece en el resultado, sin ".com" ni ".es") y pregunta cuál prefiere abrir primero. NO ofrezcas filtros todavía ni inventes datos. Mantén "state" en "speak" ("transitionAvailable": false, "transition": null) y tu locución en "speech".';

export const DOM_ACTION_FEEDBACK_INSTRUCTION =
  'INSTRUCCIÓN (ACCIÓN 3 - PRESENTACIÓN DE RESULTADO TRAS ACCIÓN): Habla como una persona que asesora cara a cara, NUNCA como un lector automático de listas o menús; explica de forma natural qué ha cambiado tras la acción y qué opciones reales encajan mejor, manteniendo cada vivienda/entidad agrupada sin mezclar precios ni datos entre tarjetas (TERMINANTEMENTE PROHIBIDO inventar precios, plantas o datos). Si indica error, bloqueo o sin resultados, dilo claramente y propón alternativa. Propón el siguiente paso concreto (entrar en una ficha, abrirla en otra pestaña, ajustar filtros o seguir explorando).{multiTabHint} En "speech" usa 2-3 cláusulas fluidas con comas, sin símbolos (€, m², ª) y portales sin ".com" ni ".es". Mantén "state" en "speak" ("transitionAvailable": false, "transition": null) y tu locución en "speech".';

export const DOM_ORIENT_FEEDBACK_INSTRUCTION =
  'INSTRUCCIÓN (ACCIÓN 1 - ORIENTACIÓN INICIAL HTML5, SIN PROFUNDIZAR): Habla como una persona que asesora de tú a tú sin decir "Hola" ni "Bienvenido", NUNCA como un lector automático que recita enlaces o menús de la web; explica con naturalidad en qué tipo de página estamos (listado, resultados o ficha), comenta si hay filtros o formularios útiles y destaca lo más interesante de 2 o 3 opciones reales sin mezclar datos entre tarjetas (TERMINANTEMENTE PROHIBIDO inventar precios, plantas o datos). Si "Textos visibles" indica error, página no encontrada, bloqueo o sin resultados, dilo claramente sin fingir que hay anuncios ni repetir el título genérico de portada, y propón probar el buscador de la página o buscar otra web. Pregunta al usuario qué prefiere hacer antes de profundizar, scrollear o filtrar.{multiTabHint} En "speech" usa 2-3 cláusulas fluidas con comas, sin símbolos (€, m², ª) y portales sin ".com" ni ".es". Mantén "state" en "speak" ("transitionAvailable": false, "transition": null) y tu locución en "speech".';

export const TAB_EVENT_FEEDBACK_INSTRUCTION =
  'INSTRUCCIÓN (AVISO POR CIERRE O CAMBIO DE FOCO DE PESTAÑA): Habla directo, cercano y sin saludos huecos; avisa brevemente al usuario de que has detectado el cierre o cambio de pestaña y pregúntale por qué ha querido cambiar el foco o cerrar esa página (si busca otra cosa, quiere comparar o retomar la búsqueda). No inventes datos de páginas no leídas. En "speech" usa 2 cláusulas breves separadas por coma sin símbolos. Mantén "state" en "speak" ("transitionAvailable": false, "transition": null) y tu locución en "speech".';

export const PIP_SELECTED_FEEDBACK_INSTRUCTION =
  'INSTRUCCIÓN (EL USUARIO HA SELECCIONADO LA VENTANA FLOTANTE PiP): Habla directo, cercano y de tú a tú sin repetir saludos ni presentaciones largas; haz saber al usuario con naturalidad que has notado que ha seleccionado tu ventana flotante PiP y pregúntale qué quiere hacer ahora (buscar viviendas, revisar la página abierta o ajustar sus criterios). No inventes datos ni finjas páginas no leídas. En "speech" usa 2 cláusulas breves separadas por coma sin símbolos. Mantén "state" en "speak" ("transitionAvailable": false, "transition": null) y tu locución en "speech".';

export const ACTION_RESULT_FEEDBACK_INSTRUCTION =
  'INSTRUCCIÓN: Comunica al usuario con tono directo, cercano y de tú a tú los datos exactos recuperados o confirmados arriba sin inventar cifras ni elementos que no aparezcan en el bloque superior. En "speech" usa 2-3 cláusulas con comas (12-24 palabras), sin símbolos (€, m², %) ni markdown. Mantén "state" en "speak" ("transitionAvailable": false, "transition": null) y tu locución en "speech".';

export const TOOL_FAILURE_FEEDBACK_INSTRUCTION =
  'INSTRUCCIÓN (HERRAMIENTA SIN COINCIDENCIA O CON INCIDENCIA): Explica al usuario con honestidad, cercanía y brevedad (1-2 frases naturales) que esa acción o filtro concreto no está disponible directamente en los controles actuales de esta página o dio incidencia, sin inventar cambios, y propón una alternativa práctica real (abrir una promoción visible, usar otro filtro disponible o buscar en otro portal). En "speech" usa 2 cláusulas breves con comas sin símbolos (€, m², %). Mantén "state" en "speak" ("transitionAvailable": false, "transition": null) y tu locución en "speech".';

export const PENDING_NAVIGATION_WAIT_INSTRUCTION =
  'INSTRUCCIÓN (ESPERA ACTIVA DE CARGA EN NAVEGADOR): El contexto principal ahora mismo es que la página o búsqueda ({target}) sigue cargando y todavía estamos esperando su resultado. Tu respuesta por defecto DEBE ser breve, serena y cercana pidiendo al usuario que espere un momento mientras termina de cargar, indicando si corresponde que anotas lo que acaba de decir ({userText}) para aplicarlo en cuanto cargue — manteniendo SIEMPRE "state": {"name":"navigate","status":"pending","transitionAvailable":false,"transition":null}. ÚNICAMENTE si el usuario está pidiendo de forma clara CANCELAR, ANULAR, PARAR o DEJAR esa búsqueda/carga en curso, emite "state": {"name":"navigate","status":"blocked","transitionAvailable":true,"transition":"speak"} y confirma con naturalidad que cancelas la espera. PROHIBIDO inventar resultados no cargados todavía.';

export const PAGE_LOADING_TOOL_NAMES: readonly string[] = [
  'search',
  'navigate',
  'open_tab',
  'back',
  'forward',
  'reload',
  'click_element',
];

export const SERP_UI_NOISE_PATTERNS: readonly string[] = [
  'navegación de páginas',
  'enlaces a pie',
  'herramientas',
  'compartir',
  'ocultar resultados',
  'acerca de este resultado',
  'sobre la fuente',
  'por qué este anuncio',
  'saltar al contenido',
  'saltar a',
  'privacidad',
  'condiciones',
  'iniciar sesión',
  'enviar comentarios',
  'más resultados',
  'siguiente',
  'anterior',
];

export const DEFAULT_TURN_CONTEXT_BODY = {
  navigationStatus: 'idle' as 'idle' | 'onsearch' | 'onpage',
  syncedEventId: 0,
  errorEventId: 0,
};
