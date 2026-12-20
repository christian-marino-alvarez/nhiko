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
  BRAIN_REASONING_PURPOSE,
  BRAIN_VISUAL_EVENT_PURPOSE,
} from '@nhiko/uca-brain/constants';
import { brainActionProgressResultSchema } from '@nhiko/uca-brain/schema';
import type {
  BrainActionPendingResult,
  BrainActionProgressResult,
  BrainActionWaitingResult,
  BrainCompletedResult,
  BrainFailedResult,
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
  LlmFieldsResult,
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
  DataType as StreamTransformerDataType,
  SignalType as StreamTransformerSignalType,
} from '@nhiko/capability-stream-transformer/constants';
import { OffscreenStreamTransformer } from '@nhiko/capability-stream-transformer/engine/offscreen';
import type {
  StreamTransformerCompletedResult,
  StreamTransformerGatedResult,
} from '@nhiko/capability-stream-transformer/types';
import {
  __ID__,
  ACTION_PROGRESS_COOLDOWN_MS,
  ACTION_PROGRESS_RECENT_SPEECH_SUPPRESS_MS,
  AIM,
  DataType,
  DEFAULT_THALAMUS_LANGUAGE,
  THALAMUS_DEFAULT_TASK_LIMITS,
  THALAMUS_MAX_OPAQUE_LIST_ITEMS,
  THALAMUS_OPAQUE_METADATA_KEYS,
  SignalType,
  SPOKEN_LANGUAGE_NAMES,
  TRAILING_STT_ECHO_WINDOW_MS,
  TRAILING_STT_SHORT_FRAGMENT_MAX_WORDS,
  TRAILING_STT_SHORT_FRAGMENT_WINDOW_MS,
} from '../constants.mjs';
import {
  ACTION_PROGRESS_DIRECTIVE,
  ACTION_WAITING_DIRECTIVE,
  BARGE_IN_INTERRUPTION_DIRECTIVE,
  EXPLORE_TURN_DIRECTIVE_WITH_NAV,
  EXPLORE_TURN_DIRECTIVE_WITHOUT_NAV,
  PIP_OPEN_GREETING_DIRECTIVE,
  THALAMUS_CONFIRMATION_BLOCKED_DIRECTIVE,
  THALAMUS_CONFIRMATION_REQUIRED_DIRECTIVE,
  THALAMUS_CONFIRMATION_RESOLVED_DIRECTIVE,
  THALAMUS_EXPLORE_RULES,
  THALAMUS_REACTION_DIRECTIVES,
  THALAMUS_REACTION_GROUND_RULE,
  THALAMUS_SETUP_RULES,
} from '../prompts.mjs';
import {
  thalamusConfirmationRequiredSchema,
  thalamusConfirmationResolvedSchema,
  thalamusSetupResponseSchema,
  thalamusTurnResponseSchema,
} from '../schema.mjs';
import type {
  ConversationSession,
  PendingBrainReactionItem,
  ThalamusAppendPayload,
  ThalamusBody,
  ThalamusCancelPayload,
  ThalamusConfigurePayload,
  ThalamusConfirmationDecision,
  ThalamusConfirmationRequired,
  ThalamusConfirmationResolved,
  ThalamusCreateSessionCommand,
  ThalamusLifecyclePayload,
  ThalamusPersonalityProfile,
  ThalamusPersonalitySyncedPayload,
  ThalamusPipModeResult,
  ThalamusPreparePayload,
  ThalamusRequirementsSyncedPayload,
  ThalamusSignalCommand,
  ThalamusSpeechEventPayload,
  ThalamusTaskAim,
  ThalamusThinkPayload,
  ThalamusUserStreamPayload,
} from '../types.mjs';
import { createHearingLlmPromptTransform } from './transforms/index.mjs';

const { $schema: _setupIgnored, ...THALAMUS_SETUP_RESPONSE_JSON_SCHEMA } = z.toJSONSchema(
  thalamusSetupResponseSchema,
) as Record<string, unknown>;
const { $schema: _turnIgnored, ...THALAMUS_TURN_RESPONSE_JSON_SCHEMA } = z.toJSONSchema(
  thalamusTurnResponseSchema,
) as Record<string, unknown>;
const THALAMUS_SETUP_SCHEMA_BLOCK = formatZodSchemaDescriptionsForPrompt(
  thalamusSetupResponseSchema,
  'RESPONSE_SCHEMA',
);
const THALAMUS_TURN_SCHEMA_BLOCK = formatZodSchemaDescriptionsForPrompt(
  thalamusTurnResponseSchema,
  'RESPONSE_SCHEMA',
);

let userStreamSequence = 0;

export class OffscreenThalamusUca extends Uca<ThalamusBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM = AIM;

  static override disposition: Disposition<ThalamusBody> = {
    aim: {
      description: OffscreenThalamusUca.AIM,
      body: {} as ThalamusBody,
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
      SignalType.ACTION_WAITING,
      SignalType.ACTION_PROGRESS,
      SignalType.ACTION_PENDING,
      SignalType.CONFIRMATION_REQUIRED,
      SignalType.CONFIRMATION_RESOLVED,
      SignalType.PAGE_CHANGED,
      SignalType.NAVIGATION_SESSION_UPDATED,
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
      LlmSignalType.FIELDS,
      LlmSignalType.QUOTA,
      LlmSignalType.ERROR,
      StreamTransformerSignalType.GATED,
      StreamTransformerSignalType.COMPLETED,
      SessionMemorySignalType.HYDRATED,
      SessionMemorySignalType.ROTATION_READY,
      SessionMemorySignalType.ERROR,
    ],
    inputs: [
      { signal: SignalType.CONFIGURE, type: DataType.CONFIGURE_PAYLOAD, description: 'Configure System 1 LLM policy, language, and session', handler: OffscreenThalamusUca.prototype.handleConfigure },
      { signal: SignalType.CHECK_SUITABILITY, type: DataType.CHECK_SUITABILITY_PAYLOAD, description: 'Check LLM availability and suitability', handler: OffscreenThalamusUca.prototype.handleCheckSuitability },
      { signal: SignalType.DOWNLOAD, type: DataType.DOWNLOAD_PAYLOAD, description: 'Trigger local LLM download', handler: OffscreenThalamusUca.prototype.handleDownload },
      { signal: SignalType.PREPARE, type: DataType.PREPARE_PAYLOAD, description: 'Prepare conversational LLM session', handler: OffscreenThalamusUca.prototype.handlePrepare },
      { signal: SignalType.THINK, type: DataType.THINK_PAYLOAD, description: 'Run discrete conversational thought', handler: OffscreenThalamusUca.prototype.handleThink },
      { signal: SignalType.APPEND, type: DataType.APPEND_PAYLOAD, description: 'Append context to conversational LLM session', handler: OffscreenThalamusUca.prototype.handleAppend },
      { signal: SignalType.USER_STREAM, type: DataType.USER_STREAM_PAYLOAD, description: 'Stream live user speech deltas into System 1 LLM', handler: OffscreenThalamusUca.prototype.handleUserStream },
      { signal: SignalType.USER_SPEECH_START, type: DataType.USER_SPEECH_EVENT, description: 'Track user speech start', handler: OffscreenThalamusUca.prototype.handleUserSpeechStart },
      { signal: SignalType.USER_SPEECH_END, type: DataType.USER_SPEECH_EVENT, description: 'Track user speech end', handler: OffscreenThalamusUca.prototype.handleUserSpeechEnd },
      { signal: SignalType.SPEECH_STARTED, type: DataType.SPEECH_EVENT_PAYLOAD, description: 'Track physical TTS start', handler: OffscreenThalamusUca.prototype.handleSpeechStarted },
      { signal: SignalType.SPEECH_FINISHED, type: DataType.SPEECH_EVENT_PAYLOAD, description: 'Drain post-speech Brain queue and deferred quota rotation', handler: OffscreenThalamusUca.prototype.handleSpeechFinished },
      { signal: SignalType.SPEECH_STOPPED, type: DataType.SPEECH_EVENT_PAYLOAD, description: 'Clear interrupted state after Voice stop', handler: OffscreenThalamusUca.prototype.handleSpeechStopped },
      { signal: SignalType.SPEECH_ERROR, type: DataType.SPEECH_EVENT_PAYLOAD, description: 'Recover conversational status after Voice error', handler: OffscreenThalamusUca.prototype.handleSpeechError },
      { signal: SignalType.BRAIN_COMPLETED, type: DataType.BRAIN_COMPLETED_PAYLOAD, description: 'Process completed Brain action or page summary', handler: OffscreenThalamusUca.prototype.handleBrainCompleted },
      { signal: SignalType.BRAIN_FAILED, type: DataType.BRAIN_FAILED_PAYLOAD, description: 'Process failed Brain action for user explanation', handler: OffscreenThalamusUca.prototype.handleBrainFailed },
      { signal: SignalType.ACTION_WAITING, type: DataType.ACTION_WAITING_PAYLOAD, description: 'Generate anti-silence filler when Window 1 elapses empty before Window 2', handler: OffscreenThalamusUca.prototype.handleActionWaiting },
      { signal: SignalType.ACTION_PROGRESS, type: DataType.ACTION_PROGRESS_PAYLOAD, schema: brainActionProgressResultSchema, description: 'Narrate intermediate Brain progress when idle listening and outside cooldown', handler: OffscreenThalamusUca.prototype.handleActionProgress },
      { signal: SignalType.ACTION_PENDING, type: DataType.ACTION_PENDING_PAYLOAD, description: 'Notify user when unresolved Window 2 action moves to background pending', handler: OffscreenThalamusUca.prototype.handleActionPending },
      { signal: SignalType.CONFIRMATION_REQUIRED, type: DataType.CONFIRMATION_REQUIRED_PAYLOAD, schema: thalamusConfirmationRequiredSchema, description: 'Present and lock strict voice/PiP confirmation gate for a sensitive action', handler: OffscreenThalamusUca.prototype.handleConfirmationRequired },
      { signal: SignalType.CONFIRMATION_RESOLVED, type: DataType.CONFIRMATION_RESOLVED_PAYLOAD, schema: thalamusConfirmationResolvedSchema, description: 'Clear strict confirmation gate after approval, rejection, expiry, or cancellation', handler: OffscreenThalamusUca.prototype.handleConfirmationResolved },
      { signal: SignalType.PAGE_CHANGED, type: DataType.PAGE_CHANGED_PAYLOAD, description: 'Sync active page title and navigation update into session', handler: OffscreenThalamusUca.prototype.handlePageChanged },
      { signal: SignalType.NAVIGATION_SESSION_UPDATED, type: DataType.NAVIGATION_SESSION_PAYLOAD, description: 'Sync navigation session metadata', handler: OffscreenThalamusUca.prototype.handleNavigationSessionUpdated },
      { signal: SignalType.BRAIN_CANCELLED, type: DataType.BRAIN_CANCELLED_PAYLOAD, description: 'Record paused goal on Brain barge-in cancel', handler: OffscreenThalamusUca.prototype.handleBrainCancelled },
      { signal: SignalType.REQUIREMENTS_SYNCED, type: DataType.REQUIREMENTS_SYNCED_PAYLOAD, description: 'Merge persisted user requirements snapshot', handler: OffscreenThalamusUca.prototype.handleRequirementsSynced },
      { signal: SignalType.PERSONALITY_SYNCED, type: DataType.PERSONALITY_SYNCED_PAYLOAD, description: 'Cache synthesized Tier-1 personality profile from Hippocampus', handler: OffscreenThalamusUca.prototype.handlePersonalitySynced },
      { signal: SignalType.PIP_OPENED, type: DataType.LIFECYCLE_PAYLOAD, description: 'Transition to Explore REMOTE_FIRST cloud voice session', handler: OffscreenThalamusUca.prototype.handlePipOpened },
      { signal: SignalType.PIP_CLOSED, type: DataType.LIFECYCLE_PAYLOAD, description: 'Revert to LOCAL_FIRST and dormant waiting state on PiP close', handler: OffscreenThalamusUca.prototype.handlePipClosed },
      { signal: SignalType.MUTED, type: DataType.LIFECYCLE_PAYLOAD, description: 'Suspend conversational cognition while muted', handler: OffscreenThalamusUca.prototype.handleMuted },
      { signal: SignalType.UNMUTED, type: DataType.LIFECYCLE_PAYLOAD, description: 'Resume conversational cognition after unmute', handler: OffscreenThalamusUca.prototype.handleUnmuted },
      { signal: SignalType.CANCEL, type: DataType.CANCEL_PAYLOAD, description: 'Abort active System 1 LLM inference on barge-in', handler: OffscreenThalamusUca.prototype.handleCancel },
      { signal: LlmSignalType.STATUS, type: LlmDataType.STATUS_RESULT, description: 'React to System 1 LLM availability status', handler: OffscreenThalamusUca.prototype.handleLlmStatus },
      { signal: LlmSignalType.PROGRESS, type: LlmDataType.PROGRESS_RESULT, description: 'React to local LLM download progress', handler: OffscreenThalamusUca.prototype.handleLlmProgress },
      { signal: LlmSignalType.SESSION_CREATED, type: LlmDataType.SESSION_CREATED_RESULT, description: 'React to System 1 LLM session creation', handler: OffscreenThalamusUca.prototype.handleLlmSessionCreated },
      { signal: LlmSignalType.STREAMED, type: LlmDataType.STREAMED_RESULT, description: 'Receive System 1 LLM speech ReadableStream', handler: OffscreenThalamusUca.prototype.handleLlmStreamed },
      { signal: LlmSignalType.FIELDS, type: LlmDataType.FIELDS_RESULT, description: 'Receive parsed System 1 fields and dispatch Brain turn', handler: OffscreenThalamusUca.prototype.handleLlmFields },
      { signal: LlmSignalType.QUOTA, type: LlmDataType.QUOTA_RESULT, description: 'React to LLM context quota threshold', handler: OffscreenThalamusUca.prototype.handleLlmQuota },
      { signal: LlmSignalType.ERROR, type: LlmDataType.ERROR_RESULT, description: 'Recover from System 1 LLM errors', handler: OffscreenThalamusUca.prototype.handleLlmError },
      { signal: StreamTransformerSignalType.GATED, type: StreamTransformerDataType.GATED_RESULT, description: 'Forward gated speech stream for playback', handler: OffscreenThalamusUca.prototype.handleStreamGated },
      { signal: StreamTransformerSignalType.COMPLETED, type: StreamTransformerDataType.COMPLETED_RESULT, description: 'Record completed assistant turn from stream gate', handler: OffscreenThalamusUca.prototype.handleStreamCompleted },
      { signal: SessionMemorySignalType.HYDRATED, type: SessionMemoryDataType.HYDRATED_RESULT, description: 'Hydrate persisted ConversationSession', handler: OffscreenThalamusUca.prototype.handleSessionMemoryHydrated },
      { signal: SessionMemorySignalType.ROTATION_READY, type: SessionMemoryDataType.ROTATION_READY_RESULT, description: 'Apply or stage SessionMemory quota rotation', handler: OffscreenThalamusUca.prototype.handleSessionMemoryRotationReady },
      { signal: SessionMemorySignalType.ERROR, type: SessionMemoryDataType.ERROR_RESULT, description: 'Log SessionMemory errors', handler: OffscreenThalamusUca.prototype.handleSessionMemoryError },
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
      { signal: SignalType.AIM_UPDATED, type: DataType.AIM_UPDATED_RESULT, description: 'Emit updated or cleared activeTaskAim for Brain task tracking' },
      { signal: SignalType.CONFIRMATION_DECISION, type: DataType.CONFIRMATION_DECISION_RESULT, description: 'Emit strict 0-LLM verbatim voice confirmation decision' },
      { signal: SignalType.PIP_MODE, type: DataType.PIP_MODE_RESULT, description: 'Emit voice-driven PiP compact/expand intent' },
      { signal: SignalType.ERROR, type: DataType.ERROR_RESULT, description: 'Report System 1 error' },
      { signal: LlmSignalType.CONFIGURE, type: LlmDataType.CONFIGURE_PAYLOAD, description: 'Configure OffscreenLlmUca S1' },
      { signal: LlmSignalType.AVAILABLE, type: LlmDataType.AVAILABLE_PAYLOAD, description: 'Query OffscreenLlmUca S1 availability' },
      { signal: LlmSignalType.DOWNLOAD, type: LlmDataType.DOWNLOAD_PAYLOAD, description: 'Download local LLM model' },
      { signal: LlmSignalType.CREATE_SESSION, type: LlmDataType.CREATE_SESSION_PAYLOAD, description: 'Create or rotate OffscreenLlmUca S1 session' },
      { signal: LlmSignalType.STREAM, type: LlmDataType.STREAM_PAYLOAD, description: 'Stream conversational prompt or voice stream to OffscreenLlmUca S1' },
      { signal: LlmSignalType.APPEND, type: LlmDataType.APPEND_PAYLOAD, description: 'Append incremental context to OffscreenLlmUca S1' },
      { signal: LlmSignalType.CANCEL, type: LlmDataType.CANCEL_PAYLOAD, description: 'Cancel active OffscreenLlmUca S1 inference' },
      { signal: StreamTransformerSignalType.GATE, type: StreamTransformerDataType.GATE_PAYLOAD, description: 'Gate and buffer speech ReadableStream through OffscreenStreamTransformer' },
      { signal: StreamTransformerSignalType.DROP, type: StreamTransformerDataType.DROP_PAYLOAD, description: 'Drop active speech gate in OffscreenStreamTransformer' },
      { signal: SessionMemorySignalType.HYDRATE, type: SessionMemoryDataType.HYDRATE_PAYLOAD, description: 'Hydrate persisted ConversationSession' },
      { signal: SessionMemorySignalType.PERSIST, type: SessionMemoryDataType.PERSIST_PAYLOAD, description: 'Persist ConversationSession' },
      { signal: SessionMemorySignalType.ROTATE_QUOTA, type: SessionMemoryDataType.ROTATE_QUOTA_PAYLOAD, description: 'Request SessionMemory quota summarization' },
      { signal: SessionMemorySignalType.CONFIRM_ROTATED, type: SessionMemoryDataType.BODY, description: 'Confirm rotated LLM session creation' },
      { signal: SessionMemorySignalType.RESET_ROTATION, type: SessionMemoryDataType.BODY, description: 'Reset quota rotation lock on Explore close' },
    ],
  };

  public constructor(id: string = OffscreenThalamusUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
      this.addToCatalog(OffscreenSessionMemory, {
        source: `${this.id}:${OffscreenSessionMemory.__ID__}`,
      }),
      this.addToCatalog(OffscreenStreamTransformer, {
        source: `${this.id}:${OffscreenStreamTransformer.__ID__}`,
      }),
    ];
  }

  public override denervate(): void {
    super.denervate();
    for (const child of this.registry.values()) {
      child.denervate();
    }
  }

  protected override onReady(): void {
    super.onReady?.();
    this.updateDisposition({ ready: true });
  }

  private handleConfigure(signal: Signal): void {
    const payload = signal.value as ThalamusConfigurePayload | undefined;
    const lang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_THALAMUS_LANGUAGE;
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
    const availableStatus = 'available';
    const availableSignature = this.buildAvailableSignature(availableStatus, true, true);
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
      lastAvailableSignature: availableSignature,
      pendingLlmControlCommand: {
        signal: LlmSignalType.CONFIGURE,
        payload: { policy, intent, language: lang },
      },
      availableResult: {
        available: true,
        status: availableStatus,
        isLocalFeasible: true,
        timestamp: now,
      },
    });
  }

  private handleCheckSuitability(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      lastAvailableSignature: null,
      pendingLlmControlCommand: {
        signal: LlmSignalType.AVAILABLE,
        payload: {},
      },
    });
  }

  private handleDownload(signal: Signal): void {
    const payload = signal.value as { language?: string } | undefined;
    const lang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_THALAMUS_LANGUAGE;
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
    const payload = signal.value as ThalamusPreparePayload | undefined;
    const lang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_THALAMUS_LANGUAGE;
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
    const payload = signal.value as ThalamusThinkPayload | undefined;
    const promptText = payload?.prompt ?? '';
    const priorSpoken = payload?.priorSpoken ?? this.body?.pendingPriorSpokenText?.trim();
    const cleared = this.buildClearedPendingSlotsPatch();
    const patch = this.buildDiscreteThinkPatch(promptText, priorSpoken, payload?.emitFields);
    this.updateDisposition({ ...cleared, ...patch });
  }

  private handleAppend(signal: Signal): void {
    const payload = signal.value as ThalamusAppendPayload | undefined;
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
    const payload = signal.value as ThalamusUserStreamPayload | undefined;
    const rawStream = payload?.stream as ReadableStream<TranscriptDelta> | undefined;
    if (rawStream && !rawStream.locked) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const promptTransform = this.createHearingLlmPrompt();
      const llmStream = rawStream.pipeThrough(promptTransform);
      const token = `llm_${Date.now()}_${++userStreamSequence}`;
      this.updateDisposition({ ...cleared, pendingLlmStream: { stream: llmStream, token } });
    }
  }

  private handleUserSpeechStart(_signal: Signal): void {
    const isInactive = this.isInactive();
    if (!isInactive) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const now = Date.now();
      const shouldAbortReaction = this.isInterruptibleReactionInFlight();
      const reactionAbortPatch: Partial<ThalamusBody> = shouldAbortReaction
        ? {
            isAmbientNarrationInFlight: false,
            status: 'listening',
            pendingStreamGateCommand: {
              signal: StreamTransformerSignalType.DROP,
              payload: { reason: 'user-speech-started', timestamp: now },
            },
            pendingLlmControlCommand: {
              signal: LlmSignalType.CANCEL,
              payload: { reason: 'user-speech-started', timestamp: now },
            },
          }
        : {};
      this.updateDisposition({
        ...cleared,
        ...reactionAbortPatch,
        isUserSpeaking: true,
      });
    }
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
      isAmbientNarrationInFlight: false,
      hearingTurnResetToken: nextReset,
    });
  }

  private handleSpeechFinished(signal: Signal): void {
    const now = Date.now();
    const payload = signal.value as ThalamusSpeechEventPayload | undefined;
    const spokenText = payload?.text?.trim();
    const dialogs = this.getSessionDialogs();
    const lastTurn = dialogs[dialogs.length - 1];
    const spokenTurnPatch =
      this.body?.isExploring && spokenText && lastTurn?.role !== 'assistant'
        ? this.buildRecordedTurnPatch('assistant', spokenText)
        : {};
    const isInactive = this.isInactive();
    const canDrain = Boolean(
      this.body?.isExploring &&
        !isInactive &&
        !this.body?.interrupted &&
        !this.body?.isUserSpeaking,
    );
    const cleared = this.buildClearedPendingSlotsPatch();
    const continuation = this.buildPostSpeechContinuationPatch(canDrain);
    const savePriorSpoken = Boolean(!this.body?.isExploring && spokenText);
    const speechAtPatch = spokenText ? { lastAssistantSpeechAt: now } : {};
    this.updateDisposition({
      ...cleared,
      ...spokenTurnPatch,
      ...speechAtPatch,
      status: continuation.status,
      hasIntroduced: true,
      ...(savePriorSpoken
        ? { pendingPriorSpokenText: spokenText, lastAssistantSpeech: spokenText }
        : {}),
      interrupted: false,
      isAmbientNarrationInFlight: false,
      ...continuation.patch,
    });
  }

  private handleSpeechStopped(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      interrupted: false,
      isAmbientNarrationInFlight: false,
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
      isAmbientNarrationInFlight: false,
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

  private handleActionWaiting(signal: Signal): void {
    const waiting = signal.value as BrainActionWaitingResult | undefined;
    const isInactive = this.isInactive();
    const canSpeakWaiting = Boolean(
      waiting?.aim &&
        this.body?.isExploring &&
        !isInactive &&
        this.body?.status === 'listening' &&
        !this.body?.isUserSpeaking &&
        !this.body?.interrupted,
    );
    if (canSpeakWaiting && waiting) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch = this.buildActionWaitingPatch(waiting);
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleActionProgress(signal: Signal): void {
    const progress = signal.value as BrainActionProgressResult | undefined;
    const now = Date.now();
    const lastProgressAt = this.body?.lastActionProgressAt ?? 0;
    const lastSpeechAt = this.body?.lastAssistantSpeechAt ?? null;
    const isActiveExplore = Boolean(this.body?.isExploring) && !this.isInactive();
    const isIdleListening =
      this.body?.status === 'listening' &&
      !this.body?.isUserSpeaking &&
      !this.body?.interrupted &&
      !this.body?.activePendingConfirmation;
    const isOutsideCooldown = now - lastProgressAt >= ACTION_PROGRESS_COOLDOWN_MS;
    const isOutsideRecentSpeech =
      lastSpeechAt === null || now - lastSpeechAt >= ACTION_PROGRESS_RECENT_SPEECH_SUPPRESS_MS;
    if (
      progress?.observedSummary &&
      isActiveExplore &&
      isIdleListening &&
      isOutsideCooldown &&
      isOutsideRecentSpeech
    ) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch = this.buildActionProgressPatch(progress, now);
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleActionPending(signal: Signal): void {
    const pending = signal.value as BrainActionPendingResult | undefined;
    if (pending?.aim && this.body?.isExploring && !this.isInactive()) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch = this.buildActionPendingPatch(pending);
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleConfirmationRequired(signal: Signal): void {
    const parsed = thalamusConfirmationRequiredSchema.safeParse(signal.value);
    if (parsed.success) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch = this.buildConfirmationRequiredPatch(parsed.data);
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleConfirmationResolved(signal: Signal): void {
    const parsed = thalamusConfirmationResolvedSchema.safeParse(signal.value);
    const patch = parsed.success ? this.buildConfirmationResolvedPatch(parsed.data) : null;
    const hasTransient = this.hasPendingTransientSlots();
    if (patch || hasTransient) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const nextPatch = patch ? { ...cleared, ...patch } : cleared;
      this.updateDisposition(nextPatch);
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

  private handleBrainCancelled(signal: Signal): void {
    const payload = signal.value as { pausedGoal?: string; reason?: string } | undefined;
    const pausedGoal = typeof payload?.pausedGoal === 'string' ? payload.pausedGoal.trim() : '';
    const hasTransient = this.hasPendingTransientSlots();
    if (pausedGoal || hasTransient) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        ...(pausedGoal ? { pausedFlowGoal: pausedGoal } : {}),
      });
    }
  }

  private handleRequirementsSynced(signal: Signal): void {
    const payload = signal.value as ThalamusRequirementsSyncedPayload | undefined;
    if (payload) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const sanitizedUserName = this.sanitizeUserName(payload.userName);
      const reqPatch = this.resolveSyncedRequirementsPatch(payload.requirements);
      this.updateDisposition({
        ...cleared,
        ...(sanitizedUserName ? { userName: sanitizedUserName } : {}),
        ...reqPatch,
      });
    }
  }

  private handlePersonalitySynced(signal: Signal): void {
    const payload = signal.value as ThalamusPersonalitySyncedPayload | undefined;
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
    const payload = signal.value as ThalamusLifecyclePayload | undefined;
    const lang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_THALAMUS_LANGUAGE;
    if (!this.body?.isExploring) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch = this.buildPipOpenedExplorePatch(lang);
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handlePipClosed(signal: Signal): void {
    const payload = signal.value as ThalamusLifecyclePayload | undefined;
    const lang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_THALAMUS_LANGUAGE;
    const cleared = this.buildClearedPendingSlotsPatch();
    const patch = this.buildPipClosedPatch(lang);
    this.updateDisposition({ ...cleared, ...patch });
  }

  private handleMuted(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    const nextReset = (this.body?.hearingTurnResetToken ?? 0) + 1;
    const now = Date.now();
    this.updateDisposition({
      ...cleared,
      isMuted: true,
      status: 'waiting',
      interrupted: false,
      isUserSpeaking: false,
      isAmbientNarrationInFlight: false,
      stagedBrainTurnPayload: null,
      activeTaskAim: null,
      activePendingConfirmation: null,
      needsConfirmationAnnouncement: false,
      pausedFlowGoal: null,
      pendingBrainQueue: [],
      hearingTurnResetToken: nextReset,
      pendingStreamGateCommand: {
        signal: StreamTransformerSignalType.DROP,
        payload: { reason: 'muted', timestamp: now },
      },
      pendingLlmControlCommand: {
        signal: LlmSignalType.CANCEL,
        payload: { reason: 'assistant-muted', timestamp: now },
      },
    });
  }

  private handleUnmuted(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isMuted: false,
      status: 'listening',
    });
  }

  private handleCancel(signal: Signal): void {
    const payload = signal.value as ThalamusCancelPayload | undefined;
    const queuedBrainContent = this.formatQueuedContent(this.body?.pendingBrainQueue ?? []);
    const includeDirective = payload?.includeBargeInDirective !== false;
    const appendContent = includeDirective
      ? queuedBrainContent
        ? `${BARGE_IN_INTERRUPTION_DIRECTIVE}\n##\n${queuedBrainContent}`
        : BARGE_IN_INTERRUPTION_DIRECTIVE
      : undefined;
    const nextReset = (this.body?.hearingTurnResetToken ?? 0) + 1;
    const cleared = this.buildClearedPendingSlotsPatch();
    const now = Date.now();
    this.updateDisposition({
      ...cleared,
      status: 'listening',
      interrupted: true,
      isAmbientNarrationInFlight: false,
      pendingBrainQueue: [],
      stagedBrainTurnPayload: null,
      hearingTurnResetToken: nextReset,
      pendingStreamGateCommand: {
        signal: StreamTransformerSignalType.DROP,
        payload: { reason: 'cancelled', timestamp: now },
      },
      pendingLlmControlCommand: {
        signal: LlmSignalType.CANCEL,
        payload: {
          reason: payload?.reason ?? 'barge-in',
          ...(appendContent ? { appendAfterCancel: { content: appendContent, role: 'user' as const } } : {}),
          timestamp: now,
        },
      },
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
    const readyPatch: Partial<ThalamusBody> = shouldSetReady
      ? { status: 'ready', pendingReadyPayload: { timestamp: now } }
      : { pendingReadyPayload: null };
    let deferredPatch: Partial<ThalamusBody> = {};
    if (isReady && deferredThink) {
      const thinkPatch = this.buildDiscreteThinkPatch(
        deferredThink.prompt,
        deferredThink.priorSpoken,
        deferredThink.emitFields,
        deferredThink.historyContent,
      );
      deferredPatch = {
        pendingThinkAfterSession: null,
        ...thinkPatch,
      };
    }
    const resolvedStatus = payload?.status ?? 'unknown';
    const isLocalFeasible = payload?.suitability?.isLocalFeasible;
    const availablePatch = this.buildAvailableResultPatch(
      resolvedStatus,
      isAvailable,
      isLocalFeasible,
      now,
    );
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      ...availablePatch,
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
    let readyOrThinkPatch: Partial<ThalamusBody> = {};
    if (deferredThink) {
      const thinkPatch = this.buildDiscreteThinkPatch(
        deferredThink.prompt,
        deferredThink.priorSpoken,
        deferredThink.emitFields,
        deferredThink.historyContent,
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
    if (payload?.stream && !this.isInactive()) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const allowEmit = this.shouldEmitSpeechChunk();
      const nextPatch: Partial<ThalamusBody> = {
        ...cleared,
        pendingStreamGateCommand: {
          signal: StreamTransformerSignalType.GATE,
          payload: {
            stream: payload.stream,
            key: 'speech',
            allowEmit,
            timestamp: Date.now(),
          },
        },
      };
      this.updateDisposition(nextPatch);
    }
  }

  private handleStreamGated(signal: Signal): void {
    const payload = this.extractPayload<StreamTransformerGatedResult>(signal.value);
    if (payload?.stream && !this.isInactive()) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const nextPatch: Partial<ThalamusBody> = {
        ...cleared,
        pendingSpeechStream: { stream: payload.stream, streamId: payload.streamId },
      };
      this.updateDisposition(nextPatch);
    }
  }

  private handleStreamCompleted(signal: Signal): void {
    const payload = this.extractPayload<StreamTransformerCompletedResult>(signal.value);
    const completedText = payload?.text?.trim();
    if (completedText && !this.body?.interrupted && !this.isInactive()) {
      this.recordStreamedAssistantTurn(completedText);
    }
  }

  private handleLlmFields(signal: Signal): void {
    const payload = this.extractPayload<LlmFieldsResult>(signal.value);
    const parsedIntent = this.parseTurnIntentFields(payload);
    const currentTurnSpeech = parsedIntent.speech;
    const isInactive = this.isInactive();
    const shouldDispatch = Boolean(
      !this.body?.interrupted && this.body?.isExploring && !isInactive,
    );
    if (shouldDispatch) {
      const now = Date.now();
      const stagedTurn = this.body?.stagedBrainTurnPayload as Record<string, unknown> | null | undefined;
      const hasPendingConfirmation = Boolean(this.body?.activePendingConfirmation);
      const trimmedAim = typeof parsedIntent.brainAim === 'string' ? parsedIntent.brainAim.trim() : '';
      const hasExplicitAim = trimmedAim.length > 0;
      const shouldWakeBrain = Boolean(stagedTurn && hasExplicitAim && !hasPendingConfirmation);
      const aimPatch = this.buildActiveTaskAimPatch(parsedIntent.brainAim, now);
      const resolvedTaskAim =
        aimPatch.activeTaskAim === undefined ? this.body?.activeTaskAim : aimPatch.activeTaskAim;
      const stagedTurnPatch = this.buildStagedBrainTurnWakePatch({
        stagedTurn,
        shouldWakeBrain,
        currentTurnSpeech,
        taskAim: resolvedTaskAim ?? null,
        now,
      });
      const recoverEmpty = !currentTurnSpeech && this.body?.status === 'thinking';
      const resolvedPipMode = parsedIntent.pipMode;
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
    let patch: Partial<ThalamusBody> | null = null;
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
    const activeStatus = this.body?.status === 'speaking' ? 'speaking' : 'listening';
    const nextStatus = isActiveExplore ? activeStatus : 'waiting';
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isAmbientNarrationInFlight: false,
      status: nextStatus,
      sessionRequested: false,
      interrupted: false,
      stagedBrainTurnPayload: null,
      lastError: { operation, message },
    });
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

  private isInterruptibleReactionInFlight(): boolean {
    const isAmbient = Boolean(this.body?.isAmbientNarrationInFlight);
    const isBackgroundReaction = Boolean(
      this.body?.isExploring &&
        this.body?.status === 'thinking' &&
        this.body?.activeEmitFields === false &&
        !this.body?.activePendingConfirmation,
    );
    return isAmbient || isBackgroundReaction;
  }

  private shouldEmitSpeechChunk(): boolean {
    const isInactive = this.isInactive();
    const isInterrupted = Boolean(this.body?.interrupted);
    const isInterruptible = this.isInterruptibleReactionInFlight();
    const isAbortedBackgroundReaction = Boolean(
      this.body?.isExploring &&
        this.body?.status === 'listening' &&
        this.body?.activeEmitFields === false &&
        !this.body?.activePendingConfirmation,
    );
    const isReactionDrop =
      Boolean(this.body?.isUserSpeaking) &&
      (isInterruptible || isAbortedBackgroundReaction);
    return !isInactive && !isInterrupted && !isReactionDrop;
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

  private hasPendingTransientSlots(): boolean {
    const body = this.body;
    let hasPending = false;
    if (body) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const keys = Object.keys(cleared) as Array<keyof ThalamusBody>;
      hasPending = keys.some((key) => body[key] != null);
    }
    return hasPending;
  }

  private buildClearedPendingSlotsPatch(): Partial<ThalamusBody> {
    return {
      pendingStreamGateCommand: null,
      pendingLlmControlCommand: null,
      pendingLlmSessionPayload: null,
      pendingSessionMemoryCommand: null,
      pendingThinkPromptPayload: null,
      pendingSpeakPayload: null,
      pendingPipModePayload: null,
      pendingConfirmationDecision: null,
      pendingReadyPayload: null,
      pendingAppendPayload: null,
      pendingLlmStream: null,
      pendingSpeechStream: null,
      pendingBrainTurnPayload: null,
      availableResult: null,
      progressResult: null,
      lastError: null,
    };
  }

  private buildAvailableSignature(
    status: string,
    available: boolean,
    isLocalFeasible: boolean | undefined,
  ): string {
    return `${status}|${available}|${String(isLocalFeasible)}`;
  }

  private buildAvailableResultPatch(
    status: string,
    available: boolean,
    isLocalFeasible: boolean | undefined,
    now: number,
  ): Partial<ThalamusBody> {
    const signature = this.buildAvailableSignature(status, available, isLocalFeasible);
    let patch: Partial<ThalamusBody> = {};
    if (signature !== this.body?.lastAvailableSignature) {
      patch = {
        lastAvailableSignature: signature,
        availableResult: {
          available,
          status,
          isLocalFeasible,
          timestamp: now,
        },
      };
    }
    return patch;
  }

  private buildRecordedTurnPatch(
    role: 'user' | 'assistant',
    rawText: string,
  ): Partial<ThalamusBody> {
    const trimmed = rawText.trim();
    let patch: Partial<ThalamusBody> = {};
    if (trimmed) {
      const currentDialogs = this.getSessionDialogs();
      const nextDialogs = appendConversationTurn(currentDialogs, role, trimmed);
      const isOpenQuestion = role === 'assistant' && trimmed.endsWith('?');
      const nextGoal = role === 'user' && !this.body?.assistantSession?.goal ? trimmed : undefined;
      const openQuestion = isOpenQuestion ? trimmed.slice(0, 240) : undefined;
      const nextSession = this.resolveUpdatedSession({
        ...(nextGoal ? { goal: nextGoal } : {}),
        ...(openQuestion ? { activeContext: { openQuestion } } : {}),
        dialogs: nextDialogs,
      });
      const now = Date.now();
      patch = {
        conversationTurns: nextDialogs,
        assistantSession: nextSession,
        ...(role === 'assistant'
          ? { lastAssistantSpeech: trimmed, lastAssistantSpeechAt: now }
          : {}),
        ...(isOpenQuestion ? { lastAssistantQuestion: trimmed } : {}),
      };
    }
    return patch;
  }

  private recordConversationTurn(role: 'user' | 'assistant', rawText: string): void {
    const patch = this.buildRecordedTurnPatch(role, rawText);
    if (Object.keys(patch).length > 0) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const nextPatch = { ...cleared, ...patch };
      this.updateDisposition(nextPatch);
    }
  }

  private recordStreamedAssistantTurn(rawText: string): void {
    const trimmed = rawText.trim();
    if (trimmed && this.body?.isExploring) {
      this.recordConversationTurn('assistant', trimmed);
    } else if (trimmed) {
      const now = Date.now();
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch = {
        ...cleared,
        lastAssistantSpeech: trimmed,
        lastAssistantSpeechAt: now,
      };
      this.updateDisposition(patch);
    }
  }

  private buildActionWaitingPatch(waiting: BrainActionWaitingResult): Partial<ThalamusBody> {
    const turnCtx = this.buildCurrentTurnContext();
    const waitingBlock = `[WAITING_ACTION_CONTEXT]\nGoal: ${waiting.aim}\nWindow: ${waiting.windowIndex}`;
    const prompt = `${turnCtx}\n##\n${waitingBlock}\n##\n<directive>\n${ACTION_WAITING_DIRECTIVE}\n</directive>`;
    return {
      status: 'thinking',
      isAmbientNarrationInFlight: true,
      activeEmitFields: false,
      pendingThinkPromptPayload: {
        prompt,
        historyContent: `[ACTION_WAITING] ${waiting.aim}`,
        emitFields: false,
        timestamp: waiting.timestamp,
      },
    };
  }

  private buildActionProgressContextBlock(progress: BrainActionProgressResult): string {
    const lines = ['[ACTION_PROGRESS_CONTEXT]', `Goal: ${progress.aim}`];
    if (progress.stepAim) {
      lines.push(`Step: ${progress.stepAim}`);
    }
    lines.push(`Observed: ${progress.observedSummary}`);
    if (progress.nextStepAim) {
      lines.push(`NextStep: ${progress.nextStepAim}`);
    }
    lines.push(`Attempt: ${progress.attempt}/${progress.maxAttempts}`);
    return lines.join('\n');
  }

  private buildActionProgressPatch(
    progress: BrainActionProgressResult,
    now: number,
  ): Partial<ThalamusBody> {
    const turnCtx = this.buildCurrentTurnContext();
    const progressBlock = this.buildActionProgressContextBlock(progress);
    const directiveBlock = `<directive>\n${ACTION_PROGRESS_DIRECTIVE}\n</directive>`;
    const prompt = [turnCtx, '##', progressBlock, '##', directiveBlock].join('\n');
    return {
      status: 'thinking',
      isAmbientNarrationInFlight: true,
      activeEmitFields: false,
      lastActionProgressAt: now,
      pendingThinkPromptPayload: {
        prompt,
        historyContent: `[ACTION_PROGRESS] ${progress.observedSummary}`,
        emitFields: false,
        timestamp: progress.timestamp,
      },
    };
  }

  private buildActionPendingPatch(pending: BrainActionPendingResult): Partial<ThalamusBody> {
    const currentCount = this.body?.brainPendingCount ?? 0;
    const nextPendingCount = Math.max(0, currentCount - 1);
    const shouldClearTaskAim = Boolean(
      this.body?.activeTaskAim && this.body.activeTaskAim.description === pending.aim,
    );
    const item: PendingBrainReactionItem = {
      kind: 'tool_result',
      source: 'action_pending',
      content: `[PENDING_ACTION_CONTEXT]\nGoal: ${pending.aim}`,
      ...(this.body?.activePageTitle ? { pageTitle: this.body.activePageTitle } : {}),
      timestamp: pending.timestamp,
    };
    const isBusy = this.isBusy() || Boolean(this.body?.isUserSpeaking);
    return this.buildBrainReactionDeliveryPatch({
      item,
      appendOnly: false,
      isBusy,
      basePatch: {
        brainPendingCount: nextPendingCount,
        ...(shouldClearTaskAim ? { activeTaskAim: null } : {}),
      },
    });
  }

  private buildCurrentTurnContext(
    includeLastSessionGap = false,
    justCompletedSetup = false,
    includeEpisodicMemory = true,
  ): string {
    const hasNavigated = Boolean(this.body?.hasNavigated);
    return this.formatTurnContext(
      hasNavigated,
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
    const body = hasNav ? EXPLORE_TURN_DIRECTIVE_WITH_NAV : EXPLORE_TURN_DIRECTIVE_WITHOUT_NAV;
    return `<directive>\n${body}\n</directive>`;
  }

  private buildStagedBrainTurnPayload(trimmed: string, now: number): Record<string, unknown> {
    const dialogs = this.getSessionDialogs();
    const recentDialogs = dialogs.slice(-6);
    const lang = this.body?.listenLanguage ?? DEFAULT_THALAMUS_LANGUAGE;
    const prevQuestion = this.body?.lastAssistantQuestion?.trim();
    const activeTitle = this.body?.activePageTitle?.trim();
    return {
      turnId: `staged_${now}`,
      language: lang,
      userMessage: trimmed,
      ...(prevQuestion ? { previousAssistantQuestion: prevQuestion } : {}),
      ...(activeTitle ? { activePageTitle: activeTitle } : {}),
      ...(recentDialogs.length > 0 ? { recentDialogs } : {}),
      timestamp: now,
    };
  }

  private normalizeConfirmationPhrase(text: string): string {
    const cleaned = text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
    const hasCjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(cleaned);
    return hasCjk ? cleaned.replace(/\s+/g, '') : cleaned;
  }

  private buildConfirmationRequiredPrompt(pending: ThalamusConfirmationRequired): string {
    const turnCtx = this.buildCurrentTurnContext();
    const groupedSummary =
      pending.summaries && pending.summaries.length > 1
        ? pending.summaries.join('; ')
        : pending.summary;
    const trimmedRememberCommand = pending.rememberVoiceCommand?.trim() ?? '';
    const canRemember = pending.rememberable === true && trimmedRememberCommand.length > 0;
    const rememberableFlag = canRemember ? 'true' : 'false';
    const lines = [
      '[PENDING_CONFIRMATION_CONTEXT]',
      `Title: ${pending.title}`,
      ...(groupedSummary ? [`Summary: ${groupedSummary}`] : []),
      ...(pending.category ? [`Category: ${pending.category}`] : []),
      ...(pending.origin ? [`Origin: ${pending.origin}`] : []),
      `Rememberable: ${rememberableFlag}`,
      `VoiceCommand: ${pending.voiceCommand}`,
      ...(canRemember ? [`RememberVoiceCommand: ${pending.rememberVoiceCommand}`] : []),
    ];
    const block = lines.join('\n');
    const directiveBlock = `<directive>\n${THALAMUS_CONFIRMATION_REQUIRED_DIRECTIVE}\n</directive>`;
    const promptParts = [turnCtx, '##', block, '##', directiveBlock];
    return promptParts.join('\n');
  }

  private buildConfirmationBlockedPrompt(
    pending: ThalamusConfirmationRequired,
    userUtterance: string,
  ): string {
    const turnCtx = this.buildCurrentTurnContext();
    const lines = [
      '[PENDING_CONFIRMATION_BLOCKED]',
      `Title: ${pending.title}`,
      `VoiceCommand: ${pending.voiceCommand}`,
      `UserUtterance: ${userUtterance}`,
    ];
    const block = lines.join('\n');
    const directiveBlock = `<directive>\n${THALAMUS_CONFIRMATION_BLOCKED_DIRECTIVE}\n</directive>`;
    return [turnCtx, '##', block, '##', directiveBlock].join('\n');
  }

  private resolveConfirmationTitle(
    resolved: ThalamusConfirmationResolved,
    pendingTitle?: string,
  ): string {
    return pendingTitle?.trim() || resolved.reason?.trim() || 'pending action';
  }

  private buildConfirmationResolvedPrompt(
    resolved: ThalamusConfirmationResolved,
    resolvedTitle: string,
  ): string {
    const turnCtx = this.buildCurrentTurnContext();
    const lines = [
      '[CONFIRMATION_RESOLVED_CONTEXT]',
      `Title: ${resolvedTitle}`,
      `Status: ${resolved.status}`,
      ...(resolved.reason ? [`Reason: ${resolved.reason}`] : []),
    ];
    const block = lines.join('\n');
    const directiveBlock = `<directive>\n${THALAMUS_CONFIRMATION_RESOLVED_DIRECTIVE}\n</directive>`;
    return [turnCtx, '##', block, '##', directiveBlock].join('\n');
  }

  private buildConfirmationAnnouncementPatch(
    pending: ThalamusConfirmationRequired,
  ): Partial<ThalamusBody> {
    const prompt = this.buildConfirmationRequiredPrompt(pending);
    return {
      status: 'thinking',
      isAmbientNarrationInFlight: false,
      activeEmitFields: false,
      needsConfirmationAnnouncement: false,
      pendingThinkPromptPayload: {
        prompt,
        historyContent: `[PENDING_CONFIRMATION] ${pending.title}`,
        emitFields: false,
        timestamp: Date.now(),
      },
    };
  }

  private buildConfirmationPreemptPatch(reason: string, now: number): Partial<ThalamusBody> {
    return {
      pendingStreamGateCommand: {
        signal: StreamTransformerSignalType.DROP,
        payload: { reason, timestamp: now },
      },
      pendingLlmControlCommand: {
        signal: LlmSignalType.CANCEL,
        payload: { reason, timestamp: now },
      },
    };
  }

  private buildConfirmationRequiredPatch(
    pending: ThalamusConfirmationRequired,
  ): Partial<ThalamusBody> {
    const basePatch: Partial<ThalamusBody> = {
      activePendingConfirmation: pending,
      stagedBrainTurnPayload: null,
      pendingBrainQueue: [],
    };
    const isActiveExplore = Boolean(this.body?.isExploring) && !this.isInactive();
    const canPreemptAmbient = Boolean(
      this.body?.isAmbientNarrationInFlight && !this.body?.isUserSpeaking,
    );
    const shouldDefer =
      !canPreemptAmbient && (this.isBusy() || Boolean(this.body?.isUserSpeaking));
    let patch: Partial<ThalamusBody> = {
      ...basePatch,
      needsConfirmationAnnouncement: false,
    };
    if (isActiveExplore && shouldDefer) {
      patch = {
        ...basePatch,
        needsConfirmationAnnouncement: true,
      };
    } else if (isActiveExplore) {
      const now = Date.now();
      const preemptPatch = canPreemptAmbient
        ? this.buildConfirmationPreemptPatch('confirmation-required', now)
        : {};
      const announcement = this.buildConfirmationAnnouncementPatch(pending);
      patch = {
        ...basePatch,
        ...preemptPatch,
        ...announcement,
      };
    }
    return patch;
  }

  private buildPendingConfirmationTurnPatch(
    pending: ThalamusConfirmationRequired,
    trimmed: string,
    isExploring: boolean,
  ): Partial<ThalamusBody> {
    const now = Date.now();
    const isNotExpired = now <= pending.expiresAt;
    const normalizedUser = this.normalizeConfirmationPhrase(trimmed);
    const normalizedExpected = this.normalizeConfirmationPhrase(pending.voiceCommand);
    const rememberCommand =
      pending.rememberable === true && pending.rememberVoiceCommand
        ? pending.rememberVoiceCommand
        : '';
    const normalizedRemember = rememberCommand
      ? this.normalizeConfirmationPhrase(rememberCommand)
      : '';
    const isStandardMatch =
      isNotExpired && normalizedUser.length > 0 && normalizedUser === normalizedExpected;
    const isRememberMatch =
      !isStandardMatch &&
      isNotExpired &&
      normalizedUser.length > 0 &&
      normalizedRemember.length > 0 &&
      normalizedUser === normalizedRemember;
    const isExactMatch = isStandardMatch || isRememberMatch;
    let patch: Partial<ThalamusBody>;
    if (isExactMatch) {
      const recordedPatch = isExploring ? this.buildRecordedTurnPatch('user', trimmed) : {};
      patch = {
        ...recordedPatch,
        activePendingConfirmation: null,
        needsConfirmationAnnouncement: false,
        stagedBrainTurnPayload: null,
        isUserSpeaking: false,
        isAmbientNarrationInFlight: false,
        status: 'listening',
        pendingConfirmationDecision: {
          taskId: pending.taskId,
          confirmationId: pending.confirmationId,
          approved: true,
          source: 'voice',
          rememberForSite: isRememberMatch,
          timestamp: now,
        },
      };
    } else if (trimmed.length > 0) {
      const prompt = this.buildConfirmationBlockedPrompt(pending, trimmed);
      patch = {
        stagedBrainTurnPayload: null,
        isUserSpeaking: false,
        isAmbientNarrationInFlight: false,
        needsConfirmationAnnouncement: false,
        status: 'thinking',
        activeEmitFields: false,
        pendingThinkPromptPayload: {
          prompt,
          historyContent: `[CONFIRMATION_BLOCKED] ${pending.title}`,
          emitFields: false,
          timestamp: now,
        },
      };
    } else {
      patch = { isUserSpeaking: false };
    }
    return patch;
  }

  private buildPositiveConfirmationResolvedPatch(
    isAnnouncing: boolean,
  ): Partial<ThalamusBody> {
    let patch: Partial<ThalamusBody> = {
      activePendingConfirmation: null,
      needsConfirmationAnnouncement: false,
    };
    if (isAnnouncing) {
      const now = Date.now();
      const preemptPatch = this.buildConfirmationPreemptPatch('confirmation-resolved', now);
      patch = {
        ...patch,
        ...preemptPatch,
        status: 'listening',
        isAmbientNarrationInFlight: false,
      };
    }
    return patch;
  }

  private buildNegativeConfirmationResolvedPatch(
    resolved: ThalamusConfirmationResolved,
    pendingTitle: string | undefined,
    isAnnouncing: boolean,
  ): Partial<ThalamusBody> {
    const currentCount = this.body?.brainPendingCount ?? 0;
    const nextPendingCount = Math.max(0, currentCount - 1);
    const basePatch: Partial<ThalamusBody> = {
      activePendingConfirmation: null,
      needsConfirmationAnnouncement: false,
      brainPendingCount: nextPendingCount,
      ...(this.body?.activeTaskAim ? { activeTaskAim: null } : {}),
    };
    const shouldNotify =
      !this.isInactive() &&
      Boolean(this.body?.isExploring) &&
      (!this.isBusy() || isAnnouncing) &&
      !this.body?.isUserSpeaking;
    const now = Date.now();
    const preemptPatch = isAnnouncing
      ? this.buildConfirmationPreemptPatch('confirmation-resolved', now)
      : {};
    let patch: Partial<ThalamusBody> = basePatch;
    if (shouldNotify) {
      const resolvedTitle = this.resolveConfirmationTitle(resolved, pendingTitle);
      const prompt = this.buildConfirmationResolvedPrompt(resolved, resolvedTitle);
      patch = {
        ...basePatch,
        ...preemptPatch,
        status: 'thinking',
        isAmbientNarrationInFlight: false,
        activeEmitFields: false,
        pendingThinkPromptPayload: {
          prompt,
          historyContent: `[CONFIRMATION_RESOLVED] ${resolvedTitle}`,
          emitFields: false,
          timestamp: resolved.timestamp,
        },
      };
    } else if (isAnnouncing) {
      patch = {
        ...basePatch,
        ...preemptPatch,
        status: 'listening',
        isAmbientNarrationInFlight: false,
      };
    }
    return patch;
  }

  private buildConfirmationResolvedPatch(
    resolved: ThalamusConfirmationResolved,
  ): Partial<ThalamusBody> | null {
    const priorPending = this.body?.activePendingConfirmation;
    const isStaleId = Boolean(
      priorPending && priorPending.confirmationId !== resolved.confirmationId,
    );
    let patch: Partial<ThalamusBody> | null = null;
    if (!isStaleId) {
      const isAnnouncing = Boolean(
        priorPending && (this.body?.status === 'thinking' || this.body?.status === 'speaking'),
      );
      const isNegativeResolution = resolved.status === 'rejected' || resolved.status === 'expired';
      patch = isNegativeResolution
        ? this.buildNegativeConfirmationResolvedPatch(resolved, priorPending?.title, isAnnouncing)
        : this.buildPositiveConfirmationResolvedPatch(isAnnouncing);
    }
    return patch;
  }

  private resolveNormalFinalizeTurn(
    trimmed: string,
    isExploring: boolean,
  ): { shouldSkip: boolean; patch: Partial<ThalamusBody> | null } {
    let shouldSkip = false;
    let patch: Partial<ThalamusBody> | null = null;
    if (trimmed) {
      const now = Date.now();
      const isTrailingEcho = this.isTrailingSttEcho(trimmed, now);
      shouldSkip = Boolean(isExploring && isTrailingEcho);
      patch = shouldSkip
        ? { isUserSpeaking: false }
        : this.buildActiveFinalizeTurnPatch(trimmed, isExploring, now);
    } else if (this.body?.isUserSpeaking || (this.body?.pendingBrainQueue?.length ?? 0) > 0) {
      patch = this.buildEmptyFinalizeTurnPatch();
    }
    return { shouldSkip, patch };
  }

  private finalizeUserTurn(userText: string, isExploring: boolean): boolean {
    const trimmed = userText.trim();
    const pendingConfirmation = this.body?.activePendingConfirmation;
    let shouldSkip = false;
    let patch: Partial<ThalamusBody> | null = null;
    if (this.isInactive()) {
      shouldSkip = true;
      patch = this.body?.isUserSpeaking ? { isUserSpeaking: false } : null;
    } else if (pendingConfirmation) {
      shouldSkip = true;
      patch = this.buildPendingConfirmationTurnPatch(pendingConfirmation, trimmed, isExploring);
    } else {
      const normal = this.resolveNormalFinalizeTurn(trimmed, isExploring);
      shouldSkip = normal.shouldSkip;
      patch = normal.patch;
    }
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
    return shouldSkip;
  }

  private buildEmptyFinalizeTurnPatch(): Partial<ThalamusBody> {
    const queued = this.body?.pendingBrainQueue ?? [];
    let patch: Partial<ThalamusBody> = {
      isUserSpeaking: false,
      isAmbientNarrationInFlight: false,
    };
    if (queued.length > 0 && !this.isBusy()) {
      const reaction = this.buildReactionPrompt(queued, false);
      patch = {
        isUserSpeaking: false,
        isAmbientNarrationInFlight: false,
        pendingBrainQueue: [],
        status: 'thinking',
        activeEmitFields: false,
        pendingThinkPromptPayload: {
          prompt: reaction.prompt,
          ...(reaction.historyContent ? { historyContent: reaction.historyContent } : {}),
          emitFields: false,
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  private buildTaskAimRecord(description: string, now: number): ThalamusTaskAim {
    const pageTitle = this.body?.activePageTitle?.trim();
    return {
      description,
      ...(pageTitle ? { context: pageTitle } : {}),
      limits: THALAMUS_DEFAULT_TASK_LIMITS,
      updatedAt: now,
    };
  }

  private parseTurnIntentFields(payload: unknown): {
    brainAim?: string | null;
    speech: string;
    pipMode?: 'compact' | 'expand';
  } {
    const rawRecord =
      payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
    const brainAimResult = thalamusTurnResponseSchema.shape.brainAim.safeParse(
      rawRecord.brainAim,
    );
    const speechResult = thalamusTurnResponseSchema.shape.speech.safeParse(rawRecord.speech);
    const pipModeResult = thalamusTurnResponseSchema.shape.pipMode.safeParse(rawRecord.pipMode);
    return {
      brainAim: brainAimResult.success ? brainAimResult.data : undefined,
      speech: speechResult.success ? speechResult.data.trim() : '',
      pipMode: pipModeResult.success ? pipModeResult.data : undefined,
    };
  }

  private buildActiveTaskAimPatch(
    rawBrainAim: string | null | undefined,
    now: number,
  ): Partial<ThalamusBody> {
    let patch: Partial<ThalamusBody> = {};
    const trimmedAim = typeof rawBrainAim === 'string' ? rawBrainAim.trim() : '';
    if (rawBrainAim === null) {
      patch = { activeTaskAim: null };
    } else if (trimmedAim.length > 0) {
      const nextAim = this.buildTaskAimRecord(trimmedAim, now);
      patch = { activeTaskAim: nextAim };
    }
    return patch;
  }

  private buildStagedBrainTurnWakePatch(params: {
    stagedTurn: Record<string, unknown> | null | undefined;
    shouldWakeBrain: boolean;
    currentTurnSpeech: string;
    taskAim: ThalamusTaskAim | null;
    now: number;
  }): Partial<ThalamusBody> {
    let patch: Partial<ThalamusBody> = { stagedBrainTurnPayload: null };
    const trimmedAim = params.taskAim?.description?.trim();
    const hasExplicitAim = Boolean(trimmedAim);
    if (params.shouldWakeBrain && params.stagedTurn && hasExplicitAim && params.taskAim) {
      const nextCount = (this.body?.brainPendingCount ?? 0) + 1;
      patch = {
        stagedBrainTurnPayload: null,
        pendingBrainQueue: [],
        pendingBrainTurnPayload: {
          ...params.stagedTurn,
          turnId: `turn_${params.now}_${nextCount}`,
          ...(params.currentTurnSpeech ? { assistantSpeech: params.currentTurnSpeech } : {}),
          aim: params.taskAim,
          limits: params.taskAim.limits ?? THALAMUS_DEFAULT_TASK_LIMITS,
          reasoning: params.shouldWakeBrain,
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
  ): Partial<ThalamusBody> {
    const queuedBrainContent = this.formatQueuedContent(this.body?.pendingBrainQueue ?? []);
    const explorePatch: Partial<ThalamusBody> = isExploring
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
      isAmbientNarrationInFlight: false,
      interrupted: false,
      activeEmitFields: isExploring,
      pendingBrainQueue: [],
      ...(queuedBrainContent
        ? {
            pendingAppendPayload: { content: queuedBrainContent, role: 'user' as const },
          }
        : {}),
      ...explorePatch,
    };
  }

  private buildDiscreteThinkPatch(
    promptText: string,
    priorSpoken?: string,
    emitFields?: boolean,
    historyContent?: string,
  ): Partial<ThalamusBody> {
    const resolvedEmitFields =
      typeof emitFields === 'boolean' ? emitFields : Boolean(this.body?.isExploring);
    return {
      status: 'thinking',
      isAmbientNarrationInFlight: false,
      activeEmitFields: resolvedEmitFields,
      pendingPriorSpokenText: undefined,
      thoughtPriorSpokenText: priorSpoken || undefined,
      pendingThinkPromptPayload: {
        prompt: promptText,
        ...(priorSpoken ? { priorSpoken } : {}),
        ...(historyContent ? { historyContent } : {}),
        emitFields: resolvedEmitFields,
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
    const hasLetters = /\p{L}/u.test(trimmed);
    const isValid = Boolean(trimmed.length > 0 && hasLetters);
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

  private buildPipOpenedExplorePatch(lang: string): Partial<ThalamusBody> {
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
      activePendingConfirmation: null,
      needsConfirmationAnnouncement: false,
      pendingBrainQueue: [],
      pendingQuotaRotation: null,
      pendingQuotaRotationOverflow: false,
      systemInstruction,
      initialPrompts: [],
      configuredPolicy: LlmRoutingPolicy.REMOTE_FIRST,
      configuredIntent: LlmIntent.CONVERSATIONAL,
      sessionSummary: undefined,
      pendingSummaryInject: false,
      pendingSeedPrompts: undefined,
      assistantSession: nextSession,
      conversationTurns: [],
      pendingLlmSessionPayload: {
        policy: LlmRoutingPolicy.REMOTE_FIRST,
        recreateMode: 'reset',
        timestamp: now,
      },
      status: 'thinking',
      isAmbientNarrationInFlight: false,
      activeEmitFields: false,
      pendingPriorSpokenText: undefined,
      thoughtPriorSpokenText: undefined,
      lastAssistantSpeechAt: justCompletedSetup ? now : null,
      pendingThinkAfterSession: {
        prompt: openPrompt,
        ...(justCompletedSetup ? { priorSpoken: priorSetupSpeech } : {}),
        emitFields: false,
        historyContent: '[SESSION_OPENED]',
      },
    };
  }

  private buildPipClosedPatch(lang: string): Partial<ThalamusBody> {
    const now = Date.now();
    const nextReset = (this.body?.hearingTurnResetToken ?? 0) + 1;
    const closedSession = this.resolveUpdatedSession({ status: 'active' });
    const hasIntroduced = Boolean(this.body?.hasIntroduced);
    const systemInstruction = this.resolveSystemInstruction(
      lang,
      false,
      hasIntroduced,
    );
    return {
      isExploring: false,
      isPipClosed: true,
      isMuted: false,
      interrupted: false,
      isUserSpeaking: false,
      isAmbientNarrationInFlight: false,
      activeEmitFields: false,
      lastSessionAt: now,
      assistantSession: closedSession,
      status: 'waiting',
      pendingSpeakPayload: null,
      systemInstruction,
      initialPrompts: [],
      configuredPolicy: LlmRoutingPolicy.LOCAL_FIRST,
      configuredIntent: LlmIntent.CONVERSATIONAL,
      pendingStreamGateCommand: {
        signal: StreamTransformerSignalType.DROP,
        payload: { reason: 'pip-closed', timestamp: now },
      },
      pendingLlmControlCommand: {
        signal: LlmSignalType.CONFIGURE,
        payload: {
          policy: LlmRoutingPolicy.LOCAL_FIRST,
          intent: LlmIntent.CONVERSATIONAL,
          language: lang,
        },
      },
      sessionRequested: true,
      pendingSeedPrompts: undefined,
      pendingLlmSessionPayload: {
        policy: LlmRoutingPolicy.LOCAL_FIRST,
        recreateMode: 'reset',
        timestamp: now,
      },
      stagedBrainTurnPayload: null,
      activeTaskAim: null,
      activePendingConfirmation: null,
      needsConfirmationAnnouncement: false,
      pausedFlowGoal: null,
      pendingBrainQueue: [],
      hearingTurnResetToken: nextReset,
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
  ): { status: 'thinking' | 'listening'; patch: Partial<ThalamusBody> } {
    const reaction = this.buildReactionPrompt(queuedBrainItems, true);
    return {
      status: 'thinking',
      patch: {
        pendingBrainQueue: [],
        isAmbientNarrationInFlight: false,
        activeEmitFields: false,
        pendingThinkPromptPayload: {
          prompt: reaction.prompt,
          ...(reaction.historyContent ? { historyContent: reaction.historyContent } : {}),
          emitFields: false,
          timestamp: Date.now(),
        },
      },
    };
  }

  private buildActivePostSpeechContinuationPatch(): {
    status: 'speaking' | 'thinking' | 'listening' | 'waiting';
    patch: Partial<ThalamusBody>;
  } {
    const pendingConfirmation = this.body?.activePendingConfirmation;
    const shouldAnnounceConfirmation = Boolean(
      pendingConfirmation && this.body?.needsConfirmationAnnouncement,
    );
    const queuedBrainItems = this.body?.pendingBrainQueue ?? [];
    let continuation: {
      status: 'speaking' | 'thinking' | 'listening' | 'waiting';
      patch: Partial<ThalamusBody>;
    };
    if (shouldAnnounceConfirmation && pendingConfirmation) {
      const announcement = this.buildConfirmationAnnouncementPatch(pendingConfirmation);
      continuation = { status: 'thinking', patch: announcement };
    } else if (queuedBrainItems.length > 0) {
      continuation = this.buildPostSpeechBrainQueuePatch(queuedBrainItems);
    } else {
      const pendingRotation = this.body?.pendingQuotaRotation;
      const rotationPatch = pendingRotation
        ? this.buildApplyQuotaRotationPatch(pendingRotation)
        : {};
      continuation = { status: 'listening', patch: rotationPatch };
    }
    return continuation;
  }

  private buildPostSpeechContinuationPatch(
    canDrain: boolean,
  ): { status: 'speaking' | 'thinking' | 'listening' | 'waiting'; patch: Partial<ThalamusBody> } {
    let continuation: {
      status: 'speaking' | 'thinking' | 'listening' | 'waiting';
      patch: Partial<ThalamusBody>;
    };
    if (!canDrain) {
      continuation = { status: this.isInactive() ? 'waiting' : 'listening', patch: {} };
    } else {
      continuation = this.buildActivePostSpeechContinuationPatch();
    }
    return continuation;
  }

  private buildBrainReactionDeliveryPatch(params: {
    item: PendingBrainReactionItem;
    appendOnly: boolean;
    isBusy: boolean;
    basePatch?: Partial<ThalamusBody>;
    nonDirectSessionPatch?: Partial<ThalamusBody>;
  }): Partial<ThalamusBody> {
    const base = params.basePatch ?? {};
    const nonDirect = params.nonDirectSessionPatch ?? {};
    const existingQueue = this.body?.pendingBrainQueue ?? [];
    let patch: Partial<ThalamusBody>;
    if (params.appendOnly) {
      patch = {
        ...base,
        ...nonDirect,
        pendingAppendPayload: { content: params.item.content, role: 'user' as const },
      };
    } else if (params.isBusy) {
      const nextQueue = this.enqueueReaction(existingQueue, params.item);
      patch = { ...base, ...nonDirect, pendingBrainQueue: nextQueue };
    } else {
      const nextQueue = this.enqueueReaction(existingQueue, params.item);
      const reaction = this.buildReactionPrompt(nextQueue, false);
      patch = {
        ...base,
        ...nonDirect,
        pendingBrainQueue: [],
        status: 'thinking',
        isAmbientNarrationInFlight: false,
        activeEmitFields: false,
        pendingThinkPromptPayload: {
          prompt: reaction.prompt,
          ...(reaction.historyContent ? { historyContent: reaction.historyContent } : {}),
          emitFields: false,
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
    nextPendingCount: number,
  ): Partial<ThalamusBody> {
    const isVisualEvent = completed.purpose === BRAIN_VISUAL_EVENT_PURPOSE;
    const isReadAnalysis = isVisualEvent || Boolean(completed.isReadAnalysis);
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
    const pageFacts = summary.slice(0, 480);
    const nextSession = isReadAnalysis
      ? this.resolveUpdatedSession({
          activeContext: {
            ...(pageTitle ? { pageTitle } : {}),
            pageFacts,
          },
        })
      : undefined;
    const isPendingRes = Boolean(completed.result?.isPendingResolution);
    const resultGoal =
      typeof completed.result?.goal === 'string' ? completed.result.goal.trim() : '';
    const activeAimDesc = this.body?.activeTaskAim?.description?.trim() ?? '';
    const matchesCurrentAim = isPendingRes
      ? resultGoal.length > 0 && resultGoal === activeAimDesc
      : !resultGoal || resultGoal === activeAimDesc;
    const goalStatus =
      typeof completed.result?.goalStatus === 'string' ? completed.result.goalStatus : '';
    const isTerminalGoalStatus = goalStatus === 'achieved' || goalStatus === 'blocked';
    const shouldCloseTaskAim = Boolean(
      isTerminalGoalStatus && this.body?.activeTaskAim && matchesCurrentAim,
    );
    const hasHttpResultUrl =
      typeof completed.result?.url === 'string' && /^https?:\/\//i.test(completed.result.url);
    const didNavigate = Boolean(
      completed.isNavigationAction || (isVisualEvent && hasHttpResultUrl),
    );
    const shouldUpdatePageTitle = Boolean((isPassivePerception || isVisualEvent) && pageTitle);
    const isBusy = this.isBusy() || Boolean(this.body?.isUserSpeaking);
    const isSilentDeterministicWrite = Boolean(
      completed.result?.deterministicFastPath === true &&
        completed.result?.ok !== false &&
        !isReadAnalysis,
    );
    return this.buildBrainReactionDeliveryPatch({
      item,
      appendOnly: isSilentDeterministicWrite,
      isBusy,
      basePatch: {
        ...(!isPassivePerception ? { brainPendingCount: nextPendingCount } : {}),
        ...(didNavigate ? { hasNavigated: true } : {}),
        ...(shouldUpdatePageTitle ? { activePageTitle: pageTitle } : {}),
        ...(shouldCloseTaskAim ? { activeTaskAim: null } : {}),
      },
      ...(nextSession ? { nonDirectSessionPatch: { assistantSession: nextSession } } : {}),
    });
  }

  private buildBrainCompletedPatch(completed: BrainCompletedResult): Partial<ThalamusBody> {
    const isVisualEvent = completed.purpose === BRAIN_VISUAL_EVENT_PURPOSE;
    const hasAssistedGoal = Boolean(
      isVisualEvent &&
        (completed.result?.origin === 'assisted' ||
          (typeof completed.result?.goal === 'string' &&
            completed.result.goal.trim().length > 0 &&
            completed.result?.origin !== 'user')),
    );
    const isPassivePerception = isVisualEvent && !hasAssistedGoal;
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
    let patch: Partial<ThalamusBody> = isPassivePerception
      ? {}
      : { brainPendingCount: nextPendingCount };

    if (shouldReactActive) {
      patch = this.buildCompletedReactionPatch(
        completed,
        summary,
        isPassivePerception,
        nextPendingCount,
      );
    } else if (shouldReactSkippedAction) {
      const skippedSummary =
        summary || 'Action was skipped; check active context and respond naturally to the user.';
      const now = Date.now();
      const isBusy = this.isBusy() || Boolean(this.body?.isUserSpeaking);
      patch = this.buildBrainReactionDeliveryPatch({
        item: {
          kind: 'tool_result',
          content: `[TOOL_EXECUTION_RESULT]:\n${skippedSummary}`,
          timestamp: now,
        },
        appendOnly: false,
        isBusy,
        basePatch: {
          brainPendingCount: nextPendingCount,
        },
      });
    }

    return patch;
  }

  private resolveBrainFailedPatch(
    failed: BrainFailedResult,
    nextPendingCount: number,
  ): Partial<ThalamusBody> {
    const errorContent = `[TOOL_EXECUTION_ERROR]: (${failed.operation}) ${failed.message}`;
    const isSilent = Boolean(this.body?.isUserSpeaking);
    const activeAimDesc = this.body?.activeTaskAim?.description?.trim() ?? '';
    const failedAim = failed.aim?.trim() ?? '';
    const shouldCloseTaskAim = Boolean(
      this.body?.activeTaskAim && (!failedAim || failedAim === activeAimDesc),
    );
    const basePatch: Partial<ThalamusBody> = {
      brainPendingCount: nextPendingCount,
      ...(shouldCloseTaskAim ? { activeTaskAim: null } : {}),
    };
    const now = Date.now();
    const isBusy = this.isBusy();
    const patch = isSilent
      ? {
          ...basePatch,
          pendingAppendPayload: { content: errorContent, role: 'user' as const },
        }
      : this.buildBrainReactionDeliveryPatch({
          item: {
            kind: 'tool_result',
            source: 'error',
            content: errorContent,
            timestamp: now,
          },
          appendOnly: false,
          isBusy,
          basePatch,
        });
    return patch;
  }

  private buildNavigationReactionPatch(params: {
    session: NavigationSessionData;
    activePageTitle?: string | null;
  }): Partial<ThalamusBody> {
    const isInactive = !this.body?.isExploring || this.isInactive();
    let patch: Partial<ThalamusBody>;
    if (isInactive) {
      patch = {
        navigationSession: params.session,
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
      };
    }
    return patch;
  }

  private buildQuotaRotateRequestPatch(payload: LlmQuotaResult): Partial<ThalamusBody> {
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
    const reqs = this.body?.requirements;
    const reqKeysCount = reqs ? Object.keys(reqs).length : 0;
    const hasReqs = reqKeysCount > 0;
    const hasActiveContext = Object.keys(activeContext).length > 0;
    const now = Date.now();
    return {
      pendingQuotaRotationOverflow: Boolean(payload.overflow),
      pendingSessionMemoryCommand: {
        signal: SessionMemorySignalType.ROTATE_QUOTA,
        payload: {
          ratio: payload.ratio,
          overflow: Boolean(payload.overflow),
          language: this.body?.listenLanguage ?? DEFAULT_THALAMUS_LANGUAGE,
          ...(goal ? { goal } : {}),
          ...(hasReqs ? { requirements: this.body?.requirements } : {}),
          ...(hasActiveContext ? { activeContext } : {}),
          ...(this.body?.sessionSummary ? { priorSummary: this.body.sessionSummary } : {}),
          dialogs: this.getSessionDialogs(),
          timestamp: now,
        },
      },
    };
  }

  private buildApplyQuotaRotationPatch(
    result: SessionMemoryRotationReadyResult,
  ): Partial<ThalamusBody> {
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
      hearingTurnResetToken: nextReset,
      pendingLlmSessionPayload: {
        policy: LlmRoutingPolicy.REMOTE_FIRST,
        recreateMode: result.mode,
        seedPrompts: mergedSeeds,
        timestamp: Date.now(),
      },
    };
  }

  private resolveSystemInstruction(
    language?: string,
    isExploring: boolean = false,
    hasIntroduced: boolean = false,
  ): string {
    const langKey = (language ?? DEFAULT_THALAMUS_LANGUAGE).split('-')[0]?.toLowerCase() ?? 'es';
    const spokenLabel = SPOKEN_LANGUAGE_NAMES[langKey] ?? 'Spanish';
    const rulesLines = isExploring
      ? [
          'ASSISTANT_RULES:',
          `- persona: ${THALAMUS_EXPLORE_RULES.persona}`,
          `- language: ${THALAMUS_EXPLORE_RULES.language.replace('{LANGUAGE}', spokenLabel)}`,
          `- context: ${THALAMUS_EXPLORE_RULES.context}`,
          `- continuity: ${THALAMUS_EXPLORE_RULES.continuity}`,
          `- style: ${THALAMUS_EXPLORE_RULES.style}`,
          `- app_guide: ${THALAMUS_EXPLORE_RULES.appGuide.replace('{LANGUAGE}', spokenLabel)}`,
          `- limits: ${THALAMUS_EXPLORE_RULES.limits}`,
        ]
      : [
          'ASSISTANT_RULES:',
          `- persona: ${THALAMUS_SETUP_RULES.persona}`,
          `- language: ${THALAMUS_SETUP_RULES.language.replace('{LANGUAGE}', spokenLabel)}`,
          `- limits: ${hasIntroduced ? THALAMUS_SETUP_RULES.limitsAfterIntro : THALAMUS_SETUP_RULES.limits}`,
        ];
    const schemaBlock = isExploring ? THALAMUS_TURN_SCHEMA_BLOCK : THALAMUS_SETUP_SCHEMA_BLOCK;
    return `${rulesLines.join('\n')}\n##\n${schemaBlock}`;
  }

  private resolveSyncedRequirementsPatch(
    requirements: ThalamusRequirementsSyncedPayload['requirements'],
  ): Partial<ThalamusBody> {
    let patch: Partial<ThalamusBody> = {};
    if (requirements === null) {
      patch = { requirements: {} };
    } else if (requirements) {
      const merged = this.mergeRequirements(this.body?.requirements, requirements);
      patch = { requirements: merged };
    }
    return patch;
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

  private sanitizeOpaqueRequirementValue(key: string, val: unknown): unknown {
    let result: unknown = undefined;
    const isMeta = (THALAMUS_OPAQUE_METADATA_KEYS as readonly string[]).includes(key);
    const isEmptyScalar = val === undefined || val === null || val === '';
    const isEmptyArray = Array.isArray(val) && val.length === 0;
    if (!isMeta && !isEmptyScalar && !isEmptyArray) {
      result = Array.isArray(val) ? val.slice(0, THALAMUS_MAX_OPAQUE_LIST_ITEMS) : val;
    }
    return result;
  }

  private compactRequirements(
    requirements?: Record<string, unknown>,
  ): Record<string, unknown> | undefined {
    const source = requirements && typeof requirements === 'object' ? requirements : {};
    const compact: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(source)) {
      const sanitized = this.sanitizeOpaqueRequirementValue(key, val);
      if (sanitized !== undefined) {
        compact[key] = sanitized;
      }
    }
    return Object.keys(compact).length > 0 ? compact : undefined;
  }

  private formatPersonalityBlock(profile?: ThalamusPersonalityProfile): string {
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

  private resolveDayPeriod(now: number): 'morning' | 'afternoon' | 'evening' | 'night' {
    const hour = new Date(now).getHours();
    let result: 'morning' | 'afternoon' | 'evening' | 'night' = 'night';
    if (hour >= 5 && hour <= 11) {
      result = 'morning';
    }
    if (hour >= 12 && hour <= 17) {
      result = 'afternoon';
    }
    if (hour >= 18 && hour <= 21) {
      result = 'evening';
    }
    return result;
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
    const dayPeriod = this.resolveDayPeriod(now);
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
    const activePending = this.body?.activePendingConfirmation;
    const pendingConfirmation = activePending
      ? { title: activePending.title, voiceCommand: activePending.voiceCommand }
      : undefined;
    const state = {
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
      ...(pendingConfirmation ? { pendingConfirmation } : {}),
      ...(trimmedPausedGoal ? { pausedFlowGoal: trimmedPausedGoal } : {}),
      dateNow: now,
      currentDateTime,
      dayPeriod,
      ...gapContext,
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
      item.kind === 'visual_event'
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
    hasActionPending: boolean,
    hasVisualEvent: boolean,
  ): keyof typeof THALAMUS_REACTION_DIRECTIVES {
    let variant: keyof typeof THALAMUS_REACTION_DIRECTIVES = 'tool';
    if (hasActionPending) {
      variant = 'action_pending';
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
  ): { prompt: string; historyContent: string } {
    const blocks = this.formatQueuedContent(items);
    const hasVisualEvent = items.some((entry) => entry.kind === 'visual_event');
    const hasActionPending = items.some((entry) => entry.source === 'action_pending');
    const hasToolError = items.some(
      (entry) => entry.source === 'error' || entry.content.startsWith('[TOOL_EXECUTION_ERROR]'),
    );
    const variant = this.resolveReactionVariant(
      hasToolError,
      hasActionPending,
      hasVisualEvent,
    );
    const baseDirective = THALAMUS_REACTION_DIRECTIVES[variant];
    const continuationPrefix = isPostSpeechContinuation
      ? 'Connect smoothly from what you just said without repeating it. '
      : '';
    const directive =
      variant === 'error' || variant === 'action_pending'
        ? baseDirective
        : `${continuationPrefix}${baseDirective} ${THALAMUS_REACTION_GROUND_RULE}`;
    const latestPageTitle = [...items].reverse().find((entry) => Boolean(entry.pageTitle))?.pageTitle;
    const hasNavigated = Boolean(this.body?.hasNavigated);
    const ctx = this.formatTurnContext(
      hasNavigated,
      this.body?.requirements,
      latestPageTitle ?? this.body?.activePageTitle,
      this.body?.userName,
    );
    return {
      prompt: `${ctx}\n##\n${blocks}\n##\n<directive>\n${directive}\n</directive>`,
      historyContent: blocks,
    };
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
      isInactive: () => this.isInactive(),
      isConfirmationLocked: () => Boolean(this.body?.activePendingConfirmation),
      getResetToken: () => this.body?.hearingTurnResetToken ?? 0,
      formatStateContext: () => this.buildCurrentTurnContext(),
      buildExploreTurnDirectivePrompt: () => this.buildExploreTurnDirectivePrompt(),
      onFinalizeTurn: (fullUserText, exploring) => this.finalizeUserTurn(fullUserText, exploring),
      resolveResponseConstraint: () =>
        this.body?.isExploring
          ? THALAMUS_TURN_RESPONSE_JSON_SCHEMA
          : THALAMUS_SETUP_RESPONSE_JSON_SCHEMA,
      resolveContextualSystemInstruction: () => {
        const isExploring = Boolean(this.body?.isExploring);
        const hasIntroduced = Boolean(this.body?.hasIntroduced);
        return this.resolveSystemInstruction(
          this.body?.listenLanguage,
          isExploring,
          hasIntroduced,
        );
      },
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

  @onDispositionPresent<ThalamusSignalCommand>('pendingStreamGateCommand')
  private onStreamGateCommandPresent(cmd: ThalamusSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<ThalamusSignalCommand>('pendingLlmControlCommand')
  private onLlmControlCommandPresent(cmd: ThalamusSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<ThalamusCreateSessionCommand>('pendingLlmSessionPayload')
  private onLlmSessionPayloadPresent(cmd: ThalamusCreateSessionCommand): void {
    const seedPrompts = cmd.seedPrompts ?? this.body?.pendingSeedPrompts;
    this.pulse(LlmSignalType.CREATE_SESSION, {
      systemInstruction: this.body?.systemInstruction,
      initialPrompts: this.body?.initialPrompts ?? [],
      ...(seedPrompts ? { seedPrompts } : {}),
      language: this.body?.listenLanguage ?? DEFAULT_THALAMUS_LANGUAGE,
      policy: cmd.policy ?? this.body?.configuredPolicy ?? LlmRoutingPolicy.LOCAL_FIRST,
      intent: this.body?.configuredIntent ?? LlmIntent.CONVERSATIONAL,
      ...(cmd.recreateMode ? { recreateMode: cmd.recreateMode } : {}),
    });
  }

  @onDispositionPresent<{
    prompt: string;
    priorSpoken?: string;
    emitFields?: boolean;
    historyContent?: string;
    timestamp: number;
  }>('pendingThinkPromptPayload')
  private onThinkPromptRequested(payload: {
    prompt: string;
    priorSpoken?: string;
    emitFields?: boolean;
    historyContent?: string;
  }): void {
    const promptText = payload.prompt;
    if (promptText) {
      const emitFields =
        typeof payload.emitFields === 'boolean'
          ? payload.emitFields
          : typeof this.body?.activeEmitFields === 'boolean'
            ? this.body.activeEmitFields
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
        ? THALAMUS_TURN_RESPONSE_JSON_SCHEMA
        : THALAMUS_SETUP_RESPONSE_JSON_SCHEMA;
      const isExploring = Boolean(this.body?.isExploring);
      const hasIntroduced = Boolean(this.body?.hasIntroduced);
      const systemInstruction = this.resolveSystemInstruction(
        this.body?.listenLanguage,
        isExploring,
        hasIntroduced,
      );
      this.pulse(LlmSignalType.STREAM, {
        stream,
        intent: LlmIntent.CONVERSATIONAL,
        systemInstruction,
        initialPrompts: this.body?.initialPrompts ?? [],
        language: this.body?.listenLanguage ?? DEFAULT_THALAMUS_LANGUAGE,
        responseConstraint: constraint,
        omitResponseConstraintInput: true,
        emitFields,
        ...(payload.historyContent ? { historyContent: payload.historyContent } : {}),
      });
    }
  }

  @onDispositionPresent<ThalamusAppendPayload>('pendingAppendPayload')
  private onAppendPayloadPresent(payload: ThalamusAppendPayload): void {
    if (payload.content) {
      this.pulse(LlmSignalType.APPEND, payload);
    }
  }

  @onDispositionPresent<{ stream: unknown; token: string }>('pendingLlmStream')
  private onUserStreamPresent(envelope: { stream: unknown; token: string }): void {
    const isExploring = Boolean(this.body?.isExploring);
    const hasIntroduced = Boolean(this.body?.hasIntroduced);
    const systemInstruction = this.resolveSystemInstruction(
      this.body?.listenLanguage,
      isExploring,
      hasIntroduced,
    );
    const constraint = this.body?.isExploring
      ? THALAMUS_TURN_RESPONSE_JSON_SCHEMA
      : THALAMUS_SETUP_RESPONSE_JSON_SCHEMA;
    this.pulse(LlmSignalType.STREAM, {
      stream: envelope.stream,
      intent: LlmIntent.CONVERSATIONAL,
      systemInstruction,
      initialPrompts: this.body?.initialPrompts ?? [],
      language: this.body?.listenLanguage ?? DEFAULT_THALAMUS_LANGUAGE,
      responseConstraint: constraint,
      omitResponseConstraintInput: true,
    });
  }

  @onDispositionPresent<ThalamusSignalCommand>('pendingSessionMemoryCommand')
  private onSessionMemoryCommandPresent(cmd: ThalamusSignalCommand): void {
    this.pulse(cmd.signal, cmd.payload);
  }

  @onDispositionPresent<{ stream: unknown; streamId: string }>('pendingSpeechStream')
  private onSpeechStreamPresent(envelope: { stream: unknown; streamId: string }): void {
    this.pulse(SignalType.SPEECH_STREAM, { stream: envelope.stream, timestamp: Date.now() });
  }

  @onDispositionPresent<{ text: string; timestamp: number }>('pendingSpeakPayload')
  private onSpeakRequested(payload: { text: string; timestamp: number }): void {
    if (payload.text) {
      this.pulse(SignalType.SPEAK, { text: payload.text, timestamp: payload.timestamp });
    }
  }

  @onDispositionChanged<ThalamusTaskAim | null>('activeTaskAim')
  private onActiveTaskAimChanged(
    current?: ThalamusTaskAim | null,
    previous?: ThalamusTaskAim | null,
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

  @onDispositionPresent<ThalamusPipModeResult>('pendingPipModePayload')
  private onPipModeRequested(payload: ThalamusPipModeResult): void {
    this.pulse(SignalType.PIP_MODE, payload);
  }

  @onDispositionPresent<ThalamusConfirmationDecision>('pendingConfirmationDecision')
  private onConfirmationDecisionPresent(decision: ThalamusConfirmationDecision): void {
    this.pulse(SignalType.CONFIRMATION_DECISION, decision);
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
      language: this.body?.listenLanguage ?? DEFAULT_THALAMUS_LANGUAGE,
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
