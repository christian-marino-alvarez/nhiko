export type {
  Body,
  ErrorPayload,
  SpeakPayload,
  StatusPayload,
  StopPayload,
  StreamPayload,
} from './schema.mts';

export enum SignalType {
  SPEAK = 'speech-synthesis.speak',
  STREAM = 'speech-synthesis.stream',
  STOP = 'speech-synthesis.stop',
  STARTED = 'speech-synthesis.started',
  SPOKEN = 'speech-synthesis.spoken',
  STOPPED = 'speech-synthesis.stopped',
  ERROR = 'speech-synthesis.error',
}

export enum DataType {
  BODY = 'Body',
  SPEAK_PAYLOAD = 'SpeakPayload',
  STREAM_PAYLOAD = 'StreamPayload',
  STOP_PAYLOAD = 'StopPayload',
  STATUS_PAYLOAD = 'StatusPayload',
  ERROR_PAYLOAD = 'ErrorPayload',
}

