export type {
  Body,
  EventContext,
  PresentPayload,
  ReadyPayload,
  RenderPayload,
  Specification,
} from './schema.mts';

export enum SignalType {
  RENDER = 'onboarding.render',
  RENDERED = 'onboarding.rendered',
  READY = 'onboarding.ready',
  PRESENT = 'onboarding.present',
  PRESENTED = 'onboarding.presented',
  SYNC = 'onboarding.sync',
  SYNCED = 'onboarding.synced',
  EVENT = 'onboarding.event',
}

export enum DataType {
  BODY = 'Body',
  RENDER_PAYLOAD = 'RenderPayload',
  READY_PAYLOAD = 'ReadyPayload',
  PRESENT_PAYLOAD = 'PresentPayload',
  EVENT_CONTEXT = 'EventContext',
}
