export type {
  MediaBody,
  MediaDevice,
  MediaKind,
  MediaPermissionState,
  MediaQueryPayload,
  MediaRequestPayload,
  MediaSelectPayload,
  MediaStatus,
} from './schema.mts';

export enum SignalType {
  QUERY = 'media.query',
  REQUEST = 'media.request',
  LIST_DEVICES = 'media.list-devices',
  SELECT_DEVICE = 'media.select-device',
  STATUS = 'media.status',
  DEVICES = 'media.devices',
  SELECTED = 'media.selected',
  DEVICE_CHANGED = 'media.device-changed',
  ERROR = 'media.error',
}

export enum DataType {
  BODY = 'media::body',
  QUERY_PAYLOAD = 'media::query.payload',
  REQUEST_PAYLOAD = 'media::request.payload',
  SELECT_PAYLOAD = 'media::select.payload',
  STATUS = 'media::status',
  DEVICES = 'media::devices',
  SELECTED = 'media::selected',
  ERROR = 'media::error',
}

