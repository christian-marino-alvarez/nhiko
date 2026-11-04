import { z } from 'zod';

export const startPayloadSchema = z
  .object({
    lang: z.string().optional(),
    deviceId: z.string().optional(),
    continuous: z.boolean().optional(),
    interimResults: z.boolean().optional(),
  })
  .optional();

export const stopPayloadSchema = z
  .object({
    abort: z.boolean().optional(),
  })
  .optional();

export const transcriptPayloadSchema = z.object({
  transcript: z.string(),
  isFinal: z.boolean(),
  confidence: z.number(),
});

export const statusPayloadSchema = z.object({
  listening: z.boolean(),
  lang: z.string().optional(),
  deviceId: z.string().optional(),
});

export const errorPayloadSchema = z.object({
  error: z.string(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  context: z.string().optional(),
  lang: z.string().optional(),
  deviceId: z.string().optional(),
  continuous: z.boolean().optional(),
  interimResults: z.boolean().optional(),
});

export type StartPayload = z.infer<typeof startPayloadSchema>;
export type StopPayload = z.infer<typeof stopPayloadSchema>;
export type TranscriptPayload = z.infer<typeof transcriptPayloadSchema>;
export type StatusPayload = z.infer<typeof statusPayloadSchema>;
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;

