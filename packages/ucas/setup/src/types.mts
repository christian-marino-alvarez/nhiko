export type {
  Body,
  CompletedPayload,
  NavigatePayload,
  RenderPayload,
  Specification,
} from './schema.mts';

export enum SignalType {
  RENDER = 'setup.render',
  RENDERED = 'setup.rendered',
  COMPLETED = 'setup.completed',
  NAVIGATE = 'setup.navigate',
}

export enum DataType {
  BODY = 'Body',
  RENDER_PAYLOAD = 'RenderPayload',
  COMPLETED_PAYLOAD = 'CompletedPayload',
  NAVIGATE_PAYLOAD = 'NavigatePayload',
}
