export const __ID__ = 'hearing';

export const AIM =
  'Orquestador cognitivo de escucha activa, puerta Half-Duplex, cancelación de eco y toma de turnos que coordina Silero VAD v5 ONNX WASM y la API nativa SpeechRecognition';

export const SignalType = {
  PREPARE: 'hearing.prepare',
  START: 'hearing.start',
  STOP: 'hearing.stop',
  ABORT: 'hearing.abort',
  FEED_SPOKEN: 'hearing.feed-spoken',
  FEED_STREAM: 'hearing.feed-stream',
  STREAM: 'hearing.stream',
  STARTED: 'hearing.started',
  STOPPED: 'hearing.stopped',
  ERROR: 'hearing.error',
} as const;

export type SignalTypeValue = (typeof SignalType)[keyof typeof SignalType];

export const DataType = {
  PREPARE_PAYLOAD: 'hearing.prepare.payload',
  START_PAYLOAD: 'hearing.start.payload',
  STOP_PAYLOAD: 'hearing.stop.payload',
  ABORT_PAYLOAD: 'hearing.abort.payload',
  FEED_SPOKEN_PAYLOAD: 'hearing.feed-spoken.payload',
  FEED_STREAM_PAYLOAD: 'hearing.feed-stream.payload',
  STREAM_RESULT: 'hearing.stream.result',
  STARTED_RESULT: 'hearing.started.result',
  STOPPED_RESULT: 'hearing.stopped.result',
  ERROR_RESULT: 'hearing.error.result',
} as const;

export type DataTypeValue = (typeof DataType)[keyof typeof DataType];

export const DEFAULT_LANGUAGE = 'es-ES';
export const DEFAULT_CONTINUOUS = true;
export const DEFAULT_INTERIM_RESULTS = true;
export const DEFAULT_MAX_ALTERNATIVES = 1;
export const REVERB_TAIL_SETTLE_MS = 140;
export const STT_WATCHDOG_SPEECH_MS = 2600;
export const STT_WATCHDOG_MIN_UTTERANCE_MS = 1200;
export const STT_WATCHDOG_COOLDOWN_MS = 4000;
export const HESITATION_FILLER_HOLD_MS = 1400;
export const PURE_HESITATION_FILLER_PATTERN =
  /^(?:(?:eh+|em+|ah+|oh+|uh+|um+|hm+|mm+|m+|pues|este|o\s+sea|eee+)(?:\s+|$))+$/i;

