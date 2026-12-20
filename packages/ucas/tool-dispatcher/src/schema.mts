import { z } from 'zod';
import { pageEventSchema } from '@nhiko/capability-interaction-page/schema';
import { taskStepResultSchema } from '@nhiko/capability-task-planner/schema';
import {
  navigationCancelPayloadSchema,
  navigationExecutePayloadSchema,
  navigationPageChangedResultSchema,
  navigationSessionDataSchema,
  navigationSessionUpdatedResultSchema,
} from '@nhiko/uca-navigation/schema';
import { TOOL_DISPATCHER_PERMISSION_CATEGORIES } from './constants.mjs';

export const publishedToolDescriptorSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  inputSchema: z.record(z.string(), z.unknown()),
  domain: z.enum(['navigation', 'user-data', 'interaction-page', 'side-panel']).optional(),
  executor: z.enum(['navigation', 'dispatcher', 'communication']).optional(),
  resource: z.enum(['page', 'user-data', 'side-panel']).optional(),
  readOnly: z.boolean().optional(),
  persistOnCancel: z.boolean().optional(),
  dedupeInPlan: z.boolean().optional(),
  requiresConfirmation: z.boolean().optional(),
  requiresConfirmationArg: z.string().optional(),
  scopes: z.array(z.string()).optional(),
  priority: z.number().optional(),
});

export const domainToolsCatalogSchema = z.object({
  domain: z.enum(['navigation', 'user-data', 'interaction-page', 'side-panel']),
  executor: z.enum(['navigation', 'dispatcher', 'communication']).optional(),
  resource: z.enum(['page', 'user-data', 'side-panel']).optional(),
  tools: z.array(publishedToolDescriptorSchema),
});

export const toolDispatcherActionSchema = z.object({
  tool: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
  aim: z.string().optional(),
});

export const toolDispatcherDispatchTaskPayloadSchema = z.object({
  taskId: z.string().min(1),
  goal: z.string(),
  stepAim: z.string().optional(),
  language: z.string().optional(),
  actionHash: z.string().optional(),
  actions: z.array(toolDispatcherActionSchema),
});

export const toolDispatcherEnqueueToolPayloadSchema = z.object({
  taskId: z.string().min(1),
  goal: z.string(),
  stepAim: z.string().optional(),
  language: z.string().optional(),
  actionHash: z.string().optional(),
  tool: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
});

export const toolDispatcherSealTaskPayloadSchema = z.object({
  taskId: z.string().min(1),
  goal: z.string().optional(),
});

export const toolDispatcherConfirmationDecisionPayloadSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  approved: z.boolean(),
  rememberForSite: z.boolean().optional(),
  source: z.enum(['pip', 'voice']).optional(),
  reason: z.string().optional(),
  timestamp: z.number().optional(),
});

export const toolDispatcherCancelPayloadSchema = z
  .object({
    reason: z.string().optional(),
    keepPersistent: z.boolean().optional(),
  })
  .optional();

export const toolDispatcherRefreshToolsPayloadSchema = z
  .object({
    timestamp: z.number().optional(),
  })
  .optional();

export const toolDispatcherCaptureVisiblePayloadSchema = z.object({
  callId: z.string().min(1),
});

export const toolDispatcherToolsUpdatedSchema = z.object({
  domainTools: z.record(z.string(), z.array(publishedToolDescriptorSchema)),
  toolsByName: z.record(z.string(), publishedToolDescriptorSchema),
  timestamp: z.number(),
});

export const toolDispatcherPermissionCategorySchema = z.enum(
  TOOL_DISPATCHER_PERMISSION_CATEGORIES,
);

export const toolDispatcherSitePermissionGrantSchema = z.object({
  granted: z.boolean(),
  grantedAt: z.number(),
});

export const toolDispatcherSitePermissionsMapSchema = z.record(
  z.string(),
  z.record(z.string(), toolDispatcherSitePermissionGrantSchema),
);

export const toolDispatcherStepConfirmMetaSchema = z.object({
  category: toolDispatcherPermissionCategorySchema,
  origin: z.string().optional(),
  rememberable: z.boolean(),
});

export const toolDispatcherStorageReadSchema = z.object({
  key: z.string().min(1),
  timestamp: z.number(),
});

export const toolDispatcherStorageWriteSchema = z.object({
  key: z.string().min(1),
  value: toolDispatcherSitePermissionsMapSchema,
  timestamp: z.number(),
});

export const toolDispatcherConfirmationRequiredSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  title: z.string().min(1),
  summary: z.string(),
  summaries: z.array(z.string()).optional(),
  voiceCommand: z.string().min(1),
  category: toolDispatcherPermissionCategorySchema.optional(),
  origin: z.string().optional(),
  rememberable: z.boolean().optional(),
  rememberVoiceCommand: z.string().optional(),
  expiresAt: z.number(),
  timestamp: z.number(),
});

export const toolDispatcherConfirmationResolvedSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  status: z.enum(['approved', 'rejected', 'expired', 'cancelled']),
  reason: z.string().optional(),
  timestamp: z.number(),
});

export const toolDispatcherStepResultSummarySchema = z.object({
  tool: z.string(),
  args: z.record(z.string(), z.unknown()),
  result: z.record(z.string(), z.unknown()),
  summary: z.string(),
  isReadAnalysis: z.boolean(),
  isNavigationAction: z.boolean(),
});

export const toolDispatcherTaskCompletedSchema = z.object({
  taskId: z.string().min(1),
  goal: z.string(),
  status: z.enum(['completed', 'short_circuited', 'failed', 'empty']),
  results: z.array(taskStepResultSchema),
  lastStepResult: toolDispatcherStepResultSummarySchema.nullable().optional(),
  isPureNonVisualData: z.boolean(),
  primaryDomain: z.string().optional(),
  timestamp: z.number(),
});

export const toolDispatcherTaskCancelledSchema = z.object({
  taskId: z.string(),
  reason: z.string().optional(),
  retainedStepsCount: z.number().int().nonnegative(),
  timestamp: z.number(),
});

export const toolDispatcherSignalCommandSchema = z.object({
  signal: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
});

export const toolDispatcherVisualCapturedSchema = z.object({
  callId: z.string(),
  imageDataUrl: z.string(),
  url: z.string().optional(),
  title: z.string().optional(),
  viewportMap: z.unknown().optional(),
  pageControls: z.unknown().optional(),
  outline: z.unknown().optional(),
  timestamp: z.number(),
});

export const toolDispatcherCapturedVisualSlotSchema = z.object({
  callId: z.string(),
  imageDataUrl: z.string(),
  url: z.string().optional(),
  title: z.string().optional(),
  tabId: z.number().optional(),
  timestamp: z.number(),
});

export const toolDispatcherInspectViewportPayloadSchema = z.object({
  requestId: z.string(),
  tabId: z.number().optional(),
  timestamp: z.number().optional(),
});

export const toolDispatcherVisualCaptureFailedSchema = z.object({
  callId: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const toolDispatcherConfirmationResponseSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  approved: z.boolean(),
  rememberForSite: z.boolean().optional(),
  reason: z.string().optional(),
});

export const toolDispatcherUserDataEventSchema = z.object({
  eventId: z.string().min(1),
  collection: z.string().min(1),
  action: z.enum(['saved', 'deleted', 'changed']),
  origin: z.enum(['assisted', 'user']),
  summary: z.string(),
  timestamp: z.number(),
});

export const toolDispatcherFailedSchema = z.object({
  requestId: z.string().optional(),
  tool: z.string().optional(),
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const toolDispatcherStorageCallSchema = z.object({
  taskId: z.string(),
  callId: z.string().min(1),
  stepId: z.string().min(1),
  domain: z.enum(['user-data', 'interaction-page', 'side-panel']),
  event: z.string().min(1),
  tool: z.string().min(1),
  args: z.record(z.string(), z.unknown()),
  timestamp: z.number(),
});

export const toolResultEnvelopeSchema = z.object({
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

export const toolDispatcherBodySchema = z.object({
  ready: z.boolean().default(false),
  domainTools: z.record(z.string(), z.array(publishedToolDescriptorSchema)).default({}),
  toolsByName: z.record(z.string(), publishedToolDescriptorSchema).default({}),
  navigationSession: navigationSessionDataSchema.nullable().default(null),
  awaitingSearchOriginCapture: z.boolean().optional(),
  knownSearchEngineOrigins: z.array(z.string()).optional(),
  sitePermissions: toolDispatcherSitePermissionsMapSchema.default({}),
  pendingStepConfirmMeta: z.record(z.string(), toolDispatcherStepConfirmMetaSchema).default({}),
  activeTaskId: z.string().nullable().default(null),
  activeLanguage: z.string().default('es'),
  activeActionHash: z.string().nullable().default(null),
  activeGoalText: z.string().nullable().default(null),
  activeStepAim: z.string().nullable().default(null),
  activeStepCounter: z.number().int().nonnegative().default(0),
  activeSeenIdempotentKeys: z.array(z.string()).default([]),
  lastStepResult: toolDispatcherStepResultSummarySchema.nullable().default(null),
  activeConfirmation: toolDispatcherConfirmationRequiredSchema.nullable().default(null),
  activeNavigationStep: z
    .object({
      taskId: z.string(),
      stepId: z.string(),
      tool: z.string(),
      args: z.record(z.string(), z.unknown()),
    })
    .nullable()
    .default(null),
  activeVisualCaptureCallId: z.string().nullable().default(null),
  activeStorageCall: toolDispatcherStorageCallSchema.nullable().default(null),
  pendingStorageQueue: z.array(toolDispatcherStorageCallSchema).default([]),
  cancelledCallIds: z.array(z.string()).default([]),
  pendingToolsFetch: z
    .object({
      events: z.array(z.string()),
      timestamp: z.number(),
    })
    .nullable()
    .default(null),
  pendingSitePermissionsRead: toolDispatcherStorageReadSchema.nullable().default(null),
  pendingSitePermissionsWrite: toolDispatcherStorageWriteSchema.nullable().default(null),
  pendingStorageDispatch: z
    .object({
      event: z.string(),
      value: z.record(z.string(), z.unknown()),
    })
    .nullable()
    .default(null),
  pendingNavigationExecute: navigationExecutePayloadSchema.nullable().default(null),
  pendingNavigationCancel: navigationCancelPayloadSchema.nullable().default(null),
  pendingTaskPlannerCommand: toolDispatcherSignalCommandSchema.nullable().default(null),
  pendingToolsUpdated: toolDispatcherToolsUpdatedSchema.nullable().default(null),
  pendingTaskCompleted: toolDispatcherTaskCompletedSchema.nullable().default(null),
  pendingTaskCancelled: toolDispatcherTaskCancelledSchema.nullable().default(null),
  pendingConfirmationRequired: toolDispatcherConfirmationRequiredSchema.nullable().default(null),
  pendingConfirmationResolved: toolDispatcherConfirmationResolvedSchema.nullable().default(null),
  pendingCapturedVisual: toolDispatcherCapturedVisualSlotSchema.nullable().default(null),
  pendingInspectViewport: toolDispatcherInspectViewportPayloadSchema.nullable().default(null),
  pendingVisualCaptured: toolDispatcherVisualCapturedSchema.nullable().default(null),
  pendingVisualCaptureFailed: toolDispatcherVisualCaptureFailedSchema.nullable().default(null),
  pendingPageChanged: navigationPageChangedResultSchema.nullable().default(null),
  pendingPageEvent: pageEventSchema.nullable().default(null),
  pendingSessionUpdated: navigationSessionUpdatedResultSchema.nullable().default(null),
  pendingFailed: toolDispatcherFailedSchema.nullable().default(null),
});
