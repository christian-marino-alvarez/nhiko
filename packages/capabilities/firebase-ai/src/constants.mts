export const FIREBASE_AI_CAPABILITY_ID = 'firebase-ai';
export const OFFSCREEN_FIREBASE_AI_CAPABILITY_ID = 'offscreen-firebase-ai';
export const DEFAULT_FIREBASE_APP_NAME = 'nhiko-firebase-ai';

export const DEFAULT_FIREBASE_CLOUD_MODEL = 'gemini-3.5-flash';
export const DEFAULT_FIREBASE_FAST_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_FIREBASE_AI_LANGUAGE = 'es';
export const DEFAULT_FIREBASE_AI_TEMPERATURE = 0;
export const DEFAULT_FIREBASE_AI_MAX_OUTPUT_TOKENS = 1024;
export const DEFAULT_FIREBASE_STREAM_START_TIMEOUT_MS = 10000;
export const DEFAULT_FIREBASE_HYBRID_STREAM_START_TIMEOUT_MS = 14000;
export const DEFAULT_FIREBASE_STREAM_CHUNK_TIMEOUT_MS = 6000;
export const DEFAULT_FIREBASE_FAST_INFER_TIMEOUT_MS = 9000;
export const DEFAULT_FIREBASE_HYBRID_INFER_TIMEOUT_MS = 14000;
export const DEFAULT_FIREBASE_INFER_TIMEOUT_MS = 18000;
export const DEFAULT_FIREBASE_ON_DEVICE_MAX_PROMPT_CHARS = 6500;
export const DEFAULT_FIREBASE_MAX_RETRY_ATTEMPTS = 1;
export const DEFAULT_FIREBASE_RETRY_BACKOFF_MS = 350;
export const FIREBASE_AI_CALLER_ABORT_REASON = 'firebase-ai:caller-abort';
export const FIREBASE_HYBRID_STATUS_STORAGE_KEY = 'nhiko:hybrid:runtime-status';
export const DEFAULT_APP_CHECK_TOKEN_TTL_MS = 3600000;

export const SUPPORTED_FIREBASE_AI_LANGUAGES = ['de', 'en', 'es', 'fr', 'ja'] as const;

export const FIREBASE_RESPONSE_SCHEMA_STRIPPED_KEYS = [
  '$schema',
  'additionalProperties',
  'default',
  'minItems',
  'maxItems',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'minLength',
  'maxLength',
  'multipleOf',
] as const;

export const SignalType = {
  CONFIGURE: 'firebase-ai.configure',
  CHECK_AVAILABILITY: 'firebase-ai.check-availability',
  INFER: 'firebase-ai.infer',
  STREAM: 'firebase-ai.stream',
  ABORT: 'firebase-ai.abort',
  DESTROY: 'firebase-ai.destroy',
  AVAILABILITY: 'firebase-ai.availability',
  READY: 'firebase-ai.ready',
  INFERRED: 'firebase-ai.inferred',
  STREAMED: 'firebase-ai.streamed',
  USAGE: 'firebase-ai.usage',
  ABORTED: 'firebase-ai.aborted',
  ERROR: 'firebase-ai.error',
} as const;

export const DataType = {
  BODY: 'firebase-ai.body',
  CONFIGURE_PAYLOAD: 'firebase-ai.configure.payload',
  CHECK_AVAILABILITY_PAYLOAD: 'firebase-ai.check-availability.payload',
  INFER_PAYLOAD: 'firebase-ai.infer.payload',
  STREAM_PAYLOAD: 'firebase-ai.stream.payload',
  ABORT_PAYLOAD: 'firebase-ai.abort.payload',
  DESTROY_PAYLOAD: 'firebase-ai.destroy.payload',
  AVAILABILITY_RESULT: 'firebase-ai.availability.result',
  READY_RESULT: 'firebase-ai.ready.result',
  INFERRED_RESULT: 'firebase-ai.inferred.result',
  STREAMED_RESULT: 'firebase-ai.streamed.result',
  USAGE_RESULT: 'firebase-ai.usage.result',
  ABORTED_RESULT: 'firebase-ai.aborted.result',
  ERROR_RESULT: 'firebase-ai.error.result',
} as const;

export const FirebaseAiStatus = {
  UNCONFIGURED: 'unconfigured',
  CONFIGURING: 'configuring',
  READY: 'ready',
  INFERRING: 'inferring',
  STREAMING: 'streaming',
  ERROR: 'error',
} as const;

export const FirebaseAiBackendKind = {
  GOOGLE_AI: 'google-ai',
  AGENT_PLATFORM: 'agent-platform',
} as const;

export const FirebaseAiAppCheckMode = {
  NONE: 'none',
  DEBUG: 'debug',
  CUSTOM: 'custom',
} as const;

export const FirebaseAiInferenceMode = {
  PREFER_ON_DEVICE: 'prefer_on_device',
  ONLY_ON_DEVICE: 'only_on_device',
  ONLY_IN_CLOUD: 'only_in_cloud',
  PREFER_IN_CLOUD: 'prefer_in_cloud',
} as const;

export const FirebaseAiInferenceSource = {
  ON_DEVICE: 'on_device',
  IN_CLOUD: 'in_cloud',
} as const;

export const FirebaseAiFunctionCallingMode = {
  AUTO: 'AUTO',
  ANY: 'ANY',
  NONE: 'NONE',
} as const;

export const FirebaseAiThinkingLevel = {
  MINIMAL: 'MINIMAL',
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
} as const;

export const DEFAULT_FIREBASE_AI_BODY = {
  status: FirebaseAiStatus.UNCONFIGURED,
  configured: false,
  online: true,
  backend: FirebaseAiBackendKind.GOOGLE_AI,
  defaultModel: DEFAULT_FIREBASE_CLOUD_MODEL,
  fastModel: DEFAULT_FIREBASE_FAST_MODEL,
  defaultMode: FirebaseAiInferenceMode.PREFER_IN_CLOUD,
  language: DEFAULT_FIREBASE_AI_LANGUAGE,
  appCheckMode: FirebaseAiAppCheckMode.NONE,
  uid: null,
  pendingAvailability: null,
  pendingReady: null,
  pendingInferred: null,
  pendingStreamed: null,
  pendingUsage: null,
  pendingAborted: null,
  pendingError: null,
} as const;
