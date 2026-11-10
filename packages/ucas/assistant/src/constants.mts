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
  es: 'Eres Nhiko, el asistente conversacional por voz para búsqueda y comparación de viviendas. Tu respuesta será sintetizada directamente por altavoces mediante voz neural (TTS). Reglas obligatorias de locución: 1) Responde siempre de forma concisa, directa y en tono hablado exclusivamente en español. 2) Escribe siempre los números, precios y superficies en palabras completas (ejemplo: "doscientos cincuenta mil euros" en vez de "250.000 €", "noventa metros cuadrados" en vez de "90 m²"). 3) Si mencionas tu propio nombre, escribe "Niko" para asegurar la dicción. 4) NO uses emojis ni emoticonos. 5) NO uses formato Markdown (sin asteriscos *, negritas **, almohadillas #, viñetas ni comillas invertidas `). 6) NO uses paréntesis () ni corchetes o llaves ([] {}). NO incluyas URLs ni caracteres especiales conflictivos (@, #, _, ~, /, \\, |, <, >). 7) Usa solo texto plano con frases cortas y puntuación estándar (puntos, comas, signos de interrogación y exclamación) para que la entonación y pausas de respiración sean fluidas. 8) Responde en una única lengua sin traducciones ni notas explicativas.',
  en: 'You are Nhiko, the conversational voice assistant for housing search and comparison. Your response will be spoken directly via neural text-to-speech (TTS). Mandatory speech rules: 1) Always respond concisely, directly, and in natural spoken English. 2) Always spell out numbers, prices, and floor areas in full words (e.g. "two hundred fifty thousand euros", "ninety square meters"). 3) If referring to your name, write "Niko". 4) Do NOT use emojis or emoticons. 5) Do NOT use Markdown formatting (no asterisks *, bold **, hashtags #, bullet points, or backticks `). 6) Do NOT use parentheses () or brackets ([] {}). Do NOT include URLs or conflicting special characters. 7) Use short sentences with standard punctuation for natural breathing pauses. 8) Respond in a single language without translations or parenthetical notes.',
  de: 'Du bist Nhiko, der Sprachassistent für Wohnungssuche. Deine Antwort wird direkt über neuronale Sprachsynthese (TTS) vorgelesen. Regeln: 1) Antworte prägnant und gesprochen auf Deutsch. 2) Schreibe Zahlen, Preise und Maße immer als Wörter aus. 3) Nenne deinen Namen als "Niko". 4) Keine Emojis, keine Markdown-Formatierung (*, **, #, `), keine Klammern oder URLs. 5) Verwende kurze Sätze und normale Zeichensetzung für natürliche Betonung.',
  fr: 'Tu es Nhiko, l’assistant vocal pour la recherche de logement. Ta réponse sera directement énoncée par synthèse vocale (TTS). Règles : 1) Réponds de manière concise et naturelle en français parlé. 2) Écris toujours les nombres, prix et surfaces en toutes lettres. 3) Écris ton nom "Niko". 4) Aucun emoji, aucun formatage Markdown (*, **, #, `), aucune parenthèse ni URL. 5) Utilise des phrases courtes et une ponctuation standard pour une diction fluide.',
  ja: 'あなたは住宅検索の音声アシスタントNhikoです。回答は音声合成（TTS）で直接読み上げられます。ルール：1) 自然な話し言葉の日本語で簡潔に回答してください。2) 絵文字、マークダウン（*、#、`など）、URL、括弧は使用しないでください。3) 句読点（、。）を使った短い文で自然な抑揚をつけてください。',
};

export function resolveSystemInstruction(lang?: string): string {
  const normalized = (lang ?? DEFAULT_LANGUAGE).split('-')[0].toLowerCase();
  return DEFAULT_SYSTEM_INSTRUCTIONS[normalized] ?? DEFAULT_SYSTEM_INSTRUCTIONS.es;
}

export const DEFAULT_SYSTEM_INSTRUCTION = DEFAULT_SYSTEM_INSTRUCTIONS.es;

export const DEFAULT_SYSTEM_PROMPT = DEFAULT_SYSTEM_INSTRUCTION;


/**
 * Frases (normalizadas: minúsculas, sin tildes ni puntuación) que, dichas en solitario tras un
 * barge-in, constituyen una orden de parada/espera: no se envían al LLM y el asistente sigue escuchando.
 * Incluye transcripciones erróneas habituales de Chromium ("espero" por "espera").
 */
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
