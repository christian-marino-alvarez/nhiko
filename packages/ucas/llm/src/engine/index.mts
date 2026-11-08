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
  StreamTransformer,
  SignalType as StreamTransformerSignalType,
  DataType as StreamTransformerDataType,
} from '@nhiko/capability-stream-transformer/engine';
import type {
  StreamTransformerChunkResult,
  StreamTransformerCompleteResult,
} from '@nhiko/capability-stream-transformer/types';
import {
  PromptApiUca,
} from '@nhiko/uca-prompt-api/engine';
import {
  SignalType as PromptApiSignalType,
  DataType as PromptApiDataType,
} from '@nhiko/uca-prompt-api/constants';
import type {
  PromptApiAvailabilityResult,
  PromptApiProgressResult,
  PromptApiInferredResult,
  PromptApiStreamChunkResult,
  PromptApiErrorResult,
} from '@nhiko/uca-prompt-api/types';
import {
  __ID__,
  SignalType,
  DataType,
  LlmStatus,
  LlmProvider,
  LlmDriver,
  LlmRoutingPolicy,
  LlmIntent,
  LlmSuitabilityScore,
  LlmRecommendation,
  type LlmStatusValue,
  type LlmDriverValue,
  type LlmProviderValue,
  type LlmRoutingPolicyValue,
  type LlmIntentValue,
  type LlmSuitabilityScoreValue,
  type LlmRecommendationValue,
} from '../constants.mjs';
import {
  llmConfigurePayloadSchema,
  llmAvailablePayloadSchema,
  llmDownloadPayloadSchema,
  llmInferPayloadSchema,
  llmStreamPayloadSchema,
  llmAppendPayloadSchema,
  llmToolResultPayloadSchema,
  llmCancelPayloadSchema,
  llmClearPayloadSchema,
  llmDestroyPayloadSchema,
  llmStatusResultSchema,
  llmProgressResultSchema,
  llmResponseResultSchema,
  llmStreamResultSchema,
  llmToolCallResultSchema,
  llmTokensResultSchema,
  llmErrorResultSchema,
} from '../schema.mjs';
import type {
  LlmBody,
  LlmConfigurePayload,
  LlmAvailablePayload,
  LlmDownloadPayload,
  LlmInferPayload,
  LlmStreamPayload,
  LlmAppendPayload,
  LlmToolResultPayload,
  LlmToolCall,
  LlmTokenUsage,
  LlmErrorDetail,
  LlmSuitability,
} from '../types.mjs';

/**
 * LLM UCA (`@nhiko/uca-llm`).
 * Orquesta de forma unificada modelos locales (Prompt API, WASM/WebLLM) y remotos (Gemini, GPT, Claude).
 * Separa salidas para texto final (response), streaming (stream) y function calling (call).
 */
export class LlmUca extends Uca<LlmBody> {
  static readonly __ID__: string = __ID__;
  static readonly AIM: string =
    'Orquestar modelos de lenguaje locales y remotos con streaming, tooling desacoplado y mutación atómica';

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(StreamTransformer, { source: `${this.id}:${StreamTransformer.__ID__}` }),
      this.addToCatalog(PromptApiUca, { source: `${this.id}:${PromptApiUca.__ID__}` }),
    ];
  }

  static override disposition: Disposition<LlmBody> = {
    aim: {
      description: LlmUca.AIM,
      body: {
        status: LlmStatus.NOT_AVAILABLE,
        provider: LlmProvider.LOCAL,
        driver: LlmDriver.PROMPT_API,
        policy: LlmRoutingPolicy.AUTO,
      },
    },
    reactTo: [
      SignalType.CONFIGURE,
      SignalType.AVAILABLE,
      SignalType.DOWNLOAD,
      SignalType.INFER,
      SignalType.STREAM,
      SignalType.APPEND,
      SignalType.TOOL_RESULT,
      SignalType.CANCEL,
      SignalType.CLEAR,
      SignalType.DESTROY,
      PromptApiSignalType.AVAILABILITY,
      PromptApiSignalType.PROGRESS,
      PromptApiSignalType.INFERRED,
      PromptApiSignalType.STREAM_CHUNK,
      PromptApiSignalType.ERROR,
      StreamTransformerSignalType.CHUNK,
      StreamTransformerSignalType.COMPLETE,
    ],
    inputs: [
      {
        signal: SignalType.CONFIGURE,
        type: DataType.CONFIGURE_PAYLOAD,
        schema: llmConfigurePayloadSchema,
        description: 'Configurar dinámicamente proveedor, driver, modelo y credenciales',
        handler: LlmUca.prototype.handleConfigure,
      },
      {
        signal: SignalType.AVAILABLE,
        type: DataType.AVAILABLE_PAYLOAD,
        schema: llmAvailablePayloadSchema,
        description: 'Consultar disponibilidad del entorno o driver LLM',
        handler: LlmUca.prototype.handleAvailable,
      },
      {
        signal: SignalType.DOWNLOAD,
        type: DataType.DOWNLOAD_PAYLOAD,
        schema: llmDownloadPayloadSchema,
        description: 'Descargar o calentar el modelo (local progresivo, remoto 100% inmediato)',
        handler: LlmUca.prototype.handleDownload,
      },
      {
        signal: SignalType.INFER,
        type: DataType.INFER_PAYLOAD,
        schema: llmInferPayloadSchema,
        description: 'Inferencia puntual con respuesta única o tool call',
        handler: LlmUca.prototype.handleInfer,
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_PAYLOAD,
        schema: llmStreamPayloadSchema,
        description: 'Inferencia reactiva continua con emisión de stream por chunks',
        handler: LlmUca.prototype.handleStream,
      },
      {
        signal: SignalType.APPEND,
        type: DataType.APPEND_PAYLOAD,
        schema: llmAppendPayloadSchema,
        description: 'Inyectar contexto o mensajes a la sesión activa sin esperar inferencia inmediata',
        handler: LlmUca.prototype.handleAppend,
      },
      {
        signal: SignalType.TOOL_RESULT,
        type: DataType.TOOL_RESULT_PAYLOAD,
        schema: llmToolResultPayloadSchema,
        description: 'Devolver el resultado de una herramienta ejecutada para continuar la inferencia',
        handler: LlmUca.prototype.handleToolResult,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        schema: llmCancelPayloadSchema,
        description: 'Cancelar inferencia o stream en curso',
        handler: LlmUca.prototype.handleCancel,
      },
      {
        signal: SignalType.CLEAR,
        type: DataType.CLEAR_PAYLOAD,
        schema: llmClearPayloadSchema,
        description: 'Limpiar historial de conversación preservando la instancia',
        handler: LlmUca.prototype.handleClear,
      },
      {
        signal: SignalType.DESTROY,
        type: DataType.DESTROY_PAYLOAD,
        schema: llmDestroyPayloadSchema,
        description: 'Destruir la sesión y liberar recursos de memoria/GPU',
        handler: LlmUca.prototype.handleDestroy,
      },
      // Reacciones reactivas a Prompt API
      {
        signal: PromptApiSignalType.AVAILABILITY,
        type: PromptApiDataType.AVAILABILITY_RESULT,
        description: 'Reacción a la disponibilidad de Prompt API',
        handler: LlmUca.prototype.handlePromptApiAvailability,
      },
      {
        signal: PromptApiSignalType.PROGRESS,
        type: PromptApiDataType.PROGRESS_RESULT,
        description: 'Reacción al progreso de descarga de Prompt API',
        handler: LlmUca.prototype.handlePromptApiProgress,
      },
      {
        signal: PromptApiSignalType.INFERRED,
        type: PromptApiDataType.INFERRED_RESULT,
        description: 'Reacción a la respuesta inferida de Prompt API',
        handler: LlmUca.prototype.handlePromptApiInferred,
      },
      {
        signal: PromptApiSignalType.STREAM_CHUNK,
        type: PromptApiDataType.STREAM_CHUNK_RESULT,
        description: 'Reacción a los chunks de stream de Prompt API',
        handler: LlmUca.prototype.handlePromptApiStreamChunk,
      },
      {
        signal: PromptApiSignalType.ERROR,
        type: PromptApiDataType.ERROR_RESULT,
        description: 'Reacción a errores de Prompt API',
        handler: LlmUca.prototype.handlePromptApiError,
      },
      // Reacciones reactivas a StreamTransformer
      {
        signal: StreamTransformerSignalType.CHUNK,
        type: StreamTransformerDataType.CHUNK_RESULT,
        description: 'Reacción a chunks procesados por StreamTransformer',
        handler: LlmUca.prototype.handleStreamTransformerChunk,
      },
      {
        signal: StreamTransformerSignalType.COMPLETE,
        type: StreamTransformerDataType.COMPLETE_RESULT,
        description: 'Reacción al stream completado por StreamTransformer',
        handler: LlmUca.prototype.handleStreamTransformerComplete,
      },
    ],
    outputs: [
      {
        signal: SignalType.STATUS,
        type: DataType.STATUS_RESULT,
        schema: llmStatusResultSchema,
        description: 'Notificación del estado actual de la máquina FSM',
      },
      {
        signal: SignalType.PROGRESS,
        type: DataType.PROGRESS_RESULT,
        schema: llmProgressResultSchema,
        description: 'Progreso de descarga del modelo',
      },
      {
        signal: SignalType.RESPONSE,
        type: DataType.RESPONSE_RESULT,
        schema: llmResponseResultSchema,
        description: 'Texto completo de la respuesta de texto generada',
      },
      {
        signal: SignalType.STREAM_CHUNK,
        type: DataType.STREAM_RESULT,
        schema: llmStreamResultSchema,
        description: 'Chunk incremental de texto en stream',
      },
      {
        signal: SignalType.CALL,
        type: DataType.CALL_RESULT,
        schema: llmToolCallResultSchema,
        description: 'Solicitud estructurada de invocación de herramienta para dispatching con decoradores',
      },
      {
        signal: SignalType.TOKENS,
        type: DataType.TOKENS_RESULT,
        schema: llmTokensResultSchema,
        description: 'Reporte de tokens consumidos y contexto restante',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: llmErrorResultSchema,
        description: 'Notificación de error',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Persistir estado del LLM en Session Storage',
      },
    ],
  };

  constructor(id: string = LlmUca.__ID__) {
    super(id);
  }

  // --- Métodos de Enrutamiento e Idoneidad de Hardware ---

  private assessHardwareSuitability(): LlmSuitability {
    const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    const ramGb =
      typeof navigator !== 'undefined' && 'deviceMemory' in navigator
        ? Number((navigator as any).deviceMemory)
        : 8;
    const promptApiStatus =
      typeof (globalThis as any).LanguageModel?.availability === 'function' ||
      typeof (globalThis as any).ai?.languageModel?.availability === 'function'
        ? 'readily'
        : 'after-download';
    const freeStorageMb = 10240; // 10 GB estimados por defecto

    const isLocalFeasible = ramGb >= 8 || hasWebGpu;
    let score: LlmSuitabilityScoreValue = LlmSuitabilityScore.ADEQUATE;
    let recommendation: LlmRecommendationValue = LlmRecommendation.PROMPT_API;

    if (ramGb >= 16 && hasWebGpu) {
      score = LlmSuitabilityScore.IDEAL;
      recommendation = LlmRecommendation.PROMPT_API;
    } else if (ramGb >= 8) {
      score = LlmSuitabilityScore.ADEQUATE;
      recommendation = LlmRecommendation.PROMPT_API;
    } else if (hasWebGpu) {
      score = LlmSuitabilityScore.ADEQUATE;
      recommendation = LlmRecommendation.WASM_COMPACT;
    } else {
      score = LlmSuitabilityScore.INSUFFICIENT;
      recommendation = LlmRecommendation.REMOTE_FALLBACK;
    }

    return {
      score,
      isLocalFeasible,
      promptApiStatus,
      hasWebGpu,
      ramGb,
      freeStorageMb,
      recommendation,
    };
  }

  private resolveRouting(
    intent?: LlmIntentValue,
    hasTools?: boolean,
  ): { driver: LlmDriverValue; provider: LlmProviderValue } {
    const policy = this.body?.policy ?? LlmRoutingPolicy.AUTO;
    const requestedIntent = intent ?? LlmIntent.AUTO;

    // 1. Si la política es LOCAL_ONLY o la intención es PRIVATE -> solo motores locales
    if (policy === LlmRoutingPolicy.LOCAL_ONLY || requestedIntent === LlmIntent.PRIVATE) {
      if (requestedIntent === LlmIntent.TOOLING || hasTools) {
        return { driver: LlmDriver.WASM, provider: LlmProvider.LOCAL };
      }
      return { driver: LlmDriver.PROMPT_API, provider: LlmProvider.LOCAL };
    }

    // 2. Si la política es REMOTE_ONLY -> solo motores remotos
    if (policy === LlmRoutingPolicy.REMOTE_ONLY) {
      if (
        requestedIntent === LlmIntent.REASONING ||
        requestedIntent === LlmIntent.TOOLING ||
        hasTools
      ) {
        return { driver: LlmDriver.CLAUDE, provider: LlmProvider.REMOTE };
      }
      return { driver: LlmDriver.GEMINI, provider: LlmProvider.REMOTE };
    }

    // 3. Modos LOCAL_FIRST y AUTO
    if (
      requestedIntent === LlmIntent.FAST ||
      requestedIntent === LlmIntent.CONVERSATIONAL
    ) {
      return { driver: LlmDriver.PROMPT_API, provider: LlmProvider.LOCAL };
    }
    if (requestedIntent === LlmIntent.TOOLING || hasTools) {
      return { driver: LlmDriver.CLAUDE, provider: LlmProvider.REMOTE };
    }
    if (requestedIntent === LlmIntent.REASONING) {
      return { driver: LlmDriver.CLAUDE, provider: LlmProvider.REMOTE };
    }

    // Default AUTO
    return {
      driver: this.body?.driver ?? LlmDriver.PROMPT_API,
      provider: this.body?.provider ?? LlmProvider.LOCAL,
    };
  }

  // --- Handlers de entrada (1 Handler = 1 Pulso vía updateDisposition atómico) ---

  private handleConfigure(signal: Signal): void {
    const payload = this.extractPayload<LlmConfigurePayload>(signal.value);
    const provider = payload?.provider ?? this.body?.provider ?? LlmProvider.LOCAL;
    const driver = payload?.driver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
    const policy = payload?.policy ?? this.body?.policy ?? LlmRoutingPolicy.AUTO;
    this.updateDisposition({
      provider,
      driver,
      policy,
      model: payload?.model ?? this.body?.model,
      apiKey: payload?.apiKey ?? this.body?.apiKey,
      endpoint: payload?.endpoint ?? this.body?.endpoint,
      systemInstruction: payload?.systemInstruction ?? this.body?.systemInstruction,
      status: LlmStatus.AVAILABLE,
    });
  }

  private handleAvailable(signal: Signal): void {
    const payload = this.extractPayload<LlmAvailablePayload>(signal.value);
    const suitability = this.assessHardwareSuitability();
    this.updateDisposition({
      driver: payload?.driver ?? this.body?.driver ?? LlmDriver.PROMPT_API,
      suitability,
      status: LlmStatus.AVAILABLE,
    });
  }

  private handleDownload(signal: Signal): void {
    const isRemote = this.body?.provider === LlmProvider.REMOTE;
    const isReadily = this.body?.suitability?.promptApiStatus === 'readily';
    const isAlreadyDownloaded = isRemote || isReadily;
    this.updateDisposition({
      downloadProgress: isAlreadyDownloaded ? 100 : 0,
      downloadLoaded: isAlreadyDownloaded ? 100 : 0,
      downloadTotal: 100,
      status: isRemote ? LlmStatus.READY : LlmStatus.DOWNLOADING,
    });
  }

  private handleInfer(signal: Signal): void {
    const payload = this.extractPayload<LlmInferPayload>(signal.value);
    const { driver, provider } = this.resolveRouting(
      payload?.intent,
      Boolean(payload?.tools?.length),
    );
    this.updateDisposition({
      lastPrompt: payload?.prompt,
      resolvedDriver: driver,
      resolvedProvider: provider,
      status: LlmStatus.INFERRING,
    });
  }

  private handleStream(signal: Signal): void {
    const payload = this.extractPayload<LlmStreamPayload>(signal.value);
    const { driver, provider } = this.resolveRouting(
      payload?.intent,
      Boolean(payload?.tools?.length),
    );
    this.updateDisposition({
      lastPrompt: payload?.prompt,
      resolvedDriver: driver,
      resolvedProvider: provider,
      activeStreamAccumulated: '',
      status: LlmStatus.STREAMING,
    });
  }

  private handleAppend(signal: Signal): void {
    const payload = this.extractPayload<LlmAppendPayload>(signal.value);
    this.updateDisposition({
      lastPrompt: payload?.content,
    });
  }

  private handleToolResult(signal: Signal): void {
    const payload = this.extractPayload<LlmToolResultPayload>(signal.value);
    this.updateDisposition({
      activeToolCall: undefined,
      status: LlmStatus.INFERRING,
    });
  }

  private handleCancel(signal: Signal): void {
    this.updateDisposition({
      activeToolCall: undefined,
      status: LlmStatus.READY,
    });
  }

  private handleClear(signal: Signal): void {
    this.updateDisposition({
      lastPrompt: undefined,
      lastResponse: undefined,
      activeStreamAccumulated: undefined,
      activeToolCall: undefined,
      status: LlmStatus.READY,
    });
  }

  private handleDestroy(signal: Signal): void {
    this.updateDisposition({
      lastPrompt: undefined,
      lastResponse: undefined,
      activeStreamAccumulated: undefined,
      activeToolCall: undefined,
      status: LlmStatus.NOT_AVAILABLE,
    });
  }

  // --- Reacciones a Prompt API UCA ---

  private handlePromptApiAvailability(signal: Signal): void {
    const payload = this.extractPayload<PromptApiAvailabilityResult>(signal.value);
    const isAvailable = payload?.availability === 'readily' || payload?.availability === 'after-download';
    this.updateDisposition({
      status: isAvailable ? (payload?.availability === 'readily' ? LlmStatus.READY : LlmStatus.AVAILABLE) : LlmStatus.NOT_AVAILABLE,
    });
  }

  private handlePromptApiProgress(signal: Signal): void {
    const payload = this.extractPayload<PromptApiProgressResult>(signal.value);
    this.updateDisposition({
      downloadProgress: payload?.percentage ?? 0,
      downloadLoaded: payload?.loaded,
      downloadTotal: payload?.total,
      status: (payload?.percentage ?? 0) >= 100 ? LlmStatus.READY : LlmStatus.DOWNLOADING,
    });
  }

  private handlePromptApiInferred(signal: Signal): void {
    const payload = this.extractPayload<PromptApiInferredResult>(signal.value);
    this.updateDisposition({
      lastResponse: payload?.text ?? '',
      status: LlmStatus.READY,
    });
  }

  private handlePromptApiStreamChunk(signal: Signal): void {
    const payload = this.extractPayload<PromptApiStreamChunkResult>(signal.value);
    // Delegar chunk al StreamTransformer inervado
    this.pulse(StreamTransformerSignalType.TRANSFORM, {
      chunk: payload?.chunk ?? '',
      accumulated: payload?.accumulated ?? '',
      done: Boolean(payload?.done),
      streamId: payload?.requestId,
      expectToolCall: true,
    });
  }

  // --- Reacciones a StreamTransformer Capability ---

  private handleStreamTransformerChunk(signal: Signal): void {
    const payload = this.extractPayload<StreamTransformerChunkResult>(signal.value);
    if (!payload) return;

    if (payload.detectedToolCall) {
      this.updateDisposition({
        activeToolCall: {
          callId: payload.streamId ?? 'call-fallback',
          tool: payload.detectedToolCall.tool,
          arguments: payload.detectedToolCall.arguments,
          supported: payload.detectedToolCall.supported,
          rawCallText: payload.detectedToolCall.rawCallText,
        },
        activeStreamAccumulated: payload.accumulatedText,
        status: payload.isDone ? LlmStatus.READY : LlmStatus.STREAMING,
      });
    } else {
      this.updateDisposition({
        activeStreamAccumulated: payload.accumulatedText,
        status: payload.isDone ? LlmStatus.READY : LlmStatus.STREAMING,
      });
    }
  }

  private handleStreamTransformerComplete(signal: Signal): void {
    const payload = this.extractPayload<StreamTransformerCompleteResult>(signal.value);
    if (!payload) return;

    if (payload.detectedToolCall) {
      this.updateDisposition({
        lastResponse: payload.accumulatedText,
        activeToolCall: {
          callId: payload.streamId ?? 'call-fallback',
          tool: payload.detectedToolCall.tool,
          arguments: payload.detectedToolCall.arguments,
          supported: payload.detectedToolCall.supported,
          rawCallText: payload.detectedToolCall.rawCallText,
        },
        status: LlmStatus.READY,
      });
    } else {
      this.updateDisposition({
        lastResponse: payload.accumulatedText,
        status: LlmStatus.READY,
      });
    }
  }

  private handlePromptApiError(signal: Signal): void {
    const payload = this.extractPayload<PromptApiErrorResult>(signal.value);
    this.updateDisposition({
      lastError: {
        operation: payload?.operation ?? 'prompt-api',
        message: payload?.message ?? 'Unknown Prompt API error',
        code: payload?.code ?? 'PROMPT_API_ERROR',
      },
      status: LlmStatus.ERROR,
    });
  }

  // --- Encadenamiento Causal Reactivo (1 Handler = 1 Pulso con decoradores) ---

  @onDispositionEqual('status', 'available')
  private onStatusAvailable(): void {
    this.pulse(SignalType.STATUS, {
      status: LlmStatus.AVAILABLE,
      driver: this.body?.driver ?? LlmDriver.PROMPT_API,
      provider: this.body?.provider ?? LlmProvider.LOCAL,
      policy: this.body?.policy ?? LlmRoutingPolicy.AUTO,
      suitability: this.body?.suitability,
      resolvedDriver: this.body?.resolvedDriver,
      resolvedProvider: this.body?.resolvedProvider,
      timestamp: Date.now(),
    });
  }

  @onDispositionEqual('status', 'ready')
  private onStatusReady(): void {
    this.pulse(SignalType.STATUS, {
      status: LlmStatus.READY,
      driver: this.body?.driver ?? LlmDriver.PROMPT_API,
      provider: this.body?.provider ?? LlmProvider.LOCAL,
      policy: this.body?.policy ?? LlmRoutingPolicy.AUTO,
      suitability: this.body?.suitability,
      resolvedDriver: this.body?.resolvedDriver,
      resolvedProvider: this.body?.resolvedProvider,
      timestamp: Date.now(),
    });
  }

  @onDispositionEqual('status', 'not-available')
  private onStatusNotAvailable(): void {
    this.pulse(SignalType.STATUS, {
      status: LlmStatus.NOT_AVAILABLE,
      driver: this.body?.driver ?? LlmDriver.PROMPT_API,
      provider: this.body?.provider ?? LlmProvider.LOCAL,
      policy: this.body?.policy ?? LlmRoutingPolicy.AUTO,
      suitability: this.body?.suitability,
      resolvedDriver: this.body?.resolvedDriver,
      resolvedProvider: this.body?.resolvedProvider,
      timestamp: Date.now(),
    });
  }

  @onDispositionEqual('status', 'downloading')
  private onStatusDownloading(): void {
    this.pulse(PromptApiSignalType.DOWNLOAD, {});
  }

  @onDispositionPresent<number>('downloadProgress')
  private onDownloadProgress(percentage: number): void {
    this.pulse(SignalType.PROGRESS, {
      percentage,
      loaded: this.body?.downloadLoaded ?? percentage,
      total: this.body?.downloadTotal ?? 100,
    });
  }

  @onDispositionPresent<string>('lastResponse')
  private onLastResponse(text: string): void {
    this.pulse(SignalType.RESPONSE, {
      text,
      status: 'complete',
      usage: this.body?.tokenUsage,
    });
  }

  @onDispositionPresent<string>('activeStreamAccumulated')
  private onActiveStreamAccumulated(accumulated: string): void {
    this.pulse(SignalType.STREAM_CHUNK, {
      chunk: accumulated,
      accumulated,
      done: this.body?.status === LlmStatus.READY,
    });
  }

  @onDispositionPresent<LlmToolCall>('activeToolCall')
  private onActiveToolCall(call: LlmToolCall): void {
    this.pulse(SignalType.CALL, {
      callId: call.callId,
      tool: call.tool,
      arguments: call.arguments,
      supported: call.supported ?? true,
      rawCallText: call.rawCallText,
    });
  }

  @onDispositionPresent<LlmTokenUsage>('tokenUsage')
  private onTokenUsage(usage: LlmTokenUsage): void {
    this.pulse(SignalType.TOKENS, {
      usage,
    });
  }

  @onDispositionPresent<LlmErrorDetail>('lastError')
  private onLastError(error: LlmErrorDetail): void {
    this.pulse(SignalType.ERROR, {
      operation: error.operation,
      message: error.message,
      code: error.code,
    });
  }

  @onDispositionChanged<LlmStatusValue>('status')
  private onStatusChanged(status: LlmStatusValue): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'llm.status',
      value: {
        status,
        driver: this.body?.driver,
        provider: this.body?.provider,
        timestamp: Date.now(),
      },
    });
  }
}

export default LlmUca;

