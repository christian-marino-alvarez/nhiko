import { z } from 'zod';
import { assistantConfigurePayloadSchema } from '@nhiko/uca-assistant/schema';

export const setupRenderPayloadSchema = z.object({
  parentTo: z.string().optional(),
  title: z.string().optional(),
  message: z.string().optional(),
  actionLabel: z.string().optional(),
  language: z.string().optional(),
  assistantConfig: assistantConfigurePayloadSchema.optional(),
});

export const setupBodySchema = z.object({
  parentTo: z.string().optional(),
  title: z.string().optional(),
  message: z.string().optional(),
  actionLabel: z.string().optional(),
  language: z.string().optional(),
  assistantConfig: assistantConfigurePayloadSchema.optional(),
  status: z.string().optional(),
  modelProgress: z.number().optional(),
  modelAvailable: z.boolean().optional(),
  modelReady: z.boolean().optional(),
  micGranted: z.boolean().optional(),
  streamText: z.string().optional(),
  suitability: z.any().optional(),
});

export const setupEventPayloadSchema = z.object({
  action: z.string(),
  elementId: z.string().optional(),
  presentationText: z.string().optional(),
});

