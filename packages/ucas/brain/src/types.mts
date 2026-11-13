import type { LlmStreamedResult } from '@nhiko/uca-llm/types';

export interface BrainInitialPromptMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface BrainBody {
  status: 'idle' | 'preparing' | 'ready' | 'thinking' | 'streaming';
  sessionReady?: boolean;
  language?: string;
  systemInstruction?: string;
  initialPrompts?: BrainInitialPromptMessage[];
  forceCreateSession?: boolean;
  thoughtPrompt?: string;
  lastLeadIn?: string;
  lastError?: string;
}

export interface BrainPreparePayload {
  language?: string;
  systemInstruction?: string;
  initialPrompts?: BrainInitialPromptMessage[];
  force?: boolean;
}

export interface BrainStreamPayload {
  stream: ReadableStream<{ isFinal: boolean; delta: string; accumulated?: string }>;
  language?: string;
  systemInstruction?: string;
  initialPrompts?: BrainInitialPromptMessage[];
}

export interface BrainInferPayload {
  prompt: string;
  leadIn?: string;
  language?: string;
  systemInstruction?: string;
  initialPrompts?: BrainInitialPromptMessage[];
}

export interface BrainAppendPayload {
  text: string;
}

export interface BrainStreamedResult extends LlmStreamedResult {
  hasLeadIn?: boolean;
}

export interface BrainResponseResult {
  text?: string;
  speakText?: string;
  chatText?: string;
  actions?: unknown[];
}

