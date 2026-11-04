export type {
  Body,
  InstalledPayload,
  UpdatePayload,
} from './schema.mts';

export enum SignalType {
  INSTALL = 'engine.install',
  UPGRADE = 'engine.upgrade',
  UPDATE = 'engine.update',
  UPDATED = 'engine.updated',
  INSTALLED = 'engine.installed',
}

export enum DataType {
  BODY = 'Body',
  INSTALLED_PAYLOAD = 'InstalledPayload',
  UPDATE_PAYLOAD = 'UpdatePayload',
}

