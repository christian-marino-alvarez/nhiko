import { z } from 'zod';
import { embeddingSearchHitSchema } from '@nhiko/capability-embedding-search/schema';
import { taskStepResultSchema } from '@nhiko/capability-task-planner/schema';
import {
  navigationCancelledResultSchema,
  navigationPageChangedResultSchema,
  navigationSessionDataSchema,
  navigationSessionUpdatedResultSchema,
} from '@nhiko/uca-navigation/schema';
import {
  pageObserverContextSchema,
  pageObserverSyncPayloadSchema,
  pageObserverVisualElementSchema,
} from '@nhiko/uca-page-observer/schema';
import { publishedToolDescriptorSchema } from '@nhiko/uca-tool-dispatcher/schema';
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
  continuationRemainingRounds: z.number().int().min(0).max(3).optional(),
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

export const brainMemorySyncedPayloadSchema = z.object({
  tier2Formatted: z.string().optional(),
  tier3Formatted: z.string().optional(),
  recalledIds: z.array(z.string()).optional(),
  timestamp: z.number().optional(),
});

export const brainActionSchema = z.object({
  tool: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
});

export const brainPlannedActionsResponseSchema = z.union([
  z.object({ actions: z.array(brainActionSchema) }),
  brainActionSchema,
]);

export const brainCompletedResultSchema = z.object({
  callId: z.string().optional(),
  requestId: z.string().optional(),
  purpose: z.string(),
  tool: z.string(),
  args: z.record(z.string(), z.unknown()).default({}),
  result: z.record(z.string(), z.unknown()),
  summary: z.string(),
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

export const brainAnalysisResponseSchema = z
  .object({
    facts: z.string().describe(BRAIN_RESPONSE_PROMPTS.ANALYSIS_FACTS_DESC),
    elements: z
      .array(pageObserverVisualElementSchema)
      .max(24)
      .optional()
      .describe(BRAIN_RESPONSE_PROMPTS.ANALYSIS_ELEMENTS_DESC),
    needsFullText: z
      .boolean()
      .optional()
      .describe(BRAIN_RESPONSE_PROMPTS.ANALYSIS_NEEDS_FULL_TEXT_DESC),
  })
  .describe(BRAIN_RESPONSE_PROMPTS.ANALYSIS_RESPONSE_DESC);

export const brainStepResultSummarySchema = z.object({
  tool: z.string(),
  args: z.record(z.string(), z.unknown()),
  result: z.record(z.string(), z.unknown()),
  summary: z.string(),
  isReadAnalysis: z.boolean(),
  isNavigationAction: z.boolean(),
  triggersVisualCapture: z.boolean().default(false),
});

export const brainAssistedFilterContinuationSchema = z.object({
  turnId: z.string(),
  userMessage: z.string(),
  language: z.string(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  actionHash: z.string(),
  actionHashExpiresAt: z.number(),
  sourceUrl: z.string().optional(),
  allowSameUrl: z.boolean().default(false),
  remainingRounds: z.number().int().min(0).max(3).default(1),
  createdAt: z.number(),
});

export const brainSignalCommandSchema = z.object({
  signal: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
});

export const brainBodySchema = z.object({
  ready: z.boolean().default(false),
  isSuspended: z.boolean().default(true),
  language: z.string().default(BRAIN_DEFAULT_LANGUAGE),
  llmSessionReady: z.boolean().default(false),
  llmMode: z.enum(['idle', 'turn_plan', 'synthesis', 'reasoning', 'page_summary']).default('idle'),
  toolsByName: z.record(z.string(), publishedToolDescriptorSchema).default({}),
  navigationSession: navigationSessionDataSchema.nullable().default(null),
  recentDialogs: z.array(brainDialogEntrySchema).default([]),
  activeTurn: brainTurnPayloadSchema.nullable().default(null),
  pendingTurnQueue: z.array(brainTurnPayloadSchema).default([]),
  taskPhase: z
    .enum(['idle', 'hydrating_context', 'planning', 'executing', 'interpreting'])
    .default('idle'),
  planRound: z.number().int().nonnegative().default(0),
  priorStepResults: z.array(taskStepResultSchema).default([]),
  activePersistentStepIds: z.array(z.string()).default([]),
  activePageObserverInferCallId: z.string().nullable().default(null),
  lastStepResult: brainStepResultSummarySchema.nullable().default(null),
  lastRequirements: z.record(z.string(), z.unknown()).nullable().default(null),
  lastPageContext: pageObserverContextSchema.nullable().default(null),
  matchedVisitedPages: z.array(embeddingSearchHitSchema).default([]),
  learnedMemories: z.string().default(''),
  recalledMemoryIds: z.array(z.string()).default([]),
  pendingAssistedFilterContinuation: brainAssistedFilterContinuationSchema.nullable().default(null),
  pendingLlmCommand: brainSignalCommandSchema.nullable().default(null),
  pendingTaskContextCommand: brainSignalCommandSchema.nullable().default(null),
  pendingTaskPlannerCommand: brainSignalCommandSchema.nullable().default(null),
  pendingTaskInterpreterCommand: brainSignalCommandSchema.nullable().default(null),
  pendingToolCommand: brainSignalCommandSchema.nullable().default(null),
  pendingPageObserverSync: pageObserverSyncPayloadSchema.nullable().default(null),
  pendingPageObserverCommand: brainSignalCommandSchema.nullable().default(null),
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
