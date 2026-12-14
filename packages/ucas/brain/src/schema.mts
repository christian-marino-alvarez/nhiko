import { z } from 'zod';
import { frameWindowFrameReadySchema } from '@nhiko/capability-frame-window/schema';
import {
  pageControlsSchema,
  pageOutlineSchema,
  pageViewportMapSchema,
} from '@nhiko/capability-interaction-page/schema';
import {
  navigationCancelledResultSchema,
  navigationPageChangedResultSchema,
  navigationSessionDataSchema,
  navigationSessionUpdatedResultSchema,
} from '@nhiko/uca-navigation/schema';
import { publishedToolDescriptorSchema } from '@nhiko/uca-tool-dispatcher/schema';
import {
  BRAIN_AIM_TRACE_STAGES,
  BRAIN_DEFAULT_LANGUAGE,
  BRAIN_MAX_FLOW_STEPS,
  BRAIN_MAX_GOAL_ATTEMPTS,
} from './constants.mjs';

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
  userProfile: z.record(z.string(), z.unknown()).optional(),
  reasoning: z.boolean().optional(),
  aim: brainTaskAimSchema.optional(),
  limits: brainTaskLimitsSchema.optional(),
  recentDialogs: z.array(brainDialogEntrySchema).optional(),
  actionHash: z.string().min(1).optional(),
  actionHashExpiresAt: z.number().optional(),
  learnedMemories: z.string().optional(),
  timestamp: z.number(),
});

export const brainCancelPayloadSchema = z
  .object({
    reason: z.string().optional(),
    preservePersistence: z.boolean().optional(),
    pauseFlow: z.boolean().optional(),
  })
  .optional();

export const brainResumePayloadSchema = z
  .object({
    reason: z.string().optional(),
    timestamp: z.number().optional(),
  })
  .optional();

export const brainMemorySyncedPayloadSchema = z.object({
  tier2Formatted: z.string().optional(),
  tier3Formatted: z.string().optional(),
  timestamp: z.number().optional(),
});

export const brainActionSchema = z.object({
  tool: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
  aim: z.string().min(1).optional(),
});

export const brainActiveGoalSchema = z.object({
  turnId: z.string().min(1),
  goal: z.string().min(1),
  stepAim: z.string().optional(),
  context: z.string().optional(),
  language: z.string(),
  rootActionHash: z.string().min(1),
  actionHash: z.string().min(1),
  expiresAt: z.number(),
  attempt: z.number().int().positive(),
  maxAttempts: z.number().int().positive(),
  lastActionsSummary: z.string(),
  awaitingValidation: z.boolean(),
  visualFindings: z.array(z.string()).max(BRAIN_MAX_GOAL_ATTEMPTS).optional(),
});

export const brainPreemptedGoalSchema = z.object({
  aim: z.string(),
  rootActionHash: z.string(),
  attempts: z.number().int().nonnegative(),
  maxAttempts: z.number().int().positive(),
  hostname: z.string().optional(),
});

export const brainCancelledResultSchema = navigationCancelledResultSchema.extend({
  pausedGoal: z.string().optional(),
  preemptedGoal: brainPreemptedGoalSchema.optional(),
});

export const brainPlannedActionItemSchema = z.object({
  tool: z.string().min(1),
  argsJson: z
    .string()
    .default('{}')
    .describe('Valid JSON object string of arguments matching AuthorizedTOOLS schema for this tool.'),
  aim: z
    .string()
    .min(1)
    .optional()
    .describe('Concrete sub-aim for this specific step in sessionLanguage.'),
});

export const brainPlanStreamResponseSchema = z.object({
  actions: z.array(brainPlannedActionItemSchema).max(BRAIN_MAX_FLOW_STEPS).default([]),
});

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
  rootActionHash: z.string().optional(),
  aim: z.string().optional(),
  attempts: z.number().int().positive().optional(),
  maxAttempts: z.number().int().positive().optional(),
  timestamp: z.number(),
});

export const brainActionWaitingResultSchema = z.object({
  turnId: z.string().min(1),
  actionHash: z.string().min(1),
  aim: z.string().min(1),
  windowIndex: z.number().int().min(2),
  tabId: z.number().int().positive().optional(),
  timestamp: z.number(),
});

export const brainActionProgressResultSchema = z.object({
  turnId: z.string().min(1),
  rootActionHash: z.string().min(1),
  actionHash: z.string().min(1),
  aim: z.string().min(1),
  stepAim: z.string().optional(),
  observedSummary: z.string().min(1),
  nextStepAim: z.string().optional(),
  attempt: z.number().int().positive(),
  maxAttempts: z.number().int().positive(),
  timestamp: z.number(),
});

export const brainActionPendingResultSchema = z.object({
  turnId: z.string().min(1),
  rootActionHash: z.string().optional(),
  actionHash: z.string().min(1),
  aim: z.string().min(1),
  tabId: z.number().int().nonnegative().optional(),
  reason: z.string().optional(),
  timestamp: z.number(),
});

export const brainAimTraceEventSchema = z.object({
  rootActionHash: z.string().min(1),
  actionHash: z.string().min(1),
  aim: z.string().min(1),
  stepAim: z.string().optional(),
  stage: z.enum(BRAIN_AIM_TRACE_STAGES),
  attempt: z.number().int().positive(),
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

export const brainPrePlanCaptureSchema = z.object({
  callId: z.string(),
});

export const brainTaskPhaseSchema = z.enum([
  'idle',
  'planning',
  'executing',
  'awaiting_confirmation',
  'validating',
]);

export const brainConfirmationRequiredSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  title: z.string().min(1),
  summary: z.string(),
  summaries: z.array(z.string()).optional(),
  category: z
    .enum(['site_access', 'page_interaction', 'filters', 'form_fill', 'form_submit'])
    .optional(),
  origin: z.string().optional(),
  rememberable: z.boolean().optional(),
  voiceCommand: z.string().min(1),
  rememberVoiceCommand: z.string().optional(),
  expiresAt: z.number(),
  timestamp: z.number(),
});

export const brainConfirmationResolvedSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  status: z.enum(['approved', 'rejected', 'expired', 'cancelled']),
  reason: z.string().optional(),
  timestamp: z.number(),
});

export const brainConfirmationResponseSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  approved: z.boolean(),
  rememberForSite: z.boolean().optional(),
  source: z.enum(['pip', 'voice']).optional(),
  reason: z.string().optional(),
  timestamp: z.number().optional(),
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
  aim: z
    .string()
    .min(1)
    .optional()
    .describe('Concrete sub-aim for this specific step in sessionLanguage, subordinate to activeAim.'),
});

export const brainVisualEventResponseSchema = z.object({
  targetDescription: z
    .string()
    .describe('Concise description of triggered target in sessionLanguage.'),
  visualContext: z
    .string()
    .describe(
      'Concrete visible facts answering activeAim (or screen summary) in sessionLanguage.',
    ),
  goalStatus: z
    .enum(['none', 'achieved', 'in_progress', 'blocked'])
    .default('none')
    .describe('Goal status: achieved, in_progress, blocked, or none when passive.'),
  nextActions: z
    .array(brainVisualNextActionSchema)
    .max(BRAIN_MAX_FLOW_STEPS)
    .default([])
    .describe('Corrective actions from AuthorizedTOOLS only when goalStatus is "in_progress".'),
  elements: z
    .array(brainVisualElementSchema)
    .max(24)
    .default([])
    .describe('Actionable unmapped visible elements with 0..1000 coords.'),
  observedControls: z
    .array(z.string().min(1))
    .max(16)
    .optional()
    .describe('Distinct visible controls or headings in sessionLanguage.'),
  verifiedAbsent: z
    .array(z.string().min(1))
    .max(8)
    .optional()
    .describe('Controls, filters, or facts verified absent in sessionLanguage.'),
  appliedFilters: z
    .array(z.string().min(1))
    .max(12)
    .optional()
    .describe('Active filters or sort order visible on page in sessionLanguage.'),
});

export const brainDomEventResponseSchema = brainVisualEventResponseSchema.omit({
  elements: true,
  observedControls: true,
});

export const brainPageMemoryBandSchema = z.object({
  scrollY: z.number().nonnegative(),
  summary: z.string().min(1),
  timestamp: z.number(),
});

export const brainPageMemoryEntrySchema = z.object({
  url: z.string().min(1),
  hostname: z.string().min(1),
  title: z.string().optional(),
  viewportObservations: z.array(brainPageMemoryBandSchema),
  observedControls: z.array(z.string()),
  verifiedAbsent: z.array(z.string()),
  appliedFilters: z.array(z.string()).optional(),
  visitContext: z.string().optional(),
  lastKnowledgeFingerprint: z.string().optional(),
  outline: pageOutlineSchema.optional(),
  viewportMap: pageViewportMapSchema.optional(),
  pageControls: pageControlsSchema.optional(),
  reachedTop: z.boolean(),
  reachedBottom: z.boolean(),
  updatedAt: z.number(),
});

export const brainPageKnowledgeEventSchema = z.object({
  url: z.string().min(1),
  canonicalUrl: z.string().min(1),
  memoryKey: z.string().min(1).optional(),
  hostname: z.string().min(1),
  title: z.string().optional(),
  visitContext: z.string().optional(),
  appliedFilters: z.array(z.string()).optional(),
  summary: z.string().min(1),
  observedControls: z.array(z.string()),
  verifiedAbsent: z.array(z.string()),
  reachedTop: z.boolean(),
  reachedBottom: z.boolean(),
  timestamp: z.number(),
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
  llmMode: z.enum(['idle', 'turn_plan', 'visual_event']).default('idle'),
  toolsByName: z.record(z.string(), publishedToolDescriptorSchema).default({}),
  navigationSession: navigationSessionDataSchema.nullable().default(null),
  recentDialogs: z.array(brainDialogEntrySchema).default([]),
  activeTurn: brainTurnPayloadSchema.nullable().default(null),
  pendingTurnQueue: z.array(brainTurnPayloadSchema).default([]),
  taskPhase: brainTaskPhaseSchema.default('idle'),
  taskAim: brainTaskAimSchema.nullable().default(null),
  taskLimits: brainTaskLimitsSchema.nullable().default(null),
  activeGoal: brainActiveGoalSchema.nullable().default(null),
  pausedGoal: brainActiveGoalSchema.nullable().default(null),
  pendingGoals: z.array(brainActiveGoalSchema).default([]),
  streamedToolCount: z.number().int().nonnegative().default(0),
  streamedActionsSummary: z.string().default(''),
  streamedIdempotentKeys: z.array(z.string()).default([]),
  turnSecurityDroppedCount: z.number().int().nonnegative().default(0),
  activeTaskHasPersistentTool: z.boolean().default(false),
  lastStepResult: brainStepResultSummarySchema.nullable().default(null),
  learnedMemories: z.string().default(''),
  activeVisualFrame: frameWindowFrameReadySchema.nullable().default(null),
  queuedVisualFrame: frameWindowFrameReadySchema.nullable().default(null),
  lastVisualContext: brainVisualContextSchema.nullable().default(null),
  pageMemoryByUrl: z.record(z.string(), brainPageMemoryEntrySchema).default({}),
  assistedTabIds: z.array(z.number().int().positive()).default([]),
  assistedHostnames: z.array(z.string()).default([]),
  activePrePlanCaptureCallId: z.string().nullable().default(null),
  pendingPrePlanCapture: brainPrePlanCaptureSchema.nullable().default(null),
  activeConfirmation: brainConfirmationRequiredSchema.nullable().default(null),
  pendingConfirmationRequired: brainConfirmationRequiredSchema.nullable().default(null),
  pendingConfirmationResolved: brainConfirmationResolvedSchema.nullable().default(null),
  pendingLlmCommand: brainSignalCommandSchema.nullable().default(null),
  pendingToolCommand: brainSignalCommandSchema.nullable().default(null),
  pendingFrameWindowCommand: brainSignalCommandSchema.nullable().default(null),
  pendingCompletedResult: brainCompletedResultSchema.nullable().default(null),
  pendingActionWaitingResult: brainActionWaitingResultSchema.nullable().default(null),
  pendingActionProgressResult: brainActionProgressResultSchema.nullable().default(null),
  pendingActionPendingResult: brainActionPendingResultSchema.nullable().default(null),
  pendingAimTraceEvent: brainAimTraceEventSchema.nullable().default(null),
  pendingPageKnowledgeEvent: brainPageKnowledgeEventSchema.nullable().default(null),
  pendingPageChangedResult: navigationPageChangedResultSchema.nullable().default(null),
  pendingSessionUpdatedResult: navigationSessionUpdatedResultSchema.nullable().default(null),
  pendingCancelledResult: brainCancelledResultSchema.nullable().default(null),
  pendingFailedResult: brainFailedResultSchema.nullable().default(null),
  activeActionHash: z.string().nullable().default(null),
  activeActionHashExpiresAt: z.number().nullable().default(null),
  securityDroppedCalls: z.number().default(0),
});
