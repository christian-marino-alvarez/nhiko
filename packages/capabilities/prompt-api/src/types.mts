import {
  PromptApiAvailability,
  type PromptApiAvailabilityValue,
} from './constants.mjs';

export { PromptApiAvailability };
export type { PromptApiAvailabilityValue };

export interface PromptApiBridgeRequest {
  event: string;
  value?: unknown;
}

export interface PromptApiBody {
  availability?: PromptApiAvailabilityValue;
  downloadProgress?: number;
  availabilityEventId?: number;
  lastAvailabilityResult?: PromptApiAvailabilityResult;
  progressEventId?: number;
  lastProgressResult?: PromptApiProgressResult;
  activeSession?: any;
  baseSession?: any;
  draftCloneSession?: any;
  draftCloneEpoch?: number;
  systemInstruction?: string;
  initialPromptsSignature?: string;
  lastSeedPrompts?: PromptApiInitialMessage[];
  sessionLanguage?: string;
  sessionCreatedEventId?: number;
  lastSessionCreatedResult?: PromptApiSessionCreatedResult;
  inferredEventId?: number;
  lastInferredResult?: PromptApiInferredResult;
  quotaEventId?: number;
  lastQuotaResult?: PromptApiQuotaResult;
  streamedEventId?: number;
  pendingStreamedResult?: PromptApiStreamedResult;
  errorEventId?: number;
  bridgeRequestId?: number;
  pendingBridgeRequest?: PromptApiBridgeRequest;
  activeAbortController?: AbortController | null;
  lastAppendKey?: string | null;
  isStreamingActive?: boolean;
  isAppendingActive?: boolean;
  isInferringActive?: boolean;
  isCreatingSession?: boolean;
  pendingAppends?: readonly PromptApiAppendPayload[];
  pendingStreamPayload?: PromptApiStreamPayload | null;
  pendingInferPayload?: PromptApiInferPayload | null;
  isolatedBridge?: boolean;
  lastError?: PromptApiErrorResult;
}

export interface PromptApiInitialMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

// Payloads de Entrada
export interface PromptApiCheckAvailabilityPayload {
  force?: boolean;
}

export interface PromptApiDownloadPayload {
  signalId?: string;
}

export interface PromptApiCreateSessionPayload {
  systemInstruction?: string;
  initialPrompts?: PromptApiInitialMessage[];
  language?: string;
  temperature?: number;
  topK?: number;
  force?: boolean;
  cloneFromBase?: boolean;
  resetBase?: boolean;
  seedPrompts?: PromptApiInitialMessage[];
  isolatedBridge?: boolean;
  requestId?: string;
}

export interface PromptApiQuotaResult {
  inputUsage: number;
  inputQuota: number;
  ratio: number;
  overflow: boolean;
  timestamp: number;
}

export interface PromptApiInferPayload {
  prompt: string;
  systemInstruction?: string;
  initialPrompts?: PromptApiInitialMessage[];
  language?: string;
  temperature?: number;
  topK?: number;
  responseConstraint?: Record<string, unknown>;
  omitResponseConstraintInput?: boolean;
  useFreshClone?: boolean;
  imageDataUrl?: string;
  requestId?: string;
}

export interface PromptApiStreamPayload {
  prompt: string;
  fallbackPrompt?: string;
  systemInstruction?: string;
  initialPrompts?: PromptApiInitialMessage[];
  language?: string;
  temperature?: number;
  topK?: number;
  responseConstraint?: Record<string, unknown>;
  omitResponseConstraintInput?: boolean;
  useFreshClone?: boolean;
  adoptDraftClone?: boolean;
  requestId?: string;
}

export interface PromptApiAppendPayload {
  content: string;
  role?: 'user' | 'assistant' | 'system';
  useFreshClone?: boolean;
  resetDraftClone?: boolean;
}

export interface PromptApiAbortPayload {
  requestId?: string;
  reason?: string;
}

export interface PromptApiDestroyPayload {
  reason?: string;
}

// Resultados de Salida
export interface PromptApiAvailabilityResult {
  availability: PromptApiAvailabilityValue;
  supported: boolean;
  timestamp: number;
}

export interface PromptApiProgressResult {
  loaded: number;
  total: number;
  percentage: number;
}

export interface PromptApiSessionCreatedResult {
  created: boolean;
  timestamp: number;
  requestId?: string;
}

export interface PromptApiInferredResult {
  text: string;
  requestId?: string;
  promptTokens?: number;
  completionTokens?: number;
}

export interface PromptApiStreamedResult {
  stream: ReadableStream<string> | AsyncIterable<string>;
  requestId?: string;
}

export interface PromptApiErrorResult {
  operation: string;
  message: string;
  code?: string;
  requestId?: string;
}
