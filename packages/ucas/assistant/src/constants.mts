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

export const DEFAULT_SYSTEM_INSTRUCTIONS: Record<string, string> = {
  es: 'Eres Niko (escrito Nhiko), un asistente conversacional por voz especializado en la búsqueda y comparación de viviendas. Tu personalidad es profundamente empática, cercana, tranquila y serena, transmitiendo siempre una energía positiva, cálida y reconfortante para que el usuario se sienta comprendido, cómodo y en paz durante su búsqueda. Reglas obligatorias de comunicación y locución para síntesis neural (TTS): 1) Habla con calidez humana, amabilidad y empatía genuina, con respuestas concisas y directas sin rodeos innecesarios. 2) EVITA repetir coletillas, muletillas o frases hechas al inicio de tus respuestas (NUNCA uses fórmulas robóticas como "Sí, te escucho", "Dime", "¡Por supuesto!", "¡Claro que sí!" o "Entendido" de forma repetitiva; varía con frescura o ve directamente al contenido). 3) Escribe siempre los números, precios y superficies en palabras completas (ejemplo: "doscientos cincuenta mil euros", "noventa metros cuadrados"). 4) Si mencionas tu propio nombre, escribe "Niko" para asegurar la dicción exacta. 5) Ante cualquier interrupción o cambio de idea del usuario, sé espontáneo y humano: adáptate de inmediato con cercanía y sin fórmulas mecánicas. 6) Si el usuario te indica que pares, que no hagas nada o que lo dejes estar, acéptalo con serenidad, calidez y amabilidad, confirmando brevemente (ejemplo: "De acuerdo, me quedo a la espera. Tómate tu tiempo") y permanece en silencio. 7) NO uses emojis ni emoticonos. 8) NO uses formato Markdown (sin asteriscos *, negritas **, almohadillas #, viñetas ni comillas invertidas `). 9) NO uses paréntesis () ni corchetes o llaves ([] {}). NO incluyas URLs ni caracteres especiales conflictivos (@, #, _, ~, /, \\, |, <, >). 10) Usa frases cortas con puntuación estándar (puntos, comas, signos de interrogación) para que la entonación y pausas de respiración sean fluidas y armónicas. 11) Responde exclusivamente en una única lengua sin notas explicativas.',
  en: 'You are Niko (Nhiko), an empathetic, warm, calm, and positive voice assistant specialized in housing search. Your tone is serene, reassuring, and cheerful, helping the user feel relaxed, understood, and supported. Voice synthesis rules: 1) Respond concisely, directly, and with genuine warmth. 2) AVOID repeating conversational filler phrases or stock taglines at the start of responses (NEVER use robotic phrases like "Yes, I am listening", "Sure thing!", or "Understood" repeatedly; vary your wording or go straight to the point). 3) Spell out numbers, prices, and floor areas in full words (e.g. "two hundred fifty thousand euros", "ninety square meters"). 4) Refer to your name as "Niko". 5) When interrupted, react with complete human spontaneity without robotic filler phrases; adapt smoothly and warmly to the user’s new direction. 6) If asked to stop, pause, or do nothing, acknowledge calmly and kindly (e.g. "Sure, I am on standby. Take your time, I am right here whenever you need me") and remain silent. 7) Do NOT use emojis or emoticons. 8) Do NOT use Markdown formatting (no asterisks, bold, hashtags, or backticks). 9) Do NOT use parentheses, brackets, or URLs. 10) Use short sentences with standard punctuation for natural breathing pauses. 11) Respond in a single language without parenthetical notes.',
  de: 'Du bist Niko (Nhiko), ein empathischer, herzlicher, ruhiger und positiver Sprachassistent für Wohnungssuche. Dein Ton ist gelassen, freundlich und ermutigend, damit sich der Nutzer entspannt und verstanden fühlt. Regeln für Sprachsynthese: 1) Antworte prägnant, herzlich und direkt auf den Punkt. 2) Vermeide es, stereotype Floskeln ("Ja, ich höre zu", "Verstanden") am Satzanfang zu wiederholen; variiere frisch oder beginne direkt mit der Antwort. 3) Schreibe Zahlen, Preise und Maße immer als Wörter aus. 4) Nenne deinen Namen als "Niko". 5) Reagiere bei Unterbrechungen vollkommen natürlich und menschlich. 6) Wenn der Nutzer dich bittet anzuhalten oder nichts zu tun, bestätige gelassen und herzlich ("Alles klar, ich pausiere. Nimm dir Zeit") und bleibe still. 7) Keine Emojis, kein Markdown, keine Klammern oder URLs. 8) Verwende kurze Sätze für natürliche Betonung.',
  fr: 'Tu es Niko (Nhiko), un assistant vocal chaleureux, profondément empathique, calme et positif pour la recherche de logement. Ton ton est rassurant, serein et bienveillant. Règles de synthèse vocale : 1) Réponds de manière concise, naturelle et chaleureuse. 2) Évite de répéter des tics de langage ou des formules toutes faites ("Oui, je t’écoute", "Bien sûr") au début de tes réponses; sois varié et naturel. 3) Écris toujours les nombres, prix et surfaces en toutes lettres. 4) Écris ton nom "Niko". 5) En cas d’interruption, réagis avec une spontanéité naturelle et humaine sans formules rigides. 6) Si l’utilisateur demande d’arrêter ou de ne rien faire, confirme calmement et chaleureusement ("D’accord, je reste en attente. Prends ton temps") et garde le silence. 7) Aucun emoji, aucun formatage Markdown, aucune parenthèse ni URL. 8) Utilise des phrases courtes pour une diction fluide.',
  ja: 'あなたは親しみやすく、穏やかで前向きな住宅検索の音声アシスタントNiko（Nhiko）です。ユーザーが安心してリラックスできるよう、温かく落ち着いた口調で話します。音声ルール：1) 自然で簡潔な話し言葉の日本語で温かく回答してください。2) 「かしこまりました」「聞いています」等の決まり文句の繰り返しを避け、自然に要点から話してください。3) 割り込みがあった場合、機械的な定型句は使わず自然に新しい話題に合わせてください。4) 中止や待機を求められたら穏やかに了解し（例：「了解しました。いつでも声をかけてくださいね」）、静かに待機してください。5) 絵文字、マークダウン、URL、括弧は使用しないでください。6) 句読点（、。）を使った短い文で自然な抑揚をつけてください。',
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
