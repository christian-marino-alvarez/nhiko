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
  StreamTransformerTransformedResult,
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
  PromptApiStreamedResult,
  PromptApiSessionCreatedResult,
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
  llmCreateSessionPayloadSchema,
  llmInferPayloadSchema,
  llmStreamPayloadSchema,
  llmToolResultPayloadSchema,
  llmCancelPayloadSchema,
  llmClearPayloadSchema,
  llmDestroyPayloadSchema,
  llmStatusResultSchema,
  llmProgressResultSchema,
  llmSessionCreatedResultSchema,
  llmResponseResultSchema,
  llmStreamResultSchema,
  llmStreamedResultSchema,
  llmToolCallResultSchema,
  llmTokensResultSchema,
  llmErrorResultSchema,
} from '../schema.mjs';
import type {
  LlmBody,
  LlmConfigurePayload,
  LlmAvailablePayload,
  LlmDownloadPayload,
  LlmCreateSessionPayload,
  LlmSessionCreatedResult,
  LlmInferPayload,
  LlmStreamPayload,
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
      SignalType.TOOL_RESULT,
      SignalType.CANCEL,
      SignalType.CLEAR,
      SignalType.DESTROY,
      PromptApiSignalType.AVAILABILITY,
      PromptApiSignalType.PROGRESS,
      PromptApiSignalType.INFERRED,
      PromptApiSignalType.SESSION_CREATED,
      PromptApiSignalType.STREAMED,
      PromptApiSignalType.ERROR,
      StreamTransformerSignalType.TRANSFORMED,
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
        signal: SignalType.CREATE_SESSION,
        type: DataType.CREATE_SESSION_PAYLOAD,
        schema: llmCreateSessionPayloadSchema,
        description: 'Crear explícitamente la sesión del modelo de lenguaje',
        handler: LlmUca.prototype.handleCreateSession,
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
        signal: PromptApiSignalType.SESSION_CREATED,
        type: PromptApiDataType.SESSION_CREATED_RESULT,
        description: 'Reacción a la confirmación de sesión creada en Prompt API',
        handler: LlmUca.prototype.handlePromptApiSessionCreated,
      },
      {
        signal: PromptApiSignalType.STREAMED,
        type: PromptApiDataType.STREAMED_RESULT,
        description: 'Reacción al ReadableStream entregado por Prompt API',
        handler: LlmUca.prototype.handlePromptApiStreamed,
      },
      {
        signal: PromptApiSignalType.ERROR,
        type: PromptApiDataType.ERROR_RESULT,
        description: 'Reacción a errores de Prompt API',
        handler: LlmUca.prototype.handlePromptApiError,
      },
      // Reacciones reactivas a StreamTransformer
      {
        signal: StreamTransformerSignalType.TRANSFORMED,
        type: StreamTransformerDataType.TRANSFORMED_RESULT,
        description: 'Reacción al stream transformado por StreamTransformer',
        handler: LlmUca.prototype.handleStreamTransformerTransformed,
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
        signal: SignalType.SESSION_CREATED,
        type: DataType.SESSION_CREATED_RESULT,
        schema: llmSessionCreatedResultSchema,
        description: 'Notificación de sesión creada y lista en el modelo de lenguaje',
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
        signal: SignalType.STREAMED,
        type: DataType.STREAMED_RESULT,
        schema: llmStreamedResultSchema,
        description: 'ReadableStream continuo entregado a AssistantUca',
      },
      {
        signal: StreamTransformerSignalType.TRANSFORM,
        type: StreamTransformerDataType.TRANSFORM_PAYLOAD,
        description: 'Canalizar stream hacia StreamTransformer',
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
      {
        signal: PromptApiSignalType.STREAM,
        type: PromptApiDataType.STREAM_PAYLOAD,
        description: 'Solicitar inicio de streaming a Prompt API',
      },
      {
        signal: PromptApiSignalType.CREATE_SESSION,
        type: PromptApiDataType.CREATE_SESSION_PAYLOAD,
        description: 'Crear explícitamente sesión de Prompt API',
      },
      {
        signal: PromptApiSignalType.APPEND,
        type: PromptApiDataType.APPEND_PAYLOAD,
        description: 'Añadir delta de contexto a Prompt API',
      },
    ],
  };

  private hasActiveSession: boolean = false;
  private isCreatingSession: boolean = false;
  private activeStreamExecutionId: number = 0;
  private activePromptApiStreamReader: ReadableStreamDefaultReader<string> | null = null;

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
      initialPrompts: payload?.initialPrompts ?? this.body?.initialPrompts,
      language: payload?.language ?? this.body?.language,
      temperature: payload?.temperature ?? this.body?.temperature,
      topK: payload?.topK ?? this.body?.topK,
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
      sessionRequested: isAlreadyDownloaded && !this.hasActiveSession && !this.isCreatingSession ? true : undefined,
    });
  }

  private handleCreateSession(signal: Signal): void {
    const payload = this.extractPayload<LlmCreateSessionPayload>(signal.value);
    this.updateDisposition({
      systemInstruction: payload?.systemInstruction ?? this.body?.systemInstruction,
      initialPrompts: payload?.initialPrompts ?? this.body?.initialPrompts,
      language: payload?.language ?? this.body?.language,
      temperature: payload?.temperature ?? this.body?.temperature,
      topK: payload?.topK ?? this.body?.topK,
      sessionRequested: true,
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
    if (!payload?.stream) {
      console.warn('[LlmUca] ⚠️ handleStream solo soporta consumir streams de entrada. Para inferencias con prompt usar llm.infer.');
      return;
    }

    if (!this.hasActiveSession && !this.isCreatingSession) {
      this.updateDisposition({
        sessionRequested: true,
      });
    }

    console.log('[LlmUca] 🌊 Stream de entrada recibido. Consumiendo chunks...');
    void this.consumeIncomingStream(payload.stream, payload);
  }

  private parseStreamChunk(rawChunk: unknown): {
    isFinal: boolean;
    delta: string;
    accumulated: string;
    prompt?: string;
  } {
    const chunk = (rawChunk ?? {}) as {
      isFinal?: boolean;
      delta?: string;
      text?: string;
      prompt?: string;
      accumulated?: string;
    };

    const delta = (chunk.delta ?? chunk.text ?? '').trim();
    const accumulated = (chunk.accumulated ?? '').trim();
    const isFinal = Boolean(chunk.isFinal);
    const prompt = chunk.prompt?.trim();

    return {
      isFinal,
      delta,
      accumulated,
      prompt: prompt || undefined,
    };
  }

  private processPartialChunk(delta: string): boolean {
    if (!delta) return false;

    if (this.body?.status === LlmStatus.STREAMING || this.body?.status === LlmStatus.INFERRING) {
      console.warn('[LlmUca] ⏳ Ignorando append durante streaming para evitar colisión en LanguageModel');
      return false;
    }

    if (!this.hasActiveSession) {
      console.warn('[LlmUca] 🔄 Sesión no activa detectada al procesar chunk parcial. Disparando recreación de sesión (retry)...');
      if (!this.isCreatingSession) {
        this.updateDisposition({ sessionRequested: true });
      }
      return false;
    }

    console.log('[LlmUca] ➡️ Inyectando chunk parcial al contexto del modelo (append):', delta);
    this.pulse(PromptApiSignalType.APPEND, {
      content: delta,
      role: 'user',
    });
    return true;
  }

  private resolveFinalPrompt(
    chunk: { delta: string; accumulated: string; prompt?: string },
    appendedInCurrentTurn: boolean,
  ): string {
    if (chunk.prompt) {
      return chunk.prompt;
    }
    if (!appendedInCurrentTurn && chunk.accumulated) {
      return chunk.accumulated;
    }
    if (chunk.delta) {
      return chunk.delta;
    }
    return chunk.accumulated;
  }

  private processFinalChunk(
    chunk: { delta: string; accumulated: string; prompt?: string },
    appendedInCurrentTurn: boolean,
    streamPayload?: LlmStreamPayload,
  ): void {
    const prompt = this.resolveFinalPrompt(chunk, appendedInCurrentTurn);
    if (!prompt || !prompt.trim()) return;

    console.log('[LlmUca] 🚀 Chunk final detectado en stream. Disparando inferencia con prompt:', prompt);
    this.executeStreamInference(prompt, streamPayload);
  }

  private async consumeIncomingStream(
    stream: ReadableStream<any>,
    streamPayload?: LlmStreamPayload,
  ): Promise<void> {
    const reader = stream.getReader();
    let appendedInCurrentTurn = false;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;

        const chunk = this.parseStreamChunk(value);

        if (!chunk.isFinal) {
          const appended = this.processPartialChunk(chunk.delta);
          if (appended) {
            appendedInCurrentTurn = true;
          }
        } else {
          this.processFinalChunk(chunk, appendedInCurrentTurn, streamPayload);
          appendedInCurrentTurn = false;
        }
      }
    } catch (err) {
      console.warn('[LlmUca] Error consumiendo stream de entrada:', err);
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // Ignorar
      }
    }
  }

  private executeStreamInference(prompt: string, payload?: LlmStreamPayload): void {
    if (this.body?.status === LlmStatus.STREAMING) {
      console.log('[LlmUca] ⚡ Abortando inferencia en curso previa ante nuevo chunk final...');
      this.abortActiveStream();
    }

    if (!this.hasActiveSession && (this.body?.driver ?? LlmDriver.PROMPT_API) === LlmDriver.PROMPT_API) {
      console.warn('[LlmUca] 🔄 Sesión no activa detectada al ejecutar inferencia stream. Disparando recreación de sesión (retry)...');
      if (!this.isCreatingSession) {
        this.updateDisposition({ sessionRequested: true });
      }
    }

    const { driver, provider } = this.resolveRouting(
      payload?.intent,
      Boolean(payload?.tools?.length),
    );
    const effectiveSystemInstruction = payload?.systemInstruction ?? this.body?.systemInstruction;
    const effectiveInitialPrompts = payload?.initialPrompts ?? this.body?.initialPrompts;
    const effectiveLanguage = payload?.language ?? this.body?.language;
    const effectiveTemperature = payload?.temperature ?? this.body?.temperature;
    const effectiveTopK = payload?.topK ?? this.body?.topK;
    this.updateDisposition({
      lastPrompt: prompt,
      resolvedDriver: driver,
      resolvedProvider: provider,
      activeStreamAccumulated: '',
      systemInstruction: effectiveSystemInstruction,
      initialPrompts: effectiveInitialPrompts,
      language: effectiveLanguage,
      temperature: effectiveTemperature,
      topK: effectiveTopK,
      status: LlmStatus.STREAMING,
    });
    this.pulse(PromptApiSignalType.STREAM, {
      prompt,
      systemInstruction: effectiveSystemInstruction,
      initialPrompts: effectiveInitialPrompts,
      language: effectiveLanguage,
      temperature: effectiveTemperature,
      topK: effectiveTopK,
      responseConstraint: payload?.responseConstraint,
      omitResponseConstraintInput: payload?.omitResponseConstraintInput,
    });
  }

  private abortActiveStream(): void {
    this.activeStreamExecutionId++;
    if (this.activePromptApiStreamReader) {
      try {
        void this.activePromptApiStreamReader.cancel('Stream abortado por nueva petición');
      } catch {
        // Ignorar
      }
      this.activePromptApiStreamReader = null;
    }
    this.pulse(PromptApiSignalType.ABORT, {});
    this.updateDisposition({
      activeStreamAccumulated: '',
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
    this.abortActiveStream();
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
    const isReadily = payload?.availability === 'readily';
    this.updateDisposition({
      status: isAvailable ? (isReadily && this.hasActiveSession ? LlmStatus.READY : LlmStatus.AVAILABLE) : LlmStatus.NOT_AVAILABLE,
      sessionRequested: isReadily && !this.hasActiveSession && !this.isCreatingSession ? true : undefined,
    });
  }

  private handlePromptApiProgress(signal: Signal): void {
    const payload = this.extractPayload<PromptApiProgressResult>(signal.value);
    const percentage = payload?.percentage ?? 0;
    const isDownloaded = percentage >= 100;

    // Permanecer en DOWNLOADING mientras la sesión de Prompt API no esté completamente creada y calentada
    this.updateDisposition({
      downloadProgress: percentage,
      downloadLoaded: payload?.loaded,
      downloadTotal: payload?.total,
      status: this.hasActiveSession ? LlmStatus.READY : LlmStatus.DOWNLOADING,
      sessionRequested: isDownloaded && !this.hasActiveSession && !this.isCreatingSession ? true : undefined,
    });
  }

  private handlePromptApiInferred(signal: Signal): void {
    const payload = this.extractPayload<PromptApiInferredResult>(signal.value);
    this.updateDisposition({
      lastResponse: payload?.text ?? '',
      status: LlmStatus.READY,
    });
  }

  private handlePromptApiSessionCreated(signal: Signal): void {
    console.log('[LlmUca] ✅ Sesión de Prompt API creada y calentada con éxito. Transicionando LLM a READY.');
    this.hasActiveSession = true;
    this.isCreatingSession = false;
    this.updateDisposition({
      sessionRequested: false,
      sessionCreated: true,
      status: LlmStatus.READY,
    });
  }

  private handlePromptApiStreamed(signal: Signal): void {
    const payload = signal.value as PromptApiStreamedResult | undefined;
    const stream = payload?.stream;
    if (!stream) return;

    console.log('[LlmUca] 🌊 Stream recibido desde Prompt API. Canalizando hacia StreamTransformer...');
    this.pulse(StreamTransformerSignalType.TRANSFORM, {
      stream,
    });
  }

  private handleStreamTransformerTransformed(signal: Signal): void {
    const payload = signal.value as StreamTransformerTransformedResult | undefined;
    const stream = payload?.stream;
    if (!stream) return;

    console.log('[LlmUca] ✨ Stream transformado por StreamTransformer. Despachando llm.streamed hacia AssistantUca...');

    // Ramificar con tee() para que LlmUca actualice su disposition al completarse
    const [consumerStream, monitorStream] = stream.tee();

    void (async () => {
      let accumulated = '';
      try {
        const reader = monitorStream.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          accumulated += String(value ?? '');
        }
        this.updateDisposition({
          lastResponse: accumulated,
          status: LlmStatus.READY,
        });
        this.pulse(SignalType.RESPONSE, {
          text: accumulated,
          status: 'complete',
        });
      } catch {
        // Errores manejados en la rama principal de consumo
      }
    })();

    this.pulse(SignalType.STREAMED, {
      stream: consumerStream,
      speechStream: payload?.speechStream,
      chatStream: payload?.chatStream,
    });

    if (payload?.actions) {
      void payload.actions.then((acts) => {
        console.log('[LlmUca] 🎯 Acciones resueltas desde StreamTransformer:', acts);
        if (!acts || acts.length === 0) return;
        for (const act of acts) {
          this.pulse(SignalType.CALL, {
            callId: `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            tool: act.tool,
            arguments: act.params,
            supported: true,
          });
        }
      });
    }
  }


  private handlePromptApiError(signal: Signal): void {
    const payload = this.extractPayload<PromptApiErrorResult>(signal.value);
    console.warn('[LlmUca] ⚠️ Error en Prompt API recibido. Detectada pérdida de sesión y solicitando recreación (retry)...', payload);
    this.hasActiveSession = false;
    this.isCreatingSession = false;
    this.updateDisposition({
      lastError: {
        operation: payload?.operation ?? 'prompt-api',
        message: payload?.message ?? 'Unknown Prompt API error',
        code: payload?.code ?? 'PROMPT_API_ERROR',
      },
      status: LlmStatus.ERROR,
      sessionRequested: true,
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

  @onDispositionEqual('sessionRequested', true)
  private onSessionRequested(): void {
    if ((this.body?.driver ?? LlmDriver.PROMPT_API) === LlmDriver.PROMPT_API) {
      console.log('[LlmUca] 🏗️ Despachando creación de sesión a Prompt API...');
      this.isCreatingSession = true;
      this.pulse(PromptApiSignalType.CREATE_SESSION, {
        systemInstruction: this.body?.systemInstruction,
        initialPrompts: this.body?.initialPrompts,
        language: this.body?.language,
        temperature: this.body?.temperature,
        topK: this.body?.topK,
      });
    }
  }

  @onDispositionEqual('sessionCreated', true)
  private onSessionCreated(): void {
    this.pulse(SignalType.SESSION_CREATED, {
      created: true,
      driver: this.body?.driver ?? LlmDriver.PROMPT_API,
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

