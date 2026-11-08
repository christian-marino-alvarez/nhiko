import type { AssistantStatusValue } from './constants.mjs';

export type AssistantStatus = AssistantStatusValue;

export interface AssistantBody {
  status: AssistantStatus;
  speechText?: string;
  thoughtPrompt?: string;
  thoughtResult?: string;
  typedText?: string;
  navigationUrl?: string;
  navigationTarget?: string;
  waitReason?: string;
  listenLanguage?: string;
  listenContinuous?: boolean;
  listenedTranscript?: string;
  lastError?: { operation: string; message: string };
}

export interface AssistantDownloadPayload {
  model?: string;
}

export interface AssistantPreparePayload {
  language?: string;
}

export interface AssistantSpeakPayload {
  text: string;
  voice?: string;
  rate?: number;
}

export interface AssistantThinkPayload {
  prompt: string;
  context?: Record<string, unknown>;
}

export interface AssistantWaitPayload {
  reason?: string;
}

export interface AssistantTypePayload {
  text: string;
}

export interface AssistantNavigatePayload {
  url: string;
  target?: string;
}

export interface AssistantListenPayload {
  language?: string;
  continuous?: boolean;
}

export interface AssistantStatusResult {
  status: AssistantStatus;
  timestamp: number;
}

export interface AssistantSpeakResult {
  text: string;
  status: 'speaking' | 'spoken';
}

export interface AssistantThinkResult {
  prompt: string;
  result?: string;
  status: 'thinking' | 'thought';
}

export interface AssistantTypeResult {
  text: string;
  status: 'typing' | 'typed';
}

export interface AssistantNavigateResult {
  url: string;
  target?: string;
  status: 'navigating' | 'navigated';
}

export interface AssistantListenResult {
  status: 'listening' | 'listened';
  language?: string;
  transcript?: string;
}

export interface AssistantErrorResult {
  operation: string;
  message: string;
}

