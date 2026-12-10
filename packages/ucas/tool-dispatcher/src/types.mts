import type { z } from 'zod';
import type {
  domainToolsCatalogSchema,
  publishedToolDescriptorSchema,
  toolDispatcherBodySchema,
  toolDispatcherCancelPayloadSchema,
  toolDispatcherCaptureVisiblePayloadSchema,
  toolDispatcherClearConfirmationPayloadSchema,
  toolDispatcherConfirmationResponseSchema,
  toolDispatcherExecuteBatchPayloadSchema,
  toolDispatcherFailedSchema,
  toolDispatcherGetSessionPayloadSchema,
  toolDispatcherPublishConfirmationPayloadSchema,
  toolDispatcherRefreshToolsPayloadSchema,
  toolDispatcherStepCompletedSchema,
  toolDispatcherStepSchema,
  toolDispatcherStorageCallSchema,
  toolDispatcherToolsUpdatedSchema,
  toolDispatcherUserDataEventSchema,
  toolDispatcherVisualCaptureFailedSchema,
  toolDispatcherVisualCapturedSchema,
  toolResultEnvelopeSchema,
} from './schema.mjs';

export type PublishedToolDescriptor = z.infer<typeof publishedToolDescriptorSchema>;
export type DomainToolsCatalog = z.infer<typeof domainToolsCatalogSchema>;
export type ToolDispatcherStep = z.infer<typeof toolDispatcherStepSchema>;
export type ToolDispatcherExecuteBatchPayload = z.infer<
  typeof toolDispatcherExecuteBatchPayloadSchema
>;
export type ToolDispatcherCancelPayload = z.infer<typeof toolDispatcherCancelPayloadSchema>;
export type ToolDispatcherRefreshToolsPayload = z.infer<
  typeof toolDispatcherRefreshToolsPayloadSchema
>;
export type ToolDispatcherCaptureVisiblePayload = z.infer<
  typeof toolDispatcherCaptureVisiblePayloadSchema
>;
export type ToolDispatcherGetSessionPayload = z.infer<typeof toolDispatcherGetSessionPayloadSchema>;
export type ToolDispatcherPublishConfirmationPayload = z.infer<
  typeof toolDispatcherPublishConfirmationPayloadSchema
>;
export type ToolDispatcherClearConfirmationPayload = z.infer<
  typeof toolDispatcherClearConfirmationPayloadSchema
>;
export type ToolDispatcherToolsUpdated = z.infer<typeof toolDispatcherToolsUpdatedSchema>;
export type ToolDispatcherStepCompleted = z.infer<typeof toolDispatcherStepCompletedSchema>;
export type ToolDispatcherVisualCaptured = z.infer<typeof toolDispatcherVisualCapturedSchema>;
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
