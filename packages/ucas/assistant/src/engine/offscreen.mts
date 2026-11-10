import { type Cooky, type Signal, onDispositionEqual } from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/engine/offscreen';
import type { ChangedPayload } from '@nhiko/capability-communication/types';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  SignalType as LlmSignalType,
  DataType as LlmDataType,
  LlmIntent,
} from '@nhiko/uca-llm/constants';
import type { LlmStreamedResult } from '@nhiko/uca-llm/types';
import { OffscreenSpeechRecognition } from '@nhiko/capability-speech-recognition/engine/offscreen';
import { SignalType as SpeechRecognitionSignalType } from '@nhiko/capability-speech-recognition/constants';
import type {
  SpeechRecognitionStreamResult,
  TranscriptDelta,
} from '@nhiko/capability-speech-recognition/types';
import { OffscreenVoiceUca } from '@nhiko/uca-voice/engine/offscreen';
import { SignalType as VoiceSignalType } from '@nhiko/uca-voice/constants';
import { AssistantUca as BaseAssistantUca } from './index.mjs';
import { SignalType, BARGE_IN_STOP_PHRASES } from '../constants.mjs';
import type {
  AssistantConfigurePayload,
  AssistantDownloadPayload,
  AssistantPreparePayload,
  AssistantListenPayload,
  AssistantThinkPayload,
} from '../types.mjs';

/**
 * Offscreen Assistant UCA (`@nhiko/uca-assistant`).
 * Corre dentro del documento Offscreen de Chrome, inervando directamente a OffscreenLlmUca,
 * Communication y OffscreenSpeechRecognition con acceso completo al DOM Window y micrófono.
 */
export class OffscreenAssistantUca extends BaseAssistantUca {
  static override readonly __ID__ = 'offscreen-assistant';
  static override readonly AIM =
    'Gestionar las acciones, habla, navegación y pensamiento del asistente cognitivo en el contexto Offscreen';

  static override disposition = {
    ...BaseAssistantUca.disposition,
    reactTo: [
      ...((BaseAssistantUca.disposition.reactTo as string[]) ?? []),
      CommunicationSignalType.CHANGED,
      SpeechRecognitionSignalType.STREAM,
      SpeechRecognitionSignalType.STARTED,
      SpeechRecognitionSignalType.STOPPED,
      SpeechRecognitionSignalType.ERROR,
      LlmSignalType.STREAMED,
      VoiceSignalType.SPOKEN,
      VoiceSignalType.ERROR,
    ],
    inputs: [
      ...((BaseAssistantUca.disposition.inputs as any[]).filter(
        (input) =>
          input.signal !== LlmSignalType.STREAMED &&
          input.signal !== LlmSignalType.RESPONSE &&
          input.signal !== SignalType.RESPONSE,
      ) ?? []),
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Reaccionar a eventos de Session Storage sincronizados desde Pages',
        handler: OffscreenAssistantUca.prototype.handleCommunicationChanged,
      },
      {
        signal: SpeechRecognitionSignalType.STREAM,
        description: 'Recibir ReadableStream de deltas estables desde SpeechRecognition',
        handler: OffscreenAssistantUca.prototype.handleSpeechRecognitionStream,
      },
      {
        signal: LlmSignalType.STREAMED,
        type: LlmDataType.STREAMED_RESULT,
        description: 'Recibir ReadableStream transformado desde LLM y ramificarlo a Voice UCA y PiP sin locks',
        handler: OffscreenAssistantUca.prototype.handleOffscreenLlmStreamed,
      },
      {
        signal: VoiceSignalType.SPOKEN,
        type: VoiceSignalType.SPOKEN,
        description: 'Reaccionar a la finalización de síntesis de voz en Voice UCA',
        handler: OffscreenAssistantUca.prototype.handleVoiceSpoken,
      },
      {
        signal: VoiceSignalType.ERROR,
        type: VoiceSignalType.ERROR,
        description: 'Reaccionar a errores en Voice UCA',
        handler: OffscreenAssistantUca.prototype.handleVoiceError,
      },
    ],
    outputs: [
      ...((BaseAssistantUca.disposition.outputs as any[]) ?? []),
      {
        signal: SpeechRecognitionSignalType.START,
        description: 'Iniciar captura de voz en SpeechRecognition',
      },
      {
        signal: SpeechRecognitionSignalType.STOP,
        description: 'Detener captura de voz en SpeechRecognition',
      },
      {
        signal: SpeechRecognitionSignalType.FEED_STREAM,
        description: 'Canalizar ReadableStream de locución hacia SpeechRecognition para supresión autónoma de eco en origen',
      },
      {
        signal: SpeechRecognitionSignalType.FEED_SPOKEN,
        description: 'Alimentar frases pronunciadas por el asistente a SpeechRecognition para supresión de eco',
      },
      {
        signal: LlmSignalType.STREAM,
        description: 'Compartir ReadableStream de voz hacia LLM',
      },
      {
        signal: VoiceSignalType.SETUP,
        description: 'Configurar parámetros de voz en Voice UCA',
      },
      {
        signal: VoiceSignalType.STREAM,
        description: 'Canalizar flujo de texto en tiempo real hacia Voice UCA',
      },
      {
        signal: VoiceSignalType.SPEAK,
        description: 'Despachar locución a Voice UCA',
      },
      {
        signal: VoiceSignalType.STOP,
        description: 'Detener síntesis de voz activa en Voice UCA',
      },
      {
        signal: SignalType.SPOKEN,
        description: 'Notificar que la locución ha finalizado',
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
      this.addToCatalog(OffscreenSpeechRecognition, { source: `${this.id}:${OffscreenSpeechRecognition.__ID__}` }),
      this.addToCatalog(OffscreenVoiceUca, { source: `${this.id}:${OffscreenVoiceUca.__ID__}` }),
    ];
  }

  private readonly storageHandlers: Record<string, (signal: Signal) => void> = {
    'assistant.check-suitability': (signal) => this.handleStorageCheckSuitability(signal),
    'assistant.configure': (signal) => this.handleStorageConfigure(signal),
    'assistant.download': (signal) => this.handleStorageDownload(signal),
    'assistant.prepare': (signal) => this.handleStoragePrepare(signal),
    'assistant.listen': (signal) => this.handleStorageListen(signal),
    'assistant.think': (signal) => this.handleStorageThink(signal),
  };

  constructor(id: string = OffscreenAssistantUca.__ID__) {
    super(id);
  }

  private handleCommunicationChanged(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const event = payload?.event;
    if (!event) return;
    const handler = this.storageHandlers[event];
    if (handler) {
      handler(signal);
    }
  }

  private handleStorageCheckSuitability(signal: Signal): void {
    console.log('[OffscreenAssistant] Solicitud de verificación de viabilidad recibida desde Pages');
    (this as any).handleCheckSuitability(signal);
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.suitability',
      value: this.body?.suitability,
    });
  }

  private handleStorageConfigure(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const value = payload?.value as AssistantConfigurePayload;
    console.log('[OffscreenAssistant] Configuración recibida desde Pages:', value);
    (this as any).handleConfigure({ ...signal, value });
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.available',
      value: {
        available: true,
        status: 'available',
        isLocalFeasible: true,
      },
    });
  }

  private handleStorageDownload(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const value = payload?.value as AssistantDownloadPayload;
    console.log('[OffscreenAssistant] Comando de descarga recibido desde Pages:', value);
    (this as any).handleDownload({ ...signal, value });
  }

  private handleStoragePrepare(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const value = payload?.value as AssistantPreparePayload;
    console.log('[OffscreenAssistant] Comando de preparación recibido desde Pages:', value);
    (this as any).handlePrepare({ ...signal, value });
  }

  private handleStorageListen(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const value = payload?.value as AssistantListenPayload;
    console.log('[OffscreenAssistant] Comando listen recibido desde Pages:', value);
    (this as any).handleListen({ ...signal, value });
    this.pulse(SpeechRecognitionSignalType.START, {
      lang: value?.language ?? 'es-ES',
      continuous: value?.continuous ?? true,
    });
  }

  private handleStorageThink(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const value = payload?.value as AssistantThinkPayload;
    console.log('[OffscreenAssistant] Comando think recibido desde Pages:', value);
    this.handleThink({ ...signal, value });
  }

  private handleSpeechRecognitionStream(signal: Signal): void {
    const payload = signal.value as SpeechRecognitionStreamResult | undefined;
    const stream = payload?.stream as ReadableStream<TranscriptDelta> | undefined;
    if (!stream) return;

    console.log('[OffscreenAssistant] 🎙️ ReadableStream recibido de SpeechRecognition. Ramificando hacia LLM y PiP UI...');

    // Ramificar el ReadableStream de transcripción limpia: una rama para el LLM y otra para la UI (Session Storage / PiP)
    const [llmStream, uiStream] = stream.tee();

    const transformStream = this.createTranscriptTransformStream();
    const transformedStream = llmStream.pipeThrough(transformStream);

    this.pulse(LlmSignalType.STREAM, {
      stream: transformedStream,
      intent: LlmIntent.CONVERSATIONAL,
    });

    // Consumir uiStream de forma asíncrona para actualizar en tiempo real el diálogo en Document PiP
    void (async () => {
      try {
        const reader = uiStream.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            this.pulse(CommunicationSignalType.SET, {
              event: 'assistant.transcript',
              value,
            });
          }
        }
      } catch {
        // Stream cancelado o finalizado
      }
    })();
  }

  private activeStreamAbortController: AbortController | null = null;
  // Turno del usuario posterior a un barge-in: se retiene hasta el final para decidir
  // si es una orden de parada (no va al LLM) o una petición (va con nota de atención)
  private isTurnAfterBargeIn = false;
  private static readonly ATTENTION_NOTE =
    '[Has sido interrumpido. Responde directamente empezando por "Sí, te escucho." o "Dime." y no retomes lo anterior.]';

  /**
   * Barge-in recibido dentro del stream de SpeechRecognition (`TranscriptDelta.bargeIn`):
   * detiene la locución física y la ramificación de UI, y vuelve a escuchar.
   */
  private interruptAssistantSpeech(chunk: TranscriptDelta): void {
    console.log('[OffscreenAssistant] ⚡ BARGE-IN recibido en stream:', chunk.preview || chunk.delta);

    if (this.activeStreamAbortController) {
      try {
        this.activeStreamAbortController.abort('Barge-in: usuario interrumpió');
      } catch {
        // Ignorar
      }
      this.activeStreamAbortController = null;
    }

    this.isTurnAfterBargeIn = true;

    this.pulse(VoiceSignalType.STOP, {});
    this.isVoiceStreaming = false;
    this.updateDisposition({ status: 'listening' });
  }

  private prependAttentionNote(text: string): string {
    return `${OffscreenAssistantUca.ATTENTION_NOTE}\n${text}`;
  }

  /**
   * Reflejo de parada: el turno completo está formado solo por frases de parada/espera
   * ("espera", "para", "no hagas nada", "cállate"...). No requiere inferencia.
   */
  private isStopCommand(text: string): boolean {
    let remainder = ` ${text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()} `;
    for (const phrase of BARGE_IN_STOP_PHRASES) {
      remainder = remainder.split(` ${phrase} `).join(' ');
      remainder = remainder.split(` ${phrase} `).join(' ');
    }
    return text.trim().length > 0 && remainder.trim().length === 0;
  }

  private createTranscriptTransformStream(): TransformStream<TranscriptDelta, { isFinal: boolean; delta: string; accumulated?: string }> {
    return new TransformStream<TranscriptDelta, { isFinal: boolean; delta: string; accumulated?: string }>({
      transform: (chunk, controller) => this.transformTranscriptChunk(chunk, controller),
    });
  }

  private transformTranscriptChunk(
    chunk: TranscriptDelta,
    controller: TransformStreamDefaultController<{ isFinal: boolean; delta: string; accumulated?: string }>,
  ): void {
    // El barge-in se procesa siempre, con independencia del estado del asistente
    if (chunk.bargeIn) {
      this.interruptAssistantSpeech(chunk);
    }

    // Si el asistente está ocupado (pensando, escribiendo)
    if (this.shouldIgnoreChunk()) {
      return;
    }

    if (chunk.isFinal) {
      this.processFinalChunk(chunk, controller);
    } else {
      this.processPartialChunk(chunk, controller);
    }
  }

  private isVoiceStreaming = false;

  private shouldIgnoreChunk(): boolean {
    return (
      this.body?.status === 'speaking' ||
      this.body?.status === 'typing' ||
      this.body?.status === 'thinking' ||
      this.isVoiceStreaming
    );
  }

  private processPartialChunk(
    chunk: TranscriptDelta,
    controller: TransformStreamDefaultController<{ isFinal: boolean; delta: string; accumulated?: string }>,
  ): void {
    if (!this.shouldIgnoreChunk()) {
      if (chunk.delta && chunk.delta.trim()) {
        console.log('[OffscreenAssistant] 🎙️ Determinando chunk parcial:', chunk.delta);
        if (!this.isTurnAfterBargeIn) {
          controller.enqueue({
            isFinal: false,
            delta: chunk.delta,
            accumulated: chunk.accumulated,
          });
        }
      }
    }
  }

  private processFinalChunk(
    chunk: TranscriptDelta,
    controller: TransformStreamDefaultController<{ isFinal: boolean; delta: string; accumulated?: string }>,
  ): void {
    const turnText = chunk.accumulated || chunk.delta;
    if (this.shouldIgnoreChunk()) {
      console.log('[OffscreenAssistant] 🛑 Descartando chunk final recibido durante estado ocupado:', this.body?.status);
    } else if (this.isTurnAfterBargeIn && this.isStopCommand(turnText)) {
      // Reflejo: orden de parada tras interrumpir; no hay nada que inferir, se sigue escuchando
      console.log('[OffscreenAssistant] ✋ Orden de parada tras barge-in. No se envía al LLM; sigo escuchando:', turnText);
      this.isTurnAfterBargeIn = false;
    } else {
      console.log('[OffscreenAssistant] 🎯 Determinando chunk final:', {
        delta: chunk.delta,
        accumulated: chunk.accumulated,
      });

      this.updateDisposition({ status: 'thinking' });

      // Tras un barge-in los parciales no se anexaron a la sesión: el prompt final lleva el turno
      // completo precedido de la nota de atención ("Perdona, dime")
      controller.enqueue(
        this.isTurnAfterBargeIn
          ? {
              isFinal: true,
              delta: this.prependAttentionNote(turnText),
              accumulated: this.prependAttentionNote(turnText),
            }
          : {
              isFinal: true,
              delta: chunk.delta,
              accumulated: chunk.accumulated,
            }
      );
      this.isTurnAfterBargeIn = false;
    }
  }

  private handleOffscreenLlmStreamed(signal: Signal): void {
    const payload = signal.value as { stream: ReadableStream<string> } | undefined;
    const stream = payload?.stream;
    if (!stream) return;

    console.log('[OffscreenAssistant] 🎙️ ReadableStream transformado recibido de LLM. Ramificando hacia Voice y UI...');

    this.isVoiceStreaming = true;
    this.updateDisposition({ status: 'speaking' });

    if (this.activeStreamAbortController) {
      try {
        this.activeStreamAbortController.abort();
      } catch {
        // Ignorar
      }
    }
    const abortController = new AbortController();
    this.activeStreamAbortController = abortController;

    // Ramificación limpia mediante stream.tee() en 3 ramas sin reader locks (Memory [5])
    const [voiceStream, restStream] = stream.tee();
    const [echoStream, uiStream] = restStream.tee();

    // 1. Despachar voiceStream a VoiceUca directamente (1 Handler = 1 Pulso)
    this.pulse(VoiceSignalType.STREAM, { stream: voiceStream });

    // 2. Despachar echoStream a SpeechRecognition directamente para supresión de eco en origen (1 Handler = 1 Pulso)
    this.pulse(SpeechRecognitionSignalType.FEED_STREAM, { stream: echoStream });

    // 3. Consumir uiStream para sincronizar tokens hacia Session Storage para PiP
    void (async () => {
      let accumulated = '';
      try {
        const reader = uiStream.getReader();
        while (true) {
          if (abortController.signal.aborted) {
            void reader.cancel('Aborted by barge-in');
            break;
          }
          const { done, value } = await reader.read();
          if (done || abortController.signal.aborted) break;
          const delta = String(value ?? '');
          accumulated += delta;

          this.pulse(SignalType.STREAM, {
            chunk: delta,
            accumulated,
            done: false,
          });

          this.pulse(CommunicationSignalType.SET, {
            event: 'assistant.stream',
            value: {
              chunk: delta,
              accumulated,
              done: false,
            },
          });
        }
        if (!abortController.signal.aborted) {
          this.pulse(SignalType.STREAM, {
            chunk: '',
            accumulated,
            done: true,
          });
          this.pulse(CommunicationSignalType.SET, {
            event: 'assistant.stream',
            value: {
              chunk: '',
              accumulated,
              done: true,
            },
          });
        }
      } catch {
        // Ignorar
      }
    })();
  }

  @onDispositionEqual('status', 'speaking')
  private onOffscreenStatusSpeaking(): void {
    if (this.isVoiceStreaming) {
      // Si la locución proviene de streaming (llm.streamed), voiceStream ya fue despachado directamente a Voice UCA
      return;
    }

    const text = this.body?.speechText ?? '';
    if (!text.trim()) return;

    console.log('[OffscreenAssistant] 🔊 Despachando síntesis de voz a Voice UCA:', text);
    this.pulse(VoiceSignalType.SPEAK, { text });
  }

  private handleVoiceSpoken(_signal: Signal): void {
    console.log('[OffscreenAssistant] 🗣️ Locución completada por Voice UCA. Transicionando a listening...');
    this.isVoiceStreaming = false;
    this.updateDisposition({ status: 'listening' });
    this.pulse(SignalType.SPOKEN, { status: 'spoken' });
  }

  private handleVoiceError(signal: Signal): void {
    const errorDetails = signal?.value ? JSON.stringify(signal.value) : 'desconocido';
    console.warn(`[OffscreenAssistant] ⚠️ Error en Voice UCA: ${errorDetails}`);
    this.isVoiceStreaming = false;
    this.pulse(SpeechRecognitionSignalType.FEED_SPOKEN, { isSpeaking: false });
    this.updateDisposition({ status: 'ready' });
    this.pulse(SignalType.SPOKEN, { status: 'error' });
  }

  @onDispositionEqual('status', 'listening')
  private onOffscreenStatusListening(): void {
    this.pulse(SpeechRecognitionSignalType.FEED_SPOKEN, {
      isSpeaking: false,
    });
  }
}

export default OffscreenAssistantUca;
