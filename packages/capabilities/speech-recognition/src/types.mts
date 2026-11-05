export type {
  Body,
  ErrorPayload,
  StartPayload,
  StatusPayload,
  StopPayload,
  TranscriptDelta,
  TranscriptPayload,
} from './schema.mts';

export enum SignalType {
  START = 'speech-recognition.start',
  STOP = 'speech-recognition.stop',
  STARTED = 'speech-recognition.started',
  STOPPED = 'speech-recognition.stopped',
  TRANSCRIPT = 'speech-recognition.transcript',
  ERROR = 'speech-recognition.error',
}

export enum DataType {
  BODY = 'Body',
  START_PAYLOAD = 'StartPayload',
  STOP_PAYLOAD = 'StopPayload',
  STATUS_PAYLOAD = 'StatusPayload',
  TRANSCRIPT_PAYLOAD = 'TranscriptPayload',
  ERROR_PAYLOAD = 'ErrorPayload',
}
