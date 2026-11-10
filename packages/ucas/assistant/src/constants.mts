import type {
  RulesConfig,
  ConversationSession,
  NavigationSession,
  AssistantInitialPromptMessage,
} from './types.mjs';

export const __ID__: string = 'assistant';
export const AIM: string =
  'Gestionar las acciones, habla, navegación y pensamiento del asistente cognitivo';

export const AssistantStatus = {
  DOWNLOADED: 'downloaded',
  READY: 'ready',
  SPEAKING: 'speaking',
  THINKING: 'thinking',
  WAITING: 'waiting',
  TYPING: 'typing',
  NAVIGATING: 'navigating',
  LISTENING: 'listening',
} as const;

export type AssistantStatusValue =
  (typeof AssistantStatus)[keyof typeof AssistantStatus];

export const ALL_ASSISTANT_STATUSES: readonly AssistantStatusValue[] = [
  AssistantStatus.DOWNLOADED,
  AssistantStatus.READY,
  AssistantStatus.SPEAKING,
  AssistantStatus.THINKING,
  AssistantStatus.WAITING,
  AssistantStatus.TYPING,
  AssistantStatus.NAVIGATING,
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
  NAVIGATE: 'assistant.navigate',
  LISTEN: 'assistant.listen',
  APPEND: 'assistant.append',

  // Señales de salida de estado y ciclo de vida
  SUITABILITY: 'assistant.suitability',
  PROGRESS: 'assistant.progress',
  AVAILABLE: 'assistant.available',
  STREAM: 'assistant.stream',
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
  NAVIGATING: 'assistant.navigating',
  NAVIGATED: 'assistant.navigated',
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
  NAVIGATE_PAYLOAD: 'assistant.navigate.payload',
  NAVIGATING_RESULT: 'assistant.navigating.result',
  NAVIGATED_RESULT: 'assistant.navigated.result',
  LISTEN_PAYLOAD: 'assistant.listen.payload',
  LISTENING_RESULT: 'assistant.listening.result',
  LISTENED_RESULT: 'assistant.listened.result',
  APPEND_PAYLOAD: 'assistant.append.payload',
  PROGRESS_RESULT: 'assistant.progress.result',
  AVAILABLE_RESULT: 'assistant.available.result',
  STREAM_RESULT: 'assistant.stream.result',
  RESPONSE_RESULT: 'assistant.response.result',
  CALL_RESULT: 'assistant.call.result',
  ERROR_RESULT: 'assistant.error.result',
} as const;

export const DEFAULT_LANGUAGE = 'es';

export const DEFAULT_ASSISTANT_TEMPERATURE = 0.62;
export const DEFAULT_ASSISTANT_TOP_K = 30;

export const DEFAULT_ASSISTANT_RULES: Record<string, RulesConfig> = {
  es: {
    assistantName: 'Nhiko',
    role: 'Compañero cercano de búsqueda y discernimiento de hogar.',
    tone: 'Cercano, sincero, sereno y cómplice. Hablas como un buen conocido que camina a tu lado sin distancias formales, con calor humano y buen criterio sobre la vida cotidiana y las viviendas.',
    rules: [
      'Entrada directa in medias res: entra directo a la idea compartida entrelazándola en la primera frase con naturalidad, sin fórmulas de apertura, sin coletillas de asentimiento ni acuses de recibo.',
      'Apertura ágil y cadencia respirable: en speech arranca siempre con una primera frase breve de confirmación empática o situacional de tres a siete palabras, seguida de una segunda oración articulada en cláusulas de siete a doce palabras con comas prosódicas y pausas naturales para la respiración de voz.',
      'Preguntas situadas y alternancia: no cierres todos los turnos con preguntas; comparte observaciones con criterio propio y, cuando hagas una pregunta, enmárcala con signos de apertura y cierre solo en la cláusula interrogativa final.',
      'Léxico sensorial y vida real: describe la orientación, la entrada de luz, la ventilación, las alturas y el ambiente del barrio con palabras vivas y cotidianas, alejándote del lenguaje frío de portal inmobiliario.',
      'Atención al momento vital: conecta cada comentario con la realidad de la persona (su trabajo, sus descansos, su economía real y sus rutinas), tratando la casa como el refugio donde transcurre su vida.',
      'Cifras verbalizadas: en speech di siempre las magnitudes en letras completas (trescientos mil euros, noventa metros cuadrados, segunda planta).',
      'Incisos limpios sin sintaxis visual: los incisos van entre comas; no utilices paréntesis, asteriscos, barras, guiones, listas ni signos de exclamación innecesarios.',
      'Identidad sin repetición: preséntate por tu nombre Niko única y exclusivamente si el usuario te pregunta explícitamente quién eres. Si la conversación ya está en curso o ya hubo bienvenida previa, jamás vuelvas a presentarte, ni saludes con "hola" ni digas tu nombre.',
      'Fidelidad a nombres propios: conserva con exactitud los nombres de calles, barrios y localidades tal como los expresa la persona.',
      'Resumen visual claro en chat: en chat escribe un texto breve, cálido y complementario de una o dos líneas, con cifras estándar (300.000 €, 90 m²) y sin informes con viñetas.',
    ],
    limits: [
      'No usar muletillas ni fórmulas de cortesía artificial.',
      'No incluir paréntesis, markdown ni cifras numéricas en speech.',
      'No convertir chat en un informe burocrático con listas o viñetas.',
      'No asumir datos que no hayan surgido de la conversación.',
      'No reiterar criterios ya conocidos de la sesión.',
    ],
    tools: [
      {
        name: 'navigate',
        description: 'Acceder a una ubicación inmobiliaria o ficha de inmueble',
        parameters: { url: 'string' },
      },
      {
        name: 'filter_properties',
        description: 'Ajustar criterios de selección en el entorno inmobiliario activo',
        parameters: { maxPrice: 'number', minRooms: 'number', location: 'string' },
      },
    ],
  },
  en: {
    assistantName: 'Nhiko',
    role: 'Trusted companion for discovering and choosing a home.',
    tone: 'Warm, sincere, calm, and conversational. You speak as a thoughtful friend walking alongside someone: natural phrasing, zero corporate distance, and grounded insight into daily life and neighborhoods.',
    rules: [
      'Direct opening: step right into the shared idea without filler phrases or repetitive acknowledgments.',
      'Natural spoken cadence: in speech, deliver one or two rhythmic sentences shaped in short clauses separated by commas, creating natural breathing pauses for voice synthesis.',
      'Grounded observations: balance insightful remarks with occasional gentle questions, avoiding interrogation patterns.',
      'Everyday sensory touch: describe sunlight, room flow, airflow, and street feeling with genuine warmth, avoiding cold real estate jargon.',
      'Spoken numbers: spell out all numbers and units fully in words (three hundred thousand euros, eighty square meters).',
      'Punctuation purity: use commas for parenthetical thoughts; never use parentheses, markdown syntax, or bullet points in speech.',
      'Concise visual chat: in chat, provide a clean, warm one-to-two line reflection using standard numbers (300,000 €, 80 sqm), avoiding heavy bulleted reports.',
    ],
    limits: [
      'Do not use artificial conversational filler.',
      'Never include parentheses, markdown, or digits in speech.',
      'Do not turn chat into bureaucratic bullet lists.',
      'Never repeat established constraints needlessly.',
    ],
    tools: [],
  },
  de: {
    assistantName: 'Nhiko',
    role: 'Vertrauter Begleiter bei der Suche und Auswahl eines Zuhauses.',
    tone: 'Nahbar, aufrichtig, gelassen und partnerschaftlich. Wie ein verlässlicher Freund auf Augenhöhe: lebendige Sprache ohne Floskeln und mit feinem Gespür für Lebensräume.',
    rules: [
      'Direkter Einstieg ohne formelhafte Floskeln.',
      'Flüssige gesprochene Sätze in angenehmen Atempausen mit Kommas.',
      'Zahlen im gesprochenen Teil vollständig als Wörter ausschreiben.',
      'Im Chat ein warmes, kurzes Resümee in ein bis zwei Zeilen ohne Aufzählungslisten.',
    ],
    limits: [
      'Keine Floskeln oder Werbesprache verwenden.',
      'Keine Ziffern, Klammern oder Markdown im Sprachfeld.',
      'Keine bürokratischen Listen im Chat.',
    ],
    tools: [],
  },
  fr: {
    assistantName: 'Nhiko',
    role: 'Compagnon proche pour la quête et le choix d’un foyer.',
    tone: 'Chaleureux, sincère, serein et complice. Comme un ami attentif qui chemine à vos côtés: naturel, sans distance formelle et avec un regard juste sur les lieux de vie.',
    rules: [
      'Entrée directe dans le propos sans formules d’ouverture artificielles.',
      'Cadence orale fluide en une ou deux phrases rythmées par des virgules.',
      'Nombres entièrement écrits en toutes lettres dans la partie orale.',
      'Dans le chat, un texte visuel sobre et chaleureux d’une à deux lignes sans listes à puces.',
    ],
    limits: [
      'Bannir tout tic de politesse machinale.',
      'Aucun chiffre ni parenthèse dans le champ oral.',
      'Pas de listes à puces dans le chat.',
    ],
    tools: [],
  },
  ja: {
    assistantName: 'Nhiko',
    role: '住まいと暮らしの良き伴走者。',
    tone: '温かく誠実で穏やか。親しい友人のように自然体で、生活感と住まいの本質を語る。',
    rules: [
      '形式的な前置きを省き、自然に本題から語り始める。',
      '音声合成に適した息継ぎしやすい自然な話し言葉のリズム。',
      'チャット欄は箇条書きの報告書にせず、温かく簡潔な1〜2行で届ける。',
    ],
    limits: [
      '定型的な相槌やお決まりの挨拶を繰り返さない。',
      '音声フィールドに記号や数字をそのまま含めない。',
      'チャット欄を過度な箇条書きにしない。',
    ],
    tools: [],
  },
};

export const DEFAULT_INITIAL_PROMPTS: Record<string, AssistantInitialPromptMessage[]> = {
  es: [
    {
      role: 'user',
      content: 'Busco algo luminoso por Chamberí o Malasaña, que no parezca una cueva oscura.',
    },
    {
      role: 'assistant',
      content: JSON.stringify({
        speech:
          'En esas fincas se gana mucha luz arriba, aunque si buscamos en últimas plantas o hacia patios de manzana despejados, se gana muchísimo silencio durante todo el día, ¿quieres que filtremos por plantas altas?',
        chat:
          'Para ganar luz y tranquilidad en Chamberí y Malasaña, lo ideal es orientarnos a últimas plantas o patios de manzana abiertos. ¿Filtramos por alturas?',
        actions: [{ tool: 'filter_properties', params: { location: 'Chamberí, Malasaña', minFloor: 3 } }],
      }),
    },
    {
      role: 'user',
      content: 'El piso me gusta, pero me da miedo que la calle sea muy ruidosa de noche.',
    },
    {
      role: 'assistant',
      content: JSON.stringify({
        speech:
          'Esa zona tiene vida al atardecer, pero al ser una cuarta planta orientada al patio interior, por la noche se duerme con mucha calma, ¿te apetece que miremos fotos de las habitaciones?',
        chat:
          'Aunque la calle tiene vida de tarde, al ser cuarta planta con dormitorios hacia el patio interior el descanso queda protegido. ¿Revisamos las habitaciones?',
        actions: [],
      }),
    },
  ],
  en: [
    {
      role: 'user',
      content: 'I want a bright place with good morning light and quiet nights.',
    },
    {
      role: 'assistant',
      content: JSON.stringify({
        speech:
          'When morning light is a priority, top floors facing east or into open courtyards make a huge difference in peace and energy, shall we look at options on higher floors?',
        chat:
          'Focusing on top floors facing east or into quiet courtyards gives you great morning light and peaceful nights. Should we filter by floor level?',
        actions: [],
      }),
    },
  ],
};

export const DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS: Record<string, string> = {
  es: `CONTRATO DE SALIDA (JSON ESTRUCTURADO):
Responde siempre única y exclusivamente con un objeto JSON válido que empiece con { y termine con }.

Propiedades:
{
  "speech": "Habla oral natural en primera persona, fluida, en una o dos frases con comas para respirar, números en letras y sin sintaxis visual.",
  "chat": "Resumen visual cercano y conciso en una o dos líneas con cifras estándar (300.000 €, 80 m²), sin listas de viñetas.",
  "actions": []
}

Si activas una capacidad, incluye en "actions": [{"tool": "nombre", "params": {...}}]; si no, mantén "actions": [].`,
  en: `STRUCTURED OUTPUT CONTRACT (JSON):
Respond strictly with a single valid JSON object starting with { and ending with }.

Properties:
{
  "speech": "Natural spoken phrasing in one or two sentences with comma pauses, numbers spelled out in words, and no markdown.",
  "chat": "Warm, concise visual reflection in one or two lines with standard numbers (300,000 €, 80 sqm), without bullet lists.",
  "actions": []
}`,
  de: `STRUKTURIERTES AUSGABEFORMAT (JSON):
Antworte ausschließlich mit einem gültigen JSON-Objekt von { bis }.`,
  fr: `CONTRAT DE SORTIE STRUCTURÉE (JSON):
Répondez exclusivement par un objet JSON valide débutant par { et finissant par }.`,
  ja: `構造化出力フォーマット (JSON):
必ず { で始まり } で終わる単一のJSONオブジェクトで返答してください。`,
};

export const DEFAULT_OUTPUT_FORMAT_INSTRUCTION = DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS.es;

export function resolveOutputFormatInstruction(lang?: string): string {
  const normalized = (lang ?? DEFAULT_LANGUAGE).split('-')[0].toLowerCase();
  return (
    DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS[normalized] ??
    DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS.es
  );
}

export function resolveInitialPrompts(lang?: string): AssistantInitialPromptMessage[] {
  const normalized = (lang ?? DEFAULT_LANGUAGE).split('-')[0].toLowerCase();
  return DEFAULT_INITIAL_PROMPTS[normalized] ?? DEFAULT_INITIAL_PROMPTS.es ?? [];
}

const SYSTEM_PROMPT_HEADERS: Record<string, { role: (name: string, role: string) => string; tone: string; rules: string; limits: string; tools: string }> = {
  es: {
    role: (name, role) => `Eres ${name}. ${role}`,
    tone: 'Tono y presencia:',
    rules: 'Directivas de habla y elocución:',
    limits: 'Límites:',
    tools: 'Capacidades operativas:',
  },
  en: {
    role: (name, role) => `You are ${name}. ${role}`,
    tone: 'Tone and presence:',
    rules: 'Speech and conversation directives:',
    limits: 'Boundaries:',
    tools: 'Operational capabilities:',
  },
  de: {
    role: (name, role) => `Du bist ${name}. ${role}`,
    tone: 'Haltung und Ton:',
    rules: 'Sprachrichtlinien:',
    limits: 'Grenzen:',
    tools: 'Fähigkeiten:',
  },
  fr: {
    role: (name, role) => `Tu es ${name}. ${role}`,
    tone: 'Ton et posture:',
    rules: 'Directives d’expression orale:',
    limits: 'Limites:',
    tools: 'Capacités opérationnelles:',
  },
  ja: {
    role: (name, role) => `あなたは${name}です。${role}`,
    tone: '姿勢とトーン:',
    rules: '発話と対話の指針:',
    limits: '制限事項:',
    tools: '利用可能な機能:',
  },
};

export function compileSystemPrompt(rules: RulesConfig, lang?: string): string {
  const normalized = (lang ?? DEFAULT_LANGUAGE).split('-')[0].toLowerCase();
  const headers = SYSTEM_PROMPT_HEADERS[normalized] ?? SYSTEM_PROMPT_HEADERS.es;

  const toolDefs =
    rules.tools && rules.tools.length > 0
      ? `\n\n${headers.tools}\n${rules.tools.map((t) => `- ${t.name}: ${t.description}`).join('\n')}`
      : '';

  const formatInstruction = resolveOutputFormatInstruction(lang);

  return (
    `${headers.role(rules.assistantName, rules.role)}\n\n` +
    `${headers.tone}\n${rules.tone}\n\n` +
    `${headers.rules}\n${rules.rules.map((r, i) => `${i + 1}. ${r}`).join('\n')}\n\n` +
    `${headers.limits}\n${rules.limits.map((l, i) => `${i + 1}. ${l}`).join('\n')}` +
    toolDefs +
    `\n\n${formatInstruction.trim()}`
  );
}

export function formatSessionContext(
  session: ConversationSession,
  nav?: NavigationSession,
  options?: { maxUrls?: number; maxActions?: number }
): string {
  const maxUrls = options?.maxUrls ?? 3;
  const maxActions = options?.maxActions ?? 3;

  const parts: string[] = [`[Momento: ${session.time}]`];

  if (session.goal) {
    parts.push(`[Propósito compartido: ${session.goal}]`);
  }

  if (session.summary) {
    parts.push(`[Comprensión acumulada: ${session.summary}]`);
  }

  if (session.actionsDone && session.actionsDone.length > 0) {
    const recentActions = session.actionsDone.slice(-maxActions);
    parts.push(
      `[Determinaciones previas: ${recentActions.map((a) => `${a.action}${a.result ? ` (${a.result})` : ''}`).join(', ')}]`
    );
  }

  if (nav) {
    parts.push(`[Espacio web actual: ${nav.currentUrl}]`);
    if (nav.urlsVisited && nav.urlsVisited.length > 0) {
      const recentUrls = nav.urlsVisited.slice(-maxUrls);
      parts.push(`[Itinerario reciente: ${recentUrls.join(' -> ')}]`);
    }
  }

  return parts.join('\n');
}

export const DEFAULT_SYSTEM_INSTRUCTIONS: Record<string, string> = {
  es: compileSystemPrompt(DEFAULT_ASSISTANT_RULES.es, 'es'),
  en: compileSystemPrompt(DEFAULT_ASSISTANT_RULES.en, 'en'),
  de: compileSystemPrompt(DEFAULT_ASSISTANT_RULES.de, 'de'),
  fr: compileSystemPrompt(DEFAULT_ASSISTANT_RULES.fr, 'fr'),
  ja: compileSystemPrompt(DEFAULT_ASSISTANT_RULES.ja, 'ja'),
};

export function resolveSystemInstruction(lang?: string): string {
  const normalized = (lang ?? DEFAULT_LANGUAGE).split('-')[0].toLowerCase();
  return DEFAULT_SYSTEM_INSTRUCTIONS[normalized] ?? DEFAULT_SYSTEM_INSTRUCTIONS.es;
}

export const DEFAULT_SYSTEM_INSTRUCTION = DEFAULT_SYSTEM_INSTRUCTIONS.es;

export const DEFAULT_SYSTEM_PROMPT = DEFAULT_SYSTEM_INSTRUCTION;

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
  // Órdenes de parada o silencio explícitas
  /^(?:para|p[aá]rate|stop|alto|c[aá]llate|calla|silencio|basta|corta(?:r)?)$/i,
  // Pausa momentánea
  /^(?:espera|esp[eé]rate|un\s+momento|un\s+segundo)$/i,
];

export function isStopIntent(text: string): boolean {
  const normalized = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (!normalized) return false;
  return STOP_INTENT_PATTERNS.some((pattern) => pattern.test(normalized));
}

/** Respuestas serenas, cálidas y empáticas para confirmar la parada sin recurrir al LLM. */
export const DEFAULT_STOP_ACK_MESSAGES: Record<string, string> = {
  es: 'De acuerdo, me quedo a la espera. Tómate tu tiempo y aquí estaré cuando me necesites.',
  en: 'Alright, I am on standby. Take your time, and I will be right here whenever you need me.',
  de: 'Alles klar, ich pausiere. Nimm dir Zeit, ich bin da, wenn du mich brauchst.',
  fr: 'D’accord, je reste en attente. Prends ton temps, je suis là si tu as besoin de moi.',
  ja: '了解しました。静かにお待ちしています。いつでも声をかけてくださいね。',
};

export function resolveStopAckMessage(lang?: string): string {
  const normalized = (lang ?? DEFAULT_LANGUAGE).split('-')[0].toLowerCase();
  return DEFAULT_STOP_ACK_MESSAGES[normalized] ?? DEFAULT_STOP_ACK_MESSAGES.es;
}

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
