import { z } from 'zod';

export const pageStepSchema = z.enum([
  'downloading',
  'permissions',
  'ready',
  'active',
]);

export const assistantStateSchema = z.object({
  mode: z.enum(['idle', 'listening', 'thinking', 'speaking']),
  caption: z.string().optional(),
});

export const renderPayloadSchema = z.object({
  title: z.string().optional(),
  status: z.string().optional(),
  step: pageStepSchema.optional(),
  downloadPercent: z.number().min(0).max(100).optional(),
  transcript: z.string().optional(),
});

export const enqueueTranscriptPayloadSchema = z.object({
  transcript: z.string().min(1),
  isFinal: z.boolean(),
  confidence: z.number().min(0).max(1),
});

export const startAssistantPayloadSchema = z.object({
  startedAt: z.number(),
});

export const requestDownloadPayloadSchema = z.object({
  requestedAt: z.number(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  namespace: z.string().optional(),
  title: z.string().optional(),
  status: z.string().optional(),
  step: pageStepSchema.optional(),
  downloadPercent: z.number().min(0).max(100).optional(),
});

export type PageStep = z.infer<typeof pageStepSchema>;
export type AssistantState = z.infer<typeof assistantStateSchema>;
export type RenderPayload = z.infer<typeof renderPayloadSchema>;
export type EnqueueTranscriptPayload = z.infer<typeof enqueueTranscriptPayloadSchema>;
export type StartAssistantPayload = z.infer<typeof startAssistantPayloadSchema>;
export type RequestDownloadPayload = z.infer<typeof requestDownloadPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;
