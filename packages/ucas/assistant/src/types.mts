import type { z } from 'zod';
import type {
  SessionMemoryRotateQuotaPayload,
  SessionTurn,
  SessionWorkflowStateName,
} from '@nhiko/capability-session-memory/types';
import type {
  TurnCoordinatorEvaluateIntentPayload,
  TurnCoordinatorPrepareTurnPayload,
  TurnCoordinatorSpokenCompletedPayload,
  TurnCoordinatorSyncRuntimePayload,
} from '@nhiko/uca-turn-coordinator/types';
import type { AssistantStatusValue } from './constants.mjs';
import type {
  ContextualRules,
  ConversationalState,
  ResolveContextualSystemInstructionOptions,
  rulesSchema,
  sessionSchema,
} from './schema.mjs';

export type AssistantStatus = AssistantStatusValue;

export interface AssistantInitialPromptMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AssistantBody {
  status: AssistantStatus;
  systemInstruction?: string;
  initialPrompts?: AssistantInitialPromptMessage[];
  configuredPolicy?: 'auto' | 'local-only' | 'local-first' | 'remote-only';
  configuredIntent?: 'auto' | 'fast' | 'conversational' | 'reasoning' | 'tooling' | 'private';
  configureRequestId?: number;
  isExploring?: boolean;
  isPipClosed?: boolean;
  isTurnIntentPending?: boolean;
  isPendingNavigationTurn?: boolean;
  hasCoordinatorPendingFeedback?: boolean;
  activeResponseConstraint?: Record<string, unknown>;
  activeExpectIntent?: boolean;
  downloadModel?: string;
  downloadRequestId?: number;
  sessionRequested?: boolean;
  sessionRequestId?: number;
  sessionRotateRequestId?: number;
  sessionRecreateMode?: 'clone' | 'reset';
  hasInitializedExploreSession?: boolean;
  pendingSeedPrompts?: AssistantInitialPromptMessage[];
  assistantSession?: ConversationSession;
  conversationTurns?: SessionTurn[];
  sessionSummary?: string;
  quotaRotateEventId?: number;
  pendingQuotaRotatePayload?: SessionMemoryRotateQuotaPayload | null;
  sessionRotationConfirmedId?: number;
  sessionRotationResetId?: number;
  summaryInjectRequestId?: number;
  pendingSummaryInject?: boolean;
  thinkRequestId?: number;
  speakRequestId?: number;
  appendRequestId?: number;
  pendingAppendPayload?: { content: string; role: 'system' | 'user' | 'assistant' };
  responseId?: number;
  suitabilityCheckId?: number;
  availableSyncId?: number;
  startupSyncId?: number;
  speechText?: string;
  thoughtPrompt?: string;
  thoughtResult?: string;
  isFeedbackTurn?: boolean;
  lastFinalizedUserText?: string | null;
  pendingAbortedUserText?: string | null;
  typedText?: string;
  waitReason?: string;
  listenLanguage?: string;
  listenContinuous?: boolean;
  listenDeviceId?: string;
  hearingStartRequestId?: number;
  configuredVoiceLanguage?: string;
  voiceSetupRequestId?: number;
  listenedTranscript?: string;
  suitability?: AssistantSuitabilityResult;
  hasIntroduced?: boolean;
  interrupted?: boolean;
  isUserSpeaking?: boolean;
  lastUserVoiceAt?: number;
  activeStreamAbortController?: AbortController | null;
  pendingHearingLlmStream?: ReadableStream<unknown> | null;
  pendingHearingUiStream?: ReadableStream<unknown> | null;
  hearingStreamId?: number;
  pendingVoiceStream?: ReadableStream<string> | null;
  pendingPipStream?: ReadableStream<string> | null;
  pendingHearingFeedStream?: ReadableStream<string> | null;
  llmStreamedId?: number;
  speakingTimestamp?: number;
  spokenTimestamp?: number;
  lastVoiceError?: string;
  lastError?: { operation: string; message: string };
  availableResult?: AssistantAvailableResult;
  progressResult?: AssistantProgressResult;
  lastCall?: AssistantCallResult;
  coordinatorSyncId?: number;
  pendingCoordinatorSyncPatch?: Partial<TurnCoordinatorSyncRuntimePayload> | null;
  coordinatorPrepareTurnEventId?: number;
  pendingCoordinatorPrepareTurnPayload?: TurnCoordinatorPrepareTurnPayload | null;
  coordinatorIntentEventId?: number;
  pendingCoordinatorIntentPayload?: TurnCoordinatorEvaluateIntentPayload | null;
  coordinatorSpokenEventId?: number;
  pendingCoordinatorSpokenPayload?: TurnCoordinatorSpokenCompletedPayload | null;
  exploreResponseConstraint?: Record<string, unknown> | null;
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
  name?: string;
  args?: Record<string, unknown>;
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
export type AssistantSessionStatus = SessionWorkflowStateName;
export type {
  ContextualRules,
  ConversationalState,
  ResolveContextualSystemInstructionOptions,
};
