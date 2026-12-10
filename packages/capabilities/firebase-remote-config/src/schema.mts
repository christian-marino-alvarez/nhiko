import { z } from 'zod';

export const flagSourceSchema = z.enum(['remote', 'default', 'static', 'preview']);

export const fetchRequestSchema = z.object({
  forceRefresh: z.boolean().optional(),
});

export const remoteFlagsSchema = z.object({
  siteEnabled: z.boolean(),
  betaGateEnabled: z.boolean(),
  source: flagSourceSchema,
  launchBadge: z.string().optional(),
  launchDate: z.string().optional(),
  launchCtaUrl: z.string().optional(),
  configured: z.boolean(),
  fetchedAt: z.number(),
  timestamp: z.number().optional(),
  fallbackReason: z.string().optional(),
});

export const bodySchema = z.object({
  pendingLoaded: remoteFlagsSchema.nullable().optional(),
});
