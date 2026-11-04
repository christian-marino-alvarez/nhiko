export type {
  Body,
  ComponentType,
  Composition,
  ErrorPayload,
  EventContext,
  Qualities,
  RenderPayload,
  Specification,
  UpdateComponentPayload,
  ViewComponent,
  WebUcaSummary,
} from './schema.mts';

export enum SignalType {
  RENDER = 'view.render',
  RENDERED = 'view.rendered',
  UPDATE_COMPONENT = 'view.update-component',
  COMPONENT_UPDATED = 'view.component-updated',
  EVENT = 'view.event',
  ERROR = 'view.error',
}

export enum DataType {
  BODY = 'Body',
  RENDER_PAYLOAD = 'RenderPayload',
  UPDATE_COMPONENT_PAYLOAD = 'UpdateComponentPayload',
  EVENT_CONTEXT = 'EventContext',
  ERROR = 'Error',
}
