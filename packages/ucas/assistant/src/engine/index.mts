import {
  Uca,
  onDispositionChanged,
  onDispositionEqual,
  onDispositionPresent,
  onDispositionAbsent,
  type Cooky,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/engine';
import {
  __ID__,
  SignalType,
  DataType,
  type AssistantStatusValue,
} from '../constants.mjs';
import {
  assistantDownloadPayloadSchema,
  assistantPreparePayloadSchema,
  assistantSpeakPayloadSchema,
  assistantThinkPayloadSchema,
  assistantWaitPayloadSchema,
  assistantTypePayloadSchema,
  assistantNavigatePayloadSchema,
  assistantListenPayloadSchema,
  assistantStatusResultSchema,
  assistantSpeakResultSchema,
  assistantThinkResultSchema,
  assistantTypeResultSchema,
  assistantNavigateResultSchema,
  assistantListenResultSchema,
  assistantErrorSchema,
} from '../schema.mjs';
import type {
  AssistantBody,
  AssistantDownloadPayload,
  AssistantPreparePayload,
  AssistantSpeakPayload,
  AssistantThinkPayload,
  AssistantWaitPayload,
  AssistantTypePayload,
  AssistantNavigatePayload,
  AssistantListenPayload,
} from '../types.mjs';

/**
 * Assistant UCA (`@nhiko/uca-assistant`).
 * Administra el estado y las operaciones del asistente conversacional
 * con estados explícitos (downloaded, ready, speaking, thinking, waiting, typing, navigating)
 * gobernados por verbos de entrada y reacciones reactivas al LLM.
 */
export class AssistantUca extends Uca<AssistantBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM =
    'Gestionar las acciones, habla, navegación y pensamiento del asistente cognitivo';

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
    ];
  }

  static override disposition: Disposition<AssistantBody> = {
    aim: {
      description: AssistantUca.AIM,
      body: {
        status: 'waiting',
      },
    },
    reactTo: [
      SignalType.DOWNLOAD,
      SignalType.PREPARE,
      SignalType.SPEAK,
      SignalType.THINK,
      SignalType.WAIT,
      SignalType.TYPE,
      SignalType.NAVIGATE,
      SignalType.LISTEN,
      SignalType.LLM_INFER,
      SignalType.LLM_INFERRED,
      SignalType.LLM_AVAILABILITY,
      SignalType.LLM_PROGRESS,
      SignalType.LLM_ERROR,
    ],
    inputs: [
      {
        signal: SignalType.DOWNLOAD,
        type: DataType.DOWNLOAD_PAYLOAD,
        schema: assistantDownloadPayloadSchema,
        description: 'Verbo de entrada para iniciar o marcar la descarga del asistente',
        handler: AssistantUca.prototype.handleDownload,
      },
      {
        signal: SignalType.PREPARE,
        type: DataType.PREPARE_PAYLOAD,
        schema: assistantPreparePayloadSchema,
        description: 'Verbo de entrada para preparar y poner a punto al asistente',
        handler: AssistantUca.prototype.handlePrepare,
      },
      {
        signal: SignalType.SPEAK,
        type: DataType.SPEAK_PAYLOAD,
        schema: assistantSpeakPayloadSchema,
        description: 'Verbo de entrada para emitir locución o habla',
        handler: AssistantUca.prototype.handleSpeak,
      },
      {
        signal: SignalType.THINK,
        type: DataType.THINK_PAYLOAD,
        schema: assistantThinkPayloadSchema,
        description: 'Verbo de entrada para procesar o razonar una consulta',
        handler: AssistantUca.prototype.handleThink,
      },
      {
        signal: SignalType.WAIT,
        type: DataType.WAIT_PAYLOAD,
        schema: assistantWaitPayloadSchema,
        description: 'Verbo de entrada para poner al asistente en espera activa',
        handler: AssistantUca.prototype.handleWait,
      },
      {
        signal: SignalType.TYPE,
        type: DataType.TYPE_PAYLOAD,
        schema: assistantTypePayloadSchema,
        description: 'Verbo de entrada para simular o indicar mecanografía/tipeo',
        handler: AssistantUca.prototype.handleType,
      },
      {
        signal: SignalType.NAVIGATE,
        type: DataType.NAVIGATE_PAYLOAD,
        schema: assistantNavigatePayloadSchema,
        description: 'Verbo de entrada para ordenar una navegación web',
        handler: AssistantUca.prototype.handleNavigate,
      },
      {
        signal: SignalType.LISTEN,
        type: DataType.LISTEN_PAYLOAD,
        schema: assistantListenPayloadSchema,
        description: 'Verbo de entrada para activar la escucha del asistente',
        handler: AssistantUca.prototype.handleListen,
      },
      // Reacciones al LLM (cambio de estado por reaccionar a señales del LLM)
      {
        signal: SignalType.LLM_AVAILABILITY,
        type: DataType.STATUS,
        description: 'Reaccionar al estado de disponibilidad reportado por el LLM',
        handler: AssistantUca.prototype.handleLlmAvailability,
      },
      {
        signal: SignalType.LLM_PROGRESS,
        type: DataType.STATUS,
        description: 'Reaccionar al progreso de descarga reportado por el LLM',
        handler: AssistantUca.prototype.handleLlmProgress,
      },
      {
        signal: SignalType.LLM_INFER,
        type: DataType.THINK_PAYLOAD,
        description: 'Reaccionar al inicio de una inferencia pasando a estado thinking',
        handler: AssistantUca.prototype.handleLlmInfer,
      },
      {
        signal: SignalType.LLM_INFERRED,
        type: DataType.SPEAK_PAYLOAD,
        description: 'Reaccionar a la respuesta inferida del LLM transitando a speaking o waiting',
        handler: AssistantUca.prototype.handleLlmInferred,
      },
      {
        signal: SignalType.LLM_ERROR,
        type: DataType.ERROR_RESULT,
        description: 'Reaccionar a un fallo del LLM regresando a estado waiting',
        handler: AssistantUca.prototype.handleLlmError,
      },
    ],
    outputs: [
      {
        signal: SignalType.DOWNLOADED,
        type: DataType.DOWNLOADED_RESULT,
        schema: assistantStatusResultSchema,
        description: 'Notificación de que el asistente o modelo está descargado',
      },
      {
        signal: SignalType.READY,
        type: DataType.READY_RESULT,
        schema: assistantStatusResultSchema,
        description: 'Notificación de que el asistente está listo para interactuar',
      },
      {
        signal: SignalType.SPEAKING,
        type: DataType.SPEAKING_RESULT,
        schema: assistantSpeakResultSchema,
        description: 'Notificación de que el asistente está hablando activamente',
      },
      {
        signal: SignalType.SPOKEN,
        type: DataType.SPOKEN_RESULT,
        schema: assistantSpeakResultSchema,
        description: 'Notificación de que la locución ha finalizado',
      },
      {
        signal: SignalType.THINKING,
        type: DataType.THINKING_RESULT,
        schema: assistantThinkResultSchema,
        description: 'Notificación de que el asistente está pensando o esperando inferencia',
      },
      {
        signal: SignalType.THOUGHT,
        type: DataType.THOUGHT_RESULT,
        schema: assistantThinkResultSchema,
        description: 'Notificación de que el proceso de pensamiento ha concluido',
      },
      {
        signal: SignalType.WAITING,
        type: DataType.WAITING_RESULT,
        schema: assistantStatusResultSchema,
        description: 'Notificación de que el asistente está en reposo / espera',
      },
      {
        signal: SignalType.TYPING,
        type: DataType.TYPING_RESULT,
        schema: assistantTypeResultSchema,
        description: 'Notificación de que el asistente está escribiendo',
      },
      {
        signal: SignalType.TYPED,
        type: DataType.TYPED_RESULT,
        schema: assistantTypeResultSchema,
        description: 'Notificación de que la escritura ha finalizado',
      },
      {
        signal: SignalType.NAVIGATING,
        type: DataType.NAVIGATING_RESULT,
        schema: assistantNavigateResultSchema,
        description: 'Notificación de que el asistente está ejecutando navegación',
      },
      {
        signal: SignalType.NAVIGATED,
        type: DataType.NAVIGATED_RESULT,
        schema: assistantNavigateResultSchema,
        description: 'Notificación de que la navegación ha concluido',
      },
      {
        signal: SignalType.LISTENING,
        type: DataType.LISTENING_RESULT,
        schema: assistantListenResultSchema,
        description: 'Notificación de que el asistente está escuchando activamente',
      },
      {
        signal: SignalType.LISTENED,
        type: DataType.LISTENED_RESULT,
        schema: assistantListenResultSchema,
        description: 'Notificación de que la escucha ha concluido',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: assistantErrorSchema,
        description: 'Notificación de error en alguna operación del asistente',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Persistir estado del asistente en Session Storage',
      },
    ],
  };

  constructor(id: string = AssistantUca.__ID__) {
    super(id);
  }

  // --- Handlers de entrada (1 Handler = 1 Pulso vía updateDisposition) ---

  private handleDownload(signal: Signal): void {
    const payload = this.extractPayload<AssistantDownloadPayload>(signal.value);
    this.updateDisposition({
      status: 'downloaded',
    });
  }

  private handlePrepare(signal: Signal): void {
    const payload = this.extractPayload<AssistantPreparePayload>(signal.value);
    this.updateDisposition({
      status: 'ready',
    });
  }

  private handleSpeak(signal: Signal): void {
    const payload = this.extractPayload<AssistantSpeakPayload>(signal.value);
    this.updateDisposition({
      status: 'speaking',
      speechText: payload?.text,
    });
  }

  private handleThink(signal: Signal): void {
    const payload = this.extractPayload<AssistantThinkPayload>(signal.value);
    this.updateDisposition({
      status: 'thinking',
      thoughtPrompt: payload?.prompt,
    });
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

  private handleNavigate(signal: Signal): void {
    const payload = this.extractPayload<AssistantNavigatePayload>(signal.value);
    this.updateDisposition({
      status: 'navigating',
      navigationUrl: payload?.url,
      navigationTarget: payload?.target,
    });
  }

  private handleListen(signal: Signal): void {
    const payload = this.extractPayload<AssistantListenPayload>(signal.value);
    this.updateDisposition({
      status: 'listening',
      listenLanguage: payload?.language,
      listenContinuous: payload?.continuous,
    });
  }

  // --- Reacciones reactivas al LLM ---

  private handleLlmAvailability(signal: Signal): void {
    const payload = signal.value as { status?: string; supported?: boolean } | undefined;
    if (payload?.status === 'available') {
      this.updateDisposition({
        status: 'ready',
      });
    }
  }

  private handleLlmProgress(signal: Signal): void {
    const payload = signal.value as { percentage?: number } | undefined;
    if (typeof payload?.percentage === 'number' && payload.percentage >= 100) {
      this.updateDisposition({
        status: 'downloaded',
      });
    }
  }

  private handleLlmInfer(signal: Signal): void {
    const payload = signal.value as { prompt?: string } | undefined;
    this.updateDisposition({
      status: 'thinking',
      thoughtPrompt: payload?.prompt,
    });
  }

  private handleLlmInferred(signal: Signal): void {
    const payload = signal.value as { text?: string } | undefined;
    this.updateDisposition({
      thoughtResult: payload?.text,
    });
  }

  private handleLlmError(signal: Signal): void {
    const payload = signal.value as { operation?: string; message?: string } | undefined;
    this.updateDisposition({
      status: 'waiting',
      lastError: {
        operation: payload?.operation ?? 'llm',
        message: payload?.message ?? 'Error reportado por el LLM',
      },
    });
  }

  // --- Encadenamiento Causal Reactivo (1 Handler = 1 Pulso con decoradores) ---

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
      text: this.body?.typedText ?? '',
      status: 'typing',
    });
  }

  @onDispositionEqual('status', 'navigating')
  private onStatusNavigating(): void {
    this.pulse(SignalType.NAVIGATING, {
      url: this.body?.navigationUrl ?? '',
      target: this.body?.navigationTarget,
      status: 'navigating',
    });
  }

  @onDispositionEqual('status', 'listening')
  private onStatusListening(): void {
    this.pulse(SignalType.LISTENING, {
      status: 'listening',
      language: this.body?.listenLanguage,
    });
  }

  @onDispositionPresent<string>('thoughtResult')
  private onThoughtResultPresent(text: string): void {
    this.updateDisposition({
      status: 'speaking',
      speechText: text,
    });
  }

  @onDispositionAbsent('thoughtResult')
  private onThoughtResultAbsent(): void {
    this.updateDisposition({
      status: 'waiting',
    });
  }

  @onDispositionChanged<AssistantStatusValue>('status')
  private onStatusChanged(status: AssistantStatusValue): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.status',
      value: {
        status,
        timestamp: Date.now(),
      },
    });
  }
}

export default AssistantUca;

