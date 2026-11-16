export const __ID__: string = 'llm';
export const AIM: string =
  'Orquestar modelos de lenguaje locales y remotos con streaming, tooling desacoplado y mutación atómica';

export enum LlmStatus {
  NOT_AVAILABLE = 'not-available',
  AVAILABLE = 'available',
  DOWNLOADING = 'downloading',
  READY = 'ready',
  INFERRING = 'inferring',
  STREAMING = 'streaming',
  ERROR = 'error',
}

export type LlmStatusValue = LlmStatus | `${LlmStatus}`;

export const ALL_LLM_STATUSES: readonly LlmStatusValue[] = Object.values(LlmStatus);

export enum LlmProvider {
  LOCAL = 'local',
  REMOTE = 'remote',
}

export type LlmProviderValue = LlmProvider | `${LlmProvider}`;

export const ALL_LLM_PROVIDERS: readonly LlmProviderValue[] = Object.values(LlmProvider);

export enum LlmDriver {
  PROMPT_API = 'prompt-api',
  WASM = 'wasm',
  GEMINI = 'gemini',
  GPT = 'gpt',
  CLAUDE = 'claude',
}

export type LlmDriverValue = LlmDriver | `${LlmDriver}`;

export const ALL_LLM_DRIVERS: readonly LlmDriverValue[] = Object.values(LlmDriver);

export enum LlmRoutingPolicy {
  AUTO = 'auto',
  LOCAL_ONLY = 'local-only',
  LOCAL_FIRST = 'local-first',
  REMOTE_ONLY = 'remote-only',
}

export type LlmRoutingPolicyValue = LlmRoutingPolicy | `${LlmRoutingPolicy}`;

export const ALL_LLM_POLICIES: readonly LlmRoutingPolicyValue[] = Object.values(LlmRoutingPolicy);

export enum LlmIntent {
  AUTO = 'auto',
  FAST = 'fast',
  CONVERSATIONAL = 'conversational',
  REASONING = 'reasoning',
  TOOLING = 'tooling',
  PRIVATE = 'private',
}

export type LlmIntentValue = LlmIntent | `${LlmIntent}`;

export const ALL_LLM_INTENTS: readonly LlmIntentValue[] = Object.values(LlmIntent);

export enum LlmSuitabilityScore {
  IDEAL = 'ideal',
  ADEQUATE = 'adequate',
  INSUFFICIENT = 'insufficient',
  UNSUPPORTED = 'unsupported',
}

export type LlmSuitabilityScoreValue = LlmSuitabilityScore | `${LlmSuitabilityScore}`;

export enum LlmPromptApiAvailability {
  READILY = 'readily',
  AFTER_DOWNLOAD = 'after-download',
  NO = 'no',
}

export type LlmPromptApiAvailabilityValue = LlmPromptApiAvailability | `${LlmPromptApiAvailability}`;

export enum LlmRecommendation {
  PROMPT_API = 'prompt-api',
  WASM_COMPACT = 'wasm-compact',
  REMOTE_FALLBACK = 'remote-fallback',
}

export type LlmRecommendationValue = LlmRecommendation | `${LlmRecommendation}`;

export const SignalType = {
  // Inputs (Verbos de entrada)
  CONFIGURE: 'llm.configure',
  AVAILABLE: 'llm.available',
  DOWNLOAD: 'llm.download',
  CREATE_SESSION: 'llm.create-session',
  INFER: 'llm.infer',
  STREAM: 'llm.stream',
  APPEND: 'llm.append',
  TOOL_RESULT: 'llm.tool-result',
  CANCEL: 'llm.cancel',
  CLEAR: 'llm.clear',
  DESTROY: 'llm.destroy',

  // Outputs (Salidas separadas)
  STATUS: 'llm.status',
  PROGRESS: 'llm.progress',
  SESSION_CREATED: 'llm.session-created',
  RESPONSE: 'llm.response',
  STREAM_CHUNK: 'llm.stream-chunk',
  STREAMED: 'llm.streamed',
  CALL: 'llm.call',
  INTENT: 'llm.intent',
  TOKENS: 'llm.tokens',
  QUOTA: 'llm.quota',
  ERROR: 'llm.error',
} as const;

export const DataType = {
  CONFIGURE_PAYLOAD: 'llm.configure.payload',
  AVAILABLE_PAYLOAD: 'llm.available.payload',
  DOWNLOAD_PAYLOAD: 'llm.download.payload',
  CREATE_SESSION_PAYLOAD: 'llm.create-session.payload',
  INFER_PAYLOAD: 'llm.infer.payload',
  STREAM_PAYLOAD: 'llm.stream.payload',
  APPEND_PAYLOAD: 'llm.append.payload',
  TOOL_RESULT_PAYLOAD: 'llm.tool-result.payload',
  CANCEL_PAYLOAD: 'llm.cancel.payload',
  CLEAR_PAYLOAD: 'llm.clear.payload',
  DESTROY_PAYLOAD: 'llm.destroy.payload',

  STATUS_RESULT: 'llm.status.result',
  PROGRESS_RESULT: 'llm.progress.result',
  SESSION_CREATED_RESULT: 'llm.session-created.result',
  RESPONSE_RESULT: 'llm.response.result',
  STREAM_RESULT: 'llm.stream.result',
  STREAMED_RESULT: 'llm.streamed.result',
  CALL_RESULT: 'llm.call.result',
  INTENT_RESULT: 'llm.intent.result',
  TOKENS_RESULT: 'llm.tokens.result',
  QUOTA_RESULT: 'llm.quota.result',
  ERROR_RESULT: 'llm.error.result',
} as const;

