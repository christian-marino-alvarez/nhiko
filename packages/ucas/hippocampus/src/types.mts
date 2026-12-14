import { z } from 'zod';
import {
  streamPipelineDrainedEventSchema,
  streamPipelineErrorEventSchema,
  streamPipelineProcessEventSchema,
  streamPipelineWriteEventSchema,
} from '@nhiko/capability-stream-pipeline/schema';
import { DataType, SignalType } from './constants.mjs';
import {
  hippocampusActivePipelineOpSchema,
  hippocampusBodySchema,
  hippocampusConsolidatePayloadSchema,
  hippocampusConsolidatedResultSchema,
  hippocampusErrorSchema,
  hippocampusHydratePayloadSchema,
  hippocampusPersonalityUpdatedSchema,
  hippocampusPipelineOpKindSchema,
  hippocampusQueuedOpSchema,
  hippocampusReadyResultSchema,
  hippocampusRecallPayloadSchema,
  hippocampusRecallPurposeSchema,
  hippocampusRecalledResultSchema,
  hippocampusRememberPayloadSchema,
  hippocampusSynthesizerOutputSchema,
  personalityProfileSchema,
} from './schema.mjs';

export { SignalType, DataType };

export type HippocampusHydratePayload = z.infer<typeof hippocampusHydratePayloadSchema>;
export type HippocampusRememberPayload = z.infer<typeof hippocampusRememberPayloadSchema>;
export type HippocampusConsolidatePayload = z.infer<typeof hippocampusConsolidatePayloadSchema>;
export type HippocampusRecallPayload = z.infer<typeof hippocampusRecallPayloadSchema>;
export type PersonalityProfile = z.infer<typeof personalityProfileSchema>;
export type HippocampusPersonalityUpdated = z.infer<typeof hippocampusPersonalityUpdatedSchema>;
export type HippocampusRecalledResult = z.infer<typeof hippocampusRecalledResultSchema>;
export type HippocampusReadyResult = z.infer<typeof hippocampusReadyResultSchema>;
export type HippocampusConsolidatedResult = z.infer<typeof hippocampusConsolidatedResultSchema>;
export type HippocampusError = z.infer<typeof hippocampusErrorSchema>;
export type HippocampusPipelineOpKind = z.infer<typeof hippocampusPipelineOpKindSchema>;
export type HippocampusRecallPurpose = z.infer<typeof hippocampusRecallPurposeSchema>;
export type HippocampusQueuedOp = z.infer<typeof hippocampusQueuedOpSchema>;
export type HippocampusActivePipelineOp = z.infer<typeof hippocampusActivePipelineOpSchema>;
export type HippocampusSynthesizerOutput = z.infer<typeof hippocampusSynthesizerOutputSchema>;
export type HippocampusBody = z.infer<typeof hippocampusBodySchema>;
export type StreamPipelineProcessEvent = z.infer<typeof streamPipelineProcessEventSchema>;
export type StreamPipelineWriteEvent = z.infer<typeof streamPipelineWriteEventSchema>;
export type StreamPipelineDrainedEvent = z.infer<typeof streamPipelineDrainedEventSchema>;
export type StreamPipelineErrorEvent = z.infer<typeof streamPipelineErrorEventSchema>;
