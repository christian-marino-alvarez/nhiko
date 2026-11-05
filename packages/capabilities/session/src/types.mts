export type {
  Body,
  ErrorPayload,
  FavoritePage,
  GetPayload,
  HousingRequirement,
  LastIteration,
  SaludoState,
  SessionSnapshot,
  SnapshotUpdated,
  StatePayload,
  UpdatePayload,
} from './schema.mts';

export enum SignalType {
  GET = 'session.get',
  UPDATE = 'session.update',
  STATE = 'session.state',
  UPDATED = 'session.updated',
  EXPIRED = 'session.expired',
  ERROR = 'session.error',
}

export enum DataType {
  BODY = 'Body',
  GET_PAYLOAD = 'GetPayload',
  UPDATE_PAYLOAD = 'UpdatePayload',
  STATE_PAYLOAD = 'StatePayload',
  ERROR_PAYLOAD = 'ErrorPayload',
}

