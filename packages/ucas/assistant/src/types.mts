import type { AssistantStatusValue } from './constants.mjs';
import type { z } from 'zod';
import type {
  workflowStateNameSchema,
  workflowStateTurnSchema,
  workflowStateMachineSchema,
  rulesSchema,
  sessionSchema,
  ContextualRules,
  ConversationalState,
  ResolveContextualSystemInstructionOptions,
  assistantResponseSchema,
} from './schema.mjs';
import type { PageActionCatalog, DomChangedPayload } from '@nhiko/capability-dom/types';
import type {
  NavigationSession,
  NavigationChangedPayload,
  NavigationGetDomPayload,
} from '@nhiko/uca-navigation/types';
import type {
  WorkflowConfigurePayload,
  WorkflowTransitionPayload,
  WorkflowSyncNavigationPayload,
  WorkflowPrepareTurnPayload,
} from '@nhiko/capability-workflow/types';

export type AssistantStatus = AssistantStatusValue;

export interface AssistantInitialPromptMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AssistantNavigationIntent {
  domain?: 'navigation' | 'page_interaction' | 'user_data' | 'report' | 'mixed';
  purpose: string;
  context: string;
  workflowState?: WorkflowStateName;
  state?: WorkflowStateTurn;
  stateTurn?: WorkflowStateTurn;
  assistantOffer?: string;
  requirements?: Record<string, unknown>;
  sessionId?: string | null;
  navigationId?: string | null;
}

export interface NavigationPageReadyPayload {
  url: string;
  title?: string;
  intent?: AssistantNavigationIntent | null;
  actionCount?: number;
  forms?: Array<{
    id?: string;
    name?: string;
    type?: string;
    label?: string;
    placeholder?: string;
    value?: string;
    options?: string[];
  }>;
  links?: Array<{
    text: string;
    href: string;
  }>;
  images?: Array<{
    alt: string;
    src?: string;
  }>;
  texts?: string[];
  clickable?: string[];
  listings?: Array<{
    title: string;
    price?: string;
    details?: string;
    href?: string;
  }>;
  timestamp: number;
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
  turnOriginWorkflowState?: WorkflowStateName | null;
  pendingPlannedState?: WorkflowStateName | null;
  downloadModel?: string;
  downloadRequestId?: number;
  sessionRequested?: boolean;
  sessionRequestId?: number;
  sessionRotateRequestId?: number;
  sessionRecreateMode?: 'clone' | 'reset';
  hasInitializedExploreSession?: boolean;
  pendingSeedPrompts?: AssistantInitialPromptMessage[];
  assistantSession?: ConversationSession;
  workflowStateMachine?: WorkflowStateMachine;
  conversationTurns?: Array<{ role: 'user' | 'assistant'; text: string; timestamp: number }>;
  sessionSummary?: string;
  summarizeRequestId?: number;
  pendingSummarizeText?: string;
  pendingQuotaRotate?: boolean;
  lastQuotaRotateAt?: number;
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
  isPendingNavigationTurn?: boolean;
  pendingNavigationNotes?: string[];
  pendingNavigationCancelPayload?: Record<string, unknown> | null;
  navigationCancelEventId?: number;
  lastCancelledNavigationAt?: number;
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
  activeStreamAbortController?: AbortController | null;
  pendingHearingLlmStream?: ReadableStream<any> | null;
  pendingHearingUiStream?: ReadableStream<any> | null;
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
  pageActionCatalog?: PageActionCatalog;
  lastPageCatalogSignature?: string;
  lastPageInteractionCatalogSignature?: string;
  domInspectEventId?: number;
  lastUserDataResultSignature?: string;
  lastToolResultSignature?: string;
  lastDomToolResult?: {
    verb: string;
    success: boolean;
    detail?: Record<string, unknown>;
    timestamp: number;
  } | null;
  pendingToolFeedbackPrompt?: string | null;
  lastCall?: AssistantCallResult;
  pendingTransitionIntent?: AssistantNavigationIntent | null;
  pendingActionDispatch?: {
    signal: string;
    payload: Record<string, unknown>;
  } | null;
  actionDispatchEventId?: number;
  latestRequirements?: Record<string, unknown>;
  lastExecutedSearchSignature?: string | null;
  pendingOnpageSearchDecision?: boolean;
  pendingOnpageSearchChoice?: 'new_tab' | 'replace' | 'filter' | null;
  pendingStoreDispatch?: {
    event: string;
    value: Record<string, unknown>;
  } | null;
  storeDispatchEventId?: number;
  pendingDispatchTurnContext?: {
    userText?: string;
    goal?: string;
    context?: string;
    requirements?: Record<string, unknown>;
    navigationStatus?: string;
    needsFreshSearch?: boolean;
    visibleLinks?: Array<{ text?: string; url: string }>;
  } | null;
  pendingDispatcherCall?: {
    targetEvent: string;
    name: string;
    tool: string;
    args: Record<string, unknown>;
    arguments: Record<string, unknown>;
    supported: boolean;
    callId: string;
    turnContext?: {
      userText?: string;
      goal?: string;
      context?: string;
      requirements?: Record<string, unknown>;
      navigationStatus?: string;
      visibleLinks?: Array<{ text?: string; url: string }>;
    };
  } | null;
  dispatcherCallEventId?: number;
  navigationSession?: NavigationSession;
  navigationUrl?: string;
  lastNavigationChanged?: NavigationChangedPayload;
  lastNavigationChangedSignature?: string;
  lastDomChanged?: DomChangedPayload;
  lastDomChangedSignature?: string;
  lastDomChangedContentKey?: string;
  lastDomChangedAt?: number;
  isUserSpeaking?: boolean;
  lastUserVoiceAt?: number;
  awaitingNavigationResult?: boolean;
  awaitingNavigationSince?: number;
  awaitingNavigationStartedUrl?: string;
  pendingDomRequestPayload?: NavigationGetDomPayload | null;
  pendingDomFeedback?: DomChangedPayload | null;
  pendingTabEventPrompt?: string | null;
  lastVisualContextSignature?: string;
  pendingNavigationFeedback?: NavigationPageReadyPayload | null;
  lastNavigationPageReadySignature?: string;
  workflowConfigureEventId?: number;
  pendingWorkflowConfigurePayload?: WorkflowConfigurePayload | null;
  workflowTransitionEventId?: number;
  pendingWorkflowTransitionPayload?: WorkflowTransitionPayload | null;
  workflowSyncEventId?: number;
  pendingWorkflowSyncPayload?: WorkflowSyncNavigationPayload | null;
  workflowPrepareTurnEventId?: number;
  pendingWorkflowPrepareTurnPayload?: WorkflowPrepareTurnPayload | null;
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
export type WorkflowStateName = z.infer<typeof workflowStateNameSchema>;
export type WorkflowStateTurn = z.infer<typeof workflowStateTurnSchema>;
export type WorkflowStateMachine = z.infer<typeof workflowStateMachineSchema>;
export type ConversationSession = z.infer<typeof sessionSchema>;
export type {
  ContextualRules,
  ConversationalState,
  ResolveContextualSystemInstructionOptions,
};
export type AssistantResponse = z.infer<typeof assistantResponseSchema>;

