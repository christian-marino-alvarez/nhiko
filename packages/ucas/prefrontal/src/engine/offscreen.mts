import {
  Uca,
  onDispositionChanged,
  onDispositionEqual,
  onDispositionPresent,
  type Cooky,
  type Disposition,
  type Port,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { z } from 'zod';
import { formatZodSchemaDescriptionsForPrompt } from '@nhiko/uca-llm/helpers';
import {
  ASSISTANT_SESSION_STORAGE_KEY,
  DataType as SessionMemoryDataType,
  DEFAULT_QUOTA_ROTATION_RATIO,
  SignalType as SessionMemorySignalType,
} from '@nhiko/capability-session-memory/constants';
import { OffscreenSessionMemory } from '@nhiko/capability-session-memory/engine/offscreen';
import { appendConversationTurn } from '@nhiko/capability-session-memory/helpers';
import type {
  SessionActiveContext,
  SessionMemoryHydratedResult,
  SessionMemoryRotationReadyResult,
  SessionStateName,
  SessionTurn,
} from '@nhiko/capability-session-memory/types';
import {
  BRAIN_EVALUATE_TURN_PURPOSE,
  BRAIN_PAGE_LOAD_SUMMARY_PURPOSE,
  BRAIN_REASONING_PURPOSE,
  BRAIN_VISUAL_EVENT_PURPOSE,
} from '@nhiko/uca-brain/constants';
import type {
  BrainCompletedResult,
  BrainFailedResult,
  BrainSyncUpdatedResult,
  BrainTurnPayload,
} from '@nhiko/uca-brain/types';
import type { TranscriptDelta } from '@nhiko/uca-hearing/types';
import {
  DataType as LlmDataType,
  LlmIntent,
  LlmRoutingPolicy,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import type {
  LlmIntentResult,
  LlmProgressResult,
  LlmQuotaResult,
  LlmStreamedResult,
} from '@nhiko/uca-llm/types';
import type {
  NavigationPageChangedResult,
  NavigationSessionData,
  NavigationSessionUpdatedResult,
} from '@nhiko/uca-navigation/types';
import {
  __ID__,
  AIM,
  BARGE_IN_INTERRUPTION_DIRECTIVE,
  DataType,
  DEFAULT_PREFRONTAL_LANGUAGE,
  PIP_OPEN_GREETING_DIRECTIVE,
  POST_SPEECH_NAVIGATION_DIRECTIVE,
  PREFRONTAL_DEFAULT_TASK_LIMITS,
  PREFRONTAL_ERROR_RECOVERY_SPEECH_BY_LANGUAGE,
  PREFRONTAL_EXPLORE_RULES,
  PREFRONTAL_REACTION_DIRECTIVES,
  PREFRONTAL_REACTION_GROUND_RULE,
  PREFRONTAL_REQUIREMENT_LIST_KEYS,
  PREFRONTAL_REQUIREMENT_SCALAR_KEYS,
  PREFRONTAL_SETUP_RULES,
  SignalType,
  SPOKEN_LANGUAGE_NAMES,
  TRAILING_STT_ECHO_WINDOW_MS,
  TRAILING_STT_SHORT_FRAGMENT_MAX_WORDS,
  TRAILING_STT_SHORT_FRAGMENT_WINDOW_MS,
} from '../constants.mjs';
import {
  prefrontalSetupResponseSchema,
  prefrontalTurnResponseSchema,
} from '../schema.mjs';
import type {
  ConversationSession,
  PendingBrainReactionItem,
  PrefrontalAppendPayload,
  PrefrontalBody,
  PrefrontalCancelPayload,
  PrefrontalConfigurePayload,
  PrefrontalCreateSessionCommand,
  PrefrontalLifecyclePayload,
  PrefrontalPersonalityProfile,
  PrefrontalPersonalitySyncedPayload,
  PrefrontalPipModeResult,
  PrefrontalPreparePayload,
  PrefrontalRequirementsSyncedPayload,
  PrefrontalSignalCommand,
  PrefrontalSpeechEventPayload,
  PrefrontalTaskAim,
  PrefrontalThinkPayload,
  PrefrontalUserStreamPayload,
} from '../types.mjs';
import {
  createHearingLlmPromptTransform,
  createSpeechTurnRecorderTransform,
} from './transforms/index.mjs';

const { $schema: _setupIgnored, ...PREFRONTAL_SETUP_RESPONSE_JSON_SCHEMA } = z.toJSONSchema(
  prefrontalSetupResponseSchema,
) as Record<string, unknown>;
const { $schema: _turnIgnored, ...PREFRONTAL_TURN_RESPONSE_JSON_SCHEMA } = z.toJSONSchema(
  prefrontalTurnResponseSchema,
) as Record<string, unknown>;
const PREFRONTAL_SETUP_SCHEMA_BLOCK = formatZodSchemaDescriptionsForPrompt(
  prefrontalSetupResponseSchema,
  'RESPONSE_SCHEMA',
);
const PREFRONTAL_TURN_SCHEMA_BLOCK = formatZodSchemaDescriptionsForPrompt(
  prefrontalTurnResponseSchema,
  'RESPONSE_SCHEMA',
);

export class OffscreenPrefrontalUca extends Uca<PrefrontalBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM = AIM;

  static override disposition: Disposition<PrefrontalBody> = {
    aim: {
      description: OffscreenPrefrontalUca.AIM,
      body: {} as PrefrontalBody,
    },
    reactTo: [
      SignalType.CONFIGURE,
      SignalType.CHECK_SUITABILITY,
      SignalType.DOWNLOAD,
      SignalType.PREPARE,
      SignalType.THINK,
      SignalType.APPEND,
      SignalType.USER_STREAM,
      SignalType.USER_SPEECH_START,
      SignalType.USER_SPEECH_END,
      SignalType.SPEECH_STARTED,
      SignalType.SPEECH_FINISHED,
      SignalType.SPEECH_STOPPED,
      SignalType.SPEECH_ERROR,
      SignalType.BRAIN_COMPLETED,
      SignalType.BRAIN_FAILED,
      SignalType.PAGE_CHANGED,
      SignalType.NAVIGATION_SESSION_UPDATED,
      SignalType.NAVIGATION_SYNC_UPDATED,
      SignalType.BRAIN_CANCELLED,
      SignalType.REQUIREMENTS_SYNCED,
      SignalType.PERSONALITY_SYNCED,
      SignalType.PIP_OPENED,
      SignalType.PIP_CLOSED,
      SignalType.MUTED,
      SignalType.UNMUTED,
      SignalType.CANCEL,
      LlmSignalType.STATUS,
      LlmSignalType.PROGRESS,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.STREAMED,
      LlmSignalType.INTENT,
      LlmSignalType.QUOTA,
      LlmSignalType.ERROR,
      SessionMemorySignalType.HYDRATED,
      SessionMemorySignalType.ROTATION_READY,
      SessionMemorySignalType.ERROR,
    ],
    inputs: [
      { signal: SignalType.CONFIGURE, type: DataType.CONFIGURE_PAYLOAD, description: 'Configure System 1 LLM policy, language, and session', handler: OffscreenPrefrontalUca.prototype.handleConfigure },
      { signal: SignalType.CHECK_SUITABILITY, type: DataType.CHECK_SUITABILITY_PAYLOAD, description: 'Check LLM availability and suitability', handler: OffscreenPrefrontalUca.prototype.handleCheckSuitability },
      { signal: SignalType.DOWNLOAD, type: DataType.DOWNLOAD_PAYLOAD, description: 'Trigger local LLM download', handler: OffscreenPrefrontalUca.prototype.handleDownload },
      { signal: SignalType.PREPARE, type: DataType.PREPARE_PAYLOAD, description: 'Prepare conversational LLM session', handler: OffscreenPrefrontalUca.prototype.handlePrepare },
      { signal: SignalType.THINK, type: DataType.THINK_PAYLOAD, description: 'Run discrete conversational thought', handler: OffscreenPrefrontalUca.prototype.handleThink },
      { signal: SignalType.APPEND, type: DataType.APPEND_PAYLOAD, description: 'Append context to conversational LLM session', handler: OffscreenPrefrontalUca.prototype.handleAppend },
      { signal: SignalType.USER_STREAM, type: DataType.USER_STREAM_PAYLOAD, description: 'Stream live user speech deltas into System 1 LLM', handler: OffscreenPrefrontalUca.prototype.handleUserStream },
      { signal: SignalType.USER_SPEECH_START, type: DataType.USER_SPEECH_EVENT, description: 'Track user speech start', handler: OffscreenPrefrontalUca.prototype.handleUserSpeechStart },
      { signal: SignalType.USER_SPEECH_END, type: DataType.USER_SPEECH_EVENT, description: 'Track user speech end', handler: OffscreenPrefrontalUca.prototype.handleUserSpeechEnd },
      { signal: SignalType.SPEECH_STARTED, type: DataType.SPEECH_EVENT_PAYLOAD, description: 'Track physical TTS start', handler: OffscreenPrefrontalUca.prototype.handleSpeechStarted },
      { signal: SignalType.SPEECH_FINISHED, type: DataType.SPEECH_EVENT_PAYLOAD, description: 'Drain post-speech Brain queue and deferred quota rotation', handler: OffscreenPrefrontalUca.prototype.handleSpeechFinished },
      { signal: SignalType.SPEECH_STOPPED, type: DataType.SPEECH_EVENT_PAYLOAD, description: 'Clear interrupted state after Voice stop', handler: OffscreenPrefrontalUca.prototype.handleSpeechStopped },
      { signal: SignalType.SPEECH_ERROR, type: DataType.SPEECH_EVENT_PAYLOAD, description: 'Recover conversational status after Voice error', handler: OffscreenPrefrontalUca.prototype.handleSpeechError },
      { signal: SignalType.BRAIN_COMPLETED, type: DataType.BRAIN_COMPLETED_PAYLOAD, description: 'Process completed Brain action or page summary', handler: OffscreenPrefrontalUca.prototype.handleBrainCompleted },
      { signal: SignalType.BRAIN_FAILED, type: DataType.BRAIN_FAILED_PAYLOAD, description: 'Process failed Brain action for user explanation', handler: OffscreenPrefrontalUca.prototype.handleBrainFailed },
      { signal: SignalType.PAGE_CHANGED, type: DataType.PAGE_CHANGED_PAYLOAD, description: 'Sync active page title and navigation update into session', handler: OffscreenPrefrontalUca.prototype.handlePageChanged },
      { signal: SignalType.NAVIGATION_SESSION_UPDATED, type: DataType.NAVIGATION_SESSION_PAYLOAD, description: 'Sync navigation session metadata', handler: OffscreenPrefrontalUca.prototype.handleNavigationSessionUpdated },
      { signal: SignalType.NAVIGATION_SYNC_UPDATED, type: DataType.NAVIGATION_SYNC_PAYLOAD, description: 'Sync pending navigation inference flag', handler: OffscreenPrefrontalUca.prototype.handleNavigationSyncUpdated },
      { signal: SignalType.BRAIN_CANCELLED, type: DataType.BRAIN_CANCELLED_PAYLOAD, description: 'Clear pending navigation sync after Brain cancel', handler: OffscreenPrefrontalUca.prototype.handleBrainCancelled },
      { signal: SignalType.REQUIREMENTS_SYNCED, type: DataType.REQUIREMENTS_SYNCED_PAYLOAD, description: 'Merge persisted user requirements snapshot', handler: OffscreenPrefrontalUca.prototype.handleRequirementsSynced },
      { signal: SignalType.PERSONALITY_SYNCED, type: DataType.PERSONALITY_SYNCED_PAYLOAD, description: 'Cache synthesized Tier-1 personality profile from Hippocampus', handler: OffscreenPrefrontalUca.prototype.handlePersonalitySynced },
      { signal: SignalType.PIP_OPENED, type: DataType.LIFECYCLE_PAYLOAD, description: 'Transition to Explore REMOTE_FIRST cloud voice session', handler: OffscreenPrefrontalUca.prototype.handlePipOpened },
      { signal: SignalType.PIP_CLOSED, type: DataType.LIFECYCLE_PAYLOAD, description: 'Revert to LOCAL_FIRST and dormant waiting state on PiP close', handler: OffscreenPrefrontalUca.prototype.handlePipClosed },
      { signal: SignalType.MUTED, type: DataType.LIFECYCLE_PAYLOAD, description: 'Suspend conversational cognition while muted', handler: OffscreenPrefrontalUca.prototype.handleMuted },
      { signal: SignalType.UNMUTED, type: DataType.LIFECYCLE_PAYLOAD, description: 'Resume conversational cognition after unmute', handler: OffscreenPrefrontalUca.prototype.handleUnmuted },
      { signal: SignalType.CANCEL, type: DataType.CANCEL_PAYLOAD, description: 'Abort active System 1 LLM inference on barge-in', handler: OffscreenPrefrontalUca.prototype.handleCancel },
      { signal: LlmSignalType.STATUS, type: LlmDataType.STATUS_RESULT, description: 'React to System 1 LLM availability status', handler: OffscreenPrefrontalUca.prototype.handleLlmStatus },
      { signal: LlmSignalType.PROGRESS, type: LlmDataType.PROGRESS_RESULT, description: 'React to local LLM download progress', handler: OffscreenPrefrontalUca.prototype.handleLlmProgress },
      { signal: LlmSignalType.SESSION_CREATED, type: LlmDataType.SESSION_CREATED_RESULT, description: 'React to System 1 LLM session creation', handler: OffscreenPrefrontalUca.prototype.handleLlmSessionCreated },
      { signal: LlmSignalType.STREAMED, type: LlmDataType.STREAMED_RESULT, description: 'Receive System 1 LLM speech ReadableStream', handler: OffscreenPrefrontalUca.prototype.handleLlmStreamed },
      { signal: LlmSignalType.INTENT, type: LlmDataType.INTENT_RESULT, description: 'Receive parsed System 1 intent and dispatch Brain turn', handler: OffscreenPrefrontalUca.prototype.handleLlmIntent },
      { signal: LlmSignalType.QUOTA, type: LlmDataType.QUOTA_RESULT, description: 'React to LLM context quota threshold', handler: OffscreenPrefrontalUca.prototype.handleLlmQuota },
      { signal: LlmSignalType.ERROR, type: LlmDataType.ERROR_RESULT, description: 'Recover from System 1 LLM errors', handler: OffscreenPrefrontalUca.prototype.handleLlmError },
      { signal: SessionMemorySignalType.HYDRATED, type: SessionMemoryDataType.HYDRATED_RESULT, description: 'Hydrate persisted ConversationSession', handler: OffscreenPrefrontalUca.prototype.handleSessionMemoryHydrated },
      { signal: SessionMemorySignalType.ROTATION_READY, type: SessionMemoryDataType.ROTATION_READY_RESULT, description: 'Apply or stage SessionMemory quota rotation', handler: OffscreenPrefrontalUca.prototype.handleSessionMemoryRotationReady },
      { signal: SessionMemorySignalType.ERROR, type: SessionMemoryDataType.ERROR_RESULT, description: 'Log SessionMemory errors', handler: OffscreenPrefrontalUca.prototype.handleSessionMemoryError },
    ] as Port[],
    outputs: [
      { signal: SignalType.SUITABILITY, type: DataType.SUITABILITY_RESULT, description: 'Report System 1 LLM suitability' },
      { signal: SignalType.PROGRESS, type: DataType.PROGRESS_RESULT, description: 'Report local LLM download progress' },
      { signal: SignalType.AVAILABLE, type: DataType.AVAILABLE_RESULT, description: 'Report System 1 LLM availability' },
      { signal: SignalType.READY, type: DataType.READY_RESULT, description: 'Notify System 1 conversational session ready' },
      { signal: SignalType.STATUS_CHANGED, type: DataType.STATUS_CHANGED_RESULT, description: 'Notify Assistant of System 1 status change' },
      { signal: SignalType.SPEECH_STREAM, type: DataType.SPEECH_STREAM_RESULT, description: 'Forward System 1 speech ReadableStream to Assistant/Voice' },
      { signal: SignalType.SPEAK, type: DataType.SPEAK_RESULT, description: 'Emit discrete spoken utterance (emergency LLM-unavailable recovery)' },
      { signal: SignalType.BRAIN_TURN, type: DataType.BRAIN_TURN_RESULT, description: 'Emit enriched BrainTurnPayload for System 2' },
      { signal: SignalType.BRAIN_SET_SYNC, type: DataType.BRAIN_SET_SYNC_RESULT, description: 'Sync pendingAssistantInference flag via Assistant->Brain' },
      { signal: SignalType.AIM_UPDATED, type: DataType.AIM_UPDATED_RESULT, description: 'Emit updated or cleared activeTaskAim for Brain task tracking' },
      { signal: SignalType.PIP_MODE, type: DataType.PIP_MODE_RESULT, description: 'Emit voice-driven PiP compact/expand intent' },
      { signal: SignalType.ERROR, type: DataType.ERROR_RESULT, description: 'Report System 1 error' },
      { signal: LlmSignalType.CONFIGURE, type: LlmDataType.CONFIGURE_PAYLOAD, description: 'Configure OffscreenLlmUca S1' },
      { signal: LlmSignalType.AVAILABLE, type: LlmDataType.AVAILABLE_PAYLOAD, description: 'Query OffscreenLlmUca S1 availability' },
      { signal: LlmSignalType.DOWNLOAD, type: LlmDataType.DOWNLOAD_PAYLOAD, description: 'Download local LLM model' },
      { signal: LlmSignalType.CREATE_SESSION, type: LlmDataType.CREATE_SESSION_PAYLOAD, description: 'Create or rotate OffscreenLlmUca S1 session' },
      { signal: LlmSignalType.STREAM, type: LlmDataType.STREAM_PAYLOAD, description: 'Stream conversational prompt or voice stream to OffscreenLlmUca S1' },
      { signal: LlmSignalType.APPEND, type: LlmDataType.APPEND_PAYLOAD, description: 'Append incremental context to OffscreenLlmUca S1' },
      { signal: LlmSignalType.CANCEL, type: LlmDataType.CANCEL_PAYLOAD, description: 'Cancel active OffscreenLlmUca S1 inference' },
      { signal: SessionMemorySignalType.HYDRATE, type: SessionMemoryDataType.HYDRATE_PAYLOAD, description: 'Hydrate persisted ConversationSession' },
      { signal: SessionMemorySignalType.PERSIST, type: SessionMemoryDataType.PERSIST_PAYLOAD, description: 'Persist ConversationSession' },
      { signal: SessionMemorySignalType.ROTATE_QUOTA, type: SessionMemoryDataType.ROTATE_QUOTA_PAYLOAD, description: 'Request SessionMemory quota summarization' },
      { signal: SessionMemorySignalType.CONFIRM_ROTATED, type: SessionMemoryDataType.BODY, description: 'Confirm rotated LLM session creation' },
      { signal: SessionMemorySignalType.RESET_ROTATION, type: SessionMemoryDataType.BODY, description: 'Reset quota rotation lock on Explore close' },
    ],
  };

  public constructor(id: string = OffscreenPrefrontalUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
      this.addToCatalog(OffscreenSessionMemory, {
        source: `${this.id}:${OffscreenSessionMemory.__ID__}`,
      }),
    ];
  }

  protected override onReady(): void {
    super.onReady?.();
    this.updateDisposition({ ready: true });
  }

  private buildClearedPendingSlotsPatch(): Partial<PrefrontalBody> {
    return {
      pendingLlmControlCommand: null,
      pendingLlmSessionPayload: null,
      pendingSessionMemoryCommand: null,
      pendingThinkPromptPayload: null,
      pendingSpeakPayload: null,
      pendingPipModePayload: null,
      pendingReadyPayload: null,
      pendingAppendPayload: null,
      pendingLlmStream: null,
      pendingSpeechStream: null,
      pendingBrainTurnPayload: null,
      pendingBrainSetSyncPayload: null,
      availableResult: null,
      progressResult: null,
      lastError: null,
    };
  }

  private handleConfigure(signal: Signal): void {
    const payload = signal.value as PrefrontalConfigurePayload | undefined;
    const lang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_PREFRONTAL_LANGUAGE;
    const isExploring = payload?.isExploring ?? Boolean(this.body?.isExploring);
    const hasIntroduced = Boolean(this.body?.hasIntroduced);
    const systemInstruction =
      payload?.systemInstruction ?? this.resolveSystemInstruction(lang, isExploring, hasIntroduced);
    const mergedReqs = payload?.requirements
      ? this.mergeRequirements(this.body?.requirements, payload.requirements)
      : this.body?.requirements;
    const policy = payload?.policy ?? LlmRoutingPolicy.LOCAL_FIRST;
    const intent = payload?.intent ?? LlmIntent.CONVERSATIONAL;
    const now = Date.now();
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      status: 'downloading',
      listenLanguage: lang,
      isExploring,
      systemInstruction,
      configuredPolicy: policy,
      configuredIntent: intent,
      ...(mergedReqs ? { requirements: mergedReqs } : {}),
      pendingLlmControlCommand: {
        signal: LlmSignalType.CONFIGURE,
        payload: { policy, intent, language: lang },
      },
      availableResult: {
        available: true,
        status: 'available',
        isLocalFeasible: true,
        timestamp: now,
      },
    });
  }

  private handleCheckSuitability(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      pendingLlmControlCommand: {
        signal: LlmSignalType.AVAILABLE,
        payload: {},
      },
    });
  }

  private handleDownload(signal: Signal): void {
    const payload = signal.value as { language?: string } | undefined;
    const lang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_PREFRONTAL_LANGUAGE;
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      status: 'downloading',
      listenLanguage: lang,
      availableResult: null,
      pendingLlmControlCommand: {
        signal: LlmSignalType.DOWNLOAD,
        payload: { language: lang },
      },
    });
  }

  private handlePrepare(signal: Signal): void {
    const payload = signal.value as PrefrontalPreparePayload | undefined;
    const lang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_PREFRONTAL_LANGUAGE;
    const isExploreWarmup = Boolean(payload?.isExploring || this.body?.isExploring);
    const hasIntroduced = Boolean(payload?.isExploring || this.body?.hasIntroduced);
    const fallbackInstruction = this.resolveSystemInstruction(lang, isExploreWarmup, hasIntroduced);
    const systemInstruction =
      payload?.systemInstruction?.trim() ||
      (isExploreWarmup ? fallbackInstruction : this.body?.systemInstruction?.trim() || fallbackInstruction);
    const policy = isExploreWarmup
      ? LlmRoutingPolicy.REMOTE_FIRST
      : (this.body?.configuredPolicy ?? LlmRoutingPolicy.LOCAL_FIRST);
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      status: 'preparing',
      listenLanguage: lang,
      ...(isExploreWarmup
        ? {
            hasIntroduced: true,
            configuredPolicy: LlmRoutingPolicy.REMOTE_FIRST,
            configuredIntent: LlmIntent.CONVERSATIONAL,
          }
        : {}),
      systemInstruction,
      initialPrompts: payload?.initialPrompts ?? this.body?.initialPrompts ?? [],
      sessionRequested: true,
      availableResult: null,
      pendingLlmSessionPayload: {
        policy,
        timestamp: Date.now(),
      },
    });
  }

  private handleThink(signal: Signal): void {
    const payload = signal.value as PrefrontalThinkPayload | undefined;
    const promptText = payload?.prompt ?? '';
    const priorSpoken = payload?.priorSpoken ?? this.body?.pendingPriorSpokenText?.trim();
    const cleared = this.buildClearedPendingSlotsPatch();
    const patch = this.buildDiscreteThinkPatch(promptText, priorSpoken, payload?.expectIntent);
    this.updateDisposition({ ...cleared, ...patch });
  }

  private handleAppend(signal: Signal): void {
    const payload = signal.value as PrefrontalAppendPayload | undefined;
    const content = payload?.content?.trim() ?? '';
    if (content) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingAppendPayload: { content, role: payload?.role ?? 'user' },
      });
    }
  }

  private handleUserStream(signal: Signal): void {
    const payload = signal.value as PrefrontalUserStreamPayload | undefined;
    const rawStream = payload?.stream as ReadableStream<TranscriptDelta> | undefined;
    if (rawStream && !rawStream.locked) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const promptTransform = this.createHearingLlmPrompt();
      const llmStream = rawStream.pipeThrough(promptTransform);
      const token = `llm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      this.updateDisposition({ ...cleared, pendingLlmStream: { stream: llmStream, token } });
    }
  }

  private handleUserSpeechStart(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isUserSpeaking: true,
      lastUserVoiceAt: Date.now(),
    });
  }

  private handleUserSpeechEnd(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({ ...cleared, isUserSpeaking: false });
  }

  private handleSpeechStarted(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    const nextReset = (this.body?.hearingTurnResetToken ?? 0) + 1;
    this.updateDisposition({
      ...cleared,
      status: 'speaking',
      isUserSpeaking: false,
      hearingTurnResetToken: nextReset,
    });
  }

  private handleSpeechFinished(signal: Signal): void {
    const payload = signal.value as PrefrontalSpeechEventPayload | undefined;
    const spokenText = payload?.text?.trim();
    const dialogs = this.getSessionDialogs();
    const lastTurn = dialogs[dialogs.length - 1];
    const spokenTurnPatch =
      this.body?.isExploring && spokenText && lastTurn?.role !== 'assistant'
        ? this.buildRecordedTurnPatch('assistant', spokenText)
        : {};
    const canDrain = Boolean(
      this.body?.isExploring &&
        !this.isInactive() &&
        !this.body?.interrupted &&
        !this.body?.isUserSpeaking,
    );
    const cleared = this.buildClearedPendingSlotsPatch();
    const continuation = this.buildPostSpeechContinuationPatch(canDrain);
    const savePriorSpoken = Boolean(!this.body?.isExploring && spokenText);
    this.updateDisposition({
      ...cleared,
      ...spokenTurnPatch,
      status: continuation.status,
      hasIntroduced: true,
      ...(savePriorSpoken
        ? { pendingPriorSpokenText: spokenText, lastAssistantSpeech: spokenText }
        : {}),
      interrupted: false,
      speechText: undefined,
      pendingBargeInAppendContent: null,
      ...continuation.patch,
    });
  }

  private handleSpeechStopped(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      interrupted: false,
      speechText: undefined,
      pendingBargeInAppendContent: null,
    });
  }

  private handleSpeechError(_signal: Signal): void {
    const nextStatus =
      this.body?.isExploring && !this.isInactive()
        ? 'listening'
        : this.body?.isMuted
          ? 'waiting'
          : 'ready';
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      status: nextStatus,
      interrupted: false,
    });
  }

  private handleBrainCompleted(signal: Signal): void {
    const completed = signal.value as BrainCompletedResult | undefined;
    const patch = completed && !this.isInactive() ? this.buildBrainCompletedPatch(completed) : null;
    if (patch && Object.keys(patch).length > 0) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleBrainFailed(signal: Signal): void {
    const failed = signal.value as BrainFailedResult | undefined;
    if (failed && this.body?.isExploring && !this.isInactive()) {
      const nextPendingCount = Math.max(0, (this.body?.brainPendingCount ?? 0) - 1);
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch = this.resolveBrainFailedPatch(failed, nextPendingCount);
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handlePageChanged(signal: Signal): void {
    const event = signal.value as NavigationPageChangedResult | undefined;
    if (event?.session && event.url) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch = this.buildNavigationReactionPatch({
        session: event.session,
        activePageTitle: event.title,
      });
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleNavigationSessionUpdated(signal: Signal): void {
    const updated = signal.value as NavigationSessionUpdatedResult | undefined;
    if (updated?.session) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const livePage = this.resolveLiveNavigationPage(updated.session);
      this.updateDisposition({
        ...cleared,
        navigationSession: updated.session,
        hasNavigated: livePage.hasOpenWebPage,
        activePageTitle: livePage.activePageTitle,
      });
    }
  }

  private handleNavigationSyncUpdated(signal: Signal): void {
    const updated = signal.value as BrainSyncUpdatedResult | undefined;
    const activeFlag = Boolean(
      updated?.sync &&
        this.body?.isExploring &&
        !this.isInactive() &&
        updated.sync.pendingAssistantInference,
    );
    const nextReason = activeFlag ? (updated?.sync?.reason ?? null) : null;
    const changed =
      Boolean(updated?.sync) &&
      (activeFlag !== Boolean(this.body?.pendingNavigationInference) ||
        nextReason !== (this.body?.pendingNavigationSyncReason ?? null));
    if (changed) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingNavigationInference: activeFlag,
        pendingNavigationSyncReason: nextReason,
      });
    }
  }

  private handleBrainCancelled(signal: Signal): void {
    const payload = signal.value as { pausedGoal?: string; reason?: string } | undefined;
    const pausedGoal = typeof payload?.pausedGoal === 'string' ? payload.pausedGoal.trim() : '';
    const hasPendingToClear = Boolean(
      this.body?.pendingNavigationInference || this.body?.pendingNavigationSyncReason,
    );
    if (hasPendingToClear || pausedGoal) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        ...(hasPendingToClear
          ? { pendingNavigationInference: false, pendingNavigationSyncReason: null }
          : {}),
        ...(pausedGoal ? { pausedFlowGoal: pausedGoal } : {}),
      });
    }
  }

  private handleRequirementsSynced(signal: Signal): void {
    const payload = signal.value as PrefrontalRequirementsSyncedPayload | undefined;
    if (payload) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const sanitizedUserName = this.sanitizeUserName(payload.userName);
      const merged = payload.requirements
        ? this.mergeRequirements(this.body?.requirements, payload.requirements)
        : undefined;
      this.updateDisposition({
        ...cleared,
        ...(payload.hasSavedUserData !== undefined
          ? { hasSavedUserData: payload.hasSavedUserData }
          : {}),
        ...(sanitizedUserName ? { userName: sanitizedUserName } : {}),
        ...(merged ? { requirements: merged } : {}),
      });
    }
  }

  private handlePersonalitySynced(signal: Signal): void {
    const payload = signal.value as PrefrontalPersonalitySyncedPayload | undefined;
    if (payload) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const episodic =
        typeof payload.episodicMemory === 'string'
          ? payload.episodicMemory.trim().slice(0, 600)
          : undefined;
      const learned =
        typeof payload.learnedMemory === 'string'
          ? payload.learnedMemory.trim().slice(0, 600)
          : undefined;
      this.updateDisposition({
        ...cleared,
        ...(payload.profile ? { personalityProfile: payload.profile } : {}),
        ...(episodic !== undefined ? { episodicMemory: episodic } : {}),
        ...(learned !== undefined ? { learnedMemory: learned } : {}),
      });
    }
  }

  private handlePipOpened(signal: Signal): void {
    const payload = signal.value as PrefrontalLifecyclePayload | undefined;
    const lang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_PREFRONTAL_LANGUAGE;
    if (!this.body?.isExploring) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch = this.buildPipOpenedExplorePatch(lang);
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handlePipClosed(signal: Signal): void {
    const payload = signal.value as PrefrontalLifecyclePayload | undefined;
    const lang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_PREFRONTAL_LANGUAGE;
    const cleared = this.buildClearedPendingSlotsPatch();
    const patch = this.buildPipClosedPatch(lang);
    this.updateDisposition({ ...cleared, ...patch });
  }

  private handleMuted(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isMuted: true,
      status: 'waiting',
      interrupted: false,
      isUserSpeaking: false,
      stagedBrainTurnPayload: null,
      activeTaskAim: null,
      pausedFlowGoal: null,
      pendingBrainQueue: [],
      pendingBargeInAppendContent: null,
      pendingNavigationInference: false,
      pendingNavigationSyncReason: null,
      pendingLlmControlCommand: {
        signal: LlmSignalType.CANCEL,
        payload: { reason: 'assistant-muted', timestamp: Date.now() },
      },
    });
  }

  private handleUnmuted(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    const clearNavPatch = this.buildClearNavSyncPatch('assistant-unmuted');
    this.updateDisposition({
      ...cleared,
      isMuted: false,
      status: 'listening',
      ...clearNavPatch,
    });
  }

  private handleCancel(signal: Signal): void {
    const payload = signal.value as PrefrontalCancelPayload | undefined;
    const queuedBrainContent = this.formatQueuedContent(this.body?.pendingBrainQueue ?? []);
    const includeDirective = payload?.includeBargeInDirective !== false;
    const appendContent = includeDirective
      ? queuedBrainContent
        ? `${BARGE_IN_INTERRUPTION_DIRECTIVE}\n##\n${queuedBrainContent}`
        : BARGE_IN_INTERRUPTION_DIRECTIVE
      : undefined;
    const shouldClearNav = Boolean(this.body?.pendingNavigationInference);
    const clearNavPatch = shouldClearNav ? this.buildClearNavSyncPatch('consumed-by-barge-in') : {};
    const nextReset = (this.body?.hearingTurnResetToken ?? 0) + 1;
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      status: 'listening',
      interrupted: true,
      pendingBrainQueue: [],
      pendingBargeInAppendContent: queuedBrainContent || null,
      stagedBrainTurnPayload: null,
      hearingTurnResetToken: nextReset,
      pendingLlmControlCommand: {
        signal: LlmSignalType.CANCEL,
        payload: {
          reason: payload?.reason ?? 'barge-in',
          ...(appendContent ? { appendAfterCancel: { content: appendContent, role: 'user' as const } } : {}),
          timestamp: Date.now(),
        },
      },
      ...clearNavPatch,
    });
  }

  private handleLlmStatus(signal: Signal): void {
    const payload = signal.value as
      | { status?: string; suitability?: { isLocalFeasible?: boolean } }
      | undefined;
    const isReady = payload?.status === 'ready';
    const isAvailable =
      payload?.status === 'available' || payload?.status === 'readily' || isReady;
    const status = this.body?.status;
    const isBusyOrPreparing =
      status === 'downloading' ||
      status === 'preparing' ||
      status === 'speaking' ||
      status === 'listening' ||
      status === 'thinking';
    const deferredThink =
      !this.body?.sessionRequested && this.body?.pendingThinkAfterSession
        ? this.body.pendingThinkAfterSession
        : null;
    const shouldSetReady = isReady && !isBusyOrPreparing && !deferredThink;
    const now = Date.now();
    const readyPatch: Partial<PrefrontalBody> = shouldSetReady
      ? { status: 'ready', pendingReadyPayload: { timestamp: now } }
      : { pendingReadyPayload: null };
    let deferredPatch: Partial<PrefrontalBody> = {};
    if (isReady && deferredThink) {
      const thinkPatch = this.buildDiscreteThinkPatch(
        deferredThink.prompt,
        deferredThink.priorSpoken,
        deferredThink.expectIntent,
      );
      deferredPatch = {
        pendingThinkAfterSession: null,
        ...thinkPatch,
      };
    }
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      availableResult: {
        available: isAvailable,
        status: payload?.status ?? 'unknown',
        isLocalFeasible: payload?.suitability?.isLocalFeasible,
        timestamp: now,
      },
      ...readyPatch,
      ...deferredPatch,
    });
  }

  private handleLlmProgress(signal: Signal): void {
    const payload = signal.value as LlmProgressResult | undefined;
    if (payload) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, progressResult: { ...payload } });
    }
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    const status = this.body?.status;
    const isConversationalActive =
      Boolean(this.body?.isExploring) &&
      (status === 'speaking' || status === 'listening' || status === 'thinking');
    const isPipClosed = Boolean(this.body?.isPipClosed);
    const summaryText = this.body?.sessionSummary?.trim() ?? '';
    const shouldInjectSummary = Boolean(
      this.body?.isExploring && summaryText && this.body?.pendingSummaryInject,
    );
    const priorSpoken = this.body?.isExploring ? this.body?.pendingPriorSpokenText?.trim() : '';
    const deferredThink = this.body?.pendingThinkAfterSession;
    const now = Date.now();
    let readyOrThinkPatch: Partial<PrefrontalBody> = {};
    if (deferredThink) {
      const thinkPatch = this.buildDiscreteThinkPatch(
        deferredThink.prompt,
        deferredThink.priorSpoken,
        deferredThink.expectIntent,
      );
      readyOrThinkPatch = {
        pendingThinkAfterSession: null,
        ...thinkPatch,
      };
    } else if (!isConversationalActive && !isPipClosed) {
      readyOrThinkPatch = {
        status: 'ready',
        pendingReadyPayload: { timestamp: now },
      };
    }
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      ...readyOrThinkPatch,
      sessionRequested: false,
      availableResult: null,
      pendingSeedPrompts: undefined,
      pendingSessionMemoryCommand: {
        signal: SessionMemorySignalType.CONFIRM_ROTATED,
        payload: {},
      },
      ...(shouldInjectSummary
        ? {
            pendingSummaryInject: false,
            pendingAppendPayload: {
              content: `[SESSION_SUMMARY]: ${summaryText}`,
              role: 'user' as const,
            },
          }
        : {}),
      ...(priorSpoken ? { pendingPriorSpokenText: undefined } : {}),
    });
  }

  private handleLlmStreamed(signal: Signal): void {
    const payload = this.extractPayload<LlmStreamedResult>(signal.value);
    if (payload?.stream) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const [rawSpeech] =
        payload.speechStream && payload.chatStream ? [payload.speechStream] : payload.stream.tee();
      const recorder = createSpeechTurnRecorderTransform({
        shouldRecord: () => !this.body?.interrupted,
        onRecordAssistantTurn: (text) => {
          this.recordStreamedAssistantTurn(text);
        },
      });
      const recordedSpeech = rawSpeech.pipeThrough(recorder);
      const token = `speech_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      this.updateDisposition({ ...cleared, pendingSpeechStream: { stream: recordedSpeech, token } });
    }
  }

  private handleLlmIntent(signal: Signal): void {
    const payload = this.extractPayload<LlmIntentResult>(signal.value);
    const currentTurnSpeech = (payload?.speech ?? '').trim();
    const rawState = payload?.stateUpdate as Record<string, unknown> | undefined;
    const rawPayload = payload as Record<string, unknown> | undefined;
    const resolvedBrainFlag =
      typeof rawPayload?.brain === 'boolean'
        ? rawPayload.brain
        : typeof rawState?.brain === 'boolean'
          ? rawState.brain
          : false;
    const shouldDispatch = Boolean(
      !this.body?.interrupted && this.body?.isExploring && !this.isInactive(),
    );
    if (shouldDispatch) {
      const now = Date.now();
      const stagedTurn = this.body?.stagedBrainTurnPayload as Record<string, unknown> | null | undefined;
      const shouldWakeBrain = Boolean(stagedTurn && resolvedBrainFlag);
      const rawBrainAim =
        rawPayload && 'brainAim' in rawPayload ? rawPayload.brainAim : rawState?.brainAim;
      const aimPatch = this.buildActiveTaskAimPatch(rawBrainAim, shouldWakeBrain, stagedTurn, now);
      const resolvedTaskAim =
        aimPatch.activeTaskAim === undefined ? this.body?.activeTaskAim : aimPatch.activeTaskAim;
      const stagedTurnPatch = this.buildStagedBrainTurnWakePatch({
        stagedTurn,
        shouldWakeBrain,
        currentTurnSpeech,
        reasoning: resolvedBrainFlag,
        taskAim: resolvedTaskAim ?? null,
        now,
      });
      const recoverEmpty = !currentTurnSpeech && this.body?.status === 'thinking';
      const rawPipMode = rawPayload?.pipMode ?? rawState?.pipMode;
      const resolvedPipMode =
        rawPipMode === 'compact' || rawPipMode === 'expand' ? rawPipMode : undefined;
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        ...aimPatch,
        ...(recoverEmpty ? { status: 'listening' } : {}),
        lastAssistantSpeech: currentTurnSpeech || this.body?.lastAssistantSpeech,
        pausedFlowGoal: null,
        ...(resolvedPipMode
          ? {
              pendingPipModePayload: {
                mode: resolvedPipMode,
                reason: 'voice',
                timestamp: now,
              },
            }
          : {}),
        ...stagedTurnPatch,
      });
    }
  }

  private handleLlmQuota(signal: Signal): void {
    const payload = signal.value as LlmQuotaResult | undefined;
    const shouldHandle = Boolean(
      payload && (payload.overflow || payload.ratio >= DEFAULT_QUOTA_ROTATION_RATIO),
    );
    const hasPending = Boolean(this.body?.pendingQuotaRotation);
    let patch: Partial<PrefrontalBody> | null = null;
    if (shouldHandle && hasPending && payload?.overflow && !this.body?.pendingQuotaRotationOverflow) {
      patch = { pendingQuotaRotationOverflow: true };
    } else if (shouldHandle && !hasPending && payload) {
      patch = this.buildQuotaRotateRequestPatch(payload);
    }
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleLlmError(signal: Signal): void {
    const payload = signal.value as { operation?: string; message?: string } | undefined;
    const operation = payload?.operation ?? 'llm';
    const message = payload?.message ?? 'LLM reported an error';
    const isActiveExplore = Boolean(this.body?.isExploring) && !this.isInactive();
    const shouldSpeakError =
      isActiveExplore &&
      this.body?.status === 'thinking' &&
      !this.body?.isUserSpeaking &&
      !this.body?.interrupted &&
      operation !== 'create-session' &&
      operation !== 'configure';
    let patch: Partial<PrefrontalBody>;
    if (shouldSpeakError) {
      const recoverySpeech = this.resolveLocalizedText(
        PREFRONTAL_ERROR_RECOVERY_SPEECH_BY_LANGUAGE,
        this.body?.listenLanguage,
      );
      patch = {
        status: 'speaking',
        sessionRequested: false,
        interrupted: false,
        stagedBrainTurnPayload: null,
        speechText: recoverySpeech,
        lastAssistantSpeech: recoverySpeech,
        lastError: { operation, message },
        pendingSpeakPayload: { text: recoverySpeech, timestamp: Date.now() },
      };
    } else {
      const nextStatus = isActiveExplore
        ? this.body?.status === 'speaking'
          ? 'speaking'
          : 'listening'
        : 'waiting';
      patch = {
        status: nextStatus,
        sessionRequested: false,
        interrupted: false,
        stagedBrainTurnPayload: null,
        lastError: { operation, message },
      };
    }
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({ ...cleared, ...patch });
  }

  private handleSessionMemoryHydrated(signal: Signal): void {
    const data = signal.value as SessionMemoryHydratedResult | undefined;
    const dialogs = data?.dialogs ?? [];
    const lastDialog = dialogs[dialogs.length - 1];
    const hasPriorSession = dialogs.length > 0 || Boolean(data?.id);
    const rawLastSessionAt = hasPriorSession ? (lastDialog?.timestamp ?? data?.timestamp) : null;
    const lastSessionAt =
      typeof rawLastSessionAt === 'number' && rawLastSessionAt > 0 ? rawLastSessionAt : null;
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({ ...cleared, lastSessionAt });
  }

  private handleSessionMemoryRotationReady(signal: Signal): void {
    const result = signal.value as SessionMemoryRotationReadyResult | undefined;
    if (result?.summary) {
      const isSafeBoundary = !this.isBusy() && !this.body?.isUserSpeaking;
      const canForceOverflow = Boolean(
        this.body?.pendingQuotaRotationOverflow &&
          this.body?.status !== 'thinking' &&
          !this.body?.isUserSpeaking,
      );
      const patch =
        isSafeBoundary || canForceOverflow
          ? this.buildApplyQuotaRotationPatch(result)
          : {
              sessionSummary: result.summary,
              assistantSession: this.resolveUpdatedSession({ summary: result.summary }),
              pendingQuotaRotation: result,
            };
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleSessionMemoryError(signal: Signal): void {
    const err = signal.value as { operation?: string; message?: string } | undefined;
    if (err?.message) {
    }
  }

  private isInactive(): boolean {
    return Boolean(this.body?.isPipClosed || this.body?.isMuted);
  }

  private isBusy(): boolean {
    return this.body?.status === 'speaking' || this.body?.status === 'thinking';
  }

  private getSessionDialogs(): SessionTurn[] {
    const dialogs = this.body?.assistantSession?.dialogs ?? this.body?.conversationTurns ?? [];
    return dialogs;
  }

  private resolveUpdatedSession(updates: {
    goal?: string;
    status?: SessionStateName;
    summary?: string;
    activeContext?: SessionActiveContext;
    dialogs?: SessionTurn[];
  }): ConversationSession {
    const current = this.body?.assistantSession;
    const now = Date.now();
    const prevContext = current?.activeContext;
    const mergedContext: SessionActiveContext | undefined =
      prevContext || updates.activeContext
        ? { ...(prevContext ?? {}), ...(updates.activeContext ?? {}) }
        : undefined;
    const nextSummary = updates.summary ?? current?.summary ?? this.body?.sessionSummary;
    const session: ConversationSession = {
      id: current?.id ?? `session_${now}`,
      goal: updates.goal ?? current?.goal,
      status: 'active',
      timestamp: now,
      ...(nextSummary ? { summary: nextSummary } : {}),
      ...(mergedContext && Object.keys(mergedContext).length > 0
        ? { activeContext: mergedContext }
        : {}),
      dialogs: updates.dialogs ?? this.getSessionDialogs(),
    };
    return session;
  }

  private buildRecordedTurnPatch(
    role: 'user' | 'assistant',
    rawText: string,
  ): Partial<PrefrontalBody> {
    const trimmed = rawText.trim();
    let patch: Partial<PrefrontalBody> = {};
    if (trimmed) {
      const currentDialogs = this.getSessionDialogs();
      const nextDialogs = appendConversationTurn(currentDialogs, role, trimmed);
      const isOpenQuestion = role === 'assistant' && trimmed.endsWith('?');
      const nextGoal = role === 'user' && !this.body?.assistantSession?.goal ? trimmed : undefined;
      const nextSession = this.resolveUpdatedSession({
        ...(nextGoal ? { goal: nextGoal } : {}),
        ...(isOpenQuestion ? { activeContext: { openQuestion: trimmed.slice(0, 240) } } : {}),
        dialogs: nextDialogs,
      });
      patch = {
        conversationTurns: nextDialogs,
        assistantSession: nextSession,
        ...(role === 'assistant' ? { lastAssistantSpeech: trimmed } : {}),
        ...(isOpenQuestion ? { lastAssistantQuestion: trimmed } : {}),
      };
    }
    return patch;
  }

  private recordConversationTurn(role: 'user' | 'assistant', rawText: string): void {
    const patch = this.buildRecordedTurnPatch(role, rawText);
    if (Object.keys(patch).length > 0) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private recordStreamedAssistantTurn(rawText: string): void {
    const trimmed = rawText.trim();
    if (trimmed && this.body?.isExploring) {
      this.recordConversationTurn('assistant', trimmed);
    } else if (trimmed) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, lastAssistantSpeech: trimmed });
    }
  }

  private buildClearNavSyncPatch(reason: string): Partial<PrefrontalBody> {
    return {
      pendingNavigationInference: false,
      pendingNavigationSyncReason: null,
      pendingBrainSetSyncPayload: {
        pendingAssistantInference: false,
        reason,
        timestamp: Date.now(),
      },
    };
  }

  private buildCurrentTurnContext(
    includeLastSessionGap = false,
    justCompletedSetup = false,
    includeEpisodicMemory = true,
  ): string {
    return this.formatTurnContext(
      Boolean(this.body?.hasNavigated),
      this.body?.requirements,
      this.body?.activePageTitle,
      this.body?.userName,
      includeLastSessionGap,
      justCompletedSetup,
      includeEpisodicMemory,
    );
  }

  private buildExploreTurnDirectivePrompt(): string {
    const hasNav = Boolean(this.body?.hasNavigated);
    const body = hasNav
      ? 'Follow ASSISTANT_RULES.language, ASSISTANT_RULES.continuity, ASSISTANT_RULES.style, and ASSISTANT_RULES.limits. Answer <user> naturally as a spoken reply grounded in active context; ALWAYS set brain=true when <user> asks to interact with the page (apply filters, click, fill, scroll, navigate, search, or visually inspect what is on screen), shares their name, or requests a criteria/data update, and NEVER claim to scroll, click, filter, or look at the screen while setting brain=false.'
      : 'Follow ASSISTANT_RULES.language, ASSISTANT_RULES.continuity, ASSISTANT_RULES.style, and ASSISTANT_RULES.limits. Answer <user> naturally as a spoken reply; set brain=true ONLY when <user> shares their name, gives search criteria, or asks to search, navigate, open a site, or save data.';
    return `<directive>\n${body}\n</directive>`;
  }

  private buildStagedBrainTurnPayload(trimmed: string, now: number): Record<string, unknown> {
    const dialogs = this.getSessionDialogs();
    const recentDialogs = dialogs.slice(-6);
    const lang = this.body?.listenLanguage ?? DEFAULT_PREFRONTAL_LANGUAGE;
    const prevQuestion = this.body?.lastAssistantQuestion?.trim();
    const activeTitle = this.body?.activePageTitle?.trim();
    const reqs = this.body?.requirements;
    return {
      turnId: `staged_${now}`,
      language: lang,
      userMessage: trimmed,
      ...(prevQuestion ? { previousAssistantQuestion: prevQuestion } : {}),
      ...(activeTitle ? { activePageTitle: activeTitle } : {}),
      ...(reqs && Object.keys(reqs).length > 0 ? { requirements: reqs } : {}),
      ...(recentDialogs.length > 0 ? { recentDialogs } : {}),
      timestamp: now,
    };
  }

  private finalizeUserTurn(userText: string, isExploring: boolean): boolean {
    const trimmed = userText.trim();
    let shouldSkip = false;
    let patch: Partial<PrefrontalBody> | null = null;
    if (trimmed) {
      const now = Date.now();
      shouldSkip = Boolean(isExploring && this.isTrailingSttEcho(trimmed, now));
      patch = shouldSkip
        ? { isUserSpeaking: false }
        : this.buildActiveFinalizeTurnPatch(trimmed, isExploring, now);
    } else if (this.body?.isUserSpeaking || (this.body?.pendingBrainQueue?.length ?? 0) > 0) {
      patch = this.buildEmptyFinalizeTurnPatch();
    }
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
    return shouldSkip;
  }

  private buildEmptyFinalizeTurnPatch(): Partial<PrefrontalBody> {
    const queued = this.body?.pendingBrainQueue ?? [];
    let patch: Partial<PrefrontalBody> = { isUserSpeaking: false };
    if (queued.length > 0 && !this.isBusy()) {
      const thoughtPrompt = this.buildReactionPrompt(queued, false);
      patch = {
        isUserSpeaking: false,
        pendingBrainQueue: [],
        status: 'thinking',
        activeExpectIntent: false,
        thoughtPrompt,
        pendingThinkPromptPayload: {
          prompt: thoughtPrompt,
          expectIntent: false,
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  private resolveNextTaskAimDescription(
    rawBrainAim: unknown,
    shouldWakeBrain: boolean,
    stagedTurn: Record<string, unknown> | null | undefined,
  ): string {
    const trimmedAim = typeof rawBrainAim === 'string' ? rawBrainAim.trim() : '';
    const stagedMessage =
      typeof stagedTurn?.userMessage === 'string' ? stagedTurn.userMessage.trim() : '';
    let description = '';
    if (trimmedAim.length > 0) {
      description = trimmedAim;
    } else if (shouldWakeBrain && !this.body?.activeTaskAim && stagedMessage.length > 0) {
      description = stagedMessage;
    }
    return description;
  }

  private buildTaskAimRecord(description: string, now: number): PrefrontalTaskAim {
    const pageTitle = this.body?.activePageTitle?.trim();
    return {
      description,
      ...(pageTitle ? { context: pageTitle } : {}),
      limits: PREFRONTAL_DEFAULT_TASK_LIMITS,
      updatedAt: now,
    };
  }

  private buildActiveTaskAimPatch(
    rawBrainAim: unknown,
    shouldWakeBrain: boolean,
    stagedTurn: Record<string, unknown> | null | undefined,
    now: number,
  ): Partial<PrefrontalBody> {
    let patch: Partial<PrefrontalBody> = {};
    const nextDescription = this.resolveNextTaskAimDescription(
      rawBrainAim,
      shouldWakeBrain,
      stagedTurn,
    );
    if (rawBrainAim === null) {
      patch = { activeTaskAim: null };
    } else if (nextDescription.length > 0) {
      const nextAim = this.buildTaskAimRecord(nextDescription, now);
      patch = { activeTaskAim: nextAim };
    }
    return patch;
  }

  private buildStagedBrainTurnWakePatch(params: {
    stagedTurn: Record<string, unknown> | null | undefined;
    shouldWakeBrain: boolean;
    currentTurnSpeech: string;
    reasoning: boolean;
    taskAim: PrefrontalTaskAim | null;
    now: number;
  }): Partial<PrefrontalBody> {
    let patch: Partial<PrefrontalBody> = { stagedBrainTurnPayload: null };
    if (params.shouldWakeBrain && params.stagedTurn) {
      const nextCount = (this.body?.brainPendingCount ?? 0) + 1;
      const aimFields = params.taskAim
        ? {
            aim: params.taskAim,
            limits: params.taskAim.limits ?? PREFRONTAL_DEFAULT_TASK_LIMITS,
          }
        : {};
      patch = {
        stagedBrainTurnPayload: null,
        pendingBrainTurnPayload: {
          ...params.stagedTurn,
          turnId: `turn_${params.now}_${nextCount}`,
          ...(params.currentTurnSpeech ? { assistantSpeech: params.currentTurnSpeech } : {}),
          ...aimFields,
          reasoning: params.reasoning,
        },
        brainPendingCount: nextCount,
      };
    }
    return patch;
  }

  private buildActiveFinalizeTurnPatch(
    trimmed: string,
    isExploring: boolean,
    now: number,
  ): Partial<PrefrontalBody> {
    const queuedBrainContent = this.formatQueuedContent(this.body?.pendingBrainQueue ?? []);
    const explorePatch: Partial<PrefrontalBody> = isExploring
      ? {
          ...this.buildRecordedTurnPatch('user', trimmed),
          stagedBrainTurnPayload: this.buildStagedBrainTurnPayload(trimmed, now),
          lastFinalizedUserText: trimmed,
          lastFinalizedUserAt: now,
        }
      : {};
    return {
      status: 'thinking',
      isUserSpeaking: false,
      interrupted: false,
      activeExpectIntent: isExploring,
      pendingBrainQueue: [],
      ...(queuedBrainContent
        ? {
            pendingAppendPayload: { content: queuedBrainContent, role: 'user' as const },
          }
        : {}),
      thoughtPrompt: trimmed,
      ...explorePatch,
    };
  }

  private buildDiscreteThinkPatch(
    promptText: string,
    priorSpoken?: string,
    expectIntent?: boolean,
  ): Partial<PrefrontalBody> {
    const resolvedExpectIntent =
      typeof expectIntent === 'boolean' ? expectIntent : Boolean(this.body?.isExploring);
    return {
      status: 'thinking',
      activeExpectIntent: resolvedExpectIntent,
      pendingPriorSpokenText: undefined,
      thoughtPriorSpokenText: priorSpoken || undefined,
      thoughtPrompt: promptText,
      pendingThinkPromptPayload: {
        prompt: promptText,
        ...(priorSpoken ? { priorSpoken } : {}),
        expectIntent: resolvedExpectIntent,
        timestamp: Date.now(),
      },
    };
  }

  private resolveLiveNavigationPage(session?: unknown): {
    hasOpenWebPage: boolean;
    isCurrentTabVisible: boolean;
    openTabsCount: number;
    activePageTitle?: string;
    backgroundPageTitle?: string;
  } {
    const nav = session as
      | {
          currentTabId?: number | null;
          currentTitle?: string | null;
          isCurrentTabVisible?: boolean;
          openTabs?: Array<{ title?: string; url?: string }>;
        }
      | undefined;
    const openTabs = Array.isArray(nav?.openTabs) ? nav.openTabs : [];
    const openTabsCount = openTabs.length;
    const hasLiveCurrent = typeof nav?.currentTabId === 'number' && nav.currentTabId > 0;
    const isCurrentTabVisible =
      hasLiveCurrent &&
      (nav?.isCurrentTabVisible === undefined ? true : Boolean(nav.isCurrentTabVisible));
    const activePageTitle = isCurrentTabVisible
      ? nav?.currentTitle?.trim() || undefined
      : undefined;
    const backgroundPageTitle =
      !isCurrentTabVisible && openTabsCount > 0
        ? openTabs[0]?.title?.trim() || nav?.currentTitle?.trim() || undefined
        : undefined;
    return {
      hasOpenWebPage: isCurrentTabVisible,
      isCurrentTabVisible,
      openTabsCount,
      activePageTitle,
      backgroundPageTitle,
    };
  }

  private sanitizeUserName(raw?: string): string | undefined {
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    const isValid = Boolean(trimmed.length > 0 && /\p{L}/u.test(trimmed));
    return isValid ? trimmed : undefined;
  }

  private buildLastSessionGapContext(
    now: number,
    currentDateTime: string,
  ): Record<string, unknown> {
    let gap: Record<string, unknown> = {};
    const lastAt = this.body?.lastSessionAt;
    if (typeof lastAt === 'number' && lastAt > 0 && lastAt <= now) {
      const lastSessionDateTime = this.formatLocalIsoDateTime(lastAt);
      const rawDiffMinutes = (now - lastAt) / 60000;
      const roundedMinutes = Math.round(rawDiffMinutes);
      const elapsedMinutesSinceLastSession = Math.max(0, roundedMinutes);
      const isSameCalendarDay = lastSessionDateTime.slice(0, 10) === currentDateTime.slice(0, 10);
      gap = {
        lastSessionDateTime,
        elapsedMinutesSinceLastSession,
        isSameCalendarDay,
      };
    }
    return gap;
  }

  private buildPipOpenedExplorePatch(lang: string): Partial<PrefrontalBody> {
    const now = Date.now();
    const livePage = this.resolveLiveNavigationPage(this.body?.navigationSession);
    const nextSession: ConversationSession = {
      id: `session_${now}`,
      status: 'active',
      timestamp: now,
      dialogs: [],
    };
    const priorSetupSpeech =
      this.body?.pendingPriorSpokenText?.trim() ||
      this.body?.lastAssistantSpeech?.trim() ||
      '';
    const justCompletedSetup = Boolean(
      !this.body?.hasInitializedExploreSession &&
        !this.body?.lastSessionAt &&
        priorSetupSpeech.length > 0,
    );
    const turnCtx = this.buildCurrentTurnContext(true, justCompletedSetup, false);
    const openPrompt = `${turnCtx}\n##\n<directive>\n${PIP_OPEN_GREETING_DIRECTIVE}\n</directive>`;
    const systemInstruction = this.resolveSystemInstruction(lang, true, true);
    return {
      isExploring: true,
      isPipClosed: false,
      isMuted: false,
      hasIntroduced: true,
      hasInitializedExploreSession: true,
      hasNavigated: livePage.hasOpenWebPage,
      activePageTitle: livePage.activePageTitle,
      stagedBrainTurnPayload: null,
      pendingBrainQueue: [],
      pendingBargeInAppendContent: null,
      pendingQuotaRotation: null,
      pendingQuotaRotationOverflow: false,
      pendingNavigationInference: false,
      pendingNavigationSyncReason: null,
      lastAppendedNavigationSignature: null,
      systemInstruction,
      initialPrompts: [],
      configuredPolicy: LlmRoutingPolicy.REMOTE_FIRST,
      configuredIntent: LlmIntent.CONVERSATIONAL,
      sessionSummary: undefined,
      pendingSummaryInject: false,
      pendingSeedPrompts: undefined,
      assistantSession: nextSession,
      conversationTurns: [],
      sessionRecreateMode: 'reset',
      pendingLlmSessionPayload: {
        policy: LlmRoutingPolicy.REMOTE_FIRST,
        recreateMode: 'reset',
        timestamp: now,
      },
      status: 'thinking',
      activeExpectIntent: false,
      speechText: undefined,
      pendingPriorSpokenText: undefined,
      thoughtPriorSpokenText: undefined,
      pendingThinkAfterSession: {
        prompt: openPrompt,
        ...(justCompletedSetup ? { priorSpoken: priorSetupSpeech } : {}),
        expectIntent: false,
      },
    };
  }

  private buildPipClosedPatch(lang: string): Partial<PrefrontalBody> {
    const now = Date.now();
    const closedSession = this.resolveUpdatedSession({ status: 'active' });
    const systemInstruction = this.resolveSystemInstruction(
      lang,
      false,
      Boolean(this.body?.hasIntroduced),
    );
    return {
      isExploring: false,
      isPipClosed: true,
      isMuted: false,
      interrupted: false,
      isUserSpeaking: false,
      activeExpectIntent: false,
      lastSessionAt: now,
      assistantSession: closedSession,
      status: 'waiting',
      speechText: undefined,
      pendingSpeakPayload: null,
      systemInstruction,
      initialPrompts: [],
      configuredPolicy: LlmRoutingPolicy.LOCAL_FIRST,
      configuredIntent: LlmIntent.CONVERSATIONAL,
      pendingLlmControlCommand: {
        signal: LlmSignalType.CONFIGURE,
        payload: {
          policy: LlmRoutingPolicy.LOCAL_FIRST,
          intent: LlmIntent.CONVERSATIONAL,
          language: lang,
        },
      },
      sessionRequested: true,
      sessionRecreateMode: 'reset',
      pendingSeedPrompts: undefined,
      pendingLlmSessionPayload: {
        policy: LlmRoutingPolicy.LOCAL_FIRST,
        recreateMode: 'reset',
        timestamp: now,
      },
      stagedBrainTurnPayload: null,
      activeTaskAim: null,
      pausedFlowGoal: null,
      pendingBrainQueue: [],
      pendingBargeInAppendContent: null,
      pendingNavigationInference: false,
      pendingNavigationSyncReason: null,
      pendingQuotaRotation: null,
      pendingQuotaRotationOverflow: false,
      pendingSessionMemoryCommand: {
        signal: SessionMemorySignalType.RESET_ROTATION,
        payload: {},
      },
      pendingPriorSpokenText: undefined,
      pendingThinkAfterSession: null,
    };
  }

  private buildPostSpeechBrainQueuePatch(
    queuedBrainItems: PendingBrainReactionItem[],
    shouldClearStaleNavSync: boolean,
  ): { status: 'thinking' | 'listening'; patch: Partial<PrefrontalBody> } {
    const clearNavPatch = shouldClearStaleNavSync
      ? this.buildClearNavSyncPatch('drained-with-brain-queue')
      : {};
    const thoughtPrompt = this.buildReactionPrompt(queuedBrainItems, true);
    return {
      status: 'thinking',
      patch: {
        pendingBrainQueue: [],
        ...clearNavPatch,
        activeExpectIntent: false,
        thoughtPrompt,
        pendingThinkPromptPayload: {
          prompt: thoughtPrompt,
          expectIntent: false,
          timestamp: Date.now(),
        },
      },
    };
  }

  private buildPostSpeechContinuationPatch(
    canDrain: boolean,
  ): { status: 'speaking' | 'thinking' | 'listening' | 'waiting'; patch: Partial<PrefrontalBody> } {
    const queuedBrainItems = this.body?.pendingBrainQueue ?? [];
    const pendingRotation = this.body?.pendingQuotaRotation;
    let continuation: {
      status: 'speaking' | 'thinking' | 'listening' | 'waiting';
      patch: Partial<PrefrontalBody>;
    };
    if (!canDrain) {
      continuation = { status: this.isInactive() ? 'waiting' : 'listening', patch: {} };
    } else if (queuedBrainItems.length > 0) {
      continuation = this.buildPostSpeechBrainQueuePatch(
        queuedBrainItems,
        Boolean(this.body?.pendingNavigationInference),
      );
    } else {
      continuation = this.buildPostSpeechNavOrRotationPatch(pendingRotation);
    }
    return continuation;
  }

  private buildPostSpeechNavOrRotationPatch(
    pendingRotation: SessionMemoryRotationReadyResult | null | undefined,
  ): { status: 'thinking' | 'listening'; patch: Partial<PrefrontalBody> } {
    let result: { status: 'thinking' | 'listening'; patch: Partial<PrefrontalBody> };
    if (this.body?.pendingNavigationInference) {
      const turnCtx = this.buildCurrentTurnContext();
      const prompt = `${turnCtx}\n##\n<directive>\n${POST_SPEECH_NAVIGATION_DIRECTIVE}\n</directive>`;
      const clearNavPatch = this.buildClearNavSyncPatch('drained-after-speech');
      result = {
        status: 'thinking',
        patch: {
          ...clearNavPatch,
          activeExpectIntent: false,
          thoughtPrompt: prompt,
          pendingThinkPromptPayload: {
            prompt,
            expectIntent: false,
            timestamp: Date.now(),
          },
        },
      };
    } else if (pendingRotation) {
      const rotationPatch = this.buildApplyQuotaRotationPatch(pendingRotation);
      result = { status: 'listening', patch: rotationPatch };
    } else {
      result = { status: 'listening', patch: {} };
    }
    return result;
  }

  private buildBrainReactionDeliveryPatch(params: {
    item: PendingBrainReactionItem;
    appendOnly: boolean;
    isBusy: boolean;
    basePatch?: Partial<PrefrontalBody>;
    nonSpeakingExtraPatch?: Partial<PrefrontalBody>;
    nonDirectSessionPatch?: Partial<PrefrontalBody>;
  }): Partial<PrefrontalBody> {
    const base = params.basePatch ?? {};
    const nonSpeaking = params.nonSpeakingExtraPatch ?? {};
    const nonDirect = params.nonDirectSessionPatch ?? {};
    const existingQueue = this.body?.pendingBrainQueue ?? [];
    let patch: Partial<PrefrontalBody>;
    if (params.appendOnly) {
      patch = {
        ...base,
        ...nonDirect,
        pendingAppendPayload: { content: params.item.content, role: 'user' as const },
      };
    } else if (params.isBusy) {
      const nextQueue = this.enqueueReaction(existingQueue, params.item);
      patch = { ...base, ...nonDirect, ...nonSpeaking, pendingBrainQueue: nextQueue };
    } else {
      const nextQueue = this.enqueueReaction(existingQueue, params.item);
      const thoughtPrompt = this.buildReactionPrompt(nextQueue, false);
      patch = {
        ...base,
        ...nonDirect,
        ...nonSpeaking,
        pendingBrainQueue: [],
        status: 'thinking',
        activeExpectIntent: false,
        thoughtPrompt,
        pendingThinkPromptPayload: {
          prompt: thoughtPrompt,
          expectIntent: false,
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  private buildCompletedReactionPatch(
    completed: BrainCompletedResult,
    summary: string,
    isPassivePerception: boolean,
    isPageSummary: boolean,
    nextPendingCount: number,
  ): Partial<PrefrontalBody> {
    const isReadAnalysis = isPassivePerception || Boolean(completed.isReadAnalysis);
    const pageTitle =
      typeof completed.result?.title === 'string'
        ? completed.result.title.trim()
        : (this.body?.activePageTitle ?? '');
    const meta = this.resolveBrainReactionItemMeta(completed, pageTitle, summary);
    const item: PendingBrainReactionItem = {
      kind: meta.kind,
      ...(meta.source ? { source: meta.source } : {}),
      content: meta.content,
      ...(pageTitle ? { pageTitle } : {}),
      timestamp: Date.now(),
    };
    const nextSession = isReadAnalysis
      ? this.resolveUpdatedSession({
          activeContext: {
            ...(pageTitle ? { pageTitle } : {}),
            pageFacts: summary.slice(0, 480),
          },
        })
      : undefined;
    const shouldCloseTaskAim = Boolean(
      completed.result?.goalStatus === 'achieved' && this.body?.activeTaskAim,
    );
    return this.buildBrainReactionDeliveryPatch({
      item,
      appendOnly: false,
      isBusy: this.isBusy() || Boolean(this.body?.isUserSpeaking),
      basePatch: {
        ...(!isPassivePerception ? { brainPendingCount: nextPendingCount } : {}),
        ...(isPassivePerception || completed.isNavigationAction ? { hasNavigated: true } : {}),
        ...(isPassivePerception && pageTitle ? { activePageTitle: pageTitle } : {}),
        ...(shouldCloseTaskAim ? { activeTaskAim: null } : {}),
      },
      ...(isPageSummary
        ? {
            nonSpeakingExtraPatch: {
              pendingNavigationInference: false,
              pendingNavigationSyncReason: null,
            },
          }
        : {}),
      ...(nextSession ? { nonDirectSessionPatch: { assistantSession: nextSession } } : {}),
    });
  }

  private buildBrainCompletedPatch(completed: BrainCompletedResult): Partial<PrefrontalBody> {
    const isPageSummary = completed.purpose === BRAIN_PAGE_LOAD_SUMMARY_PURPOSE;
    const isVisualEvent = completed.purpose === BRAIN_VISUAL_EVENT_PURPOSE;
    const isPassivePerception = isPageSummary || isVisualEvent;
    const isSkipped = Boolean(completed.result?.skipped);
    const currentPendingCount = this.body?.brainPendingCount ?? 0;
    const nextPendingCount = isPassivePerception
      ? currentPendingCount
      : Math.max(0, currentPendingCount - 1);
    const summary = completed.summary?.trim() ?? '';
    const hasContent = summary.length > 0;
    const shouldReactActive = Boolean(
      !isSkipped && hasContent && (!isPassivePerception || this.body?.isExploring),
    );
    const shouldReactSkippedAction = Boolean(
      isSkipped && !isPassivePerception && currentPendingCount > 0,
    );
    let patch: Partial<PrefrontalBody> = isPassivePerception
      ? {}
      : { brainPendingCount: nextPendingCount };
    if (isPageSummary) {
      patch = {
        ...patch,
        pendingNavigationInference: false,
        pendingNavigationSyncReason: null,
      };
    }

    if (shouldReactActive) {
      patch = this.buildCompletedReactionPatch(
        completed,
        summary,
        isPassivePerception,
        isPageSummary,
        nextPendingCount,
      );
    } else if (shouldReactSkippedAction) {
      const skippedSummary =
        summary || 'Action was skipped; check active context and respond naturally to the user.';
      patch = this.buildBrainReactionDeliveryPatch({
        item: {
          kind: 'tool_result',
          content: `[TOOL_EXECUTION_RESULT]:\n${skippedSummary}`,
          timestamp: Date.now(),
        },
        appendOnly: false,
        isBusy: this.isBusy() || Boolean(this.body?.isUserSpeaking),
        basePatch: {
          brainPendingCount: nextPendingCount,
          pendingNavigationInference: false,
          pendingNavigationSyncReason: null,
        },
      });
    }

    return patch;
  }

  private resolveBrainFailedPatch(
    failed: BrainFailedResult,
    nextPendingCount: number,
  ): Partial<PrefrontalBody> {
    const errorContent = `[TOOL_EXECUTION_ERROR]: (${failed.operation}) ${failed.message}`;
    const isSilent = Boolean(
      this.body?.isUserSpeaking || failed.purpose === BRAIN_PAGE_LOAD_SUMMARY_PURPOSE,
    );
    const patch = isSilent
      ? {
          brainPendingCount: nextPendingCount,
          pendingAppendPayload: { content: errorContent, role: 'user' as const },
        }
      : this.buildBrainReactionDeliveryPatch({
          item: {
            kind: 'tool_result',
            source: 'error',
            content: errorContent,
            timestamp: Date.now(),
          },
          appendOnly: false,
          isBusy: this.isBusy(),
          basePatch: { brainPendingCount: nextPendingCount },
        });
    return patch;
  }

  private buildNavigationReactionPatch(params: {
    session: NavigationSessionData;
    activePageTitle?: string | null;
  }): Partial<PrefrontalBody> {
    const isInactive = !this.body?.isExploring || this.isInactive();
    let patch: Partial<PrefrontalBody>;
    if (isInactive) {
      patch = {
        navigationSession: params.session,
        pendingNavigationInference: false,
        pendingNavigationSyncReason: null,
      };
    } else {
      const nextPageTitle =
        params.activePageTitle !== undefined
          ? (params.activePageTitle ?? undefined)
          : this.body?.activePageTitle;
      patch = {
        navigationSession: params.session,
        hasNavigated: true,
        activePageTitle: nextPageTitle,
        pendingNavigationInference: false,
        pendingNavigationSyncReason: null,
      };
    }
    return patch;
  }

  private buildQuotaRotateRequestPatch(payload: LlmQuotaResult): Partial<PrefrontalBody> {
    const prevContext = this.body?.assistantSession?.activeContext;
    const pageTitle = this.body?.activePageTitle?.trim() || prevContext?.pageTitle?.trim();
    const pageFacts = prevContext?.pageFacts?.trim();
    const openQuestion = this.body?.lastAssistantQuestion?.trim() || prevContext?.openQuestion?.trim();
    const activeContext: SessionActiveContext = {
      ...(pageTitle ? { pageTitle } : {}),
      ...(pageFacts ? { pageFacts } : {}),
      ...(openQuestion ? { openQuestion } : {}),
    };
    const goal = this.body?.assistantSession?.goal?.trim();
    const hasReqs = Boolean(this.body?.requirements && Object.keys(this.body.requirements).length > 0);
    return {
      pendingQuotaRotationOverflow: Boolean(payload.overflow),
      pendingSessionMemoryCommand: {
        signal: SessionMemorySignalType.ROTATE_QUOTA,
        payload: {
          ratio: payload.ratio,
          overflow: Boolean(payload.overflow),
          language: this.body?.listenLanguage ?? DEFAULT_PREFRONTAL_LANGUAGE,
          ...(goal ? { goal } : {}),
          ...(hasReqs ? { requirements: this.body?.requirements } : {}),
          ...(Object.keys(activeContext).length > 0 ? { activeContext } : {}),
          ...(this.body?.sessionSummary ? { priorSummary: this.body.sessionSummary } : {}),
          dialogs: this.getSessionDialogs(),
          timestamp: Date.now(),
        },
      },
    };
  }

  private buildApplyQuotaRotationPatch(
    result: SessionMemoryRotationReadyResult,
  ): Partial<PrefrontalBody> {
    const lastRetainedTs = result.retainedTurns[result.retainedTurns.length - 1]?.timestamp ?? 0;
    const newerTurns = this.getSessionDialogs().filter((turn) => turn.timestamp > lastRetainedTs);
    const mergedRetainedTurns = [...result.retainedTurns, ...newerTurns].slice(-6);
    const mergedSeeds = result.seedPrompts.map((seed) => ({ ...seed }));
    for (const turn of newerTurns) {
      this.appendSeedTurn(mergedSeeds, turn);
    }
    const nextReset = (this.body?.hearingTurnResetToken ?? 0) + 1;
    const nextSession = this.resolveUpdatedSession({
      summary: result.summary,
      dialogs: mergedRetainedTurns,
    });
    return {
      sessionSummary: result.summary,
      conversationTurns: mergedRetainedTurns,
      assistantSession: nextSession,
      pendingSummaryInject: false,
      pendingQuotaRotation: null,
      pendingQuotaRotationOverflow: false,
      pendingSeedPrompts: mergedSeeds,
      sessionRecreateMode: result.mode,
      hearingTurnResetToken: nextReset,
      pendingLlmSessionPayload: {
        policy: LlmRoutingPolicy.REMOTE_FIRST,
        recreateMode: result.mode,
        seedPrompts: mergedSeeds,
        timestamp: Date.now(),
      },
    };
  }

  private resolveLocalizedText(dictionary: Record<string, string>, language?: string): string {
    const langKey = (language ?? DEFAULT_PREFRONTAL_LANGUAGE).split('-')[0]?.toLowerCase() ?? 'es';
    return dictionary[langKey] ?? dictionary.es ?? '';
  }

  private resolveSystemInstruction(
    language?: string,
    isExploring: boolean = false,
    hasIntroduced: boolean = false,
  ): string {
    const langKey = (language ?? DEFAULT_PREFRONTAL_LANGUAGE).split('-')[0]?.toLowerCase() ?? 'es';
    const spokenLabel = SPOKEN_LANGUAGE_NAMES[langKey] ?? 'Spanish';
    const rulesLines = isExploring
      ? [
          'ASSISTANT_RULES:',
          `- persona: ${PREFRONTAL_EXPLORE_RULES.persona}`,
          `- language: ${PREFRONTAL_EXPLORE_RULES.language.replace('{LANGUAGE}', spokenLabel)}`,
          `- context: ${PREFRONTAL_EXPLORE_RULES.context}`,
          `- continuity: ${PREFRONTAL_EXPLORE_RULES.continuity}`,
          `- style: ${PREFRONTAL_EXPLORE_RULES.style}`,
          `- limits: ${PREFRONTAL_EXPLORE_RULES.limits}`,
        ]
      : [
          'ASSISTANT_RULES:',
          `- persona: ${PREFRONTAL_SETUP_RULES.persona}`,
          `- language: ${PREFRONTAL_SETUP_RULES.language.replace('{LANGUAGE}', spokenLabel)}`,
          `- limits: ${hasIntroduced ? PREFRONTAL_SETUP_RULES.limitsAfterIntro : PREFRONTAL_SETUP_RULES.limits}`,
        ];
    const schemaBlock = isExploring ? PREFRONTAL_TURN_SCHEMA_BLOCK : PREFRONTAL_SETUP_SCHEMA_BLOCK;
    return `${rulesLines.join('\n')}\n##\n${schemaBlock}`;
  }

  private mergeRequirements(
    existing: Record<string, unknown> | undefined,
    incoming: Record<string, unknown>,
  ): Record<string, unknown> {
    const merged: Record<string, unknown> = { ...(existing ?? {}) };
    for (const [key, value] of Object.entries(incoming)) {
      const isDefined =
        value !== undefined &&
        value !== null &&
        value !== '' &&
        (!Array.isArray(value) || value.length > 0);
      if (isDefined) {
        merged[key] = value;
      }
    }
    return merged;
  }

  private compactRequirements(
    requirements?: Record<string, unknown>,
  ): Record<string, unknown> | undefined {
    const source = requirements && typeof requirements === 'object' ? requirements : {};
    const scalarEntries = PREFRONTAL_REQUIREMENT_SCALAR_KEYS
      .filter((key) => source[key] !== undefined && source[key] !== null && source[key] !== '')
      .map((key) => [key, source[key]] as const);
    const listEntries = PREFRONTAL_REQUIREMENT_LIST_KEYS
      .filter((key) => Array.isArray(source[key]) && (source[key] as unknown[]).length > 0)
      .map((key) => [key, (source[key] as unknown[]).slice(0, 6)] as const);
    const compact = Object.fromEntries([...scalarEntries, ...listEntries]);
    return Object.keys(compact).length > 0 ? compact : undefined;
  }

  private formatPersonalityBlock(profile?: PrefrontalPersonalityProfile): string {
    const compact: Record<string, unknown> = {};
    if (profile?.overridePersonality) {
      compact.personality = profile.overridePersonality;
    }
    if (profile?.overrideTone) {
      compact.tone = profile.overrideTone;
    }
    if (profile?.overrideBehavior) {
      compact.behavior = profile.overrideBehavior;
    }
    if (profile?.activeDirectives && profile.activeDirectives.length > 0) {
      compact.directives = profile.activeDirectives;
    }
    return Object.keys(compact).length > 0
      ? `\n<personality_memory>\n${JSON.stringify(compact)}\n</personality_memory>`
      : '';
  }

  private formatLocalIsoDateTime(now: number): string {
    const d = new Date(now);
    const pad = (val: number) => String(val).padStart(2, '0');
    const yearNum = d.getFullYear();
    const monthNum = d.getMonth() + 1;
    const dayNum = d.getDate();
    const hourNum = d.getHours();
    const minNum = d.getMinutes();
    const secNum = d.getSeconds();
    const offsetMinutes = -d.getTimezoneOffset();
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const absOffset = Math.abs(offsetMinutes);
    const offHourNum = Math.floor(absOffset / 60);
    const offMinNum = absOffset % 60;
    const year = String(yearNum);
    const month = pad(monthNum);
    const day = pad(dayNum);
    const hours = pad(hourNum);
    const minutes = pad(minNum);
    const seconds = pad(secNum);
    const offHours = pad(offHourNum);
    const offMins = pad(offMinNum);
    return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${sign}${offHours}:${offMins}`;
  }

  private formatTurnContext(
    hasNavigated: boolean,
    requirements?: Record<string, unknown>,
    activePageTitle?: string,
    userName?: string,
    includeLastSessionGap = false,
    justCompletedSetup = false,
    includeEpisodicMemory = true,
  ): string {
    const now = Date.now();
    const currentDateTime = this.formatLocalIsoDateTime(now);
    const navSession = this.body?.navigationSession;
    const livePage = this.resolveLiveNavigationPage(navSession);
    const effectiveHasOpenWebPage = navSession ? livePage.hasOpenWebPage : hasNavigated;
    const effectiveIsCurrentTabVisible = navSession
      ? livePage.isCurrentTabVisible
      : hasNavigated;
    const requirementsSaved = this.compactRequirements(requirements);
    const resolvedTitle = navSession ? livePage.activePageTitle : activePageTitle;
    const trimmedTitle = effectiveIsCurrentTabVisible ? resolvedTitle?.trim() ?? '' : '';
    const backgroundPageTitle = !effectiveIsCurrentTabVisible
      ? livePage.backgroundPageTitle?.trim() ?? ''
      : '';
    const trimmedName = this.sanitizeUserName(userName) ?? '';
    const trimmedPausedGoal = this.body?.pausedFlowGoal?.trim() ?? '';
    const gapContext = includeLastSessionGap
      ? this.buildLastSessionGapContext(now, currentDateTime)
      : {};
    const activeTaskAim = this.body?.activeTaskAim;
    const state = {
      dateNow: now,
      currentDateTime,
      ...gapContext,
      ...(justCompletedSetup ? { justCompletedSetup: true } : {}),
      hasOpenWebPage: effectiveHasOpenWebPage,
      isCurrentTabVisible: effectiveIsCurrentTabVisible,
      openTabsCount: livePage.openTabsCount,
      hasNavigated: effectiveHasOpenWebPage,
      ...(trimmedName ? { userName: trimmedName } : {}),
      ...(requirementsSaved ? { requirementsSaved } : {}),
      ...(trimmedTitle ? { activePageTitle: trimmedTitle } : {}),
      ...(backgroundPageTitle ? { backgroundPageTitle } : {}),
      ...(activeTaskAim ? { activeTaskAim } : {}),
      ...(trimmedPausedGoal ? { pausedFlowGoal: trimmedPausedGoal } : {}),
    };
    const personalityBlock = this.formatPersonalityBlock(this.body?.personalityProfile);
    const learned = (this.body?.learnedMemory ?? '').trim();
    const learnedBlock = learned ? `\n<learned_memory>\n${learned}\n</learned_memory>` : '';
    const episodic = includeEpisodicMemory ? (this.body?.episodicMemory ?? '').trim() : '';
    const episodicBlock = episodic ? `\n<episodic_memory>\n${episodic}\n</episodic_memory>` : '';
    return `<context>\n${JSON.stringify(state)}\n</context>${personalityBlock}${learnedBlock}${episodicBlock}`;
  }

  private normalizeEchoText(text: string): string {
    return text
      .toLowerCase()
      .replace(/[¿?¡!.,;:]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private isTrailingSttEcho(trimmed: string, now: number): boolean {
    const elapsedMs = now - (this.body?.lastFinalizedUserAt ?? 0);
    const normPrev = this.normalizeEchoText(this.body?.lastFinalizedUserText ?? '');
    const normCurr = this.normalizeEchoText(trimmed);
    const isThinkingWithPrior =
      this.body?.status === 'thinking' && Boolean(normPrev && normCurr);
    const isBidirectionalOverlap =
      normCurr === normPrev ||
      (normCurr.length >= 6 && normPrev.includes(normCurr)) ||
      (normPrev.length >= 6 && normCurr.includes(normPrev));
    const isOverlapEcho =
      elapsedMs <= TRAILING_STT_ECHO_WINDOW_MS && isBidirectionalOverlap;
    const currWordCount = normCurr ? normCurr.split(' ').length : 0;
    const isShortTrailingFragment =
      elapsedMs <= TRAILING_STT_SHORT_FRAGMENT_WINDOW_MS &&
      currWordCount > 0 &&
      currWordCount <= TRAILING_STT_SHORT_FRAGMENT_MAX_WORDS;
    return Boolean(isThinkingWithPrior && (isOverlapEcho || isShortTrailingFragment));
  }

  private enqueueReaction(
    existing: PendingBrainReactionItem[],
    item: PendingBrainReactionItem,
  ): PendingBrainReactionItem[] {
    const filtered =
      item.kind === 'page_loaded_summary' || item.kind === 'visual_event'
        ? existing.filter((entry) => entry.kind !== item.kind)
        : existing.filter((entry) => entry.content !== item.content);
    return [...filtered, item];
  }

  private formatQueuedContent(items: PendingBrainReactionItem[]): string {
    return items
      .map((entry) => entry.content.trim())
      .filter((content) => content.length > 0)
      .join('\n##\n');
  }

  private resolveBrainReactionItemMeta(
    completed: BrainCompletedResult,
    pageTitle: string,
    summary: string,
  ): {
    kind: PendingBrainReactionItem['kind'];
    source?: PendingBrainReactionItem['source'];
    content: string;
  } {
    let meta: {
      kind: PendingBrainReactionItem['kind'];
      source?: PendingBrainReactionItem['source'];
      content: string;
    };
    switch (completed.purpose) {
      case BRAIN_VISUAL_EVENT_PURPOSE:
        meta = {
          kind: 'visual_event',
          source: 'visual_event',
          content: this.formatVisualEventBlock(pageTitle, completed.result, summary),
        };
        break;
      case BRAIN_PAGE_LOAD_SUMMARY_PURPOSE:
        meta = {
          kind: 'page_loaded_summary',
          source: 'page_load',
          content: this.formatPageSummaryBlock(pageTitle, summary),
        };
        break;
      case BRAIN_REASONING_PURPOSE:
        meta = {
          kind: 'reasoning_analysis',
          content: `[TOOL_EXECUTION_SUCCESS]:\n${summary}`,
        };
        break;
      default:
        meta = {
          kind: 'tool_result',
          content: `[TOOL_EXECUTION_SUCCESS]:\n${summary}`,
        };
        break;
    }
    return meta;
  }

  private resolveReactionVariant(
    hasToolError: boolean,
    hasVisualEvent: boolean,
    hasPageSummary: boolean,
  ): keyof typeof PREFRONTAL_REACTION_DIRECTIVES {
    let variant: keyof typeof PREFRONTAL_REACTION_DIRECTIVES = 'tool';
    if (hasPageSummary) {
      variant = 'page_load';
    }
    if (hasVisualEvent) {
      variant = 'visual_event';
    }
    if (hasToolError) {
      variant = 'error';
    }
    return variant;
  }

  private buildReactionPrompt(
    items: PendingBrainReactionItem[],
    isPostSpeechContinuation: boolean,
  ): string {
    const blocks = this.formatQueuedContent(items);
    const hasVisualEvent = items.some((entry) => entry.kind === 'visual_event');
    const hasPageSummary = items.some((entry) => entry.kind === 'page_loaded_summary');
    const hasToolError = items.some(
      (entry) => entry.source === 'error' || entry.content.startsWith('[TOOL_EXECUTION_ERROR]'),
    );
    const variant = this.resolveReactionVariant(hasToolError, hasVisualEvent, hasPageSummary);
    const baseDirective = PREFRONTAL_REACTION_DIRECTIVES[variant];
    const continuationPrefix = isPostSpeechContinuation
      ? 'Connect smoothly from what you just said without repeating it. '
      : '';
    const directive =
      variant === 'error'
        ? baseDirective
        : `${continuationPrefix}${baseDirective} ${PREFRONTAL_REACTION_GROUND_RULE}`;
    const latestPageTitle = [...items].reverse().find((entry) => Boolean(entry.pageTitle))?.pageTitle;
    const ctx = this.formatTurnContext(
      Boolean(this.body?.hasNavigated),
      this.body?.requirements,
      latestPageTitle ?? this.body?.activePageTitle,
      this.body?.userName,
    );
    return `${ctx}\n##\n${blocks}\n##\n<directive>\n${directive}\n</directive>`;
  }

  private formatPageSummaryBlock(pageTitle: string, facts: string): string {
    const lines = [
      '[PAGE_LOADED_SUMMARY]',
      ...(pageTitle ? [`Page: ${pageTitle}`] : []),
      `Facts: ${facts}`,
    ];
    return lines.join('\n');
  }

  private formatVisualEventBlock(
    pageTitle: string,
    result: Record<string, unknown>,
    summary: string,
  ): string {
    const eventType = typeof result.eventType === 'string' ? result.eventType : 'event';
    const origin = typeof result.origin === 'string' ? result.origin : 'user';
    const targetDescription =
      typeof result.targetDescription === 'string' ? result.targetDescription.trim() : '';
    const goalText = typeof result.goal === 'string' ? result.goal.trim() : '';
    const goalStatus = typeof result.goalStatus === 'string' ? result.goalStatus.trim() : '';
    const targetSchema =
      result.target && typeof result.target === 'object' ? JSON.stringify(result.target) : '';
    const lines = [
      '[VISUAL_EVENT_CONTEXT]',
      ...(pageTitle ? [`Page: ${pageTitle}`] : []),
      ...(goalText ? [`Goal: ${goalText} (status: ${goalStatus || 'evaluated'})`] : []),
      `Event: ${eventType} (${origin})`,
      ...(targetSchema ? [`TriggeredTarget: ${targetSchema}`] : []),
      ...(targetDescription ? [`TargetVisual: ${targetDescription}`] : []),
      `VisualContext: ${summary}`,
    ];
    return lines.join('\n');
  }

  private appendSeedTurn(
    mergedSeeds: SessionMemoryRotationReadyResult['seedPrompts'],
    turn: SessionTurn,
  ): void {
    const clean = turn.text.trim();
    const last = mergedSeeds[mergedSeeds.length - 1];
    if (clean && last && last.role === turn.role) {
      last.content = `${last.content}\n${clean}`;
    } else if (clean) {
      mergedSeeds.push({ role: turn.role, content: clean });
    }
  }

  private createHearingLlmPrompt() {
    const transform = createHearingLlmPromptTransform({
      isExploring: () => Boolean(this.body?.isExploring),
      getResetToken: () => this.body?.hearingTurnResetToken ?? 0,
      formatStateContext: () => this.buildCurrentTurnContext(),
      buildExploreTurnDirectivePrompt: () => this.buildExploreTurnDirectivePrompt(),
      onFinalizeTurn: (fullUserText, exploring) => this.finalizeUserTurn(fullUserText, exploring),
      resolveResponseConstraint: () =>
        this.body?.isExploring
          ? PREFRONTAL_TURN_RESPONSE_JSON_SCHEMA
          : PREFRONTAL_SETUP_RESPONSE_JSON_SCHEMA,
      resolveContextualSystemInstruction: () =>
        this.resolveSystemInstruction(
          this.body?.listenLanguage,
          Boolean(this.body?.isExploring),
          Boolean(this.body?.hasIntroduced),
        ),
    });
    return transform;
  }

  @onDispositionEqual<boolean>('ready', true)
  private onStartupHydrateMemory(): void {
    this.pulse(SessionMemorySignalType.HYDRATE, {
      storageKey: ASSISTANT_SESSION_STORAGE_KEY,
      maxTurns: 4,
    });
  }

  @onDispositionEqual<boolean>('ready', true)
  private onStartupCheckLlmAvailability(): void {
    this.pulse(LlmSignalType.AVAILABLE, {});
  }

  @onDispositionChanged<ConversationSession>('assistantSession')
  private onSessionPersist(session?: ConversationSession): void {
    if (session?.id) {
      this.pulse(SessionMemorySignalType.PERSIST, {
        storageKey: ASSISTANT_SESSION_STORAGE_KEY,
        session,
      });
    }
  }

  @onDispositionPresent<PrefrontalSignalCommand>('pendingLlmControlCommand')
  private onLlmControlCommandPresent(cmd: PrefrontalSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<PrefrontalCreateSessionCommand>('pendingLlmSessionPayload')
  private onLlmSessionPayloadPresent(cmd: PrefrontalCreateSessionCommand): void {
    const seedPrompts = cmd.seedPrompts ?? this.body?.pendingSeedPrompts;
    this.pulse(LlmSignalType.CREATE_SESSION, {
      systemInstruction: this.body?.systemInstruction,
      initialPrompts: this.body?.initialPrompts ?? [],
      ...(seedPrompts ? { seedPrompts } : {}),
      language: this.body?.listenLanguage ?? DEFAULT_PREFRONTAL_LANGUAGE,
      policy: cmd.policy ?? this.body?.configuredPolicy ?? LlmRoutingPolicy.LOCAL_FIRST,
      intent: this.body?.configuredIntent ?? LlmIntent.CONVERSATIONAL,
      ...(cmd.recreateMode ? { recreateMode: cmd.recreateMode } : {}),
    });
  }

  @onDispositionPresent<{
    prompt: string;
    priorSpoken?: string;
    expectIntent?: boolean;
    timestamp: number;
  }>('pendingThinkPromptPayload')
  private onThinkPromptRequested(payload: {
    prompt: string;
    priorSpoken?: string;
    expectIntent?: boolean;
  }): void {
    const promptText = payload.prompt;
    if (promptText) {
      const expectIntent =
        typeof payload.expectIntent === 'boolean'
          ? payload.expectIntent
          : typeof this.body?.activeExpectIntent === 'boolean'
            ? this.body.activeExpectIntent
            : Boolean(this.body?.isExploring);
      const priorSpoken = (payload.priorSpoken ?? this.body?.thoughtPriorSpokenText ?? '').trim();
      const stream = new ReadableStream<{ isFinal: boolean; delta: string; prompt?: string }>({
        start(controller) {
          if (priorSpoken) {
            controller.enqueue({
              isFinal: false,
              delta: `[PRIOR_ASSISTANT_UTTERANCE]: ${priorSpoken}`,
            });
          }
          controller.enqueue({
            isFinal: true,
            delta: promptText,
            prompt: promptText,
          });
          controller.close();
        },
      });
      const constraint = this.body?.isExploring
        ? PREFRONTAL_TURN_RESPONSE_JSON_SCHEMA
        : PREFRONTAL_SETUP_RESPONSE_JSON_SCHEMA;
      const systemInstruction = this.resolveSystemInstruction(
        this.body?.listenLanguage,
        Boolean(this.body?.isExploring),
        Boolean(this.body?.hasIntroduced),
      );
      this.pulse(LlmSignalType.STREAM, {
        stream,
        intent: LlmIntent.CONVERSATIONAL,
        systemInstruction,
        initialPrompts: this.body?.initialPrompts ?? [],
        language: this.body?.listenLanguage ?? DEFAULT_PREFRONTAL_LANGUAGE,
        responseConstraint: constraint,
        omitResponseConstraintInput: true,
        expectIntent,
      });
    }
  }

  @onDispositionPresent<PrefrontalAppendPayload>('pendingAppendPayload')
  private onAppendPayloadPresent(payload: PrefrontalAppendPayload): void {
    if (payload.content) {
      this.pulse(LlmSignalType.APPEND, payload);
    }
  }

  @onDispositionPresent<{ stream: unknown; token: string }>('pendingLlmStream')
  private onUserStreamPresent(envelope: { stream: unknown; token: string }): void {
    const systemInstruction = this.resolveSystemInstruction(
      this.body?.listenLanguage,
      Boolean(this.body?.isExploring),
      Boolean(this.body?.hasIntroduced),
    );
    const constraint = this.body?.isExploring
      ? PREFRONTAL_TURN_RESPONSE_JSON_SCHEMA
      : PREFRONTAL_SETUP_RESPONSE_JSON_SCHEMA;
    this.pulse(LlmSignalType.STREAM, {
      stream: envelope.stream,
      intent: LlmIntent.CONVERSATIONAL,
      systemInstruction,
      initialPrompts: this.body?.initialPrompts ?? [],
      language: this.body?.listenLanguage ?? DEFAULT_PREFRONTAL_LANGUAGE,
      responseConstraint: constraint,
      omitResponseConstraintInput: true,
    });
  }

  @onDispositionPresent<PrefrontalSignalCommand>('pendingSessionMemoryCommand')
  private onSessionMemoryCommandPresent(cmd: PrefrontalSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<{ stream: unknown; token: string }>('pendingSpeechStream')
  private onSpeechStreamPresent(envelope: { stream: unknown; token: string }): void {
    this.pulse(SignalType.SPEECH_STREAM, { stream: envelope.stream, timestamp: Date.now() });
  }

  @onDispositionPresent<{ text: string; timestamp: number }>('pendingSpeakPayload')
  private onSpeakRequested(payload: { text: string; timestamp: number }): void {
    if (payload.text) {
      this.pulse(SignalType.SPEAK, { text: payload.text, timestamp: payload.timestamp });
    }
  }

  @onDispositionChanged<PrefrontalTaskAim | null>('activeTaskAim')
  private onActiveTaskAimChanged(
    current?: PrefrontalTaskAim | null,
    previous?: PrefrontalTaskAim | null,
  ): void {
    if (current !== undefined && !(current === null && previous == null)) {
      this.pulse(SignalType.AIM_UPDATED, {
        aim: current,
        timestamp: Date.now(),
      });
    }
  }

  @onDispositionPresent<BrainTurnPayload>('pendingBrainTurnPayload')
  private onBrainTurnRequested(payload: BrainTurnPayload): void {
    this.pulse(SignalType.BRAIN_TURN, payload);
  }

  @onDispositionPresent<unknown>('pendingBrainSetSyncPayload')
  private onBrainSetSyncRequested(payload: unknown): void {
    this.pulse(SignalType.BRAIN_SET_SYNC, payload);
  }

  @onDispositionPresent<PrefrontalPipModeResult>('pendingPipModePayload')
  private onPipModeRequested(payload: PrefrontalPipModeResult): void {
    this.pulse(SignalType.PIP_MODE, payload);
  }

  @onDispositionPresent<unknown>('availableResult')
  private onAvailableResultPresent(available: unknown): void {
    this.pulse(SignalType.AVAILABLE, available);
  }

  @onDispositionPresent<unknown>('progressResult')
  private onProgressResultPresent(progress: unknown): void {
    this.pulse(SignalType.PROGRESS, progress);
  }

  @onDispositionPresent<{ timestamp: number }>('pendingReadyPayload')
  private onReadyPayloadPresent(payload: { timestamp: number }): void {
    this.pulse(SignalType.READY, {
      language: this.body?.listenLanguage ?? DEFAULT_PREFRONTAL_LANGUAGE,
      policy: this.body?.configuredPolicy ?? LlmRoutingPolicy.LOCAL_FIRST,
      timestamp: payload.timestamp,
    });
  }

  @onDispositionChanged<string>('status')
  private onStatusChanged(status?: string): void {
    if (status) {
      this.pulse(SignalType.STATUS_CHANGED, { status, timestamp: Date.now() });
    }
  }

  @onDispositionPresent<{ operation: string; message: string }>('lastError')
  private onLastErrorPresent(err: { operation: string; message: string }): void {
    this.pulse(SignalType.ERROR, {
      operation: err.operation,
      message: err.message,
      timestamp: Date.now(),
    });
  }
}
