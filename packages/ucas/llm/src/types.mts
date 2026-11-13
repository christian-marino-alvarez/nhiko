import {
  LlmStatus,
  LlmProvider,
  LlmDriver,
  LlmRoutingPolicy,
  LlmIntent,
  LlmSuitabilityScore,
  LlmPromptApiAvailability,
  LlmRecommendation,
  type LlmStatusValue,
  type LlmProviderValue,
  type LlmDriverValue,
  type LlmRoutingPolicyValue,
  type LlmIntentValue,
  type LlmSuitabilityScoreValue,
  type LlmPromptApiAvailabilityValue,
  type LlmRecommendationValue,
} from './constants.mjs';

export {
  LlmStatus,
  LlmProvider,
  LlmDriver,
  LlmRoutingPolicy,
  LlmIntent,
  LlmSuitabilityScore,
  LlmPromptApiAvailability,
  LlmRecommendation,
};
export type {
  LlmStatusValue,
  LlmProviderValue,
  LlmDriverValue,
  LlmRoutingPolicyValue,
  LlmIntentValue,
  LlmSuitabilityScoreValue,
  LlmPromptApiAvailabilityValue,
  LlmRecommendationValue,
};

export interface LlmSuitability {
  score: LlmSuitabilityScoreValue;
  isLocalFeasible: boolean;
  promptApiStatus: LlmPromptApiAvailabilityValue;
  hasWebGpu: boolean;
  ramGb: number;
  freeStorageMb: number;
  recommendation: LlmRecommendationValue;
}

export interface LlmToolDefinition {
  name: string;
  description: string;
  parameters?: Record<string, unknown>;
}

export interface LlmToolCall {
  callId: string;
  tool: string;
  arguments: Record<string, unknown>;
  supported?: boolean;
  rawCallText?: string;
}

export interface LlmTokenUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  tokensLeft?: number;
}

export interface LlmErrorDetail {
  operation: string;
  message: string;
  code?: string;
}

export interface LlmInitialMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmBody {
  status: LlmStatusValue;
  provider: LlmProviderValue;
  driver: LlmDriverValue;
  policy: LlmRoutingPolicyValue;
  suitability?: LlmSuitability;
  resolvedDriver?: LlmDriverValue;
  resolvedProvider?: LlmProviderValue;
  model?: string;
  apiKey?: string;
  endpoint?: string;
  systemInstruction?: string;
  initialPrompts?: LlmInitialMessage[];
  language?: string;
  temperature?: number;
  topK?: number;
  forceCreateSession?: boolean;
  sessionRequested?: boolean;
  sessionCreated?: boolean;
  downloadProgress?: number;
  downloadLoaded?: number;
  downloadTotal?: number;
  lastPrompt?: string;
  lastResponse?: string;
  activeStreamAccumulated?: string;
  activeToolCall?: LlmToolCall;
  tokenUsage?: LlmTokenUsage;
  lastError?: LlmErrorDetail;
  hasActiveSession?: boolean;
  isCreatingSession?: boolean;
  activeStreamExecutionId?: number;
  activePromptApiStreamReader?: ReadableStreamDefaultReader<string> | null;
  sessionId?: string;
  responseConstraint?: Record<string, unknown>;
  omitResponseConstraintInput?: boolean;
}

// Payloads de Entrada
export interface LlmConfigurePayload {
  provider?: LlmProviderValue;
  driver?: LlmDriverValue;
  policy?: LlmRoutingPolicyValue;
  model?: string;
  apiKey?: string;
  endpoint?: string;
  systemInstruction?: string;
  initialPrompts?: LlmInitialMessage[];
  language?: string;
  temperature?: number;
  topK?: number;
}

export interface LlmAvailablePayload {
  driver?: LlmDriverValue;
  checkHardware?: boolean;
}

export interface LlmDownloadPayload {
  model?: string;
}

export interface LlmCreateSessionPayload {
  sessionId?: string;
  systemInstruction?: string;
  initialPrompts?: LlmInitialMessage[];
  language?: string;
  temperature?: number;
  topK?: number;
  force?: boolean;
}

export interface LlmInferPayload {
  sessionId?: string;
  prompt: string;
  intent?: LlmIntentValue;
  systemInstruction?: string;
  initialPrompts?: LlmInitialMessage[];
  language?: string;
  tools?: LlmToolDefinition[];
  temperature?: number;
  topK?: number;
  maxTokens?: number;
  responseConstraint?: Record<string, unknown>;
  omitResponseConstraintInput?: boolean;
}

export interface LlmStreamPayload {
  sessionId?: string;
  prompt?: string;
  stream?: ReadableStream<any>;
  intent?: LlmIntentValue;
  systemInstruction?: string;
  initialPrompts?: LlmInitialMessage[];
  language?: string;
  tools?: LlmToolDefinition[];
  temperature?: number;
  topK?: number;
  maxTokens?: number;
  responseConstraint?: Record<string, unknown>;
  omitResponseConstraintInput?: boolean;
}

export interface LlmAppendPayload {
  sessionId?: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface LlmToolResultPayload {
  callId: string;
  result: unknown;
  error?: string;
}

export interface LlmCancelPayload {
  reason?: string;
}

export interface LlmClearPayload {
  preserveSystem?: boolean;
}

export interface LlmDestroyPayload {
  reason?: string;
}

// Resultados de Salida
export interface LlmStatusResult {
  status: LlmStatusValue;
  driver: LlmDriverValue;
  provider: LlmProviderValue;
  policy: LlmRoutingPolicyValue;
  suitability?: LlmSuitability;
  resolvedDriver?: LlmDriverValue;
  resolvedProvider?: LlmProviderValue;
  timestamp: number;
}

export interface LlmProgressResult {
  percentage: number;
  loaded?: number;
  total?: number;
}

export interface LlmSessionCreatedResult {
  created: boolean;
  driver: LlmDriverValue;
  sessionId?: string;
  timestamp: number;
}

export interface LlmResponseResult {
  text: string;
  status: 'complete';
  usage?: LlmTokenUsage;
}

export interface LlmStreamResult {
  chunk: string;
  accumulated: string;
  done: boolean;
}

export interface LlmStreamedResult {
  stream: ReadableStream<string>;
  speechStream?: ReadableStream<string>;
  chatStream?: ReadableStream<string>;
  actions?: Promise<any[]>;
}

export interface LlmToolCallResult {
  callId: string;
  tool: string;
  arguments: Record<string, unknown>;
}

export interface LlmTokensResult {
  usage: LlmTokenUsage;
}

export interface LlmErrorResult {
  operation: string;
  message: string;
  code?: string;
}

