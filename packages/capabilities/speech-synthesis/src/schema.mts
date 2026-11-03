import { z } from 'zod';

export const speakPayloadSchema = z.object({
  text: z.string().min(1),
  lang: z.string().optional(),
  rate: z.number().optional(),
  pitch: z.number().optional(),
  volume: z.number().optional(),
  voiceName: z.string().optional(),
  enqueue: z.boolean().optional(),
});

export const stopPayloadSchema = z.object({
  reason: z.string().optional(),
});

export const spokenPayloadSchema = z.object({
  text: z.string(),
  lang: z.string().optional(),
});

export const errorPayloadSchema = z.object({
  error: z.string(),
  text: z.string().optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  context: z.string().optional(),
  lang: z.string().optional(),
  rate: z.number().optional(),
  pitch: z.number().optional(),
  volume: z.number().optional(),
  voiceName: z.string().optional(),
  preloadText: z.string().optional(),
});

export type SpeakPayload = z.infer<typeof speakPayloadSchema>;
export type StopPayload = z.infer<typeof stopPayloadSchema>;
export type SpokenPayload = z.infer<typeof spokenPayloadSchema>;
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;

