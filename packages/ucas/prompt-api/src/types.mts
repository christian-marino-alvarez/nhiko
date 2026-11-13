import {
  PromptApiAvailability,
  type PromptApiAvailabilityValue,
} from './constants.mjs';

export { PromptApiAvailability };
export type { PromptApiAvailabilityValue };

export interface PromptApiSessionEntry {
  session: any;
  systemInstruction?: string;
  initialPromptsSignature?: string;
  sessionLanguage?: string;
  activeAbortController?: AbortController | null;
}

export interface PromptApiBody {
  availability?: PromptApiAvailabilityValue;
  downloadProgress?: number;
  activeSession?: any;
  systemInstruction?: string;
  initialPromptsSignature?: string;
  sessionLanguage?: string;
  activeAbortController?: AbortController | null;
  sessions?: Record<string, PromptApiSessionEntry>;
  activeSessionId?: string;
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
  sessionId?: string;
  systemInstruction?: string;
  initialPrompts?: PromptApiInitialMessage[];
  language?: string;
  temperature?: number;
  topK?: number;
  force?: boolean;
  requestId?: string;
}

export interface PromptApiInferPayload {
  sessionId?: string;
  prompt: string;
  systemInstruction?: string;
  initialPrompts?: PromptApiInitialMessage[];
  language?: string;
  temperature?: number;
  topK?: number;
  responseConstraint?: Record<string, unknown>;
  omitResponseConstraintInput?: boolean;
  requestId?: string;
}

export interface PromptApiStreamPayload {
  sessionId?: string;
  prompt: string;
  systemInstruction?: string;
  initialPrompts?: PromptApiInitialMessage[];
  language?: string;
  temperature?: number;
  topK?: number;
  responseConstraint?: Record<string, unknown>;
  omitResponseConstraintInput?: boolean;
  requestId?: string;
}

export interface PromptApiAppendPayload {
  sessionId?: string;
  content: string;
  role?: 'user' | 'assistant' | 'system';
}

export interface PromptApiAbortPayload {
  sessionId?: string;
  requestId?: string;
  reason?: string;
}

export interface PromptApiDestroyPayload {
  sessionId?: string;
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
  sessionId?: string;
  requestId?: string;
}

export interface PromptApiInferredResult {
  text: string;
  sessionId?: string;
  requestId?: string;
  promptTokens?: number;
  completionTokens?: number;
}

export interface PromptApiStreamedResult {
  stream: ReadableStream<string> | AsyncIterable<string>;
  sessionId?: string;
  requestId?: string;
}

export interface PromptApiErrorResult {
  operation: string;
  message: string;
  code?: string;
  sessionId?: string;
  requestId?: string;
}
