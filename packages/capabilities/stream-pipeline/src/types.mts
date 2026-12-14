import { z } from 'zod';
import { DataType, SignalType } from './constants.mjs';
import {
  streamPipelineBodySchema,
  streamPipelineConfigurePayloadSchema,
  streamPipelineControlPayloadSchema,
  streamPipelineDrainedEventSchema,
  streamPipelineEnqueuePayloadSchema,
  streamPipelineErrorEventSchema,
  streamPipelineFailPayloadSchema,
  streamPipelineProcessEventSchema,
  streamPipelineTransformedPayloadSchema,
  streamPipelineWriteEventSchema,
  streamPipelineWrittenPayloadSchema,
} from './schema.mjs';

export { SignalType, DataType };

export type StreamPipelineConfigurePayload = z.infer<typeof streamPipelineConfigurePayloadSchema>;
export type StreamPipelineEnqueuePayload = z.infer<typeof streamPipelineEnqueuePayloadSchema>;
export type StreamPipelineTransformedPayload = z.infer<typeof streamPipelineTransformedPayloadSchema>;
export type StreamPipelineWrittenPayload = z.infer<typeof streamPipelineWrittenPayloadSchema>;
export type StreamPipelineFailPayload = z.infer<typeof streamPipelineFailPayloadSchema>;
export type StreamPipelineControlPayload = z.infer<typeof streamPipelineControlPayloadSchema>;
export type StreamPipelineProcessEvent = z.infer<typeof streamPipelineProcessEventSchema>;
export type StreamPipelineWriteEvent = z.infer<typeof streamPipelineWriteEventSchema>;
export type StreamPipelineDrainedEvent = z.infer<typeof streamPipelineDrainedEventSchema>;
export type StreamPipelineErrorEvent = z.infer<typeof streamPipelineErrorEventSchema>;
export type StreamPipelineBody = z.infer<typeof streamPipelineBodySchema>;
