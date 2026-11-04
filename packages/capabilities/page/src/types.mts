export type {
  ActionClickedPayload,
  Body,
  RenderPayload,
} from './schema.mts';

export enum SignalType {
  RENDER = 'page.render',
  RENDERED = 'page.rendered',
  SYNC = 'page.sync',
  SYNCED = 'page.synced',
  NAVIGATE = 'page.navigate',
  NAVIGATED = 'page.navigated',
  ACTION_CLICKED = 'page.action-clicked',
}

export enum DataType {
  BODY = 'Body',
  RENDER_PAYLOAD = 'RenderPayload',
  ACTION_CLICKED_PAYLOAD = 'ActionClickedPayload',
}

