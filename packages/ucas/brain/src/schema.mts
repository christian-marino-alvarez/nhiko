import { z } from 'zod';
import { frameWindowFrameReadySchema } from '@nhiko/capability-frame-window/schema';
import {
  navigationCancelledResultSchema,
  navigationPageChangedResultSchema,
  navigationSessionDataSchema,
  navigationSessionUpdatedResultSchema,
} from '@nhiko/uca-navigation/schema';
import { publishedToolDescriptorSchema } from '@nhiko/uca-tool-dispatcher/schema';
import { BRAIN_DEFAULT_LANGUAGE } from './constants.mjs';

export const brainDialogEntrySchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string(),
});

export const brainTaskAimSchema = z.object({
  description: z.string().min(1),
  context: z.string().optional(),
  updatedAt: z.number().optional(),
});

export const brainTaskLimitsSchema = z.object({
  maxAttempts: z.number().int().min(1).max(12).optional(),
  ttlMs: z.number().int().min(5000).max(120000).optional(),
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
  aim: brainTaskAimSchema.optional(),
  limits: brainTaskLimitsSchema.optional(),
  recentDialogs: z.array(brainDialogEntrySchema).optional(),
  actionHash: z.string().min(1).optional(),
  actionHashExpiresAt: z.number().optional(),
  learnedMemories: z.string().optional(),
  recalledMemoryIds: z.array(z.string()).optional(),
  queryEmbedding: z
    .object({
      vector: z.array(z.number()).nullable(),
      strategy: z.string(),
    })
    .optional(),
  timestamp: z.number(),
});

export const brainCancelPayloadSchema = z
  .object({
    reason: z.string().optional(),
    preservePersistence: z.boolean().optional(),
    pauseFlow: z.boolean().optional(),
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

export const brainActiveGoalSchema = z.object({
  turnId: z.string().min(1),
  goal: z.string().min(1),
  context: z.string().optional(),
  language: z.string(),
  rootActionHash: z.string().min(1),
  actionHash: z.string().min(1),
  expiresAt: z.number(),
  attempt: z.number().int().positive(),
  maxAttempts: z.number().int().positive(),
  lastActionsSummary: z.string(),
  awaitingValidation: z.boolean(),
  frameTabId: z.number().int().positive().optional(),
});

export const brainCancelledResultSchema = navigationCancelledResultSchema.extend({
  pausedGoal: z.string().optional(),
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

export const brainStepResultSummarySchema = z.object({
  tool: z.string(),
  args: z.record(z.string(), z.unknown()),
  result: z.record(z.string(), z.unknown()),
  summary: z.string(),
  isReadAnalysis: z.boolean(),
  isNavigationAction: z.boolean(),
});

export const brainSignalCommandSchema = z.object({
  signal: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
});

export const brainVisualElementSchema = z.object({
  tag: z.string(),
  text: z.string().optional(),
  color: z.string().optional(),
  x: z.number().min(0).max(1000),
  y: z.number().min(0).max(1000),
  width: z.number().nonnegative().optional(),
  height: z.number().nonnegative().optional(),
});

export const brainVisualNextActionSchema = z.object({
  tool: z.string().min(1),
  argsJson: z
    .string()
    .default('{}')
    .describe('Valid JSON object string of arguments matching AuthorizedTOOLS schema for this tool.'),
});

export const brainVisualEventResponseSchema = z.object({
  targetDescription: z
    .string()
    .describe('Concise description of the triggered target element in sessionLanguage.'),
  visualContext: z
    .string()
    .describe(
      'Concrete visible facts, text, and visual summary answering activeAim when present (or concise screen summary otherwise) in sessionLanguage.',
    ),
  goalStatus: z
    .enum(['none', 'achieved', 'in_progress', 'blocked'])
    .default('none')
    .describe('Validation outcome for activeGoal: achieved, in_progress, blocked, or none when passive.'),
  nextActions: z
    .array(brainVisualNextActionSchema)
    .max(3)
    .default([])
    .describe('Corrective next actions from AuthorizedTOOLS ONLY when goalStatus is "in_progress".'),
  elements: z
    .array(brainVisualElementSchema)
    .max(24)
    .default([])
    .describe('Key remaining visible interactive and structural elements with coordinates in 0..1000.'),
});

export const brainVisualContextSchema = z.object({
  url: z.string(),
  title: z.string(),
  targetDescription: z.string(),
  visualContext: z.string(),
  elements: z.array(brainVisualElementSchema),
  timestamp: z.number(),
});

export const brainBodySchema = z.object({
  ready: z.boolean().default(false),
  isSuspended: z.boolean().default(true),
  language: z.string().default(BRAIN_DEFAULT_LANGUAGE),
  llmSessionReady: z.boolean().default(false),
  llmMode: z.enum(['idle', 'turn_plan', 'visual_event']).default('idle'),
  toolsByName: z.record(z.string(), publishedToolDescriptorSchema).default({}),
  navigationSession: navigationSessionDataSchema.nullable().default(null),
  recentDialogs: z.array(brainDialogEntrySchema).default([]),
  activeTurn: brainTurnPayloadSchema.nullable().default(null),
  pendingTurnQueue: z.array(brainTurnPayloadSchema).default([]),
  taskPhase: z.enum(['idle', 'planning', 'executing', 'validating']).default('idle'),
  taskAim: brainTaskAimSchema.nullable().default(null),
  taskLimits: brainTaskLimitsSchema.nullable().default(null),
  activeGoal: brainActiveGoalSchema.nullable().default(null),
  pausedGoal: brainActiveGoalSchema.nullable().default(null),
  activePersistentStepIds: z.array(z.string()).default([]),
  lastStepResult: brainStepResultSummarySchema.nullable().default(null),
  lastRequirements: z.record(z.string(), z.unknown()).nullable().default(null),
  learnedMemories: z.string().default(''),
  recalledMemoryIds: z.array(z.string()).default([]),
  activeVisualFrame: frameWindowFrameReadySchema.nullable().default(null),
  queuedVisualFrame: frameWindowFrameReadySchema.nullable().default(null),
  lastVisualContext: brainVisualContextSchema.nullable().default(null),
  pendingLlmCommand: brainSignalCommandSchema.nullable().default(null),
  pendingTaskPlannerCommand: brainSignalCommandSchema.nullable().default(null),
  pendingToolCommand: brainSignalCommandSchema.nullable().default(null),
  pendingFrameWindowCommand: brainSignalCommandSchema.nullable().default(null),
  pendingCompletedResult: brainCompletedResultSchema.nullable().default(null),
  pendingPageChangedResult: navigationPageChangedResultSchema.nullable().default(null),
  pendingSessionUpdatedResult: navigationSessionUpdatedResultSchema.nullable().default(null),
  pendingSyncUpdatedResult: brainSyncUpdatedResultSchema.nullable().default(null),
  pendingCancelledResult: brainCancelledResultSchema.nullable().default(null),
  pendingFailedResult: brainFailedResultSchema.nullable().default(null),
  activeActionHash: z.string().nullable().default(null),
  activeActionHashExpiresAt: z.number().nullable().default(null),
  securityDroppedCalls: z.number().default(0),
});
