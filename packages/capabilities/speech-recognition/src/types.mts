import type { z } from 'zod';
import type {
  speechRecognitionStartPayloadSchema,
  speechRecognitionStopPayloadSchema,
  speechRecognitionAbortPayloadSchema,
  speechRecognitionSuspendPayloadSchema,
  speechRecognitionResumePayloadSchema,
  speechRecognitionRawChunkResultSchema,
  speechRecognitionSegmentEventSchema,
  speechRecognitionStreamResultSchema,
  speechRecognitionStartedResultSchema,
  speechRecognitionStoppedResultSchema,
  speechRecognitionSuspendedResultSchema,
  speechRecognitionResumedResultSchema,
  speechRecognitionErrorResultSchema,
  speechRecognitionBodySchema,
} from './schema.mjs';

export type SpeechRecognitionStartPayload = z.infer<typeof speechRecognitionStartPayloadSchema>;
export type SpeechRecognitionStopPayload = z.infer<typeof speechRecognitionStopPayloadSchema>;
export type SpeechRecognitionAbortPayload = z.infer<typeof speechRecognitionAbortPayloadSchema>;
export type SpeechRecognitionSuspendPayload = z.infer<typeof speechRecognitionSuspendPayloadSchema>;
export type SpeechRecognitionResumePayload = z.infer<typeof speechRecognitionResumePayloadSchema>;
export type SpeechRecognitionRawChunkResult = z.infer<typeof speechRecognitionRawChunkResultSchema>;
export type SpeechRecognitionSegmentEvent = z.infer<typeof speechRecognitionSegmentEventSchema>;
export type SpeechRecognitionStreamResult = z.infer<typeof speechRecognitionStreamResultSchema>;
export type SpeechRecognitionStartedResult = z.infer<typeof speechRecognitionStartedResultSchema>;
export type SpeechRecognitionStoppedResult = z.infer<typeof speechRecognitionStoppedResultSchema>;
export type SpeechRecognitionSuspendedResult = z.infer<typeof speechRecognitionSuspendedResultSchema>;
export type SpeechRecognitionResumedResult = z.infer<typeof speechRecognitionResumedResultSchema>;
export type SpeechRecognitionErrorResult = z.infer<typeof speechRecognitionErrorResultSchema>;
export type SpeechRecognitionBody = z.infer<typeof speechRecognitionBodySchema>;
