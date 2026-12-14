import { z } from 'zod';
import {
  memoryDomainSchema,
  memoryFeedbackActionSchema,
  memoryFeedbackItemSchema,
} from '@nhiko/capability-embedding-search/schema';
import {
  llmCancelPayloadSchema,
  llmCreateSessionPayloadSchema,
  llmInferPayloadSchema,
} from '@nhiko/uca-llm/schema';
import {
  streamPipelineConfigurePayloadSchema,
  streamPipelineControlPayloadSchema,
  streamPipelineFailPayloadSchema,
  streamPipelineTransformedPayloadSchema,
  streamPipelineWrittenPayloadSchema,
} from '@nhiko/capability-stream-pipeline/schema';
import {
  CINGULATE_AUDIT_SEVERITIES,
  CINGULATE_EVAL_EVENTS,
  CINGULATE_EVAL_PHASES,
  CINGULATE_MIN_CONFIDENCE,
  CINGULATE_TRACE_STAGES,
} from './constants.mjs';

export const cingulateEvalEventSchema = z.enum(CINGULATE_EVAL_EVENTS);
export const cingulateEvalPhaseSchema = z.enum(CINGULATE_EVAL_PHASES);

export const cingulateConfigurePayloadSchema = z.object({
  sessionId: z.string().optional(),
  language: z.string().min(2).optional(),
  minConfidence: z.number().min(0).max(1).optional().default(CINGULATE_MIN_CONFIDENCE),
});

export const cingulateTraceAppendPayloadSchema = z.object({
  rootActionHash: z.string().min(1),
  actionHash: z.string().min(1),
  aim: z.string().min(1),
  stepAim: z.string().optional(),
  stage: z.enum(CINGULATE_TRACE_STAGES),
  attempt: z.number().int().nonnegative(),
  maxAttempts: z.number().int().positive(),
  hostname: z.string().optional(),
  actionsSummary: z.string().optional(),
  stepSummary: z.string().optional(),
  goalStatus: z.string().optional(),
  visualSummary: z.string().optional(),
  nextActionsSummary: z.string().optional(),
  reset: z.boolean().optional(),
  timestamp: z.number(),
});

export const cingulateEvaluatePayloadSchema = z.object({
  event: cingulateEvalEventSchema,
  sessionId: z.string().optional(),
  language: z.string().min(2).optional(),
  userMessage: z.string().optional(),
  assistantSpeech: z.string().optional(),
  toolName: z.string().optional(),
  toolOk: z.boolean().optional(),
  toolSummary: z.string().optional(),
  errorMessage: z.string().optional(),
  hostname: z.string().optional(),
  pageUrl: z.string().optional(),
  pageTitle: z.string().optional(),
  recalledMemoryIds: z.array(z.string()).optional(),
  aim: z.string().optional(),
  goalStatus: z.string().optional(),
  attempts: z.number().int().positive().optional(),
  maxAttempts: z.number().int().positive().optional(),
  rootActionHash: z.string().optional(),
});

export const cingulateSetGatePayloadSchema = z.object({
  open: z.boolean(),
  timestamp: z.number().optional(),
});

export const cingulateWriteAckPayloadSchema = z.object({
  requestId: z.string().min(1),
  ok: z.boolean(),
  createdIds: z.array(z.string()).optional(),
  updatedIds: z.array(z.string()).optional(),
  timestamp: z.number().optional(),
});

export const cingulateQueuedEpisodeSchema = z.object({
  payload: cingulateEvaluatePayloadSchema,
  capturedTraceLines: z.array(z.string()).optional(),
  capturedTraceAim: z.string().nullable().optional(),
});

export const cingulateKnownMemoryEntrySchema = z.object({
  id: z.string(),
  isTier1: z.boolean(),
});

export const cingulateCancelPayloadSchema = z.object({
  reason: z.string().optional(),
});

export const cingulateNanoItemSchema = z.object({
  action: memoryFeedbackActionSchema,
  targetId: z.string().optional(),
  mergeWithId: z.string().optional(),
  content: z.string().optional(),
  topic: memoryDomainSchema.optional(),
  importance: z.number().min(0).max(1).optional(),
  confidence: z.number().min(0).max(1),
  tags: z.array(z.string()).optional(),
  isNorm: z.boolean().optional(),
  canonicalName: z.string().optional(),
  reason: z.string().optional(),
});

export const cingulateAuditOutputSchema = z.object({
  hadError: z.boolean(),
  severity: z.enum(CINGULATE_AUDIT_SEVERITIES),
  rootCause: z.string(),
  evidenceFromTrace: z.string(),
  shouldProposeImprovement: z.boolean(),
  directItems: z.array(cingulateNanoItemSchema).optional(),
});

export const cingulateNanoOutputSchema = z.object({
  items: z.array(cingulateNanoItemSchema),
});

export const cingulateReadyResultSchema = z.object({
  llmAvailable: z.boolean(),
  timestamp: z.number(),
});

export const cingulateFeedbackResultSchema = z.object({
  requestId: z.string().optional(),
  sessionId: z.string().optional(),
  event: cingulateEvalEventSchema,
  source: z.enum(['cloud', 'nano', 'deterministic']),
  items: z.array(memoryFeedbackItemSchema),
  timestamp: z.number(),
});

export const cingulateEvaluatedResultSchema = z.object({
  event: cingulateEvalEventSchema,
  consolidatedCount: z.number().int().nonnegative(),
  timestamp: z.number(),
});

export const cingulateErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const cingulateBodySchema = z.object({
  sessionId: z.string(),
  language: z.string(),
  minConfidence: z.number().min(0).max(1),
  llmAvailable: z.boolean(),
  isEvaluating: z.boolean(),
  evalPhase: cingulateEvalPhaseSchema,
  lastEvaluateAt: z.number().nonnegative(),
  activePipelineId: z.string().nullable(),
  activeWritePipelineId: z.string().nullable(),
  activeWriteEvent: cingulateEvalEventSchema.nullable(),
  activeWriteItemCount: z.number().int().nonnegative(),
  activeWriteBatchTopics: z.array(z.string()),
  knownMemoryEntries: z.array(cingulateKnownMemoryEntrySchema),
  activeEvalEvent: cingulateEvaluatePayloadSchema.nullable(),
  activeTraceRootHash: z.string().nullable(),
  activeTraceAim: z.string().nullable(),
  traceDigestLines: z.array(z.string()),
  activeEvalTraceLines: z.array(z.string()),
  activeEvalTraceAim: z.string().nullable(),
  activeAuditDiagnosis: cingulateAuditOutputSchema.nullable(),
  pendingPipelineConfigurePayload: streamPipelineConfigurePayloadSchema.nullable(),
  pendingPipelineResetPayload: streamPipelineControlPayloadSchema.nullable(),
  pendingCancelPayload: cingulateCancelPayloadSchema.nullable(),
  pendingLlmCreateSessionPayload: llmCreateSessionPayloadSchema.nullable(),
  pendingPipelineFailPayload: streamPipelineFailPayloadSchema.nullable(),
  pendingPipelineTransformedPayload: streamPipelineTransformedPayloadSchema.nullable(),
  pendingPipelineWrittenPayload: streamPipelineWrittenPayloadSchema.nullable(),
  pendingInferPayload: llmInferPayloadSchema.nullable(),
  lastReady: cingulateReadyResultSchema.nullable(),
  lastFeedback: cingulateFeedbackResultSchema.nullable(),
  lastEvaluated: cingulateEvaluatedResultSchema.nullable(),
  lastError: cingulateErrorSchema.nullable(),
});
