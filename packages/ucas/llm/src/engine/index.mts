import {
  Uca,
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
  createObservedTextStream,
  SignalType as StreamTransformerSignalType,
  DataType as StreamTransformerDataType,
} from '@nhiko/capability-stream-transformer/engine';
import type {
  StreamTransformerFieldsResult,
  StreamTransformerItemResult,
  StreamTransformerTransformedResult,
} from '@nhiko/capability-stream-transformer/types';
import {
  EngineFirebaseAi,
} from '@nhiko/capability-firebase-ai/engine';
import {
  DEFAULT_FIREBASE_FAST_MODEL,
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
  EnginePromptApi,
} from '@nhiko/capability-prompt-api/engine';
import {
  SignalType as PromptApiSignalType,
  DataType as PromptApiDataType,
} from '@nhiko/capability-prompt-api/constants';
import type {
  PromptApiAvailabilityResult,
  PromptApiProgressResult,
  PromptApiInferredResult,
  PromptApiStreamedResult,
  PromptApiSessionCreatedResult,
  PromptApiQuotaResult,
  PromptApiErrorResult,
} from '@nhiko/capability-prompt-api/types';
import {
  __ID__,
  MAX_CLOUD_HISTORY_MESSAGES,
  SignalType,
  DataType,
  LlmStatus,
  LlmProvider,
  LlmDriver,
  LlmRoutingPolicy,
  LlmIntent,
  LLM_INTENT_PARAMETER_PROFILES,
  type LlmIntentParameterProfile,
  LlmSuitabilityScore,
  LlmRecommendation,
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
  llmCancelPayloadSchema,
  llmClearPayloadSchema,
  llmDestroyPayloadSchema,
  llmStatusResultSchema,
  llmProgressResultSchema,
  llmSessionCreatedResultSchema,
  llmResponseResultSchema,
  llmStreamedResultSchema,
  llmItemResultSchema,
  llmFieldsResultSchema,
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
  LlmInferPayload,
  LlmPendingAppendFlush,
  LlmPendingAvailabilityCheck,
  LlmPendingError,
  LlmPendingFields,
  LlmPendingFirebaseCancel,
  LlmPendingFirebaseConfigure,
  LlmPendingFirebaseInfer,
  LlmPendingFirebaseStream,
  LlmPendingItem,
  LlmPendingPromptApiCancel,
  LlmPendingPromptApiInfer,
  LlmPendingPromptApiStream,
  LlmPendingPublishedStatus,
  LlmPendingResponse,
  LlmPendingSessionCreated,
  LlmPendingSessionCreation,
  LlmPendingStreamed,
  LlmStreamPayload,
  LlmAppendPayload,
  LlmCancelPayload,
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
      this.addToCatalog(EnginePromptApi, { source: `${this.id}:${EnginePromptApi.__ID__}` }),
      this.addToCatalog(EngineFirebaseAi, { source: `${this.id}:${EngineFirebaseAi.__ID__}` }),
    ];
  }

  static override disposition: Disposition<LlmBody> = {
    aim: {
      description: LlmUca.AIM,
      body: {} as LlmBody,
    },
    reactTo: [
      SignalType.CONFIGURE,
      SignalType.AVAILABLE,
      SignalType.DOWNLOAD,
      SignalType.CREATE_SESSION,
      SignalType.INFER,
      SignalType.STREAM,
      SignalType.APPEND,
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
      StreamTransformerSignalType.TRANSFORMED,
      StreamTransformerSignalType.ITEM,
      StreamTransformerSignalType.FIELDS,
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
        signal: StreamTransformerSignalType.ITEM,
        type: StreamTransformerDataType.ITEM_RESULT,
        description: 'React to streamed top-level array item parsed by StreamTransformer',
        handler: LlmUca.prototype.handleStreamTransformerItem,
      },
      {
        signal: StreamTransformerSignalType.FIELDS,
        type: StreamTransformerDataType.FIELDS_RESULT,
        description: 'React to resolved top-level fields from StreamTransformer',
        handler: LlmUca.prototype.handleStreamTransformerFields,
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
        signal: SignalType.ITEM,
        type: DataType.ITEM_RESULT,
        schema: llmItemResultSchema,
        description: 'Emit domain-agnostic streamed array item parsed by StreamTransformer',
      },
      {
        signal: SignalType.FIELDS,
        type: DataType.FIELDS_RESULT,
        schema: llmFieldsResultSchema,
        description: 'Resolved schema-driven top-level fields emitted upon stream completion',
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

  private buildLazyFirebaseConfigurePatch(
    policy: LlmRoutingPolicyValue,
    commandSeq: number,
    timestamp: number,
  ): Partial<LlmBody> {
    const shouldConfigure = Boolean(
      policy !== LlmRoutingPolicy.LOCAL_ONLY &&
        !this.body?.firebaseConfigured &&
        getFirebaseBuildConfig(),
    );
    return shouldConfigure
      ? {
          firebaseConfigured: true,
          nextCommandSeq: commandSeq,
          pendingFirebaseConfigure: {
            seq: commandSeq,
            timestamp,
          },
        }
      : {};
  }

  // --- Métodos de Enrutamiento e Idoneidad de Hardware ---

  private resolveHardwareScoreAndRecommendation(
    ramGb: number,
    hasWebGpu: boolean,
    promptApiStatus: LlmSuitability['promptApiStatus'],
  ): { score: LlmSuitabilityScoreValue; recommendation: LlmRecommendationValue } {
    const canRunLocal = promptApiStatus !== 'no';
    const isIdeal = canRunLocal && hasWebGpu && (ramGb === 0 || ramGb >= 8);
    const isAdequate = canRunLocal && (ramGb === 0 || ramGb >= 8 || hasWebGpu);
    return isIdeal
      ? { score: LlmSuitabilityScore.IDEAL, recommendation: LlmRecommendation.PROMPT_API }
      : isAdequate
        ? { score: LlmSuitabilityScore.ADEQUATE, recommendation: LlmRecommendation.PROMPT_API }
        : {
            score: LlmSuitabilityScore.INSUFFICIENT,
            recommendation: LlmRecommendation.REMOTE_FALLBACK,
          };
  }

  private assessHardwareSuitability(
    reportedPromptApiStatus?: LlmSuitability['promptApiStatus'],
  ): LlmSuitability {
    const hasWebGpu = this.body?.suitability?.hasWebGpu ?? false;
    const ramGb = this.body?.suitability?.ramGb ?? 0;
    const promptApiStatus =
      reportedPromptApiStatus ??
      this.body?.suitability?.promptApiStatus ??
      'after-download';
    const freeStorageMb = this.body?.suitability?.freeStorageMb ?? 0;
    const isLocalFeasible = promptApiStatus !== 'no' && (ramGb === 0 || ramGb >= 4 || hasWebGpu);
    const { score, recommendation } = this.resolveHardwareScoreAndRecommendation(
      ramGb,
      hasWebGpu,
      promptApiStatus,
    );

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
    const online = this.body?.firebaseOnline ?? true;
    return online;
  }

  private resolveFirebaseMode(
    intent?: LlmIntentValue,
    hasTools?: boolean,
  ): (typeof FirebaseAiInferenceMode)[keyof typeof FirebaseAiInferenceMode] {
    const policy = this.body?.policy ?? LlmRoutingPolicy.AUTO;
    return hasTools || intent === LlmIntent.TOOLING
      ? FirebaseAiInferenceMode.ONLY_IN_CLOUD
      : policy === LlmRoutingPolicy.LOCAL_ONLY || intent === LlmIntent.PRIVATE
        ? FirebaseAiInferenceMode.ONLY_ON_DEVICE
        : policy === LlmRoutingPolicy.LOCAL_FIRST || policy === LlmRoutingPolicy.AUTO
          ? FirebaseAiInferenceMode.PREFER_ON_DEVICE
          : FirebaseAiInferenceMode.PREFER_IN_CLOUD;
  }

  private compactCloudHistoryPrompt(rawPrompt: string): string {
    const compacted = rawPrompt.replace(/\n{3,}/g, '\n\n').trim();
    const maxChars = 4000;
    const result =
      compacted.length > maxChars ? `${compacted.slice(0, maxChars)}…` : compacted;
    return result;
  }

  private normalizeCloudHistory(entries?: LlmInitialMessage[]): LlmInitialMessage[] {
    const merged: LlmInitialMessage[] = [];
    for (const entry of entries ?? []) {
      const content = entry.content?.trim();
      if (!content || entry.role === 'system') continue;
      const role: 'user' | 'assistant' = entry.role === 'assistant' ? 'assistant' : 'user';
      const last = merged[merged.length - 1];
      if (last && last.role === role) {
        merged[merged.length - 1] = { role, content: `${last.content}\n\n${content}` };
      } else {
        merged.push({ role, content });
      }
    }
    const trimmed = merged.slice(-MAX_CLOUD_HISTORY_MESSAGES);
    const firstUserIdx = trimmed.findIndex((item) => item.role === 'user');
    return firstUserIdx >= 0 ? trimmed.slice(firstUserIdx) : [];
  }

  private toFirebaseHistory(
    initialPrompts?: LlmInitialMessage[],
    appendContext?: string[],
  ): Array<{ role: 'user' | 'model' | 'system'; content: string }> | undefined {
    const turns: Array<{ role: 'user' | 'model' | 'system'; content: string }> = [];
    for (const turn of initialPrompts ?? []) {
      turns.push({
        role: turn.role === 'assistant' ? 'model' : turn.role,
        content: turn.content,
      });
    }
    for (const text of appendContext ?? []) {
      if (text.trim()) {
        turns.push({ role: 'user', content: text });
      }
    }
    const result = turns.length > 0 ? turns : undefined;
    return result;
  }

  private resolveDefaultPolicyRouting(
    requestedIntent: LlmIntentValue,
    hasTools: boolean | undefined,
    canUseFirebase: boolean,
    promptApiStatus: string | undefined,
  ): { driver: LlmDriverValue; provider: LlmProviderValue } {
    const isCloudIntent =
      requestedIntent === LlmIntent.TOOLING || requestedIntent === LlmIntent.REASONING || hasTools;
    const isFastLocalIntent =
      requestedIntent === LlmIntent.FAST ||
      requestedIntent === LlmIntent.CONVERSATIONAL ||
      requestedIntent === LlmIntent.AUTO;
    const currentRouting = {
      driver: this.body?.driver ?? LlmDriver.PROMPT_API,
      provider: this.body?.provider ?? LlmProvider.LOCAL,
    };
    return isCloudIntent
      ? canUseFirebase
        ? { driver: LlmDriver.GEMINI, provider: LlmProvider.REMOTE }
        : { driver: LlmDriver.PROMPT_API, provider: LlmProvider.LOCAL }
      : isFastLocalIntent
        ? promptApiStatus === 'no' && canUseFirebase
          ? { driver: LlmDriver.GEMINI, provider: LlmProvider.REMOTE }
          : { driver: LlmDriver.PROMPT_API, provider: LlmProvider.LOCAL }
        : currentRouting;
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
    const canUseCloudFirst = Boolean(
      (this.body?.firebaseReady || this.body?.firebaseConfigured) && isOnline,
    );

    return policy === LlmRoutingPolicy.LOCAL_ONLY || requestedIntent === LlmIntent.PRIVATE
      ? { driver: LlmDriver.PROMPT_API, provider: LlmProvider.LOCAL }
      : policy === LlmRoutingPolicy.REMOTE_ONLY
        ? { driver: LlmDriver.GEMINI, provider: LlmProvider.REMOTE }
        : policy === LlmRoutingPolicy.REMOTE_FIRST
          ? canUseCloudFirst
            ? { driver: LlmDriver.GEMINI, provider: LlmProvider.REMOTE }
            : { driver: LlmDriver.PROMPT_API, provider: LlmProvider.LOCAL }
          : this.resolveDefaultPolicyRouting(
              requestedIntent,
              hasTools,
              canUseFirebase,
              promptApiStatus,
            );
  }

  private resolveConfiguredDriverAndProvider(
    payload: LlmConfigurePayload | undefined,
    policy: LlmRoutingPolicyValue,
    canUseCloudFirst: boolean,
    firebaseFallbackActive: boolean,
  ): { provider: LlmProviderValue; driver: LlmDriverValue } {
    const fallbackProvider = payload?.provider ?? this.body?.provider ?? LlmProvider.LOCAL;
    const fallbackDriver = payload?.driver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
    const shouldForceRemote =
      policy === LlmRoutingPolicy.REMOTE_ONLY ||
      canUseCloudFirst ||
      (!payload?.driver && firebaseFallbackActive);
    const shouldForceLocalFirst = policy === LlmRoutingPolicy.LOCAL_FIRST && !payload?.driver;

    return policy === LlmRoutingPolicy.LOCAL_ONLY
      ? {
          provider: payload?.provider ?? LlmProvider.LOCAL,
          driver: payload?.driver ?? LlmDriver.PROMPT_API,
        }
      : shouldForceRemote
        ? { provider: LlmProvider.REMOTE, driver: LlmDriver.GEMINI }
        : shouldForceLocalFirst
          ? { provider: LlmProvider.LOCAL, driver: LlmDriver.PROMPT_API }
          : { provider: fallbackProvider, driver: fallbackDriver };
  }

  // --- Handlers de entrada (1 Handler = 1 Pulso vía updateDisposition atómico) ---

  private handleConfigure(signal: Signal): void {
    const payload = this.extractPayload<LlmConfigurePayload>(signal.value);
    const policy = payload?.policy ?? this.body?.policy ?? LlmRoutingPolicy.AUTO;
    const commandSeq = (this.body?.nextCommandSeq ?? 0) + 1;
    const timestamp = Date.now();
    const firebaseConfigurePatch = this.buildLazyFirebaseConfigurePatch(
      policy,
      commandSeq,
      timestamp,
    );
    const firebaseConfigured = Boolean(
      this.body?.firebaseConfigured || firebaseConfigurePatch.firebaseConfigured,
    );
    const promptApiStatus = this.body?.suitability?.promptApiStatus;
    const isOnline = this.body?.firebaseOnline ?? this.isNetworkOnline();
    const canUseCloudFirst =
      policy === LlmRoutingPolicy.REMOTE_FIRST &&
      Boolean(this.body?.firebaseReady || firebaseConfigured) &&
      isOnline;
    const firebaseFallbackActive =
      policy !== LlmRoutingPolicy.LOCAL_ONLY &&
      promptApiStatus === 'no' &&
      Boolean(this.body?.firebaseReady) &&
      isOnline;
    const { provider, driver } = this.resolveConfiguredDriverAndProvider(
      payload,
      policy,
      canUseCloudFirst,
      firebaseFallbackActive,
    );

    const isGeminiReady = driver === LlmDriver.GEMINI && Boolean(this.body?.firebaseReady);
    const switchingAwayFromActiveFirebase =
      driver !== LlmDriver.GEMINI && Boolean(this.body?.pendingFirebaseOperation);
    const cleared = this.buildClearedPendingSlotsPatch();
    const patch: Partial<LlmBody> = {
      ...cleared,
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
      thinkingLevel: payload?.thinkingLevel ?? this.body?.thinkingLevel,
      isolatedBridge: payload?.isolatedBridge ?? this.body?.isolatedBridge,
      ...(switchingAwayFromActiveFirebase
        ? {
            resolvedDriver: driver,
            resolvedProvider: provider,
            pendingFirebaseOperation: null,
            nextCommandSeq: commandSeq,
            pendingFirebaseCancel: {
              seq: commandSeq,
              timestamp,
            },
          }
        : {}),
      ...(isGeminiReady ? { hasActiveSession: true } : {}),
      ...firebaseConfigurePatch,
      status: isGeminiReady ? LlmStatus.READY : LlmStatus.AVAILABLE,
    };
    const nextPatch = this.withPublishedStatusPatch(patch);
    this.updateDisposition(nextPatch);
  }

  private handleAvailable(signal: Signal): void {
    const payload = this.extractPayload<LlmAvailablePayload>(signal.value);
    const policy = this.body?.policy ?? LlmRoutingPolicy.AUTO;
    const commandSeq = (this.body?.nextCommandSeq ?? 0) + 1;
    const timestamp = Date.now();
    const firebaseConfigurePatch = this.buildLazyFirebaseConfigurePatch(
      policy,
      commandSeq,
      timestamp,
    );
    const suitability = this.assessHardwareSuitability();
    const cleared = this.buildClearedPendingSlotsPatch();
    const patch: Partial<LlmBody> = {
      ...cleared,
      driver: payload?.driver ?? this.body?.driver ?? LlmDriver.PROMPT_API,
      suitability,
      nextCommandSeq: commandSeq,
      pendingAvailabilityCheck: {
        seq: commandSeq,
        timestamp,
      },
      ...firebaseConfigurePatch,
      status: LlmStatus.AVAILABLE,
    };
    const nextPatch = this.withPublishedStatusPatch(patch);
    this.updateDisposition(nextPatch);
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
    const cleared = this.buildClearedPendingSlotsPatch();
    const patch: Partial<LlmBody> = {
      ...cleared,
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
    };
    const nextPatch = this.withPublishedStatusPatch(patch);
    this.updateDisposition(nextPatch);
  }

  private handleCreateSession(signal: Signal): void {
    const payload = this.extractPayload<LlmCreateSessionPayload>(signal.value);
    const policy = payload?.policy ?? this.body?.policy ?? LlmRoutingPolicy.AUTO;
    const commandSeq = (this.body?.nextCommandSeq ?? 0) + 1;
    const timestamp = Date.now();
    const firebaseConfigurePatch = this.buildLazyFirebaseConfigurePatch(
      policy,
      commandSeq,
      timestamp,
    );
    const firebaseConfigured = Boolean(
      this.body?.firebaseConfigured || firebaseConfigurePatch.firebaseConfigured,
    );
    const promptApiStatus = this.body?.suitability?.promptApiStatus;
    const isOnline = this.body?.firebaseOnline ?? this.isNetworkOnline();
    const useGeminiSession =
      (this.body?.driver === LlmDriver.GEMINI &&
        policy !== LlmRoutingPolicy.LOCAL_ONLY &&
        policy !== LlmRoutingPolicy.LOCAL_FIRST) ||
      policy === LlmRoutingPolicy.REMOTE_ONLY ||
      (policy === LlmRoutingPolicy.REMOTE_FIRST &&
        Boolean(this.body?.firebaseReady || firebaseConfigured) &&
        isOnline) ||
      (policy !== LlmRoutingPolicy.LOCAL_ONLY &&
        promptApiStatus === 'no' &&
        Boolean(this.body?.firebaseReady || firebaseConfigured) &&
        isOnline);

    const initialHistorySeed = payload?.seedPrompts?.length
      ? payload.seedPrompts
      : (payload?.initialPrompts ?? this.body?.initialPrompts ?? []);
    const cleared = this.buildClearedPendingSlotsPatch();
    const commonPatch: Partial<LlmBody> = {
      ...cleared,
      policy,
      systemInstruction: payload?.systemInstruction ?? this.body?.systemInstruction,
      initialPrompts: payload?.initialPrompts ?? this.body?.initialPrompts,
      seedPrompts: payload?.seedPrompts ?? [],
      cloudHistory: this.normalizeCloudHistory(initialHistorySeed),
      pendingAppends: [],
      language: payload?.language ?? this.body?.language,
      temperature: payload?.temperature ?? this.body?.temperature,
      topK: payload?.topK ?? this.body?.topK,
      isolatedBridge: payload?.isolatedBridge ?? this.body?.isolatedBridge,
      ...firebaseConfigurePatch,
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
        pendingSessionCreated: {
          created: true,
          driver: LlmDriver.GEMINI,
          timestamp,
        },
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
      const invalidatesActiveSession = Boolean(
        payload?.force || payload?.resetBase || payload?.cloneFromBase,
      );
      patch = {
        ...commonPatch,
        driver: LlmDriver.PROMPT_API,
        provider: LlmProvider.LOCAL,
        forceRecreateSession: Boolean(payload?.force),
        cloneFromBaseSession: Boolean(payload?.cloneFromBase),
        resetBaseSession: Boolean(payload?.resetBase),
        ...(invalidatesActiveSession ? { hasActiveSession: false } : {}),
        sessionCreated: false,
        isCreatingSession: true,
        sessionRequested: true,
        nextCommandSeq: commandSeq,
        pendingSessionCreation: {
          seq: commandSeq,
          timestamp,
        },
      };
    }

    const nextPatch = this.withPublishedStatusPatch(patch);
    this.updateDisposition(nextPatch);
  }

  private handleInfer(signal: Signal): void {
    const payload = this.extractPayload<LlmInferPayload>(signal.value);
    const { driver, provider } = this.resolveRouting(
      payload?.intent,
      Boolean(payload?.tools?.length),
    );
    const isGemini = driver === LlmDriver.GEMINI;
    const skipPendingAppends = Boolean(payload?.useFreshClone || payload?.adoptDraftClone);
    const queuedAppends = skipPendingAppends ? [] : (this.body?.pendingAppends ?? []);
    const shouldFlushPromptApiAppends =
      !isGemini && queuedAppends.length > 0 && Boolean(this.body?.hasActiveSession);
    const shouldInlinePromptApiAppends =
      !isGemini && queuedAppends.length > 0 && !this.body?.hasActiveSession;
    const needsLocalColdStartClone = !isGemini && !this.body?.hasActiveSession;
    const effectivePayload: LlmInferPayload | null = payload
      ? shouldInlinePromptApiAppends || needsLocalColdStartClone
        ? {
            ...payload,
            ...(shouldInlinePromptApiAppends
              ? { prompt: `${queuedAppends.join('\n')}\n\n${payload.prompt}` }
              : {}),
            ...(needsLocalColdStartClone ? { useFreshClone: true } : {}),
          }
        : payload
      : null;

    const commandSeq = (this.body?.nextCommandSeq ?? 0) + 1;
    const timestamp = Date.now();
    const cleared = this.buildClearedPendingSlotsPatch();
    const appendFlushPatch: Partial<LlmBody> = shouldFlushPromptApiAppends
      ? {
          pendingAppends: [],
          nextCommandSeq: commandSeq,
          pendingAppendFlush: {
            content: queuedAppends.join('\n'),
            role: 'user',
            useFreshClone: false,
            resetDraftClone: false,
            seq: commandSeq,
            timestamp,
          },
        }
      : {
          ...(shouldInlinePromptApiAppends ? { pendingAppends: [] } : {}),
        };
    const abortStaleFirebasePatch: Partial<LlmBody> =
      effectivePayload && isGemini && this.body?.pendingFirebaseOperation
        ? {
            nextCommandSeq: commandSeq,
            pendingFirebaseCancel: {
              seq: commandSeq,
              timestamp,
            },
          }
        : {};
    const nextFirebaseInferSeq = (this.body?.nextFirebaseInferSeq ?? 0) + 1;
    const inferTriggerPatch: Partial<LlmBody> =
      effectivePayload && isGemini
        ? {
            nextFirebaseInferSeq,
            pendingFirebaseInfer: {
              requestId: `fb_infer_${nextFirebaseInferSeq}`,
              payload: effectivePayload,
              timestamp,
            },
          }
        : effectivePayload
          ? {
              nextCommandSeq: commandSeq,
              pendingPromptApiInfer: {
                seq: commandSeq,
                payload: effectivePayload,
                timestamp,
              },
            }
          : {};

    const patch: Partial<LlmBody> = {
      ...cleared,
      ...abortStaleFirebasePatch,
      lastPrompt: effectivePayload?.prompt,
      lastIntent: effectivePayload?.intent,
      isolatedBridge: effectivePayload?.isolatedBridge ?? this.body?.isolatedBridge,
      resolvedDriver: driver,
      resolvedProvider: provider,
      responseConstraint: effectivePayload?.responseConstraint,
      omitResponseConstraintInput: effectivePayload?.omitResponseConstraintInput,
      pendingInferPayload: effectivePayload,
      pendingFirebaseOperation: effectivePayload && isGemini ? 'infer' : null,
      ...appendFlushPatch,
      ...inferTriggerPatch,
      status: LlmStatus.INFERRING,
    };
    const nextPatch = this.withPublishedStatusPatch(patch);
    this.updateDisposition(nextPatch);
  }

  private handleStream(signal: Signal): void {
    const payload = this.extractPayload<LlmStreamPayload>(signal.value);
    const trimmedPrompt = payload?.prompt?.trim();
    if (payload?.stream) {
      void this.consumeIncomingStream(payload.stream, payload);
    } else if (trimmedPrompt) {
      this.executeStreamInference(trimmedPrompt, payload ?? undefined);
    }
  }

  protected handleAppend(signal: Signal): void {
    const payload = this.extractPayload<LlmAppendPayload>(signal.value);
    if (payload?.content) {
      this.processPartialChunk(payload.content, true, payload.role ?? 'user', {
        useFreshClone: payload.useFreshClone,
        resetDraftClone: payload.resetDraftClone,
      });
    }
  }

  private parseStreamChunk(rawChunk: unknown): {
    isFinal: boolean;
    delta: string;
    accumulated: string;
    prompt?: string;
    fallbackPrompt?: string;
    historyContent?: string;
    responseConstraint?: Record<string, unknown>;
    systemInstruction?: string;
    emitFields?: boolean;
    emitItemKeys?: string[];
    useFreshClone?: boolean;
    resetDraftClone?: boolean;
    adoptDraftClone?: boolean;
  } {
    const chunk = (rawChunk ?? {}) as {
      isFinal?: boolean;
      delta?: string;
      text?: string;
      prompt?: string;
      fallbackPrompt?: string;
      historyContent?: string;
      accumulated?: string;
      responseConstraint?: Record<string, unknown>;
      systemInstruction?: string;
      emitFields?: boolean;
      emitItemKeys?: string[];
      useFreshClone?: boolean;
      resetDraftClone?: boolean;
      adoptDraftClone?: boolean;
    };

    const delta = (chunk.delta ?? chunk.text ?? '').trim();
    const accumulated = (chunk.accumulated ?? '').trim();
    const isFinal = Boolean(chunk.isFinal);
    const prompt = chunk.prompt?.trim();
    const fallbackPrompt = chunk.fallbackPrompt?.trim();
    const historyContent = chunk.historyContent?.trim();
    const emitItemKeys = Array.isArray(chunk.emitItemKeys) ? chunk.emitItemKeys : undefined;

    return {
      isFinal,
      delta,
      accumulated,
      prompt: prompt || undefined,
      fallbackPrompt: fallbackPrompt || undefined,
      historyContent: historyContent || undefined,
      responseConstraint: chunk.responseConstraint,
      systemInstruction: chunk.systemInstruction,
      emitFields: chunk.emitFields,
      emitItemKeys,
      useFreshClone: chunk.useFreshClone,
      resetDraftClone: chunk.resetDraftClone,
      adoptDraftClone: chunk.adoptDraftClone,
    };
  }

  private buildReadyStatusUpdate(sessionReady = Boolean(this.body?.hasActiveSession)): Partial<LlmBody> {
    const queued = this.body?.pendingAppends ?? [];
    const activeDriver = this.body?.resolvedDriver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
    const shouldFlush = sessionReady && queued.length > 0 && activeDriver === LlmDriver.PROMPT_API;
    const commandSeq = (this.body?.nextCommandSeq ?? 0) + 1;
    const timestamp = Date.now();
    return shouldFlush
      ? {
          status: LlmStatus.READY,
          pendingAppends: [],
          nextCommandSeq: commandSeq,
          pendingAppendFlush: {
            content: queued.join('\n'),
            role: 'user',
            useFreshClone: false,
            resetDraftClone: false,
            seq: commandSeq,
            timestamp,
          },
        }
      : {
          status: LlmStatus.READY,
          pendingAppendFlush: null,
        };
  }

  private resolveOwnerTag(): string {
    const parts = String(this.id ?? 'llm').split(':').filter(Boolean);
    return parts.length >= 2 ? (parts[parts.length - 2] ?? 'llm') : (parts[0] ?? 'llm');
  }

  private enqueuePendingAppend(delta: string): void {
    const current = this.body?.pendingAppends ?? [];
    const nextAppends = [...current, delta].slice(-8);
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      pendingAppends: nextAppends,
    });
  }

  private enqueueOrSkipAppend(delta: string, queueIfBusy: boolean, skipLog: string): void {
    if (queueIfBusy) {
      this.enqueuePendingAppend(delta);
    } else {
    }
  }

  private flushStandardAppend(delta: string, role: 'system' | 'user' | 'assistant'): void {
    const queued = this.body?.pendingAppends ?? [];
    const combined = queued.length > 0 ? [...queued, delta].join('\n') : delta;
    const flushRole = queued.length > 0 ? 'user' : role;
    const commandSeq = (this.body?.nextCommandSeq ?? 0) + 1;
    const timestamp = Date.now();
    const cleared = this.buildClearedPendingSlotsPatch();
    const patch: Partial<LlmBody> = {
      ...cleared,
      ...(queued.length > 0 ? { pendingAppends: [] } : {}),
      nextCommandSeq: commandSeq,
      pendingAppendFlush: {
        content: combined,
        role: flushRole,
        useFreshClone: false,
        resetDraftClone: false,
        seq: commandSeq,
        timestamp,
      },
    };
    this.updateDisposition(patch);
  }

  private processDraftAppend(
    delta: string,
    role: 'system' | 'user' | 'assistant',
    resetDraftClone: boolean,
  ): boolean {
    let appended = false;
    const isGeminiPrimary =
      this.body?.driver === LlmDriver.GEMINI || this.body?.resolvedDriver === LlmDriver.GEMINI;
    if (!isGeminiPrimary && this.body?.hasActiveSession) {
      const commandSeq = (this.body?.nextCommandSeq ?? 0) + 1;
      const timestamp = Date.now();
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch: Partial<LlmBody> = {
        ...cleared,
        nextCommandSeq: commandSeq,
        pendingAppendFlush: {
          content: delta,
          role,
          useFreshClone: true,
          resetDraftClone,
          seq: commandSeq,
          timestamp,
        },
      };
      this.updateDisposition(patch);
      appended = true;
    }
    return appended;
  }

  private processNonDraftAppend(
    delta: string,
    queueIfBusy: boolean,
    role: 'system' | 'user' | 'assistant',
  ): boolean {
    let appended = false;
    const isBusy =
      this.body?.status === LlmStatus.STREAMING || this.body?.status === LlmStatus.INFERRING;
    const isGeminiPrimary =
      this.body?.driver === LlmDriver.GEMINI || this.body?.resolvedDriver === LlmDriver.GEMINI;
    if (isGeminiPrimary || !this.body?.hasActiveSession) {
      this.enqueueOrSkipAppend(
        delta,
        queueIfBusy,
        '[LlmUca] ⏳ Omitiendo append parcial mientras la sesión de LanguageModel aún no está activa.',
      );
    } else if (isBusy) {
      this.enqueueOrSkipAppend(
        delta,
        queueIfBusy,
        '[LlmUca] ⏳ Ignorando append durante streaming para evitar colisión en LanguageModel',
      );
    } else {
      this.flushStandardAppend(delta, role);
      appended = true;
    }
    return appended;
  }

  private processPartialChunk(
    delta: string,
    queueIfBusy = false,
    role: 'system' | 'user' | 'assistant' = 'user',
    options?: { useFreshClone?: boolean; resetDraftClone?: boolean },
  ): boolean {
    let appended = false;
    if (delta && options?.useFreshClone) {
      appended = this.processDraftAppend(delta, role, Boolean(options?.resetDraftClone));
    } else if (delta) {
      appended = this.processNonDraftAppend(delta, queueIfBusy, role);
    }
    return appended;
  }

  private resolveFinalPrompt(
    chunk: { delta: string; accumulated: string; prompt?: string },
    appendedInCurrentTurn: boolean,
  ): string {
    const fallbackPrompt = !appendedInCurrentTurn && chunk.accumulated ? chunk.accumulated : '[END_OF_TURN]';
    return chunk.prompt || chunk.delta || fallbackPrompt;
  }

  private processFinalChunk(
    chunk: {
      delta: string;
      accumulated: string;
      prompt?: string;
      fallbackPrompt?: string;
      historyContent?: string;
      responseConstraint?: Record<string, unknown>;
      systemInstruction?: string;
      emitFields?: boolean;
      emitItemKeys?: string[];
      useFreshClone?: boolean;
      adoptDraftClone?: boolean;
    },
    appendedInCurrentTurn: boolean,
    streamPayload?: LlmStreamPayload,
  ): void {
    const prompt = this.resolveFinalPrompt(chunk, appendedInCurrentTurn);
    if (prompt && prompt.trim()) {
      const effectivePayload: LlmStreamPayload | undefined = streamPayload
        ? {
            ...streamPayload,
            ...(chunk.fallbackPrompt ? { fallbackPrompt: chunk.fallbackPrompt } : {}),
            ...(chunk.historyContent ? { historyContent: chunk.historyContent } : {}),
            ...(chunk.useFreshClone !== undefined ? { useFreshClone: chunk.useFreshClone } : {}),
            ...(chunk.adoptDraftClone !== undefined
              ? { adoptDraftClone: chunk.adoptDraftClone }
              : {}),
            ...(chunk.responseConstraint ? { responseConstraint: chunk.responseConstraint } : {}),
            ...(chunk.systemInstruction ? { systemInstruction: chunk.systemInstruction } : {}),
            ...(chunk.emitFields !== undefined ? { emitFields: chunk.emitFields } : {}),
            ...(chunk.emitItemKeys !== undefined ? { emitItemKeys: chunk.emitItemKeys } : {}),
          }
        : undefined;
      this.executeStreamInference(prompt, effectivePayload);
    }
  }

  private consumeIncomingStream(
    stream: ReadableStream<unknown>,
    streamPayload?: LlmStreamPayload,
  ): void {
    let appendedInCurrentTurn = false;
    void stream
      .pipeTo(
        new WritableStream<unknown>({
          write: (value) => {
            if (value) {
              const chunk = this.parseStreamChunk(value);
              if (chunk.isFinal) {
                this.processFinalChunk(chunk, appendedInCurrentTurn, streamPayload);
                appendedInCurrentTurn = false;
              } else if (chunk.delta) {
                const useFreshClone =
                  chunk.useFreshClone !== undefined
                    ? chunk.useFreshClone
                    : Boolean(streamPayload?.useFreshClone);
                const didAppend = this.processPartialChunk(chunk.delta, true, 'user', {
                  useFreshClone,
                  resetDraftClone: chunk.resetDraftClone,
                });
                if (didAppend) {
                  appendedInCurrentTurn = true;
                }
              }
            }
          },
        }),
      )
      .catch((err) => {
      });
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
    const effectiveThinkingLevel = payload?.thinkingLevel ?? this.body?.thinkingLevel;

    const commandSeq = (this.body?.nextCommandSeq ?? 0) + 1;
    const timestamp = Date.now();
    const cleared = this.buildClearedPendingSlotsPatch();
    const basePatch: Partial<LlmBody> = {
      ...cleared,
      lastPrompt: prompt,
      lastIntent: payload?.intent,
      retriedLastPromptOnError: false,
      resolvedDriver: driver,
      resolvedProvider: provider,
      systemInstruction: effectiveSystemInstruction,
      initialPrompts: effectiveInitialPrompts,
      language: effectiveLanguage,
      temperature: effectiveTemperature,
      topK: effectiveTopK,
      thinkingLevel: effectiveThinkingLevel,
      responseConstraint: payload?.responseConstraint,
      omitResponseConstraintInput: payload?.omitResponseConstraintInput,
      lastUseFreshClone: Boolean(payload?.useFreshClone),
      lastAdoptDraftClone: Boolean(payload?.adoptDraftClone),
      lastFallbackPrompt: payload?.fallbackPrompt,
      lastStreamImageDataUrl: payload?.imageDataUrl,
      emitFields: payload?.emitFields ?? true,
      emitItemKeys: payload?.emitItemKeys,
      status: LlmStatus.STREAMING,
    };

    const hasActiveFirebaseStream = Boolean(
      this.body?.pendingFirebaseOperation ||
        (this.body?.status === LlmStatus.STREAMING &&
          (this.body?.resolvedDriver ?? this.body?.driver) === LlmDriver.GEMINI),
    );
    const abortStaleFirebasePatch: Partial<LlmBody> = hasActiveFirebaseStream
      ? {
          nextCommandSeq: commandSeq,
          pendingFirebaseCancel: {
            seq: commandSeq,
            timestamp,
          },
        }
      : {};

    const skipPendingAppends = Boolean(payload?.useFreshClone || payload?.adoptDraftClone);

    let patch: Partial<LlmBody>;
    if (isGemini) {
      const nextFirebaseStreamSeq = (this.body?.nextFirebaseStreamSeq ?? 0) + 1;
      const queuedAppends = skipPendingAppends ? [] : (this.body?.pendingAppends ?? []);
      const effectiveCloudPrompt =
        queuedAppends.length > 0 ? [...queuedAppends, prompt].join('\n##\n') : prompt;
      const trimmedHistoryContent = payload?.historyContent?.trim() ?? '';
      const historyEntry = trimmedHistoryContent ? trimmedHistoryContent : effectiveCloudPrompt;
      patch = {
        ...basePatch,
        ...abortStaleFirebasePatch,
        lastPrompt: effectiveCloudPrompt,
        lastFirebaseTurnPrompt: historyEntry,
        ...(skipPendingAppends ? {} : { pendingAppends: [] }),
        pendingFirebaseOperation: 'stream',
        nextFirebaseStreamSeq,
        activeTransformStreamId: `fb_${nextFirebaseStreamSeq}`,
        pendingFirebaseStream: {
          requestId: `fb_stream_${nextFirebaseStreamSeq}`,
          prompt: effectiveCloudPrompt,
          timestamp,
        },
        pendingStreamPrompt: undefined,
      };
    } else if (isPromptApi && !this.body?.hasActiveSession) {
      const needsSession = !this.body?.isCreatingSession;
      patch = {
        ...basePatch,
        ...abortStaleFirebasePatch,
        pendingFirebaseOperation: null,
        activeTransformStreamId: null,
        pendingStreamPrompt: prompt,
        ...(needsSession
          ? {
              forceRecreateSession: true,
              sessionCreated: false,
              sessionRequested: true,
              isCreatingSession: true,
              nextCommandSeq: commandSeq,
              pendingSessionCreation: {
                seq: commandSeq,
                timestamp,
              },
            }
          : {}),
      };
    } else {
      const nextPromptApiStreamSeq = (this.body?.nextPromptApiStreamSeq ?? 0) + 1;
      const queuedAppends = skipPendingAppends ? [] : (this.body?.pendingAppends ?? []);
      patch = {
        ...basePatch,
        ...abortStaleFirebasePatch,
        pendingFirebaseOperation: null,
        ...(queuedAppends.length > 0
          ? {
              pendingAppends: [],
              nextCommandSeq: commandSeq,
              pendingAppendFlush: {
                content: queuedAppends.join('\n'),
                role: 'user' as const,
                useFreshClone: false,
                resetDraftClone: false,
                seq: commandSeq,
                timestamp,
              },
            }
          : {}),
        nextPromptApiStreamSeq,
        activeTransformStreamId: `pa_${nextPromptApiStreamSeq}`,
        pendingPromptApiStream: {
          executionId: nextPromptApiStreamSeq,
          prompt,
          ...(payload?.fallbackPrompt ? { fallbackPrompt: payload.fallbackPrompt } : {}),
          useFreshClone: Boolean(payload?.useFreshClone),
          adoptDraftClone: Boolean(payload?.adoptDraftClone),
          timestamp,
        },
        pendingStreamPrompt: undefined,
      };
    }

    const nextPatch = this.withPublishedStatusPatch(patch);
    this.updateDisposition(nextPatch);
  }

  private buildBusyCancelPatch(afterCancelDirective: string): Partial<LlmBody> {
    const isGemini =
      (this.body?.resolvedDriver ?? this.body?.driver ?? LlmDriver.PROMPT_API) === LlmDriver.GEMINI;
    const existingQueued = this.body?.pendingAppends ?? [];
    const nextQueuedWithDirective = afterCancelDirective
      ? [...existingQueued.filter((item) => item !== afterCancelDirective), afterCancelDirective].slice(
          -8,
        )
      : existingQueued;
    const readyPatch = afterCancelDirective
      ? {
          status: LlmStatus.READY,
          pendingAppends: nextQueuedWithDirective,
        }
      : this.buildReadyStatusUpdate();
    const commandSeq = (this.body?.nextCommandSeq ?? 0) + 1;
    const timestamp = Date.now();
    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      ...readyPatch,
      nextCommandSeq: commandSeq,
      ...(isGemini
        ? {
            pendingFirebaseCancel: {
              seq: commandSeq,
              timestamp,
            },
          }
        : {
            pendingPromptApiCancel: {
              seq: commandSeq,
              timestamp,
            },
          }),
      pendingInferPayload: null,
      pendingFirebaseOperation: null,
      activeTransformStreamId: null,
      pendingStreamPrompt: undefined,
      lastStreamImageDataUrl: undefined,
      emitItemKeys: undefined,
      activePromptApiStreamReader: null,
    };
  }

  private handleCancel(signal: Signal): void {
    const payload = this.extractPayload<LlmCancelPayload>(signal.value);
    const afterCancelDirective = payload?.appendAfterCancel?.content?.trim() ?? '';
    const wasBusy =
      this.body?.status === LlmStatus.STREAMING ||
      this.body?.status === LlmStatus.INFERRING ||
      Boolean(
        this.body?.pendingStreamPrompt ||
          this.body?.pendingFirebaseOperation ||
          this.body?.activePromptApiStreamReader,
      );
    let nextPatch: Partial<LlmBody> | null = null;
    if (wasBusy) {
      this.cancelActiveStreamReader();
      const patch = this.buildBusyCancelPatch(afterCancelDirective);
      nextPatch = this.withPublishedStatusPatch(patch);
    } else if (
      afterCancelDirective ||
      this.body?.activeTransformStreamId ||
      this.body?.emitItemKeys?.length
    ) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const current = this.body?.pendingAppends ?? [];
      const nextAppends = afterCancelDirective
        ? [...current, afterCancelDirective].slice(-8)
        : current;
      nextPatch = {
        ...cleared,
        pendingAppends: nextAppends,
        activeTransformStreamId: null,
        lastStreamImageDataUrl: undefined,
        emitItemKeys: undefined,
      };
    }
    if (nextPatch) {
      this.updateDisposition(nextPatch);
    }
  }

  private handleClear(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    const patch: Partial<LlmBody> = {
      ...cleared,
      pendingInferPayload: null,
      pendingFirebaseOperation: null,
      lastPrompt: undefined,
      lastResponse: undefined,
      lastFirebaseTurnPrompt: undefined,
      lastStreamImageDataUrl: undefined,
      emitItemKeys: undefined,
      cloudHistory: [],
      pendingStreamPrompt: undefined,
      pendingAppends: [],
      status: LlmStatus.READY,
    };
    const nextPatch = this.withPublishedStatusPatch(patch);
    this.updateDisposition(nextPatch);
  }

  private handleDestroy(_signal: Signal): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    const patch: Partial<LlmBody> = {
      ...cleared,
      pendingInferPayload: null,
      pendingFirebaseOperation: null,
      hasActiveSession: false,
      isCreatingSession: false,
      pendingStreamPrompt: undefined,
      lastPrompt: undefined,
      lastResponse: undefined,
      lastStreamImageDataUrl: undefined,
      emitItemKeys: undefined,
      status: LlmStatus.NOT_AVAILABLE,
    };
    const nextPatch = this.withPublishedStatusPatch(patch);
    this.updateDisposition(nextPatch);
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

    const cleared = this.buildClearedPendingSlotsPatch();
    let patch: Partial<LlmBody>;
    if (firebaseReadyFallback) {
      const fulfillRequestedSession = Boolean(this.body?.sessionRequested && !this.body?.sessionCreated);
      patch = {
        ...cleared,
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
              pendingSessionCreated: {
                created: true,
                driver: LlmDriver.GEMINI,
                timestamp: Date.now(),
              },
            }
          : {}),
        status: LlmStatus.READY,
      };
    } else if (firebaseBootingFallback) {
      patch = {
        ...cleared,
        suitability: this.assessHardwareSuitability(promptApiStatus),
        driver: LlmDriver.GEMINI,
        provider: LlmProvider.REMOTE,
        status: LlmStatus.AVAILABLE,
      };
    } else {
      patch = {
        ...cleared,
        suitability: this.assessHardwareSuitability(promptApiStatus),
        status: isAvailable
          ? isReadily && this.body?.hasActiveSession
            ? LlmStatus.READY
            : LlmStatus.AVAILABLE
          : LlmStatus.NOT_AVAILABLE,
      };
    }

    const nextPatch = this.withPublishedStatusPatch(patch);
    this.updateDisposition(nextPatch);
  }

  private handlePromptApiProgress(signal: Signal): void {
    const payload = this.extractPayload<PromptApiProgressResult>(signal.value);
    const percentage = payload?.percentage ?? 0;
    const isDownloaded = percentage >= 100;
    const cleared = this.buildClearedPendingSlotsPatch();
    const patch: Partial<LlmBody> = {
      ...cleared,
      downloadProgress: percentage,
      downloadLoaded: payload?.loaded,
      downloadTotal: payload?.total,
      status: this.body?.hasActiveSession ? LlmStatus.READY : (isDownloaded ? LlmStatus.AVAILABLE : LlmStatus.DOWNLOADING),
    };
    const nextPatch = this.withPublishedStatusPatch(patch);
    this.updateDisposition(nextPatch);
  }

  private handlePromptApiInferred(signal: Signal): void {
    const payload = this.extractPayload<PromptApiInferredResult>(signal.value);
    const responseText = payload?.text ?? '';
    const responseDriver = this.body?.resolvedDriver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
    const cleared = this.buildClearedPendingSlotsPatch();
    const patch: Partial<LlmBody> = {
      ...cleared,
      lastResponse: responseText,
      lastInferenceSource: 'on_device',
      lastModel: undefined,
      pendingInferPayload: null,
      pendingResponse: {
        text: responseText,
        status: 'complete',
        inferenceSource: 'on_device',
        driver: responseDriver,
        timestamp: Date.now(),
      },
      status: LlmStatus.READY,
    };
    const nextPatch = this.withPublishedStatusPatch(patch);
    this.updateDisposition(nextPatch);
  }

  private handlePromptApiSessionCreated(_signal: Signal): void {
    const pendingPrompt = this.body?.pendingStreamPrompt;
    const cleared = this.buildClearedPendingSlotsPatch();
    const baseCreatedPatch: Partial<LlmBody> = {
      ...cleared,
      hasActiveSession: true,
      isCreatingSession: false,
      sessionRequested: false,
      forceRecreateSession: false,
      cloneFromBaseSession: false,
      resetBaseSession: false,
      sessionCreated: true,
      pendingSessionCreated: {
        created: true,
        driver: this.body?.driver ?? LlmDriver.PROMPT_API,
        timestamp: Date.now(),
      },
    };

    let patch: Partial<LlmBody>;
    if (pendingPrompt) {
      const nextPromptApiStreamSeq = (this.body?.nextPromptApiStreamSeq ?? 0) + 1;
      const commandSeq = (this.body?.nextCommandSeq ?? 0) + 1;
      const timestamp = Date.now();
      const queuedAppends = this.body?.pendingAppends ?? [];
      patch = {
        ...baseCreatedPatch,
        ...(queuedAppends.length > 0
          ? {
              pendingAppends: [],
              nextCommandSeq: commandSeq,
              pendingAppendFlush: {
                content: queuedAppends.join('\n'),
                role: 'user' as const,
                useFreshClone: false,
                resetDraftClone: false,
                seq: commandSeq,
                timestamp,
              },
            }
          : {}),
        pendingStreamPrompt: undefined,
        lastPrompt: pendingPrompt,
        nextPromptApiStreamSeq,
        activeTransformStreamId: `pa_${nextPromptApiStreamSeq}`,
        pendingPromptApiStream: {
          executionId: nextPromptApiStreamSeq,
          prompt: pendingPrompt,
          ...(this.body?.lastFallbackPrompt
            ? { fallbackPrompt: this.body.lastFallbackPrompt }
            : {}),
          useFreshClone: Boolean(this.body?.lastUseFreshClone),
          adoptDraftClone: Boolean(this.body?.lastAdoptDraftClone),
          timestamp,
        },
        status: LlmStatus.STREAMING,
      };
    } else {
      patch = {
        ...baseCreatedPatch,
        ...this.buildReadyStatusUpdate(true),
      };
    }

    const nextPatch = this.withPublishedStatusPatch(patch);
    this.updateDisposition(nextPatch);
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
      const executionId = isFirebase
        ? this.body?.nextFirebaseStreamSeq
        : this.body?.nextPromptApiStreamSeq;
      const streamId =
        typeof executionId === 'number'
          ? `${isFirebase ? 'fb' : 'pa'}_${executionId}`
          : undefined;
      const trackedStream =
        'getReader' in stream && typeof stream.getReader === 'function'
          ? this.wrapStreamWithCompletionTracker(stream, executionId, isFirebase)
          : stream;
      const responseConstraint = this.body?.responseConstraint;
      const emitItemKeys = this.body?.emitItemKeys;
      this.pulse(StreamTransformerSignalType.TRANSFORM, {
        stream: trackedStream,
        ...(responseConstraint ? { schema: responseConstraint } : {}),
        ...(streamId ? { streamId } : {}),
        emitFields: this.body?.emitFields ?? true,
        ...(emitItemKeys?.length ? { emitItemKeys } : {}),
      });
    } else {
    }
  }

  private wrapStreamWithCompletionTracker(
    sourceStream: ReadableStream<string>,
    executionId?: number,
    isFirebase = false,
  ): ReadableStream<string> {
    const ownerTag = this.resolveOwnerTag();
    return createObservedTextStream(sourceStream, (rawResponse: string) => {
      const currentExecutionId = isFirebase
        ? this.body?.nextFirebaseStreamSeq
        : this.body?.nextPromptApiStreamSeq;
      const isCurrentStream = executionId === undefined || currentExecutionId === executionId;
      if (isCurrentStream && this.body?.status === LlmStatus.STREAMING) {
        const completedTurnPrompt = (
          this.body?.lastFirebaseTurnPrompt ?? this.body?.lastPrompt ?? ''
        ).trim();
        const trimmedReply = rawResponse.trim();
        const cloudHistoryPatch: Partial<LlmBody> =
          !this.body?.lastUseFreshClone && isFirebase && completedTurnPrompt && trimmedReply
            ? {
                cloudHistory: this.normalizeCloudHistory([
                  ...(this.body?.cloudHistory ?? []),
                  { role: 'user', content: this.compactCloudHistoryPrompt(completedTurnPrompt) },
                  { role: 'assistant', content: trimmedReply },
                ]),
              }
            : {};
        const cleared = this.buildClearedPendingSlotsPatch();
        const readyPatch = this.buildReadyStatusUpdate();
        const patch: Partial<LlmBody> = {
          ...cleared,
          ...readyPatch,
          ...cloudHistoryPatch,
          lastStreamImageDataUrl: undefined,
        };
        const nextPatch = this.withPublishedStatusPatch(patch);
        this.updateDisposition(nextPatch);
      }
    });
  }

  private handleStreamTransformerTransformed(signal: Signal): void {
    const payload = signal.value as (StreamTransformerTransformedResult & { streamId?: string }) | undefined;
    const expectedStreamId = this.body?.activeTransformStreamId ?? null;
    const isStaleTransform = Boolean(
      expectedStreamId === null ||
        (payload?.streamId && payload.streamId !== expectedStreamId),
    );
    if (payload?.stream && !isStaleTransform) {
      const activeDriver = this.body?.resolvedDriver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
      const inferenceSource =
        activeDriver === LlmDriver.PROMPT_API
          ? ('on_device' as const)
          : this.body?.lastInferenceSource;
      const cleared = this.buildClearedPendingSlotsPatch();

      this.updateDisposition({
        ...cleared,
        pendingFirebaseOperation: null,
        pendingStreamed: {
          stream: payload.stream,
          ...(inferenceSource ? { inferenceSource } : {}),
          driver: activeDriver,
          timestamp: Date.now(),
        },
      });
    } else if (payload?.stream && isStaleTransform) {
      this.cancelStaleFirebaseStream(payload.stream);
    }
  }

  private handleStreamTransformerItem(signal: Signal): void {
    const result = this.extractPayload<StreamTransformerItemResult>(signal.value);
    const expectedStreamId = this.body?.activeTransformStreamId ?? null;
    const matchesStream = Boolean(
      expectedStreamId && (!result?.streamId || result.streamId === expectedStreamId),
    );
    if (matchesStream && typeof result?.key === 'string') {
      const cleared = this.buildClearedPendingSlotsPatch();
      const timestamp = Date.now();
      this.updateDisposition({
        ...cleared,
        pendingStreamItem: {
          key: result.key,
          item: result.item,
          index: result.index,
          ...(result.streamId ? { streamId: result.streamId } : {}),
          timestamp,
        },
      });
    }
  }

  private handleStreamTransformerFields(signal: Signal): void {
    const result = this.extractPayload<StreamTransformerFieldsResult>(signal.value);
    const expectedStreamId = this.body?.activeTransformStreamId ?? null;
    const matchesStream = Boolean(
      expectedStreamId && (!result?.streamId || result.streamId === expectedStreamId),
    );
    const fields = result?.fields;
    if (fields && typeof fields === 'object' && matchesStream) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const timestamp = Date.now();
      this.updateDisposition({
        ...cleared,
        pendingResolvedFields: {
          ...fields,
          timestamp,
        },
      });
    }
  }

  private handlePromptApiError(signal: Signal): void {
    const payload = this.extractPayload<PromptApiErrorResult>(signal.value);
    const isCreateSessionFailure = payload?.operation === 'create-session';
    const isStreamError = payload?.operation === 'stream';
    const policy = this.body?.policy ?? LlmRoutingPolicy.AUTO;
    const isPersistentStreamFailure =
      isStreamError &&
      Boolean(this.body?.retriedLastPromptOnError);
    const canPromoteToFirebase =
      (isCreateSessionFailure || isPersistentStreamFailure) &&
      policy !== LlmRoutingPolicy.LOCAL_ONLY &&
      Boolean(this.body?.firebaseReady || this.body?.firebaseConfigured) &&
      this.isNetworkOnline();
    const cleared = this.buildClearedPendingSlotsPatch();

    let patch: Partial<LlmBody>;
    if (canPromoteToFirebase) {
      const firebaseReady = Boolean(this.body?.firebaseReady);
      const pendingPrompt =
        this.body?.pendingStreamPrompt ?? (isPersistentStreamFailure ? this.body?.lastPrompt : undefined);
      const nextFirebaseStreamSeq = (this.body?.nextFirebaseStreamSeq ?? 0) + 1;
      const timestamp = Date.now();
      patch = {
        ...cleared,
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
              pendingSessionCreated: {
                created: true,
                driver: LlmDriver.GEMINI,
                timestamp,
              },
              pendingStreamPrompt: undefined,
              ...(pendingPrompt
                ? {
                    lastPrompt: pendingPrompt,
                    pendingFirebaseOperation: 'stream' as const,
                    nextFirebaseStreamSeq,
                    activeTransformStreamId: `fb_${nextFirebaseStreamSeq}`,
                    pendingFirebaseStream: {
                      requestId: `fb_stream_${nextFirebaseStreamSeq}`,
                      prompt: pendingPrompt,
                      timestamp,
                    },
                    status: LlmStatus.STREAMING,
                  }
                : { status: LlmStatus.READY }),
            }
          : { status: LlmStatus.AVAILABLE }),
      };
    } else {
      const canRetryPending =
        isStreamError &&
        Boolean(this.body?.lastPrompt?.trim()) &&
        !this.body?.retriedLastPromptOnError;
      const commandSeq = (this.body?.nextCommandSeq ?? 0) + 1;
      const timestamp = Date.now();
      const errorDetail: LlmErrorDetail = {
        operation: payload?.operation ?? 'prompt-api',
        message: payload?.message ?? 'Unknown Prompt API error',
        code: payload?.code ?? 'PROMPT_API_ERROR',
      };

      patch = {
        ...cleared,
        pendingInferPayload: null,
        hasActiveSession: false,
        isCreatingSession: !isCreateSessionFailure,
        sessionRequested: !isCreateSessionFailure,
        forceRecreateSession: !isCreateSessionFailure,
        cloneFromBaseSession: false,
        resetBaseSession: !isCreateSessionFailure,
        sessionCreated: false,
        pendingStreamPrompt: canRetryPending ? this.body?.lastPrompt : undefined,
        retriedLastPromptOnError: canRetryPending ? true : this.body?.retriedLastPromptOnError,
        ...(isCreateSessionFailure
          ? {}
          : {
              nextCommandSeq: commandSeq,
              pendingSessionCreation: {
                seq: commandSeq,
                timestamp,
              },
            }),
        lastError: errorDetail,
        pendingError: { ...errorDetail, timestamp },
        status: LlmStatus.ERROR,
      };
    }
    const nextPatch = this.withPublishedStatusPatch(patch);
    this.updateDisposition(nextPatch);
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
      (policy === LlmRoutingPolicy.REMOTE_ONLY ||
        policy === LlmRoutingPolicy.REMOTE_FIRST ||
        promptApiStatus === 'no');
    const fulfillRequestedSession =
      shouldPromoteToPrimary &&
      Boolean(this.body?.sessionRequested && !this.body?.sessionCreated);
    const cleared = this.buildClearedPendingSlotsPatch();
    const patch: Partial<LlmBody> = {
      ...cleared,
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
            pendingSessionCreated: {
              created: true,
              driver: LlmDriver.GEMINI,
              timestamp: Date.now(),
            },
          }
        : {}),
    };
    const nextPatch = this.withPublishedStatusPatch(patch);
    this.updateDisposition(nextPatch);
  }

  private handleFirebaseAiAvailability(signal: Signal): void {
    const payload = this.extractPayload<FirebaseAiAvailabilityResult>(signal.value);
    const online = payload?.online ?? this.isNetworkOnline();
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      firebaseOnline: online,
      firebaseReady: Boolean(payload?.configured && payload?.cloudReady),
    });
  }

  private buildFirebaseAiInferredPatch(
    payload: (FirebaseAiInferredResult & { requestId?: string }) | undefined,
  ): Partial<LlmBody> {
    const calls = payload?.functionCalls ?? [];
    const responseText =
      calls.length > 1
        ? JSON.stringify({
            actions: calls.map((call) => ({
              tool: call.name,
              args: call.args ?? {},
            })),
          })
        : calls.length === 1
          ? JSON.stringify({
              tool: calls[0].name,
              args: calls[0].args ?? {},
            })
          : (payload?.text ?? '');
    const metadata = payload?.usageMetadata;
    const promptTokens =
      typeof metadata?.promptTokenCount === 'number' ? metadata.promptTokenCount : undefined;
    const completionTokens =
      typeof metadata?.candidatesTokenCount === 'number' ? metadata.candidatesTokenCount : undefined;
    const totalTokens =
      typeof metadata?.totalTokenCount === 'number' ? metadata.totalTokenCount : undefined;

    const pendingInferPayload = this.body?.pendingInferPayload;
    const consumedPendingAppends = !(
      pendingInferPayload?.useFreshClone || pendingInferPayload?.adoptDraftClone
    );
    const usage =
      promptTokens !== undefined || completionTokens !== undefined || totalTokens !== undefined
        ? {
            ...(promptTokens !== undefined ? { promptTokens } : {}),
            ...(completionTokens !== undefined ? { completionTokens } : {}),
            ...(totalTokens !== undefined ? { totalTokens } : {}),
          }
        : undefined;
    const responseDriver = this.body?.resolvedDriver ?? this.body?.driver ?? LlmDriver.GEMINI;
    const cleared = this.buildClearedPendingSlotsPatch();

    return {
      ...cleared,
      lastResponse: responseText,
      lastInferenceSource: payload?.inferenceSource,
      lastModel: payload?.model,
      pendingInferPayload: null,
      pendingFirebaseOperation: null,
      ...(consumedPendingAppends ? { pendingAppends: [] } : {}),
      pendingResponse: {
        text: responseText,
        status: 'complete',
        ...(usage ? { usage } : {}),
        ...(payload?.inferenceSource ? { inferenceSource: payload.inferenceSource } : {}),
        driver: responseDriver,
        ...(payload?.model ? { model: payload.model } : {}),
        timestamp: Date.now(),
      },
      status: LlmStatus.READY,
    };
  }

  private handleFirebaseAiInferred(signal: Signal): void {
    const payload = this.extractPayload<FirebaseAiInferredResult & { requestId?: string }>(
      signal.value,
    );
    const expectedRequestId =
      typeof this.body?.nextFirebaseInferSeq === 'number'
        ? `fb_infer_${this.body.nextFirebaseInferSeq}`
        : undefined;
    const isSupersededRequest = Boolean(
      payload?.requestId && expectedRequestId && payload.requestId !== expectedRequestId,
    );
    const isStaleInfer =
      isSupersededRequest || this.body?.pendingFirebaseOperation !== 'infer';
    if (!isStaleInfer) {
      const patch = this.buildFirebaseAiInferredPatch(payload);
      const nextPatch = this.withPublishedStatusPatch(patch);
      this.updateDisposition(nextPatch);
    }
  }

  private cancelStaleFirebaseStream(stream?: ReadableStream<unknown>): void {
    if (stream && typeof stream.cancel === 'function') {
      void stream.cancel('Stale Firebase AI stream after driver switch').catch(() => undefined);
    }
  }

  private handleFirebaseAiStreamed(signal: Signal): void {
    const payload = signal.value as (FirebaseAiStreamedResult & { requestId?: string }) | undefined;
    const expectedRequestId =
      typeof this.body?.nextFirebaseStreamSeq === 'number'
        ? `fb_stream_${this.body.nextFirebaseStreamSeq}`
        : undefined;
    const isSupersededRequest = Boolean(
      payload?.requestId && expectedRequestId && payload.requestId !== expectedRequestId,
    );
    const isStaleFirebaseStream =
      isSupersededRequest ||
      (!this.body?.pendingFirebaseOperation && this.body?.driver !== LlmDriver.GEMINI);
    if (!isStaleFirebaseStream) {
      this.pipeIncomingStreamToTransformer(payload?.stream, 'Firebase AI', true);
    } else {
      this.cancelStaleFirebaseStream(payload?.stream);
    }
  }

  private buildFirebaseConfigureErrorPatch(
    operation: string,
    payload: FirebaseAiErrorResult | undefined,
    policy: LlmRoutingPolicyValue,
    promptApiStatus: LlmSuitability['promptApiStatus'] | undefined,
  ): Partial<LlmBody> {
    const blockingConfigureError =
      policy === LlmRoutingPolicy.REMOTE_ONLY || promptApiStatus === 'no';
    const errorDetail: LlmErrorDetail = {
      operation,
      message: payload?.message ?? 'Unknown Firebase AI configuration error',
      code: payload?.code ?? 'FIREBASE_AI_ERROR',
    };
    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      firebaseReady: false,
      pendingFirebaseOperation: null,
      ...(blockingConfigureError
        ? {
            isCreatingSession: false,
            sessionRequested: false,
            lastError: errorDetail,
            pendingError: { ...errorDetail, timestamp: Date.now() },
            status: LlmStatus.ERROR,
          }
        : {}),
    };
  }

  private buildFirebaseStreamFallbackPatch(): Partial<LlmBody> {
    const hasSession = Boolean(this.body?.hasActiveSession);
    const needsSession = !hasSession && !this.body?.isCreatingSession;
    const nextPromptApiStreamSeq = (this.body?.nextPromptApiStreamSeq ?? 0) + 1;
    const commandSeq = (this.body?.nextCommandSeq ?? 0) + 1;
    const timestamp = Date.now();
    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      resolvedDriver: LlmDriver.PROMPT_API,
      resolvedProvider: LlmProvider.LOCAL,
      pendingFirebaseOperation: null,
      status: LlmStatus.STREAMING,
      ...(hasSession
        ? {
            nextPromptApiStreamSeq,
            activeTransformStreamId: `pa_${nextPromptApiStreamSeq}`,
            pendingPromptApiStream: {
              executionId: nextPromptApiStreamSeq,
              prompt: this.body?.lastPrompt ?? '',
              ...(this.body?.lastFallbackPrompt
                ? { fallbackPrompt: this.body.lastFallbackPrompt }
                : {}),
              useFreshClone: Boolean(this.body?.lastUseFreshClone),
              adoptDraftClone: Boolean(this.body?.lastAdoptDraftClone),
              timestamp,
            },
          }
        : {
            pendingStreamPrompt: this.body?.lastPrompt,
            activeTransformStreamId: null,
            ...(needsSession
              ? {
                  forceRecreateSession: true,
                  sessionCreated: false,
                  sessionRequested: true,
                  isCreatingSession: true,
                  nextCommandSeq: commandSeq,
                  pendingSessionCreation: {
                    seq: commandSeq,
                    timestamp,
                  },
                }
              : {}),
          }),
    };
  }

  private resolveFirebaseAiErrorPatch(
    operation: string,
    payload: FirebaseAiErrorResult | undefined,
  ): Partial<LlmBody> | null {
    const policy = this.body?.policy ?? LlmRoutingPolicy.AUTO;
    const promptApiStatus = this.body?.suitability?.promptApiStatus;
    const canFallbackToPromptApi =
      policy !== LlmRoutingPolicy.REMOTE_ONLY && promptApiStatus !== 'no';
    const isConfigureError =
      operation === 'configure' ||
      operation === FirebaseAiSignalType.CONFIGURE ||
      operation === 'check-availability' ||
      operation === FirebaseAiSignalType.CHECK_AVAILABILITY;
    const pendingInferPayload = this.body?.pendingInferPayload;
    const isInferFallback =
      canFallbackToPromptApi &&
      (operation === 'infer' || operation === FirebaseAiSignalType.INFER) &&
      Boolean(pendingInferPayload);
    const isStreamFallback =
      canFallbackToPromptApi &&
      (operation === 'stream' || operation === FirebaseAiSignalType.STREAM) &&
      Boolean(this.body?.lastPrompt?.trim());
    const expectedStreamRequestId =
      typeof this.body?.nextFirebaseStreamSeq === 'number'
        ? `fb_stream_${this.body.nextFirebaseStreamSeq}`
        : undefined;
    const expectedInferRequestId =
      typeof this.body?.nextFirebaseInferSeq === 'number'
        ? `fb_infer_${this.body.nextFirebaseInferSeq}`
        : undefined;
    const errorPayload = payload as (FirebaseAiErrorResult & { requestId?: string }) | undefined;
    const isSupersededStreamError = Boolean(
      errorPayload?.requestId &&
        expectedStreamRequestId &&
        (operation === 'stream' || operation === FirebaseAiSignalType.STREAM) &&
        errorPayload.requestId !== expectedStreamRequestId,
    );
    const isSupersededInferError = Boolean(
      errorPayload?.requestId &&
        ((expectedInferRequestId &&
          (operation === 'infer' || operation === FirebaseAiSignalType.INFER) &&
          errorPayload.requestId !== expectedInferRequestId) ||
          (errorPayload.requestId.startsWith('fb_infer_') &&
            (errorPayload.requestId !== expectedInferRequestId ||
              this.body?.pendingFirebaseOperation !== 'infer'))),
    );
    const isStaleError =
      isSupersededStreamError ||
      isSupersededInferError ||
      (!isConfigureError &&
        !this.body?.pendingFirebaseOperation &&
        this.body?.driver !== LlmDriver.GEMINI);
    const cleared = this.buildClearedPendingSlotsPatch();
    const commandSeq = (this.body?.nextCommandSeq ?? 0) + 1;
    const timestamp = Date.now();
    const errorDetail: LlmErrorDetail = {
      operation,
      message: payload?.message ?? 'Unknown Firebase AI error',
      code: payload?.code ?? 'FIREBASE_AI_ERROR',
    };
    const inferFallbackPayload = isInferFallback ? pendingInferPayload : null;

    return isStaleError
      ? null
      : isConfigureError
        ? this.buildFirebaseConfigureErrorPatch(operation, payload, policy, promptApiStatus)
        : inferFallbackPayload
          ? {
              ...cleared,
              resolvedDriver: LlmDriver.PROMPT_API,
              resolvedProvider: LlmProvider.LOCAL,
              pendingFirebaseOperation: null,
              nextCommandSeq: commandSeq,
              pendingPromptApiInfer: {
                seq: commandSeq,
                payload: inferFallbackPayload,
                timestamp,
              },
              status: LlmStatus.INFERRING,
            }
          : isStreamFallback
            ? this.buildFirebaseStreamFallbackPatch()
            : {
                ...cleared,
                pendingInferPayload: null,
                pendingFirebaseOperation: null,
                isCreatingSession: false,
                sessionRequested: false,
                lastError: errorDetail,
                pendingError: { ...errorDetail, timestamp },
                status: LlmStatus.ERROR,
              };
  }

  private handleFirebaseAiError(signal: Signal): void {
    const payload = this.extractPayload<FirebaseAiErrorResult>(signal.value);
    const operation = payload?.operation ?? this.body?.pendingFirebaseOperation ?? 'firebase-ai';
    const patch = this.resolveFirebaseAiErrorPatch(operation, payload);
    if (patch) {
      const nextPatch = this.withPublishedStatusPatch(patch);
      this.updateDisposition(nextPatch);
    }
  }

  private buildClearedPendingSlotsPatch(): Partial<LlmBody> {
    return {
      pendingSessionCreated: null,
      pendingResponse: null,
      pendingStreamed: null,
      pendingStreamItem: null,
      pendingResolvedFields: null,
      pendingError: null,
      pendingPublishedStatus: null,
      pendingAppendFlush: null,
      pendingAvailabilityCheck: null,
      pendingPromptApiInfer: null,
      pendingPromptApiStream: null,
      pendingSessionCreation: null,
      pendingPromptApiCancel: null,
      pendingFirebaseConfigure: null,
      pendingFirebaseCancel: null,
      pendingFirebaseInfer: null,
      pendingFirebaseStream: null,
    };
  }

  private withPublishedStatusPatch(patch: Partial<LlmBody>): Partial<LlmBody> {
    const nextStatus = patch.status ?? this.body?.status;
    const nextDriver = patch.driver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
    const nextProvider = patch.provider ?? this.body?.provider ?? LlmProvider.LOCAL;
    const isIsolated = Boolean(patch.isolatedBridge ?? this.body?.isolatedBridge);
    const isTransient =
      nextStatus === LlmStatus.INFERRING || nextStatus === LlmStatus.STREAMING;
    const nextKey = nextStatus ? `${nextStatus}|${nextDriver}|${nextProvider}` : null;
    const shouldPublish = Boolean(
      !isIsolated &&
        nextStatus &&
        !isTransient &&
        nextKey !== (this.body?.lastPublishedStatusKey ?? null),
    );
    const publishPatch: Partial<LlmBody> =
      shouldPublish && nextStatus && nextKey
        ? {
            lastPublishedStatusKey: nextKey,
            pendingPublishedStatus: {
              status: nextStatus,
              driver: nextDriver,
              provider: nextProvider,
              timestamp: Date.now(),
            },
          }
        : {};
    return {
      ...patch,
      ...publishPatch,
    };
  }

  private resolveIntentParameters(intent?: string): LlmIntentParameterProfile {
    const key = (intent as LlmIntent) ?? LlmIntent.AUTO;
    return LLM_INTENT_PARAMETER_PROFILES[key] ?? LLM_INTENT_PARAMETER_PROFILES[LlmIntent.AUTO];
  }

  private resolveFirebaseModel(intent?: LlmIntentValue): string | undefined {
    const usesFastModel =
      intent === LlmIntent.FAST ||
      intent === LlmIntent.CONVERSATIONAL ||
      intent === LlmIntent.TOOLING;
    const resolved =
      this.body?.model ??
      (usesFastModel
        ? (getFirebaseBuildConfig()?.fastModel ?? DEFAULT_FIREBASE_FAST_MODEL)
        : undefined);
    return resolved;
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

  @onDispositionPresent<LlmPendingFirebaseConfigure>('pendingFirebaseConfigure')
  private onPendingFirebaseConfigurePresent(_payload: LlmPendingFirebaseConfigure): void {
    const buildConfig = getFirebaseBuildConfig();
    if (buildConfig) {
      this.pulse(FirebaseAiSignalType.CONFIGURE, {
        ...buildConfig,
        ...(this.body?.isolatedBridge ? { isolatedBridge: true } : {}),
      });
    }
  }

  @onDispositionPresent<LlmPendingFirebaseCancel>('pendingFirebaseCancel')
  private onPendingFirebaseCancelPresent(_payload: LlmPendingFirebaseCancel): void {
    this.pulse(FirebaseAiSignalType.ABORT, {});
  }

  @onDispositionPresent<LlmPendingSessionCreation>('pendingSessionCreation')
  private onPendingSessionCreationPresent(_payload: LlmPendingSessionCreation): void {
    if ((this.body?.driver ?? LlmDriver.PROMPT_API) === LlmDriver.PROMPT_API) {
      const profile = this.resolveIntentParameters(this.body?.lastIntent ?? LlmIntent.CONVERSATIONAL);
      this.pulse(PromptApiSignalType.CREATE_SESSION, {
        systemInstruction: this.body?.systemInstruction,
        initialPrompts: this.body?.initialPrompts,
        ...(this.body?.seedPrompts?.length ? { seedPrompts: this.body.seedPrompts } : {}),
        language: this.body?.language,
        temperature: this.body?.temperature ?? profile.temperature,
        topK: this.body?.topK ?? profile.topK,
        force: Boolean(this.body?.forceRecreateSession),
        cloneFromBase: Boolean(this.body?.cloneFromBaseSession),
        resetBase: Boolean(this.body?.resetBaseSession),
        isolatedBridge: Boolean(this.body?.isolatedBridge),
      });
    }
  }

  @onDispositionPresent<LlmPendingPromptApiCancel>('pendingPromptApiCancel')
  private onPendingPromptApiCancelPresent(_payload: LlmPendingPromptApiCancel): void {
    const effectiveDriver =
      this.body?.resolvedDriver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
    if (effectiveDriver === LlmDriver.PROMPT_API) {
      this.pulse(PromptApiSignalType.ABORT, {});
    }
  }

  @onDispositionPresent<LlmPendingAppendFlush>('pendingAppendFlush')
  private onPendingAppendFlushPresent(payload: LlmPendingAppendFlush): void {
    if (payload.content && this.body?.hasActiveSession) {
      this.pulse(PromptApiSignalType.APPEND, {
        content: payload.content,
        role: payload.role,
        ...(payload.useFreshClone ? { useFreshClone: true } : {}),
        ...(payload.resetDraftClone ? { resetDraftClone: true } : {}),
      });
    }
  }

  @onDispositionPresent<LlmPendingStreamed>('pendingStreamed')
  private onPendingStreamedPresent(payload: LlmPendingStreamed): void {
    const { timestamp: _ts, ...streamedPayload } = payload;
    this.pulse(SignalType.STREAMED, streamedPayload);
  }

  @onDispositionPresent<LlmPendingAvailabilityCheck>('pendingAvailabilityCheck')
  private onPendingAvailabilityCheckPresent(_payload: LlmPendingAvailabilityCheck): void {
    this.pulse(PromptApiSignalType.CHECK_AVAILABILITY, {});
  }

  @onDispositionPresent<LlmPendingItem>('pendingStreamItem')
  private onPendingStreamItemPresent(payload: LlmPendingItem): void {
    this.pulse(SignalType.ITEM, payload);
  }

  @onDispositionPresent<LlmPendingFields>('pendingResolvedFields')
  private onPendingResolvedFieldsPresent(payload: LlmPendingFields): void {
    const { timestamp: _ts, ...fieldsPayload } = payload;
    this.pulse(SignalType.FIELDS, fieldsPayload);
  }

  @onDispositionPresent<LlmPendingPromptApiInfer>('pendingPromptApiInfer')
  private onPendingPromptApiInferPresent(entry: LlmPendingPromptApiInfer): void {
    const effectiveDriver =
      this.body?.resolvedDriver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
    if (effectiveDriver === LlmDriver.PROMPT_API) {
      const { payload } = entry;
      const effectiveIntent = payload.intent ?? this.body?.lastIntent;
      const profile = this.resolveIntentParameters(effectiveIntent);
      const effectiveTemperature =
        payload.temperature ?? this.body?.temperature ?? profile.temperature;
      const effectiveTopK = payload.topK ?? this.body?.topK ?? profile.topK;
      const systemInstruction = payload.systemInstruction ?? this.body?.systemInstruction;
      this.pulse(PromptApiSignalType.INFER, {
        prompt: payload.prompt,
        systemInstruction,
        initialPrompts: payload.initialPrompts ?? this.body?.initialPrompts,
        language: payload.language ?? this.body?.language,
        temperature: effectiveTemperature,
        topK: effectiveTopK,
        responseConstraint: payload.responseConstraint,
        omitResponseConstraintInput: payload.omitResponseConstraintInput,
        useFreshClone: payload.useFreshClone,
        ...(payload.adoptDraftClone ? { adoptDraftClone: true } : {}),
        isolatedBridge: Boolean(payload.isolatedBridge || this.body?.isolatedBridge),
        ...(payload.imageDataUrl ? { imageDataUrl: payload.imageDataUrl } : {}),
      });
    }
  }

  @onDispositionPresent<LlmPendingPromptApiStream>('pendingPromptApiStream')
  private onPendingPromptApiStreamPresent(payload: LlmPendingPromptApiStream): void {
    const effectiveDriver =
      this.body?.resolvedDriver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
    if (effectiveDriver === LlmDriver.PROMPT_API) {
      const profile = this.resolveIntentParameters(this.body?.lastIntent ?? LlmIntent.CONVERSATIONAL);
      this.pulse(PromptApiSignalType.STREAM, {
        prompt: payload.prompt,
        ...(payload.fallbackPrompt ? { fallbackPrompt: payload.fallbackPrompt } : {}),
        systemInstruction: this.body?.systemInstruction,
        initialPrompts: this.body?.initialPrompts,
        language: this.body?.language,
        temperature: this.body?.temperature ?? profile.temperature,
        topK: this.body?.topK ?? profile.topK,
        responseConstraint: this.body?.responseConstraint,
        omitResponseConstraintInput: this.body?.omitResponseConstraintInput,
        useFreshClone: payload.useFreshClone,
        ...(payload.adoptDraftClone ? { adoptDraftClone: true } : {}),
      });
    }
  }

  @onDispositionPresent<LlmPendingFirebaseInfer>('pendingFirebaseInfer')
  private onPendingFirebaseInferPresent(entry: LlmPendingFirebaseInfer): void {
    const { requestId, payload } = entry;
    const tools = payload.tools;
    const hasTools = Boolean(tools?.length);
    const effectiveIntent = payload.intent ?? this.body?.lastIntent;
    const profile = this.resolveIntentParameters(effectiveIntent);
    const skipPendingAppends = Boolean(payload.useFreshClone || payload.adoptDraftClone);
    const history = this.toFirebaseHistory(
      payload.initialPrompts ?? this.body?.initialPrompts,
      skipPendingAppends ? undefined : this.body?.pendingAppends,
    );
    const systemInstruction = payload.systemInstruction ?? this.body?.systemInstruction;
    const temperature = payload.temperature ?? this.body?.temperature ?? profile.temperature;
    const topK = payload.topK ?? this.body?.topK ?? profile.topK;
    const thinkingLevel =
      payload.thinkingLevel ?? this.body?.thinkingLevel ?? profile.thinkingLevel;
    const maxOutputTokens = payload.maxTokens ?? profile.maxTokens;
    const language = payload.language ?? this.body?.language;
    const selectedModel = this.resolveFirebaseModel(effectiveIntent);

    const resolvedMode = this.resolveFirebaseMode(effectiveIntent, hasTools);
    this.pulse(FirebaseAiSignalType.INFER, {
      requestId,
      prompt: payload.prompt,
      ...(systemInstruction ? { systemInstruction } : {}),
      ...(history ? { history } : {}),
      ...(selectedModel ? { model: selectedModel } : {}),
      mode: resolvedMode,
      ...(temperature !== undefined ? { temperature } : {}),
      ...(topK !== undefined ? { topK } : {}),
      ...(thinkingLevel ? { thinkingLevel } : {}),
      ...(maxOutputTokens ? { maxOutputTokens } : {}),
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
      ...(payload.isolatedBridge || this.body?.isolatedBridge ? { isolatedBridge: true } : {}),
    });
  }

  @onDispositionPresent<LlmPendingFirebaseStream>('pendingFirebaseStream')
  private onPendingFirebaseStreamPresent(entry: LlmPendingFirebaseStream): void {
    const { requestId, prompt } = entry;
    const effectiveIntent = this.body?.lastIntent;
    const profile = this.resolveIntentParameters(effectiveIntent);
    const effectiveTemperature = this.body?.temperature ?? profile.temperature;
    const effectiveTopK = this.body?.topK ?? profile.topK;
    const effectiveThinkingLevel = this.body?.thinkingLevel ?? profile.thinkingLevel;
    const selectedModel = this.resolveFirebaseModel(effectiveIntent);
    const history = this.body?.lastUseFreshClone
      ? undefined
      : this.toFirebaseHistory(
          this.body?.cloudHistory?.length ? this.body.cloudHistory : this.body?.initialPrompts,
        );
    const resolvedMode = this.resolveFirebaseMode(effectiveIntent, false);
    this.pulse(FirebaseAiSignalType.STREAM, {
      requestId,
      prompt,
      ...(this.body?.systemInstruction ? { systemInstruction: this.body.systemInstruction } : {}),
      ...(history ? { history } : {}),
      ...(selectedModel ? { model: selectedModel } : {}),
      mode: resolvedMode,
      ...(effectiveTemperature !== undefined ? { temperature: effectiveTemperature } : {}),
      ...(effectiveTopK !== undefined ? { topK: effectiveTopK } : {}),
      ...(effectiveThinkingLevel ? { thinkingLevel: effectiveThinkingLevel } : {}),
      ...(profile.maxTokens ? { maxOutputTokens: profile.maxTokens } : {}),
      ...(this.body?.responseConstraint ? { responseJsonSchema: this.body.responseConstraint } : {}),
      ...(this.body?.lastStreamImageDataUrl ? { imageDataUrl: this.body.lastStreamImageDataUrl } : {}),
      ...(this.body?.language ? { language: this.body.language } : {}),
      ...(this.body?.isolatedBridge ? { isolatedBridge: true } : {}),
    });
  }

  @onDispositionPresent<LlmPendingSessionCreated>('pendingSessionCreated')
  private onPendingSessionCreatedPresent(payload: LlmPendingSessionCreated): void {
    this.pulse(SignalType.SESSION_CREATED, payload);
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

  @onDispositionPresent<LlmPendingResponse>('pendingResponse')
  private onPendingResponsePresent(payload: LlmPendingResponse): void {
    const { timestamp: _ts, ...responsePayload } = payload;
    this.pulse(SignalType.RESPONSE, responsePayload);
  }

  @onDispositionPresent<LlmPendingError>('pendingError')
  private onPendingErrorPresent(payload: LlmPendingError): void {
    const { timestamp: _ts, ...errorPayload } = payload;
    this.pulse(SignalType.ERROR, errorPayload);
  }

  @onDispositionPresent<LlmPendingPublishedStatus>('pendingPublishedStatus')
  private onPendingPublishedStatusPresent(payload: LlmPendingPublishedStatus): void {
    if (!this.body?.isolatedBridge) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'llm.status',
        value: payload,
      });
    }
  }
}

export default LlmUca;

