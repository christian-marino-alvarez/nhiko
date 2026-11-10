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
import { OffscreenHearingUca } from '@nhiko/uca-hearing/engine/offscreen';
import { SignalType as HearingSignalType } from '@nhiko/uca-hearing/constants';
import type {
  HearingStreamResult,
  TranscriptDelta,
} from '@nhiko/uca-hearing/types';
import { OffscreenVoiceUca } from '@nhiko/uca-voice/engine/offscreen';
import { SignalType as VoiceSignalType } from '@nhiko/uca-voice/constants';
import { AssistantUca as BaseAssistantUca } from './index.mjs';
import { createAssistantStreamDemux } from '../json-stream-demux.mjs';
import {
  SignalType,
  isStopIntent,
  resolveStopAckMessage,
  resolveSystemInstruction,
  resolveInitialPrompts,
  DEFAULT_LANGUAGE,
  DEFAULT_ASSISTANT_TEMPERATURE,
  DEFAULT_ASSISTANT_TOP_K,
} from '../constants.mjs';
import { assistantResponseSchema } from '../schema.mjs';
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
      HearingSignalType.STREAM,
      HearingSignalType.STARTED,
      HearingSignalType.STOPPED,
      HearingSignalType.ERROR,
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
        signal: HearingSignalType.STREAM,
        description: 'Recibir ReadableStream de deltas estables desde Hearing UCA',
        handler: OffscreenAssistantUca.prototype.handleHearingStream,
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
        signal: HearingSignalType.START,
        description: 'Iniciar escucha activa en Hearing UCA',
      },
      {
        signal: HearingSignalType.STOP,
        description: 'Detener escucha activa en Hearing UCA',
      },
      {
        signal: HearingSignalType.FEED_STREAM,
        description: 'Canalizar ReadableStream de locución hacia Hearing UCA para puerta Half-Duplex y eco',
      },
      {
        signal: HearingSignalType.FEED_SPOKEN,
        description: 'Alimentar estado y frases pronunciadas por el asistente a Hearing UCA',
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
      this.addToCatalog(OffscreenHearingUca, { source: `${this.id}:${OffscreenHearingUca.__ID__}` }),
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
    this.pulse(HearingSignalType.START, {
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

  private handleHearingStream(signal: Signal): void {
    const payload = signal.value as HearingStreamResult | undefined;
    const stream = payload?.stream as ReadableStream<TranscriptDelta> | undefined;
    if (!stream) return;

    console.log('[OffscreenAssistant] 🎙️ ReadableStream recibido de Hearing UCA. Ramificando hacia LLM y PiP UI...');

    // Ramificar el ReadableStream de transcripción limpia: una rama para el LLM y otra para la UI (Session Storage / PiP)
    const [llmStream, uiStream] = stream.tee();

    const transformStream = this.createTranscriptTransformStream();
    const transformedStream = llmStream.pipeThrough(transformStream);

    const effectiveLang = this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const systemInstruction =
      this.body?.systemInstruction ?? resolveSystemInstruction(effectiveLang);
    const initialPrompts =
      this.body?.initialPrompts ?? resolveInitialPrompts(effectiveLang);

    this.pulse(LlmSignalType.STREAM, {
      stream: transformedStream,
      intent: LlmIntent.CONVERSATIONAL,
      systemInstruction,
      initialPrompts,
      language: effectiveLang,
      temperature: DEFAULT_ASSISTANT_TEMPERATURE,
      topK: DEFAULT_ASSISTANT_TOP_K,
      responseConstraint: assistantResponseSchema.shape,
      omitResponseConstraintInput: true,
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
  private hasIntroduced = false;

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
    const turnText = (chunk.accumulated || chunk.delta).trim();
    if (this.shouldIgnoreChunk()) {
      console.log('[OffscreenAssistant] 🛑 Descartando chunk final recibido durante estado ocupado:', this.body?.status);
      return;
    }

    if (isStopIntent(turnText)) {
      console.log('[OffscreenAssistant] ✋ Intención de parada detectada:', turnText);
      this.isTurnAfterBargeIn = false;
      this.updateDisposition({ status: 'waiting' });

      const lang = this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
      const ackMessage = resolveStopAckMessage(lang);

      // Notificar inmediatamente a Hearing UCA del texto y estado de habla para puerta Half-Duplex y eco
      this.pulse(HearingSignalType.FEED_SPOKEN, {
        text: ackMessage,
        isSpeaking: true,
      });

      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.stream',
        value: {
          chunk: ackMessage,
          accumulated: ackMessage,
          done: true,
        },
      });

      this.pulse(VoiceSignalType.STREAM, {
        stream: new ReadableStream({
          start(ctrl) {
            ctrl.enqueue(ackMessage);
            ctrl.close();
          },
        }),
      });
      return;
    }

    console.log('[OffscreenAssistant] 🎯 Determinando chunk final:', {
      delta: chunk.delta,
      accumulated: chunk.accumulated,
    });

    this.updateDisposition({ status: 'thinking' });

    // Enviamos el turno directamente al LLM de forma limpia, sin notas forzadas ni coletillas
    controller.enqueue({
      isFinal: true,
      delta: turnText,
      accumulated: turnText,
    });
    this.isTurnAfterBargeIn = false;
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

    // Demultiplexar el stream del LLM ({ speech, chat, actions } o texto plano directo)
    const { speechStream, chatStream, actionsPromise } = createAssistantStreamDemux(
      stream,
      abortController.signal,
    );

    // 1. Ramificar speechStream para Voice UCA (Piper) y Hearing UCA (AEC / cancelacion de eco en origen)
    const [voiceStream, echoStream] = speechStream.tee();

    // 2. Despachar voiceStream a VoiceUca directamente (1 Handler = 1 Pulso)
    this.pulse(VoiceSignalType.STREAM, { stream: voiceStream });

    // 3. Despachar echoStream a Hearing UCA directamente para puerta Half-Duplex y eco en origen (1 Handler = 1 Pulso)
    this.pulse(HearingSignalType.FEED_STREAM, { stream: echoStream });

    // 4. Consumir chatStream para sincronizar Markdown incremental hacia Session Storage para PiP (con throttling para no saturar el bus)
    void (async () => {
      let accumulated = '';
      let lastFlushed = 0;
      let pendingDelta = '';
      try {
        const reader = chatStream.getReader();
        while (true) {
          if (abortController.signal.aborted) {
            void reader.cancel('Aborted by barge-in');
            break;
          }
          const { done, value } = await reader.read();
          if (done || abortController.signal.aborted) break;
          const delta = String(value ?? '');
          accumulated += delta;
          pendingDelta += delta;

          const now = Date.now();
          // Throttling: emitir a session storage cada 120ms o si acumulamos más de 25 caracteres
          if (now - lastFlushed >= 120 || pendingDelta.length >= 25) {
            lastFlushed = now;
            const chunkToEmit = pendingDelta;
            pendingDelta = '';

            this.pulse(SignalType.STREAM, {
              chunk: chunkToEmit,
              accumulated,
              done: false,
            });

            this.pulse(CommunicationSignalType.SET, {
              event: 'assistant.stream',
              value: {
                chunk: chunkToEmit,
                accumulated,
                done: false,
              },
            });
          }
        }
        if (!abortController.signal.aborted) {
          this.pulse(SignalType.STREAM, {
            chunk: pendingDelta,
            accumulated,
            done: true,
          });
          this.pulse(CommunicationSignalType.SET, {
            event: 'assistant.stream',
            value: {
              chunk: pendingDelta,
              accumulated,
              done: true,
            },
          });
        }
      } catch {
        // Ignorar
      }
    })();

    // 5. Monitorear resolución de actions para despachar herramientas WebMCP
    void actionsPromise.then((actions) => {
      if (abortController.signal.aborted || actions.length === 0) return;
      console.log(`[OffscreenAssistant] ⚡ Acciones estructuradas recibidas (${actions.length}):`, actions);
      for (const act of actions) {
        this.pulse(SignalType.CALL, {
          callId: `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          tool: act.tool,
          arguments: act.params,
          supported: true,
        });
      }
    });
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
    this.pulse(HearingSignalType.FEED_SPOKEN, {
      text,
      isSpeaking: true,
    });
    this.pulse(VoiceSignalType.SPEAK, { text });
  }

  private handleVoiceSpoken(_signal: Signal): void {
    console.log('[OffscreenAssistant] 🗣️ Locución completada por Voice UCA. Sincronizando assistant.spoken...');
    this.isVoiceStreaming = false;
    this.hasIntroduced = true;
    this.updateDisposition({ status: 'listening', hasIntroduced: true });
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.spoken',
      value: { status: 'spoken', timestamp: Date.now() },
    });
  }

  private handleVoiceError(signal: Signal): void {
    const errorDetails = signal?.value ? JSON.stringify(signal.value) : 'desconocido';
    console.warn(`[OffscreenAssistant] ⚠️ Error en Voice UCA: ${errorDetails}`);
    this.isVoiceStreaming = false;
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.spoken',
      value: { status: 'error', error: errorDetails, timestamp: Date.now() },
    });
    this.updateDisposition({ status: 'ready' });
  }

  @onDispositionEqual('status', 'listening')
  private onOffscreenStatusListening(): void {
    this.pulse(HearingSignalType.FEED_SPOKEN, {
      isSpeaking: false,
    });
  }
}

export default OffscreenAssistantUca;
