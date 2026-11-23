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
  inputSchema?: Record<string, unknown>;
  parameters?: Record<string, unknown>;
}

export interface LlmToolCall {
  callId: string;
  name?: string;
  args?: Record<string, unknown>;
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
  seedPrompts?: LlmInitialMessage[];
  language?: string;
  temperature?: number;
  topK?: number;
  sessionRequested?: boolean;
  sessionCreationId?: number;
  forceRecreateSession?: boolean;
  cloneFromBaseSession?: boolean;
  resetBaseSession?: boolean;
  sessionCreated?: boolean;
  pendingStreamPrompt?: string;
  retriedLastPromptOnError?: boolean;
  pendingAppends?: string[];
  pendingAppendFlushText?: string;
  appendFlushId?: number;
  pendingStreamedResult?: LlmStreamedResult | null;
  streamedEventId?: number;
  downloadProgress?: number;
  downloadLoaded?: number;
  downloadTotal?: number;
  lastPrompt?: string;
  lastResponse?: string;
  responseEventId?: number;
  activeStreamAccumulated?: string;
  activeToolCall?: LlmToolCall;
  tokenUsage?: LlmTokenUsage;
  lastError?: LlmErrorDetail;
  hasActiveSession?: boolean;
  isCreatingSession?: boolean;
  isolatedBridge?: boolean;
  activeInferExecutionId?: number;
  pendingInferPayload?: LlmInferPayload | null;
  pendingResolvedIntent?: LlmIntentResult | null;
  resolvedIntentEventId?: number;
  pendingToolCall?: LlmToolCallResult | null;
  pendingToolCalls?: LlmToolCallResult[];
  toolCallEventId?: number;
  availabilityCheckId?: number;
  activeStreamExecutionId?: number;
  cancelExecutionId?: number;
  activePromptApiStreamReader?: ReadableStreamDefaultReader<string> | null;
  responseConstraint?: Record<string, unknown>;
  omitResponseConstraintInput?: boolean;
  expectIntent?: boolean;
  firebaseConfigured?: boolean;
  firebaseReady?: boolean;
  firebaseOnline?: boolean;
  firebaseConfigureExecutionId?: number;
  firebaseInferExecutionId?: number;
  firebaseStreamExecutionId?: number;
  firebaseCancelExecutionId?: number;
  pendingFirebaseOperation?: 'infer' | 'stream' | null;
  lastIntent?: LlmIntentValue;
  lastInferenceSource?: 'on_device' | 'in_cloud';
  lastModel?: string;
  sessionCreatedEventId?: number;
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
  seedPrompts?: LlmInitialMessage[];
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
  systemInstruction?: string;
  initialPrompts?: LlmInitialMessage[];
  seedPrompts?: LlmInitialMessage[];
  language?: string;
  temperature?: number;
  topK?: number;
  force?: boolean;
  cloneFromBase?: boolean;
  resetBase?: boolean;
  isolatedBridge?: boolean;
}

export interface LlmInferPayload {
  prompt: string;
  intent?: LlmIntentValue;
  systemInstruction?: string;
  initialPrompts?: LlmInitialMessage[];
  seedPrompts?: LlmInitialMessage[];
  language?: string;
  tools?: LlmToolDefinition[];
  temperature?: number;
  topK?: number;
  maxTokens?: number;
  responseConstraint?: Record<string, unknown>;
  omitResponseConstraintInput?: boolean;
  useFreshClone?: boolean;
  imageDataUrl?: string;
}

export interface LlmStreamPayload {
  prompt?: string;
  stream?: ReadableStream<any>;
  intent?: LlmIntentValue;
  systemInstruction?: string;
  initialPrompts?: LlmInitialMessage[];
  seedPrompts?: LlmInitialMessage[];
  language?: string;
  tools?: LlmToolDefinition[];
  temperature?: number;
  topK?: number;
  maxTokens?: number;
  responseConstraint?: Record<string, unknown>;
  omitResponseConstraintInput?: boolean;
  expectIntent?: boolean;
}

export interface LlmAppendPayload {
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
  timestamp: number;
}

export interface LlmResponseResult {
  text: string;
  status: 'complete';
  usage?: LlmTokenUsage;
  inferenceSource?: 'on_device' | 'in_cloud';
  driver?: LlmDriverValue;
  model?: string;
}

export interface LlmStreamResult {
  chunk: string;
  accumulated: string;
  done: boolean;
}

export interface LlmIntentResult {
  purpose: string;
  context: string;
  workflowState?: 'analize' | 'speak' | 'navigate' | 'interaction';
  state?: {
    name: 'analize' | 'speak' | 'navigate' | 'interaction';
    status: 'pending' | 'ready' | 'done' | 'blocked';
    transition: 'analize' | 'speak' | 'navigate' | 'interaction' | null;
  };
  requirements?: Record<string, unknown>;
}

export interface LlmStreamedResult {
  stream: ReadableStream<string>;
  speechStream?: ReadableStream<string>;
  chatStream?: ReadableStream<string>;
  inferenceSource?: 'on_device' | 'in_cloud';
  driver?: LlmDriverValue;
}

export interface LlmToolCallResult {
  callId: string;
  name?: string;
  args?: Record<string, unknown>;
  tool: string;
  arguments: Record<string, unknown>;
}

export interface LlmTokensResult {
  usage: LlmTokenUsage;
}

export interface LlmQuotaResult {
  inputUsage: number;
  inputQuota: number;
  ratio: number;
  overflow: boolean;
  timestamp: number;
}

export interface LlmErrorResult {
  operation: string;
  message: string;
  code?: string;
}

