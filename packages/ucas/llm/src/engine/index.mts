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
  createObservedTextStream,
  SignalType as StreamTransformerSignalType,
  DataType as StreamTransformerDataType,
} from '@nhiko/capability-stream-transformer/engine';
import type {
  StreamTransformerIntentResult,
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
  llmCancelPayloadSchema,
  llmClearPayloadSchema,
  llmDestroyPayloadSchema,
  llmStatusResultSchema,
  llmProgressResultSchema,
  llmSessionCreatedResultSchema,
  llmResponseResultSchema,
  llmStreamResultSchema,
  llmStreamedResultSchema,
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
  LlmCancelPayload,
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
      StreamTransformerSignalType.INTENT,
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
        signal: StreamTransformerSignalType.INTENT,
        type: StreamTransformerDataType.INTENT_RESULT,
        description: 'React to resolved stateUpdate delta from StreamTransformer',
        handler: LlmUca.prototype.handleStreamTransformerIntent,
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
        signal: SignalType.INTENT,
        type: DataType.INTENT_RESULT,
        schema: llmIntentResultSchema,
        description: 'Structured stateUpdate delta emitted upon assistant stream completion',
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

  private resolveHardwareScoreAndRecommendation(
    ramGb: number,
    hasWebGpu: boolean,
  ): { score: LlmSuitabilityScoreValue; recommendation: LlmRecommendationValue } {
    const isIdeal = ramGb >= 16 && hasWebGpu;
    const isAdequate = ramGb >= 8 || hasWebGpu;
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
    const { score, recommendation } = this.resolveHardwareScoreAndRecommendation(ramGb, hasWebGpu);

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
    return hasTools || intent === LlmIntent.TOOLING
      ? FirebaseAiInferenceMode.ONLY_IN_CLOUD
      : policy === LlmRoutingPolicy.LOCAL_ONLY || intent === LlmIntent.PRIVATE
        ? FirebaseAiInferenceMode.ONLY_ON_DEVICE
        : policy === LlmRoutingPolicy.LOCAL_FIRST || policy === LlmRoutingPolicy.AUTO
          ? FirebaseAiInferenceMode.PREFER_ON_DEVICE
          : FirebaseAiInferenceMode.PREFER_IN_CLOUD;
  }

  private compactCloudHistoryPrompt(rawPrompt: string): string {
    const compacted = rawPrompt
      .replace(/<directive>[\s\S]*?<\/directive>/gi, '')
      .replace(/<context>[\s\S]*?<\/context>/gi, '')
      .replace(/<requirements_updated>[\s\S]*?<\/requirements_updated>/gi, '')
      .replace(/^Links:[^\n]*$/gim, '')
      .replace(
        /\[NAVIGATION_SESSION_UPDATE\]:\s*(\{[^\n]*\})/g,
        (_match, jsonText: string) => {
          let label = '';
          try {
            const parsed = JSON.parse(jsonText) as { title?: string; query?: string };
            label = parsed.title?.trim() || parsed.query?.trim() || '';
          } catch {
            label = '';
          }
          return label ? `[NAV]: ${label}` : '';
        },
      )
      .split(/\n?##\n?/)
      .map((section) => section.trim())
      .filter((section) => section.length > 0)
      .join('\n##\n')
      .trim();

    return compacted || rawPrompt.trim();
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
    const promptApiStatus = this.body?.suitability?.promptApiStatus;
    const isOnline = this.body?.firebaseOnline ?? this.isNetworkOnline();
    const canUseCloudFirst =
      policy === LlmRoutingPolicy.REMOTE_FIRST &&
      Boolean(this.body?.firebaseReady || this.body?.firebaseConfigured) &&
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
      thinkingLevel: payload?.thinkingLevel ?? this.body?.thinkingLevel,
      ...(switchingAwayFromActiveFirebase
        ? {
            resolvedDriver: driver,
            resolvedProvider: provider,
            pendingFirebaseOperation: null,
            firebaseCancelExecutionId: (this.body?.firebaseCancelExecutionId ?? 0) + 1,
          }
        : {}),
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
    const policy = payload?.policy ?? this.body?.policy ?? LlmRoutingPolicy.AUTO;
    const promptApiStatus = this.body?.suitability?.promptApiStatus;
    const isOnline = this.body?.firebaseOnline ?? this.isNetworkOnline();
    const useGeminiSession =
      (this.body?.driver === LlmDriver.GEMINI &&
        policy !== LlmRoutingPolicy.LOCAL_ONLY &&
        policy !== LlmRoutingPolicy.LOCAL_FIRST) ||
      policy === LlmRoutingPolicy.REMOTE_ONLY ||
      (policy === LlmRoutingPolicy.REMOTE_FIRST &&
        Boolean(this.body?.firebaseReady || this.body?.firebaseConfigured) &&
        isOnline) ||
      (policy !== LlmRoutingPolicy.LOCAL_ONLY &&
        promptApiStatus === 'no' &&
        Boolean(this.body?.firebaseReady || this.body?.firebaseConfigured) &&
        isOnline);

    const initialHistorySeed = payload?.seedPrompts?.length
      ? payload.seedPrompts
      : (payload?.initialPrompts ?? this.body?.initialPrompts ?? []);
    const commonPatch: Partial<LlmBody> = {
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
        driver: LlmDriver.PROMPT_API,
        provider: LlmProvider.LOCAL,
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
    const queuedAppends = payload?.useFreshClone ? [] : (this.body?.pendingAppends ?? []);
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

    this.updateDisposition({
      lastPrompt: effectivePayload?.prompt,
      lastIntent: effectivePayload?.intent,
      resolvedDriver: driver,
      resolvedProvider: provider,
      responseConstraint: effectivePayload?.responseConstraint,
      omitResponseConstraintInput: effectivePayload?.omitResponseConstraintInput,
      pendingInferPayload: effectivePayload,
      pendingFirebaseOperation: effectivePayload && isGemini ? 'infer' : null,
      ...(shouldFlushPromptApiAppends
        ? {
            pendingAppends: [],
            pendingAppendFlushText: queuedAppends.join('\n'),
            pendingAppendFlushRole: 'user' as const,
            pendingAppendFlushUseFreshClone: false,
            pendingAppendFlushResetDraftClone: false,
            appendFlushId: (this.body?.appendFlushId ?? 0) + 1,
          }
        : shouldInlinePromptApiAppends
          ? { pendingAppends: [] }
          : {}),
      ...(effectivePayload && isGemini
        ? {
            firebaseInferExecutionId: (this.body?.firebaseInferExecutionId ?? 0) + 1,
          }
        : effectivePayload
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
    responseConstraint?: Record<string, unknown>;
    systemInstruction?: string;
    expectIntent?: boolean;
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
      accumulated?: string;
      responseConstraint?: Record<string, unknown>;
      systemInstruction?: string;
      expectIntent?: boolean;
      useFreshClone?: boolean;
      resetDraftClone?: boolean;
      adoptDraftClone?: boolean;
    };

    const delta = (chunk.delta ?? chunk.text ?? '').trim();
    const accumulated = (chunk.accumulated ?? '').trim();
    const isFinal = Boolean(chunk.isFinal);
    const prompt = chunk.prompt?.trim();
    const fallbackPrompt = chunk.fallbackPrompt?.trim();

    return {
      isFinal,
      delta,
      accumulated,
      prompt: prompt || undefined,
      fallbackPrompt: fallbackPrompt || undefined,
      responseConstraint: chunk.responseConstraint,
      systemInstruction: chunk.systemInstruction,
      expectIntent: chunk.expectIntent,
      useFreshClone: chunk.useFreshClone,
      resetDraftClone: chunk.resetDraftClone,
      adoptDraftClone: chunk.adoptDraftClone,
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
          pendingAppendFlushRole: 'user',
          pendingAppendFlushUseFreshClone: false,
          pendingAppendFlushResetDraftClone: false,
          appendFlushId: (this.body?.appendFlushId ?? 0) + 1,
        }
      : {
          status: LlmStatus.READY,
        };
  }

  private resolveOwnerTag(): string {
    const parts = String(this.id ?? 'llm').split(':').filter(Boolean);
    return parts.length >= 2 ? (parts[parts.length - 2] ?? 'llm') : (parts[0] ?? 'llm');
  }

  private enqueuePendingAppend(delta: string): void {
    const current = this.body?.pendingAppends ?? [];
    const isNavContext = delta.includes('[NAVIGATION_SESSION_UPDATE]:');
    const filtered = isNavContext
      ? current.filter((item) => !item.includes('[NAVIGATION_SESSION_UPDATE]:'))
      : current;
    const nextAppends = [...filtered, delta].slice(-8);
    console.info(
      `[LlmUca][${this.resolveOwnerTag()}] 📥 APPEND QUEUED (${nextAppends.length} en cola):\n${delta}`,
    );
    this.updateDisposition({
      pendingAppends: nextAppends,
    });
  }

  private enqueueOrSkipAppend(delta: string, queueIfBusy: boolean, skipLog: string): void {
    if (queueIfBusy) {
      this.enqueuePendingAppend(delta);
    } else {
      console.log(skipLog);
    }
  }

  private flushStandardAppend(delta: string, role: 'system' | 'user' | 'assistant'): void {
    const queued = this.body?.pendingAppends ?? [];
    const combined = queued.length > 0 ? [...queued, delta].join('\n') : delta;
    const flushRole = queued.length > 0 ? 'user' : role;
    console.log('[LlmUca] ➡️ Inyectando chunk parcial al contexto del modelo (append):', combined);
    this.updateDisposition({
      ...(queued.length > 0 ? { pendingAppends: [] } : {}),
      pendingAppendFlushText: combined,
      pendingAppendFlushRole: flushRole,
      pendingAppendFlushUseFreshClone: false,
      pendingAppendFlushResetDraftClone: false,
      appendFlushId: (this.body?.appendFlushId ?? 0) + 1,
    });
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
      console.log('[LlmUca] ➡️ Inyectando chunk parcial al clon borrador (draft append):', delta);
      this.updateDisposition({
        pendingAppendFlushText: delta,
        pendingAppendFlushRole: role,
        pendingAppendFlushUseFreshClone: true,
        pendingAppendFlushResetDraftClone: resetDraftClone,
        appendFlushId: (this.body?.appendFlushId ?? 0) + 1,
      });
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
      responseConstraint?: Record<string, unknown>;
      systemInstruction?: string;
      expectIntent?: boolean;
      useFreshClone?: boolean;
      adoptDraftClone?: boolean;
    },
    appendedInCurrentTurn: boolean,
    streamPayload?: LlmStreamPayload,
  ): void {
    const prompt = this.resolveFinalPrompt(chunk, appendedInCurrentTurn);
    if (prompt && prompt.trim()) {
      console.log('[LlmUca] 🚀 Final turn chunk received. Dispatching stream inference:', prompt);
      const effectivePayload: LlmStreamPayload | undefined = streamPayload
        ? {
            ...streamPayload,
            ...(chunk.fallbackPrompt ? { fallbackPrompt: chunk.fallbackPrompt } : {}),
            ...(chunk.useFreshClone !== undefined ? { useFreshClone: chunk.useFreshClone } : {}),
            ...(chunk.adoptDraftClone !== undefined
              ? { adoptDraftClone: chunk.adoptDraftClone }
              : {}),
            ...(chunk.responseConstraint ? { responseConstraint: chunk.responseConstraint } : {}),
            ...(chunk.systemInstruction ? { systemInstruction: chunk.systemInstruction } : {}),
            ...(chunk.expectIntent !== undefined ? { expectIntent: chunk.expectIntent } : {}),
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
        console.warn('[LlmUca] Error consuming incoming stream:', err);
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
      thinkingLevel: effectiveThinkingLevel,
      responseConstraint: payload?.responseConstraint,
      omitResponseConstraintInput: payload?.omitResponseConstraintInput,
      lastUseFreshClone: Boolean(payload?.useFreshClone),
      lastAdoptDraftClone: Boolean(payload?.adoptDraftClone),
      lastFallbackPrompt: payload?.fallbackPrompt,
      expectIntent: payload?.expectIntent ?? true,
      status: LlmStatus.STREAMING,
    };

    const abortStaleFirebasePatch: Partial<LlmBody> = this.body?.pendingFirebaseOperation
      ? {
          firebaseCancelExecutionId: (this.body?.firebaseCancelExecutionId ?? 0) + 1,
        }
      : {};

    let patch: Partial<LlmBody>;
    if (isGemini) {
      const nextFirebaseStreamId = (this.body?.firebaseStreamExecutionId ?? 0) + 1;
      const queuedAppends = payload?.useFreshClone ? [] : (this.body?.pendingAppends ?? []);
      const effectiveCloudPrompt =
        queuedAppends.length > 0 ? [...queuedAppends, prompt].join('\n##\n') : prompt;
      patch = {
        ...basePatch,
        lastPrompt: effectiveCloudPrompt,
        lastFirebaseTurnPrompt: effectiveCloudPrompt,
        pendingAppends: [],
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
        ...abortStaleFirebasePatch,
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
      const queuedAppends = payload?.useFreshClone ? [] : (this.body?.pendingAppends ?? []);
      patch = {
        ...basePatch,
        ...abortStaleFirebasePatch,
        pendingFirebaseOperation: null,
        ...(queuedAppends.length > 0
          ? {
              pendingAppends: [],
              pendingAppendFlushText: queuedAppends.join('\n'),
              pendingAppendFlushRole: 'user' as const,
              pendingAppendFlushUseFreshClone: false,
              pendingAppendFlushResetDraftClone: false,
              appendFlushId: (this.body?.appendFlushId ?? 0) + 1,
            }
          : {}),
        activeStreamExecutionId: nextExecutionId,
        pendingStreamPrompt: undefined,
      };
    }

    this.updateDisposition(patch);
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
    if (afterCancelDirective) {
      console.info(
        `[LlmUca][${this.resolveOwnerTag()}] 📥 APPEND QUEUED AFTER CANCEL (${nextQueuedWithDirective.length} en cola):\n${afterCancelDirective}`,
      );
    }
    return {
      ...(isGemini
        ? { firebaseCancelExecutionId: (this.body?.firebaseCancelExecutionId ?? 0) + 1 }
        : { cancelExecutionId: (this.body?.cancelExecutionId ?? 0) + 1 }),
      pendingFirebaseOperation: null,
      pendingStreamPrompt: undefined,
      activePromptApiStreamReader: null,
      activeStreamAccumulated: '',
      ...(readyPatch.pendingAppendFlushText ? {} : { pendingAppendFlushText: undefined }),
      ...readyPatch,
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
    if (wasBusy) {
      this.cancelActiveStreamReader();
      this.updateDisposition(this.buildBusyCancelPatch(afterCancelDirective));
    } else if (afterCancelDirective) {
      this.enqueuePendingAppend(afterCancelDirective);
    }
  }

  private handleClear(_signal: Signal): void {
    this.updateDisposition({
      lastPrompt: undefined,
      lastResponse: undefined,
      lastFirebaseTurnPrompt: undefined,
      cloudHistory: [],
      pendingStreamPrompt: undefined,
      pendingAppends: [],
      activeStreamAccumulated: undefined,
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
    const responseText = payload?.text ?? '';
    console.info(
      `[LlmUca][${this.resolveOwnerTag()}] 🤖 INFER RESPONSE (prompt-api | chars=${responseText.length}):\n${responseText}`,
    );
    this.updateDisposition({
      lastResponse: responseText,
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
      const queuedAppends = this.body?.pendingAppends ?? [];
      console.log('[LlmUca] ✅ Sesión de Prompt API creada y calentada. Despachando inferencia stream encolada...');
      patch = {
        ...baseCreatedPatch,
        ...(queuedAppends.length > 0
          ? {
              pendingAppends: [],
              pendingAppendFlushText: queuedAppends.join('\n'),
              pendingAppendFlushRole: 'user' as const,
              pendingAppendFlushUseFreshClone: false,
              pendingAppendFlushResetDraftClone: false,
              appendFlushId: (this.body?.appendFlushId ?? 0) + 1,
            }
          : {}),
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
    const ownerTag = this.resolveOwnerTag();
    return createObservedTextStream(sourceStream, (rawResponse: string) => {
      console.info(
        `[LlmUca][${ownerTag}] 🤖 STREAM RESPONSE (${isFirebase ? 'firebase-ai' : 'prompt-api'} | executionId=${executionId ?? 0} | chars=${rawResponse.length}):\n${rawResponse}`,
      );
      const currentExecutionId = isFirebase
        ? this.body?.firebaseStreamExecutionId
        : this.body?.activeStreamExecutionId;
      const isCurrentStream = executionId === undefined || currentExecutionId === executionId;
      if (isCurrentStream && this.body?.status === LlmStatus.STREAMING) {
        console.log(`[LlmUca][${ownerTag}] ✅ Stream completado. Transicionando status a READY.`);
        const completedTurnPrompt = (
          this.body?.lastFirebaseTurnPrompt ?? this.body?.lastPrompt ?? ''
        ).trim();
        const trimmedReply = rawResponse.trim();
        const cloudHistoryPatch: Partial<LlmBody> =
          isFirebase && completedTurnPrompt && trimmedReply
            ? {
                cloudHistory: this.normalizeCloudHistory([
                  ...(this.body?.cloudHistory ?? []),
                  { role: 'user', content: this.compactCloudHistoryPrompt(completedTurnPrompt) },
                  { role: 'assistant', content: trimmedReply },
                ]),
              }
            : {};
        this.updateDisposition({
          ...this.buildReadyStatusUpdate(),
          ...cloudHistoryPatch,
        });
      }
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

  private handleStreamTransformerIntent(signal: Signal): void {
    const intent = this.extractPayload<StreamTransformerIntentResult>(signal.value);
    if (intent && typeof intent === 'object' && intent.stateUpdate) {
      this.updateDisposition({
        pendingResolvedIntent: {
          ...(intent.speech !== undefined ? { speech: intent.speech } : {}),
          ...(intent.navigation !== undefined ? { navigation: intent.navigation } : {}),
          ...(intent.reasoning !== undefined ? { reasoning: intent.reasoning } : {}),
          ...(intent.navigationAim !== undefined ? { navigationAim: intent.navigationAim } : {}),
          ...(intent.dispatcherAim !== undefined ? { dispatcherAim: intent.dispatcherAim } : {}),
          stateUpdate: intent.stateUpdate,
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
    const isPersistentStreamFailure =
      isStreamError &&
      !this.body?.activeStreamAccumulated &&
      Boolean(this.body?.retriedLastPromptOnError);
    const canPromoteToFirebase =
      (isCreateSessionFailure || isPersistentStreamFailure) &&
      policy !== LlmRoutingPolicy.LOCAL_ONLY &&
      Boolean(this.body?.firebaseReady || this.body?.firebaseConfigured) &&
      this.isNetworkOnline();

    if (canPromoteToFirebase) {
      const firebaseReady = Boolean(this.body?.firebaseReady);
      const pendingPrompt = this.body?.pendingStreamPrompt ?? (isPersistentStreamFailure ? this.body?.lastPrompt : undefined);
      console.warn('[LlmUca] ⚠️ Prompt API local falló; promoviendo Assistant al fallback en la nube (Firebase AI):', payload);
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
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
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
      (policy === LlmRoutingPolicy.REMOTE_ONLY ||
        policy === LlmRoutingPolicy.REMOTE_FIRST ||
        promptApiStatus === 'no');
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
    console.info(
      `[LlmUca][${this.resolveOwnerTag()}] 🤖 INFER RESPONSE (firebase-ai | model=${payload?.model ?? 'unknown'} | functionCalls=${payload?.functionCalls?.length ?? 0} | chars=${responseText.length}):\n${responseText}`,
    );
    const metadata = payload?.usageMetadata;
    const promptTokens =
      typeof metadata?.promptTokenCount === 'number' ? metadata.promptTokenCount : undefined;
    const completionTokens =
      typeof metadata?.candidatesTokenCount === 'number' ? metadata.candidatesTokenCount : undefined;
    const totalTokens =
      typeof metadata?.totalTokenCount === 'number' ? metadata.totalTokenCount : undefined;

    const consumedPendingAppends = !this.body?.pendingInferPayload?.useFreshClone;

    this.updateDisposition({
      lastResponse: responseText,
      lastInferenceSource: payload?.inferenceSource,
      lastModel: payload?.model,
      pendingInferPayload: null,
      pendingFirebaseOperation: null,
      ...(consumedPendingAppends ? { pendingAppends: [] } : {}),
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

  private cancelStaleFirebaseStream(stream?: ReadableStream<unknown>): void {
    if (stream && typeof stream.cancel === 'function') {
      void stream.cancel('Stale Firebase AI stream after driver switch').catch(() => undefined);
    }
  }

  private handleFirebaseAiStreamed(signal: Signal): void {
    const payload = signal.value as FirebaseAiStreamedResult | undefined;
    const isStaleFirebaseStream =
      !this.body?.pendingFirebaseOperation && this.body?.driver !== LlmDriver.GEMINI;
    if (!isStaleFirebaseStream) {
      this.pipeIncomingStreamToTransformer(payload?.stream, 'Firebase AI', true);
    } else {
      this.cancelStaleFirebaseStream(payload?.stream);
      console.info(
        `[LlmUca][${this.resolveOwnerTag()}] ℹ️ Ignorando stream tardío de Firebase AI tras cambio de driver.`,
      );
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
    return {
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
            errorEventId: (this.body?.errorEventId ?? 0) + 1,
            status: LlmStatus.ERROR,
          }
        : {}),
    };
  }

  private buildFirebaseStreamFallbackPatch(): Partial<LlmBody> {
    const hasSession = Boolean(this.body?.hasActiveSession);
    const needsSession = !hasSession && !this.body?.isCreatingSession;
    return {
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
    const isInferFallback =
      canFallbackToPromptApi &&
      (operation === 'infer' || operation === FirebaseAiSignalType.INFER) &&
      Boolean(this.body?.pendingInferPayload);
    const isStreamFallback =
      canFallbackToPromptApi &&
      (operation === 'stream' || operation === FirebaseAiSignalType.STREAM) &&
      Boolean(this.body?.lastPrompt?.trim()) &&
      !this.body?.activeStreamAccumulated;
    const isStaleError =
      !isConfigureError &&
      !this.body?.pendingFirebaseOperation &&
      this.body?.driver !== LlmDriver.GEMINI;

    return isStaleError
      ? null
      : isConfigureError
        ? this.buildFirebaseConfigureErrorPatch(operation, payload, policy, promptApiStatus)
        : isInferFallback
          ? {
              resolvedDriver: LlmDriver.PROMPT_API,
              resolvedProvider: LlmProvider.LOCAL,
              pendingFirebaseOperation: null,
              activeInferExecutionId: (this.body?.activeInferExecutionId ?? 0) + 1,
              status: LlmStatus.INFERRING,
            }
          : isStreamFallback
            ? this.buildFirebaseStreamFallbackPatch()
            : {
                pendingFirebaseOperation: null,
                isCreatingSession: false,
                sessionRequested: false,
                lastError: {
                  operation,
                  message: payload?.message ?? 'Unknown Firebase AI error',
                  code: payload?.code ?? 'FIREBASE_AI_ERROR',
                },
                errorEventId: (this.body?.errorEventId ?? 0) + 1,
                status: LlmStatus.ERROR,
              };
  }

  private handleFirebaseAiError(signal: Signal): void {
    const payload = this.extractPayload<FirebaseAiErrorResult>(signal.value);
    const operation = payload?.operation ?? this.body?.pendingFirebaseOperation ?? 'firebase-ai';
    const patch = this.resolveFirebaseAiErrorPatch(operation, payload);
    if (patch) {
      this.updateDisposition(patch);
    }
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
      const role = this.body?.pendingAppendFlushRole ?? 'user';
      const useFreshClone = Boolean(this.body?.pendingAppendFlushUseFreshClone);
      const resetDraftClone = Boolean(this.body?.pendingAppendFlushResetDraftClone);
      console.info(
        `[LlmUca][${this.resolveOwnerTag()}] 📤 APPEND FLUSH (flushId=${flushId} | role=${role} | draftClone=${useFreshClone}${resetDraftClone ? ' | reset' : ''}):\n${content}`,
      );
      this.pulse(PromptApiSignalType.APPEND, {
        content,
        role,
        ...(useFreshClone ? { useFreshClone: true } : {}),
        ...(resetDraftClone ? { resetDraftClone: true } : {}),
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

  @onDispositionChanged<number>('resolvedIntentEventId')
  private onResolvedIntentEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingResolvedIntent) {
      this.pulse(SignalType.INTENT, this.body.pendingResolvedIntent);
    }
  }

  private resolveIntentParameters(intent?: string): LlmIntentParameterProfile {
    const key = (intent as LlmIntent) ?? LlmIntent.AUTO;
    return LLM_INTENT_PARAMETER_PROFILES[key] ?? LLM_INTENT_PARAMETER_PROFILES[LlmIntent.AUTO];
  }

  @onDispositionChanged<number>('activeInferExecutionId')
  private onInferExecutionIdChanged(executionId?: number): void {
    const payload = this.body?.pendingInferPayload;
    const effectiveDriver =
      this.body?.resolvedDriver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
    if (executionId && payload && effectiveDriver === LlmDriver.PROMPT_API) {
      const ownerTag = this.resolveOwnerTag();
      const effectiveIntent = payload.intent ?? this.body?.lastIntent;
      const profile = this.resolveIntentParameters(effectiveIntent);
      const effectiveTemperature =
        payload.temperature ?? this.body?.temperature ?? profile.temperature;
      const effectiveTopK = payload.topK ?? this.body?.topK ?? profile.topK;
      const systemInstruction = payload.systemInstruction ?? this.body?.systemInstruction;
      console.info(
        `[LlmUca][${ownerTag}] 📝 INFER PROMPT (prompt-api | executionId=${executionId} | intent=${effectiveIntent ?? 'auto'} | freshClone=${Boolean(payload.useFreshClone)} | systemChars=${systemInstruction?.length ?? 0}):${executionId === 1 && systemInstruction ? `\n[SYSTEM_INSTRUCTION]:\n${systemInstruction}` : ''}\n[PROMPT]:\n${payload.prompt}`,
      );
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
        ...(payload.imageDataUrl ? { imageDataUrl: payload.imageDataUrl } : {}),
      });
    }
  }

  @onDispositionChanged<number>('activeStreamExecutionId')
  private onStreamExecutionIdChanged(executionId?: number): void {
    const effectiveDriver =
      this.body?.resolvedDriver ?? this.body?.driver ?? LlmDriver.PROMPT_API;
    if (executionId && effectiveDriver === LlmDriver.PROMPT_API) {
      const ownerTag = this.resolveOwnerTag();
      const profile = this.resolveIntentParameters(this.body?.lastIntent ?? LlmIntent.CONVERSATIONAL);
      const prompt = this.body?.lastPrompt ?? '';
      const useFreshClone = Boolean(this.body?.lastUseFreshClone);
      const adoptDraftClone = Boolean(this.body?.lastAdoptDraftClone);
      const fallbackPrompt = this.body?.lastFallbackPrompt;
      console.info(
        `[LlmUca][${ownerTag}] 📝 STREAM PROMPT (prompt-api | executionId=${executionId} | intent=${this.body?.lastIntent ?? 'conversational'} | freshClone=${useFreshClone}${adoptDraftClone ? ' | adoptDraft=true' : ''}):\n[PROMPT]:\n${prompt}`,
      );
      this.pulse(PromptApiSignalType.STREAM, {
        prompt,
        ...(fallbackPrompt ? { fallbackPrompt } : {}),
        systemInstruction: this.body?.systemInstruction,
        initialPrompts: this.body?.initialPrompts,
        language: this.body?.language,
        temperature: this.body?.temperature ?? profile.temperature,
        topK: this.body?.topK ?? profile.topK,
        responseConstraint: this.body?.responseConstraint,
        omitResponseConstraintInput: this.body?.omitResponseConstraintInput,
        useFreshClone,
        ...(adoptDraftClone ? { adoptDraftClone: true } : {}),
      });
    }
  }

  @onDispositionChanged<number>('sessionCreationId')
  private onSessionCreationIdChanged(creationId?: number): void {
    if (creationId && (this.body?.driver ?? LlmDriver.PROMPT_API) === LlmDriver.PROMPT_API) {
      const ownerTag = this.resolveOwnerTag();
      const profile = this.resolveIntentParameters(this.body?.lastIntent ?? LlmIntent.CONVERSATIONAL);
      const sysInst = this.body?.systemInstruction ?? '';
      console.info(
        `[LlmUca][${ownerTag}] 🏗️ CREATE_SESSION (prompt-api | creationId=${creationId} | force=${Boolean(this.body?.forceRecreateSession)} | systemChars=${sysInst.length}):${sysInst ? `\n[SYSTEM_INSTRUCTION]:\n${sysInst}` : ''}`,
      );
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

  private resolveFirebaseModel(intent?: LlmIntentValue): string | undefined {
    const usesFastModel =
      intent === LlmIntent.TOOLING ||
      intent === LlmIntent.FAST ||
      intent === LlmIntent.CONVERSATIONAL ||
      intent === LlmIntent.REASONING;
    const resolved =
      this.body?.model ??
      (usesFastModel
        ? (getFirebaseBuildConfig()?.fastModel ?? DEFAULT_FIREBASE_FAST_MODEL)
        : undefined);
    return resolved;
  }

  @onDispositionChanged<number>('firebaseInferExecutionId')
  private onFirebaseInferExecutionIdChanged(executionId?: number): void {
    const payload = this.body?.pendingInferPayload;
    if (executionId && payload) {
      const tools = payload.tools;
      const hasTools = Boolean(tools?.length);
      const effectiveIntent = payload.intent ?? this.body?.lastIntent;
      const profile = this.resolveIntentParameters(effectiveIntent);
      const history = this.toFirebaseHistory(
        payload.initialPrompts ?? this.body?.initialPrompts,
        payload.useFreshClone ? undefined : this.body?.pendingAppends,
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
      const ownerTag = this.resolveOwnerTag();
      const historyBlock =
        history && history.length > 0
          ? `\n[HISTORY]:\n${history.map((turn) => `${turn.role}: ${turn.content}`).join('\n')}`
          : '';
      console.info(
        `[LlmUca][${ownerTag}] 📝 INFER PROMPT (firebase-ai | executionId=${executionId} | model=${selectedModel ?? 'default'} | mode=${resolvedMode} | intent=${effectiveIntent ?? 'auto'} | tools=${tools?.map((tool) => tool.name).join(',') || 'none'} | thinking=${thinkingLevel ?? 'default'} | history=${history?.length ?? 0} | systemChars=${systemInstruction?.length ?? 0}):${executionId === 1 && systemInstruction ? `\n[SYSTEM_INSTRUCTION]:\n${systemInstruction}` : ''}${historyBlock}\n[PROMPT]:\n${payload.prompt}`,
      );
      this.pulse(FirebaseAiSignalType.INFER, {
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
      });
    }
  }

  @onDispositionChanged<number>('firebaseStreamExecutionId')
  private onFirebaseStreamExecutionIdChanged(executionId?: number): void {
    const prompt = this.body?.lastPrompt;
    if (executionId && prompt) {
      const effectiveIntent = this.body?.lastIntent;
      const profile = this.resolveIntentParameters(effectiveIntent);
      const effectiveTemperature = this.body?.temperature ?? profile.temperature;
      const effectiveTopK = this.body?.topK ?? profile.topK;
      const effectiveThinkingLevel = this.body?.thinkingLevel ?? profile.thinkingLevel;
      const selectedModel = this.resolveFirebaseModel(effectiveIntent);
      const history = this.toFirebaseHistory(
        this.body?.cloudHistory?.length ? this.body.cloudHistory : this.body?.initialPrompts,
      );
      const resolvedMode = this.resolveFirebaseMode(effectiveIntent, false);
      const ownerTag = this.resolveOwnerTag();
      const historyBlock =
        history && history.length > 0
          ? `\n[HISTORY]:\n${history.map((turn) => `${turn.role}: ${turn.content}`).join('\n')}`
          : '';
      console.info(
        `[LlmUca][${ownerTag}] 📝 STREAM PROMPT (firebase-ai | executionId=${executionId} | model=${selectedModel ?? 'default'} | mode=${resolvedMode} | intent=${effectiveIntent ?? 'auto'} | thinking=${effectiveThinkingLevel ?? 'default'} | history=${history?.length ?? 0}):${historyBlock}\n[PROMPT]:\n${prompt}`,
      );
      this.pulse(FirebaseAiSignalType.STREAM, {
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

  @onDispositionPresent<LlmTokenUsage>('tokenUsage')
  private onTokenUsage(usage: LlmTokenUsage): void {
    this.pulse(SignalType.TOKENS, {
      usage,
    });
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(eventId?: number): void {
    const error = this.body?.lastError;
    if (eventId && error) {
      this.pulse(SignalType.ERROR, {
        operation: error.operation,
        message: error.message,
        code: error.code,
      });
    }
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

