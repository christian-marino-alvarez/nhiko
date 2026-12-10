import type { z } from 'zod';
import type {
  transcriptDeltaSchema,
  openPayloadSchema,
  updatePayloadSchema,
  closePayloadSchema,
  compactPromptSchema,
  pendingConfirmationSchema,
  openedResultSchema,
  updatedResultSchema,
  closedResultSchema,
  eventResultSchema,
  errorSchema,
  documentPipBodySchema,
  pipViewModelSchema,
} from './schema.mts';

export type TranscriptDelta = z.infer<typeof transcriptDeltaSchema>;
export type DocumentPipOpenPayload = z.infer<typeof openPayloadSchema>;
export type DocumentPipUpdatePayload = z.infer<typeof updatePayloadSchema>;
export type DocumentPipClosePayload = z.infer<typeof closePayloadSchema>;
export type DocumentPipOpenedResult = z.infer<typeof openedResultSchema>;
export type DocumentPipUpdatedResult = z.infer<typeof updatedResultSchema>;
export type DocumentPipClosedResult = z.infer<typeof closedResultSchema>;
export type DocumentPipEventResult = z.infer<typeof eventResultSchema>;
export type DocumentPipErrorResult = z.infer<typeof errorSchema>;
export type DocumentPipBody = z.infer<typeof documentPipBodySchema>;
export type PipViewModel = z.infer<typeof pipViewModelSchema>;
export type PipCompactPrompt = z.infer<typeof compactPromptSchema>;
export type PipPendingConfirmation = z.infer<typeof pendingConfirmationSchema>;

