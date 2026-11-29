import type { z } from 'zod';
import {
  PromptApiAvailability,
  type PromptApiAvailabilityValue,
} from './constants.mjs';
import type {
  promptApiAbortPayloadSchema,
  promptApiAppendPayloadSchema,
  promptApiAvailabilityResultSchema,
  promptApiBodySchema,
  promptApiBridgeRequestSchema,
  promptApiCheckAvailabilityPayloadSchema,
  promptApiCreateSessionPayloadSchema,
  promptApiDestroyPayloadSchema,
  promptApiDownloadPayloadSchema,
  promptApiErrorResultSchema,
  promptApiInferredResultSchema,
  promptApiInferPayloadSchema,
  promptApiInitialMessageSchema,
  promptApiProgressResultSchema,
  promptApiQuotaResultSchema,
  promptApiSessionCreatedResultSchema,
  promptApiStreamedResultSchema,
  promptApiStreamPayloadSchema,
} from './schema.mjs';

export { PromptApiAvailability };
export type { PromptApiAvailabilityValue };

export type PromptApiBridgeRequest = z.infer<typeof promptApiBridgeRequestSchema>;
export type PromptApiInitialMessage = z.infer<typeof promptApiInitialMessageSchema>;
export type PromptApiCheckAvailabilityPayload = z.infer<typeof promptApiCheckAvailabilityPayloadSchema>;
export type PromptApiDownloadPayload = z.infer<typeof promptApiDownloadPayloadSchema>;
export type PromptApiCreateSessionPayload = z.infer<typeof promptApiCreateSessionPayloadSchema>;
export type PromptApiQuotaResult = z.infer<typeof promptApiQuotaResultSchema>;
export type PromptApiInferPayload = z.infer<typeof promptApiInferPayloadSchema>;
export type PromptApiStreamPayload = z.infer<typeof promptApiStreamPayloadSchema>;
export type PromptApiAppendPayload = z.infer<typeof promptApiAppendPayloadSchema>;
export type PromptApiAbortPayload = z.infer<typeof promptApiAbortPayloadSchema>;
export type PromptApiDestroyPayload = z.infer<typeof promptApiDestroyPayloadSchema>;
export type PromptApiAvailabilityResult = z.infer<typeof promptApiAvailabilityResultSchema>;
export type PromptApiProgressResult = z.infer<typeof promptApiProgressResultSchema>;
export type PromptApiSessionCreatedResult = z.infer<typeof promptApiSessionCreatedResultSchema>;
export type PromptApiInferredResult = z.infer<typeof promptApiInferredResultSchema>;
export type PromptApiStreamedResult = z.infer<typeof promptApiStreamedResultSchema>;
export type PromptApiErrorResult = z.infer<typeof promptApiErrorResultSchema>;
export type PromptApiBody = z.infer<typeof promptApiBodySchema>;
