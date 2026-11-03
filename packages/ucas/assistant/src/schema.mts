import { z } from 'zod';

export const commandActionSchema = z.enum([
  'navigate',
  'evaluate',
  'filter',
  'sort',
  'compare',
  'save',
  'chat',
]);

export const assistantModeSchema = z.enum([
  'idle',
  'listening',
  'thinking',
  'speaking',
]);

export const readableStreamSchema = z.custom<ReadableStream<unknown>>(
  (val) => typeof ReadableStream !== 'undefined' && val instanceof ReadableStream,
);

export const commandPayloadSchema = z.object({
  transcript: z.string().min(1),
  propertyData: z.record(z.string(), z.unknown()).optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
});

export const streamPayloadSchema = z.object({
  stream: readableStreamSchema,
  propertyData: z.record(z.string(), z.unknown()).optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
});

export const startListeningPayloadSchema = z.object({
  lang: z.string().optional(),
});

export const requestDownloadPayloadSchema = z.object({
  requestedAt: z.number().optional(),
});

export const downloadProgressPayloadSchema = z.object({
  loaded: z.number().min(0).max(1),
  percent: z.number().min(0).max(100),
});

export const assistantStatePayloadSchema = z.object({
  mode: assistantModeSchema,
  caption: z.string().optional(),
});

export const navigationTypeSchema = z.enum([
  'open_url',
  'search_google',
  'go_back',
  'go_forward',
  'reload',
  'close_tab',
  'none',
]);

export const assistantInferenceSchema = z.object({
  spokenResponse: z.string().min(1),
  action: commandActionSchema,
  score: z.number().min(0).max(100).optional(),
  navigationType: navigationTypeSchema.optional(),
  targetUrl: z.string().optional(),
  searchQuery: z.string().optional(),
  memorySummary: z.string().optional(),
  updatedRequirements: z.record(z.string(), z.unknown()).optional(),
});

export const resolvedPayloadSchema = z.object({
  spokenResponse: z.string().min(1),
  transcript: z.string().min(1),
  action: commandActionSchema,
  score: z.number().min(0).max(100).optional(),
  navigationType: navigationTypeSchema.optional(),
  targetUrl: z.string().optional(),
  searchQuery: z.string().optional(),
  memorySummary: z.string().optional(),
  updatedRequirements: z.record(z.string(), z.unknown()).optional(),
});

export const errorPayloadSchema = z.object({
  source: z.string().min(1),
  error: z.string().min(1),
  context: z.record(z.string(), z.unknown()).optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  context: z.string().optional(),
  imagination: z.number().optional(),
  lastAction: commandActionSchema.optional(),
  lastSpokenResponse: z.string().optional(),
});

export type CommandAction = z.infer<typeof commandActionSchema>;
export type AssistantMode = z.infer<typeof assistantModeSchema>;
export type CommandPayload = z.infer<typeof commandPayloadSchema>;
export type StreamPayload = z.infer<typeof streamPayloadSchema>;
export type StartListeningPayload = z.infer<typeof startListeningPayloadSchema>;
export type RequestDownloadPayload = z.infer<typeof requestDownloadPayloadSchema>;
export type DownloadProgressPayload = z.infer<typeof downloadProgressPayloadSchema>;
export type AssistantStatePayload = z.infer<typeof assistantStatePayloadSchema>;
export type AssistantInference = z.infer<typeof assistantInferenceSchema>;
export type ResolvedPayload = z.infer<typeof resolvedPayloadSchema>;
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;
