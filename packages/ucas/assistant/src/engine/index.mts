import {
  Uca,
  onDispositionChanged,
  onDispositionEqual,
  onDispositionPresent,
  type Cooky,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine';
import {
  DataType as LlmDataType,
  LlmIntent,
  LlmRoutingPolicy,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import { LlmUca } from '@nhiko/uca-llm/engine';
import { llmStreamedResultSchema } from '@nhiko/uca-llm/schema';
import type {
  LlmProgressResult,
  LlmResponseResult,
  LlmStreamedResult,
} from '@nhiko/uca-llm/types';
import {
  __ID__,
  AIM,
  DataType,
  DEFAULT_ASSISTANT_BODY,
  DEFAULT_INITIAL_PROMPTS,
  DEFAULT_LANGUAGE,
  SignalType,
  SPOKEN_LANGUAGE_NAMES,
} from '../constants.mjs';
import {
  ASSISTANT_RESPONSE_SCHEMA_PROMPT_BLOCK,
  ASSISTANT_SETUP_RESPONSE_JSON_SCHEMA,
  ASSISTANT_SETUP_RESPONSE_SCHEMA_PROMPT_BLOCK,
  ASSISTANT_TURN_RESPONSE_JSON_SCHEMA,
  buildAssistantRulesPromptBlock,
} from '../helpers.mjs';
import {
  assistantAppendPayloadSchema,
  assistantAvailableResultSchema,
  assistantCheckSuitabilityPayloadSchema,
  assistantConfigurePayloadSchema,
  assistantDownloadPayloadSchema,
  assistantErrorSchema,
  assistantListenPayloadSchema,
  assistantListenResultSchema,
  assistantPreparePayloadSchema,
  assistantProgressResultSchema,
  assistantResponseResultSchema,
  assistantSpeakPayloadSchema,
  assistantSpeakResultSchema,
  assistantStatusResultSchema,
  assistantStreamResultSchema,
  assistantSuitabilityResultSchema,
  assistantThinkPayloadSchema,
  assistantThinkResultSchema,
  assistantTypePayloadSchema,
  assistantTypeResultSchema,
  assistantWaitPayloadSchema,
} from '../schema.mjs';
import type {
  AssistantAppendPayload,
  AssistantAvailableResult,
  AssistantBody,
  AssistantConfigurePayload,
  AssistantDownloadPayload,
  AssistantListenPayload,
  AssistantPreparePayload,
  AssistantProgressResult,
  AssistantSpeakPayload,
  AssistantSuitabilityResult,
  AssistantThinkPayload,
  AssistantTypePayload,
  AssistantWaitPayload,
} from '../types.mjs';

export class AssistantUca extends Uca<AssistantBody> {
  static readonly __ID__: string = __ID__;
  static readonly AIM: string = AIM;

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(LlmUca, { source: `${this.id}:${LlmUca.__ID__}` }),
    ];
  }

  static override disposition: Disposition<AssistantBody> = {
    aim: {
      description: AssistantUca.AIM,
      body: {
        ...DEFAULT_ASSISTANT_BODY,
        configureRequestId: 0,
        downloadRequestId: 0,
        sessionRequestId: 0,
        sessionRotateRequestId: 0,
        thinkRequestId: 0,
        speakRequestId: 0,
        appendRequestId: 0,
        responseId: 0,
        suitabilityCheckId: 0,
        availableSyncId: 0,
        hearingStartRequestId: 0,
        voiceSetupRequestId: 0,
        hearingStreamId: 0,
        llmStreamedId: 0,
        isPipClosed: false,
        pendingBrainQueue: [],
        pendingBargeInAppendContent: null,
        pendingThinkAfterSession: null,
        pendingQuotaRotation: null,
        pendingQuotaRotationOverflow: false,
        brainTurnEventId: 0,
        brainCancelEventId: 0,
        brainSetSyncEventId: 0,
        brainPendingCount: 0,
        pendingNavigationInference: false,
        hearingTurnResetToken: 0,
      },
    },
    reactTo: [
      SignalType.CONFIGURE,
      SignalType.CHECK_SUITABILITY,
      SignalType.DOWNLOAD,
      SignalType.PREPARE,
      SignalType.SPEAK,
      SignalType.THINK,
      SignalType.WAIT,
      SignalType.TYPE,
      SignalType.LISTEN,
      SignalType.APPEND,
      LlmSignalType.STATUS,
      LlmSignalType.PROGRESS,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.RESPONSE,
      LlmSignalType.STREAMED,
      LlmSignalType.ERROR,
    ],
    inputs: [
      {
        signal: SignalType.CONFIGURE,
        type: DataType.CONFIGURE_PAYLOAD,
        schema: assistantConfigurePayloadSchema,
        description: 'Configure assistant policy, intent, and language',
        handler: AssistantUca.prototype.handleConfigure,
      },
      {
        signal: SignalType.CHECK_SUITABILITY,
        type: DataType.CHECK_SUITABILITY_PAYLOAD,
        schema: assistantCheckSuitabilityPayloadSchema,
        description: 'Check hardware suitability for local inference',
        handler: AssistantUca.prototype.handleCheckSuitability,
      },
      {
        signal: SignalType.DOWNLOAD,
        type: DataType.DOWNLOAD_PAYLOAD,
        schema: assistantDownloadPayloadSchema,
        description: 'Initiate or report model download',
        handler: AssistantUca.prototype.handleDownload,
      },
      {
        signal: SignalType.PREPARE,
        type: DataType.PREPARE_PAYLOAD,
        schema: assistantPreparePayloadSchema,
        description: 'Prepare and warm up assistant LLM session',
        handler: AssistantUca.prototype.handlePrepare,
      },
      {
        signal: SignalType.SPEAK,
        type: DataType.SPEAK_PAYLOAD,
        schema: assistantSpeakPayloadSchema,
        description: 'Emit discrete speech utterance',
        handler: AssistantUca.prototype.handleSpeak,
      },
      {
        signal: SignalType.THINK,
        type: DataType.THINK_PAYLOAD,
        schema: assistantThinkPayloadSchema,
        description: 'Trigger streaming inference on a discrete prompt',
        handler: AssistantUca.prototype.handleThink,
      },
      {
        signal: SignalType.WAIT,
        type: DataType.WAIT_PAYLOAD,
        schema: assistantWaitPayloadSchema,
        description: 'Place assistant in waiting state',
        handler: AssistantUca.prototype.handleWait,
      },
      {
        signal: SignalType.TYPE,
        type: DataType.TYPE_PAYLOAD,
        schema: assistantTypePayloadSchema,
        description: 'Indicate typing activity',
        handler: AssistantUca.prototype.handleType,
      },
      {
        signal: SignalType.LISTEN,
        type: DataType.LISTEN_PAYLOAD,
        schema: assistantListenPayloadSchema,
        description: 'Activate voice listening',
        handler: AssistantUca.prototype.handleListen,
      },
      {
        signal: SignalType.APPEND,
        type: DataType.APPEND_PAYLOAD,
        schema: assistantAppendPayloadSchema,
        description: 'Append context to active LLM session without triggering inference',
        handler: AssistantUca.prototype.handleAppend,
      },
      {
        signal: LlmSignalType.STATUS,
        type: LlmDataType.STATUS_RESULT,
        description: 'React to LLM status updates',
        handler: AssistantUca.prototype.handleLlmStatus,
      },
      {
        signal: LlmSignalType.PROGRESS,
        type: LlmDataType.PROGRESS_RESULT,
        description: 'React to LLM model download progress',
        handler: AssistantUca.prototype.handleLlmProgress,
      },
      {
        signal: LlmSignalType.RESPONSE,
        type: LlmDataType.RESPONSE_RESULT,
        description: 'React to single-shot LLM text response',
        handler: AssistantUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.STREAMED,
        type: LlmDataType.STREAMED_RESULT,
        schema: llmStreamedResultSchema,
        description: 'React to transformed LLM ReadableStream',
        handler: AssistantUca.prototype.handleLlmStreamed,
      },
      {
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'React to LLM operational error',
        handler: AssistantUca.prototype.handleLlmError,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'React to LLM session creation confirmation',
        handler: AssistantUca.prototype.handleLlmSessionCreated,
      },
    ],
    outputs: [
      {
        signal: SignalType.SUITABILITY,
        type: DataType.SUITABILITY_RESULT,
        schema: assistantSuitabilityResultSchema,
        description: 'Hardware suitability diagnostic report',
      },
      {
        signal: SignalType.PROGRESS,
        type: DataType.PROGRESS_RESULT,
        schema: assistantProgressResultSchema,
        description: 'Model download progress update',
      },
      {
        signal: SignalType.AVAILABLE,
        type: DataType.AVAILABLE_RESULT,
        schema: assistantAvailableResultSchema,
        description: 'Assistant availability update',
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_RESULT,
        schema: assistantStreamResultSchema,
        description: 'Continuous text stream for UI consumers',
      },
      {
        signal: SignalType.TRANSCRIPT,
        type: DataType.STREAM_RESULT,
        schema: assistantStreamResultSchema,
        description: 'Real-time user voice transcript stream',
      },
      {
        signal: SignalType.RESPONSE,
        type: DataType.RESPONSE_RESULT,
        schema: assistantResponseResultSchema,
        description: 'Final structured assistant response',
      },
      {
        signal: SignalType.DOWNLOADED,
        type: DataType.DOWNLOADED_RESULT,
        schema: assistantStatusResultSchema,
        description: 'Model downloaded notification',
      },
      {
        signal: SignalType.READY,
        type: DataType.READY_RESULT,
        schema: assistantStatusResultSchema,
        description: 'Assistant ready notification',
      },
      {
        signal: SignalType.SPEAKING,
        type: DataType.SPEAKING_RESULT,
        schema: assistantSpeakResultSchema,
        description: 'Assistant speaking notification',
      },
      {
        signal: SignalType.SPOKEN,
        type: DataType.SPOKEN_RESULT,
        schema: assistantSpeakResultSchema,
        description: 'Assistant speech finished notification',
      },
      {
        signal: SignalType.THINKING,
        type: DataType.THINKING_RESULT,
        schema: assistantThinkResultSchema,
        description: 'Assistant thinking notification',
      },
      {
        signal: SignalType.THOUGHT,
        type: DataType.THOUGHT_RESULT,
        schema: assistantThinkResultSchema,
        description: 'Assistant thought completed notification',
      },
      {
        signal: SignalType.WAITING,
        type: DataType.WAITING_RESULT,
        schema: assistantStatusResultSchema,
        description: 'Assistant waiting notification',
      },
      {
        signal: SignalType.TYPING,
        type: DataType.TYPING_RESULT,
        schema: assistantTypeResultSchema,
        description: 'Assistant typing notification',
      },
      {
        signal: SignalType.TYPED,
        type: DataType.TYPED_RESULT,
        schema: assistantTypeResultSchema,
        description: 'Assistant typed notification',
      },
      {
        signal: SignalType.LISTENING,
        type: DataType.LISTENING_RESULT,
        schema: assistantListenResultSchema,
        description: 'Assistant listening notification',
      },
      {
        signal: SignalType.LISTENED,
        type: DataType.LISTENED_RESULT,
        schema: assistantListenResultSchema,
        description: 'Assistant listened notification',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: assistantErrorSchema,
        description: 'Assistant operational error notification',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Synchronize assistant state to Session Storage',
      },
      {
        signal: LlmSignalType.CONFIGURE,
        type: LlmDataType.CONFIGURE_PAYLOAD,
        description: 'Configure policy and directives in LLM UCA',
      },
      {
        signal: LlmSignalType.DOWNLOAD,
        type: LlmDataType.DOWNLOAD_PAYLOAD,
        description: 'Request model download in LLM UCA',
      },
      {
        signal: LlmSignalType.STREAM,
        type: LlmDataType.STREAM_PAYLOAD,
        description: 'Dispatch streaming inference to LLM UCA',
      },
      {
        signal: LlmSignalType.APPEND,
        type: LlmDataType.APPEND_PAYLOAD,
        description: 'Append incremental context to LLM UCA',
      },
      {
        signal: LlmSignalType.CREATE_SESSION,
        type: LlmDataType.CREATE_SESSION_PAYLOAD,
        description: 'Create or rotate LLM session',
      },
    ],
  };

  constructor(id: string = AssistantUca.__ID__) {
    super(id);
  }

  protected handleCheckSuitability(_signal: Signal): void {
    const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    const ramGb =
      typeof navigator !== 'undefined' && 'deviceMemory' in navigator
        ? Number((navigator as unknown as { deviceMemory?: number }).deviceMemory)
        : 8;
    const reportedStatus = String(this.body?.availableResult?.status ?? '').toLowerCase();
    const promptApiStatus: string =
      reportedStatus === 'readily' ||
      reportedStatus === 'available' ||
      reportedStatus === 'after-download'
        ? reportedStatus
        : 'after-download';
    const isLocalFeasible = promptApiStatus !== 'no' && (ramGb >= 4 || hasWebGpu);
    const score = isLocalFeasible ? 'ideal' : 'adequate';

    const suitabilityResult: AssistantSuitabilityResult = {
      score,
      isLocalFeasible,
      promptApiStatus,
      hasWebGpu,
      ramGb,
      freeStorageMb: 4096,
      recommendation: isLocalFeasible ? 'prompt-api' : 'remote-fallback',
    };

    this.updateDisposition({
      suitability: suitabilityResult,
      suitabilityCheckId: (this.body?.suitabilityCheckId ?? 0) + 1,
    });
  }

  protected resolveVoiceSetupPatch(
    lang?: string,
    forceReset: boolean = false,
  ): Partial<AssistantBody> {
    const targetLang = (lang ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE)
      .split('-')[0]
      .toLowerCase();
    const needsSetup = forceReset || this.body?.configuredVoiceLanguage !== targetLang;
    return needsSetup
      ? {
          configuredVoiceLanguage: targetLang,
          voiceSetupRequestId: (this.body?.voiceSetupRequestId ?? 0) + 1,
        }
      : {};
  }

  protected resolveInitialPrompts(_lang?: string) {
    return DEFAULT_INITIAL_PROMPTS;
  }

  protected resolveResponseConstraint(expectIntent?: boolean): Record<string, unknown> {
    const shouldExpectIntent =
      typeof expectIntent === 'boolean'
        ? expectIntent
        : Boolean(this.body?.isExploring && this.body?.activeExpectIntent !== false);
    return shouldExpectIntent
      ? ASSISTANT_TURN_RESPONSE_JSON_SCHEMA
      : ASSISTANT_SETUP_RESPONSE_JSON_SCHEMA;
  }

  protected resolveSystemInstruction(
    lang?: string,
    isExploring: boolean = Boolean(this.body?.isExploring),
    hasIntroduced: boolean = Boolean(this.body?.hasIntroduced),
  ): string {
    const langCode = (lang ?? DEFAULT_LANGUAGE).split('-')[0]?.toLowerCase() ?? DEFAULT_LANGUAGE;
    const spokenLanguage = SPOKEN_LANGUAGE_NAMES[langCode] ?? 'Spanish';

    const sections = [
      buildAssistantRulesPromptBlock(`${spokenLanguage} (${langCode})`, isExploring, hasIntroduced),
      isExploring
        ? ASSISTANT_RESPONSE_SCHEMA_PROMPT_BLOCK
        : ASSISTANT_SETUP_RESPONSE_SCHEMA_PROMPT_BLOCK,
    ];

    return sections.join('\n##\n');
  }

  protected buildConfigureDispositionPatch(
    payload?: AssistantConfigurePayload,
    forceVoiceReset: boolean = false,
  ): Partial<AssistantBody> {
    const effectiveLang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const systemInstruction =
      payload?.systemInstruction?.trim() || this.resolveSystemInstruction(effectiveLang);
    const initialPrompts = this.resolveInitialPrompts(effectiveLang);

    return {
      listenLanguage: effectiveLang,
      systemInstruction,
      initialPrompts,
      configuredPolicy: payload?.policy ?? LlmRoutingPolicy.LOCAL_ONLY,
      configuredIntent: payload?.intent ?? LlmIntent.FAST,
      configureRequestId: (this.body?.configureRequestId ?? 0) + 1,
      ...this.resolveVoiceSetupPatch(effectiveLang, forceVoiceReset),
    };
  }

  protected handleConfigure(signal: Signal): void {
    const payload = this.extractPayload<AssistantConfigurePayload>(signal.value);
    this.updateDisposition(this.buildConfigureDispositionPatch(payload));
  }

  protected handleDownload(signal: Signal): void {
    const payload = this.extractPayload<AssistantDownloadPayload>(signal.value);
    this.updateDisposition({
      status: 'downloading',
      downloadModel: payload?.model,
      downloadRequestId: (this.body?.downloadRequestId ?? 0) + 1,
      ...this.resolveVoiceSetupPatch(),
    });
  }

  protected handlePrepare(signal: Signal): void {
    const payload = this.extractPayload<AssistantPreparePayload>(signal.value);
    const effectiveLang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const systemInstruction =
      payload?.systemInstruction?.trim() ||
      this.body?.systemInstruction?.trim() ||
      this.resolveSystemInstruction(effectiveLang);
    const initialPrompts = this.body?.initialPrompts ?? this.resolveInitialPrompts(effectiveLang);
    const alreadyWarmingSameSession =
      Boolean(this.body?.sessionRequested) &&
      this.body?.systemInstruction === systemInstruction &&
      (this.body?.listenLanguage ?? DEFAULT_LANGUAGE) === effectiveLang;

    this.updateDisposition({
      status: 'preparing',
      listenLanguage: effectiveLang,
      systemInstruction,
      initialPrompts,
      sessionRequested: true,
      ...(alreadyWarmingSameSession
        ? {}
        : { sessionRequestId: (this.body?.sessionRequestId ?? 0) + 1 }),
      ...this.resolveVoiceSetupPatch(effectiveLang),
    });
  }

  protected handleLlmSessionCreated(_signal: Signal): void {
    const isConversationalActive =
      this.body?.status === 'speaking' ||
      this.body?.status === 'listening' ||
      this.body?.status === 'thinking';
    this.updateDisposition({
      ...(isConversationalActive ? {} : { status: 'ready', ...this.resolveVoiceSetupPatch() }),
      sessionRequested: false,
    });
  }

  protected handleSpeak(signal: Signal): void {
    const payload = this.extractPayload<AssistantSpeakPayload>(signal.value);
    const text = payload?.text;
    if (text?.trim()) {
      const trimmed = text.trim();
      this.updateDisposition({
        status: 'speaking',
        speechText: text,
        pendingPriorSpokenText: trimmed,
        hasIntroduced: true,
        speakRequestId: (this.body?.speakRequestId ?? 0) + 1,
      });
    }
  }

  protected resolveEffectiveSystemInstruction(): string | undefined {
    return this.body?.systemInstruction;
  }

  protected handleThink(signal: Signal): void {
    const payload = this.extractPayload<AssistantThinkPayload>(signal.value);
    const promptText = payload?.prompt ?? '';
    this.updateDisposition({
      status: 'thinking',
      activeExpectIntent: Boolean(this.body?.isExploring),
      thoughtPrompt: promptText,
      thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
    });
  }

  protected handleAppend(signal: Signal): void {
    const payload = this.extractPayload<AssistantAppendPayload>(signal.value);
    if (payload?.content) {
      this.updateDisposition({
        pendingAppendPayload: {
          content: payload.content,
          role: payload.role ?? 'user',
        },
        appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
      });
    }
  }

  private handleWait(signal: Signal): void {
    const payload = this.extractPayload<AssistantWaitPayload>(signal.value);
    this.updateDisposition({
      status: 'waiting',
      waitReason: payload?.reason,
    });
  }

  private handleType(signal: Signal): void {
    const payload = this.extractPayload<AssistantTypePayload>(signal.value);
    this.updateDisposition({
      status: 'typing',
      typedText: payload?.text,
    });
  }

  protected buildListenDispositionPatch(
    payload?: AssistantListenPayload,
  ): Partial<AssistantBody> {
    const lang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const isCurrentlySpeaking =
      this.body?.status === 'speaking' || this.body?.status === 'thinking';
    const updates: Partial<AssistantBody> = {
      ...(isCurrentlySpeaking ? {} : { status: 'listening' }),
      listenLanguage: lang,
      listenContinuous: payload?.continuous,
      listenDeviceId: payload?.deviceId,
      ...this.resolveVoiceSetupPatch(lang),
    };
    if (payload?.language && payload.language !== this.body?.listenLanguage) {
      updates.systemInstruction = this.resolveSystemInstruction(lang);
      updates.initialPrompts = this.resolveInitialPrompts(lang);
    }
    return updates;
  }

  protected handleListen(signal: Signal): void {
    const payload = this.extractPayload<AssistantListenPayload>(signal.value);
    this.updateDisposition(this.buildListenDispositionPatch(payload));
  }

  protected handleLlmStatus(signal: Signal): void {
    const payload = signal.value as
      | { status?: string; suitability?: { isLocalFeasible?: boolean } }
      | undefined;
    const isReady = payload?.status === 'ready';
    const isAvailable = payload?.status === 'available' || isReady;
    const isBusyOrPreparing =
      this.body?.status === 'downloading' ||
      this.body?.status === 'preparing' ||
      this.body?.status === 'speaking' ||
      this.body?.status === 'listening' ||
      this.body?.status === 'thinking';

    this.updateDisposition({
      availableResult: {
        available: isAvailable,
        status: payload?.status ?? 'unknown',
        isLocalFeasible: payload?.suitability?.isLocalFeasible,
      },
      availableSyncId: (this.body?.availableSyncId ?? 0) + 1,
      ...(isReady && !isBusyOrPreparing
        ? { status: 'ready', ...this.resolveVoiceSetupPatch() }
        : {}),
    });
  }

  private handleLlmProgress(signal: Signal): void {
    const payload = this.extractPayload<LlmProgressResult>(signal.value);
    const percentage = payload?.percentage ?? 0;

    this.updateDisposition({
      progressResult: {
        percentage,
        loaded: payload?.loaded,
        total: payload?.total,
      },
      ...(percentage >= 100 ? { status: 'downloaded' } : {}),
    });
  }

  protected handleLlmStreamed(signal: Signal): void {
    const payload = this.extractPayload<LlmStreamedResult>(signal.value);
    if (payload?.stream) {
      const chatStream = payload.speechStream ?? payload.chatStream ?? payload.stream;
      this.pulse(CommunicationSignalType.SET, {
        event: SignalType.STREAM,
        stream: chatStream,
      });
    }
  }

  private handleLlmResponse(signal: Signal): void {
    const payload = this.extractPayload<LlmResponseResult>(signal.value);
    const text = payload?.text ?? '';

    this.updateDisposition({
      status: 'speaking',
      speechText: text,
      thoughtResult: text,
      responseId: (this.body?.responseId ?? 0) + 1,
    });
  }

  private handleLlmError(signal: Signal): void {
    const payload = signal.value as { operation?: string; message?: string } | undefined;
    this.updateDisposition({
      status: 'waiting',
      sessionRequested: false,
      lastError: {
        operation: payload?.operation ?? 'llm',
        message: payload?.message ?? 'LLM reported an error',
      },
    });
  }

  @onDispositionChanged<number>('configureRequestId')
  private onConfigureRequestIdChanged(requestId?: number): void {
    if (requestId) {
      this.pulse(LlmSignalType.CONFIGURE, {
        policy: this.body?.configuredPolicy ?? LlmRoutingPolicy.LOCAL_ONLY,
        intent: this.body?.configuredIntent ?? LlmIntent.FAST,
        systemInstruction: this.body?.systemInstruction,
        language: this.body?.listenLanguage,
      });
    }
  }

  @onDispositionChanged<number>('downloadRequestId')
  private onDownloadRequestIdChanged(requestId?: number): void {
    if (requestId) {
      this.pulse(LlmSignalType.DOWNLOAD, {
        model: this.body?.downloadModel,
      });
    }
  }

  @onDispositionChanged<number>('sessionRequestId')
  private onSessionRequestIdChanged(requestId?: number): void {
    if (requestId) {
      this.pulse(LlmSignalType.CREATE_SESSION, {
        systemInstruction: this.body?.systemInstruction,
        initialPrompts: this.body?.initialPrompts,
        language: this.body?.listenLanguage,
      });
    }
  }

  @onDispositionChanged<number>('sessionRotateRequestId')
  private onSessionRotateRequestIdChanged(requestId?: number): void {
    if (requestId) {
      const mode = this.body?.sessionRecreateMode ?? 'clone';
      this.pulse(LlmSignalType.CREATE_SESSION, {
        ...(this.body?.configuredPolicy ? { policy: this.body.configuredPolicy } : {}),
        systemInstruction: this.resolveEffectiveSystemInstruction(),
        initialPrompts: this.body?.initialPrompts,
        ...(this.body?.pendingSeedPrompts?.length
          ? { seedPrompts: this.body.pendingSeedPrompts }
          : {}),
        language: this.body?.listenLanguage,
        force: true,
        cloneFromBase: mode === 'clone',
        resetBase: mode === 'reset',
      });
    }
  }

  @onDispositionChanged<number>('appendRequestId')
  private onAppendRequestIdChanged(requestId?: number): void {
    if (requestId && this.body?.pendingAppendPayload) {
      this.pulse(LlmSignalType.APPEND, this.body.pendingAppendPayload);
    }
  }

  @onDispositionChanged<number>('thinkRequestId')
  private onThinkRequestIdChanged(requestId?: number): void {
    if (requestId) {
      const promptText = this.body?.thoughtPrompt ?? '';
      const isSetupOrWindowEvent =
        promptText.startsWith('CURRENT SETUP STEP:') ||
        promptText.startsWith('FLOATING WINDOW EVENT:');
      const expectIntent =
        typeof this.body?.activeExpectIntent === 'boolean'
          ? this.body.activeExpectIntent
          : Boolean(this.body?.isExploring && !isSetupOrWindowEvent);

      const priorSpoken = this.body?.thoughtPriorSpokenText?.trim();
      const finalPrompt = promptText;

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
            delta: finalPrompt,
            prompt: finalPrompt,
          });
          controller.close();
        },
      });

      console.info(`[Assistant] 📝 think prompt:\n${finalPrompt}`);
      this.pulse(LlmSignalType.STREAM, {
        stream,
        intent: LlmIntent.CONVERSATIONAL,
        systemInstruction: this.resolveEffectiveSystemInstruction(),
        initialPrompts: this.body?.initialPrompts,
        language: this.body?.listenLanguage,
        responseConstraint: this.resolveResponseConstraint(expectIntent),
        omitResponseConstraintInput: true,
        expectIntent,
      });
    }
  }

  @onDispositionChanged<number>('responseId')
  private onResponseIdChanged(responseId?: number): void {
    if (responseId) {
      this.pulse(SignalType.RESPONSE, {
        speakText: this.body?.thoughtResult ?? '',
        status: 'speaking',
      });
    }
  }

  @onDispositionEqual('status', 'downloaded')
  private onStatusDownloaded(): void {
    this.pulse(SignalType.DOWNLOADED, {
      status: 'downloaded',
      timestamp: Date.now(),
    });
  }

  @onDispositionEqual('status', 'ready')
  private onStatusReady(): void {
    this.pulse(SignalType.READY, {
      status: 'ready',
      timestamp: Date.now(),
    });
  }

  @onDispositionEqual('status', 'ready')
  private onStatusReadySync(): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.ready',
      value: {
        status: 'ready',
        timestamp: Date.now(),
      },
    });
  }

  @onDispositionChanged<number>('suitabilityCheckId')
  private onSuitabilityCheckIdChanged(checkId?: number): void {
    if (checkId && this.body?.suitability) {
      this.pulse(SignalType.SUITABILITY, this.body.suitability);
    }
  }

  @onDispositionChanged<number>('suitabilityCheckId')
  private onSuitabilityCheckSync(checkId?: number): void {
    if (checkId && this.body?.suitability) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.suitability',
        value: this.body.suitability,
      });
    }
  }

  @onDispositionPresent<AssistantAvailableResult>('availableResult')
  private onAvailableResultPresent(result: AssistantAvailableResult): void {
    this.pulse(SignalType.AVAILABLE, result);
  }

  @onDispositionChanged<number>('availableSyncId')
  private onAvailableSyncIdChanged(syncId?: number): void {
    if (syncId && this.body?.availableResult) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.available',
        value: {
          ...this.body.availableResult,
          timestamp: Date.now(),
        },
      });
    }
  }

  @onDispositionPresent<AssistantProgressResult>('progressResult')
  private onProgressResultPresent(progress: AssistantProgressResult): void {
    this.pulse(SignalType.PROGRESS, progress);
  }

  @onDispositionChanged<AssistantProgressResult>('progressResult')
  private onProgressResultChanged(progress: AssistantProgressResult): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.progress',
      value: progress,
    });
  }

  @onDispositionChanged<{ operation: string; message: string }>('lastError')
  private onLastErrorChanged(lastError: { operation: string; message: string }): void {
    this.pulse(SignalType.ERROR, {
      operation: lastError.operation,
      message: lastError.message,
    });
  }

  @onDispositionEqual('status', 'speaking')
  private onStatusSpeaking(): void {
    this.pulse(SignalType.SPEAKING, {
      text: this.body?.speechText ?? '',
      status: 'speaking',
    });
  }

  @onDispositionEqual('status', 'thinking')
  private onStatusThinking(): void {
    this.pulse(SignalType.THINKING, {
      prompt: this.body?.thoughtPrompt ?? '',
      status: 'thinking',
    });
  }

  @onDispositionEqual('status', 'waiting')
  private onStatusWaiting(): void {
    this.pulse(SignalType.WAITING, {
      status: 'waiting',
      timestamp: Date.now(),
    });
  }

  @onDispositionEqual('status', 'typing')
  private onStatusTyping(): void {
    this.pulse(SignalType.TYPING, {
      text: this.body?.typedText ?? this.body?.speechText ?? '',
      status: 'typing',
    });
  }

  @onDispositionEqual('status', 'listening')
  private onStatusListening(): void {
    this.pulse(SignalType.LISTENING, {
      status: 'listening',
      language: this.body?.listenLanguage,
    });
  }
}

export default AssistantUca;
