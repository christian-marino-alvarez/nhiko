import type { z } from 'zod';
import type {
  onboardingBodySchema,
  onboardingEventPayloadSchema,
  onboardingRenderPayloadSchema,
} from './schema.mts';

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

export type OnboardingRenderPayload = z.infer<typeof onboardingRenderPayloadSchema>;
export type OnboardingBody = z.infer<typeof onboardingBodySchema>;
export type OnboardingEventPayload = z.infer<typeof onboardingEventPayloadSchema>;
