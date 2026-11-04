import { z } from 'zod';

export const oscillatorModeSchema = z.enum([
  'idle',
  'listening',
  'thinking',
  'speaking',
]);

export const pipActionSchema = z.object({
  type: z.string().min(1),
  target: z.string().optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
});

export const openPayloadSchema = z.object({
  width: z.number().optional(),
  height: z.number().optional(),
  mode: oscillatorModeSchema.optional(),
  userText: z.string().optional(),
  speakText: z.string().optional(),
  caption: z.string().optional(),
  actions: z.array(pipActionSchema).optional(),
});

export const updatePayloadSchema = z.object({
  mode: oscillatorModeSchema,
  userText: z.string().optional(),
  speakText: z.string().optional(),
  caption: z.string().optional(),
  actions: z.array(pipActionSchema).optional(),
});

export const closePayloadSchema = z.object({
  reason: z.string().optional(),
});

export const statePayloadSchema = z.object({
  active: z.boolean(),
  mode: oscillatorModeSchema,
  deviceId: z.string().optional(),
  userText: z.string().optional(),
  speakText: z.string().optional(),
  caption: z.string().optional(),
  actions: z.array(pipActionSchema).optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  context: z.string().optional(),
  active: z.boolean().optional(),
  mode: oscillatorModeSchema.optional(),
  userText: z.string().optional(),
  speakText: z.string().optional(),
  caption: z.string().optional(),
  actions: z.array(pipActionSchema).optional(),
});

export type OscillatorMode = z.infer<typeof oscillatorModeSchema>;
export type PipAction = z.infer<typeof pipActionSchema>;
export type OpenPayload = z.infer<typeof openPayloadSchema>;
export type UpdatePayload = z.infer<typeof updatePayloadSchema>;
export type ClosePayload = z.infer<typeof closePayloadSchema>;
export type StatePayload = z.infer<typeof statePayloadSchema>;
export type Body = z.infer<typeof bodySchema>;

