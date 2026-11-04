export type {
  AssistantAction,
  AssistantResponse,
  Body,
  ErrorPayload,
  InteractPayload,
  IntroducePayload,
  ListeningPayload,
  ListenPayload,
  PreparePayload,
  PresentedPayload,
  ReadyPayload,
  RespondedPayload,
  StopListeningPayload,
} from './schema.mts';

export enum SignalType {
  PREPARE = 'assistant.prepare',
  READY = 'assistant.ready',
  INTRODUCE = 'assistant.introduce',
  INTERACT = 'assistant.interact',
  LISTEN = 'assistant.listen',
  STOP_LISTENING = 'assistant.stop-listening',
  LISTENING = 'assistant.listening',
  PRESENTED = 'assistant.presented',
  RESPONDED = 'assistant.responded',
  ERROR = 'assistant.error',
}

export enum DataType {
  BODY = 'Body',
  PREPARE_PAYLOAD = 'PreparePayload',
  READY_PAYLOAD = 'ReadyPayload',
  INTRODUCE_PAYLOAD = 'IntroducePayload',
  INTERACT_PAYLOAD = 'InteractPayload',
  LISTEN_PAYLOAD = 'ListenPayload',
  STOP_LISTENING_PAYLOAD = 'StopListeningPayload',
  LISTENING_PAYLOAD = 'ListeningPayload',
  PRESENTED_PAYLOAD = 'PresentedPayload',
  RESPONDED_PAYLOAD = 'RespondedPayload',
  ERROR_PAYLOAD = 'ErrorPayload',
}
