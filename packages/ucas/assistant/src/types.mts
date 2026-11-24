import type { z } from 'zod';
import type {
  SessionMemoryRotateQuotaPayload,
  SessionTurn,
  SessionWorkflowStateName,
} from '@nhiko/capability-session-memory/types';
import type {
  WorkflowResetPayload,
  WorkflowState,
  WorkflowStateName,
} from '@nhiko/capability-workflow/types';
import type { DispatcherDispatchPayload } from '@nhiko/uca-dispatcher/types';
import type { AssistantStatusValue } from './constants.mjs';
import type {
  assistantAppendPayloadSchema,
  assistantAvailableResultSchema,
  assistantCheckSuitabilityPayloadSchema,
  assistantConfigurePayloadSchema,
  assistantDownloadPayloadSchema,
  assistantErrorSchema,
  assistantListenPayloadSchema,
  assistantListenResultSchema,
  assistantPreparePayloadSchema,
  assistantProgressResultSchema,
  assistantResponseResultSchema,
  assistantSpeakPayloadSchema,
  assistantSpeakResultSchema,
  assistantStateUpdateSchema,
  assistantStatusResultSchema,
  assistantSuitabilityResultSchema,
  assistantThinkPayloadSchema,
  assistantThinkResultSchema,
  assistantTurnOutputDeltaSchema,
  assistantTurnResponseSchema,
  assistantTypePayloadSchema,
  assistantTypeResultSchema,
  assistantWaitPayloadSchema,
  ResolveContextualSystemInstructionOptions,
  rulesSchema,
  sessionSchema,
} from './schema.mjs';

export type AssistantStatus = AssistantStatusValue;

export interface AssistantInitialPromptMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export type AssistantTurnOutputDelta = z.infer<typeof assistantTurnOutputDeltaSchema>;
export type AssistantStateUpdate = z.infer<typeof assistantStateUpdateSchema>;
export type AssistantTurnResponse = z.infer<typeof assistantTurnResponseSchema>;

export type AssistantDownloadPayload = z.infer<typeof assistantDownloadPayloadSchema>;
export type AssistantPreparePayload = z.infer<typeof assistantPreparePayloadSchema>;
export type AssistantSpeakPayload = z.infer<typeof assistantSpeakPayloadSchema>;
export type AssistantThinkPayload = z.infer<typeof assistantThinkPayloadSchema>;
export type AssistantWaitPayload = z.infer<typeof assistantWaitPayloadSchema>;
export type AssistantTypePayload = z.infer<typeof assistantTypePayloadSchema>;
export type AssistantListenPayload = z.infer<typeof assistantListenPayloadSchema>;
export type AssistantConfigurePayload = z.infer<typeof assistantConfigurePayloadSchema>;
export type AssistantCheckSuitabilityPayload = z.infer<typeof assistantCheckSuitabilityPayloadSchema>;
export type AssistantAppendPayload = z.infer<typeof assistantAppendPayloadSchema>;

export type AssistantStatusResult = z.infer<typeof assistantStatusResultSchema>;
export type AssistantSpeakResult = z.infer<typeof assistantSpeakResultSchema>;
export type AssistantThinkResult = z.infer<typeof assistantThinkResultSchema>;
export type AssistantTypeResult = z.infer<typeof assistantTypeResultSchema>;
export type AssistantListenResult = z.infer<typeof assistantListenResultSchema>;
export type AssistantErrorResult = z.infer<typeof assistantErrorSchema>;
export type AssistantProgressResult = z.infer<typeof assistantProgressResultSchema>;
export type AssistantAvailableResult = z.infer<typeof assistantAvailableResultSchema>;
export type AssistantSuitabilityResult = z.infer<typeof assistantSuitabilityResultSchema>;
export type AssistantResponseResult = z.infer<typeof assistantResponseResultSchema>;

export interface AssistantStreamResult {
  chunk: string;
  accumulated: string;
  done: boolean;
}

export type RulesConfig = z.infer<typeof rulesSchema>;
export type ConversationSession = z.infer<typeof sessionSchema>;
export type AssistantSessionStatus = SessionWorkflowStateName;
export type { ResolveContextualSystemInstructionOptions };

export interface AssistantBody {
  status: AssistantStatus;
  systemInstruction?: string;
  initialPrompts?: AssistantInitialPromptMessage[];
  configuredPolicy?: 'auto' | 'local-only' | 'local-first' | 'remote-only';
  configuredIntent?: 'auto' | 'fast' | 'conversational' | 'reasoning' | 'tooling' | 'private';
  configureRequestId?: number;
  isExploring?: boolean;
  isPipClosed?: boolean;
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
  pendingPriorSpokenText?: string;
  thoughtPriorSpokenText?: string;
  thoughtPrompt?: string;
  thoughtResult?: string;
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
  hasSavedUserData?: boolean;
  interrupted?: boolean;
  isUserSpeaking?: boolean;
  lastUserVoiceAt?: number;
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
  workflowState?: WorkflowState;
  previousWorkflowStateName?: WorkflowStateName;
  pendingTurnPurpose?: string | null;
  pendingTurnGatesMet?: string[];
  workflowTransitionEventId?: number;
  pendingWorkflowTransitionPayload?: WorkflowState | null;
  workflowResetEventId?: number;
  pendingWorkflowResetPayload?: WorkflowResetPayload | null;
  dispatcherDispatchEventId?: number;
  pendingDispatcherDispatchPayload?: DispatcherDispatchPayload | null;
  hearingTurnResetToken?: number;
}
