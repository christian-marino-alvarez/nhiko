export const __ID__: string = 'speech-recognition';
export const AIM: string =
  'Capturar voz mediante Web Speech API, emitiendo chunks de texto crudo y un ReadableStream con chunks de deltas de texto estable mediante el algoritmo de Google';

export const __OFFSCREEN_REASONS__ = ['AUDIO_PLAYBACK', 'USER_MEDIA'] as const;

export const SignalType = {
  START: 'speech-recognition.start',
  STOP: 'speech-recognition.stop',
  ABORT: 'speech-recognition.abort',
  FEED_SPOKEN: 'speech-recognition.feed-spoken',
  FEED_STREAM: 'speech-recognition.feed-stream',
  CHUNK: 'speech-recognition.chunk',
  STREAM: 'speech-recognition.stream',
  STARTED: 'speech-recognition.started',
  STOPPED: 'speech-recognition.stopped',
  ERROR: 'speech-recognition.error',
} as const;

export type SignalTypeValue = (typeof SignalType)[keyof typeof SignalType];

export const DataType = {
  START_PAYLOAD: 'speech-recognition.start.payload',
  STOP_PAYLOAD: 'speech-recognition.stop.payload',
  ABORT_PAYLOAD: 'speech-recognition.abort.payload',
  FEED_SPOKEN_PAYLOAD: 'speech-recognition.feed-spoken.payload',
  FEED_STREAM_PAYLOAD: 'speech-recognition.feed-stream.payload',
  RAW_CHUNK_RESULT: 'speech-recognition.chunk.raw',
  STREAM_RESULT: 'speech-recognition.stream.result',
  STARTED_RESULT: 'speech-recognition.started.result',
  STOPPED_RESULT: 'speech-recognition.stopped.result',
  ERROR_RESULT: 'speech-recognition.error.result',
} as const;

export type DataTypeValue = (typeof DataType)[keyof typeof DataType];

export const DEFAULT_LANGUAGE = 'es-ES';
export const DEFAULT_CONTINUOUS = true;
export const DEFAULT_INTERIM_RESULTS = true;
export const DEFAULT_MAX_ALTERNATIVES = 1;
