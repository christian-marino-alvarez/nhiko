import {
  Uca,
  onDispositionChanged,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  SignalType as SemanticTurnSignalType,
  DataType as SemanticTurnDataType,
} from '@nhiko/capability-semantic-turn/constants';
import { isPureHesitationFiller } from '@nhiko/capability-semantic-turn/pipeline';
import type {
  SemanticTurnStreamResult,
  SemanticTurnWatchdogResumeResult,
} from '@nhiko/capability-semantic-turn/types';
import {
  SignalType as SileroVadSignalType,
  DataType as SileroVadDataType,
} from '@nhiko/capability-silero-vad/constants';
import type {
  SileroVadModeChangedResult,
  SileroVadSpeechEventResult,
} from '@nhiko/capability-silero-vad/types';
import {
  SignalType as SpeechRecognitionSignalType,
  DataType as SpeechRecognitionDataType,
} from '@nhiko/capability-speech-recognition/constants';
import type {
  SpeechRecognitionStreamResult,
  SpeechRecognitionErrorResult,
} from '@nhiko/capability-speech-recognition/types';
import {
  __ID__,
  AIM,
  SignalType,
  DataType,
  DEFAULT_LANGUAGE,
  DEFAULT_CONTINUOUS,
  DEFAULT_INTERIM_RESULTS,
  DEFAULT_MAX_ALTERNATIVES,
} from './constants.mjs';
import {
  hearingPreparePayloadSchema,
  hearingStartPayloadSchema,
  hearingStopPayloadSchema,
  hearingAbortPayloadSchema,
  hearingFeedSpokenPayloadSchema,
  hearingFeedStreamPayloadSchema,
  hearingStreamResultSchema,
  hearingStartedResultSchema,
  hearingStoppedResultSchema,
  hearingErrorResultSchema,
} from './schema.mjs';
import type {
  HearingBody,
  HearingStartPayload,
  HearingFeedSpokenPayload,
  HearingFeedStreamPayload,
} from './types.mjs';

export { __ID__, AIM, SignalType, DataType, isPureHesitationFiller };

/**
 * Pure synchronous Hearing UCA (`@nhiko/uca-hearing`).
 * Coordinates `SileroVad`, `SpeechRecognition`, and `SemanticTurn` leaf Capabilities
 * exclusively through `disposition.aim.body` with zero class fields, zero timers, and zero `async`.
 */
export class HearingUca extends Uca<HearingBody> {
  static readonly __ID__: string = __ID__;
  static readonly AIM: string = AIM;

  static override disposition: Disposition<HearingBody> = {
    aim: {
      description: AIM,
      body: {} as HearingBody,
    },
    reactTo: [
      SignalType.PREPARE,
      SignalType.START,
      SignalType.STOP,
      SignalType.ABORT,
      SignalType.FEED_STREAM,
      SignalType.FEED_SPOKEN,
      SileroVadSignalType.READY,
      SileroVadSignalType.STARTED,
      SileroVadSignalType.STOPPED,
      SileroVadSignalType.MODE_CHANGED,
      SileroVadSignalType.SPEECH_START,
      SileroVadSignalType.SPEECH_END,
      SileroVadSignalType.BARGE_IN,
      SileroVadSignalType.ERROR,
      SpeechRecognitionSignalType.STREAM,
      SpeechRecognitionSignalType.STOPPED,
      SpeechRecognitionSignalType.ERROR,
      SemanticTurnSignalType.STREAM,
      SemanticTurnSignalType.RESUME_READY,
      SemanticTurnSignalType.WATCHDOG_RESUME,
    ],
    inputs: [
      {
        signal: SignalType.PREPARE,
        type: DataType.PREPARE_PAYLOAD,
        schema: hearingPreparePayloadSchema,
        description: 'Prewarm SileroVad ONNX worker before listening starts',
        handler: HearingUca.prototype.handlePrepare,
      },
      {
        signal: SignalType.START,
        type: DataType.START_PAYLOAD,
        schema: hearingStartPayloadSchema,
        description: 'Start active listening coordinating SileroVad, SpeechRecognition, and SemanticTurn',
        handler: HearingUca.prototype.handleStart,
      },
      {
        signal: SignalType.STOP,
        type: DataType.STOP_PAYLOAD,
        schema: hearingStopPayloadSchema,
        description: 'Stop active listening cleanly',
        handler: HearingUca.prototype.handleStop,
      },
      {
        signal: SignalType.ABORT,
        type: DataType.ABORT_PAYLOAD,
        schema: hearingAbortPayloadSchema,
        description: 'Abort active listening immediately',
        handler: HearingUca.prototype.handleAbort,
      },
      {
        signal: SignalType.FEED_STREAM,
        type: DataType.FEED_STREAM_PAYLOAD,
        schema: hearingFeedStreamPayloadSchema,
        description: 'Forward assistant speech stream to SemanticTurn echo filter',
        handler: HearingUca.prototype.handleFeedStream,
      },
      {
        signal: SignalType.FEED_SPOKEN,
        type: DataType.FEED_SPOKEN_PAYLOAD,
        schema: hearingFeedSpokenPayloadSchema,
        description: 'Update assistant speaking status for Half-Duplex gate and echo filter',
        handler: HearingUca.prototype.handleFeedSpoken,
      },
      {
        signal: SileroVadSignalType.READY,
        type: SileroVadDataType.READY_RESULT,
        description: 'Track SileroVad ONNX worker prewarm readiness',
        handler: HearingUca.prototype.handleVadReady,
      },
      {
        signal: SileroVadSignalType.STARTED,
        type: SileroVadDataType.STARTED_RESULT,
        description: 'Start SpeechRecognition after SileroVad initialization',
        handler: HearingUca.prototype.handleVadStarted,
      },
      {
        signal: SileroVadSignalType.STOPPED,
        type: SileroVadDataType.STOPPED_RESULT,
        description: 'Stop SpeechRecognition after SileroVad stops',
        handler: HearingUca.prototype.handleVadStopped,
      },
      {
        signal: SileroVadSignalType.MODE_CHANGED,
        type: SileroVadDataType.MODE_CHANGED_RESULT,
        description: 'Apply Half-Duplex suspend or reverb-delayed resume on SpeechRecognition',
        handler: HearingUca.prototype.handleVadModeChanged,
      },
      {
        signal: SileroVadSignalType.SPEECH_START,
        type: SileroVadDataType.SPEECH_EVENT_RESULT,
        description: 'Forward physical speech start to SemanticTurn',
        handler: HearingUca.prototype.handleVadSpeechStart,
      },
      {
        signal: SileroVadSignalType.SPEECH_END,
        type: SileroVadDataType.SPEECH_EVENT_RESULT,
        description: 'Forward physical speech end to SemanticTurn',
        handler: HearingUca.prototype.handleVadSpeechEnd,
      },
      {
        signal: SileroVadSignalType.BARGE_IN,
        type: SileroVadDataType.SPEECH_EVENT_RESULT,
        description: 'Confirm neural acoustic barge-in and resume Web Speech',
        handler: HearingUca.prototype.handleVadBargeIn,
      },
      {
        signal: SileroVadSignalType.ERROR,
        type: SileroVadDataType.ERROR_RESULT,
        description: 'Fallback to direct SpeechRecognition when SileroVad is unavailable',
        handler: HearingUca.prototype.handleVadError,
      },
      {
        signal: SpeechRecognitionSignalType.STREAM,
        type: SpeechRecognitionDataType.STREAM_RESULT,
        description: 'Attach SpeechRecognition segment stream to SemanticTurn pipeline',
        handler: HearingUca.prototype.handleSpeechRecognitionStream,
      },
      {
        signal: SpeechRecognitionSignalType.STOPPED,
        type: SpeechRecognitionDataType.STOPPED_RESULT,
        description: 'Notify Assistant that listening has stopped',
        handler: HearingUca.prototype.handleSpeechRecognitionStopped,
      },
      {
        signal: SpeechRecognitionSignalType.ERROR,
        type: SpeechRecognitionDataType.ERROR_RESULT,
        description: 'Propagate fatal SpeechRecognition errors',
        handler: HearingUca.prototype.handleSpeechRecognitionError,
      },
      {
        signal: SemanticTurnSignalType.STREAM,
        type: SemanticTurnDataType.STREAM_RESULT,
        description: 'Emit cleaned TranscriptDelta stream to Assistant',
        handler: HearingUca.prototype.handleSemanticTurnStream,
      },
      {
        signal: SemanticTurnSignalType.RESUME_READY,
        type: SemanticTurnDataType.RESUME_READY_RESULT,
        description: 'Resume Web Speech after reverb tail settle timer completes',
        handler: HearingUca.prototype.handleSemanticTurnResumeReady,
      },
      {
        signal: SemanticTurnSignalType.WATCHDOG_RESUME,
        type: SemanticTurnDataType.WATCHDOG_RESUME_RESULT,
        description: 'Force-recycle stale Web Speech session on VAD-to-STT watchdog trigger',
        handler: HearingUca.prototype.handleSemanticTurnWatchdogResume,
      },
    ],
    outputs: [
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_RESULT,
        schema: hearingStreamResultSchema,
        description: 'Cleaned and turn-sealed TranscriptDelta ReadableStream',
      },
      {
        signal: SignalType.STARTED,
        type: DataType.STARTED_RESULT,
        schema: hearingStartedResultSchema,
        description: 'Active listening started notification',
      },
      {
        signal: SignalType.STOPPED,
        type: DataType.STOPPED_RESULT,
        schema: hearingStoppedResultSchema,
        description: 'Active listening stopped notification',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: hearingErrorResultSchema,
        description: 'Hearing orchestration error notification',
      },
      {
        signal: SileroVadSignalType.PREPARE,
        type: SileroVadDataType.PREPARE_PAYLOAD,
        description: 'Prewarm SileroVad ONNX worker before listening starts',
      },
      {
        signal: SileroVadSignalType.START,
        type: SileroVadDataType.START_PAYLOAD,
        description: 'Start neural acoustic capture in SileroVad',
      },
      {
        signal: SileroVadSignalType.STOP,
        type: SileroVadDataType.STOP_PAYLOAD,
        description: 'Stop neural acoustic capture in SileroVad',
      },
      {
        signal: SileroVadSignalType.SET_MODE,
        type: SileroVadDataType.SET_MODE_PAYLOAD,
        description: 'Update TTS mode in SileroVad',
      },
      {
        signal: SpeechRecognitionSignalType.START,
        type: SpeechRecognitionDataType.START_PAYLOAD,
        description: 'Start SpeechRecognition session',
      },
      {
        signal: SpeechRecognitionSignalType.STOP,
        type: SpeechRecognitionDataType.STOP_PAYLOAD,
        description: 'Stop SpeechRecognition session',
      },
      {
        signal: SpeechRecognitionSignalType.ABORT,
        type: SpeechRecognitionDataType.ABORT_PAYLOAD,
        description: 'Abort SpeechRecognition session',
      },
      {
        signal: SpeechRecognitionSignalType.SUSPEND,
        type: SpeechRecognitionDataType.SUSPEND_PAYLOAD,
        description: 'Suspend SpeechRecognition during TTS playback',
      },
      {
        signal: SpeechRecognitionSignalType.RESUME,
        type: SpeechRecognitionDataType.RESUME_PAYLOAD,
        description: 'Resume SpeechRecognition after TTS or barge-in',
      },
      {
        signal: SemanticTurnSignalType.CONFIGURE,
        type: SemanticTurnDataType.CONFIGURE_PAYLOAD,
        description: 'Synchronize listening and suspension state to SemanticTurn',
      },
      {
        signal: SemanticTurnSignalType.ATTACH_STREAM,
        type: SemanticTurnDataType.ATTACH_STREAM_PAYLOAD,
        description: 'Attach raw STT stream to SemanticTurn transformers',
      },
      {
        signal: SemanticTurnSignalType.FEED_STREAM,
        type: SemanticTurnDataType.FEED_STREAM_PAYLOAD,
        description: 'Feed assistant speech stream into SemanticTurn echo filter',
      },
      {
        signal: SemanticTurnSignalType.FEED_SPOKEN,
        type: SemanticTurnDataType.FEED_SPOKEN_PAYLOAD,
        description: 'Feed assistant spoken phrase and status to SemanticTurn',
      },
      {
        signal: SemanticTurnSignalType.VAD_SPEECH_START,
        type: SemanticTurnDataType.VAD_SPEECH_EVENT_PAYLOAD,
        description: 'Notify SemanticTurn of VAD speech start',
      },
      {
        signal: SemanticTurnSignalType.VAD_SPEECH_END,
        type: SemanticTurnDataType.VAD_SPEECH_EVENT_PAYLOAD,
        description: 'Notify SemanticTurn of VAD speech end',
      },
      {
        signal: SemanticTurnSignalType.VAD_BARGE_IN,
        type: SemanticTurnDataType.VAD_SPEECH_EVENT_PAYLOAD,
        description: 'Notify SemanticTurn of acoustic barge-in',
      },
      {
        signal: SemanticTurnSignalType.SCHEDULE_RESUME,
        type: SemanticTurnDataType.SCHEDULE_RESUME_PAYLOAD,
        description: 'Schedule reverb tail settle timer in SemanticTurn',
      },
      {
        signal: SemanticTurnSignalType.CANCEL_RESUME,
        type: SemanticTurnDataType.EMPTY_PAYLOAD,
        description: 'Cancel reverb tail settle timer in SemanticTurn',
      },
      {
        signal: SemanticTurnSignalType.STOP,
        type: SemanticTurnDataType.EMPTY_PAYLOAD,
        description: 'Stop and reset SemanticTurn timers and accumulator',
      },
    ],
  };

  constructor(id: string = HearingUca.__ID__) {
    super(id);
  }

  public handlePrepare(_signal: Signal): void {
    if (!this.body?.vadPrepared && !this.body?.vadActive && !this.body?.pendingVadPrepare) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingVadPrepare: { timestamp: Date.now() },
      });
    }
  }

  public handleVadReady(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      vadPrepared: true,
    });
  }

  public handleStart(signal: Signal): void {
    const payload = this.extractPayload<HearingStartPayload>(signal.value);
    const requestedLang = payload?.lang ?? DEFAULT_LANGUAGE;
    const requestedContinuous = payload?.continuous ?? DEFAULT_CONTINUOUS;
    const requestedInterimResults = payload?.interimResults ?? DEFAULT_INTERIM_RESULTS;
    const requestedMaxAlternatives = payload?.maxAlternatives ?? DEFAULT_MAX_ALTERNATIVES;
    const requestedDeviceId = payload?.deviceId;
    const currentVadTtsMode = Boolean(
      this.body?.currentVadTtsMode || this.body?.isAssistantSpeaking,
    );
    const cleared = this.buildClearedPendingSlotsPatch();

    this.updateDisposition({
      ...cleared,
      status: 'listening',
      lang: requestedLang,
      requestedLang,
      requestedContinuous,
      requestedInterimResults,
      requestedMaxAlternatives,
      requestedDeviceId,
      isListening: true,
      pendingStart: true,
      isWebSpeechSuspended: false,
      currentVadTtsMode,
      pendingSemanticConfig: {
        isListening: true,
        lang: requestedLang,
        isWebSpeechSuspended: false,
        resetTimers: true,
      },
      semanticConfigId: (this.body?.semanticConfigId ?? 0) + 1,
      pendingVadStart: {
        ttsActive: currentVadTtsMode,
        ...(requestedDeviceId ? { deviceId: requestedDeviceId } : {}),
      },
      vadStartId: (this.body?.vadStartId ?? 0) + 1,
    });
  }

  public handleVadStarted(_signal: Signal): void {
    const shouldStartStt = Boolean(this.body?.pendingStart && this.body?.isListening);
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      vadActive: true,
      vadPrepared: true,
      ...(shouldStartStt
        ? {
            pendingSttStart: {
              lang: this.body?.requestedLang ?? DEFAULT_LANGUAGE,
              continuous: this.body?.requestedContinuous ?? DEFAULT_CONTINUOUS,
              interimResults: this.body?.requestedInterimResults ?? DEFAULT_INTERIM_RESULTS,
              maxAlternatives: this.body?.requestedMaxAlternatives ?? DEFAULT_MAX_ALTERNATIVES,
              skipMicProbe: true,
            },
            sttStartId: (this.body?.sttStartId ?? 0) + 1,
          }
        : {}),
    });
  }

  public handleVadError(_signal: Signal): void {
    const shouldStartStt = Boolean(this.body?.pendingStart && this.body?.isListening);
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      vadActive: false,
      ...(shouldStartStt
        ? {
            pendingSttStart: {
              lang: this.body?.requestedLang ?? DEFAULT_LANGUAGE,
              continuous: this.body?.requestedContinuous ?? DEFAULT_CONTINUOUS,
              interimResults: this.body?.requestedInterimResults ?? DEFAULT_INTERIM_RESULTS,
              maxAlternatives: this.body?.requestedMaxAlternatives ?? DEFAULT_MAX_ALTERNATIVES,
            },
            sttStartId: (this.body?.sttStartId ?? 0) + 1,
          }
        : {}),
    });
  }

  public handleSpeechRecognitionStream(signal: Signal): void {
    const payload = signal.value as SpeechRecognitionStreamResult | undefined;
    const rawStream = payload?.stream;
    if (rawStream) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingStart: false,
        pendingAttachStream: {
          stream: rawStream,
          lang: payload?.lang ?? this.body?.requestedLang ?? DEFAULT_LANGUAGE,
        },
        attachStreamId: (this.body?.attachStreamId ?? 0) + 1,
      });
    }
  }

  public handleSemanticTurnStream(signal: Signal): void {
    const payload = signal.value as SemanticTurnStreamResult | undefined;
    if (payload?.stream) {
      this.pulse(SignalType.STREAM, {
        stream: payload.stream,
        lang: payload.lang ?? this.body?.requestedLang ?? DEFAULT_LANGUAGE,
      });
    }
  }

  public handleStop(_signal: Signal): void {
    const vadActive = Boolean(this.body?.vadActive);
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      status: 'stopped',
      isListening: false,
      pendingStart: false,
      isWebSpeechSuspended: false,
      stopMode: 'stop',
      semanticStopId: (this.body?.semanticStopId ?? 0) + 1,
      ...(vadActive
        ? { vadStopId: (this.body?.vadStopId ?? 0) + 1 }
        : { sttStopMode: 'stop', sttStopId: (this.body?.sttStopId ?? 0) + 1 }),
    });
  }

  public handleAbort(_signal: Signal): void {
    const vadActive = Boolean(this.body?.vadActive);
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      status: 'stopped',
      isListening: false,
      pendingStart: false,
      isWebSpeechSuspended: false,
      stopMode: 'abort',
      semanticStopId: (this.body?.semanticStopId ?? 0) + 1,
      ...(vadActive
        ? { vadStopId: (this.body?.vadStopId ?? 0) + 1 }
        : { sttStopMode: 'abort', sttStopId: (this.body?.sttStopId ?? 0) + 1 }),
    });
  }

  public handleVadStopped(_signal: Signal): void {
    const shouldStopStt = !this.body?.isListening;
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      vadActive: false,
      ...(shouldStopStt
        ? {
            sttStopMode: this.body?.stopMode ?? 'stop',
            sttStopId: (this.body?.sttStopId ?? 0) + 1,
          }
        : {}),
    });
  }

  public handleSpeechRecognitionStopped(_signal: Signal): void {
    this.pulse(SignalType.STOPPED, {
      reason: this.body?.stopMode ?? 'stop',
    });
  }

  public handleSpeechRecognitionError(signal: Signal): void {
    const payload = signal.value as SpeechRecognitionErrorResult | undefined;
    const operation = payload?.error ?? 'speech-recognition-error';
    const message = payload?.message ?? operation;
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      status: 'error',
      lastError: operation,
      isListening: false,
      pendingStart: false,
      pendingError: {
        operation,
        message,
        timestamp: Date.now(),
      },
    });
  }

  public handleFeedStream(signal: Signal): void {
    const payload = this.extractPayload<HearingFeedStreamPayload>(signal.value);
    if (payload?.stream) {
      this.pulse(SemanticTurnSignalType.FEED_STREAM, { stream: payload.stream });
    }
  }

  public handleFeedSpoken(signal: Signal): void {
    const payload = this.extractPayload<HearingFeedSpokenPayload>(signal.value);
    if (payload) {
      const vadActive = Boolean(this.body?.vadActive);
      const currentVadTtsMode = Boolean(this.body?.currentVadTtsMode);
      const shouldUpdateVadMode =
        vadActive &&
        payload.isSpeaking !== undefined &&
        payload.isSpeaking !== currentVadTtsMode;
      const cleared = this.buildClearedPendingSlotsPatch();
      const fallbackHalfDuplexPatch = this.resolveFallbackHalfDuplexPatch(
        payload.isSpeaking,
      );

      this.updateDisposition({
        ...cleared,
        ...(payload.isSpeaking !== undefined ? { isAssistantSpeaking: payload.isSpeaking } : {}),
        pendingFeedSpoken: payload as Record<string, unknown>,
        feedSpokenId: (this.body?.feedSpokenId ?? 0) + 1,
        ...fallbackHalfDuplexPatch,
        ...(shouldUpdateVadMode
          ? {
              currentVadTtsMode: payload.isSpeaking,
              pendingVadMode: { ttsActive: Boolean(payload.isSpeaking) },
              vadModeId: (this.body?.vadModeId ?? 0) + 1,
            }
          : {}),
      });
    }
  }

  public handleVadModeChanged(signal: Signal): void {
    const payload = signal.value as SileroVadModeChangedResult | undefined;
    const patch =
      this.body?.isListening && this.body?.vadActive
        ? this.resolveVadModeChangedPatch(
            Boolean(payload?.ttsActive),
            Boolean(this.body?.isWebSpeechSuspended),
          )
        : null;
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  public handleSemanticTurnResumeReady(_signal: Signal): void {
    if (this.body?.isListening && !this.body?.isAssistantSpeaking) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        isWebSpeechSuspended: false,
        pendingSttResume: {},
        sttResumeId: (this.body?.sttResumeId ?? 0) + 1,
      });
    }
  }

  public handleSemanticTurnWatchdogResume(signal: Signal): void {
    const payload = signal.value as SemanticTurnWatchdogResumeResult | undefined;
    if (payload?.reason) {
      this.pulse(SpeechRecognitionSignalType.RESUME, {
        force: true,
        reason: payload.reason,
      });
    }
  }

  public handleVadBargeIn(signal: Signal): void {
    const payload = signal.value as SileroVadSpeechEventResult | undefined;
    if (this.body?.isListening && this.body?.isAssistantSpeaking) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        currentVadTtsMode: false,
        pendingVadMode: { ttsActive: false },
        vadModeId: (this.body?.vadModeId ?? 0) + 1,
        isAssistantSpeaking: false,
        isWebSpeechSuspended: false,
        pendingBargeIn: (payload ?? {}) as Record<string, unknown>,
        bargeInId: (this.body?.bargeInId ?? 0) + 1,
        pendingSttResume: {},
        sttResumeId: (this.body?.sttResumeId ?? 0) + 1,
      });
    }
  }

  public handleVadSpeechStart(signal: Signal): void {
    this.pulse(SemanticTurnSignalType.VAD_SPEECH_START, signal.value ?? {});
  }

  public handleVadSpeechEnd(signal: Signal): void {
    this.pulse(SemanticTurnSignalType.VAD_SPEECH_END, signal.value ?? {});
  }

  private buildClearedPendingSlotsPatch(): Partial<HearingBody> {
    return {
      pendingVadPrepare: null,
      pendingVadStart: null,
      pendingVadMode: null,
      pendingSttStart: null,
      pendingSttResume: null,
      pendingSemanticConfig: null,
      pendingAttachStream: null,
      pendingFeedSpoken: null,
      pendingBargeIn: null,
      pendingScheduleResume: null,
      pendingError: null,
    };
  }

  private resolveVadModeChangedPatch(
    ttsActive: boolean,
    isWebSpeechSuspended: boolean,
  ): Partial<HearingBody> | null {
    let patch: Partial<HearingBody> | null = null;
    if (ttsActive && !isWebSpeechSuspended) {
      patch = {
        isWebSpeechSuspended: true,
        pendingSemanticConfig: { isWebSpeechSuspended: true },
        semanticConfigId: (this.body?.semanticConfigId ?? 0) + 1,
        cancelResumeId: (this.body?.cancelResumeId ?? 0) + 1,
        sttSuspendId: (this.body?.sttSuspendId ?? 0) + 1,
      };
    } else if (!ttsActive) {
      patch = {
        pendingScheduleResume: { timestamp: Date.now() },
      };
    }
    return patch;
  }

  private resolveFallbackHalfDuplexPatch(
    isSpeaking: boolean | undefined,
  ): Partial<HearingBody> {
    const isListening = Boolean(this.body?.isListening);
    const vadActive = Boolean(this.body?.vadActive);
    const isWebSpeechSuspended = Boolean(this.body?.isWebSpeechSuspended);
    const wasAssistantSpeaking = Boolean(this.body?.isAssistantSpeaking);
    let result: Partial<HearingBody> = {};
    let targetTtsActive: boolean | null = null;

    if (!vadActive && isListening && isSpeaking === true) {
      targetTtsActive = true;
    } else if (
      !vadActive &&
      isListening &&
      isSpeaking === false &&
      (wasAssistantSpeaking || isWebSpeechSuspended)
    ) {
      targetTtsActive = false;
    }

    if (targetTtsActive !== null) {
      const resolved = this.resolveVadModeChangedPatch(
        targetTtsActive,
        isWebSpeechSuspended,
      );
      result = resolved ?? {};
    }

    return result;
  }

  // --------------------------------------------------
  // Reactive disposition pulse emitters (1 decorator = 1 pulse)
  // --------------------------------------------------

  @onDispositionPresent<{ timestamp: number }>('pendingVadPrepare')
  private onVadPrepareRequested(): void {
    this.pulse(SileroVadSignalType.PREPARE, {});
  }

  @onDispositionChanged<number>('semanticConfigId')
  private onSemanticConfigRequested(eventId?: number): void {
    const pending = this.body?.pendingSemanticConfig;
    if (eventId && pending) {
      this.pulse(SemanticTurnSignalType.CONFIGURE, pending);
    }
  }

  @onDispositionChanged<number>('vadStartId')
  private onVadStartRequested(eventId?: number): void {
    const pending = this.body?.pendingVadStart;
    if (eventId && pending) {
      this.pulse(SileroVadSignalType.START, pending);
    }
  }

  @onDispositionChanged<number>('vadStopId')
  private onVadStopRequested(eventId?: number): void {
    if (eventId) {
      this.pulse(SileroVadSignalType.STOP, {});
    }
  }

  @onDispositionChanged<number>('vadModeId')
  private onVadModeRequested(eventId?: number): void {
    const pending = this.body?.pendingVadMode;
    if (eventId && pending) {
      this.pulse(SileroVadSignalType.SET_MODE, pending);
    }
  }

  @onDispositionChanged<number>('sttStartId')
  private onSttStartRequested(eventId?: number): void {
    const pending = this.body?.pendingSttStart;
    if (eventId && pending) {
      this.pulse(SpeechRecognitionSignalType.START, pending);
    }
  }

  @onDispositionChanged<number>('sttStopId')
  private onSttStopRequested(eventId?: number): void {
    if (eventId) {
      const nextSignal =
        this.body?.sttStopMode === 'abort'
          ? SpeechRecognitionSignalType.ABORT
          : SpeechRecognitionSignalType.STOP;
      this.pulse(nextSignal, {});
    }
  }

  @onDispositionChanged<number>('sttSuspendId')
  private onSttSuspendRequested(eventId?: number): void {
    if (eventId) {
      this.pulse(SpeechRecognitionSignalType.SUSPEND, {});
    }
  }

  @onDispositionChanged<number>('sttResumeId')
  private onSttResumeRequested(eventId?: number): void {
    const pending = this.body?.pendingSttResume;
    if (eventId && pending) {
      this.pulse(SpeechRecognitionSignalType.RESUME, pending);
    }
  }

  @onDispositionChanged<number>('attachStreamId')
  private onAttachStreamRequested(eventId?: number): void {
    const pending = this.body?.pendingAttachStream;
    if (eventId && pending) {
      this.pulse(SemanticTurnSignalType.ATTACH_STREAM, pending);
    }
  }

  @onDispositionChanged<number>('feedSpokenId')
  private onFeedSpokenRequested(eventId?: number): void {
    const pending = this.body?.pendingFeedSpoken;
    if (eventId && pending) {
      this.pulse(SemanticTurnSignalType.FEED_SPOKEN, pending);
    }
  }

  @onDispositionChanged<number>('bargeInId')
  private onBargeInRequested(eventId?: number): void {
    const pending = this.body?.pendingBargeIn;
    if (eventId && pending) {
      this.pulse(SemanticTurnSignalType.VAD_BARGE_IN, pending);
    }
  }

  @onDispositionPresent<{ timestamp: number }>('pendingScheduleResume')
  private onScheduleResumeRequested(): void {
    this.pulse(SemanticTurnSignalType.SCHEDULE_RESUME, {});
  }

  @onDispositionChanged<number>('cancelResumeId')
  private onCancelResumeRequested(eventId?: number): void {
    if (eventId) {
      this.pulse(SemanticTurnSignalType.CANCEL_RESUME, {});
    }
  }

  @onDispositionChanged<number>('semanticStopId')
  private onSemanticStopRequested(eventId?: number): void {
    if (eventId) {
      this.pulse(SemanticTurnSignalType.STOP, {});
    }
  }

  @onDispositionPresent<{ operation: string; message: string; timestamp: number }>('pendingError')
  private onErrorRecorded(payload: { operation: string; message: string }): void {
    this.pulse(SignalType.ERROR, {
      error: payload.operation,
      message: payload.message,
    });
  }
}

export default HearingUca;
