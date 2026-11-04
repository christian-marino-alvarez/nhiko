export type {
  ActionClickedPayload,
  Body,
  InstalledPayload,
  OpenPagePayload,
  UpdatePayload,
} from './schema.mts';

export enum SignalType {
  UPDATE = 'engine.update',
  OPEN_PAGE = 'engine.open-page',
  UPDATED = 'engine.updated',
  INSTALLED = 'engine.installed',
  ACTION_CLICKED = 'engine.action-clicked',
}

export enum DataType {
  BODY = 'Body',
  INSTALLED_PAYLOAD = 'InstalledPayload',
  ACTION_CLICKED_PAYLOAD = 'ActionClickedPayload',
  OPEN_PAGE_PAYLOAD = 'OpenPagePayload',
  UPDATE_PAYLOAD = 'UpdatePayload',
}
