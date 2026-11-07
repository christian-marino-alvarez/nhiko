import { z } from 'zod';

export const setupRenderPayloadSchema = z.object({
  parentTo: z.string().optional(),
  title: z.string().optional(),
  message: z.string().optional(),
  actionLabel: z.string().optional(),
});

export const setupBodySchema = z.object({
  parentTo: z.string().optional(),
  title: z.string().optional(),
  message: z.string().optional(),
  actionLabel: z.string().optional(),
  status: z.string().optional(),
});

export const setupEventPayloadSchema = z.object({
  action: z.string(),
  elementId: z.string().optional(),
});

