export const __ID__: string = 'assistant';
export const AIM: string =
  'Zero-LLM Offscreen voice orchestrator coordinating Hearing, Voice, Communication (PiP/Engine), OffscreenPrefrontalUca (System 1), and OffscreenBrainUca (System 2)';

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
  LISTEN: 'assistant.listen',
  APPEND: 'assistant.append',

  SUITABILITY: 'assistant.suitability',
  PROGRESS: 'assistant.progress',
  AVAILABLE: 'assistant.available',
  STREAM: 'assistant.stream',
  TRANSCRIPT: 'assistant.transcript',
  RESPONSE: 'assistant.response',
  READY: 'assistant.ready',
  SPEAKING: 'assistant.speaking',
  SPOKEN: 'assistant.spoken',
  LISTENING: 'assistant.listening',
  ERROR: 'assistant.error',
} as const;

export const DataType = {
  STATUS: 'assistant.status',
  CONFIGURE_PAYLOAD: 'assistant.configure.payload',
  CHECK_SUITABILITY_PAYLOAD: 'assistant.check-suitability.payload',
  SUITABILITY_RESULT: 'assistant.suitability.result',
  DOWNLOAD_PAYLOAD: 'assistant.download.payload',
  PREPARE_PAYLOAD: 'assistant.prepare.payload',
  READY_RESULT: 'assistant.ready.result',
  SPEAK_PAYLOAD: 'assistant.speak.payload',
  SPEAKING_RESULT: 'assistant.speaking.result',
  SPOKEN_RESULT: 'assistant.spoken.result',
  THINK_PAYLOAD: 'assistant.think.payload',
  WAIT_PAYLOAD: 'assistant.wait.payload',
  LISTEN_PAYLOAD: 'assistant.listen.payload',
  LISTENING_RESULT: 'assistant.listening.result',
  APPEND_PAYLOAD: 'assistant.append.payload',
  PROGRESS_RESULT: 'assistant.progress.result',
  AVAILABLE_RESULT: 'assistant.available.result',
  STREAM_RESULT: 'assistant.stream.result',
  TRANSCRIPT_RESULT: 'assistant.transcript.result',
  RESPONSE_RESULT: 'assistant.response.result',
  ERROR_RESULT: 'assistant.error.result',
} as const;

export const DEFAULT_LANGUAGE = 'es';

export const USER_DATA_SNAPSHOT_EVENT = 'user-data.snapshot';

export const ASSISTANT_STORAGE_EVENTS = {
  PIP_OPENED: 'assistant.pip-opened',
  PIP_CLOSED: 'assistant.pip-closed',
} as const;
