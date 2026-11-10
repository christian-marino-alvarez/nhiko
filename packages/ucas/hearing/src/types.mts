import type { z } from 'zod';
import type {
  hearingStartPayloadSchema,
  hearingStopPayloadSchema,
  hearingAbortPayloadSchema,
  hearingFeedSpokenPayloadSchema,
  hearingFeedStreamPayloadSchema,
  transcriptDeltaSchema,
  hearingStreamResultSchema,
  hearingStartedResultSchema,
  hearingStoppedResultSchema,
  hearingErrorResultSchema,
  hearingBodySchema,
} from './schema.mjs';

export type HearingStartPayload = z.infer<typeof hearingStartPayloadSchema>;
export type HearingStopPayload = z.infer<typeof hearingStopPayloadSchema>;
export type HearingAbortPayload = z.infer<typeof hearingAbortPayloadSchema>;
export type HearingFeedSpokenPayload = z.infer<typeof hearingFeedSpokenPayloadSchema>;
export type HearingFeedStreamPayload = z.infer<typeof hearingFeedStreamPayloadSchema>;
export type TranscriptDelta = z.infer<typeof transcriptDeltaSchema>;
export type HearingStreamResult = z.infer<typeof hearingStreamResultSchema>;
export type HearingStartedResult = z.infer<typeof hearingStartedResultSchema>;
export type HearingStoppedResult = z.infer<typeof hearingStoppedResultSchema>;
export type HearingErrorResult = z.infer<typeof hearingErrorResultSchema>;
export type HearingBody = z.infer<typeof hearingBodySchema>;

