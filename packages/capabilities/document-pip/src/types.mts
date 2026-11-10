import type { z } from 'zod';
import type {
  transcriptDeltaSchema,
  openPayloadSchema,
  updatePayloadSchema,
  closePayloadSchema,
  openedResultSchema,
  updatedResultSchema,
  closedResultSchema,
  errorSchema,
  documentPipBodySchema,
} from './schema.mts';

export type TranscriptDelta = z.infer<typeof transcriptDeltaSchema>;
export type DocumentPipOpenPayload = z.infer<typeof openPayloadSchema>;
export type DocumentPipUpdatePayload = z.infer<typeof updatePayloadSchema>;
export type DocumentPipClosePayload = z.infer<typeof closePayloadSchema>;
export type DocumentPipOpenedResult = z.infer<typeof openedResultSchema>;
export type DocumentPipUpdatedResult = z.infer<typeof updatedResultSchema>;
export type DocumentPipClosedResult = z.infer<typeof closedResultSchema>;
export type DocumentPipErrorResult = z.infer<typeof errorSchema>;
export type DocumentPipBody = z.infer<typeof documentPipBodySchema>;

export interface PipViewModel {
  pastLine: string | null;
  activeLine: string;
  preview: string;
  isFinal: boolean;
  isEmpty: boolean;
}

