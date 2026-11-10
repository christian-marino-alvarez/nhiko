import { z } from 'zod';
import type { AssistantSuitabilityResult } from '@nhiko/uca-assistant/types';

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
  PIP_CLOSED = 'setup.pip-closed',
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
  micGranted?: boolean;
  voiceConfigured?: boolean;
  selectedVoice?: any;
  streamText?: string;
  suitability?: AssistantSuitabilityResult;
}

export interface SetupEventPayload {
  action: string;
  elementId?: string;
  presentationText?: string;
}
