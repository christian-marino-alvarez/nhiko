import { z } from 'zod';

export enum DataType {
  BODY = 'uca::body',
  RENDER_PAYLOAD = 'onboarding::render.payload',
  EVENT_CONTEXT = 'onboarding::event.context',
}

export enum SignalType {
  RENDER = 'onboarding.render',
  RENDERED = 'onboarding.rendered',
  START = 'onboarding.start',
  EVENT = 'onboarding.event',
}

export interface OnboardingRenderPayload {
  parentTo?: string;
  title?: string;
  message?: string;
  actionLabel?: string;
}

export interface OnboardingBody {
  parentTo?: string;
  title?: string;
  message?: string;
  actionLabel?: string;
  status?: string;
}

export interface OnboardingEventPayload {
  action: string;
  elementId?: string;
}
