import {
  Capability,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  SignalType,
  DataType,
  DEFAULT_LANGUAGE,
  DEFAULT_CONTINUOUS,
  DEFAULT_INTERIM_RESULTS,
  DEFAULT_MAX_ALTERNATIVES,
  AUDIO_START_WATCHDOG_MS,
  RESTART_BACKOFF_MS,
  RETRY_BACKOFF_MS,
  RESUME_AFTER_ABORT_SETTLE_MS,
} from './constants.mjs';
import {
  speechRecognitionStartPayloadSchema,
  speechRecognitionStopPayloadSchema,
  speechRecognitionAbortPayloadSchema,
  speechRecognitionSuspendPayloadSchema,
  speechRecognitionResumePayloadSchema,
  speechRecognitionRawChunkResultSchema,
  speechRecognitionStreamResultSchema,
  speechRecognitionStartedResultSchema,
  speechRecognitionStoppedResultSchema,
  speechRecognitionSuspendedResultSchema,
  speechRecognitionResumedResultSchema,
  speechRecognitionErrorResultSchema,
} from './schema.mjs';
import type {
  SpeechRecognitionBody,
  SpeechRecognitionStartPayload,
  SpeechRecognitionResumePayload,
  SpeechRecognitionSegmentEvent,
} from './types.mjs';

export interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: { readonly transcript: string; readonly confidence?: number };
}

export interface SpeechRecognitionResultListLike {
  readonly length: number;
  [index: number]: SpeechRecognitionResultLike;
}

export interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

interface RecognitionResultSnapshot {
  readonly transcript: string;
  readonly isFinal: boolean;
}

type RecognitionRawEvent =
  | {
      readonly kind: 'result';
      readonly results: RecognitionResultSnapshot[];
      readonly timestamp: number;
    }
  | { readonly kind: 'reset' }
  | { readonly kind: 'discard' };

/**
 * Transformador canónico de Google sobre `event.results`:
 * separa el segmento acústico confirmado (`isFinal`) de la hipótesis provisional (`interim`).
 */
class SegmentTransformer implements Transformer<RecognitionRawEvent, SpeechRecognitionSegmentEvent> {
  private processedFinalIndex = 0;

  transform(
    event: RecognitionRawEvent,
    controller: TransformStreamDefaultController<SpeechRecognitionSegmentEvent>
  ): void {
    if (event.kind === 'result') {
      controller.enqueue(this.splitSegments(event.results, event.timestamp));
    } else {
      if (event.kind === 'reset') {
        this.processedFinalIndex = 0;
      }
      controller.enqueue(event);
    }
  }

  private splitSegments(
    results: RecognitionResultSnapshot[],
    timestamp: number
  ): SpeechRecognitionSegmentEvent {
    const finalParts: string[] = [];
    const interimParts: string[] = [];
    for (let i = this.processedFinalIndex; i < results.length; i++) {
      const result = results[i];
      const part = result.transcript.trim();
      if (result.isFinal) {
        if (part.length > 0) {
          finalParts.push(part);
        }
        this.processedFinalIndex = i + 1;
      } else if (part.length > 0) {
        interimParts.push(part);
      }
    }
    const final = finalParts.join(' ');
    const interim = interimParts.join(' ');
    return {
      kind: 'segment',
      final,
      interim,
      hasFinal: final.length > 0,
      timestamp,
    };
  }
}

interface SpeechRecognitionRuntime {
  sourceController: ReadableStreamDefaultController<RecognitionRawEvent> | null;
  recognizerInstance: any;
  shouldKeepListening: boolean;
  isSuspended: boolean;
  skipMicProbe: boolean;
  activeMediaStream: MediaStream | null;
  restartTimer: ReturnType<typeof setTimeout> | null;
  audioStartTimer: ReturnType<typeof setTimeout> | null;
  hasAudioStarted: boolean;
  lastAbortedAt: number;
  sessionGeneration: number;
  currentLang: string;
  currentContinuous: boolean;
  currentInterimResults: boolean;
  currentMaxAlternatives: number;
}

const SPEECH_RECOGNITION_RUNTIME = new WeakMap<SpeechRecognition, SpeechRecognitionRuntime>();

function getSpeechRecognitionRuntime(instance: SpeechRecognition): SpeechRecognitionRuntime {
  let rt = SPEECH_RECOGNITION_RUNTIME.get(instance);
  if (!rt) {
    rt = {
      sourceController: null,
      recognizerInstance: null,
      shouldKeepListening: false,
      isSuspended: false,
      skipMicProbe: false,
      activeMediaStream: null,
      restartTimer: null,
      audioStartTimer: null,
      hasAudioStarted: false,
      lastAbortedAt: 0,
      sessionGeneration: 0,
      currentLang: DEFAULT_LANGUAGE,
      currentContinuous: DEFAULT_CONTINUOUS,
      currentInterimResults: DEFAULT_INTERIM_RESULTS,
      currentMaxAlternatives: DEFAULT_MAX_ALTERNATIVES,
    };
    SPEECH_RECOGNITION_RUNTIME.set(instance, rt);
  }
  return rt;
}

/**
 * Capability pura SpeechRecognition (`@nhiko/capability-speech-recognition`).
 * Encapsula exclusivamente la API nativa del navegador `SpeechRecognition` / `webkitSpeechRecognition`,
 * manteniendo abierta una sesión reactiva con rearmado continuo y soporte de `suspend` / `resume`
 * sin cerrar el `ReadableStream` de segmentos.
 */
export class SpeechRecognition extends Capability<SpeechRecognitionBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM = AIM;

  static override disposition: Disposition<SpeechRecognitionBody> = {
    aim: {
      description: SpeechRecognition.AIM,
      body: {
        status: 'idle',
      },
    },
    reactTo: [
      SignalType.START,
      SignalType.STOP,
      SignalType.ABORT,
      SignalType.SUSPEND,
      SignalType.RESUME,
    ],
    inputs: [
      {
        signal: SignalType.START,
        type: DataType.START_PAYLOAD,
        schema: speechRecognitionStartPayloadSchema,
        description: 'Iniciar captura de voz con Web Speech API',
        handler: SpeechRecognition.prototype.handleStart,
      },
      {
        signal: SignalType.STOP,
        type: DataType.STOP_PAYLOAD,
        schema: speechRecognitionStopPayloadSchema,
        description: 'Detener captura de voz limpiamente y cerrar stream',
        handler: SpeechRecognition.prototype.handleStop,
      },
      {
        signal: SignalType.ABORT,
        type: DataType.ABORT_PAYLOAD,
        schema: speechRecognitionAbortPayloadSchema,
        description: 'Abortar captura de voz inmediatamente y descartar stream',
        handler: SpeechRecognition.prototype.handleAbort,
      },
      {
        signal: SignalType.SUSPEND,
        type: DataType.SUSPEND_PAYLOAD,
        schema: speechRecognitionSuspendPayloadSchema,
        description: 'Suspender temporalmente webkitSpeechRecognition preservando el ReadableStream abierto',
        handler: SpeechRecognition.prototype.handleSuspend,
      },
      {
        signal: SignalType.RESUME,
        type: DataType.RESUME_PAYLOAD,
        schema: speechRecognitionResumePayloadSchema,
        description: 'Reanudar webkitSpeechRecognition sobre el ReadableStream abierto',
        handler: SpeechRecognition.prototype.handleResume,
      },
    ],
    outputs: [
      {
        signal: SignalType.CHUNK,
        type: DataType.RAW_CHUNK_RESULT,
        schema: speechRecognitionRawChunkResultSchema,
        description: 'Chunk de texto crudo de cada evento de reconocimiento',
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_RESULT,
        schema: speechRecognitionStreamResultSchema,
        description: 'ReadableStream de segmentos canónicos de Web Speech API',
      },
      {
        signal: SignalType.STARTED,
        type: DataType.STARTED_RESULT,
        schema: speechRecognitionStartedResultSchema,
        description: 'Sesión de reconocimiento iniciada',
      },
      {
        signal: SignalType.STOPPED,
        type: DataType.STOPPED_RESULT,
        schema: speechRecognitionStoppedResultSchema,
        description: 'Sesión de reconocimiento finalizada',
      },
      {
        signal: SignalType.SUSPENDED,
        type: DataType.SUSPENDED_RESULT,
        schema: speechRecognitionSuspendedResultSchema,
        description: 'Sesión de reconocimiento suspendida temporalmente',
      },
      {
        signal: SignalType.RESUMED,
        type: DataType.RESUMED_RESULT,
        schema: speechRecognitionResumedResultSchema,
        description: 'Sesión de reconocimiento reanudada',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: speechRecognitionErrorResultSchema,
        description: 'Error del motor nativo Web Speech API',
      },
    ],
  };

  constructor(id: string = SpeechRecognition.__ID__) {
    super(id);
  }

  private async ensureMicrophoneStream(forceAcquire: boolean = false): Promise<MediaStream | null> {
    const rt = getSpeechRecognitionRuntime(this);
    const shouldResolve = !rt.skipMicProbe || forceAcquire;
    const existingStream = shouldResolve ? this.resolveActiveLiveMicStream(rt) : null;
    const streamResult = shouldResolve
      ? (existingStream ?? (await this.acquireFreshMicStream(rt)))
      : null;
    return streamResult;
  }

  private resolveActiveLiveMicStream(
    rt: ReturnType<typeof getSpeechRecognitionRuntime>,
  ): MediaStream | null {
    const activeStream = rt.activeMediaStream;
    const liveTracks =
      activeStream && activeStream.active
        ? activeStream.getAudioTracks().filter((t) => t.readyState === 'live')
        : [];
    const streamResult = liveTracks.length > 0 ? activeStream : null;
    return streamResult;
  }

  private async acquireFreshMicStream(
    rt: ReturnType<typeof getSpeechRecognitionRuntime>,
  ): Promise<MediaStream | null> {
    let streamResult: MediaStream | null = null;
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        rt.activeMediaStream = stream;
        streamResult = stream;
      } catch (err) {
        console.warn('[SpeechRecognition] ⚠️ Error adquiriendo micrófono en getUserMedia:', err);
      }
    }
    return streamResult;
  }

  private releaseMicrophoneStream(): void {
    const rt = getSpeechRecognitionRuntime(this);
    if (rt.activeMediaStream) {
      try {
        for (const track of rt.activeMediaStream.getTracks()) {
          track.stop();
        }
      } catch {}
      rt.activeMediaStream = null;
    }
  }

  private clearRestartTimer(): void {
    const rt = getSpeechRecognitionRuntime(this);
    if (rt.restartTimer) {
      clearTimeout(rt.restartTimer);
      rt.restartTimer = null;
    }
  }

  private clearAudioStartTimer(): void {
    const rt = getSpeechRecognitionRuntime(this);
    if (rt.audioStartTimer) {
      clearTimeout(rt.audioStartTimer);
      rt.audioStartTimer = null;
    }
  }

  private armAudioStartWatchdog(generation: number): void {
    const rt = getSpeechRecognitionRuntime(this);
    this.clearAudioStartTimer();
    rt.hasAudioStarted = false;
    rt.audioStartTimer = setTimeout(() => {
      rt.audioStartTimer = null;
      if (
        rt.shouldKeepListening &&
        !rt.isSuspended &&
        !rt.hasAudioStarted &&
        rt.sessionGeneration === generation
      ) {
        console.warn(
          `[SpeechRecognition] ⚠️ Sesión Web Speech sin onaudiostart tras ${AUDIO_START_WATCHDOG_MS}ms; reciclando sesión...`
        );
        void this.restartSession();
      }
    }, AUDIO_START_WATCHDOG_MS);
  }

  private scheduleRestart(delayMs: number): void {
    const rt = getSpeechRecognitionRuntime(this);
    this.clearRestartTimer();
    if (rt.shouldKeepListening && !rt.isSuspended) {
      rt.restartTimer = setTimeout(() => {
        rt.restartTimer = null;
        void this.restartSession();
      }, delayMs);
    }
  }

  private detachRecognizer(): void {
    const rt = getSpeechRecognitionRuntime(this);
    this.clearAudioStartTimer();
    rt.hasAudioStarted = false;
    rt.sessionGeneration += 1;
    if (rt.recognizerInstance) {
      try {
        rt.recognizerInstance.onstart = null;
        rt.recognizerInstance.onaudiostart = null;
        rt.recognizerInstance.onsoundstart = null;
        rt.recognizerInstance.onspeechstart = null;
        rt.recognizerInstance.onspeechend = null;
        rt.recognizerInstance.onaudioend = null;
        rt.recognizerInstance.onend = null;
        rt.recognizerInstance.onerror = null;
        rt.recognizerInstance.onresult = null;
        rt.recognizerInstance.abort();
        rt.lastAbortedAt = Date.now();
      } catch {}
      rt.recognizerInstance = null;
    }
  }

  public handleStart(signal: Signal): void {
    const rt = getSpeechRecognitionRuntime(this);
    const payload = this.extractPayload<SpeechRecognitionStartPayload>(signal.value);
    rt.currentLang = payload?.lang ?? DEFAULT_LANGUAGE;
    rt.currentContinuous = true;
    rt.currentInterimResults = payload?.interimResults ?? DEFAULT_INTERIM_RESULTS;
    rt.currentMaxAlternatives = payload?.maxAlternatives ?? DEFAULT_MAX_ALTERNATIVES;
    rt.skipMicProbe = Boolean(payload?.skipMicProbe);

    void (async () => {
      await this.ensureMicrophoneStream();

      this.clearRestartTimer();
      rt.shouldKeepListening = true;
      rt.isSuspended = false;

      const recognizer = this.initRecognizer(
        rt.currentLang,
        rt.currentContinuous,
        rt.currentInterimResults,
        rt.currentMaxAlternatives
      );

      if (!recognizer) {
        rt.shouldKeepListening = false;
        this.releaseMicrophoneStream();
        this.pulse(SignalType.ERROR, {
          error: 'SpeechRecognition API is not supported in this environment',
          message: 'SpeechRecognition API is not supported in this environment',
        });
      } else {
        const stream = this.createSegmentStream();
        const generation = rt.sessionGeneration;
        try {
          recognizer.start();
          this.armAudioStartWatchdog(generation);
          this.pulse(SignalType.STREAM, {
            stream,
            lang: rt.currentLang,
          });
        } catch (err: any) {
          this.clearAudioStartTimer();
          rt.shouldKeepListening = false;
          this.releaseMicrophoneStream();
          this.closeStream();
          this.pulse(SignalType.ERROR, {
            error: err?.message || 'Error al iniciar SpeechRecognition',
            message: err?.message,
          });
        }
      }
    })();
  }

  public handleStop(_signal: Signal): void {
    const rt = getSpeechRecognitionRuntime(this);
    rt.shouldKeepListening = false;
    rt.isSuspended = false;
    this.clearRestartTimer();
    this.clearAudioStartTimer();
    rt.hasAudioStarted = false;
    rt.sessionGeneration += 1;
    if (rt.recognizerInstance) {
      try {
        rt.recognizerInstance.stop();
      } catch {}
      rt.recognizerInstance = null;
    }
    this.releaseMicrophoneStream();
    this.closeStream();
    this.pulse(SignalType.STOPPED, {
      reason: 'stopped',
    });
  }

  public handleAbort(_signal: Signal): void {
    const rt = getSpeechRecognitionRuntime(this);
    rt.shouldKeepListening = false;
    rt.isSuspended = false;
    this.clearRestartTimer();
    this.detachRecognizer();
    this.releaseMicrophoneStream();
    this.discardStream();
    this.pulse(SignalType.STOPPED, {
      reason: 'aborted',
    });
  }

  public handleSuspend(_signal: Signal): void {
    const rt = getSpeechRecognitionRuntime(this);
    this.clearRestartTimer();
    if (rt.shouldKeepListening && !rt.isSuspended) {
      rt.isSuspended = true;
      this.detachRecognizer();
      this.enqueueRawEvent({ kind: 'reset' });
      console.log('[SpeechRecognition] 🔇 API Web Speech suspendida temporalmente');
    }
    this.pulse(SignalType.SUSPENDED, {
      timestamp: Date.now(),
    });
  }

  public handleResume(signal: Signal): void {
    const rt = getSpeechRecognitionRuntime(this);
    const payload = this.extractPayload<SpeechRecognitionResumePayload>(signal.value);
    const forceRestart = Boolean(payload?.force);
    this.clearRestartTimer();
    if (rt.shouldKeepListening && (rt.isSuspended || forceRestart)) {
      this.performResumeSessionRestart(rt, payload, forceRestart);
    }
    this.pulse(SignalType.RESUMED, {
      timestamp: Date.now(),
    });
  }

  private performResumeSessionRestart(
    rt: ReturnType<typeof getSpeechRecognitionRuntime>,
    payload: SpeechRecognitionResumePayload | null,
    forceRestart: boolean,
  ): void {
    const wasForced = forceRestart && !rt.isSuspended;
    rt.isSuspended = false;
    const elapsedSinceAbort = rt.lastAbortedAt > 0 ? Date.now() - rt.lastAbortedAt : RESUME_AFTER_ABORT_SETTLE_MS;
    const settleDelayMs = Math.max(0, RESUME_AFTER_ABORT_SETTLE_MS - elapsedSinceAbort);
    if (settleDelayMs > 0) {
      this.scheduleRestart(settleDelayMs);
    } else {
      void this.restartSession();
    }
    if (wasForced) {
      console.info(
        `[SpeechRecognition] ♻️ Reciclaje forzado de Web Speech (${payload?.reason ?? 'watchdog'})`
      );
    } else {
      console.log('[SpeechRecognition] 🎙️ API Web Speech reanudada');
    }
  }

  private createSegmentStream(): ReadableStream<SpeechRecognitionSegmentEvent> {
    const rt = getSpeechRecognitionRuntime(this);
    this.closeStream();
    const source = new ReadableStream<RecognitionRawEvent>({
      start: (controller) => {
        rt.sourceController = controller;
      },
      cancel: () => {
        rt.sourceController = null;
      },
    });

    return source.pipeThrough(
      new TransformStream<RecognitionRawEvent, SpeechRecognitionSegmentEvent>(
        new SegmentTransformer()
      )
    );
  }

  private enqueueRawEvent(event: RecognitionRawEvent): void {
    const rt = getSpeechRecognitionRuntime(this);
    try {
      rt.sourceController?.enqueue(event);
    } catch {}
  }

  private snapshotResults(results: SpeechRecognitionResultListLike): RecognitionResultSnapshot[] {
    return Array.from({ length: results?.length ?? 0 }, (_, i) => ({
      transcript: results[i]?.[0]?.transcript ?? '',
      isFinal: Boolean(results[i]?.isFinal),
    }));
  }

  private closeStream(): void {
    const rt = getSpeechRecognitionRuntime(this);
    if (rt.sourceController) {
      try {
        rt.sourceController.close();
      } catch {}
      rt.sourceController = null;
    }
  }

  private discardStream(): void {
    this.enqueueRawEvent({ kind: 'discard' });
    this.closeStream();
  }

  private initRecognizer(
    lang: string,
    continuous: boolean,
    interimResults: boolean,
    maxAlternatives: number
  ): any {
    const rt = getSpeechRecognitionRuntime(this);
    this.detachRecognizer();

    const SpeechRecognitionClass =
      (globalThis as any).SpeechRecognition ||
      (globalThis as any).webkitSpeechRecognition;

    let recognizer: any = null;

    if (SpeechRecognitionClass) {
      const generation = rt.sessionGeneration;
      recognizer = new SpeechRecognitionClass();
      recognizer.lang = lang;
      recognizer.continuous = continuous;
      recognizer.interimResults = interimResults;
      recognizer.maxAlternatives = maxAlternatives;

      recognizer.onstart = () => {
        if (rt.sessionGeneration === generation) {
          console.log('[SpeechRecognition] 🎙️ Sesión Web Speech iniciada (onstart)');
        }
      };

      recognizer.onaudiostart = () => {
        if (rt.sessionGeneration === generation) {
          rt.hasAudioStarted = true;
          this.clearAudioStartTimer();
          console.log('[SpeechRecognition] 🔊 Captura de audio Web Speech activa (onaudiostart)');
        }
      };

      recognizer.onresult = (event: SpeechRecognitionEventLike) => {
        if (rt.sessionGeneration === generation && !rt.isSuspended) {
          rt.hasAudioStarted = true;
          this.clearAudioStartTimer();
          const snapshots = this.snapshotResults(event.results);
          this.enqueueRawEvent({
            kind: 'result',
            results: snapshots,
            timestamp: Date.now(),
          });
          const last = snapshots[snapshots.length - 1];
          const fullText = snapshots
            .map((s) => s.transcript)
            .filter(Boolean)
            .join(' ')
            .trim();
          this.pulse(SignalType.CHUNK, {
            delta: last?.transcript ?? '',
            text: fullText,
            isFinal: last?.isFinal ?? false,
            timestamp: Date.now(),
          });
        }
      };

      recognizer.onerror = (event: any) => {
        if (rt.sessionGeneration === generation) {
          const errorMsg = event?.error || 'speech-recognition-error';
          const isBenign =
            rt.shouldKeepListening &&
            (errorMsg === 'no-speech' || errorMsg === 'aborted' || errorMsg === 'network');

          if (isBenign) {
            if (errorMsg !== 'no-speech') {
              console.warn(`[SpeechRecognition] ⚠️ Error transitorio Web Speech (${errorMsg}); programando recuperación si no cierra.`);
              this.scheduleRestart(RETRY_BACKOFF_MS);
            }
          } else if (errorMsg === 'audio-capture' && rt.shouldKeepListening && !rt.isSuspended) {
            console.warn('[SpeechRecognition] ⚠️ Error audio-capture; reintentando micrófono y sesión...');
            void (async () => {
              this.releaseMicrophoneStream();
              await this.ensureMicrophoneStream(true);
              void this.restartSession();
            })();
          } else if (!rt.isSuspended) {
            console.warn('[SpeechRecognition] Error fatal en Web Speech API:', errorMsg);
            this.clearAudioStartTimer();
            this.releaseMicrophoneStream();
            this.discardStream();
            rt.shouldKeepListening = false;
            this.pulse(SignalType.ERROR, {
              error: String(errorMsg),
              message: String(errorMsg),
            });
          }
        }
      };

      recognizer.onend = () => {
        if (rt.sessionGeneration === generation) {
          this.clearAudioStartTimer();
          rt.hasAudioStarted = false;
          if (rt.shouldKeepListening && !rt.isSuspended) {
            this.scheduleRestart(RESTART_BACKOFF_MS);
          }
        }
      };

      rt.recognizerInstance = recognizer;
    }

    return recognizer;
  }

  private async restartSession(): Promise<void> {
    const rt = getSpeechRecognitionRuntime(this);
    if (rt.shouldKeepListening && !rt.isSuspended) {
      this.detachRecognizer();
      this.enqueueRawEvent({ kind: 'reset' });
      await this.ensureMicrophoneStream();
      this.initializeAndStartRecognizer(rt);
    }
  }

  private initializeAndStartRecognizer(
    rt: ReturnType<typeof getSpeechRecognitionRuntime>,
  ): void {
    if (rt.shouldKeepListening && !rt.isSuspended) {
      const recognizer = this.initRecognizer(
        rt.currentLang,
        rt.currentContinuous,
        rt.currentInterimResults,
        rt.currentMaxAlternatives
      );
      this.startInitializedRecognizer(rt, recognizer);
    }
  }

  private startInitializedRecognizer(
    rt: ReturnType<typeof getSpeechRecognitionRuntime>,
    recognizer: ReturnType<SpeechRecognition['initRecognizer']>,
  ): void {
    try {
      recognizer?.start();
      if (recognizer) {
        this.armAudioStartWatchdog(rt.sessionGeneration);
      }
    } catch (err) {
      this.clearAudioStartTimer();
      console.warn('[SpeechRecognition] Reintentando inicio de sesión continua...', err);
      if (rt.shouldKeepListening && !rt.isSuspended) {
        this.scheduleRestart(RETRY_BACKOFF_MS);
      }
    }
  }
}

export { SignalType, DataType } from './constants.mjs';
export default SpeechRecognition;
