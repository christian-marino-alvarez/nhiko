import { z } from 'zod';
import { DataType, SignalType } from './constants.mjs';
import {
  cingulateAuditOutputSchema,
  cingulateBodySchema,
  cingulateCancelPayloadSchema,
  cingulateConfigurePayloadSchema,
  cingulateErrorSchema,
  cingulateEvalEventSchema,
  cingulateEvalPhaseSchema,
  cingulateEvaluatePayloadSchema,
  cingulateEvaluatedResultSchema,
  cingulateFeedbackResultSchema,
  cingulateKnownMemoryEntrySchema,
  cingulateNanoItemSchema,
  cingulateNanoOutputSchema,
  cingulateQueuedEpisodeSchema,
  cingulateReadyResultSchema,
  cingulateSetGatePayloadSchema,
  cingulateTraceAppendPayloadSchema,
  cingulateWriteAckPayloadSchema,
} from './schema.mjs';

export { SignalType, DataType };

export type CingulateEvalEvent = z.infer<typeof cingulateEvalEventSchema>;
export type CingulateEvalPhase = z.infer<typeof cingulateEvalPhaseSchema>;
export type CingulateConfigurePayload = z.infer<typeof cingulateConfigurePayloadSchema>;
export type CingulateTraceAppendPayload = z.infer<typeof cingulateTraceAppendPayloadSchema>;
export type CingulateEvaluatePayload = z.infer<typeof cingulateEvaluatePayloadSchema>;
export type CingulateSetGatePayload = z.infer<typeof cingulateSetGatePayloadSchema>;
export type CingulateWriteAckPayload = z.infer<typeof cingulateWriteAckPayloadSchema>;
export type CingulateQueuedEpisode = z.infer<typeof cingulateQueuedEpisodeSchema>;
export type CingulateKnownMemoryEntry = z.infer<typeof cingulateKnownMemoryEntrySchema>;
export type CingulateCancelPayload = z.infer<typeof cingulateCancelPayloadSchema>;
export type CingulateNanoItem = z.infer<typeof cingulateNanoItemSchema>;
export type CingulateAuditOutput = z.infer<typeof cingulateAuditOutputSchema>;
export type CingulateNanoOutput = z.infer<typeof cingulateNanoOutputSchema>;
export type CingulateReadyResult = z.infer<typeof cingulateReadyResultSchema>;
export type CingulateFeedbackResult = z.infer<typeof cingulateFeedbackResultSchema>;
export type CingulateEvaluatedResult = z.infer<typeof cingulateEvaluatedResultSchema>;
export type CingulateError = z.infer<typeof cingulateErrorSchema>;
export type CingulateBody = z.infer<typeof cingulateBodySchema>;
