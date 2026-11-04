import { assistantActionSchema } from '@nhiko/uca-assistant/schema';
import { z } from 'zod';

export const statusPayloadSchema = z.object({
  status: z.string(),
  context: z.string().optional(),
  language: z.string().optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  context: z.string().optional(),
  source: z.string().optional(),
  language: z.string().optional(),
  deviceId: z.string().optional(),
  listening: z.boolean().optional(),
  status: z.string().optional(),
  userText: z.string().optional(),
  speakText: z.string().optional(),
  actions: z.array(assistantActionSchema).optional(),
  heading: z.string().optional(),
  presentation: z.string().optional(),
});

export type StatusPayload = z.infer<typeof statusPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;
