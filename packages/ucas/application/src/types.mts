export type { Body, StatusPayload } from './schema.mts';

export enum SignalType {
  SYNC = 'nhiko.sync',
  SYNCED = 'nhiko.synced',
}

export enum DataType {
  VOID = 'void',
  BODY = 'Body',
  STATUS_PAYLOAD = 'StatusPayload',
}
