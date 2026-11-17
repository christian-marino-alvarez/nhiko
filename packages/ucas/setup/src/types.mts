import { z } from 'zod';
import type { MediaDevice } from '@nhiko/capability-media/types';
import type { SetupStep, SetupStepStatus } from './schema.mts';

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

export interface SetupRenderPayload {
  parentTo?: string;
  title?: string;
  message?: string;
  actionLabel?: string;
  language?: string;
}

export interface SetupUpdatePayload {
  status?: string;
  currentStepId?: string;
  activeStep?: number;
  message?: string;
  title?: string;
  actionLabel?: string;
  devices?: MediaDevice[];
  selectedDeviceId?: string;
  userSelectedDeviceId?: string;
}

export interface SetupBody {
  parentTo?: string;
  title?: string;
  message?: string;
  actionLabel?: string;
  language?: string;
  status?: string;
  currentStepId?: string;
  steps?: SetupStep[];
  activeStep?: number;
  micGranted?: boolean;
  isStep2UiMounted?: boolean;
  pendingReadyToRequestMic?: boolean;
  actionEventPending?: string;
  pipOpenedPending?: boolean;
  isPipActive?: boolean;
  pipClosed?: boolean;
  devices?: MediaDevice[];
  selectedDeviceId?: string;
  userSelectedDeviceId?: string;
}

export interface SetupEventPayload {
  action: string;
  elementId?: string;
  presentationText?: string;
  data?: unknown;
}
