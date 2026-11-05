import { z } from 'zod';

export const startPayloadSchema = z
  .object({
    lang: z.string().optional(),
    continuous: z.boolean().optional(),
    interimResults: z.boolean().optional(),
  })
  .optional();

export const stopPayloadSchema = z
  .object({
    abort: z.boolean().optional(),
  })
  .optional();

export const transcriptDeltaSchema = z.object({
  delta: z.string(),
  accumulated: z.string(),
  transcript: z.string(),
  isFinal: z.boolean(),
  isLast: z.boolean(),
  confidence: z.number(),
});

export const transcriptPayloadSchema = transcriptDeltaSchema;

export const statusPayloadSchema = z.object({
  listening: z.boolean(),
  lang: z.string().optional(),
  stream: z.instanceof(ReadableStream).optional(),
});

export const errorPayloadSchema = z.object({
  error: z.string(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  context: z.string().optional(),
  lang: z.string().optional(),
  continuous: z.boolean().optional(),
  interimResults: z.boolean().optional(),
});

export type StartPayload = z.infer<typeof startPayloadSchema>;
export type StopPayload = z.infer<typeof stopPayloadSchema>;
export type TranscriptDelta = z.infer<typeof transcriptDeltaSchema>;
export type TranscriptPayload = z.infer<typeof transcriptPayloadSchema>;
export type StatusPayload = {
  readonly listening: boolean;
  readonly lang?: string;
  readonly stream?: ReadableStream<TranscriptDelta>;
};
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;
