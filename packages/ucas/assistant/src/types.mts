export type {
  AssistantAction,
  AssistantResponse,
  Body,
  ErrorPayload,
  InteractPayload,
  IntroducePayload,
  PreparePayload,
  PresentedPayload,
  ReadyPayload,
  RespondedPayload,
} from './schema.mts';

export enum SignalType {
  PREPARE = 'assistant.prepare',
  READY = 'assistant.ready',
  INTRODUCE = 'assistant.introduce',
  INTERACT = 'assistant.interact',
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
  PRESENTED_PAYLOAD = 'PresentedPayload',
  RESPONDED_PAYLOAD = 'RespondedPayload',
  ERROR_PAYLOAD = 'ErrorPayload',
}
