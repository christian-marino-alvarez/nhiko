import { z } from 'zod';
import { pageMapSchema } from '@nhiko/capability-interaction-page/schema';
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
  taskPlannerRecordResultPayloadSchema,
} from '@nhiko/capability-task-planner/schema';
import {
  navigationCancelPayloadSchema,
  navigationCancelledResultSchema,
  navigationExecutePayloadSchema,
  navigationPageActionItemSchema,
  navigationPageChangedResultSchema,
  navigationPageInterpretationSchema,
  navigationRecordInterpretationPayloadSchema,
  navigationSessionSchema,
  navigationSessionUpdatedResultSchema,
  navigationSetSyncPayloadSchema,
  navigationSyncUpdatedResultSchema,
} from '@nhiko/uca-navigation/schema';
import {
  dispatcherCancelPayloadSchema,
  dispatcherExecutePayloadSchema,
} from '@nhiko/uca-dispatcher/schema';
import {
  BRAIN_DEFAULT_LANGUAGE,
  BRAIN_INPUT_DESCRIPTIONS,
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
  recentDialogs: z.array(brainDialogEntrySchema).optional(),
  timestamp: z.number(),
});

export const brainCancelPayloadSchema = z
  .object({
    reason: z.string().optional(),
    preservePersistence: z.boolean().optional(),
  })
  .optional();

export const brainSetSyncPayloadSchema = navigationSetSyncPayloadSchema;

export const brainGetSessionPayloadSchema = z
  .object({
    requestId: z.string().optional(),
  })
  .optional();

export const brainActionSchema = z.object({
  tool: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
});

export const brainPublishedToolScopeSchema = z.enum([
  'initial',
  'active',
  'serp',
  'followup_nav',
  'followup_portal',
]);

export const brainPublishedToolSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  inputSchema: z.record(z.string(), z.unknown()),
  domain: z.enum(['navigation', 'user-data', 'interaction-page', 'side-panel']),
  executor: z.enum(['navigation', 'dispatcher']),
  resource: z.enum(['page', 'user-data', 'side-panel']),
  readOnly: z.boolean(),
  persistOnCancel: z.boolean(),
  scopes: z.array(brainPublishedToolScopeSchema),
  priority: z.number().optional(),
});

export const brainDomainToolsCatalogSchema = z.object({
  domain: z.enum(['navigation', 'user-data', 'interaction-page', 'side-panel']),
  executor: z.enum(['navigation', 'dispatcher']),
  resource: z.enum(['page', 'user-data', 'side-panel']),
  tools: z.array(brainPublishedToolSchema),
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
    spoken: z.string().describe(BRAIN_RESPONSE_PROMPTS.ANALYSIS_SPOKEN_DESC),
    facts: z.string().describe(BRAIN_RESPONSE_PROMPTS.ANALYSIS_FACTS_DESC),
    actions: z
      .array(navigationPageActionItemSchema)
      .optional()
      .describe(BRAIN_RESPONSE_PROMPTS.ANALYSIS_ACTIONS_DESC),
  })
  .describe(BRAIN_RESPONSE_PROMPTS.ANALYSIS_RESPONSE_DESC);

export const brainPlanResponseSchema = z
  .object({
    actions: z
      .array(
        z.object({
          tool: z.string().describe(BRAIN_RESPONSE_PROMPTS.ACTION_TOOL_DESC),
          args: z
            .record(z.string(), z.unknown())
            .describe(BRAIN_RESPONSE_PROMPTS.ACTION_ARGS_DESC),
        }),
      )
      .describe(BRAIN_RESPONSE_PROMPTS.ACTIONS_DESC),
  })
  .describe(BRAIN_RESPONSE_PROMPTS.PLAN_RESPONSE_DESC);

export const brainInputSchema = z
  .object({
    hasNavigated: z.boolean().describe(BRAIN_INPUT_DESCRIPTIONS.HAS_NAVIGATED),
    browserState: z
      .record(z.string(), z.unknown())
      .optional()
      .describe(BRAIN_INPUT_DESCRIPTIONS.BROWSER_STATE),
    requirements: z
      .record(z.string(), z.unknown())
      .optional()
      .describe(BRAIN_INPUT_DESCRIPTIONS.REQUIREMENTS),
    navigationSession: z
      .record(z.string(), z.unknown())
      .optional()
      .describe(BRAIN_INPUT_DESCRIPTIONS.NAVIGATION_SESSION),
    activePageTitle: z.string().optional().describe(BRAIN_INPUT_DESCRIPTIONS.ACTIVE_PAGE_TITLE),
    pageMap: z
      .record(z.string(), z.unknown())
      .optional()
      .describe(BRAIN_INPUT_DESCRIPTIONS.PAGE_MAP),
    pageInterpretation: z
      .record(z.string(), z.unknown())
      .optional()
      .describe(BRAIN_INPUT_DESCRIPTIONS.PAGE_INTERPRETATION),
    recentDialogs: z
      .array(brainDialogEntrySchema)
      .optional()
      .describe(BRAIN_INPUT_DESCRIPTIONS.RECENT_DIALOGS),
    previousAssistantQuestion: z
      .string()
      .optional()
      .describe(BRAIN_INPUT_DESCRIPTIONS.PREVIOUS_ASSISTANT_QUESTION),
    userMessage: z.string().describe(BRAIN_INPUT_DESCRIPTIONS.USER_MESSAGE),
    assistantSpeech: z.string().optional().describe(BRAIN_INPUT_DESCRIPTIONS.ASSISTANT_SPEECH),
  })
  .describe(BRAIN_INPUT_DESCRIPTIONS.SCHEMA_DESCRIPTION);

export const brainAnalysisContextSchema = z.object({
  purpose: z.string(),
  tool: z.string(),
  requestId: z.string().optional(),
  language: z.string(),
  useReasoningModel: z.boolean().default(false),
  pageTitle: z.string().optional(),
  controls: z
    .object({
      filters: z.array(z.string()).optional(),
      links: z.array(z.string()).optional(),
    })
    .optional(),
  rawResult: z.record(z.string(), z.unknown()),
});

export const brainBodySchema = z.object({
  language: z.string().default(BRAIN_DEFAULT_LANGUAGE),
  llmSessionReady: z.boolean().default(false),
  autoSummarizeEnabled: z.boolean().default(false),
  exploreNavigated: z.boolean().default(false),
  llmMode: z
    .enum(['idle', 'turn_plan', 'turn_plan_followup', 'page_summary', 'tool_analysis', 'reasoning'])
    .default('idle'),
  cancelledTurnPersistenceOnly: z.boolean().default(false),
  turnPlanFollowupDone: z.boolean().default(false),
  domainTools: z.record(z.string(), z.array(brainPublishedToolSchema)).default({}),
  toolsFetchEventId: z.number().default(0),
  latestRequirements: z.record(z.string(), z.unknown()).nullable().default(null),
  lastAssistantSpeech: z.string().nullable().default(null),
  lastUserMessage: z.string().nullable().default(null),
  recentDialogs: z.array(brainDialogEntrySchema).default([]),
  navigationSession: navigationSessionSchema.nullable().default(null),
  pageMap: pageMapSchema.nullable().default(null),
  latestPageScreenshotDataUrl: z.string().nullable().default(null),
  pendingAutoPageMap: pageMapSchema.nullable().default(null),
  lastAutoSummarizedPageKey: z.string().nullable().default(null),
  recentAutoSummarizedPageKeys: z.array(z.string()).default([]),
  lastPageClickAt: z.number().nullable().default(null),
  lastPageClickLabel: z.string().nullable().default(null),
  activeTurn: brainTurnPayloadSchema.nullable().default(null),
  pendingTurnQueue: z.array(brainTurnPayloadSchema).default([]),
  taskPhase: z
    .enum(['idle', 'hydrating_context', 'planning', 'executing', 'interpreting'])
    .default('idle'),
  pendingTaskGoal: z.string().nullable().default(null),
  lastSaveRequirementsTurnId: z.string().nullable().default(null),
  activeAction: brainActionSchema.nullable().default(null),
  activeDispatcherStepId: z.string().nullable().default(null),
  activeNavigationStepId: z.string().nullable().default(null),
  pendingTaskContextAnalyzePayload: taskContextAnalyzePayloadSchema.nullable().default(null),
  taskContextAnalyzeEventId: z.number().default(0),
  pendingTaskContextProvidePayload: taskContextProvidePayloadSchema.nullable().default(null),
  taskContextProvideEventId: z.number().default(0),
  taskContextResetEventId: z.number().default(0),
  pendingTaskPlannerCommitPayload: taskPlannerCommitPayloadSchema.nullable().default(null),
  taskPlannerCommitEventId: z.number().default(0),
  pendingTaskPlannerRecordResultPayload: taskPlannerRecordResultPayloadSchema.nullable().default(null),
  taskPlannerRecordResultEventId: z.number().default(0),
  pendingTaskPlannerCancelPayload: taskPlannerCancelPayloadSchema.nullable().default(null),
  taskPlannerCancelEventId: z.number().default(0),
  pendingTaskInterpreterEvaluatePayload: taskInterpreterEvaluatePayloadSchema.nullable().default(null),
  taskInterpreterEvaluateEventId: z.number().default(0),
  pendingTaskInterpreterParsePayload: taskInterpreterParsePayloadSchema.nullable().default(null),
  taskInterpreterParseEventId: z.number().default(0),
  pendingAnalysisContext: brainAnalysisContextSchema.nullable().default(null),
  pendingLlmInferPayload: z.record(z.string(), z.unknown()).nullable().default(null),
  llmConfigureEventId: z.number().default(0),
  llmInferEventId: z.number().default(0),
  llmCancelEventId: z.number().default(0),
  pendingDispatcherExecutePayload: dispatcherExecutePayloadSchema.nullable().default(null),
  dispatcherExecuteEventId: z.number().default(0),
  pendingDispatcherCancelPayload: dispatcherCancelPayloadSchema.nullable().default(null),
  dispatcherCancelEventId: z.number().default(0),
  pendingNavigationExecutePayload: navigationExecutePayloadSchema.nullable().default(null),
  navigationExecuteEventId: z.number().default(0),
  pendingNavigationCancelPayload: navigationCancelPayloadSchema.nullable().default(null),
  navigationCancelEventId: z.number().default(0),
  pendingNavigationSetSyncPayload: navigationSetSyncPayloadSchema.nullable().default(null),
  navigationSetSyncEventId: z.number().default(0),
  navigationGetSessionEventId: z.number().default(0),
  pendingNavigationRecordInterpretationPayload:
    navigationRecordInterpretationPayloadSchema.nullable().default(null),
  navigationRecordInterpretationEventId: z.number().default(0),
  pendingCompletedResult: brainCompletedResultSchema.nullable().default(null),
  completedEventId: z.number().default(0),
  pendingPageChangedResult: navigationPageChangedResultSchema.nullable().default(null),
  pageChangedEventId: z.number().default(0),
  pendingSessionUpdatedResult: navigationSessionUpdatedResultSchema.nullable().default(null),
  sessionUpdatedEventId: z.number().default(0),
  pendingSyncUpdatedResult: navigationSyncUpdatedResultSchema.nullable().default(null),
  syncUpdatedEventId: z.number().default(0),
  pendingCancelledResult: navigationCancelledResultSchema.nullable().default(null),
  cancelledEventId: z.number().default(0),
  pendingFailedResult: brainFailedResultSchema.nullable().default(null),
  failedEventId: z.number().default(0),
});
