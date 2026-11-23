import type { z } from 'zod';
import type { DomChangedPayload, PageActionCatalog } from '@nhiko/capability-dom/types';
import type {
  RequirementsMarkSearchedPayload,
  RequirementsSyncPayload,
} from '@nhiko/capability-requirements/types';
import type { SessionTurn } from '@nhiko/capability-session-memory/types';
import type { TurnContextSyncPayload } from '@nhiko/capability-turn-context/types';
import type {
  WorkflowConfigurePayload,
  WorkflowPrepareTurnPayload,
  WorkflowStateMachine,
  WorkflowStateName,
  WorkflowStateTurn,
  WorkflowSyncNavigationPayload,
  WorkflowTransitionPayload,
} from '@nhiko/capability-workflow/types';
import type {
  NavigationChangedPayload,
  NavigationGetDomPayload,
  NavigationSession,
} from '@nhiko/uca-navigation/types';
import type {
  turnCoordinatorErrorSchema,
  turnCoordinatorEvaluateIntentPayloadSchema,
  turnCoordinatorPrepareTurnPayloadSchema,
  turnCoordinatorPromptFeedbackModeSchema,
  turnCoordinatorPromptFeedbackResultSchema,
  turnCoordinatorSessionStateResultSchema,
  turnCoordinatorSpokenCompletedPayloadSchema,
  turnCoordinatorSyncRuntimePayloadSchema,
  turnCoordinatorTurnReadyResultSchema,
} from './schema.mjs';

export type TurnCoordinatorSyncRuntimePayload = z.infer<
  typeof turnCoordinatorSyncRuntimePayloadSchema
>;
export type TurnCoordinatorPrepareTurnPayload = z.infer<
  typeof turnCoordinatorPrepareTurnPayloadSchema
>;
export type TurnCoordinatorEvaluateIntentPayload = z.infer<
  typeof turnCoordinatorEvaluateIntentPayloadSchema
>;
export type TurnCoordinatorSpokenCompletedPayload = z.infer<
  typeof turnCoordinatorSpokenCompletedPayloadSchema
>;
export type TurnCoordinatorTurnReadyResult = z.infer<
  typeof turnCoordinatorTurnReadyResultSchema
>;
export type TurnCoordinatorPromptFeedbackMode = z.infer<
  typeof turnCoordinatorPromptFeedbackModeSchema
>;
export type TurnCoordinatorPromptFeedbackResult = z.infer<
  typeof turnCoordinatorPromptFeedbackResultSchema
>;
export type TurnCoordinatorSessionStateResult = z.infer<
  typeof turnCoordinatorSessionStateResultSchema
>;
export type TurnCoordinatorError = z.infer<typeof turnCoordinatorErrorSchema>;

export interface TurnCoordinatorIntentDescriptor {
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

export interface TurnCoordinatorDispatchContext {
  userText?: string;
  goal?: string;
  context?: string;
  requirements?: Record<string, unknown>;
  navigationStatus?: string;
  needsFreshSearch?: boolean;
  currentUrl?: string;
}

export interface TurnCoordinatorBody {
  assistantStatus: string;
  language: string;
  sessionId?: string;
  sessionGoal?: string;
  sessionDialogs?: SessionTurn[];
  isExploring: boolean;
  isPipClosed: boolean;
  isPendingNavigationTurn: boolean;
  isTurnIntentPending: boolean;
  isUserSpeaking: boolean;
  lastUserVoiceAt?: number;
  workflowStateMachine?: WorkflowStateMachine;
  turnOriginWorkflowState?: WorkflowStateName | null;
  pendingPlannedState?: WorkflowStateName | null;
  pendingTransitionIntent?: TurnCoordinatorIntentDescriptor | null;
  pendingNavigationNotes?: string[];
  lastCancelledNavigationAt?: number;
  latestRequirements?: Record<string, unknown>;
  lastExecutedSearchSignature?: string | null;
  pendingOnpageSearchDecision?: boolean;
  pendingOnpageSearchChoice?: 'new_tab' | 'replace' | 'filter' | null;
  navigationSession?: NavigationSession;
  lastNavigationSessionSignature?: string;
  navigationUrl?: string;
  lastNavigationChanged?: NavigationChangedPayload;
  lastNavigationChangedSignature?: string;
  lastDomChanged?: DomChangedPayload;
  lastDomChangedSignature?: string;
  lastDomChangedContentKey?: string;
  lastDomChangedAt?: number;
  pageActionCatalog?: PageActionCatalog;
  lastPageCatalogSignature?: string;
  lastPageInteractionCatalogSignature?: string;
  lastUserDataResultSignature?: string;
  lastToolResultSignature?: string;
  lastDomToolResult?: {
    verb: string;
    success: boolean;
    detail?: Record<string, unknown>;
    timestamp: number;
  } | null;
  awaitingNavigationResult?: boolean;
  awaitingNavigationSince?: number;
  awaitingNavigationStartedUrl?: string;
  pendingDomRequestPayload?: NavigationGetDomPayload | null;
  pendingDomFeedback?: DomChangedPayload | null;
  pendingToolFeedbackPrompt?: string | null;
  pendingTabEventPrompt?: string | null;
  pendingTurnReadyResult?: TurnCoordinatorTurnReadyResult | null;
  turnReadyEventId: number;
  pendingPromptFeedbackResult?: TurnCoordinatorPromptFeedbackResult | null;
  promptFeedbackEventId: number;
  pendingSessionStateResult?: TurnCoordinatorSessionStateResult | null;
  sessionStateEventId: number;
  lastError?: TurnCoordinatorError | null;
  errorEventId: number;
  pendingWorkflowConfigurePayload?: WorkflowConfigurePayload | null;
  workflowConfigureEventId: number;
  pendingWorkflowTransitionPayload?: WorkflowTransitionPayload | null;
  workflowTransitionEventId: number;
  pendingWorkflowSyncPayload?: WorkflowSyncNavigationPayload | null;
  workflowSyncEventId: number;
  pendingWorkflowPrepareTurnPayload?: WorkflowPrepareTurnPayload | null;
  workflowPrepareTurnEventId: number;
  pendingRequirementsSyncPayload?: RequirementsSyncPayload | null;
  requirementsSyncEventId: number;
  pendingRequirementsMarkSearchedPayload?: RequirementsMarkSearchedPayload | null;
  requirementsMarkSearchedEventId: number;
  pendingTurnContextSyncPayload?: TurnContextSyncPayload | null;
  turnContextSyncEventId: number;
  pendingActionDispatch?: {
    signal: string;
    payload: Record<string, unknown>;
  } | null;
  actionDispatchEventId: number;
  pendingDispatchTurnContext?: TurnCoordinatorDispatchContext | null;
  pendingMissingFilters?: string[] | null;
  pendingAvailableFilters?: string[] | null;
  pendingStoreDispatch?: {
    event: string;
    value: Record<string, unknown>;
  } | null;
  storeDispatchEventId: number;
  pendingDispatcherCall?: {
    targetEvent: string;
    name: string;
    tool: string;
    args: Record<string, unknown>;
    arguments: Record<string, unknown>;
    supported: boolean;
    callId: string;
    turnContext?: TurnCoordinatorDispatchContext;
  } | null;
  dispatcherCallEventId: number;
  pendingNavigationCancelPayload?: Record<string, unknown> | null;
  navigationCancelEventId: number;
  domInspectEventId: number;
}
