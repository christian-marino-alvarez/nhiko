import { z } from 'zod';
import { PromptApiAvailability } from './constants.mjs';

export const promptApiAvailabilitySchema = z.nativeEnum(PromptApiAvailability);

export const promptApiCheckAvailabilityPayloadSchema = z.object({
  force: z.boolean().optional(),
});

export const promptApiDownloadPayloadSchema = z.object({
  signalId: z.string().optional(),
});

export const promptApiInitialMessageSchema = z.object({
  role: z.enum(['system', 'user', 'assistant']),
  content: z.string().min(1),
});

export const promptApiCreateSessionPayloadSchema = z.object({
  sessionId: z.string().optional(),
  systemInstruction: z.string().optional(),
  initialPrompts: z.array(promptApiInitialMessageSchema).optional(),
  language: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  topK: z.number().positive().optional(),
  force: z.boolean().optional(),
  requestId: z.string().optional(),
});

export const promptApiInferPayloadSchema = z.object({
  sessionId: z.string().optional(),
  prompt: z.string().min(1),
  systemInstruction: z.string().optional(),
  initialPrompts: z.array(promptApiInitialMessageSchema).optional(),
  language: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  topK: z.number().positive().optional(),
  responseConstraint: z.record(z.string(), z.unknown()).optional(),
  omitResponseConstraintInput: z.boolean().optional(),
  requestId: z.string().optional(),
});

export const promptApiStreamPayloadSchema = z.object({
  sessionId: z.string().optional(),
  prompt: z.string().min(1),
  systemInstruction: z.string().optional(),
  initialPrompts: z.array(promptApiInitialMessageSchema).optional(),
  language: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  topK: z.number().positive().optional(),
  responseConstraint: z.record(z.string(), z.unknown()).optional(),
  omitResponseConstraintInput: z.boolean().optional(),
  requestId: z.string().optional(),
});

export const promptApiAppendPayloadSchema = z.object({
  sessionId: z.string().optional(),
  content: z.string().min(1),
  role: z.enum(['user', 'assistant', 'system']).optional(),
});

export const promptApiAbortPayloadSchema = z.object({
  sessionId: z.string().optional(),
  requestId: z.string().optional(),
  reason: z.string().optional(),
});

export const promptApiDestroyPayloadSchema = z.object({
  sessionId: z.string().optional(),
  reason: z.string().optional(),
});

export const promptApiAvailabilityResultSchema = z.object({
  availability: promptApiAvailabilitySchema,
  supported: z.boolean(),
  timestamp: z.number(),
});

export const promptApiProgressResultSchema = z.object({
  loaded: z.number(),
  total: z.number(),
  percentage: z.number().min(0).max(100),
});

export const promptApiSessionCreatedResultSchema = z.object({
  created: z.boolean(),
  timestamp: z.number(),
  sessionId: z.string().optional(),
  requestId: z.string().optional(),
});

export const promptApiInferredResultSchema = z.object({
  text: z.string(),
  sessionId: z.string().optional(),
  requestId: z.string().optional(),
  promptTokens: z.number().optional(),
  completionTokens: z.number().optional(),
});

export const promptApiStreamedResultSchema = z.object({
  stream: z.custom<any>((val) => val !== null && (typeof val === 'object' || typeof val === 'function')),
  sessionId: z.string().optional(),
  requestId: z.string().optional(),
});

export const promptApiErrorResultSchema = z.object({
  operation: z.string(),
  message: z.string(),
  code: z.string().optional(),
  sessionId: z.string().optional(),
  requestId: z.string().optional(),
});

export const promptApiSessionEntrySchema = z.object({
  session: z.any(),
  systemInstruction: z.string().optional(),
  initialPromptsSignature: z.string().optional(),
  sessionLanguage: z.string().optional(),
  activeAbortController: z.custom<AbortController | null>().optional(),
});

export const promptApiBodySchema = z.object({
  availability: promptApiAvailabilitySchema.optional(),
  downloadProgress: z.number().optional(),
  activeSession: z.any().optional(),
  systemInstruction: z.string().optional(),
  initialPromptsSignature: z.string().optional(),
  sessionLanguage: z.string().optional(),
  activeAbortController: z.custom<AbortController | null>().optional(),
  sessions: z.record(z.string(), promptApiSessionEntrySchema).optional(),
  activeSessionId: z.string().optional(),
  lastError: promptApiErrorResultSchema.optional(),
});
