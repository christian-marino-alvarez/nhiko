import {
  PromptApiAvailability,
  type PromptApiAvailabilityValue,
} from './constants.mjs';

export { PromptApiAvailability };
export type { PromptApiAvailabilityValue };

export interface PromptApiBody {
  availability?: PromptApiAvailabilityValue;
  downloadProgress?: number;
  activeSession?: boolean;
  lastError?: PromptApiErrorResult;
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
  language?: string;
  temperature?: number;
  topK?: number;
  requestId?: string;
}

export interface PromptApiInferPayload {
  prompt: string;
  systemInstruction?: string;
  temperature?: number;
  topK?: number;
  requestId?: string;
}

export interface PromptApiStreamPayload {
  prompt: string;
  systemInstruction?: string;
  temperature?: number;
  topK?: number;
  requestId?: string;
}

export interface PromptApiAppendPayload {
  content: string;
  role?: 'user' | 'assistant' | 'system';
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
