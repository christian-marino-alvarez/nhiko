export type {
  Body,
  ClosePayload,
  OpenPayload,
  OscillatorMode,
  PipAction,
  StatePayload,
  UpdatePayload,
} from './schema.mts';

export enum SignalType {
  OPEN = 'document-pip.open',
  UPDATE = 'document-pip.update',
  CLOSE = 'document-pip.close',
  OPENED = 'document-pip.opened',
  UPDATED = 'document-pip.updated',
  CLOSED = 'document-pip.closed',
}

export enum DataType {
  BODY = 'Body',
  OPEN_PAYLOAD = 'OpenPayload',
  UPDATE_PAYLOAD = 'UpdatePayload',
  CLOSE_PAYLOAD = 'ClosePayload',
  STATE_PAYLOAD = 'StatePayload',
}

