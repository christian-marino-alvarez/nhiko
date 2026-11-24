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
} from '@nhiko/capability-workflow/constants';
import { OffscreenWorkflow } from '@nhiko/capability-workflow/engine/offscreen';
import {
  applyWorkflowStateUpdate,
  createInitialWorkflowState,
  evaluateSpeechMinimumRequirements,
  formatCompactWorkflowStatePrompt,
  transitionWorkflowState,
  workflowStateSchema,
} from '@nhiko/capability-workflow/schema';
import type { WorkflowState } from '@nhiko/capability-workflow/types';
import {
  DataType as DispatcherDataType,
  SignalType as DispatcherSignalType,
} from '@nhiko/uca-dispatcher/constants';
import { OffscreenDispatcherUca } from '@nhiko/uca-dispatcher/engine/offscreen';
import type {
  DispatcherCompletedResult,
  DispatcherFailedResult,
  DispatcherPageChangedResult,
} from '@nhiko/uca-dispatcher/types';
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
import { SignalType as VoiceSignalType } from '@nhiko/uca-voice/constants';
import { OffscreenVoiceUca } from '@nhiko/uca-voice/engine/offscreen';
import {
  BARGE_IN_INTERRUPTION_DIRECTIVE,
  DataType,
  DEFAULT_ASSISTANT_TEMPERATURE,
  DEFAULT_ASSISTANT_TOP_K,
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
    'Orchestrate Offscreen listening, incremental LLM context appends, Voice TTS, SessionMemory, pure Workflow states, and WebMCP Dispatcher';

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
      DispatcherSignalType.PAGE_CHANGED,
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
        description: 'React to successful WebMCP tool execution from Dispatcher',
        handler: OffscreenAssistantUca.prototype.handleDispatcherCompleted,
      },
      {
        signal: DispatcherSignalType.FAILED,
        type: DispatcherDataType.FAILED_RESULT,
        description: 'React conversationally to WebMCP tool execution or tooling errors',
        handler: OffscreenAssistantUca.prototype.handleDispatcherFailed,
      },
      {
        signal: DispatcherSignalType.PAGE_CHANGED,
        type: DispatcherDataType.PAGE_CHANGED_RESULT,
        description: 'Transition workflow to navigate and present newly loaded web page',
        handler: OffscreenAssistantUca.prototype.handleDispatcherPageChanged,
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
        description: 'Reset OffscreenWorkflow to initial speech state',
      },
      {
        signal: DispatcherSignalType.DISPATCH,
        type: DispatcherDataType.DISPATCH_PAYLOAD,
        description: 'Delegate WebMCP tool call construction and execution to OffscreenDispatcherUca',
      },
      {
        signal: DispatcherSignalType.CANCEL,
        type: DispatcherDataType.CANCEL_PAYLOAD,
        description: 'Cancel active Dispatcher call tracking on interruption or PiP close',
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
      updates.status ?? resolvedWorkflow?.current ?? prev?.status ?? 'speech';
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

  private finalizeUserTurn(userText: string, isExploring: boolean): void {
    const trimmed = userText.trim();
    if (isExploring && trimmed) {
      const currentGoal = this.body?.assistantSession?.goal?.trim() || trimmed;
      const turnPatch = this.buildRecordedTurnPatch('user', trimmed, {
        goal: currentGoal,
      });
      this.updateDisposition({
        status: 'thinking',
        interrupted: false,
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
              this.body?.systemInstruction ?? this.resolveSystemInstruction(lang),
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
      const hasAnySavedData =
        hasSavedRequirements ||
        Boolean(
          counts &&
            ((counts.properties ?? 0) > 0 ||
              (counts.appointments ?? 0) > 0 ||
              (counts.favoritePages ?? 0) > 0),
        );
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
      formatStateContext: () => formatCompactWorkflowStatePrompt(this.getActiveWorkflowState()),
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
      this.updateDisposition({
        status: 'listening',
        interrupted: true,
        pendingTurnTools: null,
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

    this.updateDisposition({
      ...spokenTurnPatch,
      status: 'listening',
      hasIntroduced: true,
      ...( !this.body?.isExploring && spokenText ? { pendingPriorSpokenText: spokenText } : {} ),
      interrupted: false,
      speechText: undefined,
      spokenTimestamp: Date.now(),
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
    console.info(
      '[OffscreenAssistant] 🧠 llm.intent stateUpdate:',
      JSON.stringify(stateUpdate ?? null),
    );
    const rawOutput: unknown = stateUpdate?.output;
    const normalizedOutputText = typeof rawOutput === 'string' ? rawOutput.trim() : '';
    const structuredOutput =
      normalizedOutputText.length > 0
        ? { summary: normalizedOutputText }
        : rawOutput &&
            typeof rawOutput === 'object' &&
            Object.keys(rawOutput).length > 0
          ? (rawOutput as Record<string, unknown>)
          : undefined;
    const requestedTools = Array.isArray(stateUpdate?.tools)
      ? stateUpdate.tools.map((t) => t.trim()).filter((t) => t.length > 0)
      : [];
    const currentWorkflow = this.getActiveWorkflowState();
    const hasChanges = Boolean(
      stateUpdate &&
        ((stateUpdate.transitionTo && stateUpdate.transitionTo !== currentWorkflow.current) ||
          requestedTools.length > 0 ||
          structuredOutput),
    );

    if (hasChanges && stateUpdate && !this.body?.interrupted && this.body?.isExploring) {
      const nextInput = applyWorkflowStateUpdate(currentWorkflow, {
        transitionTo: stateUpdate.transitionTo,
        tools: requestedTools,
        output: structuredOutput,
        updateSource: 'llm',
      });

      this.updateDisposition({
        previousWorkflowStateName: currentWorkflow.current,
        pendingTurnTools: requestedTools,
        pendingWorkflowTransitionPayload: nextInput,
        workflowTransitionEventId: (this.body?.workflowTransitionEventId ?? 0) + 1,
      });
    }
  }

  private handleWorkflowState(signal: Signal): void {
    const parsed = workflowStateSchema.safeParse(signal?.value);
    if (parsed.success) {
      const nextState = parsed.data;
      const prevStateName = this.body?.previousWorkflowStateName ?? nextState.current;
      const transitioned = nextState.current !== prevStateName;
      const validRequestedTools = nextState.requestedTools ?? [];
      const rawTools = this.body?.pendingTurnTools ?? [];
      const primaryTool = validRequestedTools[0] ?? '';

      const hasSpeechOutput = Object.keys(nextState.output ?? {}).length > 0;
      const outputChanged =
        hasSpeechOutput &&
        JSON.stringify(nextState.output) !== JSON.stringify(this.body?.workflowState?.output ?? {});
      const speechMinComplete =
        nextState.current === 'speech' &&
        evaluateSpeechMinimumRequirements(nextState.input.requirements).complete;
      const isRedundantSaveRequirements =
        speechMinComplete &&
        !outputChanged &&
        primaryTool === 'save_requirements';
      const needsSpeechStorageDispatch =
        nextState.current === 'speech' &&
        !isRedundantSaveRequirements &&
        (outputChanged || validRequestedTools.length > 0);

      const needsActiveStateDispatch =
        (nextState.current === 'navigate' ||
          nextState.current === 'interaction' ||
          nextState.current === 'analyze') &&
        (transitioned || validRequestedTools.length > 0 || rawTools.length > 0);

      const needsResultsDispatch =
        nextState.current === 'results' && validRequestedTools.length > 0;
      const shouldDispatch =
        !this.body?.isPipClosed &&
        nextState.tools.length > 0 &&
        (needsSpeechStorageDispatch || needsActiveStateDispatch || needsResultsDispatch);

      const effectivePurpose =
        primaryTool ||
        (nextState.current === 'speech' && outputChanged
          ? 'save_requirements'
          : nextState.objective);

      console.info(
        '[OffscreenAssistant] 🔄 workflow.state:',
        JSON.stringify({
          current: nextState.current,
          tools: validRequestedTools,
          purpose: effectivePurpose,
          shouldDispatch,
          output: nextState.output,
          transitionTo: nextState.transitionTo,
          gates: nextState.gates,
        }),
      );

      const nextSession = this.resolveUpdatedAssistantSession({
        status: nextState.current,
        workflow: nextState,
      });

      this.updateDisposition({
        workflowState: nextState,
        previousWorkflowStateName: nextState.current,
        pendingTurnTools: null,
        assistantSession: nextSession,
        ...(shouldDispatch
          ? {
              pendingDispatcherDispatchPayload: {
                requestId: `disp_${Date.now()}`,
                language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
                purpose: effectivePurpose,
                context: {
                  context: {
                    input: nextState.input,
                    output: nextState.output,
                  },
                  state: nextState,
                  tools: nextState.tools,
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
        const resultData = completed.result?.data as
          | { requirements?: Record<string, unknown> }
          | undefined;
        const savedRequirements =
          resultData?.requirements ??
          (completed.result?.requirements as Record<string, unknown> | undefined) ??
          completed.args;
        const prevRequirements =
          currentWorkflow.input.requirements &&
          typeof currentWorkflow.input.requirements === 'object'
            ? (currentWorkflow.input.requirements as Record<string, unknown>)
            : {};
        const workflowWithSavedReqs = {
          ...currentWorkflow,
          input: {
            ...currentWorkflow.input,
            requirements: {
              ...prevRequirements,
              ...savedRequirements,
            },
          },
        };
        const nextInput = applyWorkflowStateUpdate(workflowWithSavedReqs, {
          updateSource: 'system',
        });
        this.updateDisposition({
          previousWorkflowStateName: currentWorkflow.current,
          pendingTurnTools: null,
          pendingWorkflowTransitionPayload: nextInput,
          workflowTransitionEventId: (this.body?.workflowTransitionEventId ?? 0) + 1,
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
        const prompt = `${formatCompactWorkflowStatePrompt(updatedWorkflow)}\n[SAVED_USER_DATA]:\n${summaryText}\n${TURN_INFERENCE_MARKER}`;
        this.updateDisposition({
          workflowState: updatedWorkflow,
          status: 'thinking',
          activeExpectIntent: false,
          thoughtPrompt: prompt,
          thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
        });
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
          pendingTurnTools: null,
          pendingWorkflowTransitionPayload: nextInput,
          workflowTransitionEventId: (this.body?.workflowTransitionEventId ?? 0) + 1,
          status: 'thinking',
          activeExpectIntent: false,
          thoughtPrompt: prompt,
          thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
        });
      } else if (completed.state.current !== 'speech') {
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

  private handleDispatcherPageChanged(signal: Signal): void {
    const page = signal?.value as DispatcherPageChangedResult | undefined;
    if (page && this.body?.isExploring && !this.body?.isPipClosed) {
      const currentWorkflow = this.getActiveWorkflowState();
      if (currentWorkflow.current !== 'speech') {
        const nextInput = applyWorkflowStateUpdate(currentWorkflow, {
          transitionTo: 'navigate',
          output: {
            activePageTitle: page.title,
          },
          updateSource: 'system',
        });
        const previewNavigateState = transitionWorkflowState(
          nextInput,
          this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
        );
        const prompt = `${formatCompactWorkflowStatePrompt(previewNavigateState)}\n[NAVIGATION_PAGE_LOADED]:\n${page.summary}\n${TURN_INFERENCE_MARKER}`;

        this.updateDisposition({
          previousWorkflowStateName: 'navigate',
          pendingTurnTools: null,
          pendingWorkflowTransitionPayload: nextInput,
          workflowTransitionEventId: (this.body?.workflowTransitionEventId ?? 0) + 1,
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
      const isBackgroundSpeechSave =
        currentWorkflow.current === 'speech' &&
        (failed.purpose === 'save_requirements' || failed.tool === 'save_requirements');

      if (isSpeaking || isBackgroundSpeechSave) {
        console.warn(
          `[OffscreenAssistant] ⚠️ Dispatcher falló en segundo plano (${failed.operation}); no interrumpo TTS activo:`,
          failed.message,
        );
        this.updateDisposition({
          pendingAppendPayload: {
            content: `[TOOL_EXECUTION_ERROR]: (${failed.operation}) ${failed.message}`,
            role: 'user',
          },
          appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
        });
      } else {
        const prompt = `${formatCompactWorkflowStatePrompt(currentWorkflow)}\n[TOOL_EXECUTION_ERROR]: (${failed.operation}) ${failed.message}\n${TURN_INFERENCE_MARKER}`;

        this.updateDisposition({
          status: 'thinking',
          activeExpectIntent: false,
          thoughtPrompt: prompt,
          thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
        });
      }
    }
  }

  private handleSessionMemoryHydrated(signal: Signal): void {
    const data = signal?.value as SessionMemoryHydratedResult | undefined;
    if (data) {
      const parsedWorkflow = data.workflow
        ? workflowStateSchema.safeParse(data.workflow)
        : null;
      const recoveredWorkflow = parsedWorkflow?.success
        ? parsedWorkflow.data
        : createInitialWorkflowState({}, this.body?.listenLanguage ?? DEFAULT_LANGUAGE);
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

  @onDispositionEqual('interrupted', true)
  private onDispositionInterruptedCancelDispatcher(): void {
    this.pulse(DispatcherSignalType.CANCEL, {});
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
        temperature: DEFAULT_ASSISTANT_TEMPERATURE,
        topK: DEFAULT_ASSISTANT_TOP_K,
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

  @onDispositionChanged<number>('dispatcherDispatchEventId')
  private onDispatcherDispatchEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingDispatcherDispatchPayload;
    if (eventId && payload) {
      this.pulse(DispatcherSignalType.DISPATCH, payload);
    }
  }
}

export default OffscreenAssistantUca;
