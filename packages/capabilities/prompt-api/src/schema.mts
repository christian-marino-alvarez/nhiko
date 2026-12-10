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
  systemInstruction: z.string().optional(),
  initialPrompts: z.array(promptApiInitialMessageSchema).optional(),
  language: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  topK: z.number().positive().optional(),
  force: z.boolean().optional(),
  cloneFromBase: z.boolean().optional(),
  resetBase: z.boolean().optional(),
  seedPrompts: z.array(promptApiInitialMessageSchema).optional(),
  isolatedBridge: z.boolean().optional(),
  requestId: z.string().optional(),
});

export const promptApiInferPayloadSchema = z.object({
  prompt: z.string().min(1),
  systemInstruction: z.string().optional(),
  initialPrompts: z.array(promptApiInitialMessageSchema).optional(),
  language: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  topK: z.number().positive().optional(),
  responseConstraint: z.record(z.string(), z.unknown()).optional(),
  omitResponseConstraintInput: z.boolean().optional(),
  useFreshClone: z.boolean().optional(),
  adoptDraftClone: z.boolean().optional(),
  isolatedBridge: z.boolean().optional(),
  imageDataUrl: z.string().optional(),
  requestId: z.string().optional(),
});

export const promptApiStreamPayloadSchema = z.object({
  prompt: z.string().min(1),
  fallbackPrompt: z.string().min(1).optional(),
  systemInstruction: z.string().optional(),
  initialPrompts: z.array(promptApiInitialMessageSchema).optional(),
  language: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  topK: z.number().positive().optional(),
  responseConstraint: z.record(z.string(), z.unknown()).optional(),
  omitResponseConstraintInput: z.boolean().optional(),
  useFreshClone: z.boolean().optional(),
  adoptDraftClone: z.boolean().optional(),
  isolatedBridge: z.boolean().optional(),
  requestId: z.string().optional(),
});

export const promptApiAppendPayloadSchema = z.object({
  content: z.string().min(1),
  role: z.enum(['user', 'assistant', 'system']).optional(),
  useFreshClone: z.boolean().optional(),
  resetDraftClone: z.boolean().optional(),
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
  timestamp: z.number().optional(),
});

export const promptApiSessionCreatedResultSchema = z.object({
  created: z.boolean(),
  timestamp: z.number(),
  requestId: z.string().optional(),
});

export const promptApiInferredResultSchema = z.object({
  text: z.string(),
  requestId: z.string().optional(),
  promptTokens: z.number().optional(),
  completionTokens: z.number().optional(),
  timestamp: z.number().optional(),
});

export const promptApiStreamedResultSchema = z.object({
  stream: z.custom<ReadableStream<string> | AsyncIterable<string>>(),
  requestId: z.string().optional(),
  timestamp: z.number().optional(),
});

export const promptApiQuotaResultSchema = z.object({
  inputUsage: z.number(),
  inputQuota: z.number(),
  ratio: z.number(),
  overflow: z.boolean(),
  timestamp: z.number(),
});

export const promptApiErrorResultSchema = z.object({
  operation: z.string(),
  message: z.string(),
  code: z.string().optional(),
  requestId: z.string().optional(),
  timestamp: z.number().optional(),
});

export const promptApiBridgeRequestSchema = z.object({
  event: z.string().min(1),
  value: z.unknown().optional(),
});

export const promptApiBodySchema = z.object({
  availability: promptApiAvailabilitySchema.optional(),
  downloadProgress: z.number().optional(),
  pendingAvailabilityResult: promptApiAvailabilityResultSchema.nullable().optional(),
  pendingProgressResult: promptApiProgressResultSchema.nullable().optional(),
  activeSession: z.any().optional(),
  baseSession: z.any().optional(),
  draftCloneSession: z.any().optional(),
  draftCloneEpoch: z.number().optional(),
  systemInstruction: z.string().optional(),
  baseTemperature: z.number().optional(),
  baseTopK: z.number().optional(),
  initialPromptsSignature: z.string().optional(),
  lastSeedPrompts: z.array(promptApiInitialMessageSchema).optional(),
  sessionLanguage: z.string().optional(),
  hasEmittedSessionCreated: z.boolean().optional(),
  pendingSessionCreatedResult: promptApiSessionCreatedResultSchema.nullable().optional(),
  pendingInferredResult: promptApiInferredResultSchema.nullable().optional(),
  lastQuotaResult: promptApiQuotaResultSchema.nullable().optional(),
  pendingQuotaResult: promptApiQuotaResultSchema.nullable().optional(),
  pendingStreamedResult: promptApiStreamedResultSchema.nullable().optional(),
  bridgeRequestId: z.number().optional(),
  pendingBridgeRequest: promptApiBridgeRequestSchema.nullable().optional(),
  activeAbortController: z.custom<AbortController | null>().nullable().optional(),
  lastAppendKey: z.string().nullable().optional(),
  isStreamingActive: z.boolean().optional(),
  isAppendingActive: z.boolean().optional(),
  isInferringActive: z.boolean().optional(),
  isCreatingSession: z.boolean().optional(),
  pendingAppends: z.array(promptApiAppendPayloadSchema).readonly().optional(),
  pendingStreamPayload: promptApiStreamPayloadSchema.nullable().optional(),
  pendingInferPayload: promptApiInferPayloadSchema.nullable().optional(),
  isolatedBridge: z.boolean().optional(),
  pendingErrorResult: promptApiErrorResultSchema.nullable().optional(),
});
