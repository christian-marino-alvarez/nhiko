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
  SessionStateName,
  SessionTurn,
} from '@nhiko/capability-session-memory/types';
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
  DISPATCHER_EVALUATE_TURN_PURPOSE,
  DISPATCHER_PAGE_FAST_PATH_TOOLS,
  DISPATCHER_QUERY_FAST_PATH_TOOLS,
  DISPATCHER_STORAGE_EVENTS,
  DISPATCHER_ZERO_ARG_FAST_PATH_TOOLS,
  SignalType as DispatcherSignalType,
} from '@nhiko/uca-dispatcher/constants';
import { OffscreenDispatcherUca } from '@nhiko/uca-dispatcher/engine/offscreen';
import type {
  DispatcherCompletedResult,
  DispatcherFailedResult,
} from '@nhiko/uca-dispatcher/types';
import {
  DataType as NavigationDataType,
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
  INVALID_NAVIGATION_KEY_VALUES,
  NULL_LIKE_NAVIGATION_VALUES,
  PIP_OPEN_TRANSITION_SPEECH,
  SignalType,
  USER_DATA_SNAPSHOT_EVENT,
  TURN_INFERENCE_MARKER,
} from '../constants.mjs';
import {
  ASSISTANT_SETUP_RESPONSE_JSON_SCHEMA,
  ASSISTANT_TURN_RESPONSE_JSON_SCHEMA,
  assistantSpeakPayloadSchema,
  buildNavigationAimWithRequirements,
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
  PendingDispatcherReactionItem,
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
    'Own the single-state conversational session, incremental LLM context, Voice TTS, SessionMemory, DispatcherUca (UserData), and reactive OffscreenNavigationUca';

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
        description: 'Handle resolved turn navigationAim and dispatch UserData Dispatcher',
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
        description: 'Emit discrete navigation request from stateUpdate.navigationAim to OffscreenNavigationUca',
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
    dialogs?: SessionTurn[];
  }): ConversationSession {
    const prev = this.body?.assistantSession;
    const resolvedSummary = updates.summary ?? prev?.summary ?? this.body?.sessionSummary;
    const nextGoal = updates.goal ?? prev?.goal ?? '';
    const nextStatus: SessionStateName = updates.status ?? prev?.status ?? 'active';
    const nextDialogs = updates.dialogs ?? prev?.dialogs ?? this.body?.conversationTurns ?? [];
    const now = Date.now();

    return {
      id: prev?.id ?? `assistant_${now}`,
      goal: nextGoal,
      status: nextStatus,
      timestamp: now,
      ...(resolvedSummary !== undefined ? { summary: resolvedSummary } : {}),
      dialogs: nextDialogs,
    };
  }

  private buildRecordedTurnPatch(
    role: 'user' | 'assistant',
    rawText: string,
    sessionUpdates?: { status?: SessionStateName; goal?: string },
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
    let patch: Partial<AssistantBody> = this.buildRecordedTurnPatch(role, rawText);
    const stagedTurn = this.body?.stagedUserTurnPayload;
    const trimmedSpeech = rawText.trim();
    if (
      role === 'assistant' &&
      stagedTurn &&
      trimmedSpeech.length > 0 &&
      this.body?.isExploring &&
      !this.body?.isPipClosed &&
      !this.body?.interrupted
    ) {
      const nextTurnEventId = (this.body?.userTurnStorageEventId ?? 0) + 1;
      patch = {
        ...patch,
        stagedUserTurnPayload: null,
        pendingUserTurnStoragePayload: {
          ...stagedTurn,
          turnId: `turn_${Date.now()}_${nextTurnEventId}`,
          assistantSpeech: trimmedSpeech,
        },
        userTurnStorageEventId: nextTurnEventId,
        dispatcherPendingCount: (this.body?.dispatcherPendingCount ?? 0) + 1,
      };
    }
    if (patch.conversationTurns || patch.userTurnStorageEventId) {
      this.updateDisposition(patch);
    }
  }

  private mergeDefinedRequirements(
    prev: Record<string, unknown> | undefined,
    next: Record<string, unknown> | undefined,
  ): Record<string, unknown> {
    const merged: Record<string, unknown> = { ...(prev ?? {}) };
    if (next && typeof next === 'object' && !Array.isArray(next)) {
      for (const [key, value] of Object.entries(next)) {
        const isEmptyArray = Array.isArray(value) && value.length === 0;
        if (value !== undefined && value !== null && value !== '' && !isEmptyArray) {
          merged[key] = value;
        }
      }
    }
    return merged;
  }

  private buildRequirementsSavedContext(
    reqOverride?: Record<string, unknown>,
  ): Array<{ key: string; value: unknown }> {
    const req = reqOverride ?? this.body?.requirements;
    const saved: Array<{ key: string; value: unknown }> = [];
    if (req && typeof req === 'object' && !Array.isArray(req)) {
      const entries: Array<[string, unknown]> = [
        ['operation', req.operation],
        ['building_type', req.buildingType],
        ['min_square_meters', req.minAreaM2],
        ['min_rooms', req.minRooms],
        ['zone', req.zones],
        ['max_price', req.maxPrice],
        ['min_bathrooms', req.minBathrooms],
        ['property_types', req.propertyTypes],
        ['must_have', req.mustHave],
      ];
      for (const [key, value] of entries) {
        const hasValue = Array.isArray(value)
          ? value.length > 0
          : value !== undefined && value !== null && value !== '';
        if (hasValue) {
          saved.push({ key, value });
        }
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
      this.body?.hasNavigated || (this.body?.navigationSession?.history?.length ?? 0) > 0,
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
      ? 'Respond following ASSISTANT_RULES.language and ASSISTANT_RULES.style in informal second-person address without repeating <user> verbatim or asking to reconfirm stated criteria. If the user already gave a zone and housing goal, confirm naturally that you are starting the search now; otherwise ask one brief follow-up question.'
      : 'Apply ASSISTANT_RULES.continuity, ASSISTANT_RULES.language, and ASSISTANT_RULES.style in informal second-person address without repeating <user> verbatim or asking to reconfirm stated criteria. Never output placeholders or invent page results or prices absent from [TOOL_EXECUTION_SUCCESS] or [PAGE_LOADED_SUMMARY].';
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

  private isTrailingSttEcho(trimmed: string, now: number): boolean {
    const prev = this.body?.lastUserTranscript?.trim();
    const prevAt = this.body?.lastUserTranscriptAt ?? 0;
    let isEcho = false;
    if (prev && prevAt > 0 && now - prevAt <= 3500) {
      const normalize = (value: string) =>
        value
          .toLowerCase()
          .replace(/[¿?¡!.,;:]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
      const prevNorm = normalize(prev);
      const currNorm = normalize(trimmed);
      isEcho = currNorm.length > 0 && prevNorm.endsWith(currNorm);
    }
    return isEcho;
  }

  private finalizeUserTurn(userText: string, isExploring: boolean): boolean {
    const trimmed = userText.trim();
    let shouldSkipTurn = false;
    if (trimmed) {
      const now = Date.now();
      if (isExploring && this.isTrailingSttEcho(trimmed, now)) {
        shouldSkipTurn = true;
        this.updateDisposition({
          isUserSpeaking: false,
        });
      } else {
        const queuedDispatcherContent = this.formatQueuedDispatcherContent(
          this.body?.pendingDispatcherQueue ?? [],
        );
        let patch: Partial<AssistantBody> = {
          status: 'thinking',
          interrupted: false,
          pendingDispatcherQueue: [],
          pendingBargeInAppendContent: null,
          ...(isExploring && queuedDispatcherContent.length > 0
            ? {
                pendingAppendPayload: {
                  content: queuedDispatcherContent,
                  role: 'user' as const,
                },
                appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
              }
            : {}),
          thoughtPrompt: trimmed,
        };
        if (isExploring) {
          const priorTurns = this.getSessionDialogs();
          const priorAssistantTurn = [...priorTurns]
            .reverse()
            .find((turn) => turn.role === 'assistant');
          const currentGoal = this.body?.assistantSession?.goal?.trim() || trimmed;
          const turnPatch = this.buildRecordedTurnPatch('user', trimmed, {
            goal: currentGoal,
          });
          const shouldClearPendingNav = Boolean(this.body?.pendingNavigationInference);
          const nextTurnEventId = (this.body?.userTurnStorageEventId ?? 0) + 1;
          const rawPriorAssistant = priorAssistantTurn?.text?.trim() || this.body?.lastAssistantQuestion;
          const previousAssistantQuestion =
            rawPriorAssistant && rawPriorAssistant.includes('?')
              ? rawPriorAssistant
              : undefined;
          const activePageTitle = this.body?.activePageTitle?.trim();
          const currentRequirements = this.body?.requirements;

          patch = {
            ...patch,
            lastUserTranscript: trimmed,
            lastUserTranscriptAt: now,
            lastAssistantQuestion: previousAssistantQuestion,
            stagedUserTurnPayload: {
              turnId: `turn_${now}_${nextTurnEventId}`,
              language: this.body?.listenLanguage ?? DEFAULT_LANGUAGE,
              userMessage: trimmed,
              ...(previousAssistantQuestion ? { previousAssistantQuestion } : {}),
              ...(activePageTitle ? { activePageTitle } : {}),
              ...(currentRequirements && Object.keys(currentRequirements).length > 0
                ? { requirements: currentRequirements }
                : {}),
              timestamp: now,
            },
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
          };
        }
        this.updateDisposition(patch);
      }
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

    let patch: Partial<AssistantBody>;
    if (isPipOpenedPrompt && !this.body?.isExploring) {
      const plan = resolveExploreTransitionPlan({
        language: lang,
        hasInitializedExploreSession: this.body?.hasInitializedExploreSession,
        existingSummary: this.body?.sessionSummary,
        dialogs: this.getSessionDialogs(),
      });
      const nextSession = this.resolveUpdatedAssistantSession({
        status: 'active',
        summary: plan.exploreSummary,
        dialogs: plan.hasExistingExploreSession ? plan.retainedTurns : [],
      });

      patch = {
        isExploring: true,
        isPipClosed: false,
        hasIntroduced: true,
        hasInitializedExploreSession: true,
        activePageTitle: undefined,
        pendingDispatcherQueue: [],
        pendingBargeInAppendContent: null,
        pendingNavigationInference: false,
        pendingNavigationSyncReason: null,
        lastAppendedNavigationSignature: null,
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
      };
    } else if (isPipClosedPrompt) {
      patch = {
        isExploring: false,
        isPipClosed: true,
        stagedUserTurnPayload: null,
        pendingDispatcherQueue: [],
        pendingBargeInAppendContent: null,
        pendingNavigationInference: false,
        pendingNavigationSyncReason: null,
        pendingQuotaRotatePayload: null,
        sessionRotationResetId: (this.body?.sessionRotationResetId ?? 0) + 1,
        status: 'thinking',
        activeExpectIntent: false,
        pendingPriorSpokenText: undefined,
        thoughtPriorSpokenText: priorSpoken || undefined,
        thoughtPrompt: promptText,
        thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
      };
    } else {
      patch = {
        status: 'thinking',
        activeExpectIntent: false,
        pendingPriorSpokenText: undefined,
        thoughtPriorSpokenText: priorSpoken || undefined,
        thoughtPrompt: promptText,
        thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
      };
    }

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
    this.handleStorageUserDataSnapshot(signal);
    this.handleStorageInteractionPageMap(signal);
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
      this.updateDisposition({
        hasSavedUserData: hasAnySavedData,
        ...(hasSavedRequirements && req
          ? { requirements: this.mergeDefinedRequirements(this.body?.requirements, req) }
          : {}),
      });
    }
  }

  @onStorageChanged('interaction.page.map')
  private handleStorageInteractionPageMap(signal: Signal): void {
    const raw = signal?.value as
      | {
          url?: string;
          title?: string;
          description?: string;
          links?: Array<{ text?: string }>;
          menu?: Array<{ text?: string; visible?: boolean }>;
          images?: Array<{ alt?: string; visible?: boolean }>;
        }
      | undefined;
    if (
      raw &&
      typeof raw === 'object' &&
      raw.url &&
      this.body?.isExploring &&
      !this.body?.isPipClosed
    ) {
      const title = (raw.title ?? '').trim();
      if (title && title !== this.body?.activePageTitle) {
        this.updateDisposition({
          activePageTitle: title,
        });
      }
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
      const queuedDispatcherContent = this.formatQueuedDispatcherContent(
        this.body?.pendingDispatcherQueue ?? [],
      );
      this.updateDisposition({
        status: 'listening',
        interrupted: true,
        deferredNavigationContext: null,
        pendingDispatcherQueue: [],
        pendingBargeInAppendContent: queuedDispatcherContent || null,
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
        stagedUserTurnPayload: null,
        pendingDispatcherCancelPayload: {
          reason: 'barge-in',
          preservePersistence: true,
        },
        dispatcherCancelEventId: (this.body?.dispatcherCancelEventId ?? 0) + 1,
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
      speakingTimestamp: Date.now(),
    });
  }

  private handleVoiceStopped(_signal: Signal): void {
    this.updateDisposition({
      interrupted: false,
      speechText: undefined,
      pendingBargeInAppendContent: null,
    });
  }

  private handleVoiceSpoken(signal: Signal): void {
    const spokenText = (signal?.value as { text?: string } | undefined)?.text?.trim();
    const dialogs = this.getSessionDialogs();
    const lastTurnRole = dialogs[dialogs.length - 1]?.role;
    const spokenTurnPatch =
      this.body?.isExploring && spokenText && lastTurnRole !== 'assistant'
        ? this.buildRecordedTurnPatch('assistant', spokenText)
        : {};
    const canDrainPostSpeech = Boolean(
      this.body?.isExploring &&
        !this.body?.isPipClosed &&
        !this.body?.interrupted &&
        !this.body?.isUserSpeaking,
    );
    const queuedDispatcherItems = this.body?.pendingDispatcherQueue ?? [];
    const shouldDrainDispatcherQueue = Boolean(
      canDrainPostSpeech && queuedDispatcherItems.length > 0,
    );
    const shouldDrainPendingNavigation = Boolean(
      canDrainPostSpeech && !shouldDrainDispatcherQueue && this.body?.pendingNavigationInference,
    );
    const shouldClearStaleNavSync = Boolean(
      shouldDrainDispatcherQueue && this.body?.pendingNavigationInference,
    );
    const queuedDirectSpeech = shouldDrainDispatcherQueue
      ? this.resolveDirectSpokenQueueText(queuedDispatcherItems)
      : '';
    const deferredPrompt =
      shouldDrainDispatcherQueue && !queuedDirectSpeech
        ? this.buildQueuedDispatcherReactionPrompt(queuedDispatcherItems, true)
        : shouldDrainPendingNavigation
          ? `${this.formatTurnContext()}\n##\n<directive>\nApply ASSISTANT_RULES.continuity. Briefly inform the user in natural Spanish (first person singular) about the latest navigation update and ask how they want to continue.\n</directive>`
          : '';
    const directSpokenPatch =
      shouldDrainDispatcherQueue && queuedDirectSpeech
        ? this.buildDirectSpokenDispatcherPatch(queuedDispatcherItems, queuedDirectSpeech, {
            ...(shouldClearStaleNavSync
              ? {
                  pendingNavigationInference: false,
                  pendingNavigationSyncReason: null,
                  pendingNavigationSetSyncPayload: {
                    pendingAssistantInference: false,
                    reason: 'drained-with-dispatcher-queue',
                  },
                  navigationSetSyncEventId: (this.body?.navigationSetSyncEventId ?? 0) + 1,
                }
              : {}),
          })
        : null;

    this.updateDisposition({
      ...spokenTurnPatch,
      status: directSpokenPatch ? 'speaking' : deferredPrompt ? 'thinking' : 'listening',
      hasIntroduced: true,
      ...(!this.body?.isExploring && spokenText && this.body?.speechText
        ? { pendingPriorSpokenText: spokenText }
        : {}),
      interrupted: false,
      speechText: undefined,
      pendingBargeInAppendContent: null,
      spokenTimestamp: Date.now(),
      ...(directSpokenPatch
        ? directSpokenPatch
        : shouldDrainDispatcherQueue
          ? {
              pendingDispatcherQueue: [],
              ...(shouldClearStaleNavSync
                ? {
                    pendingNavigationInference: false,
                    pendingNavigationSyncReason: null,
                    pendingNavigationSetSyncPayload: {
                      pendingAssistantInference: false,
                      reason: 'drained-with-dispatcher-queue',
                    },
                    navigationSetSyncEventId: (this.body?.navigationSetSyncEventId ?? 0) + 1,
                  }
                : {}),
              activeExpectIntent: false,
              thoughtPrompt: deferredPrompt,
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
                thoughtPrompt: deferredPrompt,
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

  private normalizeNavigationContextValue(raw: unknown): string | null {
    let normalized: string | null = null;
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      const lower = trimmed.toLowerCase();
      const isTechnicalKey =
        INVALID_NAVIGATION_KEY_VALUES.includes(lower) ||
        (!trimmed.includes(' ') && /^[a-z]+_[a-z_]+$/i.test(trimmed));
      if (trimmed.length > 0 && !NULL_LIKE_NAVIGATION_VALUES.includes(lower) && !isTechnicalKey) {
        normalized = trimmed;
      }
    }
    return normalized;
  }

  private isQueryDispatcherTool(toolName: string): boolean {
    const queryTools: readonly string[] = [
      ...DISPATCHER_ZERO_ARG_FAST_PATH_TOOLS,
      ...DISPATCHER_QUERY_FAST_PATH_TOOLS,
      ...DISPATCHER_PAGE_FAST_PATH_TOOLS,
    ];
    return queryTools.includes(toolName);
  }

  private handleOffscreenLlmIntent(signal: Signal): void {
    const payload = this.extractPayload<LlmIntentResult>(signal.value);
    const currentTurnSpeech = (payload?.speech ?? '').trim();
    let requestedNavContext = this.normalizeNavigationContextValue(
      payload?.navigationAim !== undefined
        ? payload.navigationAim
        : payload?.stateUpdate?.navigationAim,
    );
    const rawDispatcherAim = this.normalizeNavigationContextValue(
      payload?.dispatcherAim !== undefined
        ? payload.dispatcherAim
        : payload?.stateUpdate?.dispatcherAim,
    );
    console.info(
      '[OffscreenAssistant] 🧠 llm.intent:',
      JSON.stringify({ navigationAim: requestedNavContext, dispatcherAim: rawDispatcherAim }),
    );

    const hasNavigated = Boolean(
      this.body?.hasNavigated || (this.body?.navigationSession?.history?.length ?? 0) > 0,
    );
    const hasPendingDispatcher = (this.body?.dispatcherPendingCount ?? 0) > 0;

    const lastHistoryQuery = (
      this.body?.navigationSession?.history?.slice(-1)[0]?.query ?? ''
    )
      .trim()
      .toLowerCase();
    const normalizedNavCandidate = (requestedNavContext ?? '').toLowerCase();
    if (
      requestedNavContext &&
      hasNavigated &&
      (normalizedNavCandidate === (this.body?.lastDispatchedNavigationAim ?? '').toLowerCase() ||
        (lastHistoryQuery.length > 0 && normalizedNavCandidate === lastHistoryQuery))
    ) {
      console.info(
        '[OffscreenAssistant] 🔁 Ignoring unchanged navigationAim after hasNavigated:',
        requestedNavContext,
      );
      requestedNavContext = null;
    }

    if (!this.body?.interrupted && this.body?.isExploring && !this.body?.isPipClosed) {
      const lang = this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
      const now = Date.now();
      const dispatcherAimPatch: Partial<AssistantBody> = rawDispatcherAim
        ? {
            dispatcherPendingCount: (this.body?.dispatcherPendingCount ?? 0) + 1,
            pendingDispatcherDispatchPayload: {
              requestId: `disp_${now}`,
              language: lang,
              purpose: rawDispatcherAim,
              context: {
                context: {
                  aim: rawDispatcherAim,
                  ...(this.body?.lastUserTranscript
                    ? { userMessage: this.body.lastUserTranscript }
                    : {}),
                  ...(this.body?.lastAssistantQuestion
                    ? { previousAssistantQuestion: this.body.lastAssistantQuestion }
                    : {}),
                  ...(this.body?.activePageTitle
                    ? { activePageTitle: this.body.activePageTitle }
                    : {}),
                },
                tools: [],
              },
            },
            dispatcherDispatchEventId: (this.body?.dispatcherDispatchEventId ?? 0) + 1,
          }
        : {};

      let navigationPatch: Partial<AssistantBody> = {
        deferredNavigationContext: null,
      };
      if (requestedNavContext) {
        navigationPatch = hasPendingDispatcher
          ? { deferredNavigationContext: requestedNavContext }
          : {
              deferredNavigationContext: null,
              hasNavigated: true,
              lastDispatchedNavigationAim: requestedNavContext,
              pendingNavigationRequestPayload: {
                requestId: `nav_${now}`,
                language: lang,
                aim: buildNavigationAimWithRequirements(
                  requestedNavContext,
                  this.body?.requirements,
                  lang,
                ),
              },
              navigationRequestEventId: (this.body?.navigationRequestEventId ?? 0) + 1,
            };
      }

      this.updateDisposition({
        lastAssistantSpeech: currentTurnSpeech || this.body?.lastAssistantSpeech,
        ...dispatcherAimPatch,
        ...navigationPatch,
      });
    }
  }

  private buildDeferredNavigationPatch(
    nextPendingCount: number,
    requirements: Record<string, unknown> | undefined = this.body?.requirements,
  ): Record<string, unknown> {
    const deferredNavCtx = this.body?.deferredNavigationContext?.trim() ?? '';
    let patch: Record<string, unknown> = {};

    if (nextPendingCount === 0 && deferredNavCtx.length > 0) {
      const canDispatch =
        !this.body?.interrupted &&
        Boolean(this.body?.isExploring) &&
        !this.body?.isPipClosed;

      if (canDispatch) {
        const lang = this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
        const resolvedAim = buildNavigationAimWithRequirements(deferredNavCtx, requirements, lang);
        patch = {
          deferredNavigationContext: null,
          hasNavigated: true,
          lastDispatchedNavigationAim: deferredNavCtx,
          pendingNavigationRequestPayload: {
            requestId: `nav_${Date.now()}`,
            language: lang,
            aim: resolvedAim,
          },
          navigationRequestEventId: (this.body?.navigationRequestEventId ?? 0) + 1,
        };
      } else {
        patch = { deferredNavigationContext: null };
      }
    }

    return patch;
  }

  private resolveSaveRequirementsPatch(
    completed: DispatcherCompletedResult,
    nextPendingCount: number,
  ): Record<string, unknown> {
    const resultData = completed.result?.data as
      | { requirements?: Record<string, unknown> }
      | undefined;
    const savedRequirements =
      resultData?.requirements ??
      (completed.result?.requirements as Record<string, unknown> | undefined) ??
      completed.args;
    const prevRequirementsSaved = this.buildRequirementsSavedContext(this.body?.requirements);
    const mergedRequirements = this.mergeDefinedRequirements(
      this.body?.requirements,
      savedRequirements,
    );
    const requirementsSaved = this.buildRequirementsSavedContext(mergedRequirements);
    const didRequirementsChange =
      JSON.stringify(prevRequirementsSaved) !== JSON.stringify(requirementsSaved);
    const deferredNavPatch = this.buildDeferredNavigationPatch(nextPendingCount, mergedRequirements);
    const willDispatchNav = Boolean(deferredNavPatch.pendingNavigationRequestPayload);
    const shouldAppendSavedDelta =
      didRequirementsChange &&
      !this.body?.interrupted &&
      Boolean(this.body?.isExploring) &&
      !willDispatchNav;

    return {
      dispatcherPendingCount: nextPendingCount,
      requirements: mergedRequirements,
      hasSavedUserData: true,
      ...(shouldAppendSavedDelta
        ? {
            pendingAppendPayload: {
              content: `<requirements_updated>\n${JSON.stringify({
                requirementsSaved,
              })}\n</requirements_updated>`,
              role: 'user' as const,
            },
            appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
          }
        : {}),
      ...deferredNavPatch,
    };
  }

  private isAssistantBusy(): boolean {
    return this.body?.status === 'speaking' || this.body?.status === 'thinking';
  }

  private enqueueDispatcherReaction(
    item: PendingDispatcherReactionItem,
  ): PendingDispatcherReactionItem[] {
    const existing = this.body?.pendingDispatcherQueue ?? [];
    const filtered =
      item.kind === 'page_loaded_summary'
        ? existing.filter((entry) => entry.kind !== 'page_loaded_summary')
        : existing.filter((entry) => entry.content !== item.content);
    return [...filtered, item];
  }

  private formatQueuedDispatcherContent(items: PendingDispatcherReactionItem[]): string {
    return items
      .map((entry) => entry.content.trim())
      .filter((content) => content.length > 0)
      .join('\n##\n');
  }

  private resolveDirectSpokenQueueText(items: PendingDispatcherReactionItem[]): string {
    const canSpeakDirectly =
      items.length > 0 && items.every((entry) => Boolean(entry.spokenSummary?.trim()));
    return canSpeakDirectly
      ? items
          .map((entry) => entry.spokenSummary?.trim() ?? '')
          .filter((text) => text.length > 0)
          .join(' ')
      : '';
  }

  private buildDirectSpokenDispatcherPatch(
    items: PendingDispatcherReactionItem[],
    spokenText: string,
    extraPatch: Partial<AssistantBody> = {},
  ): Partial<AssistantBody> {
    const factsBlocks = this.formatQueuedDispatcherContent(items);
    const appendContent = factsBlocks
      ? `${factsBlocks}\n[ASSISTANT_PRESENTED]: ${spokenText}`
      : `[ASSISTANT_PRESENTED]: ${spokenText}`;
    const recordedTurnPatch = this.buildRecordedTurnPatch('assistant', spokenText);
    const latestPageTitle = [...items]
      .reverse()
      .find((entry) => Boolean(entry.pageTitle))?.pageTitle;

    console.info(`[OffscreenAssistant] 🗣️ direct dispatcher speech:\n${spokenText}`);

    return {
      ...extraPatch,
      ...recordedTurnPatch,
      ...(latestPageTitle ? { activePageTitle: latestPageTitle } : {}),
      pendingDispatcherQueue: [],
      pendingBargeInAppendContent: null,
      status: 'speaking',
      activeExpectIntent: false,
      speechText: spokenText,
      lastAssistantSpeech: spokenText,
      lastAssistantQuestion: spokenText.includes('?') ? spokenText : undefined,
      pendingAppendPayload: {
        content: appendContent,
        role: 'user' as const,
      },
      appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
      speakRequestId: (this.body?.speakRequestId ?? 0) + 1,
    };
  }

  private buildQueuedDispatcherReactionPrompt(
    items: PendingDispatcherReactionItem[],
    isPostSpeechContinuation: boolean,
  ): string {
    const blocks = this.formatQueuedDispatcherContent(items);
    const hasPageSummary = items.some((entry) => entry.kind === 'page_loaded_summary');
    const hasToolOrSaved = items.some((entry) => entry.kind !== 'page_loaded_summary');
    const latestPageTitle = [...items]
      .reverse()
      .find((entry) => Boolean(entry.pageTitle))?.pageTitle;
    let directive: string;

    if (isPostSpeechContinuation) {
      directive =
        hasPageSummary && hasToolOrSaved
          ? 'You just finished speaking and both the requested data and the loaded page summary arrived. Connect smoothly from what you just said without repeating it or apologizing, present ONLY the concrete stated findings from [PAGE_LOADED_SUMMARY], [TOOL_EXECUTION_SUCCESS], and [SAVED_USER_DATA] following ASSISTANT_RULES.continuity, ASSISTANT_RULES.language, ASSISTANT_RULES.style, and ASSISTANT_RULES.limits (omit any missing figure, zero placeholders or brackets), and ask how to continue.'
          : hasPageSummary
            ? 'You just finished speaking and the new page finished loading. Connect smoothly from what you just said without repeating it or apologizing, present ONLY the concrete stated findings from [PAGE_LOADED_SUMMARY] following ASSISTANT_RULES.continuity, ASSISTANT_RULES.language, ASSISTANT_RULES.style, and ASSISTANT_RULES.limits (omit any missing figure, zero placeholders or brackets), and ask how to continue.'
            : 'You just finished speaking and the requested data arrived. Connect smoothly from what you just said without repeating it or apologizing, and present ONLY the concrete stated findings from [TOOL_EXECUTION_SUCCESS] or [SAVED_USER_DATA] following ASSISTANT_RULES.continuity, ASSISTANT_RULES.language, ASSISTANT_RULES.style, and ASSISTANT_RULES.limits (omit any missing figure, zero placeholders or brackets).';
    } else {
      directive = hasPageSummary
        ? 'The new page has finished loading. Present ONLY the concrete stated findings from [PAGE_LOADED_SUMMARY] following ASSISTANT_RULES.continuity, ASSISTANT_RULES.language, ASSISTANT_RULES.style, and ASSISTANT_RULES.limits (omit any missing figure, zero placeholders or brackets), and ask how to continue.'
        : 'Present ONLY the concrete stated findings from [TOOL_EXECUTION_SUCCESS] or [SAVED_USER_DATA] directly following ASSISTANT_RULES.continuity, ASSISTANT_RULES.language, ASSISTANT_RULES.style, and ASSISTANT_RULES.limits (omit any missing figure, zero placeholders or brackets).';
    }

    return this.buildContextPrefixedPrompt(
      `${blocks}\n##\n<directive>\n${directive}\n</directive>`,
      latestPageTitle,
    );
  }

  private resolveGetRequirementsPatch(
    completed: DispatcherCompletedResult,
    nextPendingCount: number,
    hasDeferredNav: boolean,
    isBusy: boolean,
    isUserSpeaking: boolean,
  ): Record<string, unknown> {
    const summaryText = completed.summary?.trim() ?? '';
    const resultData = completed.result?.data as
      | { requirements?: Record<string, unknown> }
      | undefined;
    const retrievedRequirements =
      resultData?.requirements ??
      (completed.result?.requirements as Record<string, unknown> | undefined);
    const mergedRequirements = retrievedRequirements
      ? this.mergeDefinedRequirements(this.body?.requirements, retrievedRequirements)
      : this.body?.requirements;
    const content = `[SAVED_USER_DATA]:\n${summaryText}`;
    const reactionItem: PendingDispatcherReactionItem = {
      kind: 'saved_user_data',
      content,
      timestamp: Date.now(),
    };
    const nextQueue = this.enqueueDispatcherReaction(reactionItem);

    return {
      dispatcherPendingCount: nextPendingCount,
      ...(mergedRequirements ? { requirements: mergedRequirements } : {}),
      hasSavedUserData: true,
      ...this.buildDeferredNavigationPatch(nextPendingCount, mergedRequirements),
      ...(hasDeferredNav || isUserSpeaking
        ? {
            pendingAppendPayload: { content, role: 'user' as const },
            appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
          }
        : isBusy
          ? {
              pendingDispatcherQueue: nextQueue,
            }
          : {
              pendingDispatcherQueue: [],
              status: 'thinking',
              activeExpectIntent: false,
              thoughtPrompt: this.buildQueuedDispatcherReactionPrompt(nextQueue, false),
              thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
            }),
    };
  }

  private resolveGenericDispatcherPatch(
    completed: DispatcherCompletedResult,
    nextPendingCount: number,
    hasDeferredNav: boolean,
    isBusy: boolean,
    isUserSpeaking: boolean,
  ): Record<string, unknown> {
    const isQueryTool = this.isQueryDispatcherTool(completed.tool);
    const summary = completed.summary?.trim() ?? '';
    const spokenSummary = completed.spokenSummary?.trim() ?? '';
    const content = summary ? `[TOOL_EXECUTION_SUCCESS]:\n${summary}` : '';
    let patch: Record<string, unknown>;

    if (!content && !spokenSummary) {
      patch = {
        dispatcherPendingCount: nextPendingCount,
        ...this.buildDeferredNavigationPatch(nextPendingCount),
      };
    } else if (!isQueryTool || hasDeferredNav || isUserSpeaking) {
      patch = {
        dispatcherPendingCount: nextPendingCount,
        pendingAppendPayload: {
          content: content || `[TOOL_EXECUTION_SUCCESS]:\n${spokenSummary}`,
          role: 'user' as const,
        },
        appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
        ...this.buildDeferredNavigationPatch(nextPendingCount),
      };
    } else if (isBusy) {
      const nextQueue = this.enqueueDispatcherReaction({
        kind: 'tool_result',
        content: content || `[TOOL_EXECUTION_SUCCESS]:\n${spokenSummary}`,
        ...(spokenSummary ? { spokenSummary } : {}),
        timestamp: Date.now(),
      });
      patch = {
        dispatcherPendingCount: nextPendingCount,
        pendingDispatcherQueue: nextQueue,
        ...this.buildDeferredNavigationPatch(nextPendingCount),
      };
    } else {
      const nextQueue = this.enqueueDispatcherReaction({
        kind: 'tool_result',
        content: content || `[TOOL_EXECUTION_SUCCESS]:\n${spokenSummary}`,
        ...(spokenSummary ? { spokenSummary } : {}),
        timestamp: Date.now(),
      });
      const directSpeech = this.resolveDirectSpokenQueueText(nextQueue);
      patch = directSpeech
        ? {
            dispatcherPendingCount: nextPendingCount,
            ...this.buildDeferredNavigationPatch(nextPendingCount),
            ...this.buildDirectSpokenDispatcherPatch(nextQueue, directSpeech),
          }
        : {
            dispatcherPendingCount: nextPendingCount,
            pendingDispatcherQueue: [],
            ...this.buildDeferredNavigationPatch(nextPendingCount),
            status: 'thinking',
            activeExpectIntent: false,
            thoughtPrompt: this.buildQueuedDispatcherReactionPrompt(nextQueue, false),
            thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
          };
    }

    return patch;
  }

  private resolvePageLoadedSummaryPatch(
    completed: DispatcherCompletedResult,
  ): Record<string, unknown> {
    const facts = completed.summary?.trim() ?? '';
    const spokenSummary = completed.spokenSummary?.trim() ?? '';
    let patch: Record<string, unknown> = {};

    if ((facts || spokenSummary) && this.body?.isExploring && !this.body?.isPipClosed) {
      const pageTitle =
        typeof completed.result?.title === 'string'
          ? completed.result.title.trim()
          : (this.body?.activePageTitle ?? '');
      const summaryBlock = `[PAGE_LOADED_SUMMARY]: ${JSON.stringify({
        ...(pageTitle ? { title: pageTitle } : {}),
        facts: facts || spokenSummary,
      })}`;
      const userActive = Boolean(this.body?.isUserSpeaking);
      const isBusy = this.isAssistantBusy();
      const reactionItem: PendingDispatcherReactionItem = {
        kind: 'page_loaded_summary',
        content: summaryBlock,
        ...(spokenSummary ? { spokenSummary } : {}),
        ...(pageTitle ? { pageTitle } : {}),
        timestamp: Date.now(),
      };

      if (userActive) {
        patch = {
          ...(pageTitle ? { activePageTitle: pageTitle } : {}),
          pendingAppendPayload: {
            content: summaryBlock,
            role: 'user' as const,
          },
          appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
        };
      } else if (isBusy) {
        patch = {
          ...(pageTitle ? { activePageTitle: pageTitle } : {}),
          pendingNavigationInference: false,
          pendingNavigationSyncReason: null,
          pendingDispatcherQueue: this.enqueueDispatcherReaction(reactionItem),
        };
      } else {
        const nextQueue = this.enqueueDispatcherReaction(reactionItem);
        const directSpeech = this.resolveDirectSpokenQueueText(nextQueue);
        patch = directSpeech
          ? {
              ...(pageTitle ? { activePageTitle: pageTitle } : {}),
              pendingNavigationInference: false,
              pendingNavigationSyncReason: null,
              ...this.buildDirectSpokenDispatcherPatch(nextQueue, directSpeech),
            }
          : {
              ...(pageTitle ? { activePageTitle: pageTitle } : {}),
              pendingNavigationInference: false,
              pendingNavigationSyncReason: null,
              pendingDispatcherQueue: [],
              status: 'thinking',
              activeExpectIntent: false,
              thoughtPrompt: this.buildQueuedDispatcherReactionPrompt(nextQueue, false),
              thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
            };
      }
    }

    return patch;
  }

  private handleDispatcherCompleted(signal: Signal): void {
    const completed = signal?.value as DispatcherCompletedResult | undefined;
    if (completed && !this.body?.isPipClosed) {
      if (completed.purpose === 'page_loaded_summary') {
        const pagePatch = this.resolvePageLoadedSummaryPatch(completed);
        if (Object.keys(pagePatch).length > 0) {
          this.updateDisposition(pagePatch);
        }
      } else {
        const nextPendingCount = Math.max(0, (this.body?.dispatcherPendingCount ?? 0) - 1);
        const isBusy = this.isAssistantBusy();
        const isUserSpeaking = Boolean(this.body?.isUserSpeaking);
        const hasDeferredNav =
          nextPendingCount === 0 &&
          !this.body?.interrupted &&
          Boolean(this.body?.isExploring) &&
          (this.body?.deferredNavigationContext?.trim() ?? '').length > 0;

        let patch: Record<string, unknown>;
        if (completed.result?.skipped) {
          patch = {
            dispatcherPendingCount: nextPendingCount,
            ...this.buildDeferredNavigationPatch(nextPendingCount),
          };
        } else {
          switch (completed.tool) {
            case 'save_requirements':
              patch = this.resolveSaveRequirementsPatch(completed, nextPendingCount);
              break;

            case 'get_requirements':
              patch = completed.summary?.trim()
                ? this.resolveGetRequirementsPatch(
                    completed,
                    nextPendingCount,
                    hasDeferredNav,
                    isBusy,
                    isUserSpeaking,
                  )
                : this.resolveGenericDispatcherPatch(
                    completed,
                    nextPendingCount,
                    hasDeferredNav,
                    isBusy,
                    isUserSpeaking,
                  );
              break;

            default:
              patch = this.resolveGenericDispatcherPatch(
                completed,
                nextPendingCount,
                hasDeferredNav,
                isBusy,
                isUserSpeaking,
              );
              break;
          }
        }

        this.updateDisposition(patch);
      }
    }
  }

  private isBackgroundDispatcherFailure(failed: DispatcherFailedResult): boolean {
    const isBusyOrUserSpeaking = this.isAssistantBusy() || Boolean(this.body?.isUserSpeaking);
    const isBackgroundEvaluation =
      failed.purpose === DISPATCHER_EVALUATE_TURN_PURPOSE ||
      failed.purpose === 'save_requirements' ||
      failed.tool === 'save_requirements';
    return isBusyOrUserSpeaking || isBackgroundEvaluation;
  }

  private resolveDispatcherFailedPatch(
    failed: DispatcherFailedResult,
    nextPendingCount: number,
  ): Record<string, unknown> {
    const deferredPatch = this.buildDeferredNavigationPatch(nextPendingCount);
    const hasDeferredNav =
      nextPendingCount === 0 &&
      !this.body?.interrupted &&
      (this.body?.deferredNavigationContext?.trim() ?? '').length > 0;
    const errorContent = `[TOOL_EXECUTION_ERROR]: (${failed.operation}) ${failed.message}`;
    let patch: Record<string, unknown>;

    if (hasDeferredNav) {
      console.warn(
        `[OffscreenAssistant] ⚠️ Dispatcher falló (${failed.operation}); continuando navegación diferida:`,
        failed.message,
      );
      patch = {
        dispatcherPendingCount: nextPendingCount,
        ...deferredPatch,
      };
    } else if (this.isBackgroundDispatcherFailure(failed)) {
      console.warn(
        `[OffscreenAssistant] ⚠️ Dispatcher falló en segundo plano (${failed.operation}); no interrumpo TTS activo:`,
        failed.message,
      );
      patch = {
        dispatcherPendingCount: nextPendingCount,
        ...deferredPatch,
        pendingAppendPayload: {
          content: errorContent,
          role: 'user' as const,
        },
        appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
      };
    } else {
      patch = {
        dispatcherPendingCount: nextPendingCount,
        ...deferredPatch,
        status: 'thinking',
        activeExpectIntent: false,
        thoughtPrompt: this.buildContextPrefixedPrompt(errorContent),
        thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
      };
    }

    return patch;
  }

  private handleDispatcherFailed(signal: Signal): void {
    const failed = signal?.value as DispatcherFailedResult | undefined;
    if (failed && this.body?.isExploring && !this.body?.isPipClosed) {
      const nextPendingCount = Math.max(0, (this.body?.dispatcherPendingCount ?? 0) - 1);
      this.updateDisposition(this.resolveDispatcherFailedPatch(failed, nextPendingCount));
    }
  }

  private applyNavigationReaction(params: {
    session: NavigationSessionData;
    signature: string;
    contextBlock: string;
    syncReason: string;
    activePageTitle?: string | null;
  }): void {
    const isInactive = !this.body?.isExploring || Boolean(this.body?.isPipClosed);
    const nextPageTitle =
      !isInactive && params.activePageTitle !== undefined
        ? (params.activePageTitle ?? undefined)
        : this.body?.activePageTitle;
    const userActive = Boolean(this.body?.isUserSpeaking || this.body?.interrupted);
    const isDuplicateAppend = this.body?.lastAppendedNavigationSignature === params.signature;
    const sanitizedContextBlock = params.contextBlock
      .replace(/https?:\/\/\S+/gi, '')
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
        activePageTitle: nextPageTitle,
        pendingNavigationInference: false,
        pendingNavigationSyncReason: null,
        pendingNavigationSetSyncPayload: {
          pendingAssistantInference: false,
          reason: userActive ? 'user-active-append' : 'awaiting-page-summary',
        },
        navigationSetSyncEventId: (this.body?.navigationSetSyncEventId ?? 0) + 1,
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

  private handleNavigationPageChanged(signal: Signal): void {
    const event = signal?.value as NavigationPageChangedResult | undefined;
    if (event?.session && event.url) {
      const contextBlock = formatNavigationUpdateForAssistant({
        source: event.source,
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
      });
    }
  }

  private handleNavigationCompleted(signal: Signal): void {
    const result = signal?.value as NavigationCompletedResult | undefined;
    if (result?.session) {
      const contextBlock = formatNavigationUpdateForAssistant({
        source: 'assisted',
        title: result.page?.title,
        query: result.page?.query ?? null,
        context: result.page?.context,
        summary: result.summary,
      });
      const signature = `completed:${result.tool}:${result.timestamp}`;
      this.applyNavigationReaction({
        session: result.session,
        signature,
        contextBlock,
        syncReason: `completed:${result.tool}`,
        ...(result.page ? { activePageTitle: result.page.title } : {}),
      });
    }
  }

  private handleNavigationSessionUpdated(signal: Signal): void {
    const updated = signal?.value as NavigationSessionUpdatedResult | undefined;
    if (updated?.session) {
      const isExploringActive = Boolean(this.body?.isExploring && !this.body?.isPipClosed);
      const clearedTab = updated.session.currentTabId === null;
      const shouldClearPageTitle = isExploringActive && clearedTab;
      const allowHydratedPendingFlag = Boolean(
        isExploringActive && updated.sync?.pendingAssistantInference,
      );

      this.updateDisposition({
        navigationSession: updated.session,
        ...(shouldClearPageTitle ? { activePageTitle: undefined } : {}),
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
        dialogs: data.dialogs,
      };
      this.updateDisposition({
        ...(!this.body?.requirements && legacyRequirements
          ? { requirements: legacyRequirements }
          : {}),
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
      ...(priorSpoken ? { pendingPriorSpokenText: undefined } : {}),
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
    if (session && (session.dialogs.length > 0 || Boolean(session.summary))) {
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

  @onDispositionChanged<number>('dispatcherCancelEventId')
  private onDispatcherCancelEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingDispatcherCancelPayload;
    if (eventId && payload) {
      this.pulse(DispatcherSignalType.CANCEL, payload);
    }
  }

  @onDispositionChanged<number>('userTurnStorageEventId')
  private onUserTurnStorageEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingUserTurnStoragePayload;
    if (eventId && payload) {
      this.pulse(CommunicationSignalType.SET, {
        event: DISPATCHER_STORAGE_EVENTS.USER_TURN,
        value: payload,
      });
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
