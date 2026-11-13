import type { AssistantStatusValue } from './constants.mjs';
import type { z } from 'zod';
import type {
  rulesSchema,
  sessionSchema,
  navigationSessionSchema,
  NavigationGeolocation,
  NavigationWindowInfo,
  NavigationOpenTab,
  ContextualRules,
  ConversationalState,
  ResolveContextualSystemInstructionOptions,
  assistantActionItemSchema,
  assistantResponseSchema,
  assistantTranscriptResultSchema,
} from './schema.mjs';
import type { PageActionCatalog } from '@nhiko/capability-dom/types';

export type AssistantStatus = AssistantStatusValue;

export interface AssistantInitialPromptMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AssistantBody {
  status: AssistantStatus;
  systemInstruction?: string;
  initialPrompts?: AssistantInitialPromptMessage[];
  sessionRequested?: boolean;
  speechText?: string;
  thoughtPrompt?: string;
  thoughtTargetModel?: 'reflex' | 'brain';
  thoughtContext?: Record<string, unknown>;
  thoughtResult?: string;
  typedText?: string;
  navigationUrl?: string;
  navigationTarget?: string;
  waitReason?: string;
  listenLanguage?: string;
  listenContinuous?: boolean;
  listeningEnabled?: boolean;
  configuredVoiceLanguage?: string;
  listenedTranscript?: string;
  suitability?: AssistantSuitabilityResult;
  hasIntroduced?: boolean;
  interrupted?: boolean;
  activeStreamAbortController?: AbortController | null;
  speakingTimestamp?: number;
  spokenTimestamp?: number;
  brainSessionReady?: boolean;
  brainReady?: boolean;
  reflexReady?: boolean;
  activeBridgeWriter?: WritableStreamDefaultWriter<string> | null;
  activeBridgeVoiceStream?: ReadableStream<string>;
  activeBridgeChatStream?: ReadableStream<string>;
  activeBridgeHearingStream?: ReadableStream<string>;
  reflexRequestPayload?: any;
  fastPathVoiceStream?: ReadableStream<string>;
  fastPathChatStream?: ReadableStream<string>;
  fastPathHearingStream?: ReadableStream<string>;
  fastPathSessionId?: number;
  hearingUiStream?: ReadableStream<any>;
  hearingBrainStream?: ReadableStream<any>;
  hearingStreamSessionId?: number;
  reflexDone?: boolean;
  leadInText?: string;
  launchBrainSessionRequested?: boolean;
  lastVoiceError?: string;
  lastError?: { operation: string; message: string };
  availableResult?: AssistantAvailableResult;
  progressResult?: AssistantProgressResult;
  navigatedResult?: AssistantNavigateResult;
  navigationSession?: NavigationSession;
  pageActionCatalog?: PageActionCatalog;
  lastCall?: AssistantCallResult;
  lastInjectedTabsSummary?: string;
}

export interface AssistantDownloadPayload {
  model?: string;
}

export interface AssistantPreparePayload {
  language?: string;
  systemInstruction?: string;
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
  deviceId?: string;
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
  title?: string;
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

export interface AssistantConfigurePayload {
  intent?: 'auto' | 'fast' | 'conversational' | 'reasoning' | 'tooling' | 'private';
  policy?: 'auto' | 'local-only' | 'local-first' | 'remote-only';
  systemInstruction?: string;
  language?: string;
}

export interface AssistantAppendPayload {
  content: string;
  role?: 'system' | 'user' | 'assistant';
}

export interface AssistantProgressResult {
  percentage: number;
  loaded?: number;
  total?: number;
}

export interface AssistantAvailableResult {
  available: boolean;
  status: string;
  isLocalFeasible?: boolean;
}

export interface AssistantStreamResult {
  chunk: string;
  accumulated: string;
  done: boolean;
}

export interface AssistantCallResult {
  callId: string;
  tool: string;
  arguments: Record<string, unknown>;
  supported: boolean;
  rawCallText?: string;
}

export interface AssistantCheckSuitabilityPayload {}

export interface AssistantSuitabilityResult {
  score: string;
  isLocalFeasible: boolean;
  promptApiStatus: string;
  hasWebGpu: boolean;
  ramGb: number;
  freeStorageMb: number;
  recommendation: string;
}

export interface AssistantResponseResult {
  speakText: string;
  status: AssistantStatus;
  call?: AssistantCallResult;
}

export type RulesConfig = z.infer<typeof rulesSchema>;
export type ConversationSession = z.infer<typeof sessionSchema>;
export type NavigationSession = z.infer<typeof navigationSessionSchema>;
export type {
  NavigationGeolocation,
  NavigationWindowInfo,
  NavigationOpenTab,
  ContextualRules,
  ConversationalState,
  ResolveContextualSystemInstructionOptions,
};
export type AssistantActionItem = z.infer<typeof assistantActionItemSchema>;
export type AssistantResponse = z.infer<typeof assistantResponseSchema>;
export type AssistantTranscriptResult = z.infer<typeof assistantTranscriptResultSchema>;

