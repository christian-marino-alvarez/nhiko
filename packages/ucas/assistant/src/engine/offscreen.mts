import { type Cooky, type Signal } from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/engine/offscreen';
import type { ChangedPayload } from '@nhiko/capability-communication/types';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  SignalType as LlmSignalType,
  LlmIntent,
} from '@nhiko/uca-llm/constants';
import { OffscreenSpeechRecognition } from '@nhiko/capability-speech-recognition/engine/offscreen';
import { SignalType as SpeechRecognitionSignalType } from '@nhiko/capability-speech-recognition/constants';
import type {
  SpeechRecognitionStreamResult,
  TranscriptDelta,
} from '@nhiko/capability-speech-recognition/types';
import { AssistantUca as BaseAssistantUca } from './index.mjs';
import { SignalType } from '../constants.mjs';
import type {
  AssistantConfigurePayload,
  AssistantDownloadPayload,
  AssistantPreparePayload,
  AssistantListenPayload,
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
      SpeechRecognitionSignalType.CHUNK,
      SpeechRecognitionSignalType.STARTED,
      SpeechRecognitionSignalType.STOPPED,
      SpeechRecognitionSignalType.ERROR,
    ],
    inputs: [
      ...((BaseAssistantUca.disposition.inputs as any[]) ?? []),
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
        signal: LlmSignalType.STREAM,
        description: 'Compartir ReadableStream de voz hacia LLM',
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
      this.addToCatalog(OffscreenSpeechRecognition, { source: `${this.id}:${OffscreenSpeechRecognition.__ID__}` }),
    ];
  }

  private readonly storageHandlers: Record<string, (signal: Signal) => void> = {
    'assistant.check-suitability': (signal) => this.handleStorageCheckSuitability(signal),
    'assistant.configure': (signal) => this.handleStorageConfigure(signal),
    'assistant.download': (signal) => this.handleStorageDownload(signal),
    'assistant.prepare': (signal) => this.handleStoragePrepare(signal),
    'assistant.listen': (signal) => this.handleStorageListen(signal),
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
    this.pulse(SignalType.AVAILABLE, {
      available: true,
      status: 'available',
      isLocalFeasible: true,
    });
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

  private handleSpeechRecognitionStream(signal: Signal): void {
    const payload = signal.value as SpeechRecognitionStreamResult | undefined;
    const stream = payload?.stream as ReadableStream<TranscriptDelta> | undefined;
    if (!stream) return;

    console.log('[OffscreenAssistant] 🎙️ ReadableStream recibido de SpeechRecognition. Canalizando hacia LLM...');

    const transformStream = this.createTranscriptTransformStream();
    const transformedStream = stream.pipeThrough(transformStream);

    this.pulse(LlmSignalType.STREAM, {
      stream: transformedStream,
      intent: LlmIntent.CONVERSATIONAL,
    });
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
    this.broadcastTranscript(chunk);

    if (chunk.isFinal) {
      this.processFinalChunk(chunk, controller);
    } else {
      this.processPartialChunk(chunk, controller);
    }
  }

  private broadcastTranscript(chunk: TranscriptDelta): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.transcript',
      value: chunk,
    });
  }

  private shouldIgnorePartialChunk(): boolean {
    return this.body?.status === 'speaking' || this.body?.status === 'typing';
  }

  private processPartialChunk(
    chunk: TranscriptDelta,
    controller: TransformStreamDefaultController<{ isFinal: boolean; delta: string; accumulated?: string }>,
  ): void {
    if (this.shouldIgnorePartialChunk()) {
      return;
    }

    if (chunk.delta && chunk.delta.trim()) {
      console.log('[OffscreenAssistant] 🎙️ Determinando chunk parcial:', chunk.delta);
      controller.enqueue({
        isFinal: false,
        delta: chunk.delta,
        accumulated: chunk.accumulated,
      });
    }
  }

  private processFinalChunk(
    chunk: TranscriptDelta,
    controller: TransformStreamDefaultController<{ isFinal: boolean; delta: string; accumulated?: string }>,
  ): void {
    console.log('[OffscreenAssistant] 🎯 Determinando chunk final:', {
      delta: chunk.delta,
      accumulated: chunk.accumulated,
    });
    controller.enqueue({
      isFinal: true,
      delta: chunk.delta,
      accumulated: chunk.accumulated,
    });
  }
}

export default OffscreenAssistantUca;
