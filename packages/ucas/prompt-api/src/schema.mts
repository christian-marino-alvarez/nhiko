import { z } from 'zod';
import { PromptApiAvailability } from './constants.mjs';

export const promptApiAvailabilitySchema = z.nativeEnum(PromptApiAvailability);

export const promptApiCheckAvailabilityPayloadSchema = z.object({
  force: z.boolean().optional(),
});

export const promptApiDownloadPayloadSchema = z.object({
  signalId: z.string().optional(),
});

export const promptApiInferPayloadSchema = z.object({
  prompt: z.string().min(1),
  systemInstruction: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  topK: z.number().positive().optional(),
  requestId: z.string().optional(),
});

export const promptApiStreamPayloadSchema = z.object({
  prompt: z.string().min(1),
  systemInstruction: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  topK: z.number().positive().optional(),
  requestId: z.string().optional(),
});

export const promptApiAbortPayloadSchema = z.object({
  requestId: z.string().optional(),
  reason: z.string().optional(),
});

export const promptApiDestroyPayloadSchema = z.object({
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

export const promptApiInferredResultSchema = z.object({
  text: z.string(),
  requestId: z.string().optional(),
  promptTokens: z.number().optional(),
  completionTokens: z.number().optional(),
});

export const promptApiStreamChunkResultSchema = z.object({
  chunk: z.string(),
  accumulated: z.string(),
  done: z.boolean(),
  requestId: z.string().optional(),
});

export const promptApiErrorResultSchema = z.object({
  operation: z.string(),
  message: z.string(),
  code: z.string().optional(),
  requestId: z.string().optional(),
});
