import {
  Capability,
  onDispositionChanged,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { Runtime } from '@nhiko/capability-runtime';
import type { SpeechRecognitionSegmentEvent } from '@nhiko/capability-speech-recognition/types';
import {
  AIM,
  DataType,
  DEFAULT_LANGUAGE,
  OFFSCREEN_ID,
  REVERB_TAIL_SETTLE_MS,
  SignalType,
  STT_WATCHDOG_COOLDOWN_MS,
  STT_WATCHDOG_MIN_UTTERANCE_MS,
  STT_WATCHDOG_POST_END_GRACE_MS,
  STT_WATCHDOG_SPEECH_MS,
} from '../constants.mts';
import {
  EchoCancelTransformer,
  TurnAccumulatorTransformer,
  type CleanSegmentEvent,
} from '../pipeline.mts';
import {
  semanticTurnAttachStreamPayloadSchema,
  semanticTurnConfigurePayloadSchema,
  semanticTurnEmptyPayloadSchema,
  semanticTurnFeedSpokenPayloadSchema,
  semanticTurnFeedStreamPayloadSchema,
  semanticTurnResumeReadyResultSchema,
  semanticTurnScheduleResumePayloadSchema,
  semanticTurnStreamResultSchema,
  semanticTurnVadSpeechEventPayloadSchema,
  semanticTurnWatchdogResumeResultSchema,
} from '../schema.mts';
import type {
  SemanticTurnAttachStreamPayload,
  SemanticTurnBody,
  SemanticTurnConfigurePayload,
  SemanticTurnFeedSpokenPayload,
  SemanticTurnFeedStreamPayload,
  SemanticTurnScheduleResumePayload,
  SemanticTurnTranscriptDelta,
  SemanticTurnVadSpeechEventPayload,
} from '../types.mts';

interface SemanticTurnRuntime {
  echoCancel: EchoCancelTransformer;
  turnAccumulator: TurnAccumulatorTransformer | null;
  semanticWorker: Worker | null;
  workerRequestId: number;
  resumeTimer: ReturnType<typeof setTimeout> | null;
  vadWatchdogTimer: ReturnType<typeof setTimeout> | null;
  vadSpeechStartedAt: number;
  lastSegmentAt: number;
  lastSttWatchdogAt: number;
  isListening: boolean;
  isWebSpeechSuspended: boolean;
  lang: string;
  pendingCleanStream: ReadableStream<SemanticTurnTranscriptDelta> | null;
}

const RUNTIME_MAP = new WeakMap<OffscreenSemanticTurn, SemanticTurnRuntime>();

function getRuntime(instance: OffscreenSemanticTurn): SemanticTurnRuntime {
  let rt = RUNTIME_MAP.get(instance);
  if (!rt) {
    rt = {
      echoCancel: new EchoCancelTransformer(),
      turnAccumulator: null,
      semanticWorker: null,
      workerRequestId: 0,
      resumeTimer: null,
      vadWatchdogTimer: null,
      vadSpeechStartedAt: 0,
      lastSegmentAt: 0,
      lastSttWatchdogAt: 0,
      isListening: false,
      isWebSpeechSuspended: false,
      lang: DEFAULT_LANGUAGE,
      pendingCleanStream: null,
    };
    RUNTIME_MAP.set(instance, rt);
  }
  return rt;
}

function clearResumeTimer(rt: SemanticTurnRuntime): void {
  if (rt.resumeTimer) {
    clearTimeout(rt.resumeTimer);
    rt.resumeTimer = null;
  }
}

function clearVadWatchdogTimer(rt: SemanticTurnRuntime): void {
  if (rt.vadWatchdogTimer) {
    clearTimeout(rt.vadWatchdogTimer);
    rt.vadWatchdogTimer = null;
  }
}

export class OffscreenSemanticTurn extends Capability<SemanticTurnBody> {
  static readonly __ID__ = OFFSCREEN_ID;
  static readonly AIM = AIM;

  static override disposition: Disposition<SemanticTurnBody> = {
    aim: {
      description: OffscreenSemanticTurn.AIM,
      body: {} as SemanticTurnBody,
    },
    reactTo: [
      SignalType.CONFIGURE,
      SignalType.ATTACH_STREAM,
      SignalType.FEED_STREAM,
      SignalType.FEED_SPOKEN,
      SignalType.VAD_SPEECH_START,
      SignalType.VAD_SPEECH_END,
      SignalType.VAD_BARGE_IN,
      SignalType.SCHEDULE_RESUME,
      SignalType.CANCEL_RESUME,
      SignalType.STOP,
    ],
    inputs: [
      {
        signal: SignalType.CONFIGURE,
        type: DataType.CONFIGURE_PAYLOAD,
        schema: semanticTurnConfigurePayloadSchema,
        description: 'Synchronize listening, language, and suspension flags into turn pipeline runtime',
        handler: OffscreenSemanticTurn.prototype.handleConfigure,
      },
      {
        signal: SignalType.ATTACH_STREAM,
        type: DataType.ATTACH_STREAM_PAYLOAD,
        schema: semanticTurnAttachStreamPayloadSchema,
        description: 'Pipe raw SpeechRecognition stream through EchoCancel and TurnAccumulator transformers',
        handler: OffscreenSemanticTurn.prototype.handleAttachStream,
      },
      {
        signal: SignalType.FEED_STREAM,
        type: DataType.FEED_STREAM_PAYLOAD,
        schema: semanticTurnFeedStreamPayloadSchema,
        description: 'Feed assistant speech stream into lexical echo filter',
        handler: OffscreenSemanticTurn.prototype.handleFeedStream,
      },
      {
        signal: SignalType.FEED_SPOKEN,
        type: DataType.FEED_SPOKEN_PAYLOAD,
        schema: semanticTurnFeedSpokenPayloadSchema,
        description: 'Update assistant speaking status and spoken phrase history',
        handler: OffscreenSemanticTurn.prototype.handleFeedSpoken,
      },
      {
        signal: SignalType.VAD_SPEECH_START,
        type: DataType.VAD_SPEECH_EVENT_PAYLOAD,
        schema: semanticTurnVadSpeechEventPayloadSchema,
        description: 'Mark physical speech start and arm VAD-to-STT stale watchdog',
        handler: OffscreenSemanticTurn.prototype.handleVadSpeechStart,
      },
      {
        signal: SignalType.VAD_SPEECH_END,
        type: DataType.VAD_SPEECH_EVENT_PAYLOAD,
        schema: semanticTurnVadSpeechEventPayloadSchema,
        description: 'Mark physical speech end and evaluate stale STT watchdog',
        handler: OffscreenSemanticTurn.prototype.handleVadSpeechEnd,
      },
      {
        signal: SignalType.VAD_BARGE_IN,
        type: DataType.VAD_SPEECH_EVENT_PAYLOAD,
        schema: semanticTurnVadSpeechEventPayloadSchema,
        description: 'Confirm acoustic barge-in and emit immediate barge-in delta',
        handler: OffscreenSemanticTurn.prototype.handleVadBargeIn,
      },
      {
        signal: SignalType.SCHEDULE_RESUME,
        type: DataType.SCHEDULE_RESUME_PAYLOAD,
        schema: semanticTurnScheduleResumePayloadSchema,
        description: 'Schedule post-TTS reverb settle timer before resuming STT',
        handler: OffscreenSemanticTurn.prototype.handleScheduleResume,
      },
      {
        signal: SignalType.CANCEL_RESUME,
        type: DataType.EMPTY_PAYLOAD,
        schema: semanticTurnEmptyPayloadSchema,
        description: 'Cancel pending post-TTS reverb settle timer',
        handler: OffscreenSemanticTurn.prototype.handleCancelResume,
      },
      {
        signal: SignalType.STOP,
        type: DataType.EMPTY_PAYLOAD,
        schema: semanticTurnEmptyPayloadSchema,
        description: 'Reset turn accumulator and clear all pending timers',
        handler: OffscreenSemanticTurn.prototype.handleStop,
      },
    ],
    outputs: [
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_RESULT,
        schema: semanticTurnStreamResultSchema,
        description: 'Cleaned and turn-sealed TranscriptDelta ReadableStream',
      },
      {
        signal: SignalType.RESUME_READY,
        type: DataType.RESUME_READY_RESULT,
        schema: semanticTurnResumeReadyResultSchema,
        description: 'Notification that post-TTS reverb settle elapsed and STT may resume',
      },
      {
        signal: SignalType.WATCHDOG_RESUME,
        type: DataType.WATCHDOG_RESUME_RESULT,
        schema: semanticTurnWatchdogResumeResultSchema,
        description: 'Watchdog request to force-recycle stale Web Speech session',
      },
    ],
  };

  constructor(id: string = OffscreenSemanticTurn.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    super.onInnervated();
    const rt = getRuntime(this);
    if (!rt.semanticWorker && typeof Worker !== 'undefined' && typeof window !== 'undefined') {
      try {
        const workerUrl = Runtime.getURL('app/offscreen/workers/semantic-turn.worker.js');
        const worker = new Worker(workerUrl, { type: 'module' });
        worker.onmessage = (e: MessageEvent) => {
          const data = e.data;
          if (data && typeof data.recommendedDebounceMs === 'number') {
            rt.turnAccumulator?.applyDebounceRecommendation(data.recommendedDebounceMs);
          }
        };
        rt.semanticWorker = worker;
      } catch (err) {
        console.warn('[OffscreenSemanticTurn] ⚠️ Could not initialize SemanticTurnWorker:', err);
      }
    }
  }

  protected override onDenervated(): void {
    const rt = RUNTIME_MAP.get(this);
    if (rt) {
      clearResumeTimer(rt);
      clearVadWatchdogTimer(rt);
      rt.semanticWorker?.terminate();
      rt.semanticWorker = null;
      rt.turnAccumulator = null;
      rt.pendingCleanStream = null;
    }
    super.onDenervated();
  }

  private triggerWatchdogIfStale(rt: SemanticTurnRuntime, reason: string): void {
    const now = Date.now();
    const hasStaleSpeech =
      rt.isListening &&
      !rt.isWebSpeechSuspended &&
      !rt.echoCancel.isSpeaking() &&
      rt.vadSpeechStartedAt > 0 &&
      rt.lastSegmentAt < rt.vadSpeechStartedAt &&
      now - rt.lastSttWatchdogAt >= STT_WATCHDOG_COOLDOWN_MS;

    if (hasStaleSpeech) {
      rt.lastSttWatchdogAt = now;
      console.info(
        `[OffscreenSemanticTurn] 🛟 Watchdog VAD→STT (${reason}): SileroVad detected speech without STT transcription; recycling session...`,
      );
      this.updateDisposition({
        lastWatchdogReason: reason,
        watchdogEventId: (this.body?.watchdogEventId ?? 0) + 1,
      });
    }
  }

  private handleConfigure(signal: Signal): void {
    const payload = (signal.value ?? {}) as SemanticTurnConfigurePayload;
    const rt = getRuntime(this);
    if (typeof payload.lang === 'string') {
      rt.lang = payload.lang;
    }
    if (typeof payload.isListening === 'boolean') {
      rt.isListening = payload.isListening;
    }
    if (typeof payload.isWebSpeechSuspended === 'boolean') {
      rt.isWebSpeechSuspended = payload.isWebSpeechSuspended;
    }
    if (payload.resetTimers) {
      clearResumeTimer(rt);
      clearVadWatchdogTimer(rt);
      rt.vadSpeechStartedAt = 0;
      rt.lastSegmentAt = 0;
    }
  }

  private handleAttachStream(signal: Signal): void {
    const payload = signal.value as SemanticTurnAttachStreamPayload | undefined;
    const rawStream = payload?.stream as ReadableStream<SpeechRecognitionSegmentEvent> | undefined;
    if (rawStream) {
      const rt = getRuntime(this);
      const lang = payload?.lang ?? rt.lang ?? DEFAULT_LANGUAGE;
      rt.lang = lang;
      rt.echoCancel.resetHypothesis();

      const accumulator = new TurnAccumulatorTransformer({
        canSeal: () => rt.isListening && !rt.echoCancel.isSpeaking(),
        onAnalyze: (text, isAcousticFinal) => {
          if (rt.semanticWorker) {
            rt.workerRequestId += 1;
            rt.semanticWorker.postMessage({
              id: rt.workerRequestId,
              text,
              isAcousticFinal,
              lang: rt.lang,
            });
          }
        },
        onTurnSealed: (candidate) => rt.echoCancel.consumeInFlightHypothesis(candidate),
        onSegmentActivity: (timestamp) => {
          rt.lastSegmentAt = timestamp > 0 ? timestamp : Date.now();
          clearVadWatchdogTimer(rt);
        },
      });
      rt.turnAccumulator = accumulator;

      const cleanStream = rawStream
        .pipeThrough(new TransformStream<SpeechRecognitionSegmentEvent, CleanSegmentEvent>(rt.echoCancel))
        .pipeThrough(new TransformStream<CleanSegmentEvent, SemanticTurnTranscriptDelta>(accumulator));

      rt.pendingCleanStream = cleanStream;
      this.updateDisposition({
        lastStreamLang: lang,
        streamEventId: (this.body?.streamEventId ?? 0) + 1,
      });
    }
  }

  private handleFeedStream(signal: Signal): void {
    const payload = signal.value as SemanticTurnFeedStreamPayload | undefined;
    const stream = payload?.stream;
    if (stream) {
      const rt = getRuntime(this);
      clearResumeTimer(rt);
      rt.turnAccumulator?.resetAccumulated();

      void (async () => {
        let accumulated = '';
        try {
          const reader = stream.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            accumulated += String(value ?? '');
            rt.echoCancel.recordSpokenPhrase(accumulated);
          }
        } catch {
          if (accumulated) {
            rt.echoCancel.recordSpokenPhrase(accumulated);
          }
        }
      })();
    }
  }

  private applySpokenPayload(rt: ReturnType<typeof getRuntime>, payload: SemanticTurnFeedSpokenPayload): void {
    if (payload.text) {
      rt.echoCancel.recordSpokenPhrase(payload.text);
    }
    if (payload.durationMs && payload.durationMs > 0) {
      rt.echoCancel.extendSpeechEnd(payload.durationMs);
    }
    if (payload.isSpeaking !== undefined) {
      rt.echoCancel.setAssistantSpeaking(payload.isSpeaking);
    }
    if (payload.isSpeaking === true) {
      clearResumeTimer(rt);
      clearVadWatchdogTimer(rt);
      rt.vadSpeechStartedAt = 0;
      rt.turnAccumulator?.resetAccumulated();
    }
  }

  private handleFeedSpoken(signal: Signal): void {
    const payload = signal.value as SemanticTurnFeedSpokenPayload | undefined;
    if (payload) {
      this.applySpokenPayload(getRuntime(this), payload);
    }
  }

  private acceleratePendingResumeIfNeeded(rt: SemanticTurnRuntime): boolean {
    const canAccelerate =
      !rt.echoCancel.isSpeaking() &&
      rt.isListening &&
      rt.isWebSpeechSuspended &&
      Boolean(rt.resumeTimer);
    if (canAccelerate) {
      clearResumeTimer(rt);
      rt.isWebSpeechSuspended = false;
      this.updateDisposition({
        resumeEventId: (this.body?.resumeEventId ?? 0) + 1,
      });
    }
    return canAccelerate;
  }

  private handleVadSpeechStart(_signal: Signal): void {
    const rt = getRuntime(this);
    rt.turnAccumulator?.setPhysicalSpeechActive(true);
    this.acceleratePendingResumeIfNeeded(rt);
    if (rt.isListening && !rt.isWebSpeechSuspended && !rt.echoCancel.isSpeaking()) {
      clearVadWatchdogTimer(rt);
      rt.vadSpeechStartedAt = Date.now();
      rt.vadWatchdogTimer = setTimeout(() => {
        rt.vadWatchdogTimer = null;
        this.triggerWatchdogIfStale(rt, 'speech-active');
      }, STT_WATCHDOG_SPEECH_MS);
    }
  }

  private handleVadSpeechEnd(_signal: Signal): void {
    const rt = getRuntime(this);
    rt.turnAccumulator?.setPhysicalSpeechActive(false);
    clearVadWatchdogTimer(rt);
    const speechDurationMs = rt.vadSpeechStartedAt > 0 ? Date.now() - rt.vadSpeechStartedAt : 0;
    if (speechDurationMs >= STT_WATCHDOG_MIN_UTTERANCE_MS) {
      rt.vadWatchdogTimer = setTimeout(() => {
        rt.vadWatchdogTimer = null;
        this.triggerWatchdogIfStale(rt, 'speech-ended-empty');
        rt.vadSpeechStartedAt = 0;
      }, STT_WATCHDOG_POST_END_GRACE_MS);
    } else {
      rt.vadSpeechStartedAt = 0;
    }
  }

  private handleVadBargeIn(signal: Signal): void {
    const payload = signal.value as SemanticTurnVadSpeechEventPayload;
    const rt = getRuntime(this);
    if (rt.isListening && rt.echoCancel.isSpeaking()) {
      console.log(
        `[OffscreenSemanticTurn] ⚡ Neural acoustic barge-in confirmed (prob=${(payload?.probability ?? 0).toFixed(2)}, rms=${(payload?.rms ?? 0).toFixed(4)})`,
      );
      clearResumeTimer(rt);
      rt.isWebSpeechSuspended = false;
      rt.echoCancel.confirmAcousticBargeIn();
      rt.turnAccumulator?.resetAccumulated();
      rt.turnAccumulator?.setPhysicalSpeechActive(true);
      rt.turnAccumulator?.emitImmediateBargeIn();
    }
  }

  private handleScheduleResume(signal: Signal): void {
    const payload = (signal.value ?? {}) as SemanticTurnScheduleResumePayload;
    const rt = getRuntime(this);
    const delayMs = payload?.delayMs ?? REVERB_TAIL_SETTLE_MS;
    clearResumeTimer(rt);
    rt.resumeTimer = setTimeout(() => {
      rt.resumeTimer = null;
      if (rt.isListening && !rt.echoCancel.isSpeaking() && rt.isWebSpeechSuspended) {
        rt.isWebSpeechSuspended = false;
        this.updateDisposition({
          resumeEventId: (this.body?.resumeEventId ?? 0) + 1,
        });
      }
    }, delayMs);
  }

  private handleCancelResume(_signal: Signal): void {
    const rt = getRuntime(this);
    clearResumeTimer(rt);
    clearVadWatchdogTimer(rt);
    rt.vadSpeechStartedAt = 0;
  }

  private handleStop(_signal: Signal): void {
    const rt = getRuntime(this);
    rt.isListening = false;
    rt.isWebSpeechSuspended = false;
    rt.vadSpeechStartedAt = 0;
    clearResumeTimer(rt);
    clearVadWatchdogTimer(rt);
    rt.turnAccumulator = null;
  }

  @onDispositionChanged<number>('streamEventId')
  private onStreamReady(eventId?: number): void {
    const rt = RUNTIME_MAP.get(this);
    const stream = rt?.pendingCleanStream;
    if (eventId && stream) {
      rt.pendingCleanStream = null;
      this.pulse(SignalType.STREAM, {
        stream,
        lang: this.body?.lastStreamLang ?? DEFAULT_LANGUAGE,
      });
    }
  }

  @onDispositionChanged<number>('resumeEventId')
  private onResumeReady(eventId?: number): void {
    if (eventId) {
      this.pulse(SignalType.RESUME_READY, { timestamp: Date.now() });
    }
  }

  @onDispositionChanged<number>('watchdogEventId')
  private onWatchdogResume(eventId?: number): void {
    const reason = this.body?.lastWatchdogReason;
    if (eventId && reason) {
      this.pulse(SignalType.WATCHDOG_RESUME, {
        force: true,
        reason,
      });
    }
  }
}

export { SignalType, DataType };
export default OffscreenSemanticTurn;
