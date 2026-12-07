import type { z } from 'zod';
import type {
  domainToolsCatalogSchema,
  publishedToolDescriptorSchema,
  toolDispatcherBodySchema,
  toolDispatcherCancelPayloadSchema,
  toolDispatcherCaptureVisiblePayloadSchema,
  toolDispatcherConfirmationResponseSchema,
  toolDispatcherExecuteBatchPayloadSchema,
  toolDispatcherFailedSchema,
  toolDispatcherGetSessionPayloadSchema,
  toolDispatcherObservePagePayloadSchema,
  toolDispatcherPageTextReadSchema,
  toolDispatcherPublishConfirmationPayloadSchema,
  toolDispatcherReadPageTextPayloadSchema,
  toolDispatcherRefreshToolsPayloadSchema,
  toolDispatcherStepCompletedSchema,
  toolDispatcherStepSchema,
  toolDispatcherStorageCallSchema,
  toolDispatcherToolsUpdatedSchema,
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
export type ToolDispatcherObservePagePayload = z.infer<
  typeof toolDispatcherObservePagePayloadSchema
>;
export type ToolDispatcherCaptureVisiblePayload = z.infer<
  typeof toolDispatcherCaptureVisiblePayloadSchema
>;
export type ToolDispatcherReadPageTextPayload = z.infer<
  typeof toolDispatcherReadPageTextPayloadSchema
>;
export type ToolDispatcherGetSessionPayload = z.infer<typeof toolDispatcherGetSessionPayloadSchema>;
export type ToolDispatcherPublishConfirmationPayload = z.infer<
  typeof toolDispatcherPublishConfirmationPayloadSchema
>;
export type ToolDispatcherToolsUpdated = z.infer<typeof toolDispatcherToolsUpdatedSchema>;
export type ToolDispatcherStepCompleted = z.infer<typeof toolDispatcherStepCompletedSchema>;
export type ToolDispatcherVisualCaptured = z.infer<typeof toolDispatcherVisualCapturedSchema>;
export type ToolDispatcherVisualCaptureFailed = z.infer<
  typeof toolDispatcherVisualCaptureFailedSchema
>;
export type ToolDispatcherPageTextRead = z.infer<typeof toolDispatcherPageTextReadSchema>;
export type ToolDispatcherConfirmationResponse = z.infer<
  typeof toolDispatcherConfirmationResponseSchema
>;
export type ToolDispatcherFailed = z.infer<typeof toolDispatcherFailedSchema>;
export type ToolDispatcherStorageCall = z.infer<typeof toolDispatcherStorageCallSchema>;
export type ToolResultEnvelope = z.infer<typeof toolResultEnvelopeSchema>;
export type ToolDispatcherBody = z.infer<typeof toolDispatcherBodySchema>;
