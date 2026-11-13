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
  EngineNavigationUca,
} from '@nhiko/uca-navigation/engine';
import {
  EngineDom,
} from '@nhiko/capability-dom/engine';
import {
  SignalType as DomSignalType,
  DataType as DomDataType,
  type PageActionCatalog,
} from '@nhiko/capability-dom/types';
import {
  pageActionCatalogSchema,
  formatPageCatalogForPrompt,
} from '@nhiko/capability-dom/schema';
import {
  SignalType as NavigationSignalType,
  DataType as NavigationDataType,
} from '@nhiko/uca-navigation/types';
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
import {
  __ID__,
  SignalType,
  DataType,
  DEFAULT_LANGUAGE,
  DEFAULT_ASSISTANT_BODY,
  DEFAULT_ASSISTANT_TEMPERATURE,
  DEFAULT_ASSISTANT_TOP_K,
  resolveSystemInstruction,
  resolveInitialPrompts,
  type AssistantStatusValue,
} from '../constants.mjs';
import { assistantResponseSchema, ASSISTANT_RESPONSE_JSON_SCHEMA } from '../schema.mjs';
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
  navigationSessionSchema,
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
  AssistantAvailableResult,
  AssistantProgressResult,
  AssistantNavigateResult,
  NavigationSession,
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
      this.addToCatalog(EngineNavigationUca, { source: `${this.id}:${EngineNavigationUca.__ID__}` }),
      this.addToCatalog(EngineDom, { source: `${this.id}:${EngineDom.__ID__}` }),
    ];
  }

  static override disposition: Disposition<AssistantBody> = {
    aim: {
      description: AssistantUca.AIM,
      body: {
        ...DEFAULT_ASSISTANT_BODY,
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
      NavigationSignalType.NAVIGATED,
      NavigationSignalType.LOADED,
      NavigationSignalType.SNAPSHOT_RESULT,
      NavigationSignalType.SESSION,
      NavigationSignalType.ERROR,
      DomSignalType.ACTIONS,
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
      {
        signal: NavigationSignalType.NAVIGATED,
        type: NavigationDataType.NAVIGATED,
        description: 'Reaccionar al inicio o progreso de navegación reportado por Navigation UCA',
        handler: AssistantUca.prototype.handleNavigationNavigated,
      },
      {
        signal: NavigationSignalType.LOADED,
        type: NavigationDataType.LOADED,
        description: 'Reaccionar a la finalización de carga de página web reportada por Navigation UCA',
        handler: AssistantUca.prototype.handleNavigationLoaded,
      },
      {
        signal: NavigationSignalType.SNAPSHOT_RESULT,
        type: NavigationDataType.SNAPSHOT_RESULT,
        description: 'Reaccionar al resultado de snapshot de página web',
        handler: AssistantUca.prototype.handleNavigationSnapshotResult,
      },
      {
        signal: NavigationSignalType.SESSION,
        type: NavigationDataType.SESSION,
        schema: navigationSessionSchema,
        description: 'Sincronizar sesión de navegación y geolocalización',
        handler: AssistantUca.prototype.handleNavigationSession,
      },
      {
        signal: DomSignalType.ACTIONS,
        type: DomDataType.ACTIONS,
        schema: pageActionCatalogSchema,
        description: 'Recibir catálogo de acciones de página desde Dom',
        handler: AssistantUca.prototype.handleDomActions,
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
        signal: SignalType.TRANSCRIPT,
        type: DataType.STREAM_RESULT,
        schema: assistantStreamResultSchema,
        description: 'Compartir ReadableStream de transcripción en tiempo real de la voz del usuario',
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
      {
        signal: NavigationSignalType.NAVIGATE,
        type: NavigationDataType.NAVIGATE,
        description: 'Ordenar navegación a URL a Navigation UCA',
      },
      {
        signal: NavigationSignalType.SEARCH,
        type: NavigationDataType.SEARCH,
        description: 'Ordenar búsqueda web a Navigation UCA',
      },
      {
        signal: NavigationSignalType.SNAPSHOT,
        type: NavigationDataType.SNAPSHOT,
        description: 'Solicitar snapshot semántico o visual a Navigation UCA',
      },
    ],
  };

  constructor(id: string = AssistantUca.__ID__) {
    super(id);
  }

  // --- Handlers de entrada (1 Handler = 1 Pulso vía updateDisposition) ---

  protected handleCheckSuitability(_signal: Signal): void {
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

  protected handleConfigure(signal: Signal): void {
    const payload = this.extractPayload<AssistantConfigurePayload>(signal.value);
    const effectiveLang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const systemInstruction =
      payload?.systemInstruction ?? resolveSystemInstruction(effectiveLang);
    const initialPrompts = resolveInitialPrompts(effectiveLang);

    this.updateDisposition({
      listenLanguage: effectiveLang,
      systemInstruction,
      initialPrompts,
    });

    // Pulso a LLM UCA resolviendo por intención y política (sin hardcodear driver ni provider)
    this.pulse(LlmSignalType.CONFIGURE, {
      policy: payload?.policy ?? LlmRoutingPolicy.LOCAL_ONLY,
      intent: payload?.intent ?? LlmIntent.FAST,
      systemInstruction: this.body?.systemInstruction,
      language: this.body?.listenLanguage,
    });
  }

  protected handleDownload(signal: Signal): void {
    const payload = this.extractPayload<AssistantDownloadPayload>(signal.value);
    this.pulse(LlmSignalType.DOWNLOAD, {
      model: payload?.model,
    });
  }

  protected handlePrepare(signal: Signal): void {
    const payload = this.extractPayload<AssistantPreparePayload>(signal.value);
    const effectiveLang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const systemInstruction =
      payload?.systemInstruction ?? this.body?.systemInstruction ?? resolveSystemInstruction(effectiveLang);
    const initialPrompts = this.body?.initialPrompts ?? resolveInitialPrompts(effectiveLang);

    this.updateDisposition({
      listenLanguage: effectiveLang,
      systemInstruction,
      initialPrompts,
      sessionRequested: true,
    });
  }

  @onDispositionEqual('sessionRequested', true)
  private onSessionRequested(): void {
    console.log('[AssistantUca] 🏗️ Preparando asistente en Step 1: solicitando CREATE_SESSION a LLM...');
    this.pulse(LlmSignalType.CREATE_SESSION, {
      systemInstruction: this.body?.systemInstruction,
      initialPrompts: this.body?.initialPrompts,
      language: this.body?.listenLanguage,
    });
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    console.log('[AssistantUca] ✅ Sesión de LLM confirmada y precalentada. Marcando asistente como READY.');
    this.updateDisposition({
      status: 'ready',
      sessionRequested: undefined,
    });
  }

  protected handleSpeak(signal: Signal): void {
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

    this.pulse(LlmSignalType.STREAM, {
      stream,
      intent: LlmIntent.CONVERSATIONAL,
      systemInstruction: this.body?.systemInstruction,
      initialPrompts: this.body?.initialPrompts,
      language: this.body?.listenLanguage,
      temperature: DEFAULT_ASSISTANT_TEMPERATURE,
      topK: DEFAULT_ASSISTANT_TOP_K,
      responseConstraint: ASSISTANT_RESPONSE_JSON_SCHEMA,
      omitResponseConstraintInput: true,
    });
  }

  protected handleAppend(signal: Signal): void {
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

  protected handleWait(signal: Signal): void {
    const payload = this.extractPayload<AssistantWaitPayload>(signal.value);
    this.updateDisposition({
      status: 'waiting',
      waitReason: payload?.reason,
    });
  }

  protected handleType(signal: Signal): void {
    const payload = this.extractPayload<AssistantTypePayload>(signal.value);
    this.updateDisposition({
      status: 'typing',
      typedText: payload?.text,
    });
  }

  protected handleNavigate(signal: Signal): void {
    const payload = this.extractPayload<AssistantNavigatePayload>(signal.value);
    this.updateDisposition({
      status: 'navigating',
      navigationUrl: payload?.url,
      navigationTarget: payload?.target,
    });
    if (payload?.url) {
      this.pulse(NavigationSignalType.NAVIGATE, { url: payload.url });
    }
  }

  private handleNavigationNavigated(signal: Signal): void {
    const payload = signal.value as { url?: string; title?: string };
    if (payload?.url) {
      this.updateDisposition({
        status: 'navigating',
        navigationUrl: payload.url,
      });
    }
  }

  private handleNavigationLoaded(signal: Signal): void {
    const payload = signal.value as { url?: string; title?: string };
    if (payload?.url) {
      this.updateDisposition({
        status: 'ready',
        navigationUrl: payload.url,
        navigatedResult: {
          url: payload.url,
          status: 'navigated',
        },
      });
    }
  }

  private handleNavigationSnapshotResult(signal: Signal): void {
    const payload = signal.value as { title?: string; url?: string };
    console.log('[AssistantUca] 📸 Snapshot recibido de Navigation UCA:', payload?.title || payload?.url);
  }

  private handleNavigationSession(signal: Signal): void {
    const session = signal.value as NavigationSession | undefined;
    if (!session) return;
    this.updateDisposition({ navigationSession: session });
  }

  private handleDomActions(signal: Signal): void {
    const catalog = signal.value as PageActionCatalog | undefined;
    if (!catalog?.url) return;
    console.log('[AssistantUca] 🎯 Catálogo de acciones de página recibido en Engine:', catalog.url);
    this.updateDisposition({ pageActionCatalog: catalog });
  }

  protected handleListen(signal: Signal): void {
    const payload = this.extractPayload<AssistantListenPayload>(signal.value);
    const lang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const isCurrentlySpeaking = this.body?.status === 'speaking' || this.body?.status === 'thinking';
    const updates: Partial<AssistantBody> = {
      ...(isCurrentlySpeaking ? {} : { status: 'listening' }),
      listenLanguage: lang,
      listenContinuous: payload?.continuous,
    };
    if (payload?.language && payload.language !== this.body?.listenLanguage) {
      updates.systemInstruction = resolveSystemInstruction(lang);
      updates.initialPrompts = resolveInitialPrompts(lang);
    }
    this.updateDisposition(updates);
  }

  // --- Reacciones al LLM inervado ---

  private handleLlmStatus(signal: Signal): void {
    const payload = signal.value as { status?: string; suitability?: { isLocalFeasible?: boolean } } | undefined;
    const isReady = payload?.status === 'ready';
    const isAvailable = payload?.status === 'available' || isReady;

    this.updateDisposition({
      availableResult: {
        available: isAvailable,
        status: payload?.status ?? 'unknown',
        isLocalFeasible: payload?.suitability?.isLocalFeasible,
      },
      ...(isReady ? { status: 'ready' } : {}),
    });
  }

  private handleLlmProgress(signal: Signal): void {
    const payload = this.extractPayload<LlmProgressResult>(signal.value);
    const percentage = payload?.percentage ?? 0;

    this.updateDisposition({
      progressResult: {
        percentage,
        loaded: payload?.loaded,
        total: payload?.total,
      },
      ...(percentage >= 100 ? { status: 'downloaded' } : {}),
    });
  }

  protected handleLlmStreamed(signal: Signal): void {
    const payload = this.extractPayload<LlmStreamedResult>(signal.value);
    if (!payload?.stream) return;

    const chatStream = payload.chatStream ?? payload.stream;

    // Compartir el stream directamente con Communication para Session Storage y UI/PiP
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.STREAM,
      stream: chatStream,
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

    this.updateDisposition({
      lastCall: callResult,
    });
    this.pulse(SignalType.CALL, callResult);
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

  @onDispositionEqual('status', 'ready')
  private onStatusReadySync(): void {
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

  @onDispositionPresent<AssistantAvailableResult>('availableResult')
  private onAvailableResultPresent(result: AssistantAvailableResult): void {
    this.pulse(SignalType.AVAILABLE, result);
  }

  @onDispositionChanged<AssistantAvailableResult>('availableResult')
  private onAvailableResultChanged(result: AssistantAvailableResult): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.available',
      value: result,
    });
  }

  @onDispositionPresent<AssistantProgressResult>('progressResult')
  private onProgressResultPresent(progress: AssistantProgressResult): void {
    this.pulse(SignalType.PROGRESS, progress);
  }

  @onDispositionChanged<AssistantProgressResult>('progressResult')
  private onProgressResultChanged(progress: AssistantProgressResult): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.progress',
      value: progress,
    });
  }

  @onDispositionPresent<AssistantNavigateResult>('navigatedResult')
  private onNavigatedResultPresent(result: AssistantNavigateResult): void {
    this.pulse(SignalType.NAVIGATED, result);
  }

  @onDispositionChanged<{ operation: string; message: string }>('lastError')
  private onLastErrorChanged(lastError: { operation: string; message: string }): void {
    this.pulse(SignalType.ERROR, {
      operation: lastError.operation,
      message: lastError.message,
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
}

export default AssistantUca;
