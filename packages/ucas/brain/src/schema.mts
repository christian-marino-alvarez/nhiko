import { z } from 'zod';
import {
  embeddingSearchHitSchema,
  embeddingSearchQueryPayloadSchema,
} from '@nhiko/capability-embedding-search/schema';
import {
  embeddingsEmbedPayloadSchema,
  embeddingsIndexPayloadSchema,
} from '@nhiko/capability-embeddings/schema';
import {
  taskContextAnalyzePayloadSchema,
  taskContextProvidePayloadSchema,
} from '@nhiko/capability-task-context/schema';
import {
  taskInterpreterEvaluatePayloadSchema,
  taskInterpreterParsePayloadSchema,
} from '@nhiko/capability-task-interpreter/schema';
import {
  taskPlannerCancelPayloadSchema,
  taskPlannerCommitPayloadSchema,
  taskPlannerConfirmPayloadSchema,
  taskPlannerRecordResultPayloadSchema,
  taskPlannerRejectPayloadSchema,
  taskStepResultSchema,
} from '@nhiko/capability-task-planner/schema';
import {
  navigationCancelPayloadSchema,
  navigationCancelledResultSchema,
  navigationExecutePayloadSchema,
  navigationPageChangedResultSchema,
  navigationSessionDataSchema,
  navigationSessionUpdatedResultSchema,
  setSessionInputSchema,
} from '@nhiko/uca-navigation/schema';
import {
  BRAIN_DEFAULT_LANGUAGE,
  BRAIN_RESPONSE_PROMPTS,
} from './constants.mjs';

export const brainDialogEntrySchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string(),
});

export const brainTurnPayloadSchema = z.object({
  turnId: z.string().min(1),
  language: z.string().optional(),
  userMessage: z.string().min(1),
  assistantSpeech: z.string().optional(),
  previousAssistantQuestion: z.string().optional(),
  activePageTitle: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  reasoning: z.boolean().optional(),
  planningDirective: z.string().optional(),
  recentDialogs: z.array(brainDialogEntrySchema).optional(),
  actionHash: z.string().min(1).optional(),
  actionHashExpiresAt: z.number().optional(),
  timestamp: z.number(),
});

export const brainCancelPayloadSchema = z
  .object({
    reason: z.string().optional(),
    preservePersistence: z.boolean().optional(),
  })
  .optional();

export const brainSetSyncPayloadSchema = z.object({
  pendingAssistantInference: z.boolean(),
  reason: z.string().optional(),
});

export const brainSyncUpdatedResultSchema = z.object({
  sync: z.object({
    pendingAssistantInference: z.boolean(),
    reason: z.string().optional(),
    updatedAt: z.number(),
  }),
  timestamp: z.number(),
});

export const brainGetSessionPayloadSchema = z
  .object({
    requestId: z.string().optional(),
  })
  .optional();

export const brainActionSchema = z.object({
  tool: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
});

export const brainPublishedToolSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  inputSchema: z.record(z.string(), z.unknown()),
  domain: z.enum(['navigation', 'user-data', 'interaction-page', 'side-panel']).optional(),
  executor: z.enum(['navigation', 'dispatcher', 'communication']).optional(),
  resource: z.enum(['page', 'user-data', 'side-panel']).optional(),
  readOnly: z.boolean().optional(),
  persistOnCancel: z.boolean().optional(),
  scopes: z.array(z.string()).optional(),
  priority: z.number().optional(),
});

export const brainDomainToolsCatalogSchema = z.object({
  domain: z.enum(['navigation', 'user-data', 'interaction-page', 'side-panel']),
  executor: z.enum(['navigation', 'dispatcher', 'communication']).optional(),
  resource: z.enum(['page', 'user-data', 'side-panel']).optional(),
  tools: z.array(brainPublishedToolSchema),
});

export const brainToolCallDispatchSchema = z.object({
  callId: z.string().min(1),
  stepId: z.string().min(1),
  domain: z.enum(['user-data', 'interaction-page', 'side-panel']),
  event: z.string().min(1),
  tool: z.string().min(1),
  args: z.record(z.string(), z.unknown()),
  timestamp: z.number(),
});

export const brainToolResultEnvelopeSchema = z.object({
  callId: z.string().optional(),
  ok: z.boolean().optional(),
  action: z.string().optional(),
  tool: z.string().optional(),
  name: z.string().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  result: z.record(z.string(), z.unknown()).optional(),
  summary: z.string().optional(),
  error: z.string().optional(),
  message: z.string().optional(),
  url: z.string().optional(),
  title: z.string().optional(),
  tabId: z.number().optional(),
  timestamp: z.number().optional(),
});

export const brainCompletedResultSchema = z.object({
  callId: z.string().optional(),
  requestId: z.string().optional(),
  purpose: z.string(),
  tool: z.string(),
  args: z.record(z.string(), z.unknown()).default({}),
  result: z.record(z.string(), z.unknown()),
  summary: z.string(),
  spokenSummary: z.string().optional(),
  isReadAnalysis: z.boolean().optional(),
  isNavigationAction: z.boolean().optional(),
  visualSource: z.enum(['page_load', 'assisted_visual', 'user_scroll']).optional(),
  timestamp: z.number(),
});

export const brainFailedResultSchema = z.object({
  requestId: z.string().optional(),
  purpose: z.string().optional(),
  tool: z.string().optional(),
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const brainVisualElementSchema = z.object({
  label: z.string(),
  kind: z.string(),
  x: z.number().min(0).max(1000),
  y: z.number().min(0).max(1000),
});

export const brainAnalysisResponseSchema = z
  .object({
    spoken: z.string().describe(BRAIN_RESPONSE_PROMPTS.ANALYSIS_SPOKEN_DESC),
    facts: z.string().describe(BRAIN_RESPONSE_PROMPTS.ANALYSIS_FACTS_DESC),
    elements: z
      .array(brainVisualElementSchema)
      .max(24)
      .optional()
      .describe(BRAIN_RESPONSE_PROMPTS.ANALYSIS_ELEMENTS_DESC),
  })
  .describe(BRAIN_RESPONSE_PROMPTS.ANALYSIS_RESPONSE_DESC);

export const brainStepResultSummarySchema = z.object({
  tool: z.string(),
  args: z.record(z.string(), z.unknown()),
  result: z.record(z.string(), z.unknown()),
  summary: z.string(),
  isReadAnalysis: z.boolean(),
  isNavigationAction: z.boolean(),
});

export const brainPageContextSchema = z.object({
  url: z.string(),
  title: z.string(),
  facts: z.string(),
  updatedAt: z.number(),
});

export const brainAssistedFilterContinuationSchema = z.object({
  turnId: z.string(),
  userMessage: z.string(),
  language: z.string(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  actionHash: z.string(),
  actionHashExpiresAt: z.number(),
  sourceUrl: z.string().optional(),
  createdAt: z.number(),
});

export const brainBodySchema = z.object({
  ready: z.boolean().default(false),
  isSuspended: z.boolean().default(true),
  language: z.string().default(BRAIN_DEFAULT_LANGUAGE),
  llmSessionReady: z.boolean().default(false),
  llmMode: z.enum(['idle', 'turn_plan', 'synthesis', 'reasoning', 'page_summary']).default('idle'),
  domainTools: z.record(z.string(), z.array(brainPublishedToolSchema)).default({}),
  navigationSession: navigationSessionDataSchema.nullable().default(null),
  recentDialogs: z.array(brainDialogEntrySchema).default([]),
  activeTurn: brainTurnPayloadSchema.nullable().default(null),
  pendingTurnQueue: z.array(brainTurnPayloadSchema).default([]),
  taskPhase: z
    .enum(['idle', 'hydrating_context', 'planning', 'executing', 'interpreting'])
    .default('idle'),
  planRound: z.number().int().nonnegative().default(0),
  priorStepResults: z.array(taskStepResultSchema).default([]),
  activeNavigationStep: z
    .object({
      stepId: z.string(),
      tool: z.string(),
      args: z.record(z.string(), z.unknown()),
    })
    .nullable()
    .default(null),
  activeStorageCall: brainToolCallDispatchSchema.nullable().default(null),
  pendingStorageQueue: z.array(brainToolCallDispatchSchema).default([]),
  cancelledCallIds: z.array(z.string()).default([]),
  lastStepResult: brainStepResultSummarySchema.nullable().default(null),
  awaitingSearchPageLoad: z.boolean().default(false),
  lastAutoSummarizedPageKey: z.string().nullable().default(null),
  recentAutoSummarizedPageKeys: z.array(z.string()).default([]),
  lastRequirements: z.record(z.string(), z.unknown()).nullable().default(null),
  lastPageContext: brainPageContextSchema.nullable().default(null),
  matchedVisitedPages: z.array(embeddingSearchHitSchema).default([]),
  pendingAssistedFilterContinuation: brainAssistedFilterContinuationSchema.nullable().default(null),
  lastVisualCaptureTimestamp: z.number().default(0),
  activeVisualCapture: z
    .object({
      callId: z.string(),
      url: z.string(),
      title: z.string(),
      tabId: z.number().nullable(),
      source: z.enum(['page_load', 'assisted_visual', 'user_scroll']),
      triggerKind: z.string().optional(),
      timestamp: z.number(),
    })
    .nullable()
    .default(null),
  pendingPageSummaryMeta: z
    .object({
      callId: z.string(),
      url: z.string(),
      title: z.string(),
      tool: z.string().optional(),
      source: z.enum(['page_load', 'assisted_visual', 'user_scroll']).optional(),
      timestamp: z.number(),
    })
    .nullable()
    .default(null),
  pendingToolsFetch: z
    .object({
      events: z.array(z.string()),
      timestamp: z.number(),
    })
    .nullable()
    .default(null),
  pendingLlmInfer: z.record(z.string(), z.unknown()).nullable().default(null),
  pendingLlmCancel: z
    .object({
      reason: z.string(),
      timestamp: z.number(),
    })
    .nullable()
    .default(null),
  pendingTaskContextAnalyze: taskContextAnalyzePayloadSchema.nullable().default(null),
  pendingTaskContextProvide: taskContextProvidePayloadSchema.nullable().default(null),
  pendingTaskContextReset: z
    .object({
      turnId: z.string().optional(),
      timestamp: z.number(),
    })
    .nullable()
    .default(null),
  pendingTaskPlannerCommit: taskPlannerCommitPayloadSchema.nullable().default(null),
  pendingTaskPlannerRecordResult: taskPlannerRecordResultPayloadSchema.nullable().default(null),
  pendingTaskPlannerCancel: taskPlannerCancelPayloadSchema.nullable().default(null),
  pendingTaskPlannerConfirm: taskPlannerConfirmPayloadSchema.nullable().default(null),
  pendingTaskPlannerReject: taskPlannerRejectPayloadSchema.nullable().default(null),
  pendingTaskInterpreterEvaluate: taskInterpreterEvaluatePayloadSchema.nullable().default(null),
  pendingTaskInterpreterParse: taskInterpreterParsePayloadSchema.nullable().default(null),
  pendingNavigationExecute: navigationExecutePayloadSchema.nullable().default(null),
  pendingNavigationCancel: navigationCancelPayloadSchema.nullable().default(null),
  pendingNavigationGetSession: z
    .object({
      requestId: z.string().optional(),
      timestamp: z.number(),
    })
    .nullable()
    .default(null),
  pendingNavigationSetSession: setSessionInputSchema.nullable().default(null),
  pendingEmbeddingsEmbed: embeddingsEmbedPayloadSchema.nullable().default(null),
  pendingEmbeddingsIndex: embeddingsIndexPayloadSchema.nullable().default(null),
  pendingEmbeddingSearchQuery: embeddingSearchQueryPayloadSchema.nullable().default(null),
  pendingStorageDispatch: z
    .object({
      event: z.string(),
      value: z.record(z.string(), z.unknown()),
    })
    .nullable()
    .default(null),
  pendingCompletedResult: brainCompletedResultSchema.nullable().default(null),
  pendingPageChangedResult: navigationPageChangedResultSchema.nullable().default(null),
  pendingSessionUpdatedResult: navigationSessionUpdatedResultSchema.nullable().default(null),
  pendingSyncUpdatedResult: brainSyncUpdatedResultSchema.nullable().default(null),
  pendingCancelledResult: navigationCancelledResultSchema.nullable().default(null),
  pendingFailedResult: brainFailedResultSchema.nullable().default(null),
  activeActionHash: z.string().nullable().default(null),
  activeActionHashExpiresAt: z.number().nullable().default(null),
  securityDroppedCalls: z.number().default(0),
});
