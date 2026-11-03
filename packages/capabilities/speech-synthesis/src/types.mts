export type {
  Body,
  ErrorPayload,
  SpeakPayload,
  SpokenPayload,
  StopPayload,
} from './schema.mts';

export enum SignalType {
  SPEAK = 'speech-synthesis.speak',
  STOP = 'speech-synthesis.stop',
  STARTED = 'speech-synthesis.started',
  SPOKEN = 'speech-synthesis.spoken',
  ERROR = 'speech-synthesis.error',
}

export enum DataType {
  BODY = 'Body',
  SPEAK_PAYLOAD = 'SpeakPayload',
  STOP_PAYLOAD = 'StopPayload',
  SPOKEN_PAYLOAD = 'SpokenPayload',
  ERROR_PAYLOAD = 'ErrorPayload',
}

