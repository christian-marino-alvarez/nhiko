import { z } from 'zod';

export const preparePayloadSchema = z
  .object({
    lang: z.string().optional(),
  })
  .optional();

export const readyPayloadSchema = z.object({
  engine: z.enum(['piper', 'webspeech', 'none']),
  lang: z.string().optional(),
  ready: z.boolean(),
  voiceId: z.string().optional(),
});

export const speakPayloadSchema = z.object({
  text: z.string().min(1),
  lang: z.string().optional(),
  rate: z.number().positive().optional(),
  pitch: z.number().nonnegative().optional(),
  volume: z.number().min(0).max(1).optional(),
  enqueue: z.boolean().optional(),
});

export const streamPayloadSchema = z.object({
  stream: z.instanceof(ReadableStream),
  lang: z.string().optional(),
  rate: z.number().positive().optional(),
  pitch: z.number().nonnegative().optional(),
  volume: z.number().min(0).max(1).optional(),
});

export const stopPayloadSchema = z
  .object({
    reason: z.string().optional(),
  })
  .optional();

export const statusPayloadSchema = z.object({
  speaking: z.boolean(),
  text: z.string().optional(),
  lang: z.string().optional(),
});

export const errorPayloadSchema = z.object({
  error: z.string(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  context: z.string().optional(),
  lang: z.string().optional(),
  rate: z.number().positive().optional(),
  pitch: z.number().nonnegative().optional(),
  volume: z.number().min(0).max(1).optional(),
});

export type PreparePayload = z.infer<typeof preparePayloadSchema>;
export type ReadyPayload = z.infer<typeof readyPayloadSchema>;
export type SpeakPayload = z.infer<typeof speakPayloadSchema>;
export type StreamPayload = {
  readonly stream: ReadableStream<string>;
  readonly lang?: string;
  readonly rate?: number;
  readonly pitch?: number;
  readonly volume?: number;
};
export type StopPayload = z.infer<typeof stopPayloadSchema>;
export type StatusPayload = z.infer<typeof statusPayloadSchema>;
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;

