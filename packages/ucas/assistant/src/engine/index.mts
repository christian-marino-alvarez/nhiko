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
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/engine';
import {
  LlmUca,
} from '@nhiko/uca-llm/engine';
import {
  SignalType as LlmSignalType,
  DataType as LlmDataType,
  LlmRoutingPolicy,
  LlmIntent,
} from '@nhiko/uca-llm/constants';
import type {
  LlmProgressResult,
  LlmStreamedResult,
  LlmResponseResult,
  LlmToolCall,
} from '@nhiko/uca-llm/types';
import {
  llmStreamedResultSchema,
} from '@nhiko/uca-llm/schema';
import { createAssistantStreamDemux } from '../json-stream-demux.mjs';
import {
  __ID__,
  SignalType,
  DataType,
  DEFAULT_LANGUAGE,
  DEFAULT_ASSISTANT_TEMPERATURE,
  DEFAULT_ASSISTANT_TOP_K,
  resolveSystemInstruction,
  resolveInitialPrompts,
  type AssistantStatusValue,
} from '../constants.mjs';
import { assistantResponseSchema } from '../schema.mjs';
import {
  assistantConfigurePayloadSchema,
  assistantCheckSuitabilityPayloadSchema,
  assistantSuitabilityResultSchema,
  assistantDownloadPayloadSchema,
  assistantPreparePayloadSchema,
  assistantSpeakPayloadSchema,
  assistantThinkPayloadSchema,
  assistantWaitPayloadSchema,
  assistantTypePayloadSchema,
  assistantNavigatePayloadSchema,
  assistantListenPayloadSchema,
  assistantAppendPayloadSchema,
  assistantProgressResultSchema,
  assistantAvailableResultSchema,
  assistantStreamResultSchema,
  assistantResponseResultSchema,
  assistantCallResultSchema,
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
  AssistantConfigurePayload,
  AssistantCheckSuitabilityPayload,
  AssistantSuitabilityResult,
  AssistantDownloadPayload,
  AssistantPreparePayload,
  AssistantSpeakPayload,
  AssistantThinkPayload,
  AssistantWaitPayload,
  AssistantTypePayload,
  AssistantNavigatePayload,
  AssistantListenPayload,
  AssistantAppendPayload,
  AssistantCallResult,
} from '../types.mjs';

/**
 * Assistant UCA (`@nhiko/uca-assistant`).
 * Administra el estado y las operaciones del asistente conversacional
 * con estados explícitos (downloaded, ready, speaking, thinking, waiting, typing, navigating)
 * gobernados por verbos de entrada y reacciones reactivas al LLM inervado.
 */
export class AssistantUca extends Uca<AssistantBody> {
  static readonly __ID__: string = __ID__;
  static readonly AIM: string =
    'Gestionar las acciones, habla, navegación y pensamiento del asistente cognitivo';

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
        status: 'waiting',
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
      SignalType.NAVIGATE,
      SignalType.LISTEN,
      SignalType.APPEND,
      LlmSignalType.STATUS,
      LlmSignalType.PROGRESS,
      LlmSignalType.RESPONSE,
      LlmSignalType.STREAMED,
      LlmSignalType.CALL,
      LlmSignalType.ERROR,
    ],
    inputs: [
      {
        signal: SignalType.CONFIGURE,
        type: DataType.CONFIGURE_PAYLOAD,
        schema: assistantConfigurePayloadSchema,
        description: 'Configurar política e intención del asistente para el LLM',
        handler: AssistantUca.prototype.handleConfigure,
      },
      {
        signal: SignalType.CHECK_SUITABILITY,
        type: DataType.CHECK_SUITABILITY_PAYLOAD,
        schema: assistantCheckSuitabilityPayloadSchema,
        description: 'Verificar la viabilidad y compatibilidad de hardware del sistema',
        handler: AssistantUca.prototype.handleCheckSuitability,
      },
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
      {
        signal: SignalType.APPEND,
        type: DataType.APPEND_PAYLOAD,
        schema: assistantAppendPayloadSchema,
        description: 'Añadir contexto previo a la sesión de LLM antes de inferir',
        handler: AssistantUca.prototype.handleAppend,
      },
      // Reacciones al LLM inervado
      {
        signal: LlmSignalType.STATUS,
        type: LlmDataType.STATUS_RESULT,
        description: 'Reaccionar al estado de disponibilidad reportado por el LLM',
        handler: AssistantUca.prototype.handleLlmStatus,
      },
      {
        signal: LlmSignalType.PROGRESS,
        type: LlmDataType.PROGRESS_RESULT,
        description: 'Reaccionar al progreso de descarga reportado por el LLM',
        handler: AssistantUca.prototype.handleLlmProgress,
      },
      {
        signal: LlmSignalType.RESPONSE,
        type: LlmDataType.RESPONSE_RESULT,
        description: 'Reaccionar a la respuesta final completa generada por el LLM',
        handler: AssistantUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.STREAMED,
        type: LlmDataType.STREAMED_RESULT,
        schema: llmStreamedResultSchema,
        description: 'Reaccionar al ReadableStream transformado emitido por el LLM',
        handler: (AssistantUca.prototype as any).handleLlmStreamed,
      },
      {
        signal: LlmSignalType.CALL,
        type: LlmDataType.CALL_RESULT,
        description: 'Reaccionar a una llamada de herramienta emitida o simulada por LLM',
        handler: AssistantUca.prototype.handleLlmCall,
      },
      {
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'Reaccionar a un fallo del LLM regresando a estado waiting',
        handler: AssistantUca.prototype.handleLlmError,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Reacción a la confirmación de sesión creada en LLM',
        handler: AssistantUca.prototype.handleLlmSessionCreated,
      },
    ],
    outputs: [
      {
        signal: SignalType.SUITABILITY,
        type: DataType.SUITABILITY_RESULT,
        schema: assistantSuitabilityResultSchema,
        description: 'Reporte de viabilidad y compatibilidad de hardware del sistema',
      },
      {
        signal: SignalType.PROGRESS,
        type: DataType.PROGRESS_RESULT,
        schema: assistantProgressResultSchema,
        description: 'Notificación de avance de preparación o descarga',
      },
      {
        signal: SignalType.AVAILABLE,
        type: DataType.AVAILABLE_RESULT,
        schema: assistantAvailableResultSchema,
        description: 'Notificación de disponibilidad del asistente y modelo',
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_RESULT,
        schema: assistantStreamResultSchema,
        description: 'Emisión continua del stream de texto para interfaces consumidoras',
      },
      {
        signal: SignalType.RESPONSE,
        type: DataType.RESPONSE_RESULT,
        schema: assistantResponseResultSchema,
        description: 'Respuesta estructurada final del asistente (speakText, status, call)',
      },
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
        signal: SignalType.CALL,
        type: DataType.CALL_RESULT,
        schema: assistantCallResultSchema,
        description: 'Llamada estructurada a herramienta detectada',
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
      {
        signal: LlmSignalType.STREAM,
        type: 'llm.stream.payload',
        description: 'Compartir ReadableStream de voz o disparar inferencia streaming en LLM',
      },
      {
        signal: LlmSignalType.CREATE_SESSION,
        type: LlmDataType.CREATE_SESSION_PAYLOAD,
        description: 'Solicitar creación explícita de sesión de LLM',
      },
    ],
  };

  constructor(id: string = AssistantUca.__ID__) {
    super(id);
  }

  // --- Handlers de entrada (1 Handler = 1 Pulso vía updateDisposition) ---

  private handleCheckSuitability(_signal: Signal): void {
    const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    const ramGb =
      typeof navigator !== 'undefined' && 'deviceMemory' in navigator
        ? Number((navigator as any).deviceMemory)
        : 8;
    const promptApiStatus: string =
      typeof (globalThis as any).LanguageModel?.availability === 'function' ||
      typeof (globalThis as any).ai?.languageModel?.availability === 'function'
        ? 'readily'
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
    });
  }

  private handleConfigure(signal: Signal): void {
    const payload = this.extractPayload<AssistantConfigurePayload>(signal.value);
    const effectiveLang = payload?.language ?? this.body?.listenLanguage;
    const systemInstruction =
      payload?.systemInstruction ?? resolveSystemInstruction(effectiveLang);
    // Pulso a LLM UCA resolviendo por intención y política (sin hardcodear driver ni provider)
    this.pulse(LlmSignalType.CONFIGURE, {
      policy: payload?.policy ?? LlmRoutingPolicy.LOCAL_ONLY,
      intent: payload?.intent ?? LlmIntent.FAST,
      systemInstruction,
      language: effectiveLang,
    });
  }

  private handleDownload(signal: Signal): void {
    const payload = this.extractPayload<AssistantDownloadPayload>(signal.value);
    this.pulse(LlmSignalType.DOWNLOAD, {
      model: payload?.model,
    });
  }

  private handlePrepare(signal: Signal): void {
    const payload = this.extractPayload<AssistantPreparePayload>(signal.value);
    const effectiveLang = payload?.language ?? this.body?.listenLanguage;
    const systemInstruction =
      payload?.systemInstruction ?? resolveSystemInstruction(effectiveLang);
    console.log('[AssistantUca] 🏗️ Preparando asistente: solicitando CREATE_SESSION a LLM...');
    this.pulse(LlmSignalType.CREATE_SESSION, {
      systemInstruction,
      language: effectiveLang,
    });
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    console.log('[AssistantUca] ✅ Sesión de LLM confirmada. Marcando asistente como READY.');
    this.updateDisposition({ status: 'ready' });
  }

  private handleSpeak(signal: Signal): void {
    const payload = this.extractPayload<AssistantSpeakPayload>(signal.value);
    this.updateDisposition({
      status: 'speaking',
      speechText: payload?.text,
    });
  }

  protected handleThink(signal: Signal): void {
    const payload = this.extractPayload<AssistantThinkPayload>(signal.value);
    const promptText = payload?.prompt ?? '';
    this.updateDisposition({
      status: 'thinking',
      thoughtPrompt: promptText,
    });
    // Disparar stream en LLM mediante un ReadableStream con chunk final (contrato de LlmUca.handleStream)
    const stream = new ReadableStream<{ isFinal: boolean; delta: string; accumulated?: string }>({
      start(controller) {
        controller.enqueue({
          isFinal: true,
          delta: promptText,
          accumulated: promptText,
        });
        controller.close();
      },
    });
    const effectiveLang = this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const systemInstruction =
      this.body?.systemInstruction ?? resolveSystemInstruction(effectiveLang);
    const initialPrompts =
      this.body?.initialPrompts ?? resolveInitialPrompts(effectiveLang);

    this.pulse(LlmSignalType.STREAM, {
      stream,
      intent: LlmIntent.CONVERSATIONAL,
      systemInstruction,
      initialPrompts,
      language: effectiveLang,
      temperature: DEFAULT_ASSISTANT_TEMPERATURE,
      topK: DEFAULT_ASSISTANT_TOP_K,
      responseConstraint: assistantResponseSchema.shape,
      omitResponseConstraintInput: true,
    });
  }

  private handleAppend(signal: Signal): void {
    const payload = this.extractPayload<AssistantAppendPayload>(signal.value);
    if (!payload?.content) return;
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue({ isFinal: false, delta: payload.content });
        controller.close();
      },
    });
    this.pulse(LlmSignalType.STREAM, { stream });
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

  // --- Reacciones al LLM inervado ---

  private handleLlmStatus(signal: Signal): void {
    const payload = signal.value as { status?: string; suitability?: { isLocalFeasible?: boolean } } | undefined;
    const isReady = payload?.status === 'ready';
    const isAvailable = payload?.status === 'available' || isReady;

    this.pulse(SignalType.AVAILABLE, {
      available: isAvailable,
      status: payload?.status ?? 'unknown',
      isLocalFeasible: payload?.suitability?.isLocalFeasible,
    });
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.available',
      value: {
        available: isAvailable,
        status: payload?.status ?? 'unknown',
        isLocalFeasible: payload?.suitability?.isLocalFeasible,
      },
    });

    if (isReady) {
      this.updateDisposition({ status: 'ready' });
    }
  }

  private handleLlmProgress(signal: Signal): void {
    const payload = this.extractPayload<LlmProgressResult>(signal.value);
    const percentage = payload?.percentage ?? 0;
    this.pulse(SignalType.PROGRESS, {
      percentage,
      loaded: payload?.loaded,
      total: payload?.total,
    });
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.progress',
      value: {
        percentage,
        loaded: payload?.loaded,
        total: payload?.total,
      },
    });
    if (percentage >= 100) {
      this.updateDisposition({ status: 'downloaded' });
    }
  }

  private lastStreamSyncTime = 0;
  private pendingStreamSyncTimer: any = null;

  private syncStreamToStorage(chunk: string, accumulated: string, done: boolean): void {
    const now = Date.now();
    const THROTTLE_MS = 80;

    const emitToStorage = () => {
      if (this.pendingStreamSyncTimer) {
        clearTimeout(this.pendingStreamSyncTimer);
        this.pendingStreamSyncTimer = null;
      }
      this.lastStreamSyncTime = Date.now();
      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.stream',
        value: {
          chunk,
          accumulated,
          done,
        },
      });
    };

    if (done) {
      emitToStorage();
    } else if (now - this.lastStreamSyncTime >= THROTTLE_MS) {
      emitToStorage();
    } else if (!this.pendingStreamSyncTimer) {
      this.pendingStreamSyncTimer = setTimeout(() => {
        emitToStorage();
      }, THROTTLE_MS - (now - this.lastStreamSyncTime));
    }
  }

  protected handleLlmStreamed(signal: Signal): void {
    const payload = this.extractPayload<LlmStreamedResult>(signal.value);
    const stream = payload?.stream;
    if (!stream) return;

    const { speechStream, chatStream, actionsPromise } = createAssistantStreamDemux(stream);

    // 1. Consumir speechStream para registrar speechText
    let spokenAccumulated = '';
    void (async () => {
      try {
        const speechReader = speechStream.getReader();
        while (true) {
          const { done, value } = await speechReader.read();
          if (done) break;
          spokenAccumulated += String(value ?? '');
        }
      } catch {
        // Ignorar
      }
    })();

    // 2. Consumir chatStream para sincronizar tokens hacia Session Storage para UI / PiP
    void (async () => {
      let accumulated = '';
      try {
        const reader = chatStream.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = String(value ?? '');
          accumulated += chunk;

          // Emisión local inmediata en el bus
          this.pulse(SignalType.STREAM, {
            chunk,
            accumulated,
            done: false,
          });

          // Throttling de sincronización a Session Storage para no saturar IPC
          this.syncStreamToStorage(chunk, accumulated, false);
        }

        this.pulse(SignalType.STREAM, {
          chunk: '',
          accumulated,
          done: true,
        });
        this.syncStreamToStorage('', accumulated, true);

        const isSpeaking = this.body?.status === 'speaking' || (this as any).isVoiceStreaming;
        this.updateDisposition({
          status: isSpeaking ? 'speaking' : 'ready',
          speechText: spokenAccumulated || accumulated,
        });
      } catch (err) {
        console.warn('[AssistantUca] Error consumiendo stream transformado de LLM:', err);
      }
    })();

    // 3. Monitorear resolución de actions para despachar herramientas
    void actionsPromise.then((actions) => {
      if (actions.length === 0) return;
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

  private handleLlmResponse(signal: Signal): void {
    const payload = this.extractPayload<LlmResponseResult>(signal.value);
    const text = payload?.text ?? '';

    this.updateDisposition({
      status: 'speaking',
      speechText: text,
      thoughtResult: text,
    });

    this.pulse(SignalType.RESPONSE, {
      speakText: text,
      status: 'speaking',
    });
  }

  private handleLlmCall(signal: Signal): void {
    const payload = this.extractPayload<LlmToolCall>(signal.value);
    if (!payload) return;

    const callResult: AssistantCallResult = {
      callId: payload.callId,
      tool: payload.tool,
      arguments: payload.arguments,
      supported: payload.supported ?? true,
      rawCallText: payload.rawCallText,
    };

    this.pulse(SignalType.CALL, callResult);

    this.pulse(SignalType.RESPONSE, {
      speakText: this.body?.speechText ?? '',
      status: this.body?.status ?? 'ready',
      call: callResult,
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
    this.pulse(SignalType.ERROR, {
      operation: payload?.operation ?? 'llm',
      message: payload?.message ?? 'Error reportado por el LLM',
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
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.ready',
      value: {
        status: 'ready',
        timestamp: Date.now(),
      },
    });
  }

  @onDispositionPresent<AssistantSuitabilityResult>('suitability')
  private onSuitabilityPresent(suitability: AssistantSuitabilityResult): void {
    this.pulse(SignalType.SUITABILITY, suitability);
  }

  @onDispositionChanged<AssistantSuitabilityResult>('suitability')
  private onSuitabilityChanged(suitability: AssistantSuitabilityResult): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.suitability',
      value: suitability,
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
