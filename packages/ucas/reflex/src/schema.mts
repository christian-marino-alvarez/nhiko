import { z } from 'zod';

export const reflexPreparePayloadSchema = z.object({
  language: z.string().optional(),
});

export const reflexStreamPayloadSchema = z.object({
  prompt: z.string(),
  action: z.string().optional(),
  context: z.string().optional(),
  contextDesc: z.string().optional(),
  hasIntroduced: z.boolean().optional(),
  language: z.string().optional(),
});

export const reflexCompletedPayloadSchema = z.object({
  text: z.string(),
});
