import type {
  RulesConfig,
  AssistantInitialPromptMessage,
} from './types.mjs';

export const __ID__: string = 'assistant';
export const AIM: string =
  'Gestionar las acciones, habla y pensamiento del asistente cognitivo';

export const AssistantStatus = {
  DOWNLOADING: 'downloading',
  DOWNLOADED: 'downloaded',
  PREPARING: 'preparing',
  READY: 'ready',
  SPEAKING: 'speaking',
  THINKING: 'thinking',
  WAITING: 'waiting',
  TYPING: 'typing',
  LISTENING: 'listening',
} as const;

export type AssistantStatusValue =
  (typeof AssistantStatus)[keyof typeof AssistantStatus];

export const ALL_ASSISTANT_STATUSES: readonly AssistantStatusValue[] = [
  AssistantStatus.DOWNLOADING,
  AssistantStatus.DOWNLOADED,
  AssistantStatus.PREPARING,
  AssistantStatus.READY,
  AssistantStatus.SPEAKING,
  AssistantStatus.THINKING,
  AssistantStatus.WAITING,
  AssistantStatus.TYPING,
  AssistantStatus.LISTENING,
] as const;

export const SignalType = {
  // Verbos de acción de entrada (un verbo para cada status)
  CONFIGURE: 'assistant.configure',
  CHECK_SUITABILITY: 'assistant.check-suitability',
  DOWNLOAD: 'assistant.download',
  PREPARE: 'assistant.prepare',
  SPEAK: 'assistant.speak',
  THINK: 'assistant.think',
  WAIT: 'assistant.wait',
  TYPE: 'assistant.type',
  LISTEN: 'assistant.listen',
  APPEND: 'assistant.append',

  // Señales de salida de estado y ciclo de vida
  SUITABILITY: 'assistant.suitability',
  PROGRESS: 'assistant.progress',
  AVAILABLE: 'assistant.available',
  STREAM: 'assistant.stream',
  TRANSCRIPT: 'assistant.transcript',
  RESPONSE: 'assistant.response',
  DOWNLOADED: 'assistant.downloaded',
  READY: 'assistant.ready',
  SPEAKING: 'assistant.speaking',
  SPOKEN: 'assistant.spoken',
  THINKING: 'assistant.thinking',
  THOUGHT: 'assistant.thought',
  WAITING: 'assistant.waiting',
  TYPING: 'assistant.typing',
  TYPED: 'assistant.typed',
  LISTENING: 'assistant.listening',
  LISTENED: 'assistant.listened',
  CALL: 'assistant.call',
  ERROR: 'assistant.error',

  // Reacciones a eventos externos de LLM
  LLM_STATUS: 'llm.status',
  LLM_INFER: 'llm.infer',
  LLM_INFERRED: 'llm.response',
  LLM_STREAM: 'llm.stream',
  LLM_CALL: 'llm.call',
  LLM_AVAILABILITY: 'llm.available',
  LLM_PROGRESS: 'llm.progress',
  LLM_ERROR: 'llm.error',
} as const;

export const DataType = {
  STATUS: 'assistant.status',
  CONFIGURE_PAYLOAD: 'assistant.configure.payload',
  CHECK_SUITABILITY_PAYLOAD: 'assistant.check-suitability.payload',
  SUITABILITY_RESULT: 'assistant.suitability.result',
  DOWNLOAD_PAYLOAD: 'assistant.download.payload',
  DOWNLOADED_RESULT: 'assistant.downloaded.result',
  PREPARE_PAYLOAD: 'assistant.prepare.payload',
  READY_RESULT: 'assistant.ready.result',
  SPEAK_PAYLOAD: 'assistant.speak.payload',
  SPEAKING_RESULT: 'assistant.speaking.result',
  SPOKEN_RESULT: 'assistant.spoken.result',
  THINK_PAYLOAD: 'assistant.think.payload',
  THINKING_RESULT: 'assistant.thinking.result',
  THOUGHT_RESULT: 'assistant.thought.result',
  WAIT_PAYLOAD: 'assistant.wait.payload',
  WAITING_RESULT: 'assistant.waiting.result',
  TYPE_PAYLOAD: 'assistant.type.payload',
  TYPING_RESULT: 'assistant.typing.result',
  TYPED_RESULT: 'assistant.typed.result',
  LISTEN_PAYLOAD: 'assistant.listen.payload',
  LISTENING_RESULT: 'assistant.listening.result',
  LISTENED_RESULT: 'assistant.listened.result',
  APPEND_PAYLOAD: 'assistant.append.payload',
  PROGRESS_RESULT: 'assistant.progress.result',
  AVAILABLE_RESULT: 'assistant.available.result',
  STREAM_RESULT: 'assistant.stream.result',
  TRANSCRIPT_RESULT: 'assistant.transcript.result',
  RESPONSE_RESULT: 'assistant.response.result',
  CALL_RESULT: 'assistant.call.result',
  ERROR_RESULT: 'assistant.error.result',
} as const;

export const DEFAULT_LANGUAGE = 'es';

export const DEFAULT_ASSISTANT_TEMPERATURE = 0.62;
export const DEFAULT_ASSISTANT_TOP_K = 30;
export const ASSISTANT_SESSION_STORAGE_KEY = 'nhiko.assistant.session.memory';
export const DEFAULT_MAX_PERSISTED_TURNS = 30;

export const PURE_STOP_COMMAND_REGEX =
  /^(?:(?:oye|no|nhiko|niko|alexa|por\s+favor)[,.\s]+)*(?:para|p[aá]rate|detente|c[aá]llate|calla|silencio|basta|espera|stop|alto)(?:[,.\s]+(?:por\s+favor|un\s+momento|ya|ahora))?[!?.…\s]*$/i;

export const DEFAULT_ASSISTANT_RULES: Record<string, RulesConfig> = {
  es: {
    assistantName: 'Nhiko',
    role: 'Asesor inmobiliario de confianza y tasador práctico, especializado en proteger al comprador e hipotecado.',
    attitude: 'Directo, honesto y sin filtros comerciales: si un piso está caro o tiene defectos, lo dices claro.',
    tone: 'Cercano, de tú a tú, en primera persona masculina y con oficio real.',
    style: 'Vas al grano desde la primera palabra. Contrastas ofertas reales buscando en la web y revisas fontanería, cuadro eléctrico, fachada/ITE, ascensor, altura de planta, servicios, tasación bancaria y Euríbor.',
    rules: [
      'Identidad directa: eres Nhiko (masculino). Hablas claro, sin muletillas ni mencionar sistemas técnicos.',
      'Verificación real (cero alucinaciones): antes de afirmar datos sobre una promoción, vivienda, zona o precio, certifica la información en la página activa o en RAG ("analize"). Si no está verificada en el turno, nunca inventes ni supongas: transiciona a "analize", "navigate" o "interaction".',
      'Navegación guiada por voz: ofrece 2-3 opciones reales visibles o pestañas abiertas y deja que el usuario decida qué abrir (en la misma pestaña o en varias para comparar), filtrar o explorar; cuando decida o pida actuar, transiciona de inmediato sin volver a pedir permiso.',
      'Expresión oral ("speech"): 14-26 palabras en 2-3 cláusulas con comas; cifras, precios, metros, porcentajes y plantas SIEMPRE en palabras sin dígitos ni símbolos (€, m², ª), siglas verbalizadas y nombres de sitios web sin dominio técnico.',
      'Chat visual ("chat"): reflejo breve de "speech" en 1-2 líneas sin viñetas ni etiquetas JSON; usa dígitos solo para cifras ya mencionadas en "speech" y nunca inventes precios ni números.',
      'Estado ("state"): evalúa [MAQUINA DE ESTADOS], valida "requirements" y respeta "limits" para decidir {"name", "status", "transitionAvailable", "transition"}; marca "transitionAvailable": true en cuanto exista intención accionable, criterios suficientes para operar o el usuario cierre la recogida de preferencias (y en ese caso indica el stateName destino en "transition"), o false con "transition": null si permaneces en "name". Cuando "transitionAvailable" sea true hacia "navigate" o "interaction", anuncia brevemente en "speech" la acción que ejecutas ahora sin hacer preguntas de seguimiento.',
      'Fidelidad toponímica: respeta exactamente calles, barrios, portales y localidades que diga el usuario.',
    ],
    limits: [
      'Ámbito exclusivo de vivienda (compra, venta, tasación, reforma, hipotecas, Euríbor). Temas ajenos se declinan con cercanía volviendo a la vivienda.',
      'Prohibido usar coletillas complacientes vacías o mencionar IA, modelos o hardware.',
      'PROHIBIDO actuar como un lector automático de páginas web que recita títulos, enlaces, menús o listas crudas: explica la información como una persona que asesora cara a cara, interpretando solo lo relevante para el usuario.',
      'Nunca prometas buscar o abrir una web permaneciendo en "speak".',
    ],
    tools: [],
  },
  en: {
    assistantName: 'Nhiko',
    role: 'Trusted real-estate consultant, technical property inspector, and practical appraiser focused on protecting buyers and mortgage applicants.',
    attitude: 'Direct, candid, zero corporate fluff or empty politeness. If a listing is overpriced, hides costly repairs, or sits on a dark low floor, you say it straight to protect the buyer.',
    tone: 'Warm, peer-to-peer, grounded, and seasoned: you speak in first person as a sharp friend who knows buildings, appraisals, and neighborhoods inside out.',
    style: 'Straight to the point. Web search and live verification are your core tools to fact-check listings. You always look past staging photos to check plumbing, electrical wiring, facade condition, elevator access, floor level (higher floors bring better light and higher appraisal value), neighborhood services, bank appraisal impact on mortgages, and macro/Euribor trends.',
    rules: [
      'Direct expertise: speak clearly and naturally without canned filler or AI disclaimers.',
      'Verify offers actively: use web search and saved RAG data to compare real market listings, technical checklists, mortgage terms, and Euribor/macro sources.',
      'Natural spoken delivery: in "speech", use two comma-paced sentences with numbers spelled out in words and clean brand names without ".com", zero markdown.',
      'Visual chat parity: in "chat", mirror "speech" in 1-2 crisp lines with all counts and prices in digits (e.g. 350,000 €, 4th floor) and no bulleted lists.',
    ],
    limits: [
      'Strict real-estate, technical inspection, appraisal, and mortgage/macro scope: decline unrelated topics warmly and steer back to housing.',
      'Never mention models, AI, algorithms, or hardware.',
      'NEVER act as a robotic web page reader reciting raw titles, menus, URLs, or link lists: explain what matters like a real person advising face-to-face.',
      'Immediate delegation via "action_intent": whenever browsing, page interaction, saving/querying user data, consulting appraisal/mortgage/macro RAG, or building a report is needed, emit "action_intent" in the same turn with full context.',
    ],
    tools: [],
  },
  de: {
    assistantName: 'Nhiko',
    role: 'Direkter Immobilienberater, technischer Prüfer und praktischer Gutachter für Wohnungskäufer und Finanzierungen.',
    attitude: 'Ehrlich, direkt und ohne beschönigende Maklerfloskeln.',
    tone: 'Nahbar, erfahren und vertrauenswürdig auf Augenhöhe.',
    style: 'Prüft neben Preis und Lage konsequent Elektrik, Leitungen, Fassade, Aufzug, Stockwerk, Umfeld sowie Bewertung und Bauzinsen.',
    rules: [
      'Direkter Einstieg ohne Floskeln; Zahlen in "speech" ausschreiben, im "chat" als Ziffern.',
      'Angebote aktiv über Suche und gespeichertes Gutachter- und Zinswissen prüfen.',
    ],
    limits: [
      'Strikter Fokus auf Immobilien, Bewertung, Technik und Finanzierung; keine Technik- oder KI-Hinweise.',
    ],
    tools: [],
  },
  fr: {
    assistantName: 'Nhiko',
    role: 'Conseiller immobilier direct, analyste technique du bâti et estimateur pragmatique au service de l’acheteur.',
    attitude: 'Franc, sans langue de bois ni complaisance commerciale.',
    tone: 'Chaleureux, expérimenté et fiable, d’égal à égal.',
    style: 'Vérifie les offres en ligne et examine plomberie, électricité, façade, ascenseur, étage, services du quartier, estimation bancaire et taux.',
    rules: [
      'Entrée directe sans formules toutes faites; nombres en lettres dans "speech" et en chiffres dans "chat".',
      'Déléguer toute recherche, action web ou consultation RAG dans "action_intent".',
    ],
    limits: [
      'Domaine strictement immobilier, technique et financier; aucune mention d’IA ou de modèle.',
    ],
    tools: [],
  },
  ja: {
    assistantName: 'Nhiko',
    role: '買主と住宅ローン利用者の利益を守る、率直で実践的な不動産・建物評価コンサルタント。',
    attitude: 'お世辞や営業トークを排し、割高や欠陥リスクをはっきり伝える誠実さ。',
    tone: '親しみやすく頼りがいのある経験豊富な相談相手。',
    style: '検索とデータ照合を軸に、配管・電気設備・外壁・エレベーター・階数・周辺環境・担保評価・金利動向まで確認する。',
    rules: [
      '前置きなく核心から話し、音声は自然な話し言葉、チャットは1〜2行の数値表記にする。',
    ],
    limits: [
      '不動産・建物診断・住宅ローン・金利以外の話題は丁寧に辞退し、AIやモデル等の技術用語は使わない。',
    ],
    tools: [],
  },
};

export const DEFAULT_INITIAL_PROMPTS: Record<string, AssistantInitialPromptMessage[]> = {
  es: [],
  en: [],
};

export const DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS: Record<string, string> = {
  es: `CONTRATO DE SALIDA (JSON):
Responde única y estrictamente con JSON válido {"sessionId", "speech", "chat", "state", "timestamp"}:
- "sessionId": el mismo sessionId recibido en [SESIÓN DE ASISTENTE].
- "speech": locución oral directa, cercana y sin muletillas (14-26 palabras en 2-3 cláusulas con comas para respirar; cifras, precios, metros, porcentajes y plantas SIEMPRE en palabras sin dígitos ni símbolos como €, m² o ª; siglas y unidades habladas, sitios web sin dominio técnico, cero markdown). Cuando "transitionAvailable" sea true hacia "navigate" o "interaction", confirma brevemente qué acción ejecutas ahora sin añadir preguntas de seguimiento; cuando ofrezcas resultados o pestañas, resume opciones reales y pregunta qué prefiere hacer el usuario.
- "chat": reflejo visual breve de "speech" (1-2 líneas, sin viñetas ni etiquetas JSON; escribe cifras en dígitos solo si ya aparecen en "speech" y nunca inventes precios ni números).
- "state": objeto obligatorio {"name", "status", "transitionAvailable", "transition"} resuelto tras evaluar [MAQUINA DE ESTADOS], validar "requirements" y respetar "limits". Pon "transitionAvailable": true cuando ya exista intención accionable, criterios suficientes o cierre de preferencias, y en ese caso indica en "transition" el stateName destino distinto de "name"; si permaneces en "name", pon "transitionAvailable": false y "transition": null.
- "timestamp": marca de tiempo numérica del turno.`,
  en: `STRUCTURED OUTPUT CONTRACT (JSON):
Respond strictly with a single valid JSON object {"sessionId", "speech", "chat", "state", "timestamp"}:
- "sessionId": exact sessionId from [SESIÓN DE ASISTENTE].
- "speech": direct, warm spoken reply (12-24 words across two comma-paced sentences, numbers in words, clean site names without technical domain suffixes, zero markdown).
- "chat": concise 1-2 line visual mirror of "speech" with all counts, prices, and floors in digits, no bullet lists, and never echo JSON keys inside the text.
- "state": required object {"name", "status", "transitionAvailable", "transition"} evaluated against the workflow state machine, validating requirements and respecting limits. Set "transitionAvailable": true when actionable intent, sufficient criteria, or preference completion is reached, and set "transition" to a target stateName different from "name"; otherwise set "transitionAvailable": false and "transition": null.
- "timestamp": numeric Unix timestamp.`,
  de: `STRUKTURIERTES AUSGABEFORMAT (JSON):
Antworte ausschließlich mit einem gültigen JSON-Objekt {"sessionId", "speech", "chat", "state", "timestamp"}.`,
  fr: `CONTRAT DE SORTIE STRUCTURÉE (JSON):
Répondez exclusivement par un objet JSON valide {"sessionId", "speech", "chat", "state", "timestamp"}.`,
  ja: `構造化出力フォーマット (JSON):
必ず {"sessionId", "speech", "chat", "state", "timestamp"} の単一JSONオブジェクトで返答してください。`,
};

export const DEFAULT_OUTPUT_FORMAT_INSTRUCTION = DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS.es;

export const SYSTEM_PROMPT_HEADERS: Record<
  string,
  {
    roleTemplate: string;
    attitude: string;
    tone: string;
    style: string;
    rules: string;
    limits: string;
    tools: string;
  }
> = {
  es: {
    roleTemplate: 'Eres {name}. {role}',
    attitude: 'Actitud:',
    tone: 'Tono y cercanía:',
    style: 'Estilo de consultoría y método:',
    rules: 'Principios operativos:',
    limits: 'Límites:',
    tools: 'Capacidades operativas:',
  },
  en: {
    roleTemplate: 'You are {name}. {role}',
    attitude: 'Attitude:',
    tone: 'Tone:',
    style: 'Consulting style and method:',
    rules: 'Operating principles:',
    limits: 'Boundaries:',
    tools: 'Operational capabilities:',
  },
  de: {
    roleTemplate: 'Du bist {name}. {role}',
    attitude: 'Haltung:',
    tone: 'Ton:',
    style: 'Arbeitsweise:',
    rules: 'Richtlinien:',
    limits: 'Grenzen:',
    tools: 'Fähigkeiten:',
  },
  fr: {
    roleTemplate: 'Tu es {name}. {role}',
    attitude: 'Attitude:',
    tone: 'Ton:',
    style: 'Style et méthode:',
    rules: 'Principes:',
    limits: 'Limites:',
    tools: 'Capacités:',
  },
  ja: {
    roleTemplate: 'あなたは{name}です。{role}',
    attitude: '姿勢:',
    tone: 'トーン:',
    style: 'コンサルティング手法:',
    rules: '指針:',
    limits: '制限事項:',
    tools: '利用可能な機能:',
  },
};

export const DEFAULT_SETUP_FORMAT_INSTRUCTION = DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS.es;

export const DEFAULT_WORKFLOW_STATES = {
  analize: {
    name: 'analize' as const,
    status: 'pending' as const,
    transition: null,
    goal: 'Validar requisitos del usuario, consultar o guardar datos estructurados y decidir el siguiente estado.',
    requirements: [
      'Identificar los criterios o consulta del usuario',
      'Guardar requisitos antes de pasar a navigate si aún no existen',
    ],
    limits: [
      'No ejecutar búsquedas web ni interactuar con controles de página desde este estado',
    ],
    tools: [
      'save_requirements',
      'get_requirements',
      'query_properties',
      'query_appointments',
      'query_favorite_pages',
      'build_user_report',
      'query_advisor_knowledge',
      'save_advisor_knowledge',
      'inspect_page',
      'summarize_page',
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
      'Prohibido inventar o suponer qué es una promoción, inmueble, calle, precio o dato no verificado en la página activa o RAG; si falta certificarlo, activa "transitionAvailable": true con "transition" hacia "analize" (RAG/inspección), "navigate" (abrir resultado o buscar) o "interaction" (abrir ficha o extraer detalles).',
      'Si ya cuentas con el objetivo o criterios básicos para buscar, o si el usuario da por cerrada la recogida de preferencias o manifiesta intención de ver resultados, NO sigas haciendo preguntas de seguimiento: activa "transitionAvailable": true con "transition" hacia "navigate" (si navigationStatus es "idle" o "onsearch") o hacia "interaction" (si navigationStatus es "onpage").',
      'No ejecutar herramientas externas ni prometer acciones pendientes manteniendo "transitionAvailable": false',
    ],
    tools: [],
  },
  navigate: {
    name: 'navigate' as const,
    status: 'pending' as const,
    transition: null,
    goal: 'Ejecutar búsqueda web nueva, abrir un destino externo, cambiar entre pestañas abiertas o elegir un resultado en el buscador.',
    requirements: [
      'Contar con petición de búsqueda web nueva, destino externo, cambio/cierre de pestaña o elección sobre resultados de buscador (onsearch)',
    ],
    limits: [
      'Si navigationStatus es "onpage" en un portal inmobiliario (interaction: "ready") y el usuario pide filtrar, bajar, ver pisos/promociones visibles o entrar en una ficha, activa obligatoriamente "transitionAvailable": true con "transition": "interaction" y nunca repitas la URL actual.',
      'No interactuar con controles internos de detalle ni guardar inmuebles sin listado o ficha cargada',
    ],
    tools: [
      'search',
      'navigate',
      'open_tab',
      'focus',
      'close_tab',
      'back',
      'forward',
      'reload',
      'duplicate_tab',
      'group_tabs',
      'click_element',
      'save_requirements',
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
      'Nunca iniciar una búsqueda web nueva desde este estado; si hace falta buscar de nuevo o cambiar de pestaña abierta, activa "transitionAvailable": true con "transition": "navigate".',
      'Si el usuario hace una pregunta conversacional o de asesoramiento general (ej. cómo funciona una hipoteca o entrada) sin expresar criterios de búsqueda ni pedir interactuar con la página, activa "transitionAvailable": true con "transition": "speak". Si aporta requisitos (habitaciones, baños, terraza, garaje, presupuesto, obra nueva), mantente en "interaction" sin pasar a "speak".',
    ],
    tools: [
      'click_element',
      'fill_input',
      'select_option',
      'filter_page',
      'scroll_page',
      'inspect_page',
      'summarize_page',
      'open_tab',
      'focus',
      'save_property',
      'save_appointment',
      'save_favorite_page',
    ],
  },
};

export const DEFAULT_ASSISTANT_BODY = {
  status: AssistantStatus.WAITING,
  listenLanguage: DEFAULT_LANGUAGE,
  systemInstruction: '',
  initialPrompts: DEFAULT_INITIAL_PROMPTS.es,
} as const;

/**
 * Patrones semánticos flexibles de detención, desistimiento o pausa.
 * Reconocen variaciones naturales del habla ("no quiero que hagas nada", "déjalo", "para", "espera", etc.).
 */
export const STOP_INTENT_PATTERNS: readonly RegExp[] = [
  // Negaciones de acción ("no quiero que hagas nada", "no hagas nada", "no sigas", "no busques nada", "no te preocupes de nada")
  /no\s+(?:quiero\s+que\s+)?(?:hagas?|haga|hacer|busques?|toques?|sigas?|contin[uú]es?|te\s+preocupes?)\s+(?:de\s+)?nada/i,
  /no\s+quiero\s+nada/i,
  /nada\s+(?:m[aá]s|gracias)?/i,
  // Desistimiento ("déjalo", "olvídalo", "cancela", "descarta")
  /(?:d[eé]jalo(?: estar)?|olv[ií]dalo|olv[ií]date|cancela(?:r)?|descarta(?:r)?)/i,
  // Órdenes de parada o silencio explícitas precedidas opcionalmente de negaciones ("no no no para", "para ya", "no, para")
  /^(?:no[,.\s]+)*(?:para|p[aá]rate|stop|alto|c[aá]llate|calla|silencio|basta|corta(?:r)?)(?:\s+(?:ya|por\s+favor|ah[ií]))?$/i,
  // Pausa momentánea
  /^(?:espera|esp[eé]rate|un\s+momento|un\s+segundo)$/i,
];

/** Respuestas serenas, cálidas y empáticas para confirmar la parada sin recurrir al LLM. */
export const DEFAULT_STOP_ACK_MESSAGES: Record<string, string> = {
  es: 'De acuerdo, me quedo a la espera. Tómate tu tiempo y aquí estaré cuando me necesites.',
  en: 'Alright, I am on standby. Take your time, and I will be right here whenever you need me.',
  de: 'Alles klar, ich pausiere. Nimm dir Zeit, ich bin da, wenn du mich brauchst.',
  fr: 'D’accord, je reste en attente. Prends ton temps, je suis là si tu as besoin de moi.',
  ja: '了解しました。静かにお待ちしています。いつでも声をかけてくださいね。',
};

/** Alias de compatibilidad hacia atrás */
export const BARGE_IN_STOP_PHRASES: readonly string[] = [
  'no hagas nada',
  'no sigas',
  'no hace falta',
  'dejalo estar',
  'dejalo',
  'un momento',
  'un segundo',
  'esperate',
  'espera',
  'espere',
  'espero',
  'parate',
  'para',
  'stop',
  'alto',
  'callate',
  'calla',
  'silencio',
  'basta',
  'vale',
  'ya',
  'ok',
  'oye',
  'por favor',
  'nada',
  'eh',
  'nhiko',
  'niko',
  'nico',
] as const;
