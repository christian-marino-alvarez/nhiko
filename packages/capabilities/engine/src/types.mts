export type {
  ActionClickedPayload,
  AssistantState,
  Body,
  InstalledPayload,
  NavigationCommand,
  OpenPagePayload,
  PageSnapshotPayload,
  ShardCommand,
  StreamReadyPayload,
  UpdatePayload,
} from './schema.mts';

export enum SignalType {
  UPDATE = 'engine.update',
  OPEN_PAGE = 'engine.open-page',
  UPDATED = 'engine.updated',
  INSTALLED = 'engine.installed',
  ACTION_CLICKED = 'engine.action-clicked',
  STREAM_READY = 'engine.stream-ready',
  NAVIGATION_COMMAND = 'engine.navigation-command',
  PAGE_SNAPSHOT = 'engine.page-snapshot',
}

export enum DataType {
  BODY = 'Body',
  INSTALLED_PAYLOAD = 'InstalledPayload',
  ACTION_CLICKED_PAYLOAD = 'ActionClickedPayload',
  OPEN_PAGE_PAYLOAD = 'OpenPagePayload',
  STREAM_READY_PAYLOAD = 'StreamReadyPayload',
  NAVIGATION_COMMAND_PAYLOAD = 'NavigationCommandPayload',
  PAGE_SNAPSHOT_PAYLOAD = 'PageSnapshotPayload',
  UPDATE_PAYLOAD = 'UpdatePayload',
}
