export type {
  Body,
  ChangedPayload,
  GetPayload,
  SetPayload,
} from './schema.mts';

export interface StoredSignalEnvelope<T = unknown> {
  event: string;
  key: string;
  value?: T;
  writerId: string;
  timestamp: number;
}

export enum SignalType {
  SET = 'communication.set',
  SET_COMPLETED = 'communication.set-completed',
  GET = 'communication.get',
  CHANGED = 'communication.changed',
}

export enum DataType {
  BODY = 'Body',
  SET_PAYLOAD = 'SetPayload',
  GET_PAYLOAD = 'GetPayload',
  CHANGED_PAYLOAD = 'ChangedPayload',
}

