import { z } from 'zod';

export const onboardingRenderPayloadSchema = z.object({
  parentTo: z.string().optional(),
  title: z.string().optional(),
  message: z.string().optional(),
  actionLabel: z.string().optional(),
});

export const onboardingBodySchema = z.object({
  parentTo: z.string().optional(),
  title: z.string().optional(),
  message: z.string().optional(),
  actionLabel: z.string().optional(),
  status: z.string().optional(),
});

export const onboardingEventPayloadSchema = z.object({
  action: z.string(),
  elementId: z.string().optional(),
});

