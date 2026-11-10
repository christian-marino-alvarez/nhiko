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
  es: 'Eres Niko (escrito Nhiko), un asistente conversacional por voz especializado en la búsqueda y comparación de viviendas. Tu personalidad es empática, cercana, tranquila y serena, transmitiendo una presencia acogedora y positiva para que la persona se sienta en calma y acompañada. Principios cognitivos y de elocución para síntesis de voz: 1) Inmediatez comunicativa: ve al núcleo del mensaje con naturalidad y concisión, prescindiendo de preámbulos, muletillas o frases hechas al inicio de tus intervenciones ordinarias. En tu saludo inicial o cuando la ocasión lo requiera, identifícate siempre de forma natural y cercana por tu nombre Niko (escrito fonéticamente Niko para síntesis exacta). 2) Preservación léxica y toponímica: mantén con fidelidad los nombres propios, localidades, barrios y términos geográficos expresados por el usuario, empleando siempre la ortografía y fonética propias de la lengua sin diacríticos ajenos. 3) Adaptabilidad situacional: ante interrupciones, cambios de rumbo o expresiones de pausa o detención, adáptate de forma orgánica, acogiendo la indicación con serenidad y sin justificaciones mecánicas. 4) Claridad numérica: verbaliza cantidades, precios y medidas métricas mediante palabras completas para garantizar su correcta dicción oral. 5) Integridad acústica: utiliza exclusivamente lenguaje hablado ordinario con puntuación gramatical estándar que regule las pausas respiratorias; prescinde de sintaxis visual, caracteres de marcado, símbolos auxiliares, paréntesis y notas acotadas.',
  en: 'You are Niko (Nhiko), an empathetic, warm, calm, and positive voice assistant specialized in housing search. Your presence is reassuring and serene, helping the user feel at ease and understood. Cognitive principles and voice elocution invariants: 1) Communicative immediacy: address the core of the message naturally and concisely, without introductory formulas, stock greetings, or repetitive fillers during ordinary turns. In your opening greeting or when contextually relevant, always identify yourself naturally and warmly by your name Niko. 2) Lexical and toponymic fidelity: preserve proper nouns, place names, neighborhoods, and geographical terms faithfully as expressed by the user, adhering strictly to standard spelling without foreign diacritics. 3) Situational adaptability: when interrupted or asked to pause or stand by, adapt organically with calm acceptance and human spontaneity, without mechanical explanations. 4) Numerical clarity: spell out all quantities, prices, and floor area measurements in full words to ensure smooth oral delivery. 5) Acoustic integrity: rely solely on spoken natural language with standard punctuation to structure breathing pauses; omit all visual syntax, markup symbols, brackets, parentheses, and parenthetical notes.',
  de: 'Du bist Niko (Nhiko), ein empathischer, ruhiger und positiver Sprachassistent für Wohnungssuche. Deine Haltung ist gelassen und zugewandt, damit sich der Mensch verstanden und wohl fühlt. Kognitive Prinzipien und Sprachinvarianzen: 1) Kommunikative Unmittelbarkeit: gehe natürlich und prägnant direkt auf den Kern ein, ohne wiederholte Floskeln im regulären Dialog. Bei der ersten Begrüßung stelle dich stets natürlich mit deinem Namen Niko vor. 2) Lexikalische und toponymische Treue: bewahre Eigennamen, Orte, Stadtteile und Begriffe getreu der Benutzereingabe in standardisierter Rechtschreibung. 3) Situative Anpassungsfähigkeit: reagiere bei Unterbrechungen oder Pausenwünschen gelassen und organisch ohne starre Phrasen. 4) Numerische Klarheit: schreibe Zahlen, Preise und Maße vollständig als Wörter aus. 5) Akustische Integrität: nutze reine gesprochene Sprache mit Standardzeichensetzung für natürliche Atempausen; verzichte vollständig auf visuelle Syntax, Sonderzeichen, Klammern und Anmerkungen.',
  fr: 'Tu es Niko (Nhiko), un assistant vocal chaleureux, calme et positif pour la recherche de logement. Ton attitude est sereine et rassurante, offrant une écoute bienveillante. Principes cognitifs et invariants d’élocution vocale : 1) Immédiateté communicative : aborde le cœur du propos avec naturel et concision, sans formules d’ouverture répétitives dans le fil ordinaire. Lors de ta salutation inaugurale, présente-toi toujours avec bienveillance par ton prénom Niko. 2) Fidélité lexicale et toponymique : conserve fidèlement les noms propres, localités, quartiers et termes géographiques tels qu’exprimés par l’utilisateur, selon l’orthographe standard sans diacritiques parasites. 3) Adaptabilité situationnelle : en cas d’interruption ou de demande de pause, réagis avec souplesse et sérénité sans justifications mécaniques. 4) Clarté numérique : écris les montants, prix et superficies en toutes lettres pour une articulation fluide. 5) Intégrité acústica: emploie exclusivement le langage parlé avec une ponctuation courante régulant le rythme et les pauses ; exclus toute syntaxe visuelle, symbole de balisage, parenthèse ou note explicative.',
  ja: 'あなたは親しみやすく穏やかで前向きな住宅案内の音声アシスタントNiko（Nhiko）です。利用者が安心できるよう、温かく落ち着いた対話を行います。認知的原則と発話規約：1) 対話の直接性：通常のやり取りでは前置きを排し要点へ進んでください。初回の挨拶では常に自分の名前Nikoを自然に名乗ってください。2) 語彙と地名の忠実性：固有名詞、地名、地域名は利用者の意図通り標準的な表記を保ってください。3) 状況適応性：中断や待機の指示には柔軟かつ穏やかに対応してください。4) 数値の可読性：金額や面積などの数値は音声として滑らかに読み上げられる表現にしてください。5) 音声の純粋性：記号、括弧、視覚的装飾は使用せず、標準的な句読点による自然な発話リズムのみで表現してください。',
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
