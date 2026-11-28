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

  private sourceController: ReadableStreamDefaultController<RecognitionRawEvent> | null = null;
  private recognizerInstance: any = null;
  private shouldKeepListening: boolean = false;
  private isSuspended: boolean = false;
  private skipMicProbe: boolean = false;
  private activeMediaStream: MediaStream | null = null;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  private audioStartTimer: ReturnType<typeof setTimeout> | null = null;
  private hasAudioStarted: boolean = false;
  private lastAbortedAt: number = 0;
  private sessionGeneration: number = 0;

  private currentLang: string = DEFAULT_LANGUAGE;
  private currentContinuous: boolean = DEFAULT_CONTINUOUS;
  private currentInterimResults: boolean = DEFAULT_INTERIM_RESULTS;
  private currentMaxAlternatives: number = DEFAULT_MAX_ALTERNATIVES;

  constructor(id: string = SpeechRecognition.__ID__) {
    super(id);
  }

  private async ensureMicrophoneStream(forceAcquire: boolean = false): Promise<MediaStream | null> {
    let streamResult: MediaStream | null = null;

    if (!this.skipMicProbe || forceAcquire) {
      if (this.activeMediaStream && this.activeMediaStream.active) {
        const liveTracks = this.activeMediaStream
          .getAudioTracks()
          .filter((t) => t.readyState === 'live');
        if (liveTracks.length > 0) {
          streamResult = this.activeMediaStream;
        }
      }

      if (!streamResult && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
          this.activeMediaStream = stream;
          streamResult = stream;
        } catch (err) {
          console.warn('[SpeechRecognition] ⚠️ Error adquiriendo micrófono en getUserMedia:', err);
        }
      }
    }

    return streamResult;
  }

  private releaseMicrophoneStream(): void {
    if (this.activeMediaStream) {
      try {
        for (const track of this.activeMediaStream.getTracks()) {
          track.stop();
        }
      } catch {}
      this.activeMediaStream = null;
    }
  }

  private clearRestartTimer(): void {
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
  }

  private clearAudioStartTimer(): void {
    if (this.audioStartTimer) {
      clearTimeout(this.audioStartTimer);
      this.audioStartTimer = null;
    }
  }

  private armAudioStartWatchdog(generation: number): void {
    this.clearAudioStartTimer();
    this.hasAudioStarted = false;
    this.audioStartTimer = setTimeout(() => {
      this.audioStartTimer = null;
      if (
        this.shouldKeepListening &&
        !this.isSuspended &&
        !this.hasAudioStarted &&
        this.sessionGeneration === generation
      ) {
        console.warn(
          `[SpeechRecognition] ⚠️ Sesión Web Speech sin onaudiostart tras ${AUDIO_START_WATCHDOG_MS}ms; reciclando sesión...`
        );
        void this.restartSession();
      }
    }, AUDIO_START_WATCHDOG_MS);
  }

  private scheduleRestart(delayMs: number): void {
    this.clearRestartTimer();
    if (this.shouldKeepListening && !this.isSuspended) {
      this.restartTimer = setTimeout(() => {
        this.restartTimer = null;
        void this.restartSession();
      }, delayMs);
    }
  }

  private detachRecognizer(): void {
    this.clearAudioStartTimer();
    this.hasAudioStarted = false;
    this.sessionGeneration += 1;
    if (this.recognizerInstance) {
      try {
        this.recognizerInstance.onstart = null;
        this.recognizerInstance.onaudiostart = null;
        this.recognizerInstance.onsoundstart = null;
        this.recognizerInstance.onspeechstart = null;
        this.recognizerInstance.onspeechend = null;
        this.recognizerInstance.onaudioend = null;
        this.recognizerInstance.onend = null;
        this.recognizerInstance.onerror = null;
        this.recognizerInstance.onresult = null;
        this.recognizerInstance.abort();
        this.lastAbortedAt = Date.now();
      } catch {}
      this.recognizerInstance = null;
    }
  }

  public handleStart(signal: Signal): void {
    const payload = this.extractPayload<SpeechRecognitionStartPayload>(signal.value);
    this.currentLang = payload?.lang ?? DEFAULT_LANGUAGE;
    this.currentContinuous = true;
    this.currentInterimResults = payload?.interimResults ?? DEFAULT_INTERIM_RESULTS;
    this.currentMaxAlternatives = payload?.maxAlternatives ?? DEFAULT_MAX_ALTERNATIVES;
    this.skipMicProbe = Boolean(payload?.skipMicProbe);

    void (async () => {
      await this.ensureMicrophoneStream();

      this.clearRestartTimer();
      this.shouldKeepListening = true;
      this.isSuspended = false;

      const recognizer = this.initRecognizer(
        this.currentLang,
        this.currentContinuous,
        this.currentInterimResults,
        this.currentMaxAlternatives
      );

      if (!recognizer) {
        this.shouldKeepListening = false;
        this.releaseMicrophoneStream();
        this.pulse(SignalType.ERROR, {
          error: 'SpeechRecognition API is not supported in this environment',
          message: 'SpeechRecognition API is not supported in this environment',
        });
      } else {
        const stream = this.createSegmentStream();
        const generation = this.sessionGeneration;
        try {
          recognizer.start();
          this.armAudioStartWatchdog(generation);
          this.pulse(SignalType.STREAM, {
            stream,
            lang: this.currentLang,
          });
        } catch (err: any) {
          this.clearAudioStartTimer();
          this.shouldKeepListening = false;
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
    this.shouldKeepListening = false;
    this.isSuspended = false;
    this.clearRestartTimer();
    this.clearAudioStartTimer();
    this.hasAudioStarted = false;
    this.sessionGeneration += 1;
    if (this.recognizerInstance) {
      try {
        this.recognizerInstance.stop();
      } catch {}
      this.recognizerInstance = null;
    }
    this.releaseMicrophoneStream();
    this.closeStream();
    this.pulse(SignalType.STOPPED, {
      reason: 'stopped',
    });
  }

  public handleAbort(_signal: Signal): void {
    this.shouldKeepListening = false;
    this.isSuspended = false;
    this.clearRestartTimer();
    this.detachRecognizer();
    this.releaseMicrophoneStream();
    this.discardStream();
    this.pulse(SignalType.STOPPED, {
      reason: 'aborted',
    });
  }

  public handleSuspend(_signal: Signal): void {
    this.clearRestartTimer();
    if (this.shouldKeepListening && !this.isSuspended) {
      this.isSuspended = true;
      this.detachRecognizer();
      this.enqueueRawEvent({ kind: 'reset' });
      console.log('[SpeechRecognition] 🔇 API Web Speech suspendida temporalmente');
    }
    this.pulse(SignalType.SUSPENDED, {
      timestamp: Date.now(),
    });
  }

  public handleResume(signal: Signal): void {
    const payload = this.extractPayload<SpeechRecognitionResumePayload>(signal.value);
    const forceRestart = Boolean(payload?.force);
    this.clearRestartTimer();
    if (this.shouldKeepListening && (this.isSuspended || forceRestart)) {
      const wasForced = forceRestart && !this.isSuspended;
      this.isSuspended = false;
      const elapsedSinceAbort = this.lastAbortedAt > 0 ? Date.now() - this.lastAbortedAt : RESUME_AFTER_ABORT_SETTLE_MS;
      const settleDelayMs = Math.max(0, RESUME_AFTER_ABORT_SETTLE_MS - elapsedSinceAbort);
      if (settleDelayMs > 0) {
        this.scheduleRestart(settleDelayMs);
      } else {
        void this.restartSession();
      }
      if (wasForced) {
        console.warn(
          `[SpeechRecognition] ♻️ Reciclaje forzado de Web Speech (${payload?.reason ?? 'watchdog'})`
        );
      } else {
        console.log('[SpeechRecognition] 🎙️ API Web Speech reanudada');
      }
    }
    this.pulse(SignalType.RESUMED, {
      timestamp: Date.now(),
    });
  }

  private createSegmentStream(): ReadableStream<SpeechRecognitionSegmentEvent> {
    this.closeStream();
    const source = new ReadableStream<RecognitionRawEvent>({
      start: (controller) => {
        this.sourceController = controller;
      },
      cancel: () => {
        this.sourceController = null;
      },
    });

    return source.pipeThrough(
      new TransformStream<RecognitionRawEvent, SpeechRecognitionSegmentEvent>(
        new SegmentTransformer()
      )
    );
  }

  private enqueueRawEvent(event: RecognitionRawEvent): void {
    try {
      this.sourceController?.enqueue(event);
    } catch {}
  }

  private snapshotResults(results: SpeechRecognitionResultListLike): RecognitionResultSnapshot[] {
    return Array.from({ length: results?.length ?? 0 }, (_, i) => ({
      transcript: results[i]?.[0]?.transcript ?? '',
      isFinal: Boolean(results[i]?.isFinal),
    }));
  }

  private closeStream(): void {
    if (this.sourceController) {
      try {
        this.sourceController.close();
      } catch {}
      this.sourceController = null;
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
    this.detachRecognizer();

    const SpeechRecognitionClass =
      (globalThis as any).SpeechRecognition ||
      (globalThis as any).webkitSpeechRecognition;

    let recognizer: any = null;

    if (SpeechRecognitionClass) {
      const generation = this.sessionGeneration;
      recognizer = new SpeechRecognitionClass();
      recognizer.lang = lang;
      recognizer.continuous = continuous;
      recognizer.interimResults = interimResults;
      recognizer.maxAlternatives = maxAlternatives;

      recognizer.onstart = () => {
        if (this.sessionGeneration === generation) {
          console.log('[SpeechRecognition] 🎙️ Sesión Web Speech iniciada (onstart)');
        }
      };

      recognizer.onaudiostart = () => {
        if (this.sessionGeneration === generation) {
          this.hasAudioStarted = true;
          this.clearAudioStartTimer();
          console.log('[SpeechRecognition] 🔊 Captura de audio Web Speech activa (onaudiostart)');
        }
      };

      recognizer.onresult = (event: SpeechRecognitionEventLike) => {
        if (this.sessionGeneration === generation && !this.isSuspended) {
          this.hasAudioStarted = true;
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
        if (this.sessionGeneration === generation) {
          const errorMsg = event?.error || 'speech-recognition-error';
          const isBenign =
            this.shouldKeepListening &&
            (errorMsg === 'no-speech' || errorMsg === 'aborted' || errorMsg === 'network');

          if (isBenign) {
            if (errorMsg !== 'no-speech') {
              console.warn(`[SpeechRecognition] ⚠️ Error transitorio Web Speech (${errorMsg}); programando recuperación si no cierra.`);
              this.scheduleRestart(RETRY_BACKOFF_MS);
            }
          } else if (errorMsg === 'audio-capture' && this.shouldKeepListening && !this.isSuspended) {
            console.warn('[SpeechRecognition] ⚠️ Error audio-capture; reintentando micrófono y sesión...');
            void (async () => {
              this.releaseMicrophoneStream();
              await this.ensureMicrophoneStream(true);
              void this.restartSession();
            })();
          } else if (!this.isSuspended) {
            console.warn('[SpeechRecognition] Error fatal en Web Speech API:', errorMsg);
            this.clearAudioStartTimer();
            this.releaseMicrophoneStream();
            this.discardStream();
            this.shouldKeepListening = false;
            this.pulse(SignalType.ERROR, {
              error: String(errorMsg),
              message: String(errorMsg),
            });
          }
        }
      };

      recognizer.onend = () => {
        if (this.sessionGeneration === generation) {
          this.clearAudioStartTimer();
          this.hasAudioStarted = false;
          if (this.shouldKeepListening && !this.isSuspended) {
            this.scheduleRestart(RESTART_BACKOFF_MS);
          }
        }
      };

      this.recognizerInstance = recognizer;
    }

    return recognizer;
  }

  private async restartSession(): Promise<void> {
    if (this.shouldKeepListening && !this.isSuspended) {
      this.detachRecognizer();
      this.enqueueRawEvent({ kind: 'reset' });
      await this.ensureMicrophoneStream();

      if (this.shouldKeepListening && !this.isSuspended) {
        const recognizer = this.initRecognizer(
          this.currentLang,
          this.currentContinuous,
          this.currentInterimResults,
          this.currentMaxAlternatives
        );

        if (recognizer) {
          const generation = this.sessionGeneration;
          try {
            recognizer.start();
            this.armAudioStartWatchdog(generation);
          } catch (err) {
            this.clearAudioStartTimer();
            console.warn('[SpeechRecognition] Reintentando inicio de sesión continua...', err);
            if (this.shouldKeepListening && !this.isSuspended) {
              this.scheduleRestart(RETRY_BACKOFF_MS);
            }
          }
        }
      }
    }
  }
}

export { SignalType, DataType } from './constants.mjs';
export default SpeechRecognition;
