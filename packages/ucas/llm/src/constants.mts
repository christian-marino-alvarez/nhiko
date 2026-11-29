export const __ID__: string = 'llm';
export const AIM: string =
  'Orchestrate local and remote language models with incremental context appends, streaming, and decoupled tooling';
export const MAX_CLOUD_HISTORY_MESSAGES = 12;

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

export enum LlmProvider {
  LOCAL = 'local',
  REMOTE = 'remote',
}

export type LlmProviderValue = LlmProvider | `${LlmProvider}`;

export enum LlmDriver {
  PROMPT_API = 'prompt-api',
  GEMINI = 'gemini',
}

export type LlmDriverValue = LlmDriver | `${LlmDriver}`;

export enum LlmRoutingPolicy {
  AUTO = 'auto',
  LOCAL_ONLY = 'local-only',
  LOCAL_FIRST = 'local-first',
  REMOTE_FIRST = 'remote-first',
  REMOTE_ONLY = 'remote-only',
}

export type LlmRoutingPolicyValue = LlmRoutingPolicy | `${LlmRoutingPolicy}`;

export enum LlmIntent {
  AUTO = 'auto',
  FAST = 'fast',
  CONVERSATIONAL = 'conversational',
  REASONING = 'reasoning',
  TOOLING = 'tooling',
  PRIVATE = 'private',
}

export type LlmIntentValue = LlmIntent | `${LlmIntent}`;

export enum LlmThinkingLevel {
  MINIMAL = 'MINIMAL',
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
}

export type LlmThinkingLevelValue = LlmThinkingLevel | `${LlmThinkingLevel}`;

export interface LlmIntentParameterProfile {
  readonly temperature: number;
  readonly topK: number;
  readonly thinkingLevel?: LlmThinkingLevelValue;
  readonly maxTokens?: number;
}

export const LLM_INTENT_PARAMETER_PROFILES: Readonly<Record<LlmIntent, LlmIntentParameterProfile>> = {
  [LlmIntent.TOOLING]: {
    temperature: 0,
    topK: 1,
    thinkingLevel: LlmThinkingLevel.MINIMAL,
    maxTokens: 512,
  },
  [LlmIntent.REASONING]: {
    temperature: 0.2,
    topK: 16,
    thinkingLevel: LlmThinkingLevel.MEDIUM,
    maxTokens: 1024,
  },
  [LlmIntent.CONVERSATIONAL]: {
    temperature: 0.72,
    topK: 32,
    thinkingLevel: LlmThinkingLevel.MINIMAL,
    maxTokens: 512,
  },
  [LlmIntent.FAST]: {
    temperature: 0.2,
    topK: 16,
    thinkingLevel: LlmThinkingLevel.MINIMAL,
    maxTokens: 320,
  },
  [LlmIntent.PRIVATE]: {
    temperature: 0.62,
    topK: 30,
  },
  [LlmIntent.AUTO]: {
    temperature: 0.62,
    topK: 30,
  },
};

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

export type LlmPromptApiAvailabilityValue =
  | LlmPromptApiAvailability
  | `${LlmPromptApiAvailability}`;

export enum LlmRecommendation {
  PROMPT_API = 'prompt-api',
  REMOTE_FALLBACK = 'remote-fallback',
}

export type LlmRecommendationValue = LlmRecommendation | `${LlmRecommendation}`;

export const SignalType = {
  CONFIGURE: 'llm.configure',
  AVAILABLE: 'llm.available',
  DOWNLOAD: 'llm.download',
  CREATE_SESSION: 'llm.create-session',
  INFER: 'llm.infer',
  STREAM: 'llm.stream',
  APPEND: 'llm.append',
  CANCEL: 'llm.cancel',
  CLEAR: 'llm.clear',
  DESTROY: 'llm.destroy',

  STATUS: 'llm.status',
  PROGRESS: 'llm.progress',
  SESSION_CREATED: 'llm.session-created',
  RESPONSE: 'llm.response',
  STREAM_CHUNK: 'llm.stream-chunk',
  STREAMED: 'llm.streamed',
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
  CANCEL_PAYLOAD: 'llm.cancel.payload',
  CLEAR_PAYLOAD: 'llm.clear.payload',
  DESTROY_PAYLOAD: 'llm.destroy.payload',

  STATUS_RESULT: 'llm.status.result',
  PROGRESS_RESULT: 'llm.progress.result',
  SESSION_CREATED_RESULT: 'llm.session-created.result',
  RESPONSE_RESULT: 'llm.response.result',
  STREAM_RESULT: 'llm.stream.result',
  STREAMED_RESULT: 'llm.streamed.result',
  INTENT_RESULT: 'llm.intent.result',
  TOKENS_RESULT: 'llm.tokens.result',
  QUOTA_RESULT: 'llm.quota.result',
  ERROR_RESULT: 'llm.error.result',
} as const;
