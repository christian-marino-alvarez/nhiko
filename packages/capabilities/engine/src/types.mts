export type {
  ActionClickedPayload,
  Body,
  InstalledPayload,
  OpenPayload,
} from './schema.mts';

export enum SignalType {
  INSTALL = 'engine.install',
  UPGRADE = 'engine.upgrade',
  INSTALLED = 'engine.installed',
  OPENED = 'engine.opened',
  ACTION_CLICKED = 'engine.action-clicked',
}

export enum DataType {
  BODY = 'Body',
  ACTION_CLICKED_PAYLOAD = 'ActionClickedPayload',
  INSTALLED_PAYLOAD = 'InstalledPayload',
  OPEN_PAYLOAD = 'OpenPayload',
}
