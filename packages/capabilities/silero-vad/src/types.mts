import type { z } from 'zod';
import type {
  sileroVadCheckSuitabilityPayloadSchema,
  sileroVadPreparePayloadSchema,
  sileroVadStartPayloadSchema,
  sileroVadStopPayloadSchema,
  sileroVadSetModePayloadSchema,
  sileroVadSuitabilityResultSchema,
  sileroVadReadyResultSchema,
  sileroVadStartedResultSchema,
  sileroVadStoppedResultSchema,
  sileroVadModeChangedResultSchema,
  sileroVadSpeechEventResultSchema,
  sileroVadErrorResultSchema,
  sileroVadBodySchema,
} from './schema.mjs';

export type SileroVadCheckSuitabilityPayload = z.infer<typeof sileroVadCheckSuitabilityPayloadSchema>;
export type SileroVadPreparePayload = z.infer<typeof sileroVadPreparePayloadSchema>;
export type SileroVadStartPayload = z.infer<typeof sileroVadStartPayloadSchema>;
export type SileroVadStopPayload = z.infer<typeof sileroVadStopPayloadSchema>;
export type SileroVadSetModePayload = z.infer<typeof sileroVadSetModePayloadSchema>;
export type SileroVadSuitabilityResult = z.infer<typeof sileroVadSuitabilityResultSchema>;
export type SileroVadReadyResult = z.infer<typeof sileroVadReadyResultSchema>;
export type SileroVadStartedResult = z.infer<typeof sileroVadStartedResultSchema>;
export type SileroVadStoppedResult = z.infer<typeof sileroVadStoppedResultSchema>;
export type SileroVadModeChangedResult = z.infer<typeof sileroVadModeChangedResultSchema>;
export type SileroVadSpeechEventResult = z.infer<typeof sileroVadSpeechEventResultSchema>;
export type SileroVadErrorResult = z.infer<typeof sileroVadErrorResultSchema>;
export type SileroVadBody = z.infer<typeof sileroVadBodySchema>;

