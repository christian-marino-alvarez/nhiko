import type { z } from 'zod';
import type {
  domainToolsCatalogSchema,
  publishedToolDescriptorSchema,
  toolDispatcherActionSchema,
  toolDispatcherBodySchema,
  toolDispatcherCancelPayloadSchema,
  toolDispatcherCaptureVisiblePayloadSchema,
  toolDispatcherCapturedVisualSlotSchema,
  toolDispatcherConfirmationDecisionPayloadSchema,
  toolDispatcherConfirmationRequiredSchema,
  toolDispatcherConfirmationResolvedSchema,
  toolDispatcherConfirmationResponseSchema,
  toolDispatcherDispatchTaskPayloadSchema,
  toolDispatcherEnqueueToolPayloadSchema,
  toolDispatcherFailedSchema,
  toolDispatcherInspectViewportPayloadSchema,
  toolDispatcherPermissionCategorySchema,
  toolDispatcherRefreshToolsPayloadSchema,
  toolDispatcherSealTaskPayloadSchema,
  toolDispatcherSignalCommandSchema,
  toolDispatcherSitePermissionGrantSchema,
  toolDispatcherSitePermissionsMapSchema,
  toolDispatcherStepConfirmMetaSchema,
  toolDispatcherStepResultSummarySchema,
  toolDispatcherStorageCallSchema,
  toolDispatcherStorageReadSchema,
  toolDispatcherStorageWriteSchema,
  toolDispatcherTaskCancelledSchema,
  toolDispatcherTaskCompletedSchema,
  toolDispatcherToolsUpdatedSchema,
  toolDispatcherUserDataEventSchema,
  toolDispatcherVisualCaptureFailedSchema,
  toolDispatcherVisualCapturedSchema,
  toolResultEnvelopeSchema,
} from './schema.mjs';

export type PublishedToolDescriptor = z.infer<typeof publishedToolDescriptorSchema>;
export type DomainToolsCatalog = z.infer<typeof domainToolsCatalogSchema>;
export type ToolDispatcherAction = z.infer<typeof toolDispatcherActionSchema>;
export type ToolDispatcherDispatchTaskPayload = z.infer<
  typeof toolDispatcherDispatchTaskPayloadSchema
>;
export type ToolDispatcherEnqueueToolPayload = z.infer<
  typeof toolDispatcherEnqueueToolPayloadSchema
>;
export type ToolDispatcherSealTaskPayload = z.infer<typeof toolDispatcherSealTaskPayloadSchema>;
export type ToolDispatcherConfirmationDecisionPayload = z.infer<
  typeof toolDispatcherConfirmationDecisionPayloadSchema
>;
export type ToolDispatcherCancelPayload = z.infer<typeof toolDispatcherCancelPayloadSchema>;
export type ToolDispatcherRefreshToolsPayload = z.infer<
  typeof toolDispatcherRefreshToolsPayloadSchema
>;
export type ToolDispatcherCaptureVisiblePayload = z.infer<
  typeof toolDispatcherCaptureVisiblePayloadSchema
>;
export type ToolDispatcherPermissionCategory = z.infer<
  typeof toolDispatcherPermissionCategorySchema
>;
export type ToolDispatcherSitePermissionGrant = z.infer<
  typeof toolDispatcherSitePermissionGrantSchema
>;
export type ToolDispatcherSitePermissionsMap = z.infer<
  typeof toolDispatcherSitePermissionsMapSchema
>;
export type ToolDispatcherStepConfirmMeta = z.infer<typeof toolDispatcherStepConfirmMetaSchema>;
export type ToolDispatcherStorageRead = z.infer<typeof toolDispatcherStorageReadSchema>;
export type ToolDispatcherStorageWrite = z.infer<typeof toolDispatcherStorageWriteSchema>;
export type ToolDispatcherToolsUpdated = z.infer<typeof toolDispatcherToolsUpdatedSchema>;
export type ToolDispatcherConfirmationRequired = z.infer<
  typeof toolDispatcherConfirmationRequiredSchema
>;
export type ToolDispatcherConfirmationResolved = z.infer<
  typeof toolDispatcherConfirmationResolvedSchema
>;
export type ToolDispatcherStepResultSummary = z.infer<typeof toolDispatcherStepResultSummarySchema>;
export type ToolDispatcherTaskCompleted = z.infer<typeof toolDispatcherTaskCompletedSchema>;
export type ToolDispatcherTaskCancelled = z.infer<typeof toolDispatcherTaskCancelledSchema>;
export type ToolDispatcherSignalCommand = z.infer<typeof toolDispatcherSignalCommandSchema>;
export type ToolDispatcherVisualCaptured = z.infer<typeof toolDispatcherVisualCapturedSchema>;
export type ToolDispatcherCapturedVisualSlot = z.infer<
  typeof toolDispatcherCapturedVisualSlotSchema
>;
export type ToolDispatcherInspectViewportPayload = z.infer<
  typeof toolDispatcherInspectViewportPayloadSchema
>;
export type ToolDispatcherVisualCaptureFailed = z.infer<
  typeof toolDispatcherVisualCaptureFailedSchema
>;
export type ToolDispatcherConfirmationResponse = z.infer<
  typeof toolDispatcherConfirmationResponseSchema
>;
export type ToolDispatcherFailed = z.infer<typeof toolDispatcherFailedSchema>;
export type ToolDispatcherStorageCall = z.infer<typeof toolDispatcherStorageCallSchema>;
export type ToolDispatcherUserDataEvent = z.infer<typeof toolDispatcherUserDataEventSchema>;
export type { PageEvent } from '@nhiko/capability-interaction-page/types';
export type ToolResultEnvelope = z.infer<typeof toolResultEnvelopeSchema>;
export type ToolDispatcherBody = z.infer<typeof toolDispatcherBodySchema>;
