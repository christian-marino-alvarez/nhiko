import type { z } from 'zod';
import type {
  pageObserverAnalysisParsedPayloadSchema,
  pageObserverBodySchema,
  pageObserverCancelPayloadSchema,
  pageObserverCaptureAfterActionPayloadSchema,
  pageObserverCaptureNeededSchema,
  pageObserverContextSchema,
  pageObserverIdleSchema,
  pageObserverInferCancelSchema,
  pageObserverInferFailedPayloadSchema,
  pageObserverInferNeededSchema,
  pageObserverObserveNeededSchema,
  pageObserverPageChangedPayloadSchema,
  pageObserverPageEventPayloadSchema,
  pageObserverPageTextReadPayloadSchema,
  pageObserverPagesRecalledSchema,
  pageObserverReadTextNeededSchema,
  pageObserverRecallPagesPayloadSchema,
  pageObserverSettledSchema,
  pageObserverSyncPayloadSchema,
  pageObserverVisualCaptureFailedPayloadSchema,
  pageObserverVisualCapturedPayloadSchema,
  pageObserverVisualElementSchema,
} from './schema.mjs';

export type PageObserverVisualElement = z.infer<typeof pageObserverVisualElementSchema>;
export type PageObserverContext = z.infer<typeof pageObserverContextSchema>;
export type PageObserverSyncPayload = z.infer<typeof pageObserverSyncPayloadSchema>;
export type PageObserverCancelPayload = z.infer<typeof pageObserverCancelPayloadSchema>;
export type PageObserverPageChangedPayload = z.infer<typeof pageObserverPageChangedPayloadSchema>;
export type PageObserverPageEventPayload = z.infer<typeof pageObserverPageEventPayloadSchema>;
export type PageObserverCaptureAfterActionPayload = z.infer<
  typeof pageObserverCaptureAfterActionPayloadSchema
>;
export type PageObserverVisualCapturedPayload = z.infer<
  typeof pageObserverVisualCapturedPayloadSchema
>;
export type PageObserverVisualCaptureFailedPayload = z.infer<
  typeof pageObserverVisualCaptureFailedPayloadSchema
>;
export type PageObserverPageTextReadPayload = z.infer<typeof pageObserverPageTextReadPayloadSchema>;
export type PageObserverAnalysisParsedPayload = z.infer<
  typeof pageObserverAnalysisParsedPayloadSchema
>;
export type PageObserverInferFailedPayload = z.infer<typeof pageObserverInferFailedPayloadSchema>;
export type PageObserverRecallPagesPayload = z.infer<typeof pageObserverRecallPagesPayloadSchema>;
export type PageObserverObserveNeeded = z.infer<typeof pageObserverObserveNeededSchema>;
export type PageObserverCaptureNeeded = z.infer<typeof pageObserverCaptureNeededSchema>;
export type PageObserverReadTextNeeded = z.infer<typeof pageObserverReadTextNeededSchema>;
export type PageObserverInferNeeded = z.infer<typeof pageObserverInferNeededSchema>;
export type PageObserverInferCancel = z.infer<typeof pageObserverInferCancelSchema>;
export type PageObserverSettled = z.infer<typeof pageObserverSettledSchema>;
export type PageObserverIdle = z.infer<typeof pageObserverIdleSchema>;
export type PageObserverPagesRecalled = z.infer<typeof pageObserverPagesRecalledSchema>;
export type PageObserverBody = z.infer<typeof pageObserverBodySchema>;
