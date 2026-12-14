import type { z } from 'zod';
import type {
  abortPayloadSchema,
  abortedResultSchema,
  appCheckConfigSchema,
  availabilityResultSchema,
  checkAvailabilityPayloadSchema,
  configurePayloadSchema,
  destroyPayloadSchema,
  errorResultSchema,
  firebaseAiBodySchema,
  firebaseAiHistoryTurnSchema,
  firebaseAiToolDeclarationSchema,
  firebaseAiUsageResultSchema,
  firebaseAuthConfigSchema,
  firebaseOptionsSchema,
  functionCallResultSchema,
  inferPayloadSchema,
  inferredResultSchema,
  readyResultSchema,
  streamPayloadSchema,
  streamedMetadataSchema,
  streamedResultSchema,
} from './schema.mts';

export type FirebaseOptionsConfig = z.infer<typeof firebaseOptionsSchema>;
export type AppCheckConfig = z.infer<typeof appCheckConfigSchema>;
export type FirebaseAuthConfig = z.infer<typeof firebaseAuthConfigSchema>;
export type FirebaseAiToolDeclaration = z.infer<typeof firebaseAiToolDeclarationSchema>;
export type FirebaseAiHistoryTurn = z.infer<typeof firebaseAiHistoryTurnSchema>;
export type FirebaseAiConfigurePayload = z.infer<typeof configurePayloadSchema>;
export type FirebaseAiCheckAvailabilityPayload = z.infer<typeof checkAvailabilityPayloadSchema>;
export type FirebaseAiInferPayload = z.infer<typeof inferPayloadSchema>;
export type FirebaseAiStreamPayload = z.infer<typeof streamPayloadSchema>;
export type FirebaseAiAbortPayload = z.infer<typeof abortPayloadSchema>;
export type FirebaseAiDestroyPayload = z.infer<typeof destroyPayloadSchema>;
export type FirebaseAiFunctionCall = z.infer<typeof functionCallResultSchema>;
export type FirebaseAiAvailabilityResult = z.infer<typeof availabilityResultSchema>;
export type FirebaseAiReadyResult = z.infer<typeof readyResultSchema>;
export type FirebaseAiInferredResult = z.infer<typeof inferredResultSchema>;
export type FirebaseAiStreamedMetadata = z.infer<typeof streamedMetadataSchema>;
export type FirebaseAiStreamedResult = z.infer<typeof streamedResultSchema>;
export type FirebaseAiUsageResult = z.infer<typeof firebaseAiUsageResultSchema>;
export type FirebaseAiAbortedResult = z.infer<typeof abortedResultSchema>;
export type FirebaseAiErrorResult = z.infer<typeof errorResultSchema>;
export type FirebaseAiBody = z.infer<typeof firebaseAiBodySchema>;
