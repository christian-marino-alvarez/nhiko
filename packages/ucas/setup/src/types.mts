import type { z } from 'zod';
import type {
  SetupStep,
  SetupStepStatus,
  setupBodySchema,
  setupEventPayloadSchema,
  setupRenderPayloadSchema,
  setupUpdatePayloadSchema,
} from './schema.mts';

export type { SetupStep, SetupStepStatus };

export enum DataType {
  BODY = 'uca::body',
  RENDER_PAYLOAD = 'setup::render.payload',
  UPDATE_PAYLOAD = 'setup::update.payload',
  EVENT_CONTEXT = 'setup::event.context',
  SELECT_DEVICE_PAYLOAD = 'setup::select-device.payload',
}

export enum SignalType {
  RENDER = 'setup.render',
  UPDATE = 'setup.update',
  RENDERED = 'setup.rendered',
  SAVE = 'setup.save',
  EVENT = 'setup.event',
  PIP_CLOSED = 'setup.pip-closed',
  REQUEST_MIC = 'setup.request-mic',
  MIC_GRANTED = 'setup.mic-granted',
  MIC_DENIED = 'setup.mic-denied',
  SELECT_DEVICE = 'setup.select-device',
}

export type SetupRenderPayload = z.infer<typeof setupRenderPayloadSchema>;
export type SetupUpdatePayload = z.infer<typeof setupUpdatePayloadSchema>;
export type SetupBody = z.infer<typeof setupBodySchema>;
export type SetupEventPayload = z.infer<typeof setupEventPayloadSchema>;
