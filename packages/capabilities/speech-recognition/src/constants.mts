export const __ID__: string = 'speech-recognition';
export const AIM: string =
  'Encapsular la API nativa Web Speech Recognition (SpeechRecognition / webkitSpeechRecognition), emitiendo eventos crudos y un ReadableStream de segmentos canónicos con soporte de suspensión y reanudación';

export const __OFFSCREEN_REASONS__ = ['USER_MEDIA'] as const;

export const SignalType = {
  START: 'speech-recognition.start',
  STOP: 'speech-recognition.stop',
  ABORT: 'speech-recognition.abort',
  SUSPEND: 'speech-recognition.suspend',
  RESUME: 'speech-recognition.resume',
  CHUNK: 'speech-recognition.chunk',
  STREAM: 'speech-recognition.stream',
  STARTED: 'speech-recognition.started',
  STOPPED: 'speech-recognition.stopped',
  SUSPENDED: 'speech-recognition.suspended',
  RESUMED: 'speech-recognition.resumed',
  ERROR: 'speech-recognition.error',
} as const;

export type SignalTypeValue = (typeof SignalType)[keyof typeof SignalType];

export const DataType = {
  START_PAYLOAD: 'speech-recognition.start.payload',
  STOP_PAYLOAD: 'speech-recognition.stop.payload',
  ABORT_PAYLOAD: 'speech-recognition.abort.payload',
  SUSPEND_PAYLOAD: 'speech-recognition.suspend.payload',
  RESUME_PAYLOAD: 'speech-recognition.resume.payload',
  RAW_CHUNK_RESULT: 'speech-recognition.chunk.raw',
  STREAM_RESULT: 'speech-recognition.stream.result',
  STARTED_RESULT: 'speech-recognition.started.result',
  STOPPED_RESULT: 'speech-recognition.stopped.result',
  SUSPENDED_RESULT: 'speech-recognition.suspended.result',
  RESUMED_RESULT: 'speech-recognition.resumed.result',
  ERROR_RESULT: 'speech-recognition.error.result',
} as const;

export type DataTypeValue = (typeof DataType)[keyof typeof DataType];

export const DEFAULT_LANGUAGE = 'es-ES';
export const DEFAULT_CONTINUOUS = true;
export const DEFAULT_INTERIM_RESULTS = true;
export const DEFAULT_MAX_ALTERNATIVES = 1;
export const AUDIO_START_WATCHDOG_MS = 2500;
export const RESTART_BACKOFF_MS = 150;
export const RETRY_BACKOFF_MS = 250;
export const RESUME_AFTER_ABORT_SETTLE_MS = 60;
