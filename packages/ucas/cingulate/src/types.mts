import { z } from 'zod';
import { DataType, SignalType } from './constants.mjs';
import {
  cingulateBodySchema,
  cingulateCancelPayloadSchema,
  cingulateConfigurePayloadSchema,
  cingulateErrorSchema,
  cingulateEvalEventSchema,
  cingulateEvaluatePayloadSchema,
  cingulateFeedbackResultSchema,
  cingulateNanoItemSchema,
  cingulateNanoOutputSchema,
  cingulateReadyResultSchema,
} from './schema.mjs';

export { SignalType, DataType };

export type CingulateEvalEvent = z.infer<typeof cingulateEvalEventSchema>;
export type CingulateConfigurePayload = z.infer<typeof cingulateConfigurePayloadSchema>;
export type CingulateEvaluatePayload = z.infer<typeof cingulateEvaluatePayloadSchema>;
export type CingulateCancelPayload = z.infer<typeof cingulateCancelPayloadSchema>;
export type CingulateNanoItem = z.infer<typeof cingulateNanoItemSchema>;
export type CingulateNanoOutput = z.infer<typeof cingulateNanoOutputSchema>;
export type CingulateReadyResult = z.infer<typeof cingulateReadyResultSchema>;
export type CingulateFeedbackResult = z.infer<typeof cingulateFeedbackResultSchema>;
export type CingulateError = z.infer<typeof cingulateErrorSchema>;
export type CingulateBody = z.infer<typeof cingulateBodySchema>;
