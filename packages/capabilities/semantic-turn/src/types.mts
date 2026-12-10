import { z } from 'zod';
import {
  semanticTurnAttachStreamPayloadSchema,
  semanticTurnBodySchema,
  semanticTurnConfigurePayloadSchema,
  semanticTurnFeedSpokenPayloadSchema,
  semanticTurnFeedStreamPayloadSchema,
  semanticTurnResumeReadyResultSchema,
  semanticTurnScheduleResumePayloadSchema,
  semanticTurnStreamMetadataSchema,
  semanticTurnStreamResultSchema,
  semanticTurnTranscriptDeltaSchema,
  semanticTurnVadSpeechEventPayloadSchema,
  semanticTurnWatchdogResumeResultSchema,
} from './schema.mts';

export type SemanticTurnTranscriptDelta = z.infer<typeof semanticTurnTranscriptDeltaSchema>;
export type SemanticTurnConfigurePayload = z.infer<typeof semanticTurnConfigurePayloadSchema>;
export type SemanticTurnAttachStreamPayload = z.infer<typeof semanticTurnAttachStreamPayloadSchema>;
export type SemanticTurnFeedStreamPayload = z.infer<typeof semanticTurnFeedStreamPayloadSchema>;
export type SemanticTurnFeedSpokenPayload = z.infer<typeof semanticTurnFeedSpokenPayloadSchema>;
export type SemanticTurnVadSpeechEventPayload = z.infer<typeof semanticTurnVadSpeechEventPayloadSchema>;
export type SemanticTurnScheduleResumePayload = z.infer<typeof semanticTurnScheduleResumePayloadSchema>;
export type SemanticTurnStreamMetadata = z.infer<typeof semanticTurnStreamMetadataSchema>;
export type SemanticTurnStreamResult = z.infer<typeof semanticTurnStreamResultSchema>;
export type SemanticTurnResumeReadyResult = z.infer<typeof semanticTurnResumeReadyResultSchema>;
export type SemanticTurnWatchdogResumeResult = z.infer<typeof semanticTurnWatchdogResumeResultSchema>;
export type SemanticTurnBody = z.infer<typeof semanticTurnBodySchema>;
