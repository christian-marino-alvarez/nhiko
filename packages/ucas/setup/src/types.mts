import { z } from 'zod';
import type {
  AssistantConfigurePayload,
  AssistantSuitabilityResult,
} from '@nhiko/uca-assistant/types';
import type { MediaDevice } from '@nhiko/capability-media/types';

export enum DataType {
  BODY = 'uca::body',
  RENDER_PAYLOAD = 'setup::render.payload',
  EVENT_CONTEXT = 'setup::event.context',
  SELECT_DEVICE_PAYLOAD = 'setup::select-device.payload',
}

export enum SignalType {
  RENDER = 'setup.render',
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
  assistantConfig?: AssistantConfigurePayload;
}

export interface SetupBody {
  parentTo?: string;
  title?: string;
  message?: string;
  actionLabel?: string;
  language?: string;
  assistantConfig?: AssistantConfigurePayload;
  status?: string;
  modelProgress?: number;
  modelAvailable?: boolean;
  modelReady?: boolean;
  micGranted?: boolean;
  devices?: MediaDevice[];
  selectedDeviceId?: string;
  streamText?: string;
  suitability?: AssistantSuitabilityResult;
}

export interface SetupEventPayload {
  action: string;
  elementId?: string;
  presentationText?: string;
}
