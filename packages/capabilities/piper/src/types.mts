import { z } from 'zod';
import {
  piperCheckSuitabilityPayloadSchema,
  piperPreloadPayloadSchema,
  piperCreateSessionPayloadSchema,
  piperWarmPayloadSchema,
  piperPreparePayloadSchema,
  piperVoicesPayloadSchema,
  piperLanguagesPayloadSchema,
  piperStreamPayloadSchema,
  piperStopPayloadSchema,
  piperPausePayloadSchema,
  piperResumePayloadSchema,
  piperSuitabilityResultSchema,
  piperPreloadedResultSchema,
  piperSessionCreatedResultSchema,
  piperWarmedResultSchema,
  piperReadyResultSchema,
  piperVoicesResultSchema,
  piperLanguagesResultSchema,
  piperVoiceItemSchema,
  piperStatusResultSchema,
  piperStreamMetricsSchema,
  piperErrorResultSchema,
  piperBodySchema,
} from './schema.mjs';

export type PiperCheckSuitabilityPayload = z.infer<typeof piperCheckSuitabilityPayloadSchema>;
export type PiperPreloadPayload = z.infer<typeof piperPreloadPayloadSchema>;
export type PiperCreateSessionPayload = z.infer<typeof piperCreateSessionPayloadSchema>;
export type PiperWarmPayload = z.infer<typeof piperWarmPayloadSchema>;
export type PiperPreparePayload = z.infer<typeof piperPreparePayloadSchema>;
export type PiperVoicesPayload = z.infer<typeof piperVoicesPayloadSchema>;
export type PiperLanguagesPayload = z.infer<typeof piperLanguagesPayloadSchema>;
export type PiperStreamPayload = z.infer<typeof piperStreamPayloadSchema>;
export type PiperStopPayload = z.infer<typeof piperStopPayloadSchema>;
export type PiperPausePayload = z.infer<typeof piperPausePayloadSchema>;
export type PiperResumePayload = z.infer<typeof piperResumePayloadSchema>;
export type PiperSuitabilityResult = z.infer<typeof piperSuitabilityResultSchema>;
export type PiperPreloadedResult = z.infer<typeof piperPreloadedResultSchema>;
export type PiperSessionCreatedResult = z.infer<typeof piperSessionCreatedResultSchema>;
export type PiperWarmedResult = z.infer<typeof piperWarmedResultSchema>;
export type PiperReadyResult = z.infer<typeof piperReadyResultSchema>;
export type PiperVoicesResult = z.infer<typeof piperVoicesResultSchema>;
export type PiperLanguagesResult = z.infer<typeof piperLanguagesResultSchema>;
export type PiperVoiceItem = z.infer<typeof piperVoiceItemSchema>;
export type PiperStatusResult = z.infer<typeof piperStatusResultSchema>;
export type PiperStreamMetrics = z.infer<typeof piperStreamMetricsSchema>;
export type PiperErrorResult = z.infer<typeof piperErrorResultSchema>;
export type PiperBody = z.infer<typeof piperBodySchema>;
