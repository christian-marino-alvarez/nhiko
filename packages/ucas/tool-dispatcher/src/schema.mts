import { z } from 'zod';
import { interactionPageEventSchema } from '@nhiko/capability-interaction-page/schema';
import {
  navigationCancelPayloadSchema,
  navigationExecutePayloadSchema,
  navigationPageChangedResultSchema,
  navigationSessionDataSchema,
  navigationSessionUpdatedResultSchema,
  setSessionInputSchema,
} from '@nhiko/uca-navigation/schema';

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
  visualPaced: z.boolean().optional(),
  triggersVisualCapture: z.boolean().optional(),
  triggersAssistedPageLoad: z.boolean().optional(),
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

export const toolDispatcherStepSchema = z.object({
  callId: z.string().min(1),
  stepId: z.string().min(1),
  tool: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
});

export const toolDispatcherExecuteBatchPayloadSchema = z.object({
  taskId: z.string().min(1),
  steps: z.array(toolDispatcherStepSchema),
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

export const toolDispatcherObservePagePayloadSchema = z.object({
  tabId: z.number().int().positive().nullable().optional(),
});

export const toolDispatcherCaptureVisiblePayloadSchema = z.object({
  callId: z.string().min(1),
});

export const toolDispatcherReadPageTextPayloadSchema = z.object({
  callId: z.string().min(1),
  tabId: z.number().int().positive().nullable().optional(),
});

export const toolDispatcherGetSessionPayloadSchema = z
  .object({
    requestId: z.string().optional(),
  })
  .optional();

export const toolDispatcherPublishConfirmationPayloadSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  summary: z.string(),
  expiresAt: z.number(),
  timestamp: z.number(),
});

export const toolDispatcherToolsUpdatedSchema = z.object({
  domainTools: z.record(z.string(), z.array(publishedToolDescriptorSchema)),
  toolsByName: z.record(z.string(), publishedToolDescriptorSchema),
  timestamp: z.number(),
});

export const toolDispatcherStepCompletedSchema = z.object({
  taskId: z.string(),
  callId: z.string(),
  stepId: z.string(),
  tool: z.string(),
  domain: z.string(),
  args: z.record(z.string(), z.unknown()),
  ok: z.boolean(),
  summary: z.string(),
  data: z.record(z.string(), z.unknown()),
  readOnly: z.boolean(),
  isNavigationAction: z.boolean(),
  triggersVisualCapture: z.boolean(),
  triggersAssistedPageLoad: z.boolean(),
  session: navigationSessionDataSchema.optional(),
  timestamp: z.number(),
});

export const toolDispatcherVisualCapturedSchema = z.object({
  callId: z.string(),
  imageDataUrl: z.string(),
  url: z.string().optional(),
  title: z.string().optional(),
  timestamp: z.number(),
});

export const toolDispatcherVisualCaptureFailedSchema = z.object({
  callId: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const toolDispatcherPageTextReadSchema = z.object({
  callId: z.string(),
  ok: z.boolean(),
  text: z.string(),
  summary: z.string(),
  timestamp: z.number(),
});

export const toolDispatcherConfirmationResponseSchema = z.object({
  taskId: z.string().min(1),
  confirmationId: z.string().min(1),
  approved: z.boolean(),
  reason: z.string().optional(),
});

export const toolDispatcherFailedSchema = z.object({
  requestId: z.string().optional(),
  tool: z.string().optional(),
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const toolDispatcherStorageCallSchema = z.object({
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
  activeTaskId: z.string().nullable().default(null),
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
  activePageTextReadCallId: z.string().nullable().default(null),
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
  pendingStorageDispatch: z
    .object({
      event: z.string(),
      value: z.record(z.string(), z.unknown()),
    })
    .nullable()
    .default(null),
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
  pendingToolsUpdated: toolDispatcherToolsUpdatedSchema.nullable().default(null),
  pendingStepCompleted: toolDispatcherStepCompletedSchema.nullable().default(null),
  pendingVisualCaptured: toolDispatcherVisualCapturedSchema.nullable().default(null),
  pendingVisualCaptureFailed: toolDispatcherVisualCaptureFailedSchema.nullable().default(null),
  pendingPageTextRead: toolDispatcherPageTextReadSchema.nullable().default(null),
  pendingPageChanged: navigationPageChangedResultSchema.nullable().default(null),
  pendingSessionUpdated: navigationSessionUpdatedResultSchema.nullable().default(null),
  pendingPageEvent: interactionPageEventSchema.nullable().default(null),
  pendingConfirmationResponse: toolDispatcherConfirmationResponseSchema.nullable().default(null),
  pendingFailed: toolDispatcherFailedSchema.nullable().default(null),
});
