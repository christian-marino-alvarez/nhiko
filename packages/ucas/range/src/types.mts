export type {
  Body,
  EventContext,
  Qualities,
} from './schema.mts';

export enum SignalType {
  RENDER = 'range.render',
  UPDATE = 'range.update',
  REMOVE = 'range.remove',
  CREATED = 'range.created',
  UPDATED = 'range.updated',
  REMOVED = 'range.removed',
  EVENT = 'range.event',
  ERROR = 'range.error',
}

export enum DataType {
  BODY = 'Body',
  EVENT_CONTEXT = 'EventContext',
  ERROR = 'Error',
}
