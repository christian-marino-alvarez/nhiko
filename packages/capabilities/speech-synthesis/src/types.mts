export type {
  Body,
  ErrorPayload,
  PreparePayload,
  ReadyPayload,
  SpeakPayload,
  StatusPayload,
  StopPayload,
  StreamPayload,
} from './schema.mts';

export enum SignalType {
  PREPARE = 'speech-synthesis.prepare',
  READY = 'speech-synthesis.ready',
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
  PREPARE_PAYLOAD = 'PreparePayload',
  READY_PAYLOAD = 'ReadyPayload',
  SPEAK_PAYLOAD = 'SpeakPayload',
  STREAM_PAYLOAD = 'StreamPayload',
  STOP_PAYLOAD = 'StopPayload',
  STATUS_PAYLOAD = 'StatusPayload',
  ERROR_PAYLOAD = 'ErrorPayload',
}

