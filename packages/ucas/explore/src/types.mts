export const SignalType = {
  RENDER: 'explore.render',
  UPDATE: 'explore.update',
  RENDERED: 'explore.rendered',
  EVENT: 'explore.event',
  PIP_OPENED: 'explore.pip-opened',
  PIP_CLOSED: 'explore.pip-closed',
} as const;

export type SignalType = (typeof SignalType)[keyof typeof SignalType];

export const DataType = {
  RENDER_PAYLOAD: 'explore::render.payload',
  UPDATE_PAYLOAD: 'explore::update.payload',
  BODY: 'explore::body',
  EVENT: 'explore::event',
} as const;

export type DataType = (typeof DataType)[keyof typeof DataType];

export type {
  ExploreRenderPayload,
  ExploreUpdatePayload,
  ExploreBody,
  ExploreEventPayload,
} from './schema.mts';

