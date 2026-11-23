import {
  type Cooky,
  type Disposition,
  type Port,
  type Signal,
  onDispositionChanged,
  onDispositionEqual,
} from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine/offscreen';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import { OffscreenSessionMemory } from '@nhiko/capability-session-memory/engine/offscreen';
import {
  ASSISTANT_SESSION_STORAGE_KEY,
  DataType as SessionMemoryDataType,
  SignalType as SessionMemorySignalType,
} from '@nhiko/capability-session-memory/constants';
import {
  appendConversationTurn,
  resolveExploreTransitionPlan,
  resolveSessionGoalCandidate,
} from '@nhiko/capability-session-memory/schema';
import type {
  SessionMemoryHydratedResult,
  SessionMemoryRotationReadyResult,
  SessionTurn,
  SessionWorkflowStateName,
} from '@nhiko/capability-session-memory/types';
import { OffscreenHearingUca } from '@nhiko/uca-hearing/engine/offscreen';
import { SignalType as HearingSignalType } from '@nhiko/uca-hearing/constants';
import type { HearingStreamResult, TranscriptDelta } from '@nhiko/uca-hearing/types';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  DataType as LlmDataType,
  LlmIntent,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import type { LlmQuotaResult, LlmStreamedResult } from '@nhiko/uca-llm/types';
import { OffscreenTurnCoordinatorUca } from '@nhiko/uca-turn-coordinator/engine/offscreen';
import {
  DataType as TurnCoordinatorDataType,
  SignalType as TurnCoordinatorSignalType,
} from '@nhiko/uca-turn-coordinator/constants';
import type {
  TurnCoordinatorPromptFeedbackResult,
  TurnCoordinatorSessionStateResult,
  TurnCoordinatorSyncRuntimePayload,
  TurnCoordinatorTurnReadyResult,
} from '@nhiko/uca-turn-coordinator/types';
import { OffscreenVoiceUca } from '@nhiko/uca-voice/engine/offscreen';
import { SignalType as VoiceSignalType } from '@nhiko/uca-voice/constants';
import { AssistantUca as BaseAssistantUca } from './index.mjs';
import {
  createBargeInInspectorTransform,
  createHearingLlmPromptTransform,
  createSpeechTurnRecorderTransform,
} from './transforms/index.mjs';
import {
  DataType,
  DEFAULT_ASSISTANT_TEMPERATURE,
  DEFAULT_ASSISTANT_TOP_K,
  DEFAULT_LANGUAGE,
  SignalType,
} from '../constants.mjs';
import {
  ASSISTANT_FEEDBACK_JSON_SCHEMA,
  assistantSpeakPayloadSchema,
  resolveContextualSystemInstruction,
} from '../schema.mjs';
import type {
  AssistantBody,
  AssistantCallResult,
  AssistantConfigurePayload,
  AssistantDownloadPayload,
  AssistantListenPayload,
  AssistantPreparePayload,
  AssistantSpeakPayload,
  AssistantThinkPayload,
  ConversationSession,
} from '../types.mjs';

/**
 * Offscreen Assistant UCA (`@nhiko/uca-assistant/engine/offscreen`).
 * Dedicated strictly to the conversational loop (`Hearing <-> LLM <-> Voice <-> SessionMemory`),
 * delegating all domain, workflow, requirements, DOM/navigation, and tool dispatching coordination
 * to `OffscreenTurnCoordinatorUca`.
 */
export class OffscreenAssistantUca extends BaseAssistantUca {
  static override readonly __ID__ = 'offscreen-assistant';
  static override readonly AIM =
    'Gestionar el bucle conversacional de escucha, inferencia, síntesis de voz y memoria de sesión en Offscreen';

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
      TurnCoordinatorSignalType.TURN_READY,
      TurnCoordinatorSignalType.PROMPT_FEEDBACK,
      TurnCoordinatorSignalType.SESSION_STATE,
      TurnCoordinatorSignalType.ERROR,
    ],
    inputs: [
      ...(BaseAssistantUca.disposition.inputs ?? []).filter(
        (input: Port) =>
          input.signal !== LlmSignalType.STATUS &&
          input.signal !== LlmSignalType.SESSION_CREATED &&
          input.signal !== LlmSignalType.STREAMED &&
          input.signal !== LlmSignalType.RESPONSE &&
          input.signal !== SignalType.RESPONSE &&
          input.signal !== SignalType.SPEAK,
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
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'React to cross-context Assistant commands on Session Storage',
        handler: OffscreenAssistantUca.prototype.handleCommunicationChanged,
      },
      {
        signal: HearingSignalType.STREAM,
        type: HearingSignalType.STREAM,
        description: 'Receive clean transcript delta ReadableStream from Hearing UCA',
        handler: OffscreenAssistantUca.prototype.handleHearingStream,
      },
      {
        signal: LlmSignalType.STREAMED,
        type: LlmDataType.STREAMED_RESULT,
        description: 'Demultiplex and tee LLM output stream to Voice, Hearing echo gate, and PiP',
        handler: OffscreenAssistantUca.prototype.handleOffscreenLlmStreamed,
      },
      {
        signal: LlmSignalType.INTENT,
        type: LlmDataType.INTENT_RESULT,
        description: 'Forward structured turn intent to OffscreenTurnCoordinatorUca',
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
        description: 'Hydrate Assistant session memory from OffscreenSessionMemory',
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
        signal: TurnCoordinatorSignalType.TURN_READY,
        type: TurnCoordinatorDataType.TURN_READY_RESULT,
        description: 'Receive compiled exploration prompt and responseConstraint from TurnCoordinator',
        handler: OffscreenAssistantUca.prototype.handleCoordinatorTurnReady,
      },
      {
        signal: TurnCoordinatorSignalType.PROMPT_FEEDBACK,
        type: TurnCoordinatorDataType.PROMPT_FEEDBACK_RESULT,
        description: 'React to TurnCoordinator feedback prompts, context appends, and queue updates',
        handler: OffscreenAssistantUca.prototype.handleCoordinatorPromptFeedback,
      },
      {
        signal: TurnCoordinatorSignalType.SESSION_STATE,
        type: TurnCoordinatorDataType.SESSION_STATE_RESULT,
        description: 'Synchronize Explore lifecycle and session metadata from TurnCoordinator',
        handler: OffscreenAssistantUca.prototype.handleCoordinatorSessionState,
      },
      {
        signal: TurnCoordinatorSignalType.ERROR,
        type: TurnCoordinatorDataType.ERROR_RESULT,
        description: 'Log TurnCoordinator operational errors',
        handler: OffscreenAssistantUca.prototype.handleCoordinatorError,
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
        type: LlmSignalType.CANCEL,
        description: 'Cancel active LLM inference upon barge-in',
      },
      {
        signal: LlmSignalType.APPEND,
        type: LlmDataType.APPEND_PAYLOAD,
        description: 'Inject live context or prior summary into active LLM session',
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
        signal: TurnCoordinatorSignalType.SYNC_RUNTIME,
        type: TurnCoordinatorDataType.SYNC_RUNTIME_PAYLOAD,
        description: 'Synchronize Assistant conversational runtime state with TurnCoordinator',
      },
      {
        signal: TurnCoordinatorSignalType.PREPARE_TURN,
        type: TurnCoordinatorDataType.PREPARE_TURN_PAYLOAD,
        description: 'Delegate turn prompt compilation to TurnCoordinator',
      },
      {
        signal: TurnCoordinatorSignalType.EVALUATE_INTENT,
        type: TurnCoordinatorDataType.EVALUATE_INTENT_PAYLOAD,
        description: 'Delegate structured intent evaluation to TurnCoordinator',
      },
      {
        signal: TurnCoordinatorSignalType.SPOKEN_COMPLETED,
        type: TurnCoordinatorDataType.SPOKEN_COMPLETED_PAYLOAD,
        description: 'Notify TurnCoordinator upon physical utterance completion',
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
      this.addToCatalog(OffscreenTurnCoordinatorUca, {
        source: `${this.id}:${OffscreenTurnCoordinatorUca.__ID__}`,
      }),
    ];
  }

  public constructor(id: string = OffscreenAssistantUca.__ID__) {
    super(id);
  }

  protected override onReady(): void {
    super.onReady?.();
    this.updateDisposition({
      startupSyncId: (this.body?.startupSyncId ?? 0) + 1,
    });
  }

  private buildCoordinatorSyncMutation(
    patch?: Partial<TurnCoordinatorSyncRuntimePayload>,
  ): Pick<AssistantBody, 'pendingCoordinatorSyncPatch' | 'coordinatorSyncId'> {
    return {
      pendingCoordinatorSyncPatch: patch ?? null,
      coordinatorSyncId: (this.body?.coordinatorSyncId ?? 0) + 1,
    };
  }

  private getSessionDialogs(): SessionTurn[] {
    return this.body?.assistantSession?.dialogs ?? this.body?.conversationTurns ?? [];
  }

  private resolveUpdatedAssistantSession(updates: {
    status?: SessionWorkflowStateName;
    goal?: string;
    navigationSessionId?: string | null;
    workflow?: Record<string, unknown>;
    summary?: string;
    dialogs?: SessionTurn[];
  }): ConversationSession {
    const prev = this.body?.assistantSession;
    const resolvedWorkflow = updates.workflow ?? prev?.workflow;
    const resolvedSummary = updates.summary ?? prev?.summary ?? this.body?.sessionSummary;
    const nextGoal = updates.goal ?? prev?.goal ?? '';
    const nextNavId =
      updates.navigationSessionId !== undefined
        ? updates.navigationSessionId
        : (prev?.navigationSessionId ?? null);
    const nextStatus = updates.status ?? prev?.status ?? 'speak';
    const nextDialogs = updates.dialogs ?? prev?.dialogs ?? this.body?.conversationTurns ?? [];
    const isUnchanged = Boolean(
      prev &&
        prev.goal === nextGoal &&
        prev.navigationSessionId === nextNavId &&
        prev.status === nextStatus &&
        prev.summary === resolvedSummary &&
        prev.dialogs === nextDialogs &&
        JSON.stringify(prev.workflow ?? null) === JSON.stringify(resolvedWorkflow ?? null),
    );
    const now = Date.now();
    return isUnchanged && prev
      ? prev
      : {
          id: prev?.id ?? `assistant_${now}`,
          goal: nextGoal,
          navigationSessionId: nextNavId,
          status: nextStatus,
          ...(resolvedWorkflow ? { workflow: resolvedWorkflow } : {}),
          timestamp: now,
          ...(resolvedSummary !== undefined ? { summary: resolvedSummary } : {}),
          dialogs: nextDialogs,
        };
  }

  private buildRecordedTurnPatch(
    role: 'user' | 'assistant',
    rawText: string,
    sessionUpdates?: { status?: SessionWorkflowStateName; goal?: string },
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
    if (isExploring) {
      const isSupersedingInFlight = Boolean(
        trimmed &&
          !this.body?.isFeedbackTurn &&
          !this.body?.isPendingNavigationTurn &&
          (this.body?.status === 'thinking' || this.body?.isTurnIntentPending),
      );
      const resolvedGoal = resolveSessionGoalCandidate(this.body?.assistantSession?.goal, trimmed);
      const turnPatch = trimmed
        ? this.buildRecordedTurnPatch('user', trimmed, {
            ...(resolvedGoal ? { goal: resolvedGoal } : {}),
          })
        : {};
      const nextSession =
        turnPatch.assistantSession ??
        this.resolveUpdatedAssistantSession({
          ...(resolvedGoal ? { goal: resolvedGoal } : {}),
        });

      this.updateDisposition({
        ...(this.body?.isFeedbackTurn ? { isFeedbackTurn: false } : {}),
        ...(isSupersedingInFlight ? { interrupted: true, isTurnIntentPending: false } : {}),
        ...(trimmed
          ? {
              lastFinalizedUserText: trimmed,
              pendingAbortedUserText: null,
              hasCoordinatorPendingFeedback: false,
            }
          : {}),
        ...turnPatch,
        assistantSession: nextSession,
        pendingCoordinatorPrepareTurnPayload: {
          sessionId: nextSession.id,
          userText: trimmed,
          ...(nextSession.goal ? { goal: nextSession.goal } : {}),
          dialogs: nextSession.dialogs,
          language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
          timestamp: nextSession.timestamp,
        },
        coordinatorPrepareTurnEventId: (this.body?.coordinatorPrepareTurnEventId ?? 0) + 1,
      });
    } else if (
      this.body?.isFeedbackTurn ||
      this.body?.pendingAbortedUserText ||
      this.body?.isPendingNavigationTurn
    ) {
      this.updateDisposition({
        isFeedbackTurn: false,
        isPendingNavigationTurn: false,
        pendingAbortedUserText: null,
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

  private handleCommunicationChanged(signal: Signal): void {
    this.handleStorageCheckSuitability(signal);
    this.handleStorageConfigure(signal as Signal<AssistantConfigurePayload>);
    this.handleStorageDownload(signal as Signal<AssistantDownloadPayload>);
    this.handleStoragePrepare(signal as Signal<AssistantPreparePayload>);
    this.handleStorageListen(signal as Signal<AssistantListenPayload>);
    this.handleStorageThink(signal as Signal<AssistantThinkPayload>);
    this.handleStorageSpeak(signal as Signal<AssistantSpeakPayload>);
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
      ...this.buildCoordinatorSyncMutation(
        value?.language ? { language: value.language } : undefined,
      ),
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
      ...this.buildCoordinatorSyncMutation(
        listenPatch.listenLanguage ? { language: listenPatch.listenLanguage } : undefined,
      ),
    });
  }

  @onStorageChanged<AssistantThinkPayload>(SignalType.THINK)
  private handleStorageThink(signal: Signal<AssistantThinkPayload>): void {
    this.handleThink({ ...signal, value: signal.value });
  }

  @onStorageChanged<AssistantSpeakPayload>(SignalType.SPEAK)
  private handleStorageSpeak(signal: Signal<AssistantSpeakPayload>): void {
    this.handleSpeak({ ...signal, value: signal.value });
  }

  protected override resolveEffectiveSystemInstruction(): string {
    return this.resolveContextualSystemInstruction();
  }

  private resolveContextualSystemInstruction(): string {
    const customInstruction = this.body?.systemInstruction?.trim();
    const base =
      customInstruction || this.resolveSystemInstruction(this.body?.listenLanguage);
    return resolveContextualSystemInstruction({
      baseInstruction: base,
      hasIntroduced: this.body?.hasIntroduced,
    });
  }

  private createBargeInInspector(): TransformStream<TranscriptDelta, TranscriptDelta> {
    return createBargeInInspectorTransform({
      isUserSpeaking: () => Boolean(this.body?.isUserSpeaking),
      onBargeIn: (chunk) => {
        this.interruptAssistantSpeech(chunk);
      },
      onUserSpeechStart: () => {
        const now = Date.now();
        this.updateDisposition({
          isUserSpeaking: true,
          lastUserVoiceAt: now,
          hasCoordinatorPendingFeedback: false,
          ...this.buildCoordinatorSyncMutation({
            isUserSpeaking: true,
            lastUserVoiceAt: now,
            clearFeedbackQueues: true,
          }),
        });
      },
      onUserSpeechEnd: () => {
        this.updateDisposition({
          isUserSpeaking: false,
          ...this.buildCoordinatorSyncMutation({ isUserSpeaking: false }),
        });
      },
    });
  }

  private createHearingLlmPrompt() {
    return createHearingLlmPromptTransform({
      isExploring: () => Boolean(this.body?.isExploring),
      getAbortedPrefix: () =>
        this.body?.pendingAbortedUserText ||
        (this.body?.isTurnIntentPending &&
        !this.body?.isFeedbackTurn &&
        !this.body?.isPendingNavigationTurn
          ? this.body?.lastFinalizedUserText
          : null),
      getListenLanguage: () => this.body?.listenLanguage,
      onFinalizeTurn: (mergedUserText, exploring) => {
        this.finalizeUserTurn(mergedUserText, exploring);
      },
      resolveResponseConstraint: () => ASSISTANT_FEEDBACK_JSON_SCHEMA,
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

  private interruptAssistantSpeech(chunk: TranscriptDelta): void {
    const hasLexicalBargeIn = Boolean(
      (chunk.preview || chunk.delta || chunk.accumulated || '').trim(),
    );
    const currentStatus = this.body?.status ?? '';
    const isInterruptible =
      currentStatus === 'speaking' ||
      currentStatus === 'thinking' ||
      (hasLexicalBargeIn && currentStatus === 'ready');

    if (isInterruptible) {
      const preservedUserText =
        (this.body?.status === 'thinking' || this.body?.isTurnIntentPending) &&
        !this.body?.isFeedbackTurn &&
        !this.body?.isPendingNavigationTurn
          ? this.body?.lastFinalizedUserText?.trim() ||
            this.body?.pendingAbortedUserText?.trim() ||
            null
          : this.body?.pendingAbortedUserText?.trim() || null;

      this.updateDisposition({
        status: 'listening',
        interrupted: true,
        isFeedbackTurn: false,
        isPendingNavigationTurn: false,
        isTurnIntentPending: false,
        hasCoordinatorPendingFeedback: false,
        activeStreamAbortController: null,
        lastFinalizedUserText: null,
        ...(preservedUserText ? { pendingAbortedUserText: preservedUserText } : {}),
        ...this.buildCoordinatorSyncMutation({
          assistantStatus: 'listening',
          isPendingNavigationTurn: false,
          isTurnIntentPending: false,
          bargeIn: true,
          clearFeedbackQueues: true,
        }),
      });
    }
  }

  private handleOffscreenLlmStreamed(signal: Signal): void {
    const payload = this.extractPayload<LlmStreamedResult>(signal.value);
    if (payload?.stream) {
      const [rawSpeech] =
        payload.speechStream && payload.chatStream
          ? [payload.speechStream, payload.chatStream]
          : payload.stream.tee();

      const speechStream = rawSpeech.pipeThrough(
        createSpeechTurnRecorderTransform({
          shouldRecord: () => Boolean(this.body?.isExploring),
          onRecordAssistantTurn: (text) => {
            this.recordConversationTurn('assistant', text);
          },
        }),
      );

      const [voiceStream, remainingSpeech] = speechStream.tee();
      const [hearingStream, pipStream] = remainingSpeech.tee();

      this.updateDisposition({
        status: 'thinking',
        interrupted: false,
        speechText: undefined,
        pendingVoiceStream: voiceStream,
        pendingPipStream: pipStream,
        pendingHearingFeedStream: hearingStream,
        llmStreamedId: (this.body?.llmStreamedId ?? 0) + 1,
        ...this.buildCoordinatorSyncMutation({ assistantStatus: 'thinking' }),
      });
    }
  }

  private handleVoiceSpeaking(_signal: Signal): void {
    this.updateDisposition({
      status: 'speaking',
      speakingTimestamp: Date.now(),
      ...(this.body?.isTurnIntentPending ? {} : { lastFinalizedUserText: null }),
      pendingAbortedUserText: null,
      ...(this.body?.isExploring
        ? { assistantSession: this.resolveUpdatedAssistantSession({ status: 'speak' }) }
        : {}),
      ...this.buildCoordinatorSyncMutation({ assistantStatus: 'speaking' }),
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
        ? this.buildRecordedTurnPatch('assistant', spokenText, { status: 'speak' })
        : {};
    const nextSession = spokenTurnPatch.assistantSession ?? this.body?.assistantSession;
    const awaitingDrain = Boolean(
      this.body?.hasCoordinatorPendingFeedback &&
        !this.body?.interrupted &&
        !this.body?.isPipClosed,
    );

    this.updateDisposition({
      ...spokenTurnPatch,
      ...(awaitingDrain ? {} : { status: 'listening', isFeedbackTurn: false }),
      hasIntroduced: true,
      interrupted: false,
      speechText: undefined,
      spokenTimestamp: Date.now(),
      ...this.buildCoordinatorSyncMutation(
        awaitingDrain ? undefined : { assistantStatus: 'listening' },
      ),
      pendingCoordinatorSpokenPayload: {
        isExploring: Boolean(this.body?.isExploring),
        isPipClosed: Boolean(this.body?.isPipClosed),
        isTurnIntentPending: Boolean(this.body?.isTurnIntentPending),
        interrupted: Boolean(this.body?.interrupted),
        isUserSpeaking: Boolean(this.body?.isUserSpeaking),
        lastUserVoiceAt: this.body?.lastUserVoiceAt,
        awaitingFeedbackDrain: awaitingDrain,
        sessionId: nextSession?.id,
        sessionGoal: nextSession?.goal,
      },
      coordinatorSpokenEventId: (this.body?.coordinatorSpokenEventId ?? 0) + 1,
    });
  }

  private handleVoiceError(signal: Signal): void {
    const errorDetails = signal?.value ? JSON.stringify(signal.value) : 'unknown';
    this.updateDisposition({
      status: 'ready',
      interrupted: false,
      lastVoiceError: errorDetails,
      configuredVoiceLanguage: undefined,
      ...this.buildCoordinatorSyncMutation({ assistantStatus: 'ready' }),
    });
  }

  private handleOffscreenLlmIntent(signal: Signal): void {
    const payload = (signal.value ?? null) as Record<string, unknown> | null;
    if (
      payload &&
      !this.body?.interrupted &&
      this.body?.isExploring &&
      !this.body?.isFeedbackTurn
    ) {
      const wasPendingNavigationTurn = Boolean(this.body?.isPendingNavigationTurn);
      const lastUserText = this.body?.lastFinalizedUserText;

      this.updateDisposition({
        isPendingNavigationTurn: false,
        isTurnIntentPending: false,
        lastFinalizedUserText: null,
        ...this.buildCoordinatorSyncMutation({
          isPendingNavigationTurn: false,
          isTurnIntentPending: false,
        }),
        pendingCoordinatorIntentPayload: {
          intent: payload,
          dialogs: this.getSessionDialogs(),
          lastFinalizedUserText: lastUserText,
          sessionGoal: this.body?.assistantSession?.goal,
          language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
          wasPendingNavigationTurn,
        },
        coordinatorIntentEventId: (this.body?.coordinatorIntentEventId ?? 0) + 1,
      });
    }
  }

  private handleCoordinatorTurnReady(signal: Signal): void {
    const result = signal?.value as TurnCoordinatorTurnReadyResult | undefined;
    if (result?.prompt) {
      const nextSession = this.resolveUpdatedAssistantSession({
        ...(result.workflowStatus ? { status: result.workflowStatus } : {}),
        ...(result.workflow
          ? { workflow: result.workflow as unknown as Record<string, unknown> }
          : {}),
        ...(result.preservedGoal ? { goal: result.preservedGoal } : {}),
      });

      this.updateDisposition({
        assistantSession: nextSession,
        status: 'thinking',
        interrupted: false,
        isFeedbackTurn: false,
        isTurnIntentPending: !result.isWaitTurn,
        isPendingNavigationTurn: result.isWaitTurn,
        activeResponseConstraint: result.responseConstraint,
        activeExpectIntent: result.expectIntent,
        ...(result.appendContent
          ? {
              pendingAppendPayload: {
                content: result.appendContent,
                role: 'user' as const,
              },
              appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
            }
          : {}),
        thoughtPrompt: result.prompt,
        thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
        ...this.buildCoordinatorSyncMutation({
          assistantStatus: 'thinking',
          sessionId: nextSession.id,
          sessionGoal: nextSession.goal,
          isPendingNavigationTurn: result.isWaitTurn,
          isTurnIntentPending: !result.isWaitTurn,
        }),
      });
    }
  }

  private handleCoordinatorPromptFeedback(signal: Signal): void {
    const result = signal?.value as TurnCoordinatorPromptFeedbackResult | undefined;
    let patch: Partial<AssistantBody> | undefined;

    if (result) {
      const appendMutation: Partial<AssistantBody> = result.appendContent
        ? {
            pendingAppendPayload: {
              content: result.appendContent,
              role: 'user' as const,
            },
            appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
          }
        : {};

      if (
        (result.mode === 'think-now' || result.mode === 'abort-wait-and-think') &&
        result.prompt
      ) {
        patch = {
          ...appendMutation,
          status: 'thinking',
          hasIntroduced: true,
          interrupted: false,
          isFeedbackTurn: true,
          isPendingNavigationTurn: false,
          isTurnIntentPending: false,
          lastFinalizedUserText: null,
          pendingAbortedUserText: null,
          activeStreamAbortController: null,
          hasCoordinatorPendingFeedback: result.hasPendingFeedback,
          activeResponseConstraint:
            result.responseConstraint ?? ASSISTANT_FEEDBACK_JSON_SCHEMA,
          activeExpectIntent: false,
          thoughtPrompt: result.prompt,
          thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
          ...this.buildCoordinatorSyncMutation({
            assistantStatus: 'thinking',
            isPendingNavigationTurn: false,
            isTurnIntentPending: false,
          }),
        };
      } else if (result.mode === 'append-only' && result.appendContent) {
        patch = {
          ...appendMutation,
          hasCoordinatorPendingFeedback: result.hasPendingFeedback,
        };
      } else if (result.mode === 'queue-updated') {
        patch = {
          ...appendMutation,
          hasCoordinatorPendingFeedback: result.hasPendingFeedback,
        };
      } else if (result.mode === 'resume-listening') {
        patch = {
          ...appendMutation,
          status: 'listening',
          isFeedbackTurn: false,
          hasCoordinatorPendingFeedback: result.hasPendingFeedback,
          ...this.buildCoordinatorSyncMutation({ assistantStatus: 'listening' }),
        };
      }
    }

    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleCoordinatorSessionState(signal: Signal): void {
    const state = signal?.value as TurnCoordinatorSessionStateResult | undefined;
    let patch: Partial<AssistantBody> | undefined;

    if (state) {
      if (
        typeof state.isExploring === 'boolean' &&
        state.isExploring !== Boolean(this.body?.isExploring)
      ) {
        if (state.isExploring) {
          const plan = resolveExploreTransitionPlan({
            language: this.body?.listenLanguage,
            hasInitializedExploreSession: this.body?.hasInitializedExploreSession,
            existingSummary: this.body?.sessionSummary,
            dialogs: this.getSessionDialogs(),
          });
          const nextSession = this.resolveUpdatedAssistantSession({
            status: 'speak',
            summary: plan.exploreSummary,
            dialogs: plan.hasExistingExploreSession ? plan.retainedTurns : [],
          });
          patch = {
            isExploring: true,
            isPipClosed: false,
            hasIntroduced: true,
            hasInitializedExploreSession: true,
            ...(state.responseConstraint
              ? { exploreResponseConstraint: state.responseConstraint }
              : {}),
            systemInstruction: this.resolveSystemInstruction(this.body?.listenLanguage, true),
            initialPrompts: [],
            sessionSummary: plan.exploreSummary,
            pendingSummaryInject: false,
            pendingSeedPrompts: plan.seedPrompts,
            assistantSession: nextSession,
            ...(plan.hasExistingExploreSession ? {} : { conversationTurns: [] }),
            sessionRecreateMode: plan.recreateMode,
            sessionRotateRequestId: (this.body?.sessionRotateRequestId ?? 0) + 1,
            ...this.buildCoordinatorSyncMutation({
              sessionId: nextSession.id,
              sessionGoal: nextSession.goal,
              isPipClosed: false,
            }),
          };
        } else {
          patch = {
            isExploring: false,
            isPipClosed: true,
            isPendingNavigationTurn: false,
            isTurnIntentPending: false,
            hasCoordinatorPendingFeedback: false,
            pendingQuotaRotatePayload: null,
            sessionRotationResetId: (this.body?.sessionRotationResetId ?? 0) + 1,
            ...this.buildCoordinatorSyncMutation({
              isPipClosed: true,
              isPendingNavigationTurn: false,
              isTurnIntentPending: false,
              clearFeedbackQueues: true,
            }),
          };
        }
      } else if (
        state.navigationSessionId !== undefined ||
        state.workflowStatus !== undefined ||
        state.workflow !== undefined
      ) {
        patch = {
          assistantSession: this.resolveUpdatedAssistantSession({
            ...(state.workflowStatus ? { status: state.workflowStatus } : {}),
            ...(state.navigationSessionId !== undefined
              ? { navigationSessionId: state.navigationSessionId }
              : {}),
            ...(state.workflow
              ? { workflow: state.workflow as unknown as Record<string, unknown> }
              : {}),
          }),
        };
      }
    }

    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleCoordinatorError(signal: Signal): void {
    const err = signal?.value as { operation?: string; message?: string } | undefined;
    if (err?.message) {
      console.warn(
        `[OffscreenAssistant] TurnCoordinator error (${err.operation ?? 'unknown'}):`,
        err.message,
      );
    }
  }

  private handleSessionMemoryHydrated(signal: Signal): void {
    const data = signal?.value as SessionMemoryHydratedResult | undefined;
    if (data) {
      const recoveredWorkflow = data.workflow as Record<string, unknown> | undefined;
      const recoveredStatus =
        (recoveredWorkflow?.current as SessionWorkflowStateName | undefined) ?? data.status;
      const recoveredSession: ConversationSession = {
        id: data.id,
        goal: data.goal,
        navigationSessionId: data.navigationSessionId,
        status: recoveredStatus,
        ...(recoveredWorkflow ? { workflow: recoveredWorkflow } : {}),
        timestamp: data.timestamp,
        ...(data.summary ? { summary: data.summary } : {}),
        dialogs: data.dialogs,
      };
      this.updateDisposition({
        ...(data.summary ? { sessionSummary: data.summary, pendingSummaryInject: true } : {}),
        assistantSession: recoveredSession,
        conversationTurns: data.dialogs,
        ...(data.initialPrompts.length > 0 ? { initialPrompts: data.initialPrompts } : {}),
        ...this.buildCoordinatorSyncMutation({
          sessionId: recoveredSession.id,
          sessionGoal: recoveredSession.goal,
          ...(recoveredWorkflow
            ? {
                recoveredWorkflow:
                  recoveredWorkflow as unknown as TurnCoordinatorSyncRuntimePayload['recoveredWorkflow'],
              }
            : {}),
        }),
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

  // --- Pure Single-Pulse Reactive Decorators (1 Handler = 1 Pulso) ---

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
      this.pulse(LlmSignalType.AVAILABLE, {
        language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
      });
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

  @onDispositionChanged<AssistantCallResult | undefined>('lastCall')
  private onOffscreenLastCallChanged(call: AssistantCallResult | undefined): void {
    if (call) {
      this.pulse(CommunicationSignalType.SET, {
        event: SignalType.CALL,
        value: {
          name: call.name ?? call.tool,
          args: call.args ?? call.arguments,
          tool: call.tool,
          arguments: call.arguments,
          callId: call.callId,
        },
      });
    }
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
        responseConstraint: ASSISTANT_FEEDBACK_JSON_SCHEMA,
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
        content: `[RESUMEN DE SESIÓN PREVIA]: ${this.body.sessionSummary}`,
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

  @onDispositionChanged<number>('coordinatorSyncId')
  private onCoordinatorSyncIdChanged(syncId?: number): void {
    if (syncId) {
      const extra = this.body?.pendingCoordinatorSyncPatch ?? {};
      this.pulse(TurnCoordinatorSignalType.SYNC_RUNTIME, {
        assistantStatus: this.body?.status ?? 'waiting',
        language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
        sessionId: this.body?.assistantSession?.id,
        sessionGoal: this.body?.assistantSession?.goal,
        isPendingNavigationTurn: Boolean(this.body?.isPendingNavigationTurn),
        isTurnIntentPending: Boolean(this.body?.isTurnIntentPending),
        isUserSpeaking: Boolean(this.body?.isUserSpeaking),
        lastUserVoiceAt: this.body?.lastUserVoiceAt,
        isPipClosed: Boolean(this.body?.isPipClosed),
        ...extra,
      });
    }
  }

  @onDispositionChanged<number>('coordinatorPrepareTurnEventId')
  private onCoordinatorPrepareTurnEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingCoordinatorPrepareTurnPayload;
    if (eventId && payload) {
      this.pulse(TurnCoordinatorSignalType.PREPARE_TURN, payload);
    }
  }

  @onDispositionChanged<number>('coordinatorIntentEventId')
  private onCoordinatorIntentEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingCoordinatorIntentPayload;
    if (eventId && payload) {
      this.pulse(TurnCoordinatorSignalType.EVALUATE_INTENT, payload);
    }
  }

  @onDispositionChanged<number>('coordinatorSpokenEventId')
  private onCoordinatorSpokenEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingCoordinatorSpokenPayload;
    if (eventId && payload) {
      this.pulse(TurnCoordinatorSignalType.SPOKEN_COMPLETED, payload);
    }
  }
}

export default OffscreenAssistantUca;
