import type { z } from 'zod';
import type {
  speechRecognitionStartPayloadSchema,
  speechRecognitionStopPayloadSchema,
  speechRecognitionAbortPayloadSchema,
  speechRecognitionFeedSpokenPayloadSchema,
  speechRecognitionFeedStreamPayloadSchema,
  speechRecognitionRawChunkResultSchema,
  transcriptDeltaSchema,
  speechRecognitionStreamResultSchema,
  speechRecognitionStartedResultSchema,
  speechRecognitionStoppedResultSchema,
  speechRecognitionErrorResultSchema,
  speechRecognitionBodySchema,
} from './schema.mjs';

export type SpeechRecognitionStartPayload = z.infer<
  typeof speechRecognitionStartPayloadSchema
>;
export type SpeechRecognitionStopPayload = z.infer<
  typeof speechRecognitionStopPayloadSchema
>;
export type SpeechRecognitionAbortPayload = z.infer<
  typeof speechRecognitionAbortPayloadSchema
>;
export type SpeechRecognitionFeedSpokenPayload = z.infer<
  typeof speechRecognitionFeedSpokenPayloadSchema
>;
export type SpeechRecognitionFeedStreamPayload = z.infer<
  typeof speechRecognitionFeedStreamPayloadSchema
>;
export type SpeechRecognitionRawChunkResult = z.infer<
  typeof speechRecognitionRawChunkResultSchema
>;
export type TranscriptDelta = z.infer<typeof transcriptDeltaSchema>;
export type SpeechRecognitionStreamResult = z.infer<
  typeof speechRecognitionStreamResultSchema
>;
export type SpeechRecognitionStartedResult = z.infer<
  typeof speechRecognitionStartedResultSchema
>;
export type SpeechRecognitionStoppedResult = z.infer<
  typeof speechRecognitionStoppedResultSchema
>;
export type SpeechRecognitionErrorResult = z.infer<
  typeof speechRecognitionErrorResultSchema
>;
export type SpeechRecognitionBody = z.infer<
  typeof speechRecognitionBodySchema
>;
