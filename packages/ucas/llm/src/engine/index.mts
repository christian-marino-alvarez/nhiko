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
  StreamTransformerActionsResult,
  StreamTransformerIntentResult,
  StreamTransformerTransformedResult,
} from '@nhiko/capability-stream-transformer/types';
import {
  EngineFirebaseAi,
} from '@nhiko/capability-firebase-ai/engine';
import {
  SignalType as FirebaseAiSignalType,
  DataType as FirebaseAiDataType,
  FirebaseAiFunctionCallingMode,
  FirebaseAiInferenceMode,
} from '@nhiko/capability-firebase-ai/constants';
import type {
  FirebaseAiAvailabilityResult,
  FirebaseAiConfigurePayload,
  FirebaseAiErrorResult,
  FirebaseAiInferredResult,
  FirebaseAiReadyResult,
  FirebaseAiStreamedResult,
} from '@nhiko/capability-firebase-ai/types';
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
  PromptApiQuotaResult,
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
  llmAppendPayloadSchema,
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
  llmIntentResultSchema,
  llmTokensResultSchema,
  llmQuotaResultSchema,
  llmErrorResultSchema,
} from '../schema.mjs';
import type {
  LlmBody,
  LlmConfigurePayload,
  LlmAvailablePayload,
  LlmDownloadPayload,
  LlmCreateSessionPayload,
  LlmInitialMessage,
  LlmSessionCreatedResult,
  LlmStreamedResult,
  LlmIntentResult,
  LlmInferPayload,
  LlmStreamPayload,
  LlmAppendPayload,
  LlmToolResultPayload,
  LlmToolCall,
  LlmToolCallResult,
  LlmTokenUsage,
  LlmErrorDetail,
  LlmSuitability,
} from '../types.mjs';

declare const __NHIKO_FIREBASE_BUILD_CONFIG__: FirebaseAiConfigurePayload | null | undefined;

function getFirebaseBuildConfig(): FirebaseAiConfigurePayload | null {
  const config =
    typeof __NHIKO_FIREBASE_BUILD_CONFIG__ !== 'undefined' && __NHIKO_FIREBASE_BUILD_CONFIG__
      ? __NHIKO_FIREBASE_BUILD_CONFIG__
      : null;
  return config;
}

/**
 * LLM UCA (`@nhiko/uca-llm`).
 * Orquesta de forma unificada modelos locales (Prompt API, WASM/WebLLM) y remotos (Gemini vía Firebase AI, GPT, Claude).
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
      this.addToCatalog(EngineFirebaseAi, { source: `${this.id}:${EngineFirebaseAi.__ID__}` }),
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
        hasActiveSession: false,
        isCreatingSession: false,
        isolatedBridge: false,
        sessionCreationId: 0,
        forceRecreateSession: false,
        activeInferExecutionId: 0,
        pendingInferPayload: null,
        pendingResolvedIntent: null,
        resolvedIntentEventId: 0,
        pendingToolCall: null,
        pendingToolCalls: [],
        toolCallEventId: 0,
        availabilityCheckId: 0,
        activeStreamExecutionId: 0,
        cancelExecutionId: 0,
        activePromptApiStreamReader: null,
        pendingAppends: [],
        pendingAppendFlushText: undefined,
        appendFlushId: 0,
        pendingStreamedResult: null,
        streamedEventId: 0,
        firebaseConfigured: false,
        firebaseReady: false,
        firebaseOnline: true,
        firebaseConfigureExecutionId: 0,
        firebaseInferExecutionId: 0,
        firebaseStreamExecutionId: 0,
        firebaseCancelExecutionId: 0,
        pendingFirebaseOperation: null,
        sessionCreatedEventId: 0,
      },
    },
    reactTo: [
      SignalType.CONFIGURE,
      SignalType.AVAILABLE,
      SignalType.DOWNLOAD,
      SignalType.CREATE_SESSION,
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
      PromptApiSignalType.SESSION_CREATED,
      PromptApiSignalType.STREAMED,
      PromptApiSignalType.QUOTA,
      PromptApiSignalType.ERROR,
      FirebaseAiSignalType.READY,
      FirebaseAiSignalType.AVAILABILITY,
      FirebaseAiSignalType.INFERRED,
      FirebaseAiSignalType.STREAMED,
      FirebaseAiSignalType.ERROR,
      CommunicationSignalType.SET_COMPLETED,
      StreamTransformerSignalType.TRANSFORMED,
      StreamTransformerSignalType.INTENT,
      StreamTransformerSignalType.ACTIONS,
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
        signal: SignalType.APPEND,
        type: DataType.APPEND_PAYLOAD,
        schema: llmAppendPayloadSchema,
        description: 'Inyectar contenido en el contexto del modelo sin disparar inferencia',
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
        signal: PromptApiSignalType.QUOTA,
        type: PromptApiDataType.QUOTA_RESULT,
        description: 'Reacción al estado de cuota de sesión de Prompt API',
        handler: LlmUca.prototype.handlePromptApiQuota,
      },
      {
        signal: PromptApiSignalType.ERROR,
        type: PromptApiDataType.ERROR_RESULT,
        description: 'Reacción a errores de Prompt API',
        handler: LlmUca.prototype.handlePromptApiError,
      },
      // Reacciones reactivas a Firebase AI Logic
      {
        signal: FirebaseAiSignalType.READY,
        type: FirebaseAiDataType.READY_RESULT,
        description: 'Reacción a la inicialización lista de Firebase AI Logic',
        handler: LlmUca.prototype.handleFirebaseAiReady,
      },
      {
        signal: FirebaseAiSignalType.AVAILABILITY,
        type: FirebaseAiDataType.AVAILABILITY_RESULT,
        description: 'Reacción a la disponibilidad híbrida reportada por Firebase AI',
        handler: LlmUca.prototype.handleFirebaseAiAvailability,
      },
      {
        signal: FirebaseAiSignalType.INFERRED,
        type: FirebaseAiDataType.INFERRED_RESULT,
        description: 'Reacción a inferencia puntual y function calling de Firebase AI',
        handler: LlmUca.prototype.handleFirebaseAiInferred,
      },
      {
        signal: FirebaseAiSignalType.STREAMED,
        type: FirebaseAiDataType.STREAMED_RESULT,
        description: 'Reacción al ReadableStream entregado por Firebase AI',
        handler: LlmUca.prototype.handleFirebaseAiStreamed,
      },
      {
        signal: FirebaseAiSignalType.ERROR,
        type: FirebaseAiDataType.ERROR_RESULT,
        description: 'Reacción a errores de Firebase AI con fallback automático',
        handler: LlmUca.prototype.handleFirebaseAiError,
      },
      // Reacciones reactivas a StreamTransformer
      {
        signal: StreamTransformerSignalType.TRANSFORMED,
        type: StreamTransformerDataType.TRANSFORMED_RESULT,
        description: 'Reacción al stream transformado por StreamTransformer',
        handler: LlmUca.prototype.handleStreamTransformerTransformed,
      },
      {
        signal: StreamTransformerSignalType.INTENT,
        type: StreamTransformerDataType.INTENT_RESULT,
        description: 'Reacción al pulso de intención y requisitos resuelto por StreamTransformer',
        handler: LlmUca.prototype.handleStreamTransformerIntent,
      },
      {
        signal: StreamTransformerSignalType.ACTIONS,
        type: StreamTransformerDataType.ACTIONS_RESULT,
        description: 'Reacción al pulso de acciones WebMCP resueltas por StreamTransformer',
        handler: LlmUca.prototype.handleStreamTransformerActions,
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
        signal: SignalType.INTENT,
        type: DataType.INTENT_RESULT,
        schema: llmIntentResultSchema,
        description: 'Intención estructurada de navegación emitida al finalizar el stream del asistente',
      },
      {
        signal: SignalType.TOKENS,
        type: DataType.TOKENS_RESULT,
        schema: llmTokensResultSchema,
        description: 'Reporte de tokens consumidos y contexto restante',
      },
      {
        signal: SignalType.QUOTA,
        type: DataType.QUOTA_RESULT,
        schema: llmQuotaResultSchema,
        description: 'Estado de cuota de contexto reportado por Prompt API',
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
        signal: PromptApiSignalType.CHECK_AVAILABILITY,
        type: PromptApiDataType.CHECK_AVAILABILITY_PAYLOAD,
        description: 'Consultar disponibilidad de Prompt API sin acceder directamente desde LLM UCA',
      },
      {
        signal: PromptApiSignalType.DOWNLOAD,
        type: PromptApiDataType.DOWNLOAD_PAYLOAD,
        description: 'Solicitar descarga o inicialización del modelo a Prompt API',
      },
      {
        signal: PromptApiSignalType.STREAM,
        type: PromptApiDataType.STREAM_PAYLOAD,
        description: 'Solicitar inicio de streaming a Prompt API',
      },
      {
        signal: PromptApiSignalType.INFER,
        type: PromptApiDataType.INFER_PAYLOAD,
        description: 'Solicitar inferencia puntual a Prompt API',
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
      {
        signal: PromptApiSignalType.ABORT,
        type: PromptApiDataType.ABORT_PAYLOAD,
        description: 'Abortar inferencia o stream en curso en Prompt API',
      },
      {
        signal: FirebaseAiSignalType.CONFIGURE,
        type: FirebaseAiDataType.CONFIGURE_PAYLOAD,
        description: 'Inicializar Firebase App, Auth anónima, App Check y cliente Firebase AI',
      },
      {
        signal: FirebaseAiSignalType.CHECK_AVAILABILITY,
        type: FirebaseAiDataType.CHECK_AVAILABILITY_PAYLOAD,
        description: 'Consultar disponibilidad híbrida de Firebase AI',
      },
      {
        signal: FirebaseAiSignalType.INFER,
        type: FirebaseAiDataType.INFER_PAYLOAD,
        description: 'Solicitar inferencia puntual y tool calling a Firebase AI',
      },
      {
        signal: FirebaseAiSignalType.STREAM,
        type: FirebaseAiDataType.STREAM_PAYLOAD,
        description: 'Solicitar inferencia streaming a Firebase AI',
      },
      {
        signal: FirebaseAiSignalType.ABORT,
        type: FirebaseAiDataType.ABORT_PAYLOAD,
        description: 'Abortar petición activa en Firebase AI',
      },
    ],
  };

  constructor(id: string = LlmUca.__ID__) {
    super(id);
  }

  protected override onReady(): void {
    super.onReady?.();
    const buildConfig = getFirebaseBuildConfig();
    if (buildConfig && !this.body?.firebaseConfigured) {
      this.updateDisposition({
        firebaseConfigured: true,
        firebaseConfigureExecutionId: (this.body?.firebaseConfigureExecutionId ?? 0) + 1,
      });
    }
  }

  // --- Métodos de Enrutamiento e Idoneidad de Hardware ---

  private assessHardwareSuitability(
    reportedPromptApiStatus?: LlmSuitability['promptApiStatus'],
  ): LlmSuitability {
    const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    const ramGb =
      typeof navigator !== 'undefined' && 'deviceMemory' in navigator
        ? Number((navigator as any).deviceMemory)
        : 8;
    const promptApiStatus =
      reportedPromptApiStatus ??
      this.body?.suitability?.promptApiStatus ??
      'after-download';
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

  private isNetworkOnline(): boolean {
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    return online;
  }

  private resolveFirebaseMode(
    intent?: LlmIntentValue,
    hasTools?: boolean,
  ): (typeof FirebaseAiInferenceMode)[keyof typeof FirebaseAiInferenceMode] {
    const policy = this.body?.policy ?? LlmRoutingPolicy.AUTO;
    let mode: (typeof FirebaseAiInferenceMode)[keyof typeof FirebaseAiInferenceMode] =
      FirebaseAiInferenceMode.PREFER_ON_DEVICE;

    if (policy === LlmRoutingPolicy.REMOTE_ONLY) {
      mode = FirebaseAiInferenceMode.ONLY_IN_CLOUD;
    } else if (
      intent === LlmIntent.TOOLING ||
      intent === LlmIntent.REASONING ||
      hasTools
    ) {
      mode = FirebaseAiInferenceMode.PREFER_IN_CLOUD;
    }

    return mode;
  }

  private toFirebaseHistory(
    initialPrompts?: LlmInitialMessage[],
    appendContext?: string[],
  ): Array<{ role: 'user' | 'model' | 'system'; content: string }> | undefined {
    const turns: Array<{ role: 'user' | 'model' | 'system'; content: string }> = [];
    if (initialPrompts?.length) {
      for (const turn of initialPrompts) {
        turns.push({
          role: turn.role === 'assistant' ? 'model' : turn.role,
          content: turn.content,
        });
      }
    }
    if (appendContext?.length) {
      for (const text of appendContext) {
        if (text.trim()) {
          turns.push({ role: 'user', content: text });
        }
      }
    }
    const result = turns.length > 0 ? turns : undefined;
    return result;
  }

  private resolveRouting(
    intent?: LlmIntentValue,
    hasTools?: boolean,
  ): { driver: LlmDriverValue; provider: LlmProviderValue } {
    const policy = this.body?.policy ?? LlmRoutingPolicy.AUTO;
    const requestedIntent = intent ?? LlmIntent.AUTO;
    const promptApiStatus = this.body?.suitability?.promptApiStatus;
    const isOnline = this.body?.firebaseOnline ?? this.isNetworkOnline();
    const canUseFirebase = Boolean(
      (this.body?.firebaseReady || (promptApiStatus === 'no' && this.body?.firebaseConfigured)) &&
        isOnline,
    );
    let routing: { driver: LlmDriverValue; provider: LlmProviderValue };

    // 1. Si la política es LOCAL_ONLY o la intención es PRIVATE -> solo motores locales
    if (policy === LlmRoutingPolicy.LOCAL_ONLY || requestedIntent === LlmIntent.PRIVATE) {
      routing = { driver: LlmDriver.PROMPT_API, provider: LlmProvider.LOCAL };
    } else if (policy === LlmRoutingPolicy.REMOTE_ONLY) {
      // 2. Si la política es REMOTE_ONLY -> Firebase AI / Gemini remoto
      routing = { driver: LlmDriver.GEMINI, provider: LlmProvider.REMOTE };
    } else if (
      requestedIntent === LlmIntent.TOOLING ||
      requestedIntent === LlmIntent.REASONING ||
      hasTools
    ) {
      // 3. Modos LOCAL_FIRST y AUTO: Tooling y razonamiento usan Gemini (Firebase AI) con fallback local
      routing = canUseFirebase
        ? { driver: LlmDriver.GEMINI, provider: LlmProvider.REMOTE }
        : { driver: LlmDriver.PROMPT_API, provider: LlmProvider.LOCAL };
    } else if (
      requestedIntent === LlmIntent.FAST ||
      requestedIntent === LlmIntent.CONVERSATIONAL ||
      requestedIntent === LlmIntent.AUTO
    ) {
      // 4. Conversacional / Fast: Prompt API en local y Gemini (Firebase AI) si Prompt API no está disponible
      routing =
        promptApiStatus === 'no' && canUseFirebase
          ? { driver: LlmDriver.GEMINI, provider: LlmProvider.REMOTE }
          : { driver: LlmDriver.PROMPT_API, provider: LlmProvider.LOCAL };
    } else {
      routing = {
        driver: this.body?.driver ?? LlmDriver.PROMPT_API,
        provider: this.body?.provider ?? LlmProvider.LOCAL,
      };
    }

    return routing;
  }

  // --- Handlers de entrada (1 Handler = 1 Pulso vía updateDisposition atómico) ---

  private handleConfigure(signal: Signal): void {
    const payload = this.extractPayload<LlmConfigurePayload>(signal.value);
    const policy = payload?.policy ?? this.body?.policy ?? LlmRoutingPolicy.AUTO;
    const promptApiStatus = this.body?.suitability?.promptApiStatus;
    const firebaseFallbackActive =
      policy !== LlmRoutingPolicy.LOCAL_ONLY &&
      promptApiStatus === 'no' &&
      Boolean(this.body?.firebaseReady) &&
      this.isNetworkOnline();

    let provider = payload?.provider ?? this.body?.provider ?? LlmProvider.LOCAL;
    let driver = payload?.driver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
    if (policy === LlmRoutingPolicy.LOCAL_ONLY) {
      provider = payload?.provider ?? LlmProvider.LOCAL;
      driver = payload?.driver ?? LlmDriver.PROMPT_API;
    } else if (
      policy === LlmRoutingPolicy.REMOTE_ONLY ||
      (!payload?.driver && firebaseFallbackActive)
    ) {
      provider = LlmProvider.REMOTE;
      driver = LlmDriver.GEMINI;
    }

    const isGeminiReady = driver === LlmDriver.GEMINI && Boolean(this.body?.firebaseReady);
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
      ...(isGeminiReady ? { hasActiveSession: true } : {}),
      status: isGeminiReady ? LlmStatus.READY : LlmStatus.AVAILABLE,
    });
  }

  private handleAvailable(signal: Signal): void {
    const payload = this.extractPayload<LlmAvailablePayload>(signal.value);
    const suitability = this.assessHardwareSuitability();
    this.updateDisposition({
      driver: payload?.driver ?? this.body?.driver ?? LlmDriver.PROMPT_API,
      suitability,
      availabilityCheckId: (this.body?.availabilityCheckId ?? 0) + 1,
      status: LlmStatus.AVAILABLE,
    });
  }

  private handleDownload(signal: Signal): void {
    this.extractPayload<LlmDownloadPayload>(signal.value);
    const policy = this.body?.policy ?? LlmRoutingPolicy.AUTO;
    const isFirebaseFallback =
      policy !== LlmRoutingPolicy.LOCAL_ONLY &&
      this.body?.suitability?.promptApiStatus === 'no' &&
      Boolean(this.body?.firebaseReady) &&
      this.isNetworkOnline();
    const isRemote =
      this.body?.provider === LlmProvider.REMOTE ||
      this.body?.driver === LlmDriver.GEMINI ||
      isFirebaseFallback;
    const isReadily = this.body?.suitability?.promptApiStatus === 'readily';
    const isAlreadyDownloaded = isRemote || isReadily;

    this.updateDisposition({
      ...(isFirebaseFallback
        ? {
            driver: LlmDriver.GEMINI,
            provider: LlmProvider.REMOTE,
            resolvedDriver: LlmDriver.GEMINI,
            resolvedProvider: LlmProvider.REMOTE,
          }
        : {}),
      hasActiveSession: isRemote ? true : false,
      isCreatingSession: false,
      pendingStreamPrompt: undefined,
      downloadProgress: isAlreadyDownloaded ? 100 : 0,
      downloadLoaded: isAlreadyDownloaded ? 100 : 0,
      downloadTotal: 100,
      status: isRemote
        ? LlmStatus.READY
        : isAlreadyDownloaded
          ? LlmStatus.AVAILABLE
          : LlmStatus.DOWNLOADING,
    });
  }

  private handleCreateSession(signal: Signal): void {
    const payload = this.extractPayload<LlmCreateSessionPayload>(signal.value);
    const policy = this.body?.policy ?? LlmRoutingPolicy.AUTO;
    const promptApiStatus = this.body?.suitability?.promptApiStatus;
    const useGeminiSession =
      this.body?.driver === LlmDriver.GEMINI ||
      policy === LlmRoutingPolicy.REMOTE_ONLY ||
      (policy !== LlmRoutingPolicy.LOCAL_ONLY &&
        promptApiStatus === 'no' &&
        Boolean(this.body?.firebaseReady || this.body?.firebaseConfigured) &&
        this.isNetworkOnline());

    const commonPatch: Partial<LlmBody> = {
      systemInstruction: payload?.systemInstruction ?? this.body?.systemInstruction,
      initialPrompts: payload?.initialPrompts ?? this.body?.initialPrompts,
      seedPrompts: payload?.seedPrompts ?? [],
      language: payload?.language ?? this.body?.language,
      temperature: payload?.temperature ?? this.body?.temperature,
      topK: payload?.topK ?? this.body?.topK,
      isolatedBridge: payload?.isolatedBridge ?? this.body?.isolatedBridge,
    };

    let patch: Partial<LlmBody>;
    if (useGeminiSession && this.body?.firebaseReady) {
      patch = {
        ...commonPatch,
        driver: LlmDriver.GEMINI,
        provider: LlmProvider.REMOTE,
        hasActiveSession: true,
        isCreatingSession: false,
        sessionRequested: false,
        forceRecreateSession: false,
        cloneFromBaseSession: false,
        resetBaseSession: false,
        sessionCreated: true,
        sessionCreatedEventId: (this.body?.sessionCreatedEventId ?? 0) + 1,
        pendingStreamPrompt: undefined,
        status: LlmStatus.READY,
      };
    } else if (useGeminiSession) {
      patch = {
        ...commonPatch,
        driver: LlmDriver.GEMINI,
        provider: LlmProvider.REMOTE,
        sessionCreated: false,
        isCreatingSession: true,
        sessionRequested: true,
      };
    } else {
      const nextSessionCreationId = (this.body?.sessionCreationId ?? 0) + 1;
      const invalidatesActiveSession = Boolean(
        payload?.force || payload?.resetBase || payload?.cloneFromBase,
      );
      patch = {
        ...commonPatch,
        forceRecreateSession: Boolean(payload?.force),
        cloneFromBaseSession: Boolean(payload?.cloneFromBase),
        resetBaseSession: Boolean(payload?.resetBase),
        ...(invalidatesActiveSession ? { hasActiveSession: false } : {}),
        sessionCreated: false,
        isCreatingSession: true,
        sessionRequested: true,
        sessionCreationId: nextSessionCreationId,
      };
    }

    this.updateDisposition(patch);
  }

  private handleInfer(signal: Signal): void {
    const payload = this.extractPayload<LlmInferPayload>(signal.value);
    const { driver, provider } = this.resolveRouting(
      payload?.intent,
      Boolean(payload?.tools?.length),
    );
    const isGemini = driver === LlmDriver.GEMINI;
    this.updateDisposition({
      lastPrompt: payload?.prompt,
      lastIntent: payload?.intent,
      resolvedDriver: driver,
      resolvedProvider: provider,
      responseConstraint: payload?.responseConstraint,
      omitResponseConstraintInput: payload?.omitResponseConstraintInput,
      pendingInferPayload: payload ?? null,
      pendingFirebaseOperation: payload && isGemini ? 'infer' : null,
      ...(payload && isGemini
        ? {
            firebaseInferExecutionId: (this.body?.firebaseInferExecutionId ?? 0) + 1,
          }
        : payload
          ? {
              activeInferExecutionId: (this.body?.activeInferExecutionId ?? 0) + 1,
            }
          : {}),
      status: LlmStatus.INFERRING,
    });
  }

  private handleStream(signal: Signal): void {
    const payload = this.extractPayload<LlmStreamPayload>(signal.value);
    if (payload?.stream) {
      console.log('[LlmUca] 🌊 Stream de entrada recibido. Consumiendo chunks...');
      void this.consumeIncomingStream(payload.stream, payload);
    } else {
      console.warn('[LlmUca] ⚠️ handleStream solo soporta consumir streams de entrada. Para inferencias con prompt usar llm.infer.');
    }
  }

  protected handleAppend(signal: Signal): void {
    const payload = this.extractPayload<LlmAppendPayload>(signal.value);
    if (payload?.content) {
      this.processPartialChunk(payload.content, true);
    }
  }

  private parseStreamChunk(rawChunk: unknown): {
    isFinal: boolean;
    delta: string;
    accumulated: string;
    prompt?: string;
    responseConstraint?: Record<string, unknown>;
    systemInstruction?: string;
    expectIntent?: boolean;
  } {
    const chunk = (rawChunk ?? {}) as {
      isFinal?: boolean;
      delta?: string;
      text?: string;
      prompt?: string;
      accumulated?: string;
      responseConstraint?: Record<string, unknown>;
      systemInstruction?: string;
      expectIntent?: boolean;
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
      responseConstraint: chunk.responseConstraint,
      systemInstruction: chunk.systemInstruction,
      expectIntent: chunk.expectIntent,
    };
  }

  private buildReadyStatusUpdate(sessionReady = Boolean(this.body?.hasActiveSession)): Partial<LlmBody> {
    const queued = this.body?.pendingAppends ?? [];
    const activeDriver = this.body?.resolvedDriver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
    const shouldFlush = sessionReady && queued.length > 0 && activeDriver === LlmDriver.PROMPT_API;
    return shouldFlush
      ? {
          status: LlmStatus.READY,
          pendingAppends: [],
          pendingAppendFlushText: queued.join('\n'),
          appendFlushId: (this.body?.appendFlushId ?? 0) + 1,
        }
      : {
          status: LlmStatus.READY,
        };
  }

  private enqueuePendingAppend(delta: string): void {
    const current = this.body?.pendingAppends ?? [];
    const isNavContext = delta.includes('[CONTEXTO DE NAVEGACIÓN ACTIVO:');
    const filtered = isNavContext
      ? current.filter((item) => !item.includes('[CONTEXTO DE NAVEGACIÓN ACTIVO:'))
      : current;
    const nextAppends = [...filtered, delta].slice(-8);
    console.log(`[LlmUca] 📥 Encolando append pendiente (${nextAppends.length} en cola) hasta que LanguageModel esté listo.`);
    this.updateDisposition({
      pendingAppends: nextAppends,
    });
  }

  private processPartialChunk(delta: string, queueIfBusy = false): boolean {
    let appended = false;
    if (delta) {
      const isBusy = this.body?.status === LlmStatus.STREAMING || this.body?.status === LlmStatus.INFERRING;
      const isGeminiPrimary = this.body?.driver === LlmDriver.GEMINI;
      if (isGeminiPrimary || !this.body?.hasActiveSession) {
        if (queueIfBusy) {
          this.enqueuePendingAppend(delta);
        } else {
          console.log('[LlmUca] ⏳ Omitiendo append parcial mientras la sesión de LanguageModel aún no está activa.');
        }
      } else if (isBusy) {
        if (queueIfBusy) {
          this.enqueuePendingAppend(delta);
        } else {
          console.warn('[LlmUca] ⏳ Ignorando append durante streaming para evitar colisión en LanguageModel');
        }
      } else {
        console.log('[LlmUca] ➡️ Inyectando chunk parcial al contexto del modelo (append):', delta);
        this.updateDisposition({
          pendingAppendFlushText: delta,
          appendFlushId: (this.body?.appendFlushId ?? 0) + 1,
        });
        appended = true;
      }
    }
    return appended;
  }

  private resolveFinalPrompt(
    chunk: { delta: string; accumulated: string; prompt?: string },
    appendedInCurrentTurn: boolean,
  ): string {
    let prompt: string;
    if (chunk.prompt) {
      prompt = chunk.prompt;
    } else if (!appendedInCurrentTurn && chunk.accumulated) {
      prompt = chunk.accumulated;
    } else if (chunk.delta) {
      prompt = chunk.delta;
    } else {
      prompt = chunk.accumulated;
    }
    return prompt;
  }

  private processFinalChunk(
    chunk: {
      delta: string;
      accumulated: string;
      prompt?: string;
      responseConstraint?: Record<string, unknown>;
      systemInstruction?: string;
      expectIntent?: boolean;
    },
    appendedInCurrentTurn: boolean,
    streamPayload?: LlmStreamPayload,
  ): void {
    const prompt = this.resolveFinalPrompt(chunk, appendedInCurrentTurn);
    if (prompt && prompt.trim()) {
      console.log('[LlmUca] 🚀 Chunk final detectado en stream. Disparando inferencia con prompt:', prompt);
      const effectivePayload: LlmStreamPayload | undefined = streamPayload
        ? {
            ...streamPayload,
            ...(chunk.responseConstraint ? { responseConstraint: chunk.responseConstraint } : {}),
            ...(chunk.systemInstruction ? { systemInstruction: chunk.systemInstruction } : {}),
            ...(chunk.expectIntent !== undefined ? { expectIntent: chunk.expectIntent } : {}),
          }
        : undefined;
      this.executeStreamInference(prompt, effectivePayload);
    }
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

        if (chunk.isFinal) {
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

  private cancelActiveStreamReader(): void {
    const reader = this.body?.activePromptApiStreamReader;
    if (reader) {
      try {
        void reader.cancel('Stream abortado');
      } catch {
        // Ignorar
      }
    }
  }

  private executeStreamInference(prompt: string, payload?: LlmStreamPayload): void {
    this.cancelActiveStreamReader();

    const { driver, provider } = this.resolveRouting(
      payload?.intent,
      Boolean(payload?.tools?.length),
    );
    const isPromptApi = driver === LlmDriver.PROMPT_API;
    const isGemini = driver === LlmDriver.GEMINI;
    const effectiveSystemInstruction = payload?.systemInstruction ?? this.body?.systemInstruction;
    const effectiveInitialPrompts = payload?.initialPrompts ?? this.body?.initialPrompts;
    const effectiveLanguage = payload?.language ?? this.body?.language;
    const effectiveTemperature = payload?.temperature ?? this.body?.temperature;
    const effectiveTopK = payload?.topK ?? this.body?.topK;

    const basePatch: Partial<LlmBody> = {
      lastPrompt: prompt,
      lastIntent: payload?.intent,
      retriedLastPromptOnError: false,
      resolvedDriver: driver,
      resolvedProvider: provider,
      activeStreamAccumulated: '',
      systemInstruction: effectiveSystemInstruction,
      initialPrompts: effectiveInitialPrompts,
      language: effectiveLanguage,
      temperature: effectiveTemperature,
      topK: effectiveTopK,
      responseConstraint: payload?.responseConstraint,
      omitResponseConstraintInput: payload?.omitResponseConstraintInput,
      expectIntent: payload?.expectIntent ?? true,
      status: LlmStatus.STREAMING,
    };

    let patch: Partial<LlmBody>;
    if (isGemini) {
      const nextFirebaseStreamId = (this.body?.firebaseStreamExecutionId ?? 0) + 1;
      patch = {
        ...basePatch,
        pendingFirebaseOperation: 'stream',
        firebaseStreamExecutionId: nextFirebaseStreamId,
        pendingStreamPrompt: undefined,
      };
    } else if (isPromptApi && !this.body?.hasActiveSession) {
      const needsSession = !this.body?.isCreatingSession;
      const nextSessionCreationId = needsSession
        ? (this.body?.sessionCreationId ?? 0) + 1
        : this.body?.sessionCreationId;

      console.log(
        needsSession
          ? '[LlmUca] 🔄 Sesión no activa al recibir inferencia stream. Inicializando sesión y encolando prompt...'
          : '[LlmUca] ⏳ Creación de sesión en curso. Encolando inferencia stream para ejecutar al completarse...',
      );

      patch = {
        ...basePatch,
        pendingFirebaseOperation: null,
        pendingStreamPrompt: prompt,
        ...(needsSession
          ? {
              forceRecreateSession: true,
              sessionCreated: false,
              sessionRequested: true,
              isCreatingSession: true,
              sessionCreationId: nextSessionCreationId,
            }
          : {}),
      };
    } else {
      const nextExecutionId = (this.body?.activeStreamExecutionId ?? 0) + 1;
      patch = {
        ...basePatch,
        pendingFirebaseOperation: null,
        activeStreamExecutionId: nextExecutionId,
        pendingStreamPrompt: undefined,
      };
    }

    this.updateDisposition(patch);
  }

  private handleToolResult(_signal: Signal): void {
    const remaining = this.body?.pendingToolCalls ?? [];
    const [nextCall, ...restCalls] = remaining;
    this.updateDisposition({
      activeToolCall: undefined,
      ...(nextCall
        ? {
            pendingToolCall: nextCall,
            pendingToolCalls: restCalls,
            toolCallEventId: (this.body?.toolCallEventId ?? 0) + 1,
          }
        : {
            pendingToolCall: null,
            pendingToolCalls: [],
          }),
      status: LlmStatus.INFERRING,
    });
  }

  private handleCancel(_signal: Signal): void {
    this.cancelActiveStreamReader();
    const isGemini =
      (this.body?.resolvedDriver ?? this.body?.driver ?? LlmDriver.PROMPT_API) === LlmDriver.GEMINI;
    this.updateDisposition({
      ...(isGemini
        ? { firebaseCancelExecutionId: (this.body?.firebaseCancelExecutionId ?? 0) + 1 }
        : { cancelExecutionId: (this.body?.cancelExecutionId ?? 0) + 1 }),
      pendingFirebaseOperation: null,
      activeToolCall: undefined,
      pendingStreamPrompt: undefined,
      activePromptApiStreamReader: null,
      activeStreamAccumulated: '',
      ...this.buildReadyStatusUpdate(),
    });
  }

  private handleClear(_signal: Signal): void {
    this.updateDisposition({
      lastPrompt: undefined,
      lastResponse: undefined,
      pendingStreamPrompt: undefined,
      pendingAppends: [],
      activeStreamAccumulated: undefined,
      activeToolCall: undefined,
      status: LlmStatus.READY,
    });
  }

  private handleDestroy(_signal: Signal): void {
    this.updateDisposition({
      hasActiveSession: false,
      isCreatingSession: false,
      pendingStreamPrompt: undefined,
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
    const availability = payload?.availability;
    const isAvailable = availability === 'readily' || availability === 'after-download';
    const isReadily = availability === 'readily';
    const promptApiStatus: LlmSuitability['promptApiStatus'] =
      availability === 'readily' || availability === 'after-download' || availability === 'no'
        ? availability
        : (this.body?.suitability?.promptApiStatus ?? 'after-download');
    const policy = this.body?.policy ?? LlmRoutingPolicy.AUTO;
    const isOnline = this.body?.firebaseOnline ?? this.isNetworkOnline();
    const firebaseReadyFallback =
      !isAvailable &&
      policy !== LlmRoutingPolicy.LOCAL_ONLY &&
      Boolean(this.body?.firebaseReady) &&
      isOnline;
    const firebaseBootingFallback =
      !isAvailable &&
      !firebaseReadyFallback &&
      policy !== LlmRoutingPolicy.LOCAL_ONLY &&
      Boolean(this.body?.firebaseConfigured) &&
      isOnline;

    let patch: Partial<LlmBody>;
    if (firebaseReadyFallback) {
      const fulfillRequestedSession = Boolean(this.body?.sessionRequested && !this.body?.sessionCreated);
      patch = {
        suitability: this.assessHardwareSuitability(promptApiStatus),
        driver: LlmDriver.GEMINI,
        provider: LlmProvider.REMOTE,
        resolvedDriver: LlmDriver.GEMINI,
        resolvedProvider: LlmProvider.REMOTE,
        hasActiveSession: true,
        ...(fulfillRequestedSession
          ? {
              isCreatingSession: false,
              sessionRequested: false,
              sessionCreated: true,
              sessionCreatedEventId: (this.body?.sessionCreatedEventId ?? 0) + 1,
            }
          : {}),
        status: LlmStatus.READY,
      };
    } else if (firebaseBootingFallback) {
      patch = {
        suitability: this.assessHardwareSuitability(promptApiStatus),
        driver: LlmDriver.GEMINI,
        provider: LlmProvider.REMOTE,
        status: LlmStatus.AVAILABLE,
      };
    } else {
      patch = {
        suitability: this.assessHardwareSuitability(promptApiStatus),
        status: isAvailable
          ? isReadily && this.body?.hasActiveSession
            ? LlmStatus.READY
            : LlmStatus.AVAILABLE
          : LlmStatus.NOT_AVAILABLE,
      };
    }

    this.updateDisposition(patch);
  }

  private handlePromptApiProgress(signal: Signal): void {
    const payload = this.extractPayload<PromptApiProgressResult>(signal.value);
    const percentage = payload?.percentage ?? 0;
    const isDownloaded = percentage >= 100;

    this.updateDisposition({
      downloadProgress: percentage,
      downloadLoaded: payload?.loaded,
      downloadTotal: payload?.total,
      status: this.body?.hasActiveSession ? LlmStatus.READY : (isDownloaded ? LlmStatus.AVAILABLE : LlmStatus.DOWNLOADING),
    });
  }

  private handlePromptApiInferred(signal: Signal): void {
    const payload = this.extractPayload<PromptApiInferredResult>(signal.value);
    this.updateDisposition({
      lastResponse: payload?.text ?? '',
      lastInferenceSource: 'on_device',
      lastModel: undefined,
      pendingInferPayload: null,
      responseEventId: (this.body?.responseEventId ?? 0) + 1,
      status: LlmStatus.READY,
    });
  }

  private handlePromptApiSessionCreated(_signal: Signal): void {
    const pendingPrompt = this.body?.pendingStreamPrompt;
    const baseCreatedPatch: Partial<LlmBody> = {
      hasActiveSession: true,
      isCreatingSession: false,
      sessionRequested: false,
      forceRecreateSession: false,
      cloneFromBaseSession: false,
      resetBaseSession: false,
      sessionCreated: true,
      sessionCreatedEventId: (this.body?.sessionCreatedEventId ?? 0) + 1,
    };

    let patch: Partial<LlmBody>;
    if (pendingPrompt) {
      const nextExecutionId = (this.body?.activeStreamExecutionId ?? 0) + 1;
      console.log('[LlmUca] ✅ Sesión de Prompt API creada y calentada. Despachando inferencia stream encolada...');
      patch = {
        ...baseCreatedPatch,
        pendingStreamPrompt: undefined,
        lastPrompt: pendingPrompt,
        activeStreamExecutionId: nextExecutionId,
        status: LlmStatus.STREAMING,
      };
    } else {
      console.log('[LlmUca] ✅ Sesión de Prompt API creada y calentada con éxito. Transicionando LLM a READY.');
      patch = {
        ...baseCreatedPatch,
        ...this.buildReadyStatusUpdate(true),
      };
    }

    this.updateDisposition(patch);
  }

  private handlePromptApiQuota(signal: Signal): void {
    const payload = signal.value as PromptApiQuotaResult | undefined;
    if (payload) {
      this.pulse(SignalType.QUOTA, payload);
    }
  }

  private handlePromptApiStreamed(signal: Signal): void {
    const payload = signal.value as PromptApiStreamedResult | undefined;
    this.pipeIncomingStreamToTransformer(payload?.stream, 'Prompt API', false);
  }

  private pipeIncomingStreamToTransformer(
    stream: ReadableStream<string> | AsyncIterable<string> | undefined,
    sourceLabel: string,
    isFirebase: boolean,
  ): void {
    if (stream) {
      console.log(`[LlmUca] 🌊 Stream recibido desde ${sourceLabel}. Canalizando hacia StreamTransformer...`);
      const executionId = isFirebase
        ? this.body?.firebaseStreamExecutionId
        : this.body?.activeStreamExecutionId;
      const trackedStream =
        'getReader' in stream && typeof stream.getReader === 'function'
          ? this.wrapStreamWithCompletionTracker(stream, executionId, isFirebase)
          : stream;
      this.pulse(StreamTransformerSignalType.TRANSFORM, {
        stream: trackedStream,
        expectIntent: this.body?.expectIntent ?? true,
      });
    } else {
      console.warn(`[LlmUca] ⚠️ Stream recibido desde ${sourceLabel} sin ReadableStream válido.`);
    }
  }

  private wrapStreamWithCompletionTracker(
    sourceStream: ReadableStream<string>,
    executionId?: number,
    isFirebase = false,
  ): ReadableStream<string> {
    let completed = false;
    let reader: ReadableStreamDefaultReader<string> | null = null;
    const finalize = () => {
      if (!completed) {
        completed = true;
        const currentExecutionId = isFirebase
          ? this.body?.firebaseStreamExecutionId
          : this.body?.activeStreamExecutionId;
        const isCurrentStream = executionId === undefined || currentExecutionId === executionId;
        if (isCurrentStream && this.body?.status === LlmStatus.STREAMING) {
          console.log('[LlmUca] ✅ Stream completado. Transicionando status a READY.');
          this.updateDisposition(this.buildReadyStatusUpdate());
        }
      }
    };
    return new ReadableStream<string>({
      start() {
        reader = sourceStream.getReader();
      },
      async pull(controller) {
        if (!reader) {
          finalize();
          controller.close();
        } else {
          const { done, value } = await reader.read();
          if (done) {
            finalize();
            controller.close();
          } else {
            controller.enqueue(value);
          }
        }
      },
      async cancel(reason) {
        finalize();
        if (reader) {
          await reader.cancel(reason).catch(() => {});
        }
      },
    });
  }

  private handleStreamTransformerTransformed(signal: Signal): void {
    const payload = signal.value as StreamTransformerTransformedResult | undefined;
    if (payload?.stream) {
      const activeDriver = this.body?.resolvedDriver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
      const inferenceSource =
        activeDriver === LlmDriver.PROMPT_API
          ? ('on_device' as const)
          : this.body?.lastInferenceSource;
      console.log('[LlmUca] ✨ Stream transformado por StreamTransformer. Actualizando disposition para llm.streamed...', {
        hasSpeechStream: Boolean(payload.speechStream),
        hasChatStream: Boolean(payload.chatStream),
        driver: activeDriver,
      });

      this.updateDisposition({
        pendingFirebaseOperation: null,
        pendingStreamedResult: {
          stream: payload.stream,
          speechStream: payload.speechStream,
          chatStream: payload.chatStream,
          ...(inferenceSource ? { inferenceSource } : {}),
          driver: activeDriver,
        },
        streamedEventId: (this.body?.streamedEventId ?? 0) + 1,
      });
    }
  }

  private handleStreamTransformerActions(signal: Signal): void {
    const payload = this.extractPayload<StreamTransformerActionsResult>(signal.value);
    const actions = payload?.actions;
    if (Array.isArray(actions) && actions.length > 0) {
      const normalizedCalls: LlmToolCallResult[] = [];
      for (const action of actions) {
        const toolName = String(action?.name ?? action?.tool ?? '').trim();
        if (toolName) {
          const toolArgs = (action?.args ?? action?.params ?? action?.arguments ?? {}) as Record<string, unknown>;
          const callId =
            typeof action?.callId === 'string' && action.callId.trim().length > 0
              ? action.callId
              : `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          console.log('[LlmUca] 🎯 Acción WebMCP recibida por pulso desde StreamTransformer:', toolName, toolArgs);
          normalizedCalls.push({
            callId,
            name: toolName,
            args: toolArgs,
            tool: toolName,
            arguments: toolArgs,
          });
        }
      }
      if (normalizedCalls.length > 0) {
        const [firstCall, ...restCalls] = normalizedCalls;
        this.updateDisposition({
          pendingToolCall: firstCall,
          pendingToolCalls: restCalls,
          toolCallEventId: (this.body?.toolCallEventId ?? 0) + 1,
        });
      }
    }
  }

  private handleStreamTransformerIntent(signal: Signal): void {
    const intent = this.extractPayload<StreamTransformerIntentResult>(signal.value);
    const resolvedPurpose = String(intent?.purpose ?? '').trim();
    if (intent && typeof intent === 'object' && resolvedPurpose) {
      console.log('[LlmUca] 🧭 Intención recibida por pulso desde StreamTransformer:', intent);
      this.updateDisposition({
        pendingResolvedIntent: {
          purpose: resolvedPurpose,
          context: String(intent.context ?? '').trim(),
          ...(intent.workflowState ? { workflowState: intent.workflowState } : {}),
          ...(intent.state ? { state: intent.state } : {}),
          ...(intent.requirements ? { requirements: intent.requirements } : {}),
        },
        resolvedIntentEventId: (this.body?.resolvedIntentEventId ?? 0) + 1,
      });
    }
  }

  private handlePromptApiError(signal: Signal): void {
    const payload = this.extractPayload<PromptApiErrorResult>(signal.value);
    const isCreateSessionFailure = payload?.operation === 'create-session';
    const isStreamError = payload?.operation === 'stream';
    const policy = this.body?.policy ?? LlmRoutingPolicy.AUTO;
    const canPromoteToFirebase =
      isCreateSessionFailure &&
      policy !== LlmRoutingPolicy.LOCAL_ONLY &&
      Boolean(this.body?.firebaseReady || this.body?.firebaseConfigured) &&
      this.isNetworkOnline();

    if (canPromoteToFirebase) {
      const firebaseReady = Boolean(this.body?.firebaseReady);
      const pendingPrompt = this.body?.pendingStreamPrompt;
      console.warn('[LlmUca] ⚠️ Prompt API create-session falló; promoviendo sesión híbrida a Firebase AI:', payload);
      this.updateDisposition({
        suitability: this.assessHardwareSuitability('no'),
        driver: LlmDriver.GEMINI,
        provider: LlmProvider.REMOTE,
        resolvedDriver: LlmDriver.GEMINI,
        resolvedProvider: LlmProvider.REMOTE,
        hasActiveSession: firebaseReady,
        isCreatingSession: !firebaseReady,
        sessionRequested: !firebaseReady,
        forceRecreateSession: false,
        cloneFromBaseSession: false,
        resetBaseSession: false,
        sessionCreated: firebaseReady,
        ...(firebaseReady
          ? {
              sessionCreatedEventId: (this.body?.sessionCreatedEventId ?? 0) + 1,
              pendingStreamPrompt: undefined,
              ...(pendingPrompt
                ? {
                    lastPrompt: pendingPrompt,
                    pendingFirebaseOperation: 'stream' as const,
                    firebaseStreamExecutionId: (this.body?.firebaseStreamExecutionId ?? 0) + 1,
                    status: LlmStatus.STREAMING,
                  }
                : { status: LlmStatus.READY }),
            }
          : { status: LlmStatus.AVAILABLE }),
      });
    } else {
      const canRetryPending =
        isStreamError &&
        !this.body?.activeStreamAccumulated &&
        Boolean(this.body?.lastPrompt?.trim()) &&
        !this.body?.retriedLastPromptOnError;
      const nextSessionCreationId = isCreateSessionFailure
        ? this.body?.sessionCreationId
        : (this.body?.sessionCreationId ?? 0) + 1;

      console.warn(
        isCreateSessionFailure
          ? '[LlmUca] ❌ Fallo al crear sesión en Prompt API. Deteniendo reintento en bucle:'
          : canRetryPending
            ? '[LlmUca] ⚠️ Error en Prompt API sin salida. Recreando sesión y reintentando último turno automáticamente:'
            : '[LlmUca] ⚠️ Error en Prompt API recibido. Recreando sesión limpia para próximos turnos:',
        payload,
      );

      this.updateDisposition({
        hasActiveSession: false,
        isCreatingSession: !isCreateSessionFailure,
        sessionRequested: !isCreateSessionFailure,
        forceRecreateSession: !isCreateSessionFailure,
        cloneFromBaseSession: false,
        resetBaseSession: !isCreateSessionFailure,
        sessionCreated: false,
        pendingStreamPrompt: canRetryPending ? this.body?.lastPrompt : undefined,
        retriedLastPromptOnError: canRetryPending ? true : this.body?.retriedLastPromptOnError,
        ...(isCreateSessionFailure ? {} : { sessionCreationId: nextSessionCreationId }),
        lastError: {
          operation: payload?.operation ?? 'prompt-api',
          message: payload?.message ?? 'Unknown Prompt API error',
          code: payload?.code ?? 'PROMPT_API_ERROR',
        },
        status: LlmStatus.ERROR,
      });
    }
  }

  // --- Reacciones a Firebase AI Logic ---

  private handleFirebaseAiReady(signal: Signal): void {
    const payload = this.extractPayload<FirebaseAiReadyResult>(signal.value);
    const configured = Boolean(payload?.configured);
    const policy = this.body?.policy ?? LlmRoutingPolicy.AUTO;
    const promptApiStatus = this.body?.suitability?.promptApiStatus;
    const isOnline = this.isNetworkOnline();
    const shouldPromoteToPrimary =
      configured &&
      isOnline &&
      policy !== LlmRoutingPolicy.LOCAL_ONLY &&
      (policy === LlmRoutingPolicy.REMOTE_ONLY || promptApiStatus === 'no');
    const fulfillRequestedSession =
      shouldPromoteToPrimary &&
      Boolean(this.body?.sessionRequested && !this.body?.sessionCreated);

    this.updateDisposition({
      firebaseConfigured: configured,
      firebaseReady: configured,
      firebaseOnline: isOnline,
      lastModel: payload?.defaultModel ?? this.body?.lastModel,
      ...(shouldPromoteToPrimary
        ? {
            driver: LlmDriver.GEMINI,
            provider: LlmProvider.REMOTE,
            resolvedDriver: LlmDriver.GEMINI,
            resolvedProvider: LlmProvider.REMOTE,
            hasActiveSession: true,
            status: LlmStatus.READY,
          }
        : {}),
      ...(fulfillRequestedSession
        ? {
            isCreatingSession: false,
            sessionRequested: false,
            sessionCreated: true,
            sessionCreatedEventId: (this.body?.sessionCreatedEventId ?? 0) + 1,
          }
        : {}),
    });
  }

  private handleFirebaseAiAvailability(signal: Signal): void {
    const payload = this.extractPayload<FirebaseAiAvailabilityResult>(signal.value);
    const online = payload?.online ?? this.isNetworkOnline();
    this.updateDisposition({
      firebaseOnline: online,
      firebaseReady: Boolean(payload?.configured && payload?.cloudReady),
    });
  }

  private handleFirebaseAiInferred(signal: Signal): void {
    const payload = this.extractPayload<FirebaseAiInferredResult>(signal.value);
    const firstCall = payload?.functionCalls?.[0];
    const responseText = firstCall
      ? JSON.stringify({
          tool: firstCall.name,
          args: firstCall.args ?? {},
        })
      : (payload?.text ?? '');
    const metadata = payload?.usageMetadata;
    const promptTokens =
      typeof metadata?.promptTokenCount === 'number' ? metadata.promptTokenCount : undefined;
    const completionTokens =
      typeof metadata?.candidatesTokenCount === 'number' ? metadata.candidatesTokenCount : undefined;
    const totalTokens =
      typeof metadata?.totalTokenCount === 'number' ? metadata.totalTokenCount : undefined;

    this.updateDisposition({
      lastResponse: responseText,
      lastInferenceSource: payload?.inferenceSource,
      lastModel: payload?.model,
      pendingInferPayload: null,
      pendingFirebaseOperation: null,
      ...(promptTokens !== undefined || completionTokens !== undefined || totalTokens !== undefined
        ? {
            tokenUsage: {
              ...(promptTokens !== undefined ? { promptTokens } : {}),
              ...(completionTokens !== undefined ? { completionTokens } : {}),
              ...(totalTokens !== undefined ? { totalTokens } : {}),
            },
          }
        : {}),
      responseEventId: (this.body?.responseEventId ?? 0) + 1,
      status: LlmStatus.READY,
    });
  }

  private handleFirebaseAiStreamed(signal: Signal): void {
    const payload = signal.value as FirebaseAiStreamedResult | undefined;
    this.pipeIncomingStreamToTransformer(payload?.stream, 'Firebase AI', true);
  }

  private handleFirebaseAiError(signal: Signal): void {
    const payload = this.extractPayload<FirebaseAiErrorResult>(signal.value);
    const operation = payload?.operation ?? this.body?.pendingFirebaseOperation ?? 'firebase-ai';
    const policy = this.body?.policy ?? LlmRoutingPolicy.AUTO;
    const promptApiStatus = this.body?.suitability?.promptApiStatus;
    const canFallbackToPromptApi =
      policy !== LlmRoutingPolicy.REMOTE_ONLY && promptApiStatus !== 'no';

    let patch: Partial<LlmBody>;
    if (operation === 'configure' || operation === 'check-availability') {
      const promptApiUnavailable = promptApiStatus === 'no';
      const blockingConfigureError =
        policy === LlmRoutingPolicy.REMOTE_ONLY || promptApiUnavailable;
      patch = {
        firebaseReady: false,
        pendingFirebaseOperation: null,
        ...(blockingConfigureError
          ? {
              isCreatingSession: false,
              sessionRequested: false,
              lastError: {
                operation,
                message: payload?.message ?? 'Unknown Firebase AI configuration error',
                code: payload?.code ?? 'FIREBASE_AI_ERROR',
              },
              status: LlmStatus.ERROR,
            }
          : {}),
      };
    } else if (
      canFallbackToPromptApi &&
      operation === 'infer' &&
      Boolean(this.body?.pendingInferPayload)
    ) {
      console.warn('[LlmUca] ⚠️ Firebase AI infer falló; fallback automático a Prompt API local:', payload);
      patch = {
        resolvedDriver: LlmDriver.PROMPT_API,
        resolvedProvider: LlmProvider.LOCAL,
        pendingFirebaseOperation: null,
        activeInferExecutionId: (this.body?.activeInferExecutionId ?? 0) + 1,
        status: LlmStatus.INFERRING,
      };
    } else if (
      canFallbackToPromptApi &&
      operation === 'stream' &&
      Boolean(this.body?.lastPrompt?.trim()) &&
      !this.body?.activeStreamAccumulated
    ) {
      console.warn('[LlmUca] ⚠️ Firebase AI stream falló; fallback automático a Prompt API local:', payload);
      const hasSession = Boolean(this.body?.hasActiveSession);
      const needsSession = !hasSession && !this.body?.isCreatingSession;
      patch = {
        resolvedDriver: LlmDriver.PROMPT_API,
        resolvedProvider: LlmProvider.LOCAL,
        pendingFirebaseOperation: null,
        status: LlmStatus.STREAMING,
        ...(hasSession
          ? {
              activeStreamExecutionId: (this.body?.activeStreamExecutionId ?? 0) + 1,
            }
          : {
              pendingStreamPrompt: this.body?.lastPrompt,
              ...(needsSession
                ? {
                    forceRecreateSession: true,
                    sessionCreated: false,
                    sessionRequested: true,
                    isCreatingSession: true,
                    sessionCreationId: (this.body?.sessionCreationId ?? 0) + 1,
                  }
                : {}),
            }),
      };
    } else {
      patch = {
        pendingFirebaseOperation: null,
        isCreatingSession: false,
        sessionRequested: false,
        lastError: {
          operation,
          message: payload?.message ?? 'Unknown Firebase AI error',
          code: payload?.code ?? 'FIREBASE_AI_ERROR',
        },
        status: LlmStatus.ERROR,
      };
    }

    this.updateDisposition(patch);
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

  @onDispositionChanged<number>('appendFlushId')
  private onAppendFlushIdChanged(flushId?: number): void {
    const content = this.body?.pendingAppendFlushText;
    if (flushId && content && this.body?.hasActiveSession) {
      console.log(`[LlmUca] 📤 Drenando appends pendientes hacia Prompt API (flushId: ${flushId})...`);
      this.pulse(PromptApiSignalType.APPEND, {
        content,
        role: 'user',
      });
    }
  }

  @onDispositionChanged<number>('streamedEventId')
  private onStreamedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingStreamedResult) {
      this.pulse(SignalType.STREAMED, this.body.pendingStreamedResult);
    }
  }

  @onDispositionChanged<number>('availabilityCheckId')
  private onAvailabilityCheckIdChanged(checkId?: number): void {
    if (checkId) {
      this.pulse(PromptApiSignalType.CHECK_AVAILABILITY, {});
    }
  }

  @onDispositionChanged<number>('toolCallEventId')
  private onToolCallEventIdChanged(eventId?: number): void {
    const call = this.body?.pendingToolCall;
    if (eventId && call) {
      this.pulse(SignalType.CALL, {
        ...call,
        supported: true,
      });
    }
  }

  @onDispositionChanged<number>('resolvedIntentEventId')
  private onResolvedIntentEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingResolvedIntent) {
      this.pulse(SignalType.INTENT, this.body.pendingResolvedIntent);
    }
  }

  @onDispositionChanged<number>('activeInferExecutionId')
  private onInferExecutionIdChanged(executionId?: number): void {
    const payload = this.body?.pendingInferPayload;
    const effectiveDriver =
      this.body?.resolvedDriver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
    if (executionId && payload && effectiveDriver === LlmDriver.PROMPT_API) {
      console.log(`[LlmUca] 🚀 Despachando inferencia puntual a Prompt API (executionId: ${executionId}, freshClone: ${Boolean(payload.useFreshClone)})...`);
      this.pulse(PromptApiSignalType.INFER, {
        prompt: payload.prompt,
        systemInstruction: payload.systemInstruction ?? this.body?.systemInstruction,
        initialPrompts: payload.initialPrompts ?? this.body?.initialPrompts,
        language: payload.language ?? this.body?.language,
        temperature: payload.temperature ?? this.body?.temperature,
        topK: payload.topK ?? this.body?.topK,
        responseConstraint: payload.responseConstraint,
        omitResponseConstraintInput: payload.omitResponseConstraintInput,
        useFreshClone: payload.useFreshClone,
        ...(payload.imageDataUrl ? { imageDataUrl: payload.imageDataUrl } : {}),
      });
    }
  }

  @onDispositionChanged<number>('activeStreamExecutionId')
  private onStreamExecutionIdChanged(executionId?: number): void {
    const effectiveDriver =
      this.body?.resolvedDriver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
    if (executionId && effectiveDriver === LlmDriver.PROMPT_API) {
      console.log(`[LlmUca] 🚀 Despachando inferencia stream a Prompt API (executionId: ${executionId})...`);
      this.pulse(PromptApiSignalType.STREAM, {
        prompt: this.body?.lastPrompt ?? '',
        systemInstruction: this.body?.systemInstruction,
        initialPrompts: this.body?.initialPrompts,
        language: this.body?.language,
        temperature: this.body?.temperature,
        topK: this.body?.topK,
        responseConstraint: this.body?.responseConstraint,
        omitResponseConstraintInput: this.body?.omitResponseConstraintInput,
      });
    }
  }

  @onDispositionChanged<number>('sessionCreationId')
  private onSessionCreationIdChanged(creationId?: number): void {
    if (creationId && (this.body?.driver ?? LlmDriver.PROMPT_API) === LlmDriver.PROMPT_API) {
      console.log(`[LlmUca] 🏗️ Despachando creación de sesión a Prompt API (creationId: ${creationId}, force: ${Boolean(this.body?.forceRecreateSession)})...`);
      this.pulse(PromptApiSignalType.CREATE_SESSION, {
        systemInstruction: this.body?.systemInstruction,
        initialPrompts: this.body?.initialPrompts,
        ...(this.body?.seedPrompts?.length ? { seedPrompts: this.body.seedPrompts } : {}),
        language: this.body?.language,
        temperature: this.body?.temperature,
        topK: this.body?.topK,
        force: Boolean(this.body?.forceRecreateSession),
        cloneFromBase: Boolean(this.body?.cloneFromBaseSession),
        resetBase: Boolean(this.body?.resetBaseSession),
        isolatedBridge: Boolean(this.body?.isolatedBridge),
      });
    }
  }

  @onDispositionChanged<number>('cancelExecutionId')
  private onCancelExecutionIdChanged(cancelId?: number): void {
    const effectiveDriver =
      this.body?.resolvedDriver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
    if (cancelId && effectiveDriver === LlmDriver.PROMPT_API) {
      this.pulse(PromptApiSignalType.ABORT, {});
    }
  }

  @onDispositionChanged<number>('firebaseConfigureExecutionId')
  private onFirebaseConfigureExecutionIdChanged(executionId?: number): void {
    const buildConfig = getFirebaseBuildConfig();
    if (executionId && buildConfig) {
      this.pulse(FirebaseAiSignalType.CONFIGURE, buildConfig);
    }
  }

  @onDispositionChanged<number>('firebaseInferExecutionId')
  private onFirebaseInferExecutionIdChanged(executionId?: number): void {
    const payload = this.body?.pendingInferPayload;
    if (executionId && payload) {
      const tools = payload.tools;
      const hasTools = Boolean(tools?.length);
      const effectiveIntent = payload.intent ?? this.body?.lastIntent;
      const history = this.toFirebaseHistory(
        payload.initialPrompts ?? this.body?.initialPrompts,
      );
      const systemInstruction = payload.systemInstruction ?? this.body?.systemInstruction;
      const temperature = payload.temperature ?? this.body?.temperature;
      const topK = payload.topK ?? this.body?.topK;
      const language = payload.language ?? this.body?.language;

      console.log(`[LlmUca] ☁️ Despachando inferencia puntual a Firebase AI (executionId: ${executionId}, tools: ${tools?.length ?? 0})...`);
      this.pulse(FirebaseAiSignalType.INFER, {
        prompt: payload.prompt,
        ...(systemInstruction ? { systemInstruction } : {}),
        ...(history ? { history } : {}),
        ...(this.body?.model ? { model: this.body.model } : {}),
        mode: this.resolveFirebaseMode(effectiveIntent, hasTools),
        ...(temperature !== undefined ? { temperature } : {}),
        ...(topK !== undefined ? { topK } : {}),
        ...(payload.maxTokens ? { maxOutputTokens: payload.maxTokens } : {}),
        ...(!hasTools && payload.responseConstraint
          ? { responseJsonSchema: payload.responseConstraint }
          : {}),
        ...(hasTools && tools
          ? {
              tools,
              functionCallingMode:
                effectiveIntent === LlmIntent.TOOLING
                  ? FirebaseAiFunctionCallingMode.ANY
                  : FirebaseAiFunctionCallingMode.AUTO,
              allowedFunctionNames: tools.map((tool) => tool.name),
            }
          : {}),
        ...(payload.imageDataUrl ? { imageDataUrl: payload.imageDataUrl } : {}),
        ...(language ? { language } : {}),
      });
    }
  }

  @onDispositionChanged<number>('firebaseStreamExecutionId')
  private onFirebaseStreamExecutionIdChanged(executionId?: number): void {
    const prompt = this.body?.lastPrompt;
    if (executionId && prompt) {
      const history = this.toFirebaseHistory(
        this.body?.initialPrompts,
        this.body?.pendingAppends,
      );
      console.log(`[LlmUca] ☁️ Despachando inferencia stream a Firebase AI (executionId: ${executionId})...`);
      this.pulse(FirebaseAiSignalType.STREAM, {
        prompt,
        ...(this.body?.systemInstruction ? { systemInstruction: this.body.systemInstruction } : {}),
        ...(history ? { history } : {}),
        ...(this.body?.model ? { model: this.body.model } : {}),
        mode: this.resolveFirebaseMode(this.body?.lastIntent, false),
        ...(this.body?.temperature !== undefined ? { temperature: this.body.temperature } : {}),
        ...(this.body?.topK !== undefined ? { topK: this.body.topK } : {}),
        ...(this.body?.responseConstraint ? { responseJsonSchema: this.body.responseConstraint } : {}),
        ...(this.body?.language ? { language: this.body.language } : {}),
      });
    }
  }

  @onDispositionChanged<number>('firebaseCancelExecutionId')
  private onFirebaseCancelExecutionIdChanged(cancelId?: number): void {
    if (cancelId) {
      this.pulse(FirebaseAiSignalType.ABORT, {});
    }
  }

  @onDispositionChanged<number>('sessionCreatedEventId')
  private onSessionCreated(eventId?: number): void {
    if (eventId) {
      this.pulse(SignalType.SESSION_CREATED, {
        created: true,
        driver: this.body?.driver ?? LlmDriver.PROMPT_API,
        timestamp: Date.now(),
      });
    }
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
    if ((this.body?.driver ?? LlmDriver.PROMPT_API) === LlmDriver.PROMPT_API) {
      this.pulse(PromptApiSignalType.DOWNLOAD, {});
    }
  }

  @onDispositionPresent<number>('downloadProgress')
  private onDownloadProgress(percentage: number): void {
    this.pulse(SignalType.PROGRESS, {
      percentage,
      loaded: this.body?.downloadLoaded ?? percentage,
      total: this.body?.downloadTotal ?? 100,
    });
  }

  @onDispositionChanged<number>('responseEventId')
  private onLastResponse(eventId?: number): void {
    if (eventId) {
      const responseDriver = this.body?.resolvedDriver ?? this.body?.driver;
      this.pulse(SignalType.RESPONSE, {
        text: this.body?.lastResponse ?? '',
        status: 'complete',
        usage: this.body?.tokenUsage,
        ...(this.body?.lastInferenceSource ? { inferenceSource: this.body.lastInferenceSource } : {}),
        ...(responseDriver ? { driver: responseDriver } : {}),
        ...(this.body?.lastModel ? { model: this.body.lastModel } : {}),
      });
    }
  }

  @onDispositionPresent<string>('activeStreamAccumulated')
  private onActiveStreamAccumulated(accumulated: string): void {
    this.pulse(SignalType.STREAM_CHUNK, {
      chunk: accumulated,
      accumulated,
      done: this.body?.status === LlmStatus.READY,
    });
  }

  @onDispositionChanged<LlmToolCall | undefined>('activeToolCall')
  private onActiveToolCall(call?: LlmToolCall): void {
    if (call) {
      this.pulse(SignalType.CALL, {
        callId: call.callId,
        name: call.name ?? call.tool,
        args: call.args ?? call.arguments,
        tool: call.tool,
        arguments: call.arguments,
        supported: call.supported ?? true,
        rawCallText: call.rawCallText,
      });
    }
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
    if (!this.body?.isolatedBridge) {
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
}

export default LlmUca;

