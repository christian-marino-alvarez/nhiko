import {
  Uca,
  onDispositionChanged,
  type Cooky,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine/offscreen';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  formatPageCatalogForPrompt,
  type DomChangedPayload,
  type PageActionCatalog,
} from '@nhiko/capability-dom/schema';
import { OffscreenRequirements } from '@nhiko/capability-requirements/engine/offscreen';
import {
  DataType as RequirementsDataType,
  SignalType as RequirementsSignalType,
} from '@nhiko/capability-requirements/constants';
import {
  computeRequirementsSearchSignature,
  evaluateTurnRequirements,
  isFreshSearchRequired,
  resolveOnpageSearchChoice,
} from '@nhiko/capability-requirements/schema';
import type { RequirementsUpdatedResult } from '@nhiko/capability-requirements/types';
import {
  collectSessionUserText,
  resolveLatestUserUtterance,
  resolvePreviousAssistantOffer,
  resolveSessionGoalCandidate,
} from '@nhiko/capability-session-memory/schema';
import type { SessionTurn } from '@nhiko/capability-session-memory/types';
import { OffscreenTurnContext } from '@nhiko/capability-turn-context/engine/offscreen';
import {
  DataType as TurnContextDataType,
  SignalType as TurnContextSignalType,
} from '@nhiko/capability-turn-context/constants';
import {
  buildDomFeedbackPrompt,
  buildPendingNavigationWaitPrompt,
  buildToolOutcomeFeedbackPrompt,
  convertCatalogToDomPayload,
  evaluateDomainErrorSignal,
  evaluateDomUpdateEvent,
  evaluateMissingFiltersOutcome,
  evaluateNavigationChangedEvent,
  evaluateNavigationQuerySignal,
  evaluateNavigationWaitState,
  evaluatePageInteractionResultSignal,
  evaluateUserDataResultSignal,
  extractVisibleLinkLabels,
  formatActivePageSummary,
  formatOpenTabsSummary,
  isPageLoadingTool,
  isSearchEngineUrl,
  isUserVoiceRecentlyActive,
  resolveNavigationStatus,
} from '@nhiko/capability-turn-context/schema';
import type {
  FeedbackPromptHeaderParams,
  ParsedToolOutcomeDescriptor,
} from '@nhiko/capability-turn-context/types';
import { OffscreenWorkflow } from '@nhiko/capability-workflow/engine/offscreen';
import {
  DataType as WorkflowDataType,
  SignalType as WorkflowSignalType,
  WORKFLOW_ONPAGE_SEARCH_CHOICE_DIRECTIVE,
} from '@nhiko/capability-workflow/constants';
import {
  buildWorkflowDispatchBundle,
  formatCompactWorkflowState,
  resolveAuthorizedWorkflowTools,
} from '@nhiko/capability-workflow/schema';
import type {
  WorkflowPrepareTurnPayload,
  WorkflowStateMachine,
  WorkflowStateName,
  WorkflowTurnReadyResult,
} from '@nhiko/capability-workflow/types';
import { OffscreenDispatcherUca } from '@nhiko/uca-dispatcher/engine/offscreen';
import {
  DataType as DispatcherDataType,
  SignalType as DispatcherSignalType,
} from '@nhiko/uca-dispatcher/constants';
import type { DispatcherDispatchedResult } from '@nhiko/uca-dispatcher/types';
import { DEFAULT_NAVIGATION_TOOLS } from '@nhiko/uca-navigation/constants';
import type { NavigationChangedPayload, NavigationSession } from '@nhiko/uca-navigation/types';
import { DEFAULT_PAGE_INTERACTION_TOOLS } from '@nhiko/uca-page-interaction/constants';
import { DEFAULT_USER_DATA_TOOLS } from '@nhiko/uca-user-data/constants';
import {
  AIM,
  DataType,
  DEFAULT_COORDINATOR_LANGUAGE,
  DEFAULT_TURN_COORDINATOR_BODY,
  SignalType,
} from '../constants.mjs';
import {
  buildTurnResponseJsonSchema,
  isHttpWebUrl,
  turnCoordinatorErrorSchema,
  turnCoordinatorEvaluateIntentPayloadSchema,
  turnCoordinatorPrepareTurnPayloadSchema,
  turnCoordinatorPromptFeedbackResultSchema,
  turnCoordinatorResetPayloadSchema,
  turnCoordinatorSessionStateResultSchema,
  turnCoordinatorSpokenCompletedPayloadSchema,
  turnCoordinatorSyncRuntimePayloadSchema,
  turnCoordinatorTurnReadyResultSchema,
} from '../schema.mjs';
import type {
  TurnCoordinatorBody,
  TurnCoordinatorEvaluateIntentPayload,
  TurnCoordinatorIntentDescriptor,
  TurnCoordinatorPrepareTurnPayload,
  TurnCoordinatorPromptFeedbackResult,
  TurnCoordinatorSpokenCompletedPayload,
  TurnCoordinatorSyncRuntimePayload,
} from '../types.mjs';

/**
 * Offscreen Turn Coordinator UCA (`@nhiko/uca-turn-coordinator/engine/offscreen`).
 * Encapsulates domain state, deterministic Workflow transitions, Requirements coherence,
 * TurnContext compilation, Navigation/PageInteraction/UserData feedback loops, and WebMCP tool dispatching,
 * keeping `OffscreenAssistantUca` focused strictly on pure voice/LLM/session-memory conversation.
 */
export class OffscreenTurnCoordinatorUca extends Uca<TurnCoordinatorBody> {
  static readonly __ID__ = 'offscreen-turn-coordinator';
  static readonly AIM = AIM;

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenWorkflow, { source: `${this.id}:${OffscreenWorkflow.__ID__}` }),
      this.addToCatalog(OffscreenRequirements, {
        source: `${this.id}:${OffscreenRequirements.__ID__}`,
      }),
      this.addToCatalog(OffscreenTurnContext, {
        source: `${this.id}:${OffscreenTurnContext.__ID__}`,
      }),
      this.addToCatalog(OffscreenDispatcherUca, {
        source: `${this.id}:${OffscreenDispatcherUca.__ID__}`,
      }),
    ];
  }

  static override disposition: Disposition<TurnCoordinatorBody> = {
    aim: {
      description: OffscreenTurnCoordinatorUca.AIM,
      body: {
        ...DEFAULT_TURN_COORDINATOR_BODY,
      },
    },
    reactTo: [
      SignalType.SYNC_RUNTIME,
      SignalType.PREPARE_TURN,
      SignalType.EVALUATE_INTENT,
      SignalType.SPOKEN_COMPLETED,
      SignalType.RESET,
      CommunicationSignalType.CHANGED,
      WorkflowSignalType.STATE,
      WorkflowSignalType.TRANSITIONED,
      WorkflowSignalType.TURN_READY,
      WorkflowSignalType.ERROR,
      DispatcherSignalType.DISPATCHED,
      DispatcherSignalType.ERROR,
      RequirementsSignalType.UPDATED,
      RequirementsSignalType.SEARCH_MARKED,
      RequirementsSignalType.ERROR,
      TurnContextSignalType.SYNCED,
      TurnContextSignalType.ERROR,
    ],
    inputs: [
      {
        signal: SignalType.SYNC_RUNTIME,
        type: DataType.SYNC_RUNTIME_PAYLOAD,
        schema: turnCoordinatorSyncRuntimePayloadSchema,
        description: 'Synchronize Assistant conversational runtime state with TurnCoordinator',
        handler: OffscreenTurnCoordinatorUca.prototype.handleSyncRuntime,
      },
      {
        signal: SignalType.PREPARE_TURN,
        type: DataType.PREPARE_TURN_PAYLOAD,
        schema: turnCoordinatorPrepareTurnPayloadSchema,
        description: 'Prepare contextualized exploration prompt or active navigation wait prompt',
        handler: OffscreenTurnCoordinatorUca.prototype.handlePrepareTurn,
      },
      {
        signal: SignalType.EVALUATE_INTENT,
        type: DataType.EVALUATE_INTENT_PAYLOAD,
        schema: turnCoordinatorEvaluateIntentPayloadSchema,
        description: 'Reconcile turn requirements, evaluate cancel/search choices, and transition workflow',
        handler: OffscreenTurnCoordinatorUca.prototype.handleEvaluateIntent,
      },
      {
        signal: SignalType.SPOKEN_COMPLETED,
        type: DataType.SPOKEN_COMPLETED_PAYLOAD,
        schema: turnCoordinatorSpokenCompletedPayloadSchema,
        description: 'Drain queued DOM/tool/tab feedback upon utterance completion or return workflow to speak',
        handler: OffscreenTurnCoordinatorUca.prototype.handleSpokenCompleted,
      },
      {
        signal: SignalType.RESET,
        type: DataType.RESET_PAYLOAD,
        schema: turnCoordinatorResetPayloadSchema,
        description: 'Reset coordinator transient state and pending feedback queues',
        handler: OffscreenTurnCoordinatorUca.prototype.handleReset,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'React to cross-context Navigation, DOM, PageInteraction, and UserData events',
        handler: OffscreenTurnCoordinatorUca.prototype.handleCommunicationChanged,
      },
      {
        signal: WorkflowSignalType.STATE,
        type: WorkflowDataType.STATE_RESULT,
        description: 'Receive updated state machine snapshot from OffscreenWorkflow',
        handler: OffscreenTurnCoordinatorUca.prototype.handleWorkflowState,
      },
      {
        signal: WorkflowSignalType.TRANSITIONED,
        type: WorkflowDataType.STATE_RESULT,
        description: 'Push authorized WebMCP tools to OffscreenDispatcher upon confirmed transition',
        handler: OffscreenTurnCoordinatorUca.prototype.handleWorkflowTransitioned,
      },
      {
        signal: WorkflowSignalType.TURN_READY,
        type: WorkflowDataType.TURN_READY_RESULT,
        description: 'Forward prepared turn prompt and GBNF responseConstraint to Assistant',
        handler: OffscreenTurnCoordinatorUca.prototype.handleWorkflowTurnReady,
      },
      {
        signal: WorkflowSignalType.ERROR,
        type: WorkflowDataType.ERROR_RESULT,
        description: 'Report Workflow validation or transition errors',
        handler: OffscreenTurnCoordinatorUca.prototype.handleWorkflowError,
      },
      {
        signal: DispatcherSignalType.DISPATCHED,
        type: DispatcherDataType.DISPATCHED_RESULT,
        description: 'Bridge resolved WebMCP tool call from OffscreenDispatcher to Communication',
        handler: OffscreenTurnCoordinatorUca.prototype.handleDispatcherDispatched,
      },
      {
        signal: DispatcherSignalType.ERROR,
        type: DispatcherDataType.ERROR_RESULT,
        description: 'Reset pending dispatch state on OffscreenDispatcher error',
        handler: OffscreenTurnCoordinatorUca.prototype.handleDispatcherError,
      },
      {
        signal: RequirementsSignalType.UPDATED,
        type: RequirementsDataType.UPDATED_RESULT,
        description: 'Bridge reconciled save_requirements call to UserData via Communication',
        handler: OffscreenTurnCoordinatorUca.prototype.handleRequirementsUpdated,
      },
      {
        signal: RequirementsSignalType.ERROR,
        type: RequirementsDataType.ERROR_RESULT,
        description: 'Log Requirements validation errors',
        handler: OffscreenTurnCoordinatorUca.prototype.handleRequirementsError,
      },
      {
        signal: TurnContextSignalType.ERROR,
        type: TurnContextDataType.ERROR_RESULT,
        description: 'Log TurnContext synchronization errors',
        handler: OffscreenTurnCoordinatorUca.prototype.handleTurnContextError,
      },
    ],
    outputs: [
      {
        signal: SignalType.TURN_READY,
        type: DataType.TURN_READY_RESULT,
        schema: turnCoordinatorTurnReadyResultSchema,
        description: 'Prepared turn prompt and GBNF responseConstraint ready for Assistant inference',
      },
      {
        signal: SignalType.PROMPT_FEEDBACK,
        type: DataType.PROMPT_FEEDBACK_RESULT,
        schema: turnCoordinatorPromptFeedbackResultSchema,
        description: 'Reactive feedback prompt, context append, or queue state update for Assistant',
      },
      {
        signal: SignalType.SESSION_STATE,
        type: DataType.SESSION_STATE_RESULT,
        schema: turnCoordinatorSessionStateResultSchema,
        description: 'Synchronize Explore lifecycle, navigationSessionId, and workflow machine with Assistant',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: turnCoordinatorErrorSchema,
        description: 'Notify TurnCoordinator operational error',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Publish WebMCP tool calls to Session Storage bridge',
      },
      {
        signal: DispatcherSignalType.DISPATCH,
        type: DispatcherSignalType.DISPATCH,
        description: 'Delegate WebMCP tool selection to OffscreenDispatcher',
      },
      {
        signal: RequirementsSignalType.SYNC,
        type: RequirementsDataType.SYNC_PAYLOAD,
        description: 'Synchronize reconciled requirements with OffscreenRequirements',
      },
      {
        signal: RequirementsSignalType.MARK_SEARCHED,
        type: RequirementsDataType.MARK_SEARCHED_PAYLOAD,
        description: 'Record executed search signature in OffscreenRequirements',
      },
      {
        signal: TurnContextSignalType.SYNC,
        type: TurnContextDataType.SYNC_PAYLOAD,
        description: 'Synchronize active page context with OffscreenTurnContext',
      },
      {
        signal: WorkflowSignalType.CONFIGURE,
        type: WorkflowDataType.CONFIGURE_PAYLOAD,
        description: 'Hydrate state machine in OffscreenWorkflow',
      },
      {
        signal: WorkflowSignalType.TRANSITION,
        type: WorkflowDataType.TRANSITION_PAYLOAD,
        description: 'Request deterministic state transition in OffscreenWorkflow',
      },
      {
        signal: WorkflowSignalType.SYNC_NAVIGATION,
        type: WorkflowDataType.SYNC_NAVIGATION_PAYLOAD,
        description: 'Synchronize navigation status in OffscreenWorkflow',
      },
      {
        signal: WorkflowSignalType.PREPARE_TURN,
        type: WorkflowDataType.PREPARE_TURN_PAYLOAD,
        description: 'Prepare enriched turn prompt in OffscreenWorkflow',
      },
    ],
  };

  public constructor(id: string = OffscreenTurnCoordinatorUca.__ID__) {
    super(id);
  }

  private resolveActiveWaitState() {
    return evaluateNavigationWaitState({
      pendingNavigation: this.body?.navigationSession?.pendingNavigation,
      awaitingNavigationResult: this.body?.awaitingNavigationResult,
      awaitingNavigationSince: this.body?.awaitingNavigationSince,
      navigationUrl: this.body?.navigationUrl,
    });
  }

  private computeHasPendingFeedback(overrides?: {
    pendingDomFeedback?: DomChangedPayload | null;
    pendingToolFeedbackPrompt?: string | null;
    pendingTabEventPrompt?: string | null;
  }): boolean {
    const domFeedback =
      overrides && 'pendingDomFeedback' in overrides
        ? overrides.pendingDomFeedback
        : this.body?.pendingDomFeedback;
    const toolFeedback =
      overrides && 'pendingToolFeedbackPrompt' in overrides
        ? overrides.pendingToolFeedbackPrompt
        : this.body?.pendingToolFeedbackPrompt;
    const tabFeedback =
      overrides && 'pendingTabEventPrompt' in overrides
        ? overrides.pendingTabEventPrompt
        : this.body?.pendingTabEventPrompt;
    return Boolean(domFeedback || toolFeedback || tabFeedback);
  }

  private buildWorkflowTurnPayload(
    userText: string,
    sessionIdOverride?: string,
    goalOverride?: string,
    dialogsOverride?: SessionTurn[],
    timestampOverride?: number,
    statusOverride?: WorkflowStateName,
  ): WorkflowPrepareTurnPayload {
    const sessionId = sessionIdOverride ?? this.body?.sessionId ?? `assistant_${Date.now()}`;
    const goal =
      resolveSessionGoalCandidate(goalOverride ?? this.body?.sessionGoal, userText) ??
      goalOverride ??
      this.body?.sessionGoal ??
      '';
    const dialogs = dialogsOverride ?? this.body?.sessionDialogs ?? [];
    const navUrl = this.body?.navigationUrl ?? this.body?.lastNavigationChanged?.url ?? '';
    const navigationStatus = resolveNavigationStatus(navUrl);
    const activeTabId =
      this.body?.navigationSession?.workingTabId ?? this.body?.navigationSession?.activeTabId;
    const tabsSummary = formatOpenTabsSummary(
      this.body?.navigationSession?.openTabs ?? [],
      navUrl || this.body?.navigationSession?.currentUrl,
      activeTabId,
    );
    const activePageSummary = formatActivePageSummary(navUrl, this.body?.lastDomChanged);
    const latestRequirements = this.body?.latestRequirements;
    const hasAssistantOffer = Boolean(resolvePreviousAssistantOffer(dialogs));
    const needsFreshSearch = isFreshSearchRequired(
      latestRequirements,
      this.body?.lastExecutedSearchSignature,
    );
    const pendingOnpageSearchDecision = Boolean(
      this.body?.pendingOnpageSearchDecision && navigationStatus === 'onpage',
    );
    const onpageSearchChoice = pendingOnpageSearchDecision
      ? resolveOnpageSearchChoice(userText)
      : null;

    return {
      sessionId,
      userText,
      ...(goal ? { goal } : {}),
      ...(latestRequirements && Object.keys(latestRequirements).length > 0
        ? { requirements: latestRequirements }
        : {}),
      navigationStatus,
      ...(navUrl ? { currentUrl: navUrl } : {}),
      ...(hasAssistantOffer ? { hasAssistantOffer: true } : {}),
      ...(needsFreshSearch ? { needsFreshSearch: true } : {}),
      ...(pendingOnpageSearchDecision ? { pendingOnpageSearchDecision: true } : {}),
      ...(onpageSearchChoice ? { onpageSearchChoice } : {}),
      timestamp: timestampOverride ?? Date.now(),
      ...(tabsSummary ? { tabsSummary } : {}),
      ...(activePageSummary ? { activePageSummary } : {}),
      ...(statusOverride ? { statusOverride } : {}),
    };
  }

  private buildFeedbackHeader(stateOverride?: WorkflowStateName): FeedbackPromptHeaderParams {
    const currentState = stateOverride ?? this.body?.workflowStateMachine?.current ?? 'speak';
    const turnPayload = this.buildWorkflowTurnPayload(
      '',
      this.body?.sessionId,
      this.body?.sessionGoal,
      this.body?.sessionDialogs,
      Date.now(),
      currentState,
    );
    const machine = this.body?.workflowStateMachine;

    return {
      sessionId: turnPayload.sessionId,
      goal: this.body?.sessionGoal ?? '',
      requirements: this.body?.latestRequirements,
      navigationStatus: turnPayload.navigationStatus,
      status: currentState,
      timestamp: turnPayload.timestamp,
      ...(machine ? { compactWorkflowState: formatCompactWorkflowState(machine) } : {}),
      ...(turnPayload.tabsSummary ? { tabsSummary: turnPayload.tabsSummary } : {}),
      ...(turnPayload.activePageSummary
        ? { activePageSummary: turnPayload.activePageSummary }
        : {}),
    };
  }

  private handleSyncRuntime(signal: Signal): void {
    const payload = this.extractPayload<TurnCoordinatorSyncRuntimePayload>(signal.value);
    if (payload) {
      const shouldClearQueues = Boolean(
        payload.bargeIn || payload.clearFeedbackQueues || payload.isPipClosed,
      );
      const recoveredWorkflow = payload.recoveredWorkflow;

      this.updateDisposition({
        assistantStatus: payload.assistantStatus,
        ...(payload.language ? { language: payload.language } : {}),
        ...(payload.sessionId !== undefined ? { sessionId: payload.sessionId } : {}),
        ...(payload.sessionGoal !== undefined ? { sessionGoal: payload.sessionGoal } : {}),
        ...(payload.isPendingNavigationTurn !== undefined
          ? { isPendingNavigationTurn: payload.isPendingNavigationTurn }
          : {}),
        ...(payload.isTurnIntentPending !== undefined
          ? { isTurnIntentPending: payload.isTurnIntentPending }
          : {}),
        ...(payload.isUserSpeaking !== undefined
          ? { isUserSpeaking: payload.isUserSpeaking }
          : {}),
        ...(payload.lastUserVoiceAt !== undefined
          ? { lastUserVoiceAt: payload.lastUserVoiceAt }
          : {}),
        ...(payload.isPipClosed !== undefined ? { isPipClosed: payload.isPipClosed } : {}),
        ...(shouldClearQueues
          ? {
              pendingDomFeedback: null,
              pendingToolFeedbackPrompt: null,
              pendingTabEventPrompt: null,
            }
          : {}),
        ...(payload.bargeIn || payload.isPipClosed
          ? {
              isPendingNavigationTurn: false,
              isTurnIntentPending: false,
              turnOriginWorkflowState: null,
              pendingPlannedState: null,
              ...(payload.isPipClosed
                ? {
                    awaitingNavigationResult: false,
                    pendingTransitionIntent: null,
                  }
                : {}),
            }
          : {}),
        ...(recoveredWorkflow
          ? {
              workflowStateMachine: recoveredWorkflow,
              pendingWorkflowConfigurePayload: { machine: recoveredWorkflow },
              workflowConfigureEventId: (this.body?.workflowConfigureEventId ?? 0) + 1,
            }
          : {}),
      });
    }
  }

  private handlePrepareTurn(signal: Signal): void {
    const payload = this.extractPayload<TurnCoordinatorPrepareTurnPayload>(signal.value);
    if (payload) {
      const trimmed = payload.userText.trim();
      const waitInfo = this.resolveActiveWaitState();
      const preservedGoal = resolveSessionGoalCandidate(
        payload.goal ?? this.body?.sessionGoal,
        trimmed,
      );
      const effectiveGoal = preservedGoal ?? payload.goal ?? this.body?.sessionGoal;

      if (trimmed && waitInfo.waiting) {
        const nextNotes = [...(this.body?.pendingNavigationNotes ?? []), trimmed].slice(-4);
        const waitPrompt = buildPendingNavigationWaitPrompt({
          sessionId: payload.sessionId,
          userText: trimmed,
          waitInfo,
        });

        this.updateDisposition({
          sessionId: payload.sessionId,
          ...(effectiveGoal !== undefined ? { sessionGoal: effectiveGoal } : {}),
          sessionDialogs: payload.dialogs,
          ...(payload.language ? { language: payload.language } : {}),
          isPendingNavigationTurn: true,
          pendingNavigationNotes: nextNotes,
          pendingDomFeedback: null,
          pendingToolFeedbackPrompt: null,
          pendingTabEventPrompt: null,
          pendingTurnReadyResult: {
            prompt: waitPrompt,
            userText: trimmed,
            ...(this.body?.workflowStateMachine
              ? {
                  workflow: this.body.workflowStateMachine,
                  workflowStatus: this.body.workflowStateMachine.current,
                }
              : {}),
            responseConstraint: buildTurnResponseJsonSchema(),
            expectIntent: true,
            isWaitTurn: true,
            ...(preservedGoal ? { preservedGoal } : {}),
          },
          turnReadyEventId: (this.body?.turnReadyEventId ?? 0) + 1,
        });
      } else {
        const workflowPayload = this.buildWorkflowTurnPayload(
          trimmed,
          payload.sessionId,
          effectiveGoal,
          payload.dialogs,
          payload.timestamp,
        );

        this.updateDisposition({
          sessionId: payload.sessionId,
          ...(effectiveGoal !== undefined ? { sessionGoal: effectiveGoal } : {}),
          sessionDialogs: payload.dialogs,
          ...(payload.language ? { language: payload.language } : {}),
          isPendingNavigationTurn: false,
          isTurnIntentPending: true,
          pendingDomFeedback: null,
          pendingToolFeedbackPrompt: null,
          pendingTabEventPrompt: null,
          pendingWorkflowPrepareTurnPayload: workflowPayload,
          workflowPrepareTurnEventId: (this.body?.workflowPrepareTurnEventId ?? 0) + 1,
        });
      }
    }
  }

  private handleEvaluateIntent(signal: Signal): void {
    const payload = this.extractPayload<TurnCoordinatorEvaluateIntentPayload>(signal.value);
    const rawIntent = (payload?.intent ?? {}) as Partial<TurnCoordinatorIntentDescriptor>;
    const incomingState = rawIntent.state ?? rawIntent.stateTurn;
    const currentMachineState: WorkflowStateName =
      this.body?.workflowStateMachine?.current ?? 'speak';
    const dialogs = payload?.dialogs ?? this.body?.sessionDialogs ?? [];
    const userUtterance = resolveLatestUserUtterance(
      dialogs,
      payload?.lastFinalizedUserText,
      payload?.sessionGoal ?? this.body?.sessionGoal,
    );
    const navUrl = this.body?.navigationUrl ?? this.body?.lastNavigationChanged?.url ?? '';
    const navigationStatus = resolveNavigationStatus(navUrl);
    const resolvedPurpose =
      userUtterance || (rawIntent.purpose ?? '').trim() || currentMachineState;
    const previousOffer = resolvePreviousAssistantOffer(dialogs);
    const resolvedContext = previousOffer
      ? `Decisión del usuario: ${resolvedPurpose} | Oferta previa del asistente: ${previousOffer}`
      : resolvedPurpose || (rawIntent.context ?? '').trim();

    if (payload && resolvedPurpose) {
      const sessionUserText = collectSessionUserText(dialogs, userUtterance);
      const reqEval = evaluateTurnRequirements({
        incomingRequirements: rawIntent.requirements,
        prevRequirements: this.body?.latestRequirements,
        sessionUserText,
        latestUtterance: userUtterance,
        language: payload.language ?? this.body?.language ?? DEFAULT_COORDINATOR_LANGUAGE,
        lastExecutedSearchSignature: this.body?.lastExecutedSearchSignature,
      });
      const { mergedRequirements, requirementsUpdated, needsFreshSearch } = reqEval;
      const normalizedIntent: TurnCoordinatorIntentDescriptor = {
        ...rawIntent,
        purpose: resolvedPurpose,
        context: resolvedContext,
        ...(incomingState ? { state: incomingState, stateTurn: incomingState } : {}),
        ...(previousOffer ? { assistantOffer: previousOffer } : {}),
        ...(mergedRequirements && Object.keys(mergedRequirements).length > 0
          ? { requirements: mergedRequirements }
          : {}),
      };
      const wasPendingNavTurn = Boolean(
        payload.wasPendingNavigationTurn ?? this.body?.isPendingNavigationTurn,
      );
      const isCancellationSignal =
        wasPendingNavTurn &&
        (incomingState?.status === 'blocked' ||
          incomingState?.transition === 'speak' ||
          (incomingState?.transitionAvailable === true &&
            incomingState?.transition !== 'navigate'));

      if (wasPendingNavTurn && isCancellationSignal) {
        const now = Date.now();
        this.updateDisposition({
          sessionDialogs: dialogs,
          ...(payload.sessionGoal !== undefined ? { sessionGoal: payload.sessionGoal } : {}),
          isPendingNavigationTurn: false,
          isTurnIntentPending: false,
          turnOriginWorkflowState: null,
          pendingPlannedState: null,
          awaitingNavigationResult: false,
          awaitingNavigationSince: undefined,
          awaitingNavigationStartedUrl: undefined,
          pendingDomRequestPayload: null,
          pendingDomFeedback: null,
          pendingToolFeedbackPrompt: null,
          pendingTransitionIntent: null,
          pendingActionDispatch: null,
          pendingNavigationNotes: [],
          lastCancelledNavigationAt: now,
          pendingWorkflowTransitionPayload: {
            activeName: currentMachineState,
            nextState: 'speak',
            status: 'ready',
            transition: currentMachineState === 'speak' ? null : 'speak',
            navigationStatus,
          },
          workflowTransitionEventId: (this.body?.workflowTransitionEventId ?? 0) + 1,
          pendingNavigationCancelPayload: {
            callId: `cancel_nav_${now}`,
            name: 'cancel_navigation',
            tool: 'cancel_navigation',
            args: {},
            arguments: {},
            supported: true,
          },
          navigationCancelEventId: (this.body?.navigationCancelEventId ?? 0) + 1,
        });
      } else if (wasPendingNavTurn) {
        this.updateDisposition({
          sessionDialogs: dialogs,
          ...(payload.sessionGoal !== undefined ? { sessionGoal: payload.sessionGoal } : {}),
          isPendingNavigationTurn: false,
          isTurnIntentPending: false,
          turnOriginWorkflowState: null,
          pendingPlannedState: null,
          pendingTransitionIntent: null,
          ...(requirementsUpdated && mergedRequirements
            ? {
                latestRequirements: mergedRequirements,
                pendingRequirementsSyncPayload: {
                  requirements: mergedRequirements,
                  emitSaveCall: true,
                },
                requirementsSyncEventId: (this.body?.requirementsSyncEventId ?? 0) + 1,
              }
            : {}),
        });
      } else {
        const wasAwaitingChoice = Boolean(
          this.body?.pendingOnpageSearchDecision && navigationStatus === 'onpage',
        );
        const explicitChoice =
          navigationStatus === 'onpage' ? resolveOnpageSearchChoice(resolvedPurpose) : null;
        const onpageChoice = wasAwaitingChoice
          ? explicitChoice
          : explicitChoice === 'filter'
            ? 'filter'
            : null;
        const nextPendingDecision =
          needsFreshSearch && navigationStatus === 'onpage' && !wasAwaitingChoice && !onpageChoice
            ? true
            : wasAwaitingChoice && !onpageChoice;
        const shouldPromptOnpageChoice =
          !wasAwaitingChoice &&
          nextPendingDecision &&
          Boolean(this.body?.isExploring) &&
          !this.body?.isPipClosed;
        const onpageChoicePrompt = shouldPromptOnpageChoice
          ? `${this.buildFeedbackHeader('speak')}\n${WORKFLOW_ONPAGE_SEARCH_CHOICE_DIRECTIVE}`
          : null;
        const isSpeakingOrThinking =
          this.body?.assistantStatus === 'speaking' || this.body?.assistantStatus === 'thinking';

        this.updateDisposition({
          sessionDialogs: dialogs,
          ...(payload.sessionGoal !== undefined ? { sessionGoal: payload.sessionGoal } : {}),
          isPendingNavigationTurn: false,
          isTurnIntentPending: false,
          turnOriginWorkflowState: null,
          pendingPlannedState: null,
          pendingOnpageSearchDecision: nextPendingDecision,
          ...(onpageChoice ? { pendingOnpageSearchChoice: onpageChoice } : {}),
          ...(requirementsUpdated && mergedRequirements
            ? {
                latestRequirements: mergedRequirements,
                pendingRequirementsSyncPayload: {
                  requirements: mergedRequirements,
                  emitSaveCall: true,
                },
                requirementsSyncEventId: (this.body?.requirementsSyncEventId ?? 0) + 1,
              }
            : {}),
          pendingTransitionIntent: normalizedIntent,
          pendingWorkflowTransitionPayload: {
            activeName: currentMachineState,
            ...(incomingState ? { incomingState } : {}),
            ...(rawIntent.workflowState || this.body?.pendingPlannedState
              ? {
                  fallbackWorkflowState:
                    rawIntent.workflowState ?? this.body?.pendingPlannedState ?? undefined,
                }
              : {}),
            originState: this.body?.turnOriginWorkflowState ?? currentMachineState,
            navigationStatus,
            userText: resolvedPurpose,
            ...(navUrl ? { currentUrl: navUrl } : {}),
            hasAssistantOffer: Boolean(previousOffer),
            ...(needsFreshSearch ? { needsFreshSearch: true } : {}),
            ...(wasAwaitingChoice || onpageChoice === 'filter'
              ? { pendingOnpageSearchDecision: true }
              : {}),
            ...(onpageChoice ? { onpageSearchChoice: onpageChoice } : {}),
          },
          workflowTransitionEventId: (this.body?.workflowTransitionEventId ?? 0) + 1,
          ...(onpageChoicePrompt
            ? isSpeakingOrThinking
              ? {
                  pendingToolFeedbackPrompt: onpageChoicePrompt,
                  pendingPromptFeedback: {
                    mode: 'queue-updated',
                    hasPendingFeedback: true,
                  },
                  promptFeedbackEventId: (this.body?.promptFeedbackEventId ?? 0) + 1,
                }
              : {
                  pendingToolFeedbackPrompt: null,
                  assistantStatus: 'thinking',
                  pendingPromptFeedback: {
                    mode: 'think-now',
                    prompt: onpageChoicePrompt,
                    responseConstraint: buildTurnResponseJsonSchema(),
                    hasPendingFeedback: this.computeHasPendingFeedback({
                      pendingToolFeedbackPrompt: null,
                    }),
                  },
                  promptFeedbackEventId: (this.body?.promptFeedbackEventId ?? 0) + 1,
                }
            : {}),
        });
      }
    }
  }

  private handleSpokenCompleted(signal: Signal): void {
    const payload = this.extractPayload<TurnCoordinatorSpokenCompletedPayload>(signal.value);
    if (payload) {
      const isPipClosed = Boolean(payload.isPipClosed ?? this.body?.isPipClosed);
      const pendingDom = !isPipClosed ? this.body?.pendingDomFeedback : null;
      const pendingToolPrompt = !isPipClosed ? this.body?.pendingToolFeedbackPrompt : null;
      const pendingTabPrompt = !isPipClosed ? this.body?.pendingTabEventPrompt : null;
      const userIsActive = isUserVoiceRecentlyActive(
        payload.isUserSpeaking ?? this.body?.isUserSpeaking,
        payload.lastUserVoiceAt ?? this.body?.lastUserVoiceAt,
      );
      let patch: Partial<TurnCoordinatorBody> | undefined;

      if (pendingDom && !payload.interrupted && !userIsActive) {
        const openTabsCount = (this.body?.navigationSession?.openTabs ?? []).filter((t) =>
          isHttpWebUrl(t.url),
        ).length;
        const feedbackPrompt = buildDomFeedbackPrompt({
          payload: pendingDom,
          header: this.buildFeedbackHeader(),
          openTabsCount,
          lastDomToolResult: this.body?.lastDomToolResult,
          pendingNavigationNotes: this.body?.pendingNavigationNotes,
        });
        patch = {
          ...(payload.sessionId !== undefined ? { sessionId: payload.sessionId } : {}),
          ...(payload.sessionGoal !== undefined ? { sessionGoal: payload.sessionGoal } : {}),
          pendingDomFeedback: null,
          pendingToolFeedbackPrompt: null,
          pendingTabEventPrompt: null,
          pendingNavigationNotes: [],
          pendingPromptFeedbackResult: {
            mode: 'think-now',
            prompt: feedbackPrompt,
            responseConstraint: buildTurnResponseJsonSchema(),
            hasPendingFeedback: false,
          },
          promptFeedbackEventId: (this.body?.promptFeedbackEventId ?? 0) + 1,
        };
      } else if (pendingToolPrompt && !payload.interrupted && !userIsActive) {
        patch = {
          ...(payload.sessionId !== undefined ? { sessionId: payload.sessionId } : {}),
          ...(payload.sessionGoal !== undefined ? { sessionGoal: payload.sessionGoal } : {}),
          pendingToolFeedbackPrompt: null,
          pendingTabEventPrompt: null,
          pendingPromptFeedbackResult: {
            mode: 'think-now',
            prompt: pendingToolPrompt,
            responseConstraint: buildTurnResponseJsonSchema(),
            hasPendingFeedback: false,
          },
          promptFeedbackEventId: (this.body?.promptFeedbackEventId ?? 0) + 1,
        };
      } else if (pendingTabPrompt && !payload.interrupted && !userIsActive) {
        patch = {
          ...(payload.sessionId !== undefined ? { sessionId: payload.sessionId } : {}),
          ...(payload.sessionGoal !== undefined ? { sessionGoal: payload.sessionGoal } : {}),
          pendingToolFeedbackPrompt: null,
          pendingTabEventPrompt: null,
          pendingPromptFeedbackResult: {
            mode: 'think-now',
            prompt: pendingTabPrompt,
            responseConstraint: buildTurnResponseJsonSchema(),
            hasPendingFeedback: false,
          },
          promptFeedbackEventId: (this.body?.promptFeedbackEventId ?? 0) + 1,
        };
      } else {
        const currentWorkflowState = this.body?.workflowStateMachine?.current;
        const shouldReturnToSpeak =
          Boolean(payload.isExploring) &&
          Boolean(currentWorkflowState && currentWorkflowState !== 'speak') &&
          !this.resolveActiveWaitState().waiting &&
          !Boolean(payload.isTurnIntentPending ?? this.body?.isTurnIntentPending);
        const navUrl = this.body?.navigationUrl ?? this.body?.lastNavigationChanged?.url ?? '';

        if (payload.awaitingFeedbackDrain || (shouldReturnToSpeak && currentWorkflowState)) {
          patch = {
            ...(payload.awaitingFeedbackDrain
              ? {
                  pendingPromptFeedbackResult: {
                    mode: 'resume-listening',
                    hasPendingFeedback: this.computeHasPendingFeedback(),
                  },
                  promptFeedbackEventId: (this.body?.promptFeedbackEventId ?? 0) + 1,
                }
              : {}),
            ...(shouldReturnToSpeak && currentWorkflowState
              ? {
                  pendingWorkflowTransitionPayload: {
                    activeName: currentWorkflowState,
                    nextState: 'speak',
                    status: 'ready',
                    transition: 'speak',
                    navigationStatus: resolveNavigationStatus(navUrl),
                  },
                  workflowTransitionEventId: (this.body?.workflowTransitionEventId ?? 0) + 1,
                }
              : {}),
          };
        }
      }

      if (patch) {
        this.updateDisposition(patch);
      }
    }
  }

  private handleReset(_signal: Signal): void {
    this.updateDisposition({
      isPendingNavigationTurn: false,
      isTurnIntentPending: false,
      turnOriginWorkflowState: null,
      pendingPlannedState: null,
      pendingTransitionIntent: null,
      pendingDispatchTurnContext: null,
      awaitingNavigationResult: false,
      awaitingNavigationSince: undefined,
      awaitingNavigationStartedUrl: undefined,
      pendingDomFeedback: null,
      pendingToolFeedbackPrompt: null,
      pendingTabEventPrompt: null,
      pendingDomRequestPayload: null,
      pendingNavigationNotes: [],
      pendingNavigationCancelPayload: null,
    });
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleNavigationExploringChanged(signal as Signal<boolean | { exploring?: boolean }>);
    this.handleNavigationSessionChanged(signal as Signal<NavigationSession>);
    this.handleNavigationChanged(signal as Signal<NavigationChangedPayload>);
    this.handleNavigationTabsResult(signal as Signal<unknown>);
    this.handleNavigationHistoryResult(signal as Signal<unknown>);
    this.handleNavigationError(signal as Signal<{ operation?: string; message?: string }>);
    this.handleDomChanged(signal as Signal<DomChangedPayload>);
    this.handlePageInteractionCatalog(signal as Signal<PageActionCatalog>);
    this.handlePageInteractionResult(
      signal as Signal<{
        verb?: string;
        success?: boolean;
        detail?: Record<string, unknown>;
        timestamp?: number;
      }>,
    );
    this.handlePageInteractionError(signal as Signal<{ operation?: string; message?: string }>);
    this.handleUserDataResult(signal as Signal<Record<string, unknown>>);
    this.handleUserDataError(signal as Signal<{ operation?: string; message?: string }>);
  }

  @onStorageChanged<boolean | { exploring?: boolean }>('navigation.exploring')
  private handleNavigationExploringChanged(
    signal: Signal<boolean | { exploring?: boolean }>,
  ): void {
    const wasExploring = Boolean(this.body?.isExploring);
    const raw = signal?.value;
    const isExploring =
      typeof raw === 'object' && raw !== null ? Boolean(raw.exploring) : Boolean(raw);

    if (wasExploring !== isExploring) {
      this.updateDisposition({
        isExploring,
        isPipClosed: !isExploring,
        ...(!isExploring
          ? {
              awaitingNavigationResult: false,
              isPendingNavigationTurn: false,
              isTurnIntentPending: false,
              turnOriginWorkflowState: null,
              pendingPlannedState: null,
              pendingTransitionIntent: null,
              pendingDispatchTurnContext: null,
              pendingDomFeedback: null,
              pendingToolFeedbackPrompt: null,
              pendingTabEventPrompt: null,
              pendingDomRequestPayload: null,
              pendingNavigationNotes: [],
              pendingNavigationCancelPayload: null,
            }
          : {}),
        pendingSessionStateResult: {
          isExploring,
          ...(isExploring ? { responseConstraint: buildTurnResponseJsonSchema() } : {}),
        },
        sessionStateEventId: (this.body?.sessionStateEventId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged<NavigationSession>('navigation.session')
  private handleNavigationSessionChanged(signal: Signal<NavigationSession>): void {
    const session = signal?.value;
    if (session && typeof session === 'object') {
      const hasWebPage =
        Boolean(session.currentUrl && isHttpWebUrl(session.currentUrl)) &&
        (session.openTabsCount ?? 0) > 0;
      const navSessionId =
        session.domSessionId ?? (typeof session.tabId === 'number' ? `nav-${session.tabId}` : null);
      const syncSignature = `${hasWebPage ? (session.currentUrl ?? '') : ''}|${session.openTabsCount ?? 0}|${navSessionId ?? ''}`;
      const syncChanged = syncSignature !== this.body?.lastNavigationSessionSignature;

      this.updateDisposition({
        navigationSession: session,
        ...(syncChanged
          ? {
              lastNavigationSessionSignature: syncSignature,
              pendingWorkflowSyncPayload: {
                url: hasWebPage ? session.currentUrl : undefined,
                isSearchEngine: hasWebPage ? isSearchEngineUrl(session.currentUrl) : false,
              },
              workflowSyncEventId: (this.body?.workflowSyncEventId ?? 0) + 1,
              pendingTurnContextSyncPayload: {
                url: hasWebPage ? session.currentUrl : undefined,
                openTabsCount: session.openTabsCount ?? 0,
              },
              turnContextSyncEventId: (this.body?.turnContextSyncEventId ?? 0) + 1,
              pendingSessionStateResult: {
                navigationSessionId: hasWebPage ? navSessionId : null,
              },
              sessionStateEventId: (this.body?.sessionStateEventId ?? 0) + 1,
            }
          : {}),
        ...(!hasWebPage && (this.body?.navigationUrl || this.body?.lastNavigationChanged)
          ? {
              navigationUrl: undefined,
              lastNavigationChanged: undefined,
              lastNavigationChangedSignature: undefined,
              pageActionCatalog: undefined,
              lastPageCatalogSignature: undefined,
            }
          : {}),
      });
    }
  }

  @onStorageChanged<NavigationChangedPayload>('navigation.changed')
  private handleNavigationChanged(signal: Signal<NavigationChangedPayload>): void {
    const payload = signal?.value;
    const isSpeakingOrThinking =
      this.body?.assistantStatus === 'speaking' || this.body?.assistantStatus === 'thinking';
    const evaluation = evaluateNavigationChangedEvent({
      payload,
      header: this.buildFeedbackHeader(),
      lastSignature: this.body?.lastNavigationChangedSignature,
      prevNavigationChanged: this.body?.lastNavigationChanged,
      isExploring: this.body?.isExploring,
      isPipClosed: this.body?.isPipClosed,
      isSpeakingOrThinking,
      userIsActive: isUserVoiceRecentlyActive(
        this.body?.isUserSpeaking,
        this.body?.lastUserVoiceAt,
      ),
      awaitingNavigationResult: this.body?.awaitingNavigationResult,
      awaitingNavigationSince: this.body?.awaitingNavigationSince,
      awaitingNavigationStartedUrl: this.body?.awaitingNavigationStartedUrl,
      pendingDomRequest: this.body?.pendingDomRequestPayload,
    });

    if (evaluation.kind !== 'ignore' && payload) {
      let feedbackResult: TurnCoordinatorPromptFeedbackResult | undefined;
      if (evaluation.tabPrompt && evaluation.queueTabPrompt) {
        feedbackResult = {
          mode: 'queue-updated',
          hasPendingFeedback: true,
        };
      } else if (evaluation.tabPrompt) {
        feedbackResult = {
          mode: 'think-now',
          prompt: evaluation.tabPrompt,
          responseConstraint: buildTurnResponseJsonSchema(),
          hasPendingFeedback: this.computeHasPendingFeedback({ pendingTabEventPrompt: null }),
        };
      } else if (evaluation.appendContent) {
        feedbackResult = {
          mode: 'append-only',
          appendContent: evaluation.appendContent,
          hasPendingFeedback: this.computeHasPendingFeedback(),
        };
      }

      this.updateDisposition({
        ...(evaluation.clearNavigationUrl
          ? { navigationUrl: undefined }
          : evaluation.navigationUrl
            ? { navigationUrl: evaluation.navigationUrl }
            : {}),
        lastNavigationChanged: payload,
        lastNavigationChangedSignature: evaluation.signature,
        ...(evaluation.clearCatalog
          ? { pageActionCatalog: undefined, lastPageCatalogSignature: undefined }
          : {}),
        ...(evaluation.domRequestPayload
          ? {
              pendingDomRequestPayload: evaluation.domRequestPayload,
              domInspectEventId: (this.body?.domInspectEventId ?? 0) + 1,
            }
          : {}),
        ...(evaluation.tabPrompt
          ? evaluation.queueTabPrompt
            ? { pendingTabEventPrompt: evaluation.tabPrompt }
            : { pendingTabEventPrompt: null, assistantStatus: 'thinking' }
          : {}),
        ...(feedbackResult
          ? {
              pendingPromptFeedbackResult: feedbackResult,
              promptFeedbackEventId: (this.body?.promptFeedbackEventId ?? 0) + 1,
            }
          : {}),
      });
    }
  }

  private buildDomUpdatePatch(
    payload: DomChangedPayload,
    catalog?: PageActionCatalog,
  ): Partial<TurnCoordinatorBody> | undefined {
    let patch: Partial<TurnCoordinatorBody> | undefined;
    const evaluation = evaluateDomUpdateEvent({
      payload,
      lastDomSignature: this.body?.lastDomChangedSignature,
      lastDomContentKey: this.body?.lastDomChangedContentKey,
      lastDomAt: this.body?.lastDomChangedAt,
      lastDomToolResult: this.body?.lastDomToolResult,
      awaitingNavigationResult: this.body?.awaitingNavigationResult,
      assistantStatus: this.body?.assistantStatus,
      isPendingNavigationTurn: this.body?.isPendingNavigationTurn,
      isUserSpeaking: this.body?.isUserSpeaking,
      lastUserVoiceAt: this.body?.lastUserVoiceAt,
    });

    if (evaluation.accepted && evaluation.syncPayload) {
      const currentStateName = this.body?.workflowStateMachine?.current ?? 'analize';
      const openTabsCount = (this.body?.navigationSession?.openTabs ?? []).filter((t) =>
        isHttpWebUrl(t.url),
      ).length;
      const baseFields: Partial<TurnCoordinatorBody> = {
        pendingWorkflowSyncPayload: evaluation.syncPayload,
        workflowSyncEventId: (this.body?.workflowSyncEventId ?? 0) + 1,
        lastDomChanged: payload,
        lastDomChangedSignature: evaluation.signature,
        lastDomChangedContentKey: evaluation.contentKey,
        lastDomChangedAt: evaluation.now,
        ...(catalog ? { pageActionCatalog: catalog } : {}),
      };

      if (evaluation.action === 'append-user-active' && evaluation.appendContent) {
        patch = {
          ...baseFields,
          awaitingNavigationResult: false,
          pendingDomRequestPayload: null,
          pendingDomFeedback: null,
          pendingNavigationNotes: [],
          pendingPromptFeedbackResult: {
            mode: 'append-only',
            appendContent: evaluation.appendContent,
            hasPendingFeedback: this.computeHasPendingFeedback({ pendingDomFeedback: null }),
          },
          promptFeedbackEventId: (this.body?.promptFeedbackEventId ?? 0) + 1,
        };
      } else if (evaluation.action === 'abort-wait-and-think') {
        const feedbackPrompt = buildDomFeedbackPrompt({
          payload,
          header: this.buildFeedbackHeader(currentStateName),
          openTabsCount,
          lastDomToolResult: this.body?.lastDomToolResult,
          pendingNavigationNotes: this.body?.pendingNavigationNotes,
        });
        patch = {
          ...baseFields,
          assistantStatus: 'thinking',
          isPendingNavigationTurn: false,
          isTurnIntentPending: false,
          awaitingNavigationResult: false,
          pendingDomRequestPayload: null,
          pendingDomFeedback: null,
          pendingNavigationNotes: [],
          pendingPromptFeedbackResult: {
            mode: 'abort-wait-and-think',
            prompt: feedbackPrompt,
            responseConstraint: buildTurnResponseJsonSchema(),
            hasPendingFeedback: this.computeHasPendingFeedback({ pendingDomFeedback: null }),
          },
          promptFeedbackEventId: (this.body?.promptFeedbackEventId ?? 0) + 1,
        };
      } else if (evaluation.action === 'queue-dom') {
        patch = {
          ...baseFields,
          awaitingNavigationResult: false,
          pendingDomRequestPayload: null,
          pendingDomFeedback: payload,
          pendingPromptFeedbackResult: {
            mode: 'queue-updated',
            hasPendingFeedback: true,
          },
          promptFeedbackEventId: (this.body?.promptFeedbackEventId ?? 0) + 1,
        };
      } else if (evaluation.action === 'think-now') {
        const feedbackPrompt = buildDomFeedbackPrompt({
          payload,
          header: this.buildFeedbackHeader(currentStateName),
          openTabsCount,
          lastDomToolResult: this.body?.lastDomToolResult,
          pendingNavigationNotes: this.body?.pendingNavigationNotes,
        });
        patch = {
          ...baseFields,
          assistantStatus: 'thinking',
          isPendingNavigationTurn: false,
          isTurnIntentPending: false,
          awaitingNavigationResult: false,
          pendingDomRequestPayload: null,
          pendingDomFeedback: null,
          pendingNavigationNotes: [],
          pendingPromptFeedbackResult: {
            mode: 'think-now',
            prompt: feedbackPrompt,
            responseConstraint: buildTurnResponseJsonSchema(),
            hasPendingFeedback: this.computeHasPendingFeedback({ pendingDomFeedback: null }),
          },
          promptFeedbackEventId: (this.body?.promptFeedbackEventId ?? 0) + 1,
        };
      } else {
        patch = baseFields;
      }
    }

    return patch;
  }

  @onStorageChanged<DomChangedPayload>('dom.changed')
  private handleDomChanged(signal: Signal<DomChangedPayload>): void {
    const payload = signal?.value;
    const patch = payload ? this.buildDomUpdatePatch(payload) : undefined;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  @onStorageChanged<PageActionCatalog>('page-interaction.catalog')
  private handlePageInteractionCatalog(signal: Signal<PageActionCatalog>): void {
    const catalog = signal?.value;
    let patch: Partial<TurnCoordinatorBody> | undefined;

    if (catalog?.url && isHttpWebUrl(catalog.url)) {
      const signature = `${catalog.url}|${catalog.timestamp ?? 0}|${catalog.listings?.length ?? 0}|${catalog.links?.length ?? 0}`;
      if (signature !== this.body?.lastPageInteractionCatalogSignature) {
        const domPayload = convertCatalogToDomPayload(
          catalog,
          formatPageCatalogForPrompt(catalog),
        ) as DomChangedPayload;
        const domPatch = this.buildDomUpdatePatch(domPayload, catalog);
        patch = {
          lastPageInteractionCatalogSignature: signature,
          ...(domPatch ?? { pageActionCatalog: catalog }),
        };
      }
    }

    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private buildToolOutcomeDispositionPatch(params: {
    signature: string;
    isUserDataSignature?: boolean;
    domain: 'navigate' | 'interact' | 'analyze';
    tool: string;
    success: boolean;
    headerLabel: string;
    summaryText: string;
    appendContent?: string;
    clearAwaitingNav?: boolean;
  }): Partial<TurnCoordinatorBody> {
    const isSpeakingOrThinking =
      this.body?.assistantStatus === 'speaking' || this.body?.assistantStatus === 'thinking';
    const userIsActive = isUserVoiceRecentlyActive(
      this.body?.isUserSpeaking,
      this.body?.lastUserVoiceAt,
      true,
    );
    const currentWorkflowState = this.body?.workflowStateMachine?.current ?? 'speak';
    const navUrl = this.body?.navigationUrl ?? this.body?.lastNavigationChanged?.url ?? '';
    const navigationStatus = resolveNavigationStatus(navUrl);
    const canSpeakResult =
      Boolean(this.body?.isExploring) && !this.body?.isPipClosed && !userIsActive;
    const feedbackPrompt = canSpeakResult
      ? buildToolOutcomeFeedbackPrompt({
          header: this.buildFeedbackHeader(currentWorkflowState),
          headerLabel: params.headerLabel,
          summaryText: params.summaryText,
          isFailure: !params.success,
        })
      : null;
    const shouldAppendOnly =
      Boolean(params.appendContent) && !feedbackPrompt && Boolean(this.body?.isExploring);
    let feedbackResult: TurnCoordinatorPromptFeedbackResult | undefined;

    if (feedbackPrompt && isSpeakingOrThinking) {
      feedbackResult = {
        mode: 'queue-updated',
        hasPendingFeedback: true,
      };
    } else if (feedbackPrompt) {
      feedbackResult = {
        mode: 'think-now',
        prompt: feedbackPrompt,
        responseConstraint: buildTurnResponseJsonSchema(),
        hasPendingFeedback: this.computeHasPendingFeedback({ pendingToolFeedbackPrompt: null }),
      };
    } else if (shouldAppendOnly && params.appendContent) {
      feedbackResult = {
        mode: 'append-only',
        appendContent: params.appendContent,
        hasPendingFeedback: this.computeHasPendingFeedback(),
      };
    }

    return {
      ...(params.isUserDataSignature
        ? { lastUserDataResultSignature: params.signature }
        : { lastToolResultSignature: params.signature }),
      ...(params.clearAwaitingNav
        ? {
            awaitingNavigationResult: false,
            isPendingNavigationTurn: false,
            awaitingNavigationStartedUrl: undefined,
            pendingDomRequestPayload: null,
          }
        : {}),
      pendingWorkflowTransitionPayload: {
        activeName: currentWorkflowState,
        navigationStatus,
        toolOutcome: {
          domain: params.domain,
          tool: params.tool,
          success: params.success,
        },
      },
      workflowTransitionEventId: (this.body?.workflowTransitionEventId ?? 0) + 1,
      ...(feedbackPrompt
        ? isSpeakingOrThinking
          ? { pendingToolFeedbackPrompt: feedbackPrompt }
          : { pendingToolFeedbackPrompt: null, assistantStatus: 'thinking' }
        : {}),
      ...(feedbackResult
        ? {
            pendingPromptFeedbackResult: feedbackResult,
            promptFeedbackEventId: (this.body?.promptFeedbackEventId ?? 0) + 1,
          }
        : {}),
    };
  }

  private applyParsedToolOutcome(parsed: ParsedToolOutcomeDescriptor): void {
    let patch: Partial<TurnCoordinatorBody> | undefined;
    if (parsed.accepted && parsed.signature) {
      if (parsed.isSilentSuccess) {
        patch = {
          lastToolResultSignature: parsed.signature,
          ...(parsed.domToolSnapshot ? { lastDomToolResult: parsed.domToolSnapshot } : {}),
        };
      } else if (parsed.domain && parsed.tool && parsed.headerLabel && parsed.summaryText) {
        patch = {
          ...(parsed.domToolSnapshot ? { lastDomToolResult: parsed.domToolSnapshot } : {}),
          ...(parsed.clearPendingDispatcherCall ? { pendingDispatcherCall: null } : {}),
          ...this.buildToolOutcomeDispositionPatch({
            signature: parsed.signature,
            isUserDataSignature: parsed.isUserDataSignature,
            domain: parsed.domain,
            tool: parsed.tool,
            success: Boolean(parsed.success),
            headerLabel: parsed.headerLabel,
            summaryText: parsed.summaryText,
            appendContent: parsed.appendContent,
            clearAwaitingNav: parsed.clearAwaitingNav,
          }),
        };
      }
    }
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  @onStorageChanged<{
    verb?: string;
    success?: boolean;
    detail?: Record<string, unknown>;
    timestamp?: number;
  }>('page-interaction.result')
  private handlePageInteractionResult(
    signal: Signal<{
      verb?: string;
      success?: boolean;
      detail?: Record<string, unknown>;
      timestamp?: number;
    }>,
  ): void {
    this.applyParsedToolOutcome(
      evaluatePageInteractionResultSignal({
        payload: signal?.value,
        lastToolResultSignature: this.body?.lastToolResultSignature,
        navUrl: this.body?.navigationUrl ?? this.body?.lastNavigationChanged?.url ?? '',
        missingFilters: this.body?.pendingMissingFilters ?? undefined,
        availableFilters: this.body?.pendingAvailableFilters ?? undefined,
      }),
    );
    if (this.body?.pendingMissingFilters || this.body?.pendingAvailableFilters) {
      this.updateDisposition({
        pendingMissingFilters: null,
        pendingAvailableFilters: null,
      });
    }
  }

  @onStorageChanged<{ operation?: string; message?: string }>('page-interaction.error')
  private handlePageInteractionError(
    signal: Signal<{ operation?: string; message?: string }>,
  ): void {
    this.applyParsedToolOutcome(
      evaluateDomainErrorSignal({
        error: signal?.value,
        defaultOperation: 'page-interaction',
        signaturePrefix: 'pi_err',
        domain: 'interact',
        headerPrefix: 'ERROR DE INTERACCIÓN EN PÁGINA',
        appendPrefix: 'ERROR DE HERRAMIENTA EN PÁGINA',
        clearAwaitingNav: true,
        lastToolResultSignature: this.body?.lastToolResultSignature,
      }),
    );
  }

  @onStorageChanged<{ operation?: string; message?: string }>('navigation.error')
  private handleNavigationError(
    signal: Signal<{ operation?: string; message?: string }>,
  ): void {
    this.applyParsedToolOutcome(
      evaluateDomainErrorSignal({
        error: signal?.value,
        defaultOperation: 'navigation',
        signaturePrefix: 'nav_err',
        domain: 'navigate',
        headerPrefix: 'INCIDENCIA DE NAVEGACIÓN',
        appendPrefix: 'INCIDENCIA DE NAVEGACIÓN',
        clearAwaitingNav: true,
        lastToolResultSignature: this.body?.lastToolResultSignature,
      }),
    );
  }

  @onStorageChanged<unknown>('navigation.tabs')
  private handleNavigationTabsResult(signal: Signal<unknown>): void {
    this.applyParsedToolOutcome(
      evaluateNavigationQuerySignal({
        expectedTool: 'get_tabs',
        activeTool: this.body?.pendingDispatcherCall?.tool,
        activeCallId: this.body?.pendingDispatcherCall?.callId,
        rawValue: signal?.value,
        signaturePrefix: 'nav_tabs',
        headerLabel: 'PESTAÑAS CONSULTADAS (get_tabs)',
        appendPrefix: 'RESULTADO DE PESTAÑAS',
        lastToolResultSignature: this.body?.lastToolResultSignature,
      }),
    );
  }

  @onStorageChanged<unknown>('navigation.history')
  private handleNavigationHistoryResult(signal: Signal<unknown>): void {
    this.applyParsedToolOutcome(
      evaluateNavigationQuerySignal({
        expectedTool: 'get_history',
        activeTool: this.body?.pendingDispatcherCall?.tool,
        activeCallId: this.body?.pendingDispatcherCall?.callId,
        rawValue: signal?.value,
        signaturePrefix: 'nav_hist',
        headerLabel: 'HISTORIAL CONSULTADO (get_history)',
        appendPrefix: 'RESULTADO DE HISTORIAL',
        lastToolResultSignature: this.body?.lastToolResultSignature,
      }),
    );
  }

  @onStorageChanged<Record<string, unknown>>('user-data.result')
  private handleUserDataResult(signal: Signal<Record<string, unknown>>): void {
    this.applyParsedToolOutcome(
      evaluateUserDataResultSignal({
        payload: signal?.value,
        currentWorkflowState: this.body?.workflowStateMachine?.current ?? 'speak',
        lastUserDataResultSignature: this.body?.lastUserDataResultSignature,
      }),
    );
  }

  @onStorageChanged<{ operation?: string; message?: string }>('user-data.error')
  private handleUserDataError(
    signal: Signal<{ operation?: string; message?: string }>,
  ): void {
    this.applyParsedToolOutcome(
      evaluateDomainErrorSignal({
        error: signal?.value,
        defaultOperation: 'user-data',
        signaturePrefix: 'ud_err',
        domain: 'analyze',
        headerPrefix: 'ERROR DE DATOS',
        appendPrefix: 'ERROR DE DATOS',
        lastToolResultSignature: this.body?.lastToolResultSignature,
      }),
    );
  }

  private buildActionsDispatchPayload(
    stateName: WorkflowStateName,
    intent: TurnCoordinatorIntentDescriptor,
    machine?: WorkflowStateMachine,
  ) {
    const lang =
      (this.body?.language ?? DEFAULT_COORDINATOR_LANGUAGE).split('-')[0].toLowerCase() === 'en'
        ? 'en'
        : 'es';
    const tools = resolveAuthorizedWorkflowTools(
      stateName,
      [
        { targetEvent: 'navigation.call', tools: DEFAULT_NAVIGATION_TOOLS[lang] },
        { targetEvent: 'page-interaction.call', tools: DEFAULT_PAGE_INTERACTION_TOOLS[lang] },
        { targetEvent: 'user-data.call', tools: DEFAULT_USER_DATA_TOOLS[lang] },
      ],
      machine ?? this.body?.workflowStateMachine,
    );
    const navUrl = this.body?.navigationUrl ?? this.body?.lastNavigationChanged?.url ?? '';
    const navigationStatus = resolveNavigationStatus(navUrl);
    const requirements = intent.requirements ?? this.body?.latestRequirements;
    const needsFreshSearch = isFreshSearchRequired(
      requirements,
      this.body?.lastExecutedSearchSignature,
    );
    const rawLinks =
      this.body?.pageActionCatalog?.links ?? this.body?.lastDomChanged?.links ?? [];
    const links = stateName === 'interaction' ? extractVisibleLinkLabels(rawLinks, 12) : undefined;
    const openTabs =
      stateName === 'navigate'
        ? (this.body?.navigationSession?.openTabs ?? []).map((tab) => ({
            id: tab.tabId,
            title: tab.title,
            url: tab.url,
          }))
        : undefined;
    const dom = stateName === 'interaction' ? this.body?.lastDomChanged : undefined;
    const catalog = stateName === 'interaction' ? this.body?.pageActionCatalog : undefined;

    return buildWorkflowDispatchBundle({
      stateName,
      dispatchSignal: DispatcherSignalType.DISPATCH,
      language: this.body?.language ?? DEFAULT_COORDINATOR_LANGUAGE,
      userText: intent.purpose,
      assistantOffer: intent.assistantOffer,
      sessionGoal: this.body?.sessionGoal,
      intentContext: intent.context,
      requirements,
      navigationStatus,
      needsFreshSearch,
      onpageChoice: this.body?.pendingOnpageSearchChoice,
      navUrl,
      openTabs,
      links,
      domTitle: dom?.title,
      domUrl: dom?.url,
      clickable: catalog?.clickable,
      fillable: catalog?.fillable,
      filters: catalog?.filters,
      tools,
    });
  }

  private handleWorkflowState(signal: Signal): void {
    const machine = (signal?.value as { machine?: WorkflowStateMachine } | undefined)?.machine;
    if (machine) {
      this.updateDisposition({
        workflowStateMachine: machine,
        pendingSessionStateResult: {
          workflowStatus: machine.current,
          workflow: machine,
        },
        sessionStateEventId: (this.body?.sessionStateEventId ?? 0) + 1,
      });
    }
  }

  private handleWorkflowTransitioned(signal: Signal): void {
    const machine = (signal?.value as { machine?: WorkflowStateMachine } | undefined)?.machine;
    const pendingIntent = this.body?.pendingTransitionIntent;
    if (machine) {
      const actionBundle = pendingIntent
        ? this.buildActionsDispatchPayload(machine.current, pendingIntent, machine)
        : null;
      this.updateDisposition({
        workflowStateMachine: machine,
        pendingTransitionIntent: null,
        pendingSessionStateResult: {
          workflowStatus: machine.current,
          workflow: machine,
        },
        sessionStateEventId: (this.body?.sessionStateEventId ?? 0) + 1,
        ...(actionBundle
          ? {
              pendingActionDispatch: actionBundle.dispatch,
              pendingDispatchTurnContext: actionBundle.turnContext,
              actionDispatchEventId: (this.body?.actionDispatchEventId ?? 0) + 1,
            }
          : {}),
      });
    }
  }

  private handleWorkflowTurnReady(signal: Signal): void {
    const result = signal?.value as WorkflowTurnReadyResult | undefined;
    if (result?.prompt) {
      const allowedStates = (
        Object.entries(result.machine.states) as Array<[WorkflowStateName, { status: string }]>
      )
        .filter(([, def]) => def.status !== 'pending' && def.status !== 'blocked')
        .map(([name]) => name);
      const responseConstraint = buildTurnResponseJsonSchema(
        allowedStates.length > 0 ? allowedStates : undefined,
      );
      const preservedGoal = resolveSessionGoalCandidate(
        this.body?.sessionGoal,
        result.userText ?? '',
      );

      this.updateDisposition({
        workflowStateMachine: result.machine,
        ...(preservedGoal ? { sessionGoal: preservedGoal } : {}),
        turnOriginWorkflowState: result.machine.current,
        pendingPlannedState: result.plannedState ?? null,
        pendingTurnReadyResult: {
          prompt: result.prompt,
          userText: result.userText ?? '',
          workflow: result.machine,
          workflowStatus: result.machine.current,
          responseConstraint,
          expectIntent: true,
          isWaitTurn: false,
          ...(preservedGoal ? { preservedGoal } : {}),
        },
        turnReadyEventId: (this.body?.turnReadyEventId ?? 0) + 1,
      });
    }
  }

  private handleWorkflowError(signal: Signal): void {
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    if (err?.message) {
      this.updateDisposition({
        lastError: {
          operation: err.operation ?? 'workflow',
          message: err.message,
        },
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    }
  }

  private handleRequirementsUpdated(signal: Signal): void {
    const result = signal?.value as RequirementsUpdatedResult | undefined;
    if (result?.saveCallPayload) {
      this.updateDisposition({
        latestRequirements: result.requirements,
        pendingStoreDispatch: {
          event: 'user-data.call',
          value: result.saveCallPayload as unknown as Record<string, unknown>,
        },
        storeDispatchEventId: (this.body?.storeDispatchEventId ?? 0) + 1,
      });
    }
  }

  private handleRequirementsError(signal: Signal): void {
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    if (err?.message) {
      console.warn(
        `[OffscreenTurnCoordinator] Requirements error (${err.operation ?? 'unknown'}):`,
        err.message,
      );
    }
  }

  private handleTurnContextError(signal: Signal): void {
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    if (err?.message) {
      console.warn(
        `[OffscreenTurnCoordinator] TurnContext error (${err.operation ?? 'unknown'}):`,
        err.message,
      );
    }
  }

  private handleDispatcherDispatched(signal: Signal): void {
    const dispatched = signal?.value as
      | (DispatcherDispatchedResult & {
          missingFilters?: string[];
          availableFilters?: string[];
        })
      | undefined;
    if (dispatched && dispatched.supported === false) {
      const missingFilters = dispatched.missingFilters ?? [];
      const navUrl = this.body?.navigationUrl ?? this.body?.lastNavigationChanged?.url ?? '';
      this.updateDisposition({
        pendingDispatchTurnContext: null,
        pendingMissingFilters: null,
        pendingAvailableFilters: null,
        awaitingNavigationResult: false,
        awaitingNavigationStartedUrl: undefined,
      });
      if (missingFilters.length > 0) {
        this.applyParsedToolOutcome(
          evaluateMissingFiltersOutcome({
            missingFilters,
            availableFilters: dispatched.availableFilters,
            navUrl,
            partialApplied: false,
            timestamp: dispatched.timestamp,
          }),
        );
      }
    } else if (dispatched?.targetEvent && dispatched?.tool) {
      const recentlyCancelled = Boolean(
        this.body?.lastCancelledNavigationAt &&
          Date.now() - this.body.lastCancelledNavigationAt < 10000,
      );
      if (recentlyCancelled && dispatched.targetEvent === 'navigation.call') {
        this.updateDisposition({
          pendingDispatchTurnContext: null,
          pendingMissingFilters: null,
          pendingAvailableFilters: null,
          awaitingNavigationResult: false,
          awaitingNavigationStartedUrl: undefined,
        });
      } else {
        const startsPageLoad = isPageLoadingTool(dispatched.tool);
        const turnContext = this.body?.pendingDispatchTurnContext ?? undefined;
        const onpageChoice = this.body?.pendingOnpageSearchChoice;
        const effectiveArgs =
          dispatched.tool === 'search' && onpageChoice === 'new_tab'
            ? { ...dispatched.args, newTab: true }
            : dispatched.tool === 'search' && onpageChoice === 'replace'
              ? { ...dispatched.args, newTab: false }
              : dispatched.args;
        const shouldRecordSearchSignature =
          dispatched.tool === 'search' ||
          (onpageChoice === 'filter' && dispatched.targetEvent === 'page-interaction.call');
        const nextSearchSignature = shouldRecordSearchSignature
          ? computeRequirementsSearchSignature(this.body?.latestRequirements)
          : undefined;
        const effectiveSignature =
          nextSearchSignature ?? this.body?.lastExecutedSearchSignature ?? null;
        const missingFilters =
          dispatched.missingFilters && dispatched.missingFilters.length > 0
            ? dispatched.missingFilters
            : null;
        const availableFilters =
          dispatched.availableFilters && dispatched.availableFilters.length > 0
            ? dispatched.availableFilters
            : null;

        this.updateDisposition({
          pendingDispatchTurnContext: null,
          pendingMissingFilters: missingFilters,
          pendingAvailableFilters: availableFilters,
          ...(shouldRecordSearchSignature
            ? {
                lastExecutedSearchSignature: effectiveSignature,
                pendingRequirementsMarkSearchedPayload: { signature: effectiveSignature },
                requirementsMarkSearchedEventId:
                  (this.body?.requirementsMarkSearchedEventId ?? 0) + 1,
                pendingOnpageSearchChoice: null,
                pendingOnpageSearchDecision: false,
              }
            : {}),
          pendingDispatcherCall: {
            targetEvent: dispatched.targetEvent,
            name: dispatched.name,
            tool: dispatched.tool,
            args: effectiveArgs,
            arguments: effectiveArgs,
            supported: dispatched.supported,
            callId: dispatched.callId,
            ...(turnContext ? { turnContext } : {}),
          },
          dispatcherCallEventId: (this.body?.dispatcherCallEventId ?? 0) + 1,
          ...(startsPageLoad
            ? {
                awaitingNavigationResult: true,
                awaitingNavigationSince: Date.now(),
                awaitingNavigationStartedUrl:
                  this.body?.navigationUrl ?? this.body?.lastNavigationChanged?.url,
              }
            : {
                awaitingNavigationResult: false,
                awaitingNavigationStartedUrl: undefined,
              }),
        });
      }
    }
  }

  private handleDispatcherError(signal: Signal): void {
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    if (err?.message) {
      this.updateDisposition({
        pendingDispatchTurnContext: null,
        awaitingNavigationResult: false,
        awaitingNavigationStartedUrl: undefined,
      });
    }
  }

  // --- Pure Single-Pulse Reactive Decorators (1 Handler = 1 Pulso) ---

  @onDispositionChanged<number>('turnReadyEventId')
  private onTurnReadyEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingTurnReadyResult;
    if (eventId && result) {
      this.pulse(SignalType.TURN_READY, result);
    }
  }

  @onDispositionChanged<number>('promptFeedbackEventId')
  private onPromptFeedbackEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingPromptFeedbackResult;
    if (eventId && result) {
      this.pulse(SignalType.PROMPT_FEEDBACK, result);
    }
  }

  @onDispositionChanged<number>('sessionStateEventId')
  private onSessionStateEventIdChanged(eventId?: number): void {
    const result = this.body?.pendingSessionStateResult;
    if (eventId && result) {
      this.pulse(SignalType.SESSION_STATE, result);
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(eventId?: number): void {
    const err = this.body?.lastError;
    if (eventId && err) {
      this.pulse(SignalType.ERROR, err);
    }
  }

  @onDispositionChanged<number>('workflowConfigureEventId')
  private onWorkflowConfigureEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingWorkflowConfigurePayload;
    if (eventId && payload) {
      this.pulse(WorkflowSignalType.CONFIGURE, payload);
    }
  }

  @onDispositionChanged<number>('workflowTransitionEventId')
  private onWorkflowTransitionEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingWorkflowTransitionPayload;
    if (eventId && payload) {
      this.pulse(WorkflowSignalType.TRANSITION, payload);
    }
  }

  @onDispositionChanged<number>('workflowSyncEventId')
  private onWorkflowSyncEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingWorkflowSyncPayload;
    if (eventId && payload) {
      this.pulse(WorkflowSignalType.SYNC_NAVIGATION, payload);
    }
  }

  @onDispositionChanged<number>('workflowPrepareTurnEventId')
  private onWorkflowPrepareTurnEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingWorkflowPrepareTurnPayload;
    if (eventId && payload) {
      this.pulse(WorkflowSignalType.PREPARE_TURN, payload);
    }
  }

  @onDispositionChanged<number>('requirementsSyncEventId')
  private onRequirementsSyncEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingRequirementsSyncPayload;
    if (eventId && payload) {
      this.pulse(RequirementsSignalType.SYNC, payload);
    }
  }

  @onDispositionChanged<number>('requirementsMarkSearchedEventId')
  private onRequirementsMarkSearchedEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingRequirementsMarkSearchedPayload;
    if (eventId && payload) {
      this.pulse(RequirementsSignalType.MARK_SEARCHED, payload);
    }
  }

  @onDispositionChanged<number>('turnContextSyncEventId')
  private onTurnContextSyncEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingTurnContextSyncPayload;
    if (eventId && payload) {
      this.pulse(TurnContextSignalType.SYNC, payload);
    }
  }

  @onDispositionChanged<number>('actionDispatchEventId')
  private onActionDispatchEventIdChanged(eventId?: number): void {
    const dispatch = this.body?.pendingActionDispatch;
    if (eventId && dispatch) {
      this.pulse(dispatch.signal, dispatch.payload);
    }
  }

  @onDispositionChanged<number>('storeDispatchEventId')
  private onStoreDispatchEventIdChanged(eventId?: number): void {
    const storeDispatch = this.body?.pendingStoreDispatch;
    if (eventId && storeDispatch) {
      this.pulse(CommunicationSignalType.SET, {
        event: storeDispatch.event,
        value: storeDispatch.value,
      });
    }
  }

  @onDispositionChanged<number>('dispatcherCallEventId')
  private onDispatcherCallEventIdChanged(eventId?: number): void {
    const call = this.body?.pendingDispatcherCall;
    if (eventId && call) {
      this.pulse(CommunicationSignalType.SET, {
        event: call.targetEvent,
        value: {
          name: call.name,
          tool: call.tool,
          args: call.args,
          arguments: call.arguments,
          supported: call.supported,
          callId: call.callId,
          ...(call.turnContext ? { turnContext: call.turnContext } : {}),
        },
      });
    }
  }

  @onDispositionChanged<number>('navigationCancelEventId')
  private onNavigationCancelEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingNavigationCancelPayload;
    if (eventId && payload) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'navigation.call',
        value: payload,
      });
    }
  }

  @onDispositionChanged<number>('domInspectEventId')
  private onDomInspectEventIdChanged(eventId?: number): void {
    const req = this.body?.pendingDomRequestPayload;
    if (eventId && req) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'page-interaction.call',
        value: {
          callId: req.requestId,
          name: 'inspect_page',
          tool: 'inspect_page',
          args: { ...(typeof req.tabId === 'number' ? { tabId: req.tabId } : {}) },
          arguments: { ...(typeof req.tabId === 'number' ? { tabId: req.tabId } : {}) },
          supported: true,
        },
      });
    }
  }
}

export default OffscreenTurnCoordinatorUca;
