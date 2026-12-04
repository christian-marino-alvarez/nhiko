import type {
  AssistantInitialPromptMessage,
} from './types.mjs';

export const __ID__: string = 'assistant';
export const AIM: string =
  'Orchestrate single-state conversational voice (Sistema 1), incremental local LLM context, and unified cloud Brain (Sistema 2)';

export const ASSISTANT_PURPOSE: string =
  'Guide the user conversationally through real-estate search, property evaluation, and mortgage guidance as Nhiko.';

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
  ERROR: 'assistant.error',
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
  ERROR_RESULT: 'assistant.error.result',
} as const;

export const DEFAULT_LANGUAGE = 'es';

export const TURN_INFERENCE_MARKER = '[TURN_END]';

export const BARGE_IN_INTERRUPTION_DIRECTIVE =
  '[INTERRUPTION]: User interrupted. Discard prior incomplete response/intent, keep state, acknowledge briefly, and address only the new input.';

export const SPOKEN_LANGUAGE_NAMES: Record<string, string> = {
  es: 'Spanish',
  en: 'English',
  de: 'German',
  fr: 'French',
  ja: 'Japanese',
};

export const DEFAULT_INITIAL_PROMPTS: AssistantInitialPromptMessage[] = [];

export const PIP_OPEN_TRANSITION_SPEECH =
  'Ya estoy por aquí. Cuéntame qué piso tienes en mente, o si prefieres comparar ofertas o echar cuentas de hipoteca.';

export const PIP_REOPEN_RESUME_DIRECTIVE =
  'Greet the user warmly on their return in 1 to 2 short spoken sentences in the active session language, concisely summarizing the active search requirements or last viewed context from <context> and [SESSION_SUMMARY], and asking how they would like to continue. Plain spoken text only, zero markdown or technical jargon, following ASSISTANT_RULES.language, ASSISTANT_RULES.style, and ASSISTANT_RULES.limits.';

export const PIP_CLOSE_FAREWELL_SPEECH_BY_LANGUAGE: Record<string, string> = {
  es: 'Hasta pronto. Me quedo en pausa por aquí; cuando quieras seguir, pulsa en Explorar.',
  en: 'See you soon. I will stay paused here; whenever you want to continue, click Explore.',
  fr: 'À bientôt. Je reste en pause ici ; quand tu voudras reprendre, clique sur Explorer.',
  de: 'Bis bald. Ich bleibe hier pausiert; wenn du weitermachen möchtest, klicke auf Erkunden.',
  ja: 'またね。ここで待機しておくので、再開するときはエクスプローラーを押してね。',
};

export const ASSISTANT_ERROR_RECOVERY_SPEECH_BY_LANGUAGE: Record<string, string> = {
  es: 'Perdona, se me ha cortado un segundo la conexión. ¿Me lo repites?',
  en: 'Sorry, my connection dropped for a second. Could you say that again?',
  fr: 'Pardon, la connexion a coupé une seconde. Tu peux répéter ?',
  de: 'Entschuldigung, die Verbindung war kurz weg. Kannst du das wiederholen?',
  ja: 'すみません、接続が一瞬切れました。もう一度お願いできますか？',
};

export const USER_DATA_SNAPSHOT_EVENT = 'user-data.snapshot';

export const DEFAULT_ASSISTANT_BODY = {
  status: AssistantStatus.WAITING,
  listenLanguage: DEFAULT_LANGUAGE,
  systemInstruction: '',
  initialPrompts: DEFAULT_INITIAL_PROMPTS,
} as const;
