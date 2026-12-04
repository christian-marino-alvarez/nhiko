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
  DEFAULT_QUOTA_ROTATION_RATIO,
  SignalType as SessionMemorySignalType,
} from '@nhiko/capability-session-memory/constants';
import { OffscreenSessionMemory } from '@nhiko/capability-session-memory/engine/offscreen';
import {
  appendConversationTurn,
  resolveExploreTransitionPlan,
} from '@nhiko/capability-session-memory/helpers';
import type {
  SessionActiveContext,
  SessionMemoryHydratedResult,
  SessionMemoryRotationReadyResult,
  SessionStateName,
  SessionTurn,
} from '@nhiko/capability-session-memory/types';
import { SignalType as HearingSignalType } from '@nhiko/uca-hearing/constants';
import { OffscreenHearingUca } from '@nhiko/uca-hearing/engine/offscreen';
import type { HearingStreamResult, TranscriptDelta } from '@nhiko/uca-hearing/types';
import {
  DataType as LlmDataType,
  LlmIntent,
  LlmRoutingPolicy,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import type {
  LlmIntentResult,
  LlmQuotaResult,
  LlmStreamedResult,
} from '@nhiko/uca-llm/types';
import {
  BRAIN_EVALUATE_TURN_PURPOSE,
  BRAIN_PAGE_LOAD_SUMMARY_PURPOSE,
  BRAIN_REASONING_PURPOSE,
  DataType as BrainDataType,
  SignalType as BrainSignalType,
} from '@nhiko/uca-brain/constants';
import { OffscreenBrainUca } from '@nhiko/uca-brain/engine/offscreen';
import type {
  BrainCompletedResult,
  BrainFailedResult,
  BrainSyncUpdatedResult,
} from '@nhiko/uca-brain/types';
import type {
  NavigationPageChangedResult,
  NavigationSessionData,
  NavigationSessionUpdatedResult,
} from '@nhiko/uca-navigation/types';
import { SignalType as VoiceSignalType } from '@nhiko/uca-voice/constants';
import { OffscreenVoiceUca } from '@nhiko/uca-voice/engine/offscreen';
import {
  ASSISTANT_ERROR_RECOVERY_SPEECH_BY_LANGUAGE,
  BARGE_IN_INTERRUPTION_DIRECTIVE,
  DataType,
  DEFAULT_LANGUAGE,
  PIP_CLOSE_FAREWELL_SPEECH_BY_LANGUAGE,
  PIP_OPEN_TRANSITION_SPEECH,
  PIP_REOPEN_RESUME_DIRECTIVE,
  SignalType,
  USER_DATA_SNAPSHOT_EVENT,
  TURN_INFERENCE_MARKER,
} from '../constants.mjs';
import {
  ASSISTANT_SETUP_RESPONSE_JSON_SCHEMA,
  ASSISTANT_TURN_RESPONSE_JSON_SCHEMA,
  formatNavigationUpdateForAssistant,
  resolveContextualSystemInstruction,
} from '../helpers.mjs';
import { assistantSpeakPayloadSchema } from '../schema.mjs';
import type {
  AssistantBody,
  AssistantConfigurePayload,
  AssistantDownloadPayload,
  AssistantListenPayload,
  AssistantPreparePayload,
  AssistantSpeakPayload,
  AssistantThinkPayload,
  AssistantWaitPayload,
  ConversationSession,
  PendingBrainReactionItem,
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
    'Own the single-state conversational session (Sistema 1), incremental local LLM context, Voice TTS, Hearing, SessionMemory, and unified cloud OffscreenBrainUca (Sistema 2)';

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
      BrainSignalType.COMPLETED,
      BrainSignalType.PAGE_CHANGED,
      BrainSignalType.SESSION_UPDATED,
      BrainSignalType.SYNC_UPDATED,
      BrainSignalType.CANCELLED,
      BrainSignalType.FAILED,
    ],
    inputs: [
      ...(BaseAssistantUca.disposition.inputs ?? []).filter(
        (input: Port) =>
          input.signal !== LlmSignalType.STATUS &&
          input.signal !== LlmSignalType.SESSION_CREATED &&
          input.signal !== LlmSignalType.STREAMED &&
          input.signal !== LlmSignalType.RESPONSE &&
          input.signal !== LlmSignalType.ERROR &&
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
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'Recover safely on LLM stream/inference errors without stalling Explore listening',
        handler: OffscreenAssistantUca.prototype.handleOffscreenLlmError,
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
        description: 'Handle resolved Sistema 1 turn intent and dispatch unified Brain turn',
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
        description: 'Hydrate Assistant session memory and saved requirements',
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
        signal: BrainSignalType.COMPLETED,
        type: BrainDataType.COMPLETED_RESULT,
        description: 'React to completed tool, page summary, or reasoning results from OffscreenBrainUca',
        handler: OffscreenAssistantUca.prototype.handleBrainCompleted,
      },
      {
        signal: BrainSignalType.PAGE_CHANGED,
        type: BrainDataType.PAGE_CHANGED_RESULT,
        description: 'Hydrate Assistant context from settled assisted or manual page visit without interrupting speech',
        handler: OffscreenAssistantUca.prototype.handleBrainPageChanged,
      },
      {
        signal: BrainSignalType.SESSION_UPDATED,
        type: BrainDataType.SESSION_UPDATED_RESULT,
        description: 'Sync NavigationSession active tab/window references into Assistant disposition',
        handler: OffscreenAssistantUca.prototype.handleBrainSessionUpdated,
      },
      {
        signal: BrainSignalType.SYNC_UPDATED,
        type: BrainDataType.SYNC_UPDATED_RESULT,
        description: 'Mirror nhiko:navigation:sync pendingAssistantInference flag into Assistant disposition',
        handler: OffscreenAssistantUca.prototype.handleBrainSyncUpdated,
      },
      {
        signal: BrainSignalType.CANCELLED,
        type: BrainDataType.CANCELLED_RESULT,
        description: 'Clear pending navigation state after user or PiP cancellation',
        handler: OffscreenAssistantUca.prototype.handleBrainCancelled,
      },
      {
        signal: BrainSignalType.FAILED,
        type: BrainDataType.FAILED_RESULT,
        description: 'React to unified Brain planning, execution, or navigation errors without interrupting speech',
        handler: OffscreenAssistantUca.prototype.handleBrainFailed,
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
        signal: BrainSignalType.TURN,
        type: BrainDataType.TURN_PAYLOAD,
        description: 'Delegate unified Sistema 2 turn planning, tool execution, and reasoning to OffscreenBrainUca',
      },
      {
        signal: BrainSignalType.CANCEL,
        type: BrainDataType.CANCEL_PAYLOAD,
        description: 'Cancel active Brain work on barge-in (preserving persistence) or PiP close',
      },
      {
        signal: BrainSignalType.SET_SYNC,
        type: BrainDataType.SET_SYNC_PAYLOAD,
        description: 'Set or clear pendingAssistantInference flag in nhiko:navigation:sync Storage via Brain',
      },
      {
        signal: CommunicationSignalType.GET,
        type: CommunicationDataType.GET_PAYLOAD,
        description: 'Hydrate persisted cross-context user-data snapshot on Offscreen startup',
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
      this.addToCatalog(OffscreenBrainUca, {
        source: `${this.id}:${OffscreenBrainUca.__ID__}`,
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

  private getSessionDialogs(): SessionTurn[] {
    return this.body?.assistantSession?.dialogs ?? this.body?.conversationTurns ?? [];
  }

  private resolveUpdatedAssistantSession(updates: {
    status?: SessionStateName;
    goal?: string;
    summary?: string;
    activeContext?: Partial<SessionActiveContext>;
    dialogs?: SessionTurn[];
  }): ConversationSession {
    const prev = this.body?.assistantSession;
    const resolvedSummary = updates.summary ?? prev?.summary ?? this.body?.sessionSummary;
    const nextGoal = updates.goal ?? prev?.goal ?? '';
    const nextStatus: SessionStateName = updates.status ?? prev?.status ?? 'active';
    const nextDialogs = updates.dialogs ?? prev?.dialogs ?? this.body?.conversationTurns ?? [];
    const resolvedPageTitle =
      updates.activeContext?.pageTitle !== undefined
        ? updates.activeContext.pageTitle.trim()
        : (prev?.activeContext?.pageTitle?.trim() ?? '');
    const resolvedPageFacts =
      updates.activeContext?.pageFacts !== undefined
        ? updates.activeContext.pageFacts.trim()
        : (prev?.activeContext?.pageFacts?.trim() ?? '');
    const resolvedOpenQuestion =
      updates.activeContext?.openQuestion !== undefined
        ? updates.activeContext.openQuestion.trim()
        : (prev?.activeContext?.openQuestion?.trim() ?? '');
    const mergedActiveContext: SessionActiveContext = {
      ...(resolvedPageTitle ? { pageTitle: resolvedPageTitle } : {}),
      ...(resolvedPageFacts ? { pageFacts: resolvedPageFacts } : {}),
      ...(resolvedOpenQuestion ? { openQuestion: resolvedOpenQuestion } : {}),
    };
    const hasActiveContext = Object.keys(mergedActiveContext).length > 0;
    const now = Date.now();

    return {
      id: prev?.id ?? `assistant_${now}`,
      goal: nextGoal,
      status: nextStatus,
      timestamp: now,
      ...(resolvedSummary !== undefined ? { summary: resolvedSummary } : {}),
      ...(hasActiveContext ? { activeContext: mergedActiveContext } : {}),
      dialogs: nextDialogs,
    };
  }

  private buildRecordedTurnPatch(
    role: 'user' | 'assistant',
    rawText: string,
    sessionUpdates?: {
      status?: SessionStateName;
      goal?: string;
      activeContext?: Partial<SessionActiveContext>;
    },
  ): Partial<AssistantBody> {
    const nextTurns = appendConversationTurn(this.getSessionDialogs(), role, rawText);
    const trimmedText = rawText.trim();
    const openQuestionUpdate =
      role === 'assistant'
        ? { openQuestion: trimmedText.includes('?') ? trimmedText : '' }
        : {};
    const activeContextUpdate: Partial<SessionActiveContext> | undefined =
      sessionUpdates?.activeContext || role === 'assistant'
        ? {
            ...openQuestionUpdate,
            ...(sessionUpdates?.activeContext ?? {}),
          }
        : undefined;
    return nextTurns
      ? {
          conversationTurns: nextTurns,
          assistantSession: this.resolveUpdatedAssistantSession({
            ...sessionUpdates,
            ...(activeContextUpdate ? { activeContext: activeContextUpdate } : {}),
            dialogs: nextTurns,
          }),
        }
      : {};
  }

  private recordConversationTurn(role: 'user' | 'assistant', rawText: string): void {
    const patch: Partial<AssistantBody> = this.buildRecordedTurnPatch(role, rawText);
    if (patch.conversationTurns) {
      this.updateDisposition(patch);
    }
  }

  private mergeDefinedRequirements(
    prev: Record<string, unknown> | undefined,
    next: Record<string, unknown> | undefined,
  ): Record<string, unknown> {
    const merged: Record<string, unknown> = { ...(prev ?? {}) };
    const entries = next && typeof next === 'object' && !Array.isArray(next) ? Object.entries(next) : [];
    for (const [key, value] of entries) {
      if (value !== undefined && value !== null && value !== '') {
        merged[key] = value;
      }
    }
    return merged;
  }

  private buildRequirementsSavedContext(
    reqOverride?: Record<string, unknown>,
  ): Array<{ key: string; value: unknown }> {
    const req = reqOverride ?? this.body?.requirements;
    const isReqRecord = Boolean(req && typeof req === 'object' && !Array.isArray(req));
    const entries: Array<[string, unknown]> = isReqRecord
      ? [
          ['operation', req!.operation],
          ['building_type', req!.buildingType],
          ['min_square_meters', req!.minAreaM2],
          ['min_rooms', req!.minRooms],
          ['zone', req!.zones],
          ['max_price', req!.maxPrice],
          ['min_bathrooms', req!.minBathrooms],
          ['property_types', req!.propertyTypes],
          ['must_have', req!.mustHave],
          ['deal_breakers', req!.dealBreakers],
        ]
      : [];
    const saved: Array<{ key: string; value: unknown }> = [];
    for (const [key, value] of entries) {
      const hasValue = Array.isArray(value)
        ? value.length > 0
        : value !== undefined && value !== null && value !== '';
      if (hasValue) {
        saved.push({ key, value });
      }
    }
    return saved;
  }

  private buildTurnContextState(
    overrideActivePageTitle?: string | null,
    reqOverride?: Record<string, unknown>,
  ): {
    contextJson: string;
    hasNavigated: boolean;
  } {
    const hasNavigated = Boolean(
      this.body?.hasNavigated || (this.body?.activePageTitle?.trim().length ?? 0) > 0,
    );
    const requirementsSaved = this.buildRequirementsSavedContext(reqOverride);
    const contextObj: Record<string, unknown> = {
      hasNavigated,
      requirementsSaved,
    };
    const rawPageTitle =
      overrideActivePageTitle !== undefined
        ? (overrideActivePageTitle ?? '')
        : (this.body?.activePageTitle ?? '');
    const pageTitle = rawPageTitle.trim();
    if (pageTitle.length > 0) {
      contextObj.activePageTitle = pageTitle;
    }
    return {
      contextJson: JSON.stringify(contextObj),
      hasNavigated,
    };
  }

  private formatTurnContext(
    overrideActivePageTitle?: string | null,
    reqOverride?: Record<string, unknown>,
  ): string {
    const { contextJson } = this.buildTurnContextState(overrideActivePageTitle, reqOverride);
    return `<context>\n${contextJson}\n</context>`;
  }

  private buildExploreTurnDirective(hasNavigated: boolean): string {
    const directive = !hasNavigated
      ? 'If <user> specifies a search goal and target area, asks to search or open a site, or agrees to your prior offer: reply in ONE warm spoken sentence (8 to 15 words) acknowledging their request and signaling you are looking it up, following ASSISTANT_RULES.language and ASSISTANT_RULES.style with no question mark. Otherwise ask casually in one natural sentence for the missing goal or target area while respecting ASSISTANT_RULES.persona. Set reasoning to true ONLY when the user explicitly requests quantitative comparisons, valuations, or financial calculations.'
      : 'If <user> requests a browser action, updates criteria, asks for alternatives after ruling out options, asks what is visually shown on screen, or agrees to your prior offer: reply in ONE warm spoken sentence (8 to 16 words) acknowledging the request and signaling you are handling or inspecting it visually, following ASSISTANT_RULES.language, ASSISTANT_RULES.style, and ASSISTANT_RULES.limits with no question mark. Otherwise respond naturally as ASSISTANT_RULES.persona synthesizing ALL relevant entries visible across Facts and Links in [PAGE_LOADED_SUMMARY] or [TOOL_EXECUTION_SUCCESS] in 1 to 2 spoken sentences, closing with one brief tailored follow-up question when helpful. Set reasoning to true ONLY when the user explicitly requests quantitative comparisons, valuations, or financial calculations.';
    return `<directive>\n${directive}\n</directive>`;
  }

  private buildExploreTurnDirectivePrompt(): string {
    const state = this.buildTurnContextState();
    return this.buildExploreTurnDirective(state.hasNavigated);
  }

  private buildContextPrefixedPrompt(
    bodyBlock: string,
    overrideActivePageTitle?: string | null,
  ): string {
    const ctx = this.formatTurnContext(overrideActivePageTitle);
    return ctx
      ? `${ctx}\n##\n${bodyBlock}\n##\n${TURN_INFERENCE_MARKER}`
      : `${bodyBlock}\n##\n${TURN_INFERENCE_MARKER}`;
  }

  private matchesTrailingEchoWindow(prev: string, curr: string, elapsedMs: number): boolean {
    const normalize = (value: string) =>
      value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[¿?¡!.,;:]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const prevNorm = normalize(prev);
    const currNorm = normalize(curr);
    const prevTokens = prevNorm.split(' ').filter((w) => w.length >= 2);
    const currTokens = currNorm.split(' ').filter((w) => w.length >= 2);
    const minLen = Math.min(prevTokens.length, currTokens.length);
    const prevSet = new Set(prevTokens);
    const overlapRatio =
      minLen >= 3 ? currTokens.filter((w) => prevSet.has(w)).length / minLen : 0;
    return (
      elapsedMs <= 2000 &&
      currNorm.length > 0 &&
      (prevNorm.endsWith(currNorm) || overlapRatio >= 0.65)
    );
  }

  private isTrailingSttEcho(trimmed: string, now: number): boolean {
    const prev = this.body?.lastUserTranscript?.trim() ?? '';
    const prevAt = this.body?.lastUserTranscriptAt ?? 0;
    const isThinkingUnanswered = this.body?.status === 'thinking';
    const isEcho =
      isThinkingUnanswered &&
      prev.length > 0 &&
      prevAt > 0 &&
      this.matchesTrailingEchoWindow(prev, trimmed, now - prevAt);
    if (isEcho) {
      console.log('[OffscreenAssistant] 🔇 Skipping trailing STT echo:', trimmed);
    }
    return isEcho;
  }

  private buildClearNavSyncPatch(reason: string): Partial<AssistantBody> {
    return {
      pendingNavigationInference: false,
      pendingNavigationSyncReason: null,
      pendingBrainSetSyncPayload: {
        pendingAssistantInference: false,
        reason,
      },
      brainSetSyncEventId: (this.body?.brainSetSyncEventId ?? 0) + 1,
    };
  }

  private buildStagedBrainTurnPayload(
    trimmed: string,
    now: number,
    priorTurns: ReturnType<OffscreenAssistantUca['getSessionDialogs']>,
  ): {
    payload: NonNullable<AssistantBody['stagedBrainTurnPayload']>;
    previousAssistantQuestion?: string;
  } {
    const priorAssistantTurn = [...priorTurns]
      .reverse()
      .find((turn) => turn.role === 'assistant');
    const nextTurnEventId = (this.body?.brainTurnEventId ?? 0) + 1;
    const rawPriorAssistant = priorAssistantTurn?.text?.trim() || this.body?.lastAssistantQuestion;
    const previousAssistantQuestion =
      rawPriorAssistant && rawPriorAssistant.includes('?') ? rawPriorAssistant : undefined;
    const activePageTitle = this.body?.activePageTitle?.trim();
    const currentRequirements = this.body?.requirements;
    const recentDialogs = priorTurns.slice(-4).map((turn) => ({
      role: turn.role,
      text: turn.text,
    }));

    return {
      previousAssistantQuestion,
      payload: {
        turnId: `turn_${now}_${nextTurnEventId}`,
        language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
        userMessage: trimmed,
        ...(previousAssistantQuestion ? { previousAssistantQuestion } : {}),
        ...(activePageTitle ? { activePageTitle } : {}),
        ...(currentRequirements && Object.keys(currentRequirements).length > 0
          ? { requirements: currentRequirements }
          : {}),
        ...(recentDialogs.length > 0 ? { recentDialogs } : {}),
        timestamp: now,
      },
    };
  }

  private buildExploreFinalizePatch(trimmed: string, now: number): Partial<AssistantBody> {
    const priorTurns = this.getSessionDialogs();
    const currentGoal = this.body?.assistantSession?.goal?.trim() || trimmed;
    const turnPatch = this.buildRecordedTurnPatch('user', trimmed, { goal: currentGoal });
    const staged = this.buildStagedBrainTurnPayload(trimmed, now, priorTurns);

    return {
      lastUserTranscript: trimmed,
      lastUserTranscriptAt: now,
      lastAssistantQuestion: staged.previousAssistantQuestion,
      stagedBrainTurnPayload: staged.payload,
      ...(this.body?.pendingNavigationInference
        ? this.buildClearNavSyncPatch('consumed-by-user-turn')
        : {}),
      ...turnPatch,
    };
  }

  private buildActiveFinalizeTurnPatch(
    trimmed: string,
    isExploring: boolean,
    now: number,
  ): Partial<AssistantBody> {
    const queuedBrainContent = this.formatQueuedBrainContent(this.body?.pendingBrainQueue ?? []);
    const shouldCancelInFlightVoice =
      this.body?.status === 'thinking' || this.body?.status === 'speaking';
    return {
      status: 'thinking',
      isUserSpeaking: false,
      interrupted: false,
      pendingBrainQueue: [],
      pendingBargeInAppendContent: null,
      ...(shouldCancelInFlightVoice
        ? { voiceStopRequestId: (this.body?.voiceStopRequestId ?? 0) + 1 }
        : {}),
      ...(isExploring && queuedBrainContent.length > 0
        ? {
            pendingAppendPayload: { content: queuedBrainContent, role: 'user' as const },
            appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
          }
        : {}),
      thoughtPrompt: trimmed,
      ...(isExploring ? this.buildExploreFinalizePatch(trimmed, now) : {}),
    };
  }

  private finalizeUserTurn(userText: string, isExploring: boolean): boolean {
    const trimmed = userText.trim();
    let shouldSkipTurn = false;
    if (trimmed) {
      const now = Date.now();
      shouldSkipTurn = Boolean(isExploring && this.isTrailingSttEcho(trimmed, now));
      this.updateDisposition(
        shouldSkipTurn
          ? { isUserSpeaking: false }
          : this.buildActiveFinalizeTurnPatch(trimmed, isExploring, now),
      );
    }
    return shouldSkipTurn;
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

      const deferredThink =
        !this.body?.sessionRequested && this.body?.pendingThinkAfterSession
          ? this.body.pendingThinkAfterSession
          : null;
      const shouldSetReady =
        isReady && !isBusyOrPreparing && !shouldPrewarm && !deferredThink;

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
          : shouldSetReady
            ? { status: 'ready', ...this.resolveVoiceSetupPatch() }
            : {}),
        ...(isReady && deferredThink
          ? {
              pendingThinkAfterSession: null,
              ...this.buildDiscreteThinkPatch(deferredThink.prompt, deferredThink.priorSpoken),
            }
          : {}),
      });
    }

  private buildPipOpenedExplorePatch(lang: string): Partial<AssistantBody> {
    const plan = resolveExploreTransitionPlan({
      language: lang,
      hasInitializedExploreSession: this.body?.hasInitializedExploreSession,
      existingSummary: this.body?.sessionSummary,
      goal: this.body?.assistantSession?.goal,
      requirements: this.body?.requirements,
      activeContext: this.body?.assistantSession?.activeContext,
      dialogs: this.getSessionDialogs(),
    });
    const nextSession = this.resolveUpdatedAssistantSession({
      status: 'active',
      summary: plan.exploreSummary,
      dialogs: plan.hasExistingExploreSession ? plan.retainedTurns : [],
    });
    const hasHistory =
      plan.hasExistingExploreSession ||
      Boolean(this.body?.sessionSummary?.trim()) ||
      Boolean(this.body?.assistantSession?.activeContext?.pageTitle) ||
      this.hasSavedRequirements();
    const summaryLine = plan.exploreSummary
      ? `\n[SESSION_SUMMARY]: ${plan.exploreSummary}`
      : '';
    const resumePrompt = `${this.formatTurnContext()}${summaryLine}\n##\n<directive>\n${PIP_REOPEN_RESUME_DIRECTIVE}\n</directive>`;
    const startupPatch: Partial<AssistantBody> = hasHistory
      ? {
          status: 'thinking',
          activeExpectIntent: false,
          speechText: undefined,
          pendingPriorSpokenText: undefined,
          thoughtPriorSpokenText: undefined,
          pendingThinkAfterSession: { prompt: resumePrompt },
        }
      : {
          status: 'speaking',
          activeExpectIntent: false,
          speechText: PIP_OPEN_TRANSITION_SPEECH,
          pendingPriorSpokenText: PIP_OPEN_TRANSITION_SPEECH,
          thoughtPriorSpokenText: undefined,
          pendingThinkAfterSession: null,
          speakRequestId: (this.body?.speakRequestId ?? 0) + 1,
        };

    return {
      isExploring: true,
      isPipClosed: false,
      isMuted: false,
      hasIntroduced: true,
      hasInitializedExploreSession: true,
      hasNavigated: Boolean(this.body?.assistantSession?.activeContext?.pageTitle),
      activePageTitle: this.body?.assistantSession?.activeContext?.pageTitle,
      stagedBrainTurnPayload: null,
      pendingBrainQueue: [],
      pendingBargeInAppendContent: null,
      pendingQuotaRotation: null,
      pendingQuotaRotationOverflow: false,
      lastAppendedNavigationSignature: null,
      ...this.buildClearNavSyncPatch('pip-opened'),
      systemInstruction: this.resolveSystemInstruction(lang, true),
      initialPrompts: [],
      configuredPolicy: LlmRoutingPolicy.REMOTE_FIRST,
      configuredIntent: LlmIntent.CONVERSATIONAL,
      sessionSummary: plan.exploreSummary,
      pendingSummaryInject: false,
      pendingSeedPrompts: plan.seedPrompts,
      assistantSession: nextSession,
      ...(plan.hasExistingExploreSession ? {} : { conversationTurns: [] }),
      sessionRecreateMode: plan.recreateMode,
      sessionRotateRequestId: (this.body?.sessionRotateRequestId ?? 0) + 1,
      ...startupPatch,
    };
  }

  private isAssistantInactive(): boolean {
    return Boolean(this.body?.isPipClosed || this.body?.isMuted);
  }

  private hasSavedRequirements(): boolean {
    const req = this.body?.requirements;
    let hasSaved = Boolean(this.body?.hasSavedUserData);
    if (!hasSaved && req && typeof req === 'object') {
      hasSaved = Object.keys(req).some((key) => {
        const val = key !== 'updatedAt' ? req[key] : undefined;
        return Array.isArray(val) ? val.length > 0 : Boolean(val);
      });
    }
    return hasSaved;
  }

  private resolvePipCloseFarewellSpeech(lang?: string): string {
    const langKey = (lang ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE)
      .split('-')[0]
      ?.toLowerCase();
    return (
      (langKey ? PIP_CLOSE_FAREWELL_SPEECH_BY_LANGUAGE[langKey] : undefined) ??
      PIP_CLOSE_FAREWELL_SPEECH_BY_LANGUAGE.es
    );
  }

  private buildPipClosedThinkPatch(lang: string): Partial<AssistantBody> {
    const wasMuted = Boolean(this.body?.isMuted);
    const farewellSpeech = this.resolvePipCloseFarewellSpeech(lang);
    const speechPatch: Partial<AssistantBody> = wasMuted
      ? {
          status: 'waiting',
          speechText: undefined,
        }
      : {
          status: 'speaking',
          speechText: farewellSpeech,
          lastAssistantSpeech: farewellSpeech,
          speakRequestId: (this.body?.speakRequestId ?? 0) + 1,
        };
    return {
      isExploring: false,
      isPipClosed: true,
      isMuted: false,
      interrupted: false,
      isUserSpeaking: false,
      activeExpectIntent: false,
      ...speechPatch,
      systemInstruction: this.resolveSystemInstruction(lang, false, Boolean(this.body?.hasIntroduced)),
      initialPrompts: this.resolveInitialPrompts(lang),
      configuredPolicy: LlmRoutingPolicy.LOCAL_FIRST,
      configuredIntent: LlmIntent.CONVERSATIONAL,
      configureRequestId: (this.body?.configureRequestId ?? 0) + 1,
      sessionRequested: true,
      sessionRecreateMode: 'reset',
      pendingSeedPrompts: undefined,
      sessionRotateRequestId: (this.body?.sessionRotateRequestId ?? 0) + 1,
      stagedBrainTurnPayload: null,
      pendingBrainQueue: [],
      pendingBargeInAppendContent: null,
      pendingNavigationInference: false,
      pendingNavigationSyncReason: null,
      pendingQuotaRotatePayload: null,
      pendingQuotaRotation: null,
      pendingQuotaRotationOverflow: false,
      sessionRotationResetId: (this.body?.sessionRotationResetId ?? 0) + 1,
      pendingPriorSpokenText: undefined,
      pendingThinkAfterSession: null,
    };
  }

  private buildDiscreteThinkPatch(
    promptText: string,
    priorSpoken?: string,
  ): Partial<AssistantBody> {
    return {
      status: 'thinking',
      activeExpectIntent: false,
      pendingPriorSpokenText: undefined,
      thoughtPriorSpokenText: priorSpoken || undefined,
      thoughtPrompt: promptText,
      thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
    };
  }

  private handleOffscreenThink(signal: Signal): void {
    const payload = this.extractPayload<AssistantThinkPayload>(signal.value);
    const promptText = payload?.prompt ?? '';
    const isPipClosedPrompt =
      promptText.includes('"action":"pip_closed"') ||
      promptText.includes('"action": "pip_closed"');
    const isPipOpenedPrompt =
      promptText.includes('"action":"pip_opened"') ||
      promptText.includes('"action": "pip_opened"');
    const lang = this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const priorSpoken = this.body?.pendingPriorSpokenText?.trim();
    const patch =
      isPipOpenedPrompt && !this.body?.isExploring
        ? this.buildPipOpenedExplorePatch(lang)
        : isPipClosedPrompt
          ? this.buildPipClosedThinkPatch(lang)
          : this.buildDiscreteThinkPatch(promptText, priorSpoken);

    this.updateDisposition(patch);
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleStorageCheckSuitability(signal);
    this.handleStorageConfigure(signal as Signal<AssistantConfigurePayload>);
    this.handleStorageDownload(signal as Signal<AssistantDownloadPayload>);
    this.handleStoragePrepare(signal as Signal<AssistantPreparePayload>);
    this.handleStorageListen(signal as Signal<AssistantListenPayload>);
    this.handleStorageThink(signal as Signal<AssistantThinkPayload>);
    this.handleStorageSpeak(signal as Signal<AssistantSpeakPayload>);
    this.handleStorageWait(signal as Signal<AssistantWaitPayload>);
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
    if (!this.isAssistantInactive()) {
      const listenPatch = this.buildListenDispositionPatch(signal.value);
      this.updateDisposition({
        ...listenPatch,
        hasIntroduced: true,
        hearingStartRequestId: (this.body?.hearingStartRequestId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged<AssistantWaitPayload>(SignalType.WAIT)
  private handleStorageWait(signal: Signal<AssistantWaitPayload>): void {
    const muted = signal.value?.muted;
    const isPipOpen = !this.body?.isPipClosed;
    let patch: Partial<AssistantBody> | null = null;

    if (typeof muted === 'boolean' && isPipOpen && muted) {
      patch = {
        isMuted: true,
        status: 'waiting',
        interrupted: false,
        isUserSpeaking: false,
        voiceStopRequestId: (this.body?.voiceStopRequestId ?? 0) + 1,
        muteLlmCancelEventId: (this.body?.muteLlmCancelEventId ?? 0) + 1,
        stagedBrainTurnPayload: null,
        pendingBrainQueue: [],
        pendingBargeInAppendContent: null,
        pendingNavigationInference: false,
        pendingNavigationSyncReason: null,
      };
    } else if (typeof muted === 'boolean' && isPipOpen && this.body?.isExploring) {
      patch = {
        isMuted: false,
        status: 'listening',
        hearingStartRequestId: (this.body?.hearingStartRequestId ?? 0) + 1,
        ...this.buildClearNavSyncPatch('assistant-unmuted'),
      };
    }

    if (patch) {
      this.updateDisposition(patch);
    }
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
      this.updateDisposition({
        hasSavedUserData: hasAnySavedData,
        ...(hasSavedRequirements && req
          ? { requirements: this.mergeDefinedRequirements(this.body?.requirements, req) }
          : {}),
      });
    }
  }

  protected override resolveResponseConstraint(_expectIntent?: boolean): Record<string, unknown> {
    return this.body?.isExploring
      ? ASSISTANT_TURN_RESPONSE_JSON_SCHEMA
      : ASSISTANT_SETUP_RESPONSE_JSON_SCHEMA;
  }

  protected override resolveEffectiveSystemInstruction(): string {
    return this.resolveContextualSystemInstruction();
  }

  private resolveContextualSystemInstruction(): string {
    const resolved = this.resolveSystemInstruction(
      this.body?.listenLanguage,
      Boolean(this.body?.isExploring),
      Boolean(this.body?.hasIntroduced),
    );
    return resolveContextualSystemInstruction({
      baseInstruction: resolved,
      hasIntroduced: this.body?.hasIntroduced,
      language: this.body?.listenLanguage,
    });
  }

  private createBargeInInspector(): TransformStream<TranscriptDelta, TranscriptDelta> {
    return createBargeInInspectorTransform({
      isUserSpeaking: () => Boolean(this.body?.isUserSpeaking),
      isAssistantSpeaking: () => this.body?.status === 'speaking',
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
      formatStateContext: () => this.formatTurnContext(),
      buildExploreTurnDirectivePrompt: () => this.buildExploreTurnDirectivePrompt(),
      onFinalizeTurn: (fullUserText, exploring) =>
        this.finalizeUserTurn(fullUserText, exploring),
      resolveResponseConstraint: () => this.resolveResponseConstraint(Boolean(this.body?.isExploring)),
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
    const isInterruptible = currentStatus === 'speaking' || currentStatus === 'thinking';

    if (isInterruptible) {
      const shouldClearPendingNav = Boolean(this.body?.pendingNavigationInference);
      const queuedBrainContent = this.formatQueuedBrainContent(
        this.body?.pendingBrainQueue ?? [],
      );
      this.updateDisposition({
        status: 'listening',
        interrupted: true,
        pendingBrainQueue: [],
        pendingBargeInAppendContent: queuedBrainContent || null,
        ...(shouldClearPendingNav
          ? {
              pendingNavigationInference: false,
              pendingNavigationSyncReason: null,
              pendingBrainSetSyncPayload: {
                pendingAssistantInference: false,
                reason: 'consumed-by-barge-in',
              },
              brainSetSyncEventId: (this.body?.brainSetSyncEventId ?? 0) + 1,
            }
          : {}),
        stagedBrainTurnPayload: null,
        pendingBrainCancelPayload: {
          reason: 'barge-in',
          preservePersistence: true,
        },
        brainCancelEventId: (this.body?.brainCancelEventId ?? 0) + 1,
        hearingTurnResetToken: (this.body?.hearingTurnResetToken ?? 0) + 1,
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
      isUserSpeaking: false,
      speakingTimestamp: Date.now(),
      hearingTurnResetToken: (this.body?.hearingTurnResetToken ?? 0) + 1,
    });
  }

  private handleVoiceStopped(_signal: Signal): void {
    this.updateDisposition({
      interrupted: false,
      speechText: undefined,
      pendingBargeInAppendContent: null,
    });
  }

  private buildPostSpeechBrainQueuePatch(
    queuedBrainItems: PendingBrainReactionItem[],
    shouldClearStaleNavSync: boolean,
    askedOpenQuestion: boolean,
  ): { status: 'thinking' | 'listening'; patch: Partial<AssistantBody> } {
    const clearNavPatch = shouldClearStaleNavSync
      ? this.buildClearNavSyncPatch('drained-with-brain-queue')
      : {};
    const isPassiveVisualOnly = queuedBrainItems.every(
      (item) => item.source === 'assisted_visual' || item.source === 'user_scroll',
    );
    let result: { status: 'thinking' | 'listening'; patch: Partial<AssistantBody> };

    if (askedOpenQuestion && isPassiveVisualOnly) {
      const content = queuedBrainItems.map((item) => item.content).join('\n##\n');
      result = {
        status: 'listening',
        patch: {
          pendingBrainQueue: [],
          ...clearNavPatch,
          pendingAppendPayload: {
            content,
            role: 'user' as const,
          },
          appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
        },
      };
    } else {
      const thoughtPrompt = this.buildQueuedBrainReactionPrompt(queuedBrainItems, true);
      result = {
        status: 'thinking',
        patch: {
          pendingBrainQueue: [],
          ...clearNavPatch,
          activeExpectIntent: false,
          thoughtPrompt,
          thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
        },
      };
    }

    return result;
  }

  private buildPostSpeechContinuationPatch(
    canDrainPostSpeech: boolean,
    askedOpenQuestion: boolean,
  ): {
    status: 'speaking' | 'thinking' | 'listening' | 'waiting';
    patch: Partial<AssistantBody>;
  } {
    const queuedBrainItems = this.body?.pendingBrainQueue ?? [];
    const pendingRotation = this.body?.pendingQuotaRotation;
    return !canDrainPostSpeech
      ? { status: this.isAssistantInactive() ? 'waiting' : 'listening', patch: {} }
      : queuedBrainItems.length > 0
        ? this.buildPostSpeechBrainQueuePatch(
            queuedBrainItems,
            Boolean(this.body?.pendingNavigationInference),
            askedOpenQuestion,
          )
        : this.body?.pendingNavigationInference
          ? {
              status: 'thinking',
              patch: {
                ...this.buildClearNavSyncPatch('drained-after-speech'),
                activeExpectIntent: false,
                thoughtPrompt: `${this.formatTurnContext()}\n##\n<directive>\nFollow ASSISTANT_RULES.continuity, ASSISTANT_RULES.language, and ASSISTANT_RULES.style. React casually in 1 to 2 short spoken sentences to what just opened, without browser-loading jargon, and close with one brief tailored question.\n</directive>`,
                thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
              },
            }
          : pendingRotation
            ? {
                status: 'listening',
                patch: this.buildApplyQuotaRotationPatch(pendingRotation),
              }
            : { status: 'listening', patch: {} };
  }

  private handleVoiceSpoken(signal: Signal): void {
    const spokenText = (signal?.value as { text?: string } | undefined)?.text?.trim();
    const dialogs = this.getSessionDialogs();
    const lastTurn = dialogs[dialogs.length - 1];
    const lastTurnRole = lastTurn?.role;
    const askedOpenQuestion = Boolean(
      spokenText?.endsWith('?') ||
        (lastTurnRole === 'assistant' && lastTurn?.text.trim().endsWith('?')),
    );
    const spokenTurnPatch =
      this.body?.isExploring && spokenText && lastTurnRole !== 'assistant'
        ? this.buildRecordedTurnPatch('assistant', spokenText)
        : {};
    const canDrainPostSpeech = Boolean(
      this.body?.isExploring &&
        !this.isAssistantInactive() &&
        !this.body?.interrupted &&
        !this.body?.isUserSpeaking,
    );
    const continuation = this.buildPostSpeechContinuationPatch(
      canDrainPostSpeech,
      askedOpenQuestion,
    );

    this.updateDisposition({
      ...spokenTurnPatch,
      status: continuation.status,
      hasIntroduced: true,
      ...(!this.body?.isExploring && spokenText && this.body?.speechText
        ? { pendingPriorSpokenText: spokenText }
        : {}),
      interrupted: false,
      speechText: undefined,
      pendingBargeInAppendContent: null,
      spokenTimestamp: Date.now(),
      ...continuation.patch,
    });
  }

  private handleVoiceError(signal: Signal): void {
    const errorDetails = signal?.value ? JSON.stringify(signal.value) : 'unknown';
    const nextStatus =
      this.body?.isExploring && !this.isAssistantInactive()
        ? 'listening'
        : this.body?.isMuted
          ? 'waiting'
          : 'ready';
    this.updateDisposition({
      status: nextStatus,
      interrupted: false,
      lastVoiceError: errorDetails,
      configuredVoiceLanguage: undefined,
    });
  }

  private resolveRecoverySpeech(): string {
    const langKey = (this.body?.listenLanguage ?? DEFAULT_LANGUAGE)
      .split('-')[0]
      ?.toLowerCase();
    return (
      (langKey ? ASSISTANT_ERROR_RECOVERY_SPEECH_BY_LANGUAGE[langKey] : undefined) ??
      ASSISTANT_ERROR_RECOVERY_SPEECH_BY_LANGUAGE.es
    );
  }

  private handleOffscreenLlmError(signal: Signal): void {
    const payload = signal?.value as { operation?: string; message?: string } | undefined;
    const operation = payload?.operation ?? 'llm';
    const message = payload?.message ?? 'LLM reported an error';
    const isActiveExplore = Boolean(this.body?.isExploring && !this.isAssistantInactive());
    const shouldSpeakRecovery = Boolean(
      isActiveExplore &&
        this.body?.status === 'thinking' &&
        !this.body?.isUserSpeaking &&
        !this.body?.interrupted &&
        operation !== 'create-session' &&
        operation !== 'configure',
    );

    console.warn(
      `[OffscreenAssistant] ⚠️ LLM error (${operation}): ${message} | recovery=${shouldSpeakRecovery ? 'speak' : isActiveExplore ? 'listen' : 'wait'}`,
    );

    let patch: Partial<AssistantBody>;
    if (shouldSpeakRecovery) {
      const recoverySpeech = this.resolveRecoverySpeech();
      patch = {
        status: 'speaking',
        sessionRequested: false,
        interrupted: false,
        stagedBrainTurnPayload: null,
        speechText: recoverySpeech,
        lastAssistantSpeech: recoverySpeech,
        lastError: { operation, message },
        speakRequestId: (this.body?.speakRequestId ?? 0) + 1,
      };
    } else if (isActiveExplore) {
      patch = {
        status: this.body?.status === 'speaking' ? 'speaking' : 'listening',
        sessionRequested: false,
        interrupted: false,
        stagedBrainTurnPayload: null,
        lastError: { operation, message },
      };
    } else {
      patch = {
        status: 'waiting',
        sessionRequested: false,
        lastError: { operation, message },
      };
    }

    this.updateDisposition(patch);
  }

  private handleOffscreenLlmIntent(signal: Signal): void {
    const payload = this.extractPayload<LlmIntentResult>(signal.value);
    const currentTurnSpeech = (payload?.speech ?? '').trim();
    const resolvedReasoningFlag =
      typeof payload?.reasoning === 'boolean'
        ? payload.reasoning
        : typeof payload?.stateUpdate?.reasoning === 'boolean'
          ? payload.stateUpdate.reasoning
          : false;

    console.info(
      '[OffscreenAssistant] 🧠 llm.intent:',
      JSON.stringify({
        reasoning: resolvedReasoningFlag,
      }),
    );

    if (!this.body?.interrupted && this.body?.isExploring && !this.isAssistantInactive()) {
      const now = Date.now();
      const stagedTurn = this.body?.stagedBrainTurnPayload;
      const nextTurnEventId = (this.body?.brainTurnEventId ?? 0) + 1;
      const stagedTurnPatch: Partial<AssistantBody> = stagedTurn
        ? {
            stagedBrainTurnPayload: null,
            pendingBrainTurnPayload: {
              ...stagedTurn,
              turnId: `turn_${now}_${nextTurnEventId}`,
              ...(currentTurnSpeech ? { assistantSpeech: currentTurnSpeech } : {}),
              reasoning: resolvedReasoningFlag,
            },
            brainTurnEventId: nextTurnEventId,
            brainPendingCount: (this.body?.brainPendingCount ?? 0) + 1,
          }
        : {};
      const recoverEmptySpeechStatus =
        !currentTurnSpeech && this.body?.status === 'thinking'
          ? { status: 'listening' as const }
          : {};

      this.updateDisposition({
        ...recoverEmptySpeechStatus,
        lastAssistantSpeech: currentTurnSpeech || this.body?.lastAssistantSpeech,
        ...stagedTurnPatch,
      });
    }
  }

  private isAssistantBusy(): boolean {
    return this.body?.status === 'speaking' || this.body?.status === 'thinking';
  }

  private enqueueBrainReaction(
    item: PendingBrainReactionItem,
  ): PendingBrainReactionItem[] {
    const existing = this.body?.pendingBrainQueue ?? [];
    const filtered =
      item.kind === 'page_loaded_summary'
        ? existing.filter((entry) => entry.kind !== 'page_loaded_summary')
        : existing.filter((entry) => entry.content !== item.content);
    return [...filtered, item];
  }

  private formatQueuedBrainContent(items: PendingBrainReactionItem[]): string {
    return items
      .map((entry) => entry.content.trim())
      .filter((content) => content.length > 0)
      .join('\n##\n');
  }

  private resolveQueuedBrainDirective(params: {
    variant: 'error' | 'user_scroll' | 'assisted_visual' | 'page_load' | 'tool';
    hasToolOrSaved: boolean;
    isPostSpeechContinuation: boolean;
  }): string {
    const groundRule =
      'Use ONLY concrete findings stated in [PAGE_LOADED_SUMMARY], [TOOL_EXECUTION_SUCCESS], or [SAVED_USER_DATA] (never invent prices, listings, or details), never repeat options or descriptions already stated in recent history, and follow ASSISTANT_RULES.language, ASSISTANT_RULES.style, and ASSISTANT_RULES.limits.';
    let directive: string;

    switch (params.variant) {
      case 'error':
        directive =
          'Explain naturally in ONE short spoken sentence that the requested action could not be completed based on [TOOL_EXECUTION_ERROR] (zero technical jargon, API names, or raw error codes) and offer one brief concrete alternative, following ASSISTANT_RULES.language and ASSISTANT_RULES.style.';
        break;
      case 'user_scroll':
        directive = `The user just scrolled the page: acknowledge naturally and share ONLY the newly visible concrete findings in 1 to 2 crisp spoken sentences without repeating already discussed options. ${groundRule}`;
        break;
      case 'assisted_visual':
        directive = `Continue naturally from what you just said after performing the requested page action: if [PAGE_LOADED_SUMMARY] reports that no visible change occurred, inform the user clearly and naturally without technical jargon; otherwise share ONLY the newly visible concrete findings (opened/closed modals, new content, or visual changes) in 1 to 2 crisp spoken sentences without repeating what was already mentioned. ${groundRule}`;
        break;
      case 'page_load': {
        const lead = params.isPostSpeechContinuation
          ? 'Connect smoothly from what you just said without repeating it or mentioning browser loading'
          : 'React casually to what is now on screen without browser-loading jargon';
        const extraTag = params.hasToolOrSaved
          ? ' and [TOOL_EXECUTION_SUCCESS]/[SAVED_USER_DATA]'
          : '';
        directive = `${lead}; summarize ONLY new concrete findings from [PAGE_LOADED_SUMMARY]${extraTag} relevant to the user latest turn in 1 to 2 crisp spoken sentences, ending with one brief tailored question if helpful. ${groundRule}`;
        break;
      }
      case 'tool': {
        const lead = params.isPostSpeechContinuation
          ? 'Connect smoothly from what you just said without repeating it'
          : 'Respond directly to the user';
        directive = `${lead}; share ONLY new concrete findings from [TOOL_EXECUTION_SUCCESS] or [SAVED_USER_DATA] in 1 to 2 crisp spoken sentences. ${groundRule}`;
        break;
      }
    }

    return directive;
  }

  private buildQueuedBrainReactionPrompt(
    items: PendingBrainReactionItem[],
    isPostSpeechContinuation: boolean,
  ): string {
    const blocks = this.formatQueuedBrainContent(items);
    const hasPageSummary = items.some((entry) => entry.kind === 'page_loaded_summary');
    const hasToolOrSaved = items.some((entry) => entry.kind !== 'page_loaded_summary');
    const hasToolError = items.some(
      (entry) => entry.source === 'error' || entry.content.startsWith('[TOOL_EXECUTION_ERROR]'),
    );
    const hasUserScroll = items.some((entry) => entry.source === 'user_scroll');
    const hasAssistedVisual = items.some((entry) => entry.source === 'assisted_visual');
    const latestPageTitle = [...items]
      .reverse()
      .find((entry) => Boolean(entry.pageTitle))?.pageTitle;
    const variant =
      hasToolError && !hasPageSummary
        ? 'error'
        : hasUserScroll
          ? 'user_scroll'
          : hasAssistedVisual
            ? 'assisted_visual'
            : hasPageSummary
              ? 'page_load'
              : 'tool';
    const directive = this.resolveQueuedBrainDirective({
      variant,
      hasToolOrSaved,
      isPostSpeechContinuation,
    });

    return this.buildContextPrefixedPrompt(
      `${blocks}\n##\n<directive>\n${directive}\n</directive>`,
      latestPageTitle,
    );
  }

  private buildBrainReactionDeliveryPatch(params: {
    item: PendingBrainReactionItem;
    appendOnly: boolean;
    isBusy: boolean;
    basePatch?: Partial<AssistantBody>;
    nonSpeakingExtraPatch?: Partial<AssistantBody>;
    nonDirectSessionPatch?: Partial<AssistantBody>;
  }): Partial<AssistantBody> {
    const base = params.basePatch ?? {};
    const nonSpeaking = params.nonSpeakingExtraPatch ?? {};
    const nonDirect = params.nonDirectSessionPatch ?? {};
    let patch: Partial<AssistantBody>;

    if (params.appendOnly) {
      patch = {
        ...base,
        ...nonDirect,
        pendingAppendPayload: { content: params.item.content, role: 'user' as const },
        appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
      };
    } else if (params.isBusy) {
      patch = {
        ...base,
        ...nonDirect,
        ...nonSpeaking,
        pendingBrainQueue: this.enqueueBrainReaction(params.item),
      };
    } else {
      const nextQueue = this.enqueueBrainReaction(params.item);
      const thoughtPrompt = this.buildQueuedBrainReactionPrompt(nextQueue, false);
      patch = {
        ...base,
        ...nonDirect,
        ...nonSpeaking,
        pendingBrainQueue: [],
        status: 'thinking',
        activeExpectIntent: false,
        thoughtPrompt,
        thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
      };
    }

    return patch;
  }

  private resolveGenericBrainPatch(
    completed: BrainCompletedResult,
    nextPendingCount: number,
    isBusy: boolean,
    isUserSpeaking: boolean,
  ): Partial<AssistantBody> {
    const isReasoning = completed.purpose === BRAIN_REASONING_PURPOSE;
    const isReadAnalysis = Boolean(completed.isReadAnalysis);
    const isNavAction = Boolean(completed.isNavigationAction);
    const summary = completed.summary?.trim() ?? '';
    const spokenSummary = completed.spokenSummary?.trim() ?? '';
    const isUserFacing = isReasoning || isReadAnalysis || spokenSummary.length > 0;
    const content = summary ? `[TOOL_EXECUTION_SUCCESS]:\n${summary}` : '';
    const basePatch: Partial<AssistantBody> = {
      brainPendingCount: nextPendingCount,
      ...(isNavAction ? { hasNavigated: true } : {}),
    };
    const pageFactsSessionPatch: Partial<AssistantBody> =
      isReadAnalysis && summary
        ? {
            assistantSession: this.resolveUpdatedAssistantSession({
              activeContext: {
                ...(this.body?.activePageTitle ? { pageTitle: this.body.activePageTitle } : {}),
                pageFacts: summary.slice(0, 480),
              },
            }),
          }
        : {};
    const isVisualSummary = completed.visualSource === 'assisted_visual' && isReadAnalysis;
    const itemKind = isReasoning
      ? 'reasoning_analysis'
      : isVisualSummary
        ? 'page_loaded_summary'
        : 'tool_result';
    const itemContent = isVisualSummary
      ? `[PAGE_LOADED_SUMMARY]\nSource: assisted_visual\nFacts: ${summary || spokenSummary}`
      : content || `[TOOL_EXECUTION_SUCCESS]:\n${spokenSummary}`;

    return !content && !spokenSummary
      ? basePatch
      : this.buildBrainReactionDeliveryPatch({
          item: {
            kind: itemKind,
            ...(isVisualSummary ? { source: 'assisted_visual' as const } : {}),
            content: itemContent,
            ...(spokenSummary ? { spokenSummary } : {}),
            timestamp: Date.now(),
          },
          appendOnly: !isUserFacing || isUserSpeaking,
          isBusy,
          basePatch,
          nonDirectSessionPatch: pageFactsSessionPatch,
        });
  }

  private buildPageLoadedSummaryBlock(
    completed: BrainCompletedResult,
    pageTitle: string,
    facts: string,
    spokenSummary: string,
  ): string {
    const rawControls =
      completed.result?.controls && typeof completed.result.controls === 'object'
        ? (completed.result.controls as { filters?: unknown; links?: unknown })
        : undefined;
    const pageFilters = Array.isArray(rawControls?.filters)
      ? rawControls.filters
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .slice(0, 5)
      : [];
    const pageLinks = Array.isArray(rawControls?.links)
      ? rawControls.links
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .slice(0, 8)
      : [];

    const sourceTag =
      completed.visualSource === 'user_scroll'
        ? 'user_scroll'
        : completed.visualSource === 'assisted_visual'
          ? 'assisted_visual'
          : '';
    const lines = [
      '[PAGE_LOADED_SUMMARY]',
      ...(sourceTag ? [`Source: ${sourceTag}`] : []),
      ...(pageTitle ? [`Page: ${pageTitle}`] : []),
      `Facts: ${facts || spokenSummary}`,
      ...(pageFilters.length > 0 ? [`Filters: ${pageFilters.join(', ')}`] : []),
      ...(pageLinks.length > 0 ? [`Links: ${pageLinks.join(' | ')}`] : []),
    ];

    return lines.join('\n');
  }

  private resolvePageLoadedSummaryPatch(
    completed: BrainCompletedResult,
  ): Partial<AssistantBody> {
    const facts = completed.summary?.trim() ?? '';
    const spokenSummary = completed.spokenSummary?.trim() ?? '';
    let patch: Partial<AssistantBody> = {};

    if ((facts || spokenSummary) && this.body?.isExploring && !this.isAssistantInactive()) {
      const pageTitle =
        typeof completed.result?.title === 'string'
          ? completed.result.title.trim()
          : (this.body?.activePageTitle ?? '');
      const summaryBlock = this.buildPageLoadedSummaryBlock(
        completed,
        pageTitle,
        facts,
        spokenSummary,
      );

      patch = this.buildBrainReactionDeliveryPatch({
        item: {
          kind: 'page_loaded_summary',
          source: completed.visualSource ?? 'page_load',
          content: summaryBlock,
          ...(spokenSummary ? { spokenSummary } : {}),
          ...(pageTitle ? { pageTitle } : {}),
          timestamp: Date.now(),
        },
        appendOnly: Boolean(this.body?.isUserSpeaking),
        isBusy: this.isAssistantBusy(),
        basePatch: {
          hasNavigated: true,
          ...(pageTitle ? { activePageTitle: pageTitle } : {}),
        },
        nonSpeakingExtraPatch: {
          pendingNavigationInference: false,
          pendingNavigationSyncReason: null,
        },
        nonDirectSessionPatch: {
          assistantSession: this.resolveUpdatedAssistantSession({
            activeContext: {
              ...(pageTitle ? { pageTitle } : {}),
              pageFacts: (facts || spokenSummary).slice(0, 480),
            },
          }),
        },
      });
    }

    return patch;
  }

  private resolveNonSummaryBrainPatch(
    completed: BrainCompletedResult,
    nextPendingCount: number,
  ): Partial<AssistantBody> {
    const isBusy = this.isAssistantBusy();
    const isUserSpeaking = Boolean(this.body?.isUserSpeaking);

    return completed.result?.skipped
      ? { brainPendingCount: nextPendingCount }
      : this.resolveGenericBrainPatch(completed, nextPendingCount, isBusy, isUserSpeaking);
  }

  private handleBrainCompleted(signal: Signal): void {
    const completed = signal?.value as BrainCompletedResult | undefined;
    const patch =
      completed && !this.isAssistantInactive()
        ? completed.purpose === BRAIN_PAGE_LOAD_SUMMARY_PURPOSE
          ? this.resolvePageLoadedSummaryPatch(completed)
          : this.resolveNonSummaryBrainPatch(
              completed,
              Math.max(0, (this.body?.brainPendingCount ?? 0) - 1),
            )
        : null;
    if (patch && Object.keys(patch).length > 0) {
      this.updateDisposition(patch);
    }
  }

  private isSilentBackgroundBrainFailure(failed: BrainFailedResult): boolean {
    return (
      Boolean(this.body?.isUserSpeaking) ||
      failed.purpose === BRAIN_EVALUATE_TURN_PURPOSE ||
      failed.purpose === BRAIN_PAGE_LOAD_SUMMARY_PURPOSE
    );
  }

  private buildForegroundBrainFailedPatch(
    failed: BrainFailedResult,
    nextPendingCount: number,
    errorContent: string,
  ): Partial<AssistantBody> {
    const isBusy = this.isAssistantBusy();
    if (isBusy) {
      console.warn(
        `[OffscreenAssistant] ⚠️ Brain action failed while speaking (${failed.operation}); queuing post-TTS explanation:`,
        failed.message,
      );
    }
    return this.buildBrainReactionDeliveryPatch({
      item: {
        kind: 'tool_result',
        source: 'error',
        content: errorContent,
        timestamp: Date.now(),
      },
      appendOnly: false,
      isBusy,
      basePatch: {
        brainPendingCount: nextPendingCount,
      },
    });
  }

  private resolveBrainFailedPatch(
    failed: BrainFailedResult,
    nextPendingCount: number,
  ): Partial<AssistantBody> {
    const errorContent = `[TOOL_EXECUTION_ERROR]: (${failed.operation}) ${failed.message}`;
    return this.isSilentBackgroundBrainFailure(failed)
      ? {
          brainPendingCount: nextPendingCount,
          pendingAppendPayload: {
            content: errorContent,
            role: 'user' as const,
          },
          appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
        }
      : this.buildForegroundBrainFailedPatch(failed, nextPendingCount, errorContent);
  }

  private handleBrainFailed(signal: Signal): void {
    const failed = signal?.value as BrainFailedResult | undefined;
    if (failed && this.body?.isExploring && !this.isAssistantInactive()) {
      const nextPendingCount = Math.max(0, (this.body?.brainPendingCount ?? 0) - 1);
      this.updateDisposition(this.resolveBrainFailedPatch(failed, nextPendingCount));
    }
  }

  private applyNavigationReaction(params: {
    session: NavigationSessionData;
    signature: string;
    contextBlock: string;
    syncReason: string;
    activePageTitle?: string | null;
  }): void {
    const isInactive = !this.body?.isExploring || this.isAssistantInactive();
    const nextPageTitle =
      !isInactive && params.activePageTitle !== undefined
        ? (params.activePageTitle ?? undefined)
        : this.body?.activePageTitle;
    const userActive = Boolean(this.body?.isUserSpeaking || this.body?.interrupted);
    const isDuplicateAppend = this.body?.lastAppendedNavigationSignature === params.signature;
    const sanitizedContextBlock = params.contextBlock
      .replace(/\(\s*https?:\/\/[^\s|)]+\s*\|\s*/gi, '(')
      .replace(/https?:\/\/\S+/gi, '')
      .replace(/\(\s*\|\s*/g, '(')
      .replace(/\(\s*\)/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    let patch: Partial<AssistantBody>;
    if (isInactive) {
      patch = {
        navigationSession: params.session,
        pendingNavigationInference: false,
        pendingNavigationSyncReason: null,
      };
    } else {
      patch = {
        navigationSession: params.session,
        hasNavigated: true,
        activePageTitle: nextPageTitle,
        ...this.buildClearNavSyncPatch(
          userActive ? 'user-active-append' : 'awaiting-page-summary',
        ),
        ...(!isDuplicateAppend
          ? {
              lastAppendedNavigationSignature: params.signature,
              pendingAppendPayload: {
                content: sanitizedContextBlock,
                role: 'user' as const,
              },
              appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
            }
          : {}),
      };
    }

    this.updateDisposition(patch);
  }

  private handleBrainPageChanged(signal: Signal): void {
    const event = signal?.value as NavigationPageChangedResult | undefined;
    if (event?.session && event.url) {
      const contextBlock = formatNavigationUpdateForAssistant({
        source: event.source,
        title: event.title,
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
      });
    }
  }

  private handleBrainSessionUpdated(signal: Signal): void {
    const updated = signal?.value as NavigationSessionUpdatedResult | undefined;
    if (updated?.session) {
      const isExploringActive = Boolean(this.body?.isExploring && !this.isAssistantInactive());
      const clearedTab = updated.session.currentTabId === null;
      const shouldClearPageTitle = isExploringActive && clearedTab;

      this.updateDisposition({
        navigationSession: updated.session,
        ...(shouldClearPageTitle ? { activePageTitle: undefined } : {}),
      });
    }
  }

  private handleBrainSyncUpdated(signal: Signal): void {
    const updated = signal?.value as BrainSyncUpdatedResult | undefined;
    const activeFlag = Boolean(
      updated?.sync &&
        this.body?.isExploring &&
        !this.isAssistantInactive() &&
        updated.sync.pendingAssistantInference,
    );
    const nextReason = activeFlag ? (updated?.sync?.reason ?? null) : null;
    const changed =
      Boolean(updated?.sync) &&
      (activeFlag !== Boolean(this.body?.pendingNavigationInference) ||
        nextReason !== (this.body?.pendingNavigationSyncReason ?? null));
    if (changed) {
      this.updateDisposition({
        pendingNavigationInference: activeFlag,
        pendingNavigationSyncReason: nextReason,
      });
    }
  }

  private handleBrainCancelled(_signal: Signal): void {
    const hasPendingToClear = Boolean(
      this.body?.pendingNavigationInference ||
        this.body?.pendingNavigationSyncReason,
    );
    if (hasPendingToClear) {
      this.updateDisposition({
        pendingNavigationInference: false,
        pendingNavigationSyncReason: null,
      });
    }
  }

  private handleSessionMemoryHydrated(signal: Signal): void {
    const data = signal?.value as SessionMemoryHydratedResult | undefined;
    if (data) {
      const legacyWorkflowInput =
        data.workflow &&
        typeof data.workflow.input === 'object' &&
        data.workflow.input !== null &&
        !Array.isArray(data.workflow.input)
          ? (data.workflow.input as Record<string, unknown>)
          : null;
      const legacyRequirements =
        legacyWorkflowInput &&
        typeof legacyWorkflowInput.requirements === 'object' &&
        legacyWorkflowInput.requirements !== null &&
        !Array.isArray(legacyWorkflowInput.requirements)
          ? (legacyWorkflowInput.requirements as Record<string, unknown>)
          : undefined;
      const recoveredSession: ConversationSession = {
        id: data.id,
        goal: data.goal,
        status: 'active',
        timestamp: data.timestamp,
        ...(data.summary ? { summary: data.summary } : {}),
        ...(data.activeContext ? { activeContext: data.activeContext } : {}),
        dialogs: data.dialogs,
      };
      this.updateDisposition({
        ...(!this.body?.requirements && legacyRequirements
          ? { requirements: legacyRequirements }
          : {}),
        ...(data.summary ? { sessionSummary: data.summary, pendingSummaryInject: true } : {}),
        ...(data.activeContext?.pageTitle ? { activePageTitle: data.activeContext.pageTitle } : {}),
        assistantSession: recoveredSession,
        conversationTurns: data.dialogs,
        ...(data.initialPrompts.length > 0 ? { initialPrompts: data.initialPrompts } : {}),
      });
    }
  }

  private appendTurnToSeedPrompts(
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

  private buildApplyQuotaRotationPatch(
    result: SessionMemoryRotationReadyResult,
  ): Partial<AssistantBody> {
    const lastRetainedTimestamp =
      result.retainedTurns[result.retainedTurns.length - 1]?.timestamp ?? 0;
    const newerTurns = this.getSessionDialogs().filter(
      (turn) => turn.timestamp > lastRetainedTimestamp,
    );
    const mergedRetainedTurns = [...result.retainedTurns, ...newerTurns].slice(-6);
    const mergedSeeds = result.seedPrompts.map((seed) => ({ ...seed }));
    for (const turn of newerTurns) {
      this.appendTurnToSeedPrompts(mergedSeeds, turn);
    }
    return {
      sessionSummary: result.summary,
      conversationTurns: mergedRetainedTurns,
      assistantSession: this.resolveUpdatedAssistantSession({
        summary: result.summary,
        dialogs: mergedRetainedTurns,
      }),
      pendingSummaryInject: false,
      pendingQuotaRotation: null,
      pendingQuotaRotationOverflow: false,
      pendingSeedPrompts: mergedSeeds,
      sessionRecreateMode: result.mode,
      hearingTurnResetToken: (this.body?.hearingTurnResetToken ?? 0) + 1,
      sessionRotateRequestId: (this.body?.sessionRotateRequestId ?? 0) + 1,
    };
  }

  private handleSessionMemoryRotationReady(signal: Signal): void {
    const result = signal?.value as SessionMemoryRotationReadyResult | undefined;
    if (result?.summary) {
      const isSafeBoundary = !this.isAssistantBusy() && !this.body?.isUserSpeaking;
      const canForceOverflow =
        Boolean(this.body?.pendingQuotaRotationOverflow) &&
        this.body?.status !== 'thinking' &&
        !this.body?.isUserSpeaking;
      const patch: Partial<AssistantBody> =
        isSafeBoundary || canForceOverflow
          ? this.buildApplyQuotaRotationPatch(result)
          : {
              sessionSummary: result.summary,
              assistantSession: this.resolveUpdatedAssistantSession({
                summary: result.summary,
              }),
              pendingQuotaRotation: result,
            };
      this.updateDisposition(patch);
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
    const isSpeakingFarewell = Boolean(
      this.body?.isPipClosed && this.body?.status === 'speaking',
    );
    const shouldInjectSummary =
      Boolean(this.body?.isExploring) &&
      Boolean(this.body?.sessionSummary) &&
      Boolean(this.body?.pendingSummaryInject);
    const priorSpoken = this.body?.isExploring ? this.body?.pendingPriorSpokenText?.trim() : '';

    const deferredThink = this.body?.pendingThinkAfterSession;

    this.updateDisposition({
      ...(deferredThink
        ? {
            pendingThinkAfterSession: null,
            ...this.buildDiscreteThinkPatch(deferredThink.prompt, deferredThink.priorSpoken),
          }
        : isConversationalActive || isSpeakingFarewell
          ? {}
          : { status: 'ready', ...this.resolveVoiceSetupPatch() }),
      sessionRequested: false,
      pendingSeedPrompts: undefined,
      sessionRotationConfirmedId: (this.body?.sessionRotationConfirmedId ?? 0) + 1,
      ...(shouldInjectSummary
        ? {
            pendingSummaryInject: false,
            summaryInjectRequestId: (this.body?.summaryInjectRequestId ?? 0) + 1,
          }
        : {}),
      ...(priorSpoken ? { pendingPriorSpokenText: undefined } : {}),
    });
  }

  private buildQuotaRotateRequestPatch(payload: LlmQuotaResult): Partial<AssistantBody> {
    const prevContext = this.body?.assistantSession?.activeContext;
    const pageTitle = this.body?.activePageTitle?.trim() || prevContext?.pageTitle?.trim();
    const pageFacts = prevContext?.pageFacts?.trim();
    const openQuestion =
      this.body?.lastAssistantQuestion?.trim() || prevContext?.openQuestion?.trim();
    const activeContext: SessionActiveContext = {
      ...(pageTitle ? { pageTitle } : {}),
      ...(pageFacts ? { pageFacts } : {}),
      ...(openQuestion ? { openQuestion } : {}),
    };
    const goal = this.body?.assistantSession?.goal?.trim();
    const requirements = this.body?.requirements;
    return {
      pendingQuotaRotationOverflow: Boolean(payload.overflow),
      pendingQuotaRotatePayload: {
        ratio: payload.ratio,
        overflow: payload.overflow,
        language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
        ...(goal ? { goal } : {}),
        ...(requirements && Object.keys(requirements).length > 0 ? { requirements } : {}),
        ...(Object.keys(activeContext).length > 0 ? { activeContext } : {}),
        ...(this.body?.sessionSummary ? { priorSummary: this.body.sessionSummary } : {}),
        dialogs: this.getSessionDialogs(),
      },
      quotaRotateEventId: (this.body?.quotaRotateEventId ?? 0) + 1,
    };
  }

  private handleLlmQuota(signal: Signal): void {
    const payload = signal.value as LlmQuotaResult | undefined;
    const shouldHandle = Boolean(
      payload && (payload.overflow || payload.ratio >= DEFAULT_QUOTA_ROTATION_RATIO),
    );
    const hasPendingRotation = Boolean(this.body?.pendingQuotaRotation);
    if (
      shouldHandle &&
      hasPendingRotation &&
      payload?.overflow &&
      !this.body?.pendingQuotaRotationOverflow
    ) {
      this.updateDisposition({
        pendingQuotaRotationOverflow: true,
      });
    } else if (shouldHandle && !hasPendingRotation && payload) {
      this.updateDisposition(this.buildQuotaRotateRequestPatch(payload));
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

  @onDispositionChanged<number>('startupSyncId')
  private onStartupHydrateUserData(value: number): void {
    if (value > 0) {
      this.pulse(CommunicationSignalType.GET, {
        event: USER_DATA_SNAPSHOT_EVENT,
      });
    }
  }

  @onDispositionChanged<ConversationSession>('assistantSession')
  private onAssistantSessionPersist(session?: ConversationSession): void {
    if (session && (session.dialogs.length > 0 || Boolean(session.summary))) {
      this.pulse(SessionMemorySignalType.PERSIST, {
        key: ASSISTANT_SESSION_STORAGE_KEY,
        session: session as unknown as Parameters<OffscreenSessionMemory['pulse']>[1],
      });
    }
  }

  @onDispositionEqual('status', 'speaking')
  private onOffscreenStatusSpeaking(): void {
    if (!this.isAssistantInactive()) {
      this.pulse(HearingSignalType.FEED_SPOKEN, {
        isSpeaking: true,
        ...(this.body?.speechText ? { text: this.body.speechText } : {}),
      });
    }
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

  @onDispositionChanged<number>('speakingTimestamp')
  private onOffscreenSpeakingNotifyHearing(timestamp?: number): void {
    if (timestamp && !this.isAssistantInactive()) {
      this.pulse(HearingSignalType.FEED_SPOKEN, {
        isSpeaking: true,
        ...(this.body?.speechText ? { text: this.body.speechText } : {}),
      });
    }
  }

  @onDispositionChanged<number>('spokenTimestamp')
  private onOffscreenSpokenChanged(timestamp: number): void {
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.SPOKEN,
      value: { status: 'spoken', timestamp },
    });
  }

  @onDispositionChanged<number>('spokenTimestamp')
  private onOffscreenSpokenNotifyHearing(timestamp?: number): void {
    if (timestamp && !this.isAssistantInactive() && this.body?.status !== 'listening') {
      this.pulse(HearingSignalType.FEED_SPOKEN, {
        isSpeaking: false,
      });
    }
  }

  @onDispositionEqual('interrupted', true)
  private onDispositionInterrupted(): void {
    this.pulse(VoiceSignalType.STOP, {});
  }

  @onDispositionChanged<number>('voiceStopRequestId')
  private onVoiceStopRequestIdChanged(requestId?: number): void {
    if (requestId) {
      this.pulse(VoiceSignalType.STOP, {});
    }
  }

  @onDispositionEqual('interrupted', true)
  private onDispositionInterruptedCancelLlm(): void {
    const queuedContent = this.body?.pendingBargeInAppendContent?.trim();
    const appendContent = !this.body?.isExploring
      ? BARGE_IN_INTERRUPTION_DIRECTIVE
      : queuedContent || undefined;
    this.pulse(LlmSignalType.CANCEL, {
      reason: 'barge-in',
      ...(appendContent
        ? {
            appendAfterCancel: {
              content: appendContent,
              role: 'user',
            },
          }
        : {}),
    });
  }

  @onDispositionEqual('isPipClosed', true)
  private onPipClosedCancelBrain(): void {
    this.pulse(BrainSignalType.CANCEL, {
      reason: 'pip-closed',
      preservePersistence: false,
    });
  }

  @onDispositionEqual('isPipClosed', true)
  private onPipClosedStopHearing(): void {
    this.pulse(HearingSignalType.STOP, {});
  }

  @onDispositionEqual('isMuted', true)
  private onMutedStopHearing(): void {
    this.pulse(HearingSignalType.STOP, {});
  }

  @onDispositionEqual('isMuted', true)
  private onMutedCancelBrain(): void {
    this.pulse(BrainSignalType.CANCEL, {
      reason: 'assistant-muted',
      preservePersistence: false,
    });
  }

  @onDispositionChanged<number>('muteLlmCancelEventId')
  private onMuteCancelLlm(eventId?: number): void {
    if (eventId) {
      this.pulse(LlmSignalType.CANCEL, {
        reason: 'assistant-muted',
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
    if (!this.isAssistantInactive()) {
      this.pulse(HearingSignalType.FEED_SPOKEN, {
        isSpeaking: false,
      });
    }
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
        responseConstraint: this.resolveResponseConstraint(false),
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
    if (streamedId && this.body?.pendingHearingFeedStream && !this.isAssistantInactive()) {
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

  @onDispositionChanged<number>('brainTurnEventId')
  private onBrainTurnEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingBrainTurnPayload;
    if (eventId && payload) {
      this.pulse(BrainSignalType.TURN, payload);
    }
  }

  @onDispositionChanged<number>('brainCancelEventId')
  private onBrainCancelEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingBrainCancelPayload;
    if (eventId && payload) {
      this.pulse(BrainSignalType.CANCEL, payload);
    }
  }

  @onDispositionChanged<number>('brainSetSyncEventId')
  private onBrainSetSyncEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingBrainSetSyncPayload;
    if (eventId && payload) {
      this.pulse(BrainSignalType.SET_SYNC, payload);
    }
  }
}

export default OffscreenAssistantUca;
