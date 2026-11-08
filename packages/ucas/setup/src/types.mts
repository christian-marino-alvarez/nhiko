import { z } from 'zod';

export enum DataType {
  BODY = 'uca::body',
  RENDER_PAYLOAD = 'setup::render.payload',
  EVENT_CONTEXT = 'setup::event.context',
}

export enum SignalType {
  RENDER = 'setup.render',
  RENDERED = 'setup.rendered',
  SAVE = 'setup.save',
  EVENT = 'setup.event',
}

export interface SetupRenderPayload {
  parentTo?: string;
  title?: string;
  message?: string;
  actionLabel?: string;
}

export interface SetupBody {
  parentTo?: string;
  title?: string;
  message?: string;
  actionLabel?: string;
  status?: string;
  modelProgress?: number;
  modelAvailable?: boolean;
  modelReady?: boolean;
  streamText?: string;
  suitability?: unknown;
}

export interface SetupEventPayload {
  action: string;
  elementId?: string;
}
