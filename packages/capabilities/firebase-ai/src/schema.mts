import { z } from 'zod';
import {
  DEFAULT_FIREBASE_APP_NAME,
  DEFAULT_FIREBASE_AI_LANGUAGE,
  DEFAULT_FIREBASE_CLOUD_MODEL,
  DEFAULT_FIREBASE_FAST_MODEL,
  FirebaseAiAppCheckMode,
  FirebaseAiBackendKind,
  FirebaseAiFunctionCallingMode,
  FirebaseAiInferenceMode,
  FirebaseAiInferenceSource,
  FirebaseAiStatus,
  FirebaseAiThinkingLevel,
} from './constants.mts';

export const firebaseOptionsSchema = z.object({
  apiKey: z.string().min(1),
  authDomain: z.string().optional(),
  projectId: z.string().min(1),
  storageBucket: z.string().optional(),
  messagingSenderId: z.string().optional(),
  appId: z.string().min(1),
  measurementId: z.string().optional(),
});

export const appCheckConfigSchema = z.object({
  mode: z.nativeEnum(FirebaseAiAppCheckMode).default(FirebaseAiAppCheckMode.NONE),
  debugToken: z.union([z.boolean(), z.string().min(1)]).optional(),
  tokenEndpoint: z.string().url().optional(),
  headers: z.record(z.string(), z.string()).optional(),
  isTokenAutoRefreshEnabled: z.boolean().default(true),
});

export const firebaseAuthConfigSchema = z.object({
  anonymous: z.boolean().default(true),
});

export const firebaseAiToolDeclarationSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  inputSchema: z.record(z.string(), z.unknown()).optional(),
  parameters: z.record(z.string(), z.unknown()).optional(),
});

export const firebaseAiHistoryTurnSchema = z.object({
  role: z.enum(['user', 'model', 'system']),
  content: z.string(),
});

export const configurePayloadSchema = z.object({
  firebaseConfig: firebaseOptionsSchema,
  appName: z.string().min(1).default(DEFAULT_FIREBASE_APP_NAME),
  backend: z.nativeEnum(FirebaseAiBackendKind).default(FirebaseAiBackendKind.GOOGLE_AI),
  location: z.string().min(1).optional(),
  appCheck: appCheckConfigSchema.optional(),
  auth: firebaseAuthConfigSchema.optional(),
  useLimitedUseAppCheckTokens: z.boolean().default(false),
  defaultModel: z.string().min(1).default(DEFAULT_FIREBASE_CLOUD_MODEL),
  fastModel: z.string().min(1).default(DEFAULT_FIREBASE_FAST_MODEL),
  defaultMode: z.nativeEnum(FirebaseAiInferenceMode).default(FirebaseAiInferenceMode.ONLY_IN_CLOUD),
  language: z.string().min(2).default(DEFAULT_FIREBASE_AI_LANGUAGE),
  isolatedBridge: z.boolean().optional(),
  requestId: z.string().optional(),
});

export const checkAvailabilityPayloadSchema = z.object({
  mode: z.nativeEnum(FirebaseAiInferenceMode).optional(),
  model: z.string().min(1).optional(),
  language: z.string().min(2).optional(),
  requestId: z.string().optional(),
});

export const inferPayloadSchema = z.object({
  prompt: z.string().min(1),
  systemInstruction: z.string().optional(),
  history: z.array(firebaseAiHistoryTurnSchema).optional(),
  model: z.string().min(1).optional(),
  mode: z.nativeEnum(FirebaseAiInferenceMode).optional(),
  temperature: z.number().min(0).max(2).optional(),
  topK: z.number().int().positive().optional(),
  topP: z.number().min(0).max(1).optional(),
  thinkingLevel: z.nativeEnum(FirebaseAiThinkingLevel).optional(),
  maxOutputTokens: z.number().int().positive().optional(),
  responseJsonSchema: z.record(z.string(), z.unknown()).optional(),
  tools: z.array(firebaseAiToolDeclarationSchema).optional(),
  functionCallingMode: z.nativeEnum(FirebaseAiFunctionCallingMode).optional(),
  allowedFunctionNames: z.array(z.string().min(1)).optional(),
  imageDataUrl: z.string().optional(),
  language: z.string().min(2).optional(),
  isolatedBridge: z.boolean().optional(),
  requestId: z.string().optional(),
});

export const streamPayloadSchema = inferPayloadSchema;

export const abortPayloadSchema = z.object({
  requestId: z.string().optional(),
  reason: z.string().optional(),
});

export const destroyPayloadSchema = z.object({
  reason: z.string().optional(),
});

export const functionCallResultSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  args: z.record(z.string(), z.unknown()),
});

export const availabilityResultSchema = z.object({
  available: z.boolean(),
  configured: z.boolean(),
  online: z.boolean(),
  onDeviceStatus: z.string(),
  cloudReady: z.boolean(),
  recommendedMode: z.nativeEnum(FirebaseAiInferenceMode),
  requestId: z.string().optional(),
  timestamp: z.number(),
});

export const readyResultSchema = z.object({
  configured: z.boolean(),
  backend: z.nativeEnum(FirebaseAiBackendKind),
  appName: z.string(),
  uid: z.string().nullable(),
  appCheckMode: z.nativeEnum(FirebaseAiAppCheckMode),
  defaultModel: z.string(),
  defaultMode: z.nativeEnum(FirebaseAiInferenceMode),
  requestId: z.string().optional(),
  timestamp: z.number(),
});

export const inferredResultSchema = z.object({
  text: z.string(),
  functionCalls: z.array(functionCallResultSchema),
  inferenceSource: z.nativeEnum(FirebaseAiInferenceSource).optional(),
  model: z.string(),
  mode: z.nativeEnum(FirebaseAiInferenceMode),
  durationMs: z.number().nonnegative().optional(),
  vision: z.boolean().optional(),
  usageMetadata: z.record(z.string(), z.unknown()).optional(),
  requestId: z.string().optional(),
  timestamp: z.number(),
});

export const firebaseAiUsageResultSchema = z.object({
  model: z.string(),
  mode: z.nativeEnum(FirebaseAiInferenceMode),
  operation: z.enum(['infer', 'stream']),
  inferenceSource: z.nativeEnum(FirebaseAiInferenceSource).optional(),
  durationMs: z.number().nonnegative(),
  vision: z.boolean().optional(),
  usageMetadata: z.record(z.string(), z.unknown()).optional(),
  requestId: z.string().optional(),
  timestamp: z.number(),
});

export const streamedMetadataSchema = z.object({
  streamId: z.string().min(1),
  model: z.string(),
  mode: z.nativeEnum(FirebaseAiInferenceMode),
  requestId: z.string().optional(),
  timestamp: z.number(),
});

export const streamedResultSchema = streamedMetadataSchema.extend({
  stream: z.custom<ReadableStream<string>>(),
});

export const abortedResultSchema = z.object({
  abortedRequestIds: z.array(z.string()),
  requestId: z.string().optional(),
  reason: z.string().optional(),
  timestamp: z.number(),
});

export const errorResultSchema = z.object({
  operation: z.string(),
  message: z.string(),
  code: z.string().optional(),
  requestId: z.string().optional(),
  timestamp: z.number(),
});

export const firebaseAiBodySchema = z.object({
  status: z.nativeEnum(FirebaseAiStatus),
  configured: z.boolean(),
  online: z.boolean(),
  backend: z.nativeEnum(FirebaseAiBackendKind),
  defaultModel: z.string(),
  fastModel: z.string(),
  defaultMode: z.nativeEnum(FirebaseAiInferenceMode),
  language: z.string(),
  appCheckMode: z.nativeEnum(FirebaseAiAppCheckMode),
  uid: z.string().nullable(),
  pendingAvailability: availabilityResultSchema.nullable(),
  pendingReady: readyResultSchema.nullable(),
  pendingInferred: inferredResultSchema.nullable(),
  pendingStreamed: streamedMetadataSchema.nullable(),
  pendingUsage: firebaseAiUsageResultSchema.nullable().default(null),
  pendingAborted: abortedResultSchema.nullable(),
  pendingError: errorResultSchema.nullable(),
});
