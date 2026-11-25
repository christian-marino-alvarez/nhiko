import {
  type Cooky,
  type Disposition,
  type Port,
  type Signal,
  onDispositionChanged,
  onDispositionEqual,
} from '@christian-marino-alvarez/uca-core';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  Communication,
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine/offscreen';
import {
  ASSISTANT_SESSION_STORAGE_KEY,
  DataType as SessionMemoryDataType,
  SignalType as SessionMemorySignalType,
} from '@nhiko/capability-session-memory/constants';
import { OffscreenSessionMemory } from '@nhiko/capability-session-memory/engine/offscreen';
import {
  appendConversationTurn,
  resolveExploreTransitionPlan,
} from '@nhiko/capability-session-memory/schema';
import type {
  SessionMemoryHydratedResult,
  SessionMemoryRotationReadyResult,
  SessionTurn,
  SessionWorkflowStateName,
} from '@nhiko/capability-session-memory/types';
import {
  DataType as WorkflowDataType,
  SignalType as WorkflowSignalType,
  WORKFLOW_TARGET_EVENTS,
} from '@nhiko/capability-workflow/constants';
import { OffscreenWorkflow } from '@nhiko/capability-workflow/engine/offscreen';
import {
  applyWorkflowStateUpdate,
  canStartNavigatingFromOnboarding,
  createInitialWorkflowState,
  evaluateOnboardingMinimumRequirements,
  formatCompactWorkflowStatePrompt,
  transitionWorkflowState,
  workflowStateSchema,
} from '@nhiko/capability-workflow/schema';
import type { WorkflowState } from '@nhiko/capability-workflow/types';
import { SignalType as HearingSignalType } from '@nhiko/uca-hearing/constants';
import { OffscreenHearingUca } from '@nhiko/uca-hearing/engine/offscreen';
import type { HearingStreamResult, TranscriptDelta } from '@nhiko/uca-hearing/types';
import {
  DataType as LlmDataType,
  LlmIntent,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import type {
  LlmIntentResult,
  LlmQuotaResult,
  LlmStreamedResult,
} from '@nhiko/uca-llm/types';
import {
  DataType as DispatcherDataType,
  SignalType as DispatcherSignalType,
} from '@nhiko/uca-dispatcher/constants';
import { OffscreenDispatcherUca } from '@nhiko/uca-dispatcher/engine/offscreen';
import type {
  DispatcherCompletedResult,
  DispatcherFailedResult,
} from '@nhiko/uca-dispatcher/types';
import {
  DataType as NavigationDataType,
  NAVIGATION_CANCEL_SENTINEL,
  SignalType as NavigationSignalType,
} from '@nhiko/uca-navigation/constants';
import { OffscreenNavigationUca } from '@nhiko/uca-navigation/engine/offscreen';
import { formatNavigationUpdateForAssistant } from '@nhiko/uca-navigation/schema';
import type {
  NavigationCompletedResult,
  NavigationFailedResult,
  NavigationPageChangedResult,
  NavigationSessionData,
  NavigationSessionUpdatedResult,
  NavigationSyncUpdatedResult,
} from '@nhiko/uca-navigation/types';
import { SignalType as VoiceSignalType } from '@nhiko/uca-voice/constants';
import { OffscreenVoiceUca } from '@nhiko/uca-voice/engine/offscreen';
import {
  BARGE_IN_INTERRUPTION_DIRECTIVE,
  DataType,
  DEFAULT_LANGUAGE,
  PIP_OPEN_TRANSITION_SPEECH,
  SAVED_STORAGE_HINT,
  SignalType,
  USER_DATA_SNAPSHOT_EVENT,
  TURN_INFERENCE_MARKER,
} from '../constants.mjs';
import {
  ASSISTANT_TURN_RESPONSE_JSON_SCHEMA,
  assistantSpeakPayloadSchema,
  resolveContextualSystemInstruction,
} from '../schema.mjs';
import type {
  AssistantBody,
  AssistantConfigurePayload,
  AssistantDownloadPayload,
  AssistantListenPayload,
  AssistantPreparePayload,
  AssistantSpeakPayload,
  AssistantThinkPayload,
  ConversationSession,
} from '../types.mjs';
import { AssistantUca as BaseAssistantUca } from './index.mjs';
import {
  createBargeInInspectorTransform,
  createHearingLlmPromptTransform,
  createSpeechTurnRecorderTransform,
} from './transforms/index.mjs';

export class OffscreenAssistantUca extends BaseAssistantUca {
  static override readonly __ID__ = 'offscreen-assistant';
  static override readonly AIM =
    'Own the conversational session, incremental LLM context, Voice TTS, SessionMemory, explicit Assistant-controlled Workflow transitions, DispatcherUca (UserData), and reactive OffscreenNavigationUca';

  static override disposition: Disposition<AssistantBody> = {
    ...BaseAssistantUca.disposition,
    reactTo: [
      ...(BaseAssistantUca.disposition.reactTo ?? []),
      CommunicationSignalType.CHANGED,
      HearingSignalType.STREAM,
      HearingSignalType.STARTED,
      HearingSignalType.STOPPED,
      HearingSignalType.ERROR,
      LlmSignalType.STREAMED,
      LlmSignalType.INTENT,
      LlmSignalType.QUOTA,
      VoiceSignalType.SPEAKING,
      VoiceSignalType.SPOKEN,
      VoiceSignalType.STOPPED,
      VoiceSignalType.ERROR,
      SessionMemorySignalType.HYDRATED,
      SessionMemorySignalType.PERSISTED,
      SessionMemorySignalType.ROTATION_READY,
      SessionMemorySignalType.ERROR,
      WorkflowSignalType.STATE,
      WorkflowSignalType.ERROR,
      DispatcherSignalType.COMPLETED,
      DispatcherSignalType.FAILED,
      NavigationSignalType.COMPLETED,
      NavigationSignalType.PAGE_CHANGED,
      NavigationSignalType.SESSION_UPDATED,
      NavigationSignalType.SYNC_UPDATED,
      NavigationSignalType.CANCELLED,
      NavigationSignalType.FAILED,
    ],
    inputs: [
      ...(BaseAssistantUca.disposition.inputs ?? []).filter(
        (input: Port) =>
          input.signal !== LlmSignalType.STATUS &&
          input.signal !== LlmSignalType.SESSION_CREATED &&
          input.signal !== LlmSignalType.STREAMED &&
          input.signal !== LlmSignalType.RESPONSE &&
          input.signal !== SignalType.RESPONSE &&
          input.signal !== SignalType.SPEAK &&
          input.signal !== SignalType.THINK,
      ),
      {
        signal: LlmSignalType.STATUS,
        type: LlmDataType.STATUS_RESULT,
        description: 'Synchronize LLM availability and prewarm session in background',
        handler: OffscreenAssistantUca.prototype.handleLlmStatus,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Confirm LLM session creation and inject prior summary when needed',
        handler: OffscreenAssistantUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: SignalType.SPEAK,
        type: DataType.SPEAK_PAYLOAD,
        schema: assistantSpeakPayloadSchema,
        description: 'Emit discrete speech utterance to Voice UCA',
        handler: OffscreenAssistantUca.prototype.handleSpeak,
      },
      {
        signal: SignalType.THINK,
        type: DataType.THINK_PAYLOAD,
        description: 'Handle page/PiP lifecycle prompts and discrete thinking turns',
        handler: OffscreenAssistantUca.prototype.handleOffscreenThink,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'React to cross-context Assistant commands on Session Storage',
        handler: OffscreenAssistantUca.prototype.handleCommunicationChanged,
      },
      {
        signal: HearingSignalType.STREAM,
        type: HearingSignalType.STREAM,
        description: 'Receive transcript delta ReadableStream from Hearing UCA',
        handler: OffscreenAssistantUca.prototype.handleHearingStream,
      },
      {
        signal: LlmSignalType.STREAMED,
        type: LlmDataType.STREAMED_RESULT,
        description: 'Tee LLM output stream to Voice, Hearing echo gate, and PiP UI',
        handler: OffscreenAssistantUca.prototype.handleOffscreenLlmStreamed,
      },
      {
        signal: LlmSignalType.INTENT,
        type: LlmDataType.INTENT_RESULT,
        description: 'Apply resolved stateUpdate delta to OffscreenWorkflow',
        handler: OffscreenAssistantUca.prototype.handleOffscreenLlmIntent,
      },
      {
        signal: LlmSignalType.QUOTA,
        type: LlmDataType.QUOTA_RESULT,
        description: 'Forward Prompt API context quota pressure to OffscreenSessionMemory',
        handler: OffscreenAssistantUca.prototype.handleLlmQuota,
      },
      {
        signal: VoiceSignalType.SPEAKING,
        type: VoiceSignalType.SPEAKING,
        description: 'React to physical audio playback start on DAC',
        handler: OffscreenAssistantUca.prototype.handleVoiceSpeaking,
      },
      {
        signal: VoiceSignalType.SPOKEN,
        type: VoiceSignalType.SPOKEN,
        description: 'React to speech playback completion on Voice UCA',
        handler: OffscreenAssistantUca.prototype.handleVoiceSpoken,
      },
      {
        signal: VoiceSignalType.STOPPED,
        type: VoiceSignalType.STOPPED,
        description: 'React to physical speech stop after interruption',
        handler: OffscreenAssistantUca.prototype.handleVoiceStopped,
      },
      {
        signal: VoiceSignalType.ERROR,
        type: VoiceSignalType.ERROR,
        description: 'React to Voice UCA synthesis errors',
        handler: OffscreenAssistantUca.prototype.handleVoiceError,
      },
      {
        signal: SessionMemorySignalType.HYDRATED,
        type: SessionMemoryDataType.HYDRATED_RESULT,
        description: 'Hydrate Assistant session memory and WorkflowState',
        handler: OffscreenAssistantUca.prototype.handleSessionMemoryHydrated,
      },
      {
        signal: SessionMemorySignalType.ROTATION_READY,
        type: SessionMemoryDataType.ROTATION_READY_RESULT,
        description: 'Rotate LLM session via clone() with summarized context and retained turns',
        handler: OffscreenAssistantUca.prototype.handleSessionMemoryRotationReady,
      },
      {
        signal: SessionMemorySignalType.ERROR,
        type: SessionMemoryDataType.ERROR_RESULT,
        description: 'Log SessionMemory persistence or summarization errors',
        handler: OffscreenAssistantUca.prototype.handleSessionMemoryError,
      },
      {
        signal: WorkflowSignalType.STATE,
        type: WorkflowDataType.STATE,
        description: 'Receive updated WorkflowState and dispatch WebMCP tools when required',
        handler: OffscreenAssistantUca.prototype.handleWorkflowState,
      },
      {
        signal: WorkflowSignalType.ERROR,
        type: WorkflowDataType.ERROR_RESULT,
        description: 'Log Workflow validation errors',
        handler: OffscreenAssistantUca.prototype.handleWorkflowError,
      },
      {
        signal: DispatcherSignalType.COMPLETED,
        type: DispatcherDataType.COMPLETED_RESULT,
        description: 'React to completed UserData tool execution from OffscreenDispatcherUca',
        handler: OffscreenAssistantUca.prototype.handleDispatcherCompleted,
      },
      {
        signal: DispatcherSignalType.FAILED,
        type: DispatcherDataType.FAILED_RESULT,
        description: 'React to UserData planning or execution failures from OffscreenDispatcherUca',
        handler: OffscreenAssistantUca.prototype.handleDispatcherFailed,
      },
      {
        signal: NavigationSignalType.COMPLETED,
        type: NavigationDataType.COMPLETED_RESULT,
        description: 'Hydrate Assistant context from completed Navigation query or action without interrupting speech',
        handler: OffscreenAssistantUca.prototype.handleNavigationCompleted,
      },
      {
        signal: NavigationSignalType.PAGE_CHANGED,
        type: NavigationDataType.PAGE_CHANGED_RESULT,
        description: 'Hydrate Assistant context from settled assisted or manual page visit without interrupting speech',
        handler: OffscreenAssistantUca.prototype.handleNavigationPageChanged,
      },
      {
        signal: NavigationSignalType.SESSION_UPDATED,
        type: NavigationDataType.SESSION_UPDATED_RESULT,
        description: 'Sync NavigationSession active tab/window references into Assistant and Workflow',
        handler: OffscreenAssistantUca.prototype.handleNavigationSessionUpdated,
      },
      {
        signal: NavigationSignalType.SYNC_UPDATED,
        type: NavigationDataType.SYNC_UPDATED_RESULT,
        description: 'Mirror nhiko:navigation:sync pendingAssistantInference flag into Assistant disposition',
        handler: OffscreenAssistantUca.prototype.handleNavigationSyncUpdated,
      },
      {
        signal: NavigationSignalType.CANCELLED,
        type: NavigationDataType.CANCELLED_RESULT,
        description: 'Clear deferred navigation state after user or PiP cancellation',
        handler: OffscreenAssistantUca.prototype.handleNavigationCancelled,
      },
      {
        signal: NavigationSignalType.FAILED,
        type: NavigationDataType.FAILED_RESULT,
        description: 'Hydrate Assistant context with navigation error without interrupting active speech',
        handler: OffscreenAssistantUca.prototype.handleNavigationFailed,
      },
    ],
    outputs: [
      ...(BaseAssistantUca.disposition.outputs ?? []),
      {
        signal: HearingSignalType.START,
        type: HearingSignalType.START,
        description: 'Start active listening in Hearing UCA',
      },
      {
        signal: HearingSignalType.STOP,
        type: HearingSignalType.STOP,
        description: 'Stop active listening in Hearing UCA',
      },
      {
        signal: HearingSignalType.FEED_STREAM,
        type: HearingSignalType.FEED_STREAM,
        description: 'Feed assistant speech stream to Hearing UCA Half-Duplex echo gate',
      },
      {
        signal: HearingSignalType.FEED_SPOKEN,
        type: HearingSignalType.FEED_SPOKEN,
        description: 'Notify speaking status to Hearing UCA',
      },
      {
        signal: LlmSignalType.AVAILABLE,
        type: LlmDataType.AVAILABLE_PAYLOAD,
        description: 'Check LLM availability upon Offscreen startup',
      },
      {
        signal: LlmSignalType.STREAM,
        type: LlmDataType.STREAM_PAYLOAD,
        description: 'Stream user voice turn to LLM UCA',
      },
      {
        signal: LlmSignalType.CANCEL,
        type: LlmDataType.CANCEL_PAYLOAD,
        description: 'Cancel active LLM inference upon barge-in',
      },
      {
        signal: LlmSignalType.APPEND,
        type: LlmDataType.APPEND_PAYLOAD,
        description: 'Inject live context or interruption directives into active LLM session',
      },
      {
        signal: VoiceSignalType.SETUP,
        type: VoiceSignalType.SETUP,
        description: 'Configure autonomous voice engine in Voice UCA',
      },
      {
        signal: VoiceSignalType.STREAM,
        type: VoiceSignalType.STREAM,
        description: 'Stream spoken response chunks to Voice UCA',
      },
      {
        signal: VoiceSignalType.SPEAK,
        type: VoiceSignalType.SPEAK,
        description: 'Dispatch discrete utterance to Voice UCA',
      },
      {
        signal: VoiceSignalType.STOP,
        type: VoiceSignalType.STOP,
        description: 'Stop active voice playback upon barge-in',
      },
      {
        signal: SignalType.SPOKEN,
        type: DataType.SPOKEN_RESULT,
        description: 'Notify completion of assistant utterance',
      },
      {
        signal: SessionMemorySignalType.HYDRATE,
        type: SessionMemoryDataType.HYDRATE_PAYLOAD,
        description: 'Request persisted session hydration from OffscreenSessionMemory',
      },
      {
        signal: SessionMemorySignalType.PERSIST,
        type: SessionMemoryDataType.PERSIST_PAYLOAD,
        description: 'Persist updated ConversationSession via OffscreenSessionMemory',
      },
      {
        signal: SessionMemorySignalType.ROTATE_QUOTA,
        type: SessionMemoryDataType.ROTATE_QUOTA_PAYLOAD,
        description: 'Request quota summarization and seedPrompt generation',
      },
      {
        signal: SessionMemorySignalType.CONFIRM_ROTATED,
        type: SessionMemoryDataType.BODY,
        description: 'Confirm rotated LLM session creation to OffscreenSessionMemory',
      },
      {
        signal: SessionMemorySignalType.RESET_ROTATION,
        type: SessionMemoryDataType.BODY,
        description: 'Reset in-flight quota rotation lock when exploration closes',
      },
      {
        signal: WorkflowSignalType.CONFIGURE,
        type: WorkflowDataType.STATE,
        description: 'Configure hydrated WorkflowState in OffscreenWorkflow',
      },
      {
        signal: WorkflowSignalType.TRANSITION,
        type: WorkflowDataType.STATE,
        description: 'Evaluate gates and transition WorkflowState in OffscreenWorkflow',
      },
      {
        signal: WorkflowSignalType.RESET,
        type: WorkflowDataType.RESET_PAYLOAD,
        description: 'Reset OffscreenWorkflow to initial onboarding state',
      },
      {
        signal: DispatcherSignalType.DISPATCH,
        type: DispatcherDataType.DISPATCH_PAYLOAD,
        description: 'Delegate UserData tool execution to stateless OffscreenDispatcherUca',
      },
      {
        signal: DispatcherSignalType.CANCEL,
        type: DispatcherDataType.CANCEL_PAYLOAD,
        description: 'Cancel active Dispatcher calls on barge-in (preserving persistence) or PiP close',
      },
      {
        signal: NavigationSignalType.REQUEST,
        type: NavigationDataType.REQUEST_PAYLOAD,
        description: 'Emit discrete navigation request from stateUpdate.navigationContext to OffscreenNavigationUca',
      },
      {
        signal: NavigationSignalType.CANCEL,
        type: NavigationDataType.CANCEL_PAYLOAD,
        description: 'Abort active navigation on explicit user cancellation or PiP close',
      },
      {
        signal: NavigationSignalType.SET_SYNC,
        type: NavigationDataType.SET_SYNC_PAYLOAD,
        description: 'Set or clear pendingAssistantInference flag in nhiko:navigation:sync Storage',
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
      this.addToCatalog(OffscreenHearingUca, { source: `${this.id}:${OffscreenHearingUca.__ID__}` }),
      this.addToCatalog(OffscreenVoiceUca, { source: `${this.id}:${OffscreenVoiceUca.__ID__}` }),
      this.addToCatalog(OffscreenSessionMemory, {
        source: `${this.id}:${OffscreenSessionMemory.__ID__}`,
      }),
      this.addToCatalog(OffscreenWorkflow, {
        source: `${this.id}:${OffscreenWorkflow.__ID__}`,
      }),
      this.addToCatalog(OffscreenDispatcherUca, {
        source: `${this.id}:${OffscreenDispatcherUca.__ID__}`,
      }),
      this.addToCatalog(OffscreenNavigationUca, {
        source: `${this.id}:${OffscreenNavigationUca.__ID__}`,
      }),
    ];
  }

  public constructor(id: string = OffscreenAssistantUca.__ID__) {
    super(id);
  }

  protected override onReady(): void {
    super.onReady?.();
    const lang = this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    this.updateDisposition({
      workflowState: createInitialWorkflowState({}, lang),
      startupSyncId: (this.body?.startupSyncId ?? 0) + 1,
    });
  }

  private getActiveWorkflowState(): WorkflowState {
    return (
      this.body?.workflowState ??
      createInitialWorkflowState({}, this.body?.listenLanguage ?? DEFAULT_LANGUAGE)
    );
  }

  private getSessionDialogs(): SessionTurn[] {
    return this.body?.assistantSession?.dialogs ?? this.body?.conversationTurns ?? [];
  }

  private resolveUpdatedAssistantSession(updates: {
    status?: SessionWorkflowStateName;
    goal?: string;
    workflow?: WorkflowState;
    summary?: string;
    dialogs?: SessionTurn[];
  }): ConversationSession {
    const prev = this.body?.assistantSession;
    const resolvedWorkflow = updates.workflow ?? this.body?.workflowState;
    const resolvedSummary = updates.summary ?? prev?.summary ?? this.body?.sessionSummary;
    const nextGoal = updates.goal ?? prev?.goal ?? '';
    const nextStatus: SessionWorkflowStateName =
      updates.status ?? resolvedWorkflow?.current ?? prev?.status ?? 'onboarding';
    const nextDialogs = updates.dialogs ?? prev?.dialogs ?? this.body?.conversationTurns ?? [];
    const serializedWorkflow = resolvedWorkflow
      ? (resolvedWorkflow as unknown as Record<string, unknown>)
      : prev?.workflow;
    const now = Date.now();

    return {
      id: prev?.id ?? `assistant_${now}`,
      goal: nextGoal,
      status: nextStatus,
      ...(serializedWorkflow ? { workflow: serializedWorkflow } : {}),
      timestamp: now,
      ...(resolvedSummary !== undefined ? { summary: resolvedSummary } : {}),
      dialogs: nextDialogs,
    };
  }

  private buildRecordedTurnPatch(
    role: 'user' | 'assistant',
    rawText: string,
    sessionUpdates?: { status?: SessionWorkflowStateName; goal?: string; workflow?: WorkflowState },
  ): Partial<AssistantBody> {
    const nextTurns = appendConversationTurn(this.getSessionDialogs(), role, rawText);
    return nextTurns
      ? {
          conversationTurns: nextTurns,
          assistantSession: this.resolveUpdatedAssistantSession({
            ...sessionUpdates,
            dialogs: nextTurns,
          }),
        }
      : {};
  }

  private recordConversationTurn(role: 'user' | 'assistant', rawText: string): void {
    const patch = this.buildRecordedTurnPatch(role, rawText);
    if (patch.conversationTurns) {
      this.updateDisposition(patch);
    }
  }

  private resolveWorkflowPromptPhaseKey(wf: WorkflowState): string {
    const readySuffix =
      wf.current === 'onboarding' &&
      canStartNavigatingFromOnboarding(wf.input.requirements, Boolean(wf.input.priorGateBlocked))
        .allowed
        ? ':ready'
        : '';
    return `${wf.current}${readySuffix}`;
  }

  private finalizeUserTurn(userText: string, isExploring: boolean): void {
    const trimmed = userText.trim();
    if (isExploring && trimmed) {
      const priorTurns = this.getSessionDialogs();
      const priorAssistantTurn = [...priorTurns]
        .reverse()
        .find((turn) => turn.role === 'assistant');
      const currentGoal = this.body?.assistantSession?.goal?.trim() || trimmed;
      const turnPatch = this.buildRecordedTurnPatch('user', trimmed, {
        goal: currentGoal,
      });
      const currentWorkflow = this.getActiveWorkflowState();
      const shouldClearPendingNav = Boolean(this.body?.pendingNavigationInference);

      this.updateDisposition({
        status: 'thinking',
        interrupted: false,
        lastUserTranscript: trimmed,
        lastAssistantQuestion: priorAssistantTurn?.text?.trim() || this.body?.lastAssistantQuestion,
        lastPromptedWorkflowState: this.resolveWorkflowPromptPhaseKey(currentWorkflow),
        ...(shouldClearPendingNav
          ? {
              pendingNavigationInference: false,
              pendingNavigationSyncReason: null,
              pendingNavigationSetSyncPayload: {
                pendingAssistantInference: false,
                reason: 'consumed-by-user-turn',
              },
              navigationSetSyncEventId: (this.body?.navigationSetSyncEventId ?? 0) + 1,
            }
          : {}),
        ...turnPatch,
      });
    } else if (trimmed) {
      this.updateDisposition({
        status: 'thinking',
        interrupted: false,
      });
    }
  }

  protected override handleLlmStatus(signal: Signal): void {
    const payload = signal.value as
      | { status?: string; suitability?: { isLocalFeasible?: boolean } }
      | undefined;
    const isReady = payload?.status === 'ready';
    const isAvailable =
      payload?.status === 'available' || payload?.status === 'readily' || isReady;
    const isBusyOrPreparing =
      this.body?.status === 'downloading' ||
      this.body?.status === 'preparing' ||
      this.body?.status === 'speaking' ||
      this.body?.status === 'listening' ||
      this.body?.status === 'thinking';
    const shouldPrewarm =
      (payload?.status === 'available' || payload?.status === 'readily') &&
      !this.body?.sessionRequested &&
      this.body?.status !== 'preparing' &&
      this.body?.status !== 'ready';
    const lang = this.body?.listenLanguage ?? DEFAULT_LANGUAGE;

    this.updateDisposition({
      availableResult: {
        available: isAvailable,
        status: payload?.status ?? 'unknown',
        isLocalFeasible: payload?.suitability?.isLocalFeasible,
      },
      availableSyncId: (this.body?.availableSyncId ?? 0) + 1,
      ...(shouldPrewarm
        ? {
            status: 'preparing',
            listenLanguage: lang,
            systemInstruction:
              this.body?.systemInstruction?.trim() || this.resolveSystemInstruction(lang),
            initialPrompts: this.body?.initialPrompts ?? this.resolveInitialPrompts(lang),
            sessionRequested: true,
            sessionRequestId: (this.body?.sessionRequestId ?? 0) + 1,
            ...this.resolveVoiceSetupPatch(lang),
          }
        : isReady && !isBusyOrPreparing
          ? { status: 'ready', ...this.resolveVoiceSetupPatch() }
          : {}),
    });
  }

  private handleOffscreenThink(signal: Signal): void {
    const payload = this.extractPayload<AssistantThinkPayload>(signal.value);
    const promptText = payload?.prompt ?? '';
    const isPipClosedPrompt =
      promptText.includes('"action":"pip_cerrado"') ||
      promptText.includes('"action": "pip_cerrado"');
    const isPipOpenedPrompt =
      promptText.includes('"action":"pip_abierto"') ||
      promptText.includes('"action": "pip_abierto"');
    const lang = this.body?.listenLanguage ?? DEFAULT_LANGUAGE;

    const priorSpoken = this.body?.pendingPriorSpokenText?.trim();
    if (isPipOpenedPrompt && !this.body?.isExploring) {
      const plan = resolveExploreTransitionPlan({
        language: lang,
        hasInitializedExploreSession: this.body?.hasInitializedExploreSession,
        existingSummary: this.body?.sessionSummary,
        dialogs: this.getSessionDialogs(),
      });
      const initialWorkflow =
        this.body?.workflowState ??
        createInitialWorkflowState(
          this.body?.hasSavedUserData
            ? {
                savedStorageAvailable: true,
                savedStorageHint: SAVED_STORAGE_HINT,
              }
            : {},
          lang,
        );
      const nextSession = this.resolveUpdatedAssistantSession({
        status: initialWorkflow.current,
        workflow: initialWorkflow,
        summary: plan.exploreSummary,
        dialogs: plan.hasExistingExploreSession ? plan.retainedTurns : [],
      });

      this.updateDisposition({
        isExploring: true,
        isPipClosed: false,
        hasIntroduced: true,
        hasInitializedExploreSession: true,
        workflowState: initialWorkflow,
        lastPromptedWorkflowState: undefined,
        deferredWorkflowTransitionTarget: null,
        pendingBlockedTransitionFeedback: null,
        pendingNavigationInference: false,
        pendingNavigationSyncReason: null,
        lastAppendedNavigationSignature: null,
        deferredNavigationContext: null,
        deferredNavigationInitialSearch: false,
        pendingNavigationSetSyncPayload: {
          pendingAssistantInference: false,
          reason: 'pip-opened',
        },
        navigationSetSyncEventId: (this.body?.navigationSetSyncEventId ?? 0) + 1,
        systemInstruction: this.resolveSystemInstruction(lang, true),
        initialPrompts: [],
        sessionSummary: plan.exploreSummary,
        pendingSummaryInject: false,
        pendingSeedPrompts: plan.seedPrompts,
        assistantSession: nextSession,
        ...(plan.hasExistingExploreSession ? {} : { conversationTurns: [] }),
        sessionRecreateMode: plan.recreateMode,
        sessionRotateRequestId: (this.body?.sessionRotateRequestId ?? 0) + 1,
        status: 'speaking',
        activeExpectIntent: false,
        speechText: PIP_OPEN_TRANSITION_SPEECH,
        pendingPriorSpokenText: PIP_OPEN_TRANSITION_SPEECH,
        thoughtPriorSpokenText: undefined,
        speakRequestId: (this.body?.speakRequestId ?? 0) + 1,
      });
    } else if (isPipClosedPrompt) {
      this.updateDisposition({
        isExploring: false,
        isPipClosed: true,
        lastPromptedWorkflowState: undefined,
        deferredWorkflowTransitionTarget: null,
        pendingBlockedTransitionFeedback: null,
        pendingNavigationInference: false,
        pendingNavigationSyncReason: null,
        deferredNavigationContext: null,
        deferredNavigationInitialSearch: false,
        pendingQuotaRotatePayload: null,
        sessionRotationResetId: (this.body?.sessionRotationResetId ?? 0) + 1,
        status: 'thinking',
        activeExpectIntent: false,
        pendingPriorSpokenText: undefined,
        thoughtPriorSpokenText: priorSpoken || undefined,
        thoughtPrompt: promptText,
        thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
      });
    } else {
      this.updateDisposition({
        status: 'thinking',
        activeExpectIntent: false,
        pendingPriorSpokenText: undefined,
        thoughtPriorSpokenText: priorSpoken || undefined,
        thoughtPrompt: promptText,
        thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
      });
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleStorageCheckSuitability(signal);
    this.handleStorageConfigure(signal as Signal<AssistantConfigurePayload>);
    this.handleStorageDownload(signal as Signal<AssistantDownloadPayload>);
    this.handleStoragePrepare(signal as Signal<AssistantPreparePayload>);
    this.handleStorageListen(signal as Signal<AssistantListenPayload>);
    this.handleStorageThink(signal as Signal<AssistantThinkPayload>);
    this.handleStorageSpeak(signal as Signal<AssistantSpeakPayload>);
    this.handleStorageUserDataSnapshot(signal);
  }

  @onStorageChanged(SignalType.CHECK_SUITABILITY)
  private handleStorageCheckSuitability(signal: Signal): void {
    this.handleCheckSuitability(signal);
  }

  @onStorageChanged<AssistantConfigurePayload>(SignalType.CONFIGURE)
  private handleStorageConfigure(signal: Signal<AssistantConfigurePayload>): void {
    const value = signal.value;
    this.updateDisposition({
      ...this.buildConfigureDispositionPatch(value, Boolean(this.body?.lastVoiceError)),
      status: 'downloading',
      availableResult: {
        available: true,
        status: 'available',
        isLocalFeasible: true,
      },
      availableSyncId: (this.body?.availableSyncId ?? 0) + 1,
    });
  }

  @onStorageChanged<AssistantDownloadPayload>(SignalType.DOWNLOAD)
  private handleStorageDownload(signal: Signal<AssistantDownloadPayload>): void {
    this.handleDownload({ ...signal, value: signal.value });
  }

  @onStorageChanged<AssistantPreparePayload>(SignalType.PREPARE)
  private handleStoragePrepare(signal: Signal<AssistantPreparePayload>): void {
    this.handlePrepare({ ...signal, value: signal.value });
  }

  @onStorageChanged<AssistantListenPayload>(SignalType.LISTEN)
  private handleStorageListen(signal: Signal<AssistantListenPayload>): void {
    const listenPatch = this.buildListenDispositionPatch(signal.value);
    this.updateDisposition({
      ...listenPatch,
      hasIntroduced: true,
      hearingStartRequestId: (this.body?.hearingStartRequestId ?? 0) + 1,
    });
  }

  @onStorageChanged<AssistantThinkPayload>(SignalType.THINK)
  private handleStorageThink(signal: Signal<AssistantThinkPayload>): void {
    this.handleOffscreenThink({ ...signal, value: signal.value });
  }

  @onStorageChanged<AssistantSpeakPayload>(SignalType.SPEAK)
  private handleStorageSpeak(signal: Signal<AssistantSpeakPayload>): void {
    this.handleSpeak({ ...signal, value: signal.value });
  }

  @onStorageChanged(USER_DATA_SNAPSHOT_EVENT)
  private handleStorageUserDataSnapshot(signal: Signal): void {
    const snap = signal.value as Record<string, unknown> | undefined;
    if (snap && typeof snap === 'object') {
      const req = snap.requirements as Record<string, unknown> | undefined;
      const hasSavedRequirements = Boolean(
        req &&
          typeof req === 'object' &&
          Object.keys(req).some((k) => {
            const val = req[k];
            return Array.isArray(val) ? val.length > 0 : Boolean(val);
          }),
      );
      const counts = snap.counts as Record<string, number> | undefined;
      const propertiesCount =
        typeof snap.propertiesCount === 'number' ? snap.propertiesCount : (counts?.properties ?? 0);
      const appointmentsCount =
        typeof snap.appointmentsCount === 'number'
          ? snap.appointmentsCount
          : (counts?.appointments ?? 0);
      const favoritePagesCount =
        typeof snap.favoritePagesCount === 'number'
          ? snap.favoritePagesCount
          : (counts?.favoritePages ?? 0);
      const hasAnySavedData =
        hasSavedRequirements ||
        propertiesCount > 0 ||
        appointmentsCount > 0 ||
        favoritePagesCount > 0;
      const currentWorkflow = this.getActiveWorkflowState();
      this.updateDisposition({
        hasSavedUserData: hasAnySavedData,
        workflowState: {
          ...currentWorkflow,
          input: {
            ...currentWorkflow.input,
            ...(hasSavedRequirements && req ? { requirements: req } : {}),
            ...(hasAnySavedData
              ? {
                  savedStorageAvailable: true,
                  savedStorageHint: SAVED_STORAGE_HINT,
                }
              : {}),
          },
        },
      });
    }
  }

  protected override resolveEffectiveSystemInstruction(): string {
    return this.resolveContextualSystemInstruction();
  }

  private resolveContextualSystemInstruction(): string {
    const customInstruction = this.body?.systemInstruction?.trim();
    const base =
      customInstruction ||
      this.resolveSystemInstruction(this.body?.listenLanguage, Boolean(this.body?.isExploring));
    return resolveContextualSystemInstruction({
      baseInstruction: base,
      hasIntroduced: this.body?.hasIntroduced,
      language: this.body?.listenLanguage,
    });
  }

  private createBargeInInspector(): TransformStream<TranscriptDelta, TranscriptDelta> {
    return createBargeInInspectorTransform({
      isUserSpeaking: () => Boolean(this.body?.isUserSpeaking),
      onBargeIn: (chunk) => {
        this.interruptAssistantSpeech(chunk);
      },
      onUserSpeechStart: () => {
        this.updateDisposition({
          isUserSpeaking: true,
          lastUserVoiceAt: Date.now(),
        });
      },
      onUserSpeechEnd: () => {
        this.updateDisposition({
          isUserSpeaking: false,
        });
      },
    });
  }

  private createHearingLlmPrompt() {
    return createHearingLlmPromptTransform({
      isExploring: () => Boolean(this.body?.isExploring),
      getResetToken: () => this.body?.hearingTurnResetToken ?? 0,
      formatStateContext: () => {
        const wf = this.getActiveWorkflowState();
        const phaseKey = this.resolveWorkflowPromptPhaseKey(wf);
        return formatCompactWorkflowStatePrompt(wf, {
          compactRepeat: this.body?.lastPromptedWorkflowState === phaseKey,
          language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
        });
      },
      onFinalizeTurn: (fullUserText, exploring) => {
        this.finalizeUserTurn(fullUserText, exploring);
      },
      resolveResponseConstraint: () => ASSISTANT_TURN_RESPONSE_JSON_SCHEMA,
      resolveContextualSystemInstruction: () => this.resolveContextualSystemInstruction(),
    });
  }

  private handleHearingStream(signal: Signal): void {
    const payload = signal.value as HearingStreamResult | undefined;
    const stream = payload?.stream as ReadableStream<TranscriptDelta> | undefined;
    if (stream) {
      const inspectedStream = stream.pipeThrough(this.createBargeInInspector());
      const [llmRawStream, uiStream] = inspectedStream.tee();
      const llmStream = llmRawStream.pipeThrough(this.createHearingLlmPrompt());

      this.updateDisposition({
        pendingHearingLlmStream: llmStream,
        pendingHearingUiStream: uiStream,
        hearingStreamId: (this.body?.hearingStreamId ?? 0) + 1,
      });
    }
  }

  private interruptAssistantSpeech(_chunk: TranscriptDelta): void {
    const currentStatus = this.body?.status ?? '';
    const isInterruptible = currentStatus === 'speaking';

    if (isInterruptible) {
      const shouldClearPendingNav = Boolean(this.body?.pendingNavigationInference);
      this.updateDisposition({
        status: 'listening',
        interrupted: true,
        pendingLlmIntentTurn: false,
        deferredWorkflowTransitionTarget: null,
        pendingBlockedTransitionFeedback: null,
        ...(shouldClearPendingNav
          ? {
              pendingNavigationInference: false,
              pendingNavigationSyncReason: null,
              pendingNavigationSetSyncPayload: {
                pendingAssistantInference: false,
                reason: 'consumed-by-barge-in',
              },
              navigationSetSyncEventId: (this.body?.navigationSetSyncEventId ?? 0) + 1,
            }
          : {}),
        pendingDispatcherCancelPayload: {
          reason: 'barge-in',
          preservePersistence: true,
        },
        dispatcherCancelEventId: (this.body?.dispatcherCancelEventId ?? 0) + 1,
        hearingTurnResetToken: (this.body?.hearingTurnResetToken ?? 0) + 1,
        pendingAppendPayload: {
          content: BARGE_IN_INTERRUPTION_DIRECTIVE,
          role: 'user',
        },
        appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
      });
    }
  }

  private handleOffscreenLlmStreamed(signal: Signal): void {
    const payload = this.extractPayload<LlmStreamedResult>(signal.value);
    if (payload?.stream) {
      const [rawSpeech] =
        payload.speechStream && payload.chatStream
          ? [payload.speechStream]
          : payload.stream.tee();
      const recordedSpeech = rawSpeech.pipeThrough(
        createSpeechTurnRecorderTransform({
          shouldRecord: () => Boolean(this.body?.isExploring && !this.body?.interrupted),
          onRecordAssistantTurn: (text) => {
            console.info(`[OffscreenAssistant] 🗣️ speech response:\n${text}`);
            this.recordConversationTurn('assistant', text);
          },
        }),
      );
      const [voiceBranch, restBranch] = recordedSpeech.tee();
      const [pipBranch, hearingFeedBranch] = restBranch.tee();

      this.updateDisposition({
        pendingVoiceStream: voiceBranch,
        pendingPipStream: pipBranch,
        pendingHearingFeedStream: hearingFeedBranch,
        llmStreamedId: (this.body?.llmStreamedId ?? 0) + 1,
      });
    }
  }

  private handleVoiceSpeaking(_signal: Signal): void {
    this.updateDisposition({
      status: 'speaking',
      speakingTimestamp: Date.now(),
    });
  }

  private handleVoiceStopped(_signal: Signal): void {
    this.updateDisposition({
      interrupted: false,
      speechText: undefined,
    });
  }

  private handleVoiceSpoken(signal: Signal): void {
    const spokenText = (signal?.value as { text?: string } | undefined)?.text?.trim();
    const spokenTurnPatch =
      this.body?.isExploring && spokenText
        ? this.buildRecordedTurnPatch('assistant', spokenText)
        : {};
    const canDrainPostSpeech = Boolean(
      this.body?.isExploring &&
        !this.body?.isPipClosed &&
        !this.body?.interrupted &&
        !this.body?.isUserSpeaking,
    );
    const pendingFeedback = canDrainPostSpeech
      ? (this.body?.pendingBlockedTransitionFeedback?.trim() ?? '')
      : '';
    const shouldDrainPendingNavigation = Boolean(
      canDrainPostSpeech && !pendingFeedback && this.body?.pendingNavigationInference,
    );
    const lang = this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const deferredNavPrompt = shouldDrainPendingNavigation
      ? `${formatCompactWorkflowStatePrompt(this.getActiveWorkflowState(), { language: lang })}\n[NAVIGATION_UPDATE_READY]: Briefly inform the user in natural speech about the latest navigation context already appended to this session and ask how they want to continue.\n${TURN_INFERENCE_MARKER}`
      : '';
    const nextPrompt = pendingFeedback || deferredNavPrompt;

    this.updateDisposition({
      ...spokenTurnPatch,
      status: nextPrompt ? 'thinking' : 'listening',
      hasIntroduced: true,
      ...(!this.body?.isExploring && spokenText ? { pendingPriorSpokenText: spokenText } : {}),
      interrupted: false,
      speechText: undefined,
      spokenTimestamp: Date.now(),
      ...(pendingFeedback
        ? {
            pendingBlockedTransitionFeedback: null,
            activeExpectIntent: false,
            thoughtPrompt: pendingFeedback,
            thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
          }
        : shouldDrainPendingNavigation
          ? {
              pendingNavigationInference: false,
              pendingNavigationSyncReason: null,
              pendingNavigationSetSyncPayload: {
                pendingAssistantInference: false,
                reason: 'drained-after-speech',
              },
              navigationSetSyncEventId: (this.body?.navigationSetSyncEventId ?? 0) + 1,
              activeExpectIntent: false,
              thoughtPrompt: deferredNavPrompt,
              thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
            }
          : {}),
    });
  }

  private handleVoiceError(signal: Signal): void {
    const errorDetails = signal?.value ? JSON.stringify(signal.value) : 'unknown';
    this.updateDisposition({
      status: 'ready',
      interrupted: false,
      lastVoiceError: errorDetails,
      configuredVoiceLanguage: undefined,
    });
  }

  private handleOffscreenLlmIntent(signal: Signal): void {
    const payload = this.extractPayload<LlmIntentResult>(signal.value);
    const stateUpdate = payload?.stateUpdate;
    const currentTurnSpeech = (payload?.speech ?? '').trim();
    console.info(
      '[OffscreenAssistant] 🧠 llm.intent stateUpdate:',
      JSON.stringify(stateUpdate ?? null),
    );
    const currentWorkflow = this.getActiveWorkflowState();
    const rawNextState = stateUpdate?.nextState ?? currentWorkflow.current;
    const rawNavContext =
      typeof stateUpdate?.navigationContext === 'string'
        ? stateUpdate.navigationContext.trim()
        : null;
    const hasUserInput = Boolean(this.body?.lastUserTranscript?.trim());
    const onboardingCanNavigate =
      currentWorkflow.current === 'onboarding' &&
      canStartNavigatingFromOnboarding(
        currentWorkflow.input.requirements,
        Boolean(currentWorkflow.input.priorGateBlocked),
      ).allowed;
    const effectiveNextState =
      currentWorkflow.current === 'onboarding' && rawNextState === 'results' && onboardingCanNavigate
        ? 'navigate'
        : rawNextState;
    const isCancelNavigation =
      (rawNavContext !== null &&
        rawNavContext.toLowerCase() === NAVIGATION_CANCEL_SENTINEL) ||
      (currentWorkflow.current === 'navigate' && effectiveNextState === 'onboarding');
    const requestedNavContext =
      !isCancelNavigation && rawNavContext && rawNavContext.length > 0 ? rawNavContext : null;
    const enteringNavigateFromOnboarding =
      currentWorkflow.current === 'onboarding' && effectiveNextState === 'navigate';
    const shouldCheckRequirements =
      !isCancelNavigation &&
      hasUserInput &&
      (currentWorkflow.current === 'onboarding' || effectiveNextState === 'navigate');
    const needsSaveBeforeNavigate =
      !isCancelNavigation &&
      currentWorkflow.current !== 'navigate' &&
      effectiveNextState === 'navigate' &&
      shouldCheckRequirements;
    const shouldRunPhaseDispatcher =
      !isCancelNavigation &&
      hasUserInput &&
      effectiveNextState === currentWorkflow.current &&
      (effectiveNextState === 'interaction' ||
        effectiveNextState === 'analyze' ||
        effectiveNextState === 'results');
    const shouldDispatchNavigationNow = Boolean(
      !isCancelNavigation &&
        requestedNavContext &&
        !shouldCheckRequirements &&
        !needsSaveBeforeNavigate,
    );
    const shouldDeferNavigationAfterSave = Boolean(
      !isCancelNavigation &&
        shouldCheckRequirements &&
        (requestedNavContext || enteringNavigateFromOnboarding),
    );
    const toolsForStep = shouldCheckRequirements ? ['save_requirements'] : [];
    const transitionStateForStep = needsSaveBeforeNavigate
      ? currentWorkflow.current
      : effectiveNextState;
    const needsWorkflowStep = Boolean(
      effectiveNextState !== currentWorkflow.current ||
        shouldCheckRequirements ||
        shouldRunPhaseDispatcher,
    );
    const hasChanges = Boolean(
      stateUpdate &&
        (needsWorkflowStep || isCancelNavigation || shouldDispatchNavigationNow),
    );

    if (hasChanges && stateUpdate && !this.body?.interrupted && this.body?.isExploring) {
      const lang = this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
      const now = Date.now();
      const currentReqs =
        currentWorkflow.input.requirements &&
        typeof currentWorkflow.input.requirements === 'object'
          ? (currentWorkflow.input.requirements as Record<string, unknown>)
          : undefined;
      const nextInput = needsWorkflowStep
        ? applyWorkflowStateUpdate(currentWorkflow, {
            nextState: transitionStateForStep,
            tools: toolsForStep,
            updateSource: 'llm',
          })
        : null;

      this.updateDisposition({
        previousWorkflowStateName: currentWorkflow.current,
        lastAssistantSpeech: currentTurnSpeech || this.body?.lastAssistantSpeech,
        ...(isCancelNavigation
          ? {
              deferredWorkflowTransitionTarget: null,
              deferredNavigationContext: null,
              deferredNavigationInitialSearch: false,
              pendingNavigationInference: false,
              pendingNavigationSyncReason: null,
              pendingNavigationCancelPayload: { reason: 'user-cancelled' },
              navigationCancelEventId: (this.body?.navigationCancelEventId ?? 0) + 1,
            }
          : shouldDeferNavigationAfterSave
            ? {
                deferredWorkflowTransitionTarget: needsSaveBeforeNavigate ? 'navigate' : null,
                deferredNavigationContext:
                  requestedNavContext ?? 'Start web search with saved criteria',
                deferredNavigationInitialSearch: enteringNavigateFromOnboarding,
              }
            : shouldDispatchNavigationNow && requestedNavContext
              ? {
                  deferredWorkflowTransitionTarget: null,
                  deferredNavigationContext: null,
                  deferredNavigationInitialSearch: false,
                  pendingNavigationRequestPayload: {
                    requestId: `nav_${now}`,
                    language: lang,
                    navigationContext: requestedNavContext,
                    ...(this.body?.lastUserTranscript
                      ? { userMessage: this.body.lastUserTranscript }
                      : {}),
                    ...(currentReqs ? { requirements: currentReqs } : {}),
                    workflowState: currentWorkflow,
                    initialSearch: false,
                  },
                  navigationRequestEventId: (this.body?.navigationRequestEventId ?? 0) + 1,
                }
              : {
                  deferredWorkflowTransitionTarget: needsSaveBeforeNavigate ? 'navigate' : null,
                }),
        ...(nextInput
          ? {
              pendingLlmIntentTurn: true,
              pendingWorkflowTransitionPayload: nextInput,
              workflowTransitionEventId: (this.body?.workflowTransitionEventId ?? 0) + 1,
            }
          : {}),
      });
    }
  }

  private handleWorkflowState(signal: Signal): void {
    const parsed = workflowStateSchema.safeParse(signal?.value);
    if (parsed.success) {
      const nextState = parsed.data;
      const prevStateName = this.body?.previousWorkflowStateName ?? nextState.current;
      const transitioned = nextState.current !== prevStateName;
      const isLlmIntentTransition = Boolean(this.body?.pendingLlmIntentTurn);
      const validRequestedTools = isLlmIntentTransition ? (nextState.requestedTools ?? []) : [];
      const lang = this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
      const isActivePip = !this.body?.isPipClosed;

      const dispatcherTools = nextState.tools.filter(
        (tool) => tool.targetEvent === WORKFLOW_TARGET_EVENTS.USER_DATA,
      );
      const dispatcherToolNameSet = new Set(dispatcherTools.map((tool) => tool.name));
      const requestedDispatcherTools = validRequestedTools.filter((name) =>
        dispatcherToolNameSet.has(name),
      );

      const shouldDispatch =
        isActivePip &&
        dispatcherTools.length > 0 &&
        (requestedDispatcherTools.length > 0 ||
          (isLlmIntentTransition &&
            (nextState.current === 'interaction' ||
              nextState.current === 'analyze' ||
              nextState.current === 'results')));
      const dispatcherPurpose = requestedDispatcherTools[0] ?? nextState.objective;
      const scopedDispatcherTools =
        requestedDispatcherTools.length > 0
          ? dispatcherTools.filter((tool) => requestedDispatcherTools.includes(tool.name))
          : dispatcherTools;

      const blockedOnboardingTransitionReason =
        isActivePip &&
        isLlmIntentTransition &&
        !transitioned &&
        nextState.current === 'onboarding' &&
        typeof nextState.blockedReason === 'string' &&
        nextState.blockedReason.startsWith('Missing MinimumRequirement')
          ? nextState.blockedReason.trim()
          : '';
      const storedWorkflowState = blockedOnboardingTransitionReason
        ? {
            ...nextState,
            input: {
              ...nextState.input,
              priorGateBlocked: true,
            },
          }
        : nextState;
      const alreadyAskedUserInTurn = Boolean(this.body?.lastAssistantSpeech?.trim().endsWith('?'));
      const blockedFeedbackPrompt =
        blockedOnboardingTransitionReason && !alreadyAskedUserInTurn
          ? `${formatCompactWorkflowStatePrompt(storedWorkflowState, { language: lang })}\n[WORKFLOW_GATE_BLOCKED]: Web search has NOT started because required criteria are still missing (${blockedOnboardingTransitionReason}). Politely inform the user and ask directly for the missing item before searching.\n${TURN_INFERENCE_MARKER}`
          : '';
      const isCurrentlySpeaking = this.body?.status === 'speaking';

      if (blockedOnboardingTransitionReason) {
        console.warn(
          '[OffscreenAssistant] ⛔ Transición onboarding -> navigate bloqueada por Workflow:',
          blockedOnboardingTransitionReason,
        );
      }

      console.info(
        '[OffscreenAssistant] 🔄 workflow.state:',
        JSON.stringify({
          current: storedWorkflowState.current,
          transitioned,
          requestedTools: validRequestedTools,
          ...(blockedOnboardingTransitionReason
            ? { blockedReason: blockedOnboardingTransitionReason }
            : {}),
          dispatchTools: shouldDispatch ? requestedDispatcherTools : [],
        }),
      );

      const nextSession = this.resolveUpdatedAssistantSession({
        status: storedWorkflowState.current,
        workflow: storedWorkflowState,
      });

      const now = Date.now();
      const activePageTitle =
        typeof storedWorkflowState.output.activePageTitle === 'string' &&
        storedWorkflowState.output.activePageTitle.trim().length > 0
          ? storedWorkflowState.output.activePageTitle.trim()
          : typeof storedWorkflowState.input.activePageTitle === 'string' &&
              storedWorkflowState.input.activePageTitle.trim().length > 0
            ? storedWorkflowState.input.activePageTitle.trim()
            : undefined;
      const onboardingMissing =
        storedWorkflowState.current === 'onboarding'
          ? evaluateOnboardingMinimumRequirements(storedWorkflowState.input.requirements).missing
          : [];
      const baseContext: Record<string, unknown> = {
        ...(activePageTitle ? { activePageTitle } : {}),
        ...(this.body?.lastAssistantQuestion
          ? { previousAssistantQuestion: this.body.lastAssistantQuestion }
          : {}),
        ...(this.body?.lastUserTranscript ? { userMessage: this.body.lastUserTranscript } : {}),
        ...(this.body?.lastAssistantSpeech ? { assistantSpeech: this.body.lastAssistantSpeech } : {}),
        ...(onboardingMissing.length > 0 ? { missing: onboardingMissing } : {}),
      };

      this.updateDisposition({
        workflowState: storedWorkflowState,
        previousWorkflowStateName: storedWorkflowState.current,
        pendingLlmIntentTurn: false,
        ...(transitioned
          ? {
              pendingBlockedTransitionFeedback: null,
              deferredWorkflowTransitionTarget: null,
            }
          : {}),
        ...(blockedFeedbackPrompt
          ? isCurrentlySpeaking
            ? { pendingBlockedTransitionFeedback: blockedFeedbackPrompt }
            : {
                pendingBlockedTransitionFeedback: null,
                status: 'thinking',
                activeExpectIntent: false,
                thoughtPrompt: blockedFeedbackPrompt,
                thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
              }
          : {}),
        assistantSession: nextSession,
        ...(shouldDispatch
          ? {
              pendingDispatcherDispatchPayload: {
                requestId: `disp_${now}`,
                language: lang,
                purpose: dispatcherPurpose,
                context: {
                  context: baseContext,
                  state: storedWorkflowState,
                  tools: scopedDispatcherTools.length > 0 ? scopedDispatcherTools : dispatcherTools,
                },
              },
              dispatcherDispatchEventId: (this.body?.dispatcherDispatchEventId ?? 0) + 1,
            }
          : {}),
      });
    }
  }

  private handleWorkflowError(signal: Signal): void {
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    if (err?.message) {
      console.warn(`[OffscreenAssistant] Workflow error (${err.operation ?? 'unknown'}):`, err.message);
    }
  }

  private handleDispatcherCompleted(signal: Signal): void {
    const completed = signal?.value as DispatcherCompletedResult | undefined;
    if (completed && !this.body?.isPipClosed) {
      const currentWorkflow = this.getActiveWorkflowState();

      if (completed.tool === 'save_requirements') {
        const wasSkipped = Boolean(completed.result?.skipped);
        const resultData = completed.result?.data as
          | { requirements?: Record<string, unknown> }
          | undefined;
        const savedRequirements = wasSkipped
          ? {}
          : (resultData?.requirements ??
              (completed.result?.requirements as Record<string, unknown> | undefined) ??
              completed.args);
        const prevRequirements =
          currentWorkflow.input.requirements &&
          typeof currentWorkflow.input.requirements === 'object'
            ? (currentWorkflow.input.requirements as Record<string, unknown>)
            : {};
        const mergedRequirements = {
          ...prevRequirements,
          ...savedRequirements,
        };
        const workflowWithSavedReqs = {
          ...currentWorkflow,
          input: {
            ...currentWorkflow.input,
            requirements: mergedRequirements,
          },
        };
        const deferredTarget = this.body?.deferredWorkflowTransitionTarget ?? null;
        const canAct = Boolean(!this.body?.interrupted && this.body?.isExploring);
        const shouldResumeDeferredTransition = Boolean(deferredTarget && canAct);
        const prevMinComplete =
          evaluateOnboardingMinimumRequirements(prevRequirements).complete;
        const nextMinComplete =
          evaluateOnboardingMinimumRequirements(mergedRequirements).complete;
        const shouldAutoEnterNavigateFromOnboarding = Boolean(
          !shouldResumeDeferredTransition &&
            currentWorkflow.current === 'onboarding' &&
            !wasSkipped &&
            canAct &&
            !prevMinComplete &&
            nextMinComplete,
        );
        const deferredNavCtx = this.body?.deferredNavigationContext?.trim() ?? '';
        const shouldDispatchDeferredNavigation = Boolean(
          canAct &&
            (Boolean(deferredNavCtx) ||
              shouldAutoEnterNavigateFromOnboarding ||
              (shouldResumeDeferredTransition && deferredTarget === 'navigate')),
        );
        const isInitialSearchTrigger = Boolean(
          this.body?.deferredNavigationInitialSearch ||
            shouldAutoEnterNavigateFromOnboarding ||
            (currentWorkflow.current === 'onboarding' && deferredTarget === 'navigate'),
        );
        const resolvedNavContext =
          deferredNavCtx ||
          (shouldAutoEnterNavigateFromOnboarding
            ? 'Start initial property search with completed onboarding requirements'
            : 'Update property search with saved requirements');
        const nextInput =
          shouldResumeDeferredTransition && deferredTarget
            ? applyWorkflowStateUpdate(workflowWithSavedReqs, {
                nextState: deferredTarget,
                updateSource: 'llm',
              })
            : shouldAutoEnterNavigateFromOnboarding
              ? applyWorkflowStateUpdate(workflowWithSavedReqs, {
                  nextState: 'navigate',
                  updateSource: 'llm',
                })
              : applyWorkflowStateUpdate(workflowWithSavedReqs, {
                  updateSource: 'system',
                });

        this.updateDisposition({
          previousWorkflowStateName: currentWorkflow.current,
          deferredWorkflowTransitionTarget: null,
          deferredNavigationContext: null,
          deferredNavigationInitialSearch: false,
          pendingLlmIntentTurn:
            shouldResumeDeferredTransition || shouldAutoEnterNavigateFromOnboarding,
          pendingWorkflowTransitionPayload: nextInput,
          workflowTransitionEventId: (this.body?.workflowTransitionEventId ?? 0) + 1,
          ...(shouldDispatchDeferredNavigation
            ? {
                pendingNavigationRequestPayload: {
                  requestId: `nav_${Date.now()}`,
                  language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
                  navigationContext: resolvedNavContext,
                  ...(this.body?.lastUserTranscript
                    ? { userMessage: this.body.lastUserTranscript }
                    : {}),
                  requirements: mergedRequirements,
                  workflowState: workflowWithSavedReqs,
                  initialSearch: isInitialSearchTrigger,
                },
                navigationRequestEventId: (this.body?.navigationRequestEventId ?? 0) + 1,
              }
            : {}),
        });
      } else if (completed.tool === 'get_requirements' && completed.summary?.trim()) {
        const summaryText = completed.summary.trim();
        const updatedWorkflow = {
          ...currentWorkflow,
          input: {
            ...currentWorkflow.input,
            savedStorageAvailable: true,
            savedRequirements: summaryText,
          },
        };
        const isSpeaking = this.body?.status === 'speaking';
        if (isSpeaking) {
          this.updateDisposition({
            workflowState: updatedWorkflow,
            pendingAppendPayload: {
              content: `[SAVED_USER_DATA]:\n${summaryText}`,
              role: 'user',
            },
            appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
          });
        } else {
          const prompt = `${formatCompactWorkflowStatePrompt(updatedWorkflow, {
            language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
          })}\n[SAVED_USER_DATA]:\n${summaryText}\n${TURN_INFERENCE_MARKER}`;
          this.updateDisposition({
            workflowState: updatedWorkflow,
            status: 'thinking',
            activeExpectIntent: false,
            thoughtPrompt: prompt,
            thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
          });
        }
      } else if (completed.state.current === 'analyze') {
        const nextInput = applyWorkflowStateUpdate(currentWorkflow, {
          transitionTo: 'results',
          updateSource: 'system',
        });
        const previewResultsState = transitionWorkflowState(
          nextInput,
          this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
        );
        const prompt = `${formatCompactWorkflowStatePrompt(previewResultsState)}\n[EXTRACTED_ANALYSIS_DATA]:\n${completed.summary}\n${TURN_INFERENCE_MARKER}`;

        this.updateDisposition({
          previousWorkflowStateName: 'results',
          pendingLlmIntentTurn: false,
          pendingWorkflowTransitionPayload: nextInput,
          workflowTransitionEventId: (this.body?.workflowTransitionEventId ?? 0) + 1,
          status: 'thinking',
          activeExpectIntent: false,
          thoughtPrompt: prompt,
          thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
        });
      } else if (completed.state.current !== 'onboarding' && !completed.result?.skipped) {
        const prompt = `${formatCompactWorkflowStatePrompt(currentWorkflow)}\n[TOOL_EXECUTION_SUCCESS]:\n${completed.summary}\n${TURN_INFERENCE_MARKER}`;

        this.updateDisposition({
          status: 'thinking',
          activeExpectIntent: false,
          thoughtPrompt: prompt,
          thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
        });
      }
    }
  }

  private handleDispatcherFailed(signal: Signal): void {
    const failed = signal?.value as DispatcherFailedResult | undefined;
    if (failed && this.body?.isExploring && !this.body?.isPipClosed) {
      const currentWorkflow = this.getActiveWorkflowState();
      const isSpeaking = this.body?.status === 'speaking';
      const isRequirementsSaveFailure =
        failed.purpose === 'save_requirements' || failed.tool === 'save_requirements';
      const isBackgroundOnboardingSave =
        currentWorkflow.current === 'onboarding' && isRequirementsSaveFailure;
      const deferredTarget = isRequirementsSaveFailure
        ? (this.body?.deferredWorkflowTransitionTarget ?? null)
        : null;

      if (deferredTarget && !this.body?.interrupted) {
        console.warn(
          `[OffscreenAssistant] ⚠️ Dispatcher falló en save_requirements (${failed.operation}); evaluando transición diferida (${deferredTarget}):`,
          failed.message,
        );
        const nextInput = applyWorkflowStateUpdate(currentWorkflow, {
          nextState: deferredTarget,
          updateSource: 'llm',
        });
        const deferredNavCtx = this.body?.deferredNavigationContext?.trim() ?? '';
        const currentReqs =
          currentWorkflow.input.requirements &&
          typeof currentWorkflow.input.requirements === 'object'
            ? (currentWorkflow.input.requirements as Record<string, unknown>)
            : undefined;
        this.updateDisposition({
          previousWorkflowStateName: currentWorkflow.current,
          deferredWorkflowTransitionTarget: null,
          deferredNavigationContext: null,
          deferredNavigationInitialSearch: false,
          pendingLlmIntentTurn: true,
          pendingWorkflowTransitionPayload: nextInput,
          workflowTransitionEventId: (this.body?.workflowTransitionEventId ?? 0) + 1,
          ...(deferredTarget === 'navigate'
            ? {
                pendingNavigationRequestPayload: {
                  requestId: `nav_${Date.now()}`,
                  language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
                  navigationContext:
                    deferredNavCtx || 'Start browser search after requirements save fallback',
                  ...(this.body?.lastUserTranscript
                    ? { userMessage: this.body.lastUserTranscript }
                    : {}),
                  ...(currentReqs ? { requirements: currentReqs } : {}),
                  workflowState: currentWorkflow,
                  initialSearch: Boolean(this.body?.deferredNavigationInitialSearch),
                },
                navigationRequestEventId: (this.body?.navigationRequestEventId ?? 0) + 1,
              }
            : {}),
        });
      } else if (isSpeaking || isBackgroundOnboardingSave) {
        console.warn(
          `[OffscreenAssistant] ⚠️ Dispatcher falló en segundo plano (${failed.operation}); no interrumpo TTS activo:`,
          failed.message,
        );
        this.updateDisposition({
          deferredWorkflowTransitionTarget: null,
          pendingAppendPayload: {
            content: `[TOOL_EXECUTION_ERROR]: (${failed.operation}) ${failed.message}`,
            role: 'user',
          },
          appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
        });
      } else {
        const prompt = `${formatCompactWorkflowStatePrompt(currentWorkflow)}\n[TOOL_EXECUTION_ERROR]: (${failed.operation}) ${failed.message}\n${TURN_INFERENCE_MARKER}`;

        this.updateDisposition({
          deferredWorkflowTransitionTarget: null,
          deferredNavigationContext: null,
          deferredNavigationInitialSearch: false,
          status: 'thinking',
          activeExpectIntent: false,
          thoughtPrompt: prompt,
          thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
        });
      }
    }
  }

  private applyNavigationReaction(params: {
    session: NavigationSessionData;
    signature: string;
    contextBlock: string;
    syncReason: string;
    activePageTitle?: string | null;
    activePageUrl?: string | null;
    activeQuery?: string | null;
  }): void {
    const currentWorkflow = this.getActiveWorkflowState();
    const updatedWorkflow: WorkflowState = {
      ...currentWorkflow,
      input: {
        ...currentWorkflow.input,
        activeTabId: params.session.currentTabId,
        activeWindowId: params.session.currentWindowId,
        ...(params.activePageTitle !== undefined
          ? { activePageTitle: params.activePageTitle }
          : {}),
        ...(params.activePageUrl !== undefined ? { activePageUrl: params.activePageUrl } : {}),
        ...(params.activeQuery !== undefined ? { activeQuery: params.activeQuery } : {}),
      },
      output: {
        ...currentWorkflow.output,
        ...(params.activePageTitle !== undefined
          ? { activePageTitle: params.activePageTitle }
          : {}),
      },
    };
    const isInactive = !this.body?.isExploring || Boolean(this.body?.isPipClosed);
    const isBusy = this.body?.status === 'speaking' || this.body?.status === 'thinking';
    const userActive = Boolean(this.body?.isUserSpeaking || this.body?.interrupted);
    const isDuplicateAppend = params.signature === this.body?.lastAppendedNavigationSignature;
    const lang = this.body?.listenLanguage ?? DEFAULT_LANGUAGE;

    if (isInactive) {
      this.updateDisposition({
        navigationSession: params.session,
        workflowState: updatedWorkflow,
        pendingNavigationInference: false,
        pendingNavigationSyncReason: null,
      });
    } else if (userActive) {
      this.updateDisposition({
        navigationSession: params.session,
        workflowState: updatedWorkflow,
        pendingNavigationInference: false,
        pendingNavigationSyncReason: null,
        pendingNavigationSetSyncPayload: {
          pendingAssistantInference: false,
          reason: 'user-active-append',
        },
        navigationSetSyncEventId: (this.body?.navigationSetSyncEventId ?? 0) + 1,
        ...(!isDuplicateAppend
          ? {
              lastAppendedNavigationSignature: params.signature,
              pendingAppendPayload: {
                content: params.contextBlock,
                role: 'user' as const,
              },
              appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
            }
          : {}),
      });
    } else if (isBusy) {
      this.updateDisposition({
        navigationSession: params.session,
        workflowState: updatedWorkflow,
        pendingNavigationInference: true,
        pendingNavigationSyncReason: params.syncReason,
        pendingNavigationSetSyncPayload: {
          pendingAssistantInference: true,
          reason: params.syncReason,
        },
        navigationSetSyncEventId: (this.body?.navigationSetSyncEventId ?? 0) + 1,
        ...(!isDuplicateAppend
          ? {
              lastAppendedNavigationSignature: params.signature,
              pendingAppendPayload: {
                content: params.contextBlock,
                role: 'user' as const,
              },
              appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
            }
          : {}),
      });
    } else {
      const prompt = `${formatCompactWorkflowStatePrompt(updatedWorkflow, { language: lang })}\n${params.contextBlock}\n${TURN_INFERENCE_MARKER}`;
      this.updateDisposition({
        navigationSession: params.session,
        workflowState: updatedWorkflow,
        lastAppendedNavigationSignature: params.signature,
        pendingNavigationInference: false,
        pendingNavigationSyncReason: null,
        pendingNavigationSetSyncPayload: {
          pendingAssistantInference: false,
          reason: 'consumed-immediately',
        },
        navigationSetSyncEventId: (this.body?.navigationSetSyncEventId ?? 0) + 1,
        status: 'thinking',
        activeExpectIntent: false,
        thoughtPrompt: prompt,
        thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
      });
    }
  }

  private handleNavigationPageChanged(signal: Signal): void {
    const event = signal?.value as NavigationPageChangedResult | undefined;
    if (event?.session && event.url) {
      const contextBlock = formatNavigationUpdateForAssistant({
        source: event.source,
        session: event.session,
        url: event.url,
        title: event.title,
        query: event.query,
        context: event.context,
        summary: event.summary,
      });
      const signature = `page:${event.url}|${event.title}|${event.context}`;
      this.applyNavigationReaction({
        session: event.session,
        signature,
        contextBlock,
        syncReason: `${event.source}:page-changed`,
        activePageTitle: event.title,
        activePageUrl: event.url,
        activeQuery: event.query,
      });
    }
  }

  private handleNavigationCompleted(signal: Signal): void {
    const result = signal?.value as NavigationCompletedResult | undefined;
    if (result?.session) {
      const contextBlock = formatNavigationUpdateForAssistant({
        source: 'assisted',
        session: result.session,
        url: result.page?.url,
        title: result.page?.title,
        query: result.page?.query ?? null,
        context: result.page?.context,
        summary: result.data
          ? `${result.summary} ${JSON.stringify(result.data)}`
          : result.summary,
      });
      const signature = `completed:${result.tool}:${result.timestamp}`;
      this.applyNavigationReaction({
        session: result.session,
        signature,
        contextBlock,
        syncReason: `completed:${result.tool}`,
        ...(result.page
          ? {
              activePageTitle: result.page.title,
              activePageUrl: result.page.url,
              activeQuery: result.page.query,
            }
          : {}),
      });
    }
  }

  private handleNavigationSessionUpdated(signal: Signal): void {
    const updated = signal?.value as NavigationSessionUpdatedResult | undefined;
    if (updated?.session) {
      const currentWorkflow = this.getActiveWorkflowState();
      const clearedTab = updated.session.currentTabId === null;
      const updatedWorkflow: WorkflowState = {
        ...currentWorkflow,
        input: {
          ...currentWorkflow.input,
          activeTabId: updated.session.currentTabId,
          activeWindowId: updated.session.currentWindowId,
          ...(clearedTab
            ? {
                activePageTitle: undefined,
                activePageUrl: undefined,
              }
            : {}),
        },
        output: {
          ...currentWorkflow.output,
          ...(clearedTab ? { activePageTitle: undefined } : {}),
        },
      };
      const allowHydratedPendingFlag = Boolean(
        this.body?.isExploring &&
          !this.body?.isPipClosed &&
          updated.sync?.pendingAssistantInference,
      );

      this.updateDisposition({
        navigationSession: updated.session,
        workflowState: updatedWorkflow,
        ...(updated.reason === 'hydrated'
          ? {
              pendingNavigationInference: allowHydratedPendingFlag,
              pendingNavigationSyncReason: allowHydratedPendingFlag
                ? (updated.sync?.reason ?? 'hydrated')
                : null,
            }
          : {}),
      });
    }
  }

  private handleNavigationSyncUpdated(signal: Signal): void {
    const updated = signal?.value as NavigationSyncUpdatedResult | undefined;
    if (updated?.sync) {
      const activeFlag = Boolean(
        this.body?.isExploring &&
          !this.body?.isPipClosed &&
          updated.sync.pendingAssistantInference,
      );
      const nextReason = activeFlag ? updated.sync.reason : null;
      const changed =
        activeFlag !== Boolean(this.body?.pendingNavigationInference) ||
        nextReason !== (this.body?.pendingNavigationSyncReason ?? null);
      if (changed) {
        this.updateDisposition({
          pendingNavigationInference: activeFlag,
          pendingNavigationSyncReason: nextReason,
        });
      }
    }
  }

  private handleNavigationCancelled(_signal: Signal): void {
    const hasDeferredToClear = Boolean(
      this.body?.deferredNavigationContext ||
        this.body?.deferredNavigationInitialSearch ||
        this.body?.pendingNavigationInference ||
        this.body?.pendingNavigationSyncReason,
    );
    if (hasDeferredToClear) {
      this.updateDisposition({
        deferredNavigationContext: null,
        deferredNavigationInitialSearch: false,
        pendingNavigationInference: false,
        pendingNavigationSyncReason: null,
      });
    }
  }

  private handleNavigationFailed(signal: Signal): void {
    const failed = signal?.value as NavigationFailedResult | undefined;
    if (failed?.session && failed.message) {
      const contextBlock = `[NAVIGATION_ERROR]: (${failed.operation}) ${failed.message}`;
      this.applyNavigationReaction({
        session: failed.session,
        signature: `error:${failed.operation}:${failed.timestamp}`,
        contextBlock,
        syncReason: `failed:${failed.operation}`,
      });
    }
  }

  private handleSessionMemoryHydrated(signal: Signal): void {
    const data = signal?.value as SessionMemoryHydratedResult | undefined;
    if (data) {
      const parsedWorkflow = data.workflow
        ? workflowStateSchema.safeParse(data.workflow)
        : null;
      const lang = this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
      const recoveredWorkflow = parsedWorkflow?.success
        ? parsedWorkflow.data.current === 'onboarding'
          ? createInitialWorkflowState(parsedWorkflow.data.input, lang)
          : parsedWorkflow.data
        : createInitialWorkflowState({}, lang);
      const recoveredSession: ConversationSession = {
        id: data.id,
        goal: data.goal,
        status: recoveredWorkflow.current,
        workflow: recoveredWorkflow as unknown as Record<string, unknown>,
        timestamp: data.timestamp,
        ...(data.summary ? { summary: data.summary } : {}),
        dialogs: data.dialogs,
      };
      this.updateDisposition({
        workflowState: recoveredWorkflow,
        ...(data.summary ? { sessionSummary: data.summary, pendingSummaryInject: true } : {}),
        assistantSession: recoveredSession,
        conversationTurns: data.dialogs,
        ...(data.initialPrompts.length > 0 ? { initialPrompts: data.initialPrompts } : {}),
      });
    }
  }

  private handleSessionMemoryRotationReady(signal: Signal): void {
    const result = signal?.value as SessionMemoryRotationReadyResult | undefined;
    if (result?.summary) {
      this.updateDisposition({
        sessionSummary: result.summary,
        conversationTurns: result.retainedTurns,
        assistantSession: this.resolveUpdatedAssistantSession({
          summary: result.summary,
          dialogs: result.retainedTurns,
        }),
        pendingSummaryInject: false,
        pendingSeedPrompts: result.seedPrompts,
        lastPromptedWorkflowState: undefined,
        sessionRecreateMode: result.mode,
        sessionRotateRequestId: (this.body?.sessionRotateRequestId ?? 0) + 1,
      });
    }
  }

  private handleSessionMemoryError(signal: Signal): void {
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    if (err?.message) {
      console.warn(
        `[OffscreenAssistant] SessionMemory error (${err.operation ?? 'unknown'}):`,
        err.message,
      );
    }
  }

  protected override handleLlmSessionCreated(_signal: Signal): void {
    const isConversationalActive =
      Boolean(this.body?.isExploring) &&
      (this.body?.status === 'speaking' ||
        this.body?.status === 'listening' ||
        this.body?.status === 'thinking');
    const shouldInjectSummary =
      Boolean(this.body?.isExploring) &&
      Boolean(this.body?.sessionSummary) &&
      Boolean(this.body?.pendingSummaryInject);
    const priorSpoken = this.body?.isExploring ? this.body?.pendingPriorSpokenText?.trim() : '';

    this.updateDisposition({
      ...(isConversationalActive ? {} : { status: 'ready', ...this.resolveVoiceSetupPatch() }),
      sessionRequested: false,
      pendingSeedPrompts: undefined,
      sessionRotationConfirmedId: (this.body?.sessionRotationConfirmedId ?? 0) + 1,
      ...(shouldInjectSummary
        ? {
            pendingSummaryInject: false,
            summaryInjectRequestId: (this.body?.summaryInjectRequestId ?? 0) + 1,
          }
        : {}),
      ...(priorSpoken
        ? {
            pendingPriorSpokenText: undefined,
            pendingAppendPayload: {
              content: `[PRIOR_ASSISTANT_UTTERANCE]: ${priorSpoken}`,
              role: 'assistant' as const,
            },
            appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
          }
        : {}),
    });
  }

  private handleLlmQuota(signal: Signal): void {
    const payload = signal.value as LlmQuotaResult | undefined;
    if (payload && (payload.overflow || payload.ratio >= 0.8)) {
      this.updateDisposition({
        pendingQuotaRotatePayload: {
          ratio: payload.ratio,
          overflow: payload.overflow,
          language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
          ...(this.body?.sessionSummary ? { priorSummary: this.body.sessionSummary } : {}),
          dialogs: this.getSessionDialogs(),
        },
        quotaRotateEventId: (this.body?.quotaRotateEventId ?? 0) + 1,
      });
    }
  }

  @onDispositionChanged<number>('startupSyncId')
  private onStartupHydrateMemory(value: number): void {
    if (value > 0) {
      this.pulse(SessionMemorySignalType.HYDRATE, {
        key: ASSISTANT_SESSION_STORAGE_KEY,
        language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
      });
    }
  }

  @onDispositionChanged<number>('startupSyncId')
  private onStartupCheckLlmAvailability(value: number): void {
    if (value > 0) {
      this.pulse(LlmSignalType.AVAILABLE, {});
    }
  }

  @onDispositionChanged<ConversationSession>('assistantSession')
  private onAssistantSessionPersist(session?: ConversationSession): void {
    if (
      session &&
      (session.dialogs.length > 0 || Boolean(session.summary) || Boolean(session.workflow))
    ) {
      this.pulse(SessionMemorySignalType.PERSIST, {
        key: ASSISTANT_SESSION_STORAGE_KEY,
        session: session as unknown as Parameters<OffscreenSessionMemory['pulse']>[1],
      });
    }
  }

  @onDispositionEqual('status', 'speaking')
  private onOffscreenStatusSpeaking(): void {
    this.pulse(HearingSignalType.FEED_SPOKEN, {
      isSpeaking: true,
      ...(this.body?.speechText ? { text: this.body.speechText } : {}),
    });
  }

  @onDispositionEqual('status', 'listening')
  private onOffscreenStatusListening(): void {
    this.pulse(HearingSignalType.FEED_SPOKEN, {
      isSpeaking: false,
    });
  }

  @onDispositionChanged<number>('speakingTimestamp')
  private onOffscreenSpeakingChanged(timestamp: number): void {
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.SPEAKING,
      value: { status: 'speaking', timestamp },
    });
  }

  @onDispositionChanged<number>('spokenTimestamp')
  private onOffscreenSpokenChanged(timestamp: number): void {
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.SPOKEN,
      value: { status: 'spoken', timestamp },
    });
  }

  @onDispositionEqual('interrupted', true)
  private onDispositionInterrupted(): void {
    this.pulse(VoiceSignalType.STOP, {});
  }

  @onDispositionEqual('interrupted', true)
  private onDispositionInterruptedCancelLlm(): void {
    this.pulse(LlmSignalType.CANCEL, {});
  }

  @onDispositionEqual('isPipClosed', true)
  private onPipClosedCancelDispatcher(): void {
    this.pulse(DispatcherSignalType.CANCEL, {
      reason: 'pip-closed',
      preservePersistence: false,
    });
  }

  @onDispositionEqual('isPipClosed', true)
  private onPipClosedCancelNavigation(): void {
    this.pulse(NavigationSignalType.CANCEL, {
      reason: 'pip-closed',
    });
  }

  @onDispositionChanged<string>('lastVoiceError')
  private onOffscreenVoiceErrorChanged(error: string): void {
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.SPOKEN,
      value: { status: 'error', error, timestamp: Date.now() },
    });
  }

  @onDispositionChanged<string>('lastVoiceError')
  private onOffscreenVoiceErrorResumeHearing(): void {
    this.pulse(HearingSignalType.FEED_SPOKEN, {
      isSpeaking: false,
    });
  }

  @onDispositionChanged<number>('speakRequestId')
  private onOffscreenSpeakRequestIdChanged(requestId?: number): void {
    if (requestId && this.body?.speechText?.trim()) {
      this.pulse(VoiceSignalType.SPEAK, {
        text: this.body.speechText,
      });
    }
  }

  @onDispositionChanged<number>('speakRequestId')
  private onOffscreenSpeakToPip(requestId?: number): void {
    const text = this.body?.speechText?.trim();
    if (requestId && text && this.body?.isExploring) {
      const stream = new ReadableStream<string>({
        start(controller) {
          controller.enqueue(text);
          controller.close();
        },
      });
      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.stream',
        stream,
      });
    }
  }

  @onDispositionChanged<number>('hearingStartRequestId')
  private onHearingStartRequestIdChanged(requestId?: number): void {
    if (requestId) {
      this.pulse(HearingSignalType.START, {
        lang: this.body?.listenLanguage ?? 'es-ES',
        continuous: this.body?.listenContinuous ?? true,
        deviceId: this.body?.listenDeviceId,
      });
    }
  }

  @onDispositionChanged<number>('hearingStreamId')
  private onHearingStreamToLlm(streamId?: number): void {
    if (streamId && this.body?.pendingHearingLlmStream) {
      this.pulse(LlmSignalType.STREAM, {
        stream: this.body.pendingHearingLlmStream,
        intent: LlmIntent.CONVERSATIONAL,
        systemInstruction: this.resolveContextualSystemInstruction(),
        initialPrompts: this.body?.initialPrompts,
        language: this.body?.listenLanguage,
        responseConstraint: ASSISTANT_TURN_RESPONSE_JSON_SCHEMA,
        omitResponseConstraintInput: true,
      });
    }
  }

  @onDispositionChanged<number>('hearingStreamId')
  private onHearingStreamToTranscript(streamId?: number): void {
    if (streamId && this.body?.pendingHearingUiStream) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.transcript',
        stream: this.body.pendingHearingUiStream,
      });
    }
  }

  @onDispositionChanged<number>('llmStreamedId')
  private onLlmStreamedToVoice(streamedId?: number): void {
    if (streamedId && this.body?.pendingVoiceStream) {
      this.pulse(VoiceSignalType.STREAM, {
        stream: this.body.pendingVoiceStream,
      });
    }
  }

  @onDispositionChanged<number>('llmStreamedId')
  private onLlmStreamedToPip(streamedId?: number): void {
    if (streamedId && this.body?.pendingPipStream) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.stream',
        stream: this.body.pendingPipStream,
      });
    }
  }

  @onDispositionChanged<number>('llmStreamedId')
  private onLlmStreamedToHearingFeed(streamedId?: number): void {
    if (streamedId && this.body?.pendingHearingFeedStream) {
      this.pulse(HearingSignalType.FEED_STREAM, {
        stream: this.body.pendingHearingFeedStream,
      });
    }
  }

  @onDispositionChanged<number>('voiceSetupRequestId')
  private onVoiceSetupRequestIdChanged(requestId?: number): void {
    const lang = this.body?.configuredVoiceLanguage;
    if (requestId && lang) {
      this.pulse(VoiceSignalType.SETUP, { lang });
    }
  }

  @onDispositionChanged<number>('summaryInjectRequestId')
  private onOffscreenSummaryInjectRequestIdChanged(requestId?: number): void {
    if (requestId && this.body?.sessionSummary) {
      this.pulse(LlmSignalType.APPEND, {
        content: `[PREVIOUS SESSION SUMMARY]: ${this.body.sessionSummary}`,
        role: 'user',
      });
    }
  }

  @onDispositionChanged<number>('quotaRotateEventId')
  private onQuotaRotateEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingQuotaRotatePayload;
    if (eventId && payload) {
      this.pulse(SessionMemorySignalType.ROTATE_QUOTA, payload);
    }
  }

  @onDispositionChanged<number>('sessionRotationConfirmedId')
  private onSessionRotationConfirmedIdChanged(eventId?: number): void {
    if (eventId) {
      this.pulse(SessionMemorySignalType.CONFIRM_ROTATED, {});
    }
  }

  @onDispositionChanged<number>('sessionRotationResetId')
  private onSessionRotationResetIdChanged(eventId?: number): void {
    if (eventId) {
      this.pulse(SessionMemorySignalType.RESET_ROTATION, {});
    }
  }

  @onDispositionChanged<number>('workflowTransitionEventId')
  private onWorkflowTransitionEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingWorkflowTransitionPayload;
    if (eventId && payload) {
      this.pulse(WorkflowSignalType.TRANSITION, payload);
    }
  }

  @onDispositionChanged<number>('workflowResetEventId')
  private onWorkflowResetEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingWorkflowResetPayload;
    if (eventId) {
      this.pulse(WorkflowSignalType.RESET, payload ?? {});
    }
  }

  @onDispositionChanged<number>('dispatcherCancelEventId')
  private onDispatcherCancelEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingDispatcherCancelPayload;
    if (eventId && payload) {
      this.pulse(DispatcherSignalType.CANCEL, payload);
    }
  }

  @onDispositionChanged<number>('dispatcherDispatchEventId')
  private onDispatcherDispatchEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingDispatcherDispatchPayload;
    if (eventId && payload) {
      this.pulse(DispatcherSignalType.DISPATCH, payload);
    }
  }

  @onDispositionChanged<number>('navigationRequestEventId')
  private onNavigationRequestEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingNavigationRequestPayload;
    if (eventId && payload) {
      this.pulse(NavigationSignalType.REQUEST, payload);
    }
  }

  @onDispositionChanged<number>('navigationCancelEventId')
  private onNavigationCancelEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingNavigationCancelPayload;
    if (eventId && payload) {
      this.pulse(NavigationSignalType.CANCEL, payload);
    }
  }

  @onDispositionChanged<number>('navigationSetSyncEventId')
  private onNavigationSetSyncEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingNavigationSetSyncPayload;
    if (eventId && payload) {
      this.pulse(NavigationSignalType.SET_SYNC, payload);
    }
  }
}

export default OffscreenAssistantUca;
