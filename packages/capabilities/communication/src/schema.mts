import { z } from 'zod';
import { isReadableStreamLike } from './helpers.mjs';

export const setPayloadSchema = z.object({
  event: z.string().min(1),
  value: z.unknown().optional(),
  stream: z
    .custom<ReadableStream>(
      isReadableStreamLike,
      { message: 'Debe ser una instancia de ReadableStream' },
    )
    .optional(),
});

export const getPayloadSchema = z.object({
  events: z.array(z.string().min(1)).readonly().optional(),
  event: z.string().min(1).optional(),
});

export const changedPayloadSchema = z.object({
  event: z.string().min(1),
  key: z.string().min(1),
  value: z.unknown().optional(),
  writerId: z.string().optional(),
  timestamp: z.number().optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  namespace: z.string().optional(),
  events: z.array(z.string().min(1)).readonly().optional(),
});

export type SetPayload = z.infer<typeof setPayloadSchema>;
export type GetPayload = z.infer<typeof getPayloadSchema>;
export type ChangedPayload = z.infer<typeof changedPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;

