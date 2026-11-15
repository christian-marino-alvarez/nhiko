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
  EngineDom,
} from '@nhiko/capability-dom/engine';
import {
  EngineNavigationUca,
} from '@nhiko/uca-navigation/engine';
import {
  SignalType as NavigationSignalType,
  DataType as NavigationDataType,
  type NavigationSession,
} from '@nhiko/uca-navigation/types';
import {
  navigationSessionSchema,
} from '@nhiko/uca-navigation/schema';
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
  DEFAULT_NAVIGATION_TOOLS,
} from '@nhiko/uca-navigation/constants';
import {
  DEFAULT_DOM_TOOLS,
} from '@nhiko/capability-dom/constants';
import {
  __ID__,
  SignalType,
  DataType,
  DEFAULT_LANGUAGE,
  DEFAULT_ASSISTANT_BODY,
  DEFAULT_ASSISTANT_TEMPERATURE,
  DEFAULT_ASSISTANT_TOP_K,
  DEFAULT_ASSISTANT_RULES,
  DEFAULT_INITIAL_PROMPTS,
  DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS,
  DEFAULT_SETUP_FORMAT_INSTRUCTION,
  SYSTEM_PROMPT_HEADERS,
  type AssistantStatusValue,
} from '../constants.mjs';
import {
  assistantResponseSchema,
  ASSISTANT_ONBOARDING_JSON_SCHEMA,
  buildAssistantResponseJsonSchema,
} from '../schema.mjs';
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
  AssistantListenPayload,
  AssistantAppendPayload,
  AssistantCallResult,
  AssistantAvailableResult,
  AssistantProgressResult,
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
        configureRequestId: 0,
        downloadRequestId: 0,
        sessionRequestId: 0,
        sessionRotateRequestId: 0,
        thinkRequestId: 0,
        speakRequestId: 0,
        appendRequestId: 0,
        responseId: 0,
        suitabilityCheckId: 0,
        availableSyncId: 0,
        hearingStartRequestId: 0,
        voiceSetupRequestId: 0,
        hearingStreamId: 0,
        llmStreamedId: 0,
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
      SignalType.LISTEN,
      SignalType.APPEND,
      LlmSignalType.STATUS,
      LlmSignalType.PROGRESS,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.RESPONSE,
      LlmSignalType.STREAMED,
      LlmSignalType.CALL,
      LlmSignalType.ERROR,
      NavigationSignalType.NAVIGATED,
      NavigationSignalType.LOADED,
      NavigationSignalType.SESSION,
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
        signal: DomSignalType.ACTIONS,
        type: DomDataType.ACTIONS,
        schema: pageActionCatalogSchema,
        description: 'Recibir catálogo de acciones de página desde Dom',
        handler: AssistantUca.prototype.handleDomActions,
      },
      {
        signal: NavigationSignalType.NAVIGATED,
        type: NavigationDataType.NAVIGATED_RESULT,
        description: 'Reaccionar al inicio o progreso de navegación reportado por Navigation UCA',
        handler: AssistantUca.prototype.handleNavigationNavigated,
      },
      {
        signal: NavigationSignalType.LOADED,
        type: NavigationDataType.LOADED_RESULT,
        description: 'Reaccionar a la finalización de carga de página web reportada por Navigation UCA',
        handler: AssistantUca.prototype.handleNavigationLoaded,
      },
      {
        signal: NavigationSignalType.SESSION,
        type: NavigationDataType.SESSION_RESULT,
        schema: navigationSessionSchema,
        description: 'Sincronizar sesión de navegación y geolocalización',
        handler: AssistantUca.prototype.handleNavigationSession,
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
        signal: LlmSignalType.CONFIGURE,
        type: LlmDataType.CONFIGURE_PAYLOAD,
        description: 'Configurar política, intención y directivas en LLM UCA',
      },
      {
        signal: LlmSignalType.DOWNLOAD,
        type: LlmDataType.DOWNLOAD_PAYLOAD,
        description: 'Solicitar descarga o inicialización de modelo en LLM UCA',
      },
      {
        signal: LlmSignalType.STREAM,
        type: LlmDataType.STREAM_PAYLOAD,
        description: 'Compartir ReadableStream de voz o disparar inferencia streaming en LLM',
      },
      {
        signal: LlmSignalType.APPEND,
        type: LlmDataType.APPEND_PAYLOAD,
        description: 'Inyectar contenido en el contexto del modelo de lenguaje sin disparar inferencia',
      },
      {
        signal: LlmSignalType.CREATE_SESSION,
        type: LlmDataType.CREATE_SESSION_PAYLOAD,
        description: 'Solicitar creación explícita de sesión de LLM',
      },
      {
        signal: NavigationSignalType.NAVIGATE,
        type: NavigationDataType.NAVIGATE_PAYLOAD,
        description: 'Ordenar navegación a URL a Navigation UCA',
      },
      {
        signal: NavigationSignalType.SEARCH,
        type: NavigationDataType.SEARCH_PAYLOAD,
        description: 'Ordenar búsqueda web a Navigation UCA',
      },
      {
        signal: NavigationSignalType.BACK,
        type: NavigationDataType.BACK_PAYLOAD,
        description: 'Ordenar retroceso en historial de navegación',
      },
      {
        signal: NavigationSignalType.FORWARD,
        type: NavigationDataType.FORWARD_PAYLOAD,
        description: 'Ordenar avance en historial de navegación',
      },
      {
        signal: NavigationSignalType.RELOAD,
        type: NavigationDataType.RELOAD_PAYLOAD,
        description: 'Ordenar recarga de la página activa',
      },
      {
        signal: NavigationSignalType.OPEN,
        type: NavigationDataType.OPEN_PAYLOAD,
        description: 'Ordenar apertura de nueva pestaña',
      },
      {
        signal: NavigationSignalType.CLOSE,
        type: NavigationDataType.CLOSE_PAYLOAD,
        description: 'Ordenar cierre de pestaña',
      },
      {
        signal: NavigationSignalType.FOCUS,
        type: NavigationDataType.FOCUS_PAYLOAD,
        description: 'Ordenar foco en pestaña',
      },
      {
        signal: NavigationSignalType.GET_HISTORY,
        type: NavigationDataType.GET_HISTORY_PAYLOAD,
        description: 'Consultar historial de navegación',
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
      suitabilityCheckId: (this.body?.suitabilityCheckId ?? 0) + 1,
    });
  }

  protected resolveVoiceSetupPatch(
    lang?: string,
    forceReset: boolean = false,
  ): Partial<AssistantBody> {
    const targetLang = lang ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const needsSetup = forceReset || this.body?.configuredVoiceLanguage !== targetLang;
    return needsSetup
      ? {
          configuredVoiceLanguage: targetLang,
          voiceSetupRequestId: (this.body?.voiceSetupRequestId ?? 0) + 1,
        }
      : {};
  }

  protected resolveInitialPrompts(lang?: string) {
    const normalized = (lang ?? DEFAULT_LANGUAGE).split('-')[0].toLowerCase();
    return DEFAULT_INITIAL_PROMPTS[normalized] ?? DEFAULT_INITIAL_PROMPTS.es ?? [];
  }

  /** Returns true when a URL belongs to an injectable http(s) web page. */
  protected isHttpUrl(url?: string): boolean {
    const valid = Boolean(url && (url.startsWith('http://') || url.startsWith('https://')));
    return valid;
  }

  protected resolveResponseConstraint(lang?: string): Record<string, unknown> {
    let constraint: Record<string, unknown> = ASSISTANT_ONBOARDING_JSON_SCHEMA;
    if (this.body?.isExploring) {
      const normalized = (lang ?? DEFAULT_LANGUAGE).split('-')[0].toLowerCase();
      const navTools = DEFAULT_NAVIGATION_TOOLS[normalized] ?? DEFAULT_NAVIGATION_TOOLS.es;
      const hasActiveWebPage = this.isHttpUrl(this.body?.navigationSession?.currentUrl);
      const domTools = hasActiveWebPage
        ? (DEFAULT_DOM_TOOLS[normalized] ?? DEFAULT_DOM_TOOLS.es)
        : [];
      constraint = buildAssistantResponseJsonSchema([...navTools, ...domTools]);
    }
    return constraint;
  }

  private formatNavigationToolsForPrompt(lang: string = 'es'): string {
    const normalized = (lang ?? 'es').split('-')[0].toLowerCase();
    const isEn = normalized === 'en';
    const header = isEn
      ? 'OPERATIONAL NAVIGATION & BROWSER TOOLS (OWNED BY NAVIGATION UCA):'
      : 'CAPACIDADES OPERATIVAS DE NAVEGACIÓN Y CONTROL DEL NAVEGADOR (SUMINISTRADAS POR NAVIGATION UCA):';

    const tools = DEFAULT_NAVIGATION_TOOLS[normalized] ?? DEFAULT_NAVIGATION_TOOLS.es;
    const purposeLabel = isEn ? 'Purpose' : 'Propósito';
    const paramsLabel = isEn ? 'Args' : 'Args';
    const contextLabel = isEn ? 'When to use' : 'Cuándo usarla';
    const intentLabel = isEn ? 'Usage guide' : 'Manual de uso';

    const items = tools.map((t) => {
      const paramsStr = JSON.stringify(t.parameters);
      return (
        '- Tool: "' + t.name + '"\n' +
        '  • ' + purposeLabel + ': ' + t.description + '\n' +
        '  • ' + paramsLabel + ': ' + paramsStr +
        (t.context ? '\n  • ' + contextLabel + ': ' + t.context : '') +
        (t.intention ? '\n  • ' + intentLabel + ': ' + t.intention + ' -> {"name":"' + t.name + '","args":' + paramsStr + '}' : '')
      );
    });

    return header + '\n' + items.join('\n\n');
  }

  private formatDomToolsForPrompt(lang: string = 'es'): string {
    const normalized = lang.toLowerCase().startsWith('en') ? 'en' : 'es';
    const tools = DEFAULT_DOM_TOOLS[normalized] || DEFAULT_DOM_TOOLS.es;
    const lines = tools.map((t) => {
      const paramsStr = JSON.stringify(t.parameters);
      return `- "${t.name}": ${t.description} -> {"name":"${t.name}","args":${paramsStr}}`;
    });
    return lines.join('\n');
  }

  protected resolveSystemInstruction(
    lang?: string,
    options?: { includeTools?: boolean }
  ): string {
    const normalized = (lang ?? DEFAULT_LANGUAGE).split('-')[0].toLowerCase();
    const rules = DEFAULT_ASSISTANT_RULES[normalized] ?? DEFAULT_ASSISTANT_RULES.es;
    const headers = SYSTEM_PROMPT_HEADERS[normalized] ?? SYSTEM_PROMPT_HEADERS.es;
    const includeTools = options?.includeTools !== false;

    const navToolsSection = includeTools
      ? `\n\n${headers.tools} (Navegación, ventanas y pestañas)\n${this.formatNavigationToolsForPrompt(normalized)}`
      : '';
    const domToolsSection = includeTools
      ? `\n\n${headers.tools} (Interacción y snapshot de la página activa)\n${this.formatDomToolsForPrompt(normalized)}`
      : '';

    const formatInstruction = includeTools
      ? (DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS[normalized] ?? DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS.es)
      : DEFAULT_SETUP_FORMAT_INSTRUCTION;

    const roleHeader = headers.roleTemplate
      .replace('{name}', rules.assistantName)
      .replace('{role}', rules.role);

    return (
      `${roleHeader}\n\n` +
      `${headers.tone}\n${rules.tone}\n\n` +
      `${headers.rules}\n${rules.rules.map((r, i) => `${i + 1}. ${r}`).join('\n')}\n\n` +
      `${headers.limits}\n${rules.limits.map((l, i) => `${i + 1}. ${l}`).join('\n')}` +
      navToolsSection +
      domToolsSection +
      `\n\n${formatInstruction.trim()}`
    );
  }

  protected buildConfigureDispositionPatch(
    payload?: AssistantConfigurePayload,
    forceVoiceReset: boolean = false,
  ): Partial<AssistantBody> {
    const effectiveLang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const systemInstruction =
      payload?.systemInstruction ?? this.resolveSystemInstruction(effectiveLang);
    const initialPrompts = this.resolveInitialPrompts(effectiveLang);

    return {
      listenLanguage: effectiveLang,
      systemInstruction,
      initialPrompts,
      configuredPolicy: payload?.policy ?? LlmRoutingPolicy.LOCAL_ONLY,
      configuredIntent: payload?.intent ?? LlmIntent.FAST,
      configureRequestId: (this.body?.configureRequestId ?? 0) + 1,
      ...this.resolveVoiceSetupPatch(effectiveLang, forceVoiceReset),
    };
  }

  protected handleConfigure(signal: Signal): void {
    const payload = this.extractPayload<AssistantConfigurePayload>(signal.value);
    this.updateDisposition(this.buildConfigureDispositionPatch(payload));
  }

  protected handleDownload(signal: Signal): void {
    const payload = this.extractPayload<AssistantDownloadPayload>(signal.value);
    this.updateDisposition({
      status: 'downloading',
      downloadModel: payload?.model,
      downloadRequestId: (this.body?.downloadRequestId ?? 0) + 1,
      ...this.resolveVoiceSetupPatch(),
    });
  }

  protected handlePrepare(signal: Signal): void {
    const payload = this.extractPayload<AssistantPreparePayload>(signal.value);
    const effectiveLang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const systemInstruction =
      payload?.systemInstruction ?? this.body?.systemInstruction ?? this.resolveSystemInstruction(effectiveLang);
    const initialPrompts = this.body?.initialPrompts ?? this.resolveInitialPrompts(effectiveLang);

    this.updateDisposition({
      status: 'preparing',
      listenLanguage: effectiveLang,
      systemInstruction,
      initialPrompts,
      sessionRequested: true,
      sessionRequestId: (this.body?.sessionRequestId ?? 0) + 1,
      ...this.resolveVoiceSetupPatch(effectiveLang),
    });
  }

  protected handleLlmSessionCreated(_signal: Signal): void {
    const isConversationalActive =
      this.body?.status === 'speaking' ||
      this.body?.status === 'listening' ||
      this.body?.status === 'thinking';
    console.log('[AssistantUca] ✅ Sesión de LLM confirmada y precalentada.');
    this.updateDisposition({
      ...(isConversationalActive ? {} : { status: 'ready', ...this.resolveVoiceSetupPatch() }),
      sessionRequested: false,
    });
  }

  protected handleSpeak(signal: Signal): void {
    const payload = this.extractPayload<AssistantSpeakPayload>(signal.value);
    const text = payload?.text;
    if (text?.trim()) {
      this.updateDisposition({
        status: 'speaking',
        speechText: text,
        speakRequestId: (this.body?.speakRequestId ?? 0) + 1,
      });
    }
  }

  protected resolveEffectiveSystemInstruction(): string | undefined {
    return this.body?.systemInstruction;
  }

  protected handleThink(signal: Signal): void {
    const payload = this.extractPayload<AssistantThinkPayload>(signal.value);
    const promptText = payload?.prompt ?? '';
    this.updateDisposition({
      status: 'thinking',
      thoughtPrompt: promptText,
      thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
    });
  }

  protected handleAppend(signal: Signal): void {
    const payload = this.extractPayload<AssistantAppendPayload>(signal.value);
    if (payload?.content) {
      this.updateDisposition({
        pendingAppendPayload: {
          content: payload.content,
          role: payload.role ?? 'user',
        },
        appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
      });
    }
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

  private handleDomActions(signal: Signal): void {
    const catalog = signal.value as PageActionCatalog | undefined;
    if (catalog?.url) {
      console.log('[AssistantUca] 🎯 Catálogo de acciones de página recibido en Engine:', catalog.url);
      this.updateDisposition({ pageActionCatalog: catalog });
    }
  }

  private handleNavigationNavigated(signal: Signal): void {
    const payload = signal.value as { url?: string; title?: string };
    if (payload?.url) {
      this.updateDisposition({
        navigationUrl: payload.url,
      });
    }
  }

  private handleNavigationLoaded(signal: Signal): void {
    const payload = signal.value as { url?: string; title?: string };
    if (payload?.url) {
      this.updateDisposition({
        navigationUrl: payload.url,
      });
    }
  }

  private handleNavigationSession(signal: Signal): void {
    const session = signal.value as NavigationSession | undefined;
    const url = session?.currentUrl ?? '';
    if (this.isHttpUrl(url)) {
      this.updateDisposition({ navigationSession: session });
    }
  }

  protected buildListenDispositionPatch(
    payload?: AssistantListenPayload,
  ): Partial<AssistantBody> {
    const lang = payload?.language ?? this.body?.listenLanguage ?? DEFAULT_LANGUAGE;
    const isCurrentlySpeaking =
      this.body?.status === 'speaking' || this.body?.status === 'thinking';
    const updates: Partial<AssistantBody> = {
      ...(isCurrentlySpeaking ? {} : { status: 'listening' }),
      listenLanguage: lang,
      listenContinuous: payload?.continuous,
      listenDeviceId: payload?.deviceId,
      ...this.resolveVoiceSetupPatch(lang),
    };
    if (payload?.language && payload.language !== this.body?.listenLanguage) {
      updates.systemInstruction = this.resolveSystemInstruction(lang);
      updates.initialPrompts = this.resolveInitialPrompts(lang);
    }
    return updates;
  }

  protected handleListen(signal: Signal): void {
    const payload = this.extractPayload<AssistantListenPayload>(signal.value);
    this.updateDisposition(this.buildListenDispositionPatch(payload));
  }

  // --- Reacciones al LLM inervado ---

  private handleLlmStatus(signal: Signal): void {
    const payload = signal.value as { status?: string; suitability?: { isLocalFeasible?: boolean } } | undefined;
    const isReady = payload?.status === 'ready';
    const isAvailable = payload?.status === 'available' || isReady;
    const isBusyOrPreparing =
      this.body?.status === 'downloading' ||
      this.body?.status === 'preparing' ||
      this.body?.status === 'speaking' ||
      this.body?.status === 'listening' ||
      this.body?.status === 'thinking';

    this.updateDisposition({
      availableResult: {
        available: isAvailable,
        status: payload?.status ?? 'unknown',
        isLocalFeasible: payload?.suitability?.isLocalFeasible,
      },
      availableSyncId: (this.body?.availableSyncId ?? 0) + 1,
      ...(isReady && !isBusyOrPreparing ? { status: 'ready', ...this.resolveVoiceSetupPatch() } : {}),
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
    if (payload?.stream) {
      const chatStream = payload.chatStream ?? payload.stream;

      // Compartir el stream directamente con Communication para Session Storage y UI/PiP
      this.pulse(CommunicationSignalType.SET, {
        event: SignalType.STREAM,
        stream: chatStream,
      });
    }
  }

  private handleLlmResponse(signal: Signal): void {
    const payload = this.extractPayload<LlmResponseResult>(signal.value);
    const text = payload?.text ?? '';

    this.updateDisposition({
      status: 'speaking',
      speechText: text,
      thoughtResult: text,
      responseId: (this.body?.responseId ?? 0) + 1,
    });
  }

  private handleLlmCall(signal: Signal): void {
    const payload = this.extractPayload<LlmToolCall & { name?: string; args?: Record<string, unknown> }>(signal.value);
    if (payload) {
      const resolvedName = payload.name ?? payload.tool;
      const resolvedArgs = payload.args ?? payload.arguments ?? {};
      const callResult: AssistantCallResult = {
        callId: payload.callId,
        name: resolvedName,
        args: resolvedArgs,
        tool: resolvedName,
        arguments: resolvedArgs,
        supported: payload.supported ?? true,
        rawCallText: payload.rawCallText,
      };

      this.updateDisposition({
        lastCall: callResult,
      });
    }
  }

  private handleLlmError(signal: Signal): void {
    const payload = signal.value as { operation?: string; message?: string } | undefined;
    this.updateDisposition({
      status: 'waiting',
      sessionRequested: false,
      lastError: {
        operation: payload?.operation ?? 'llm',
        message: payload?.message ?? 'Error reportado por el LLM',
      },
    });
  }

  // --- Encadenamiento Causal Reactivo (1 Handler = 1 Pulso con decoradores) ---

  @onDispositionChanged<number>('configureRequestId')
  private onConfigureRequestIdChanged(requestId?: number): void {
    if (requestId) {
      this.pulse(LlmSignalType.CONFIGURE, {
        policy: this.body?.configuredPolicy ?? LlmRoutingPolicy.LOCAL_ONLY,
        intent: this.body?.configuredIntent ?? LlmIntent.FAST,
        systemInstruction: this.body?.systemInstruction,
        language: this.body?.listenLanguage,
      });
    }
  }

  @onDispositionChanged<number>('downloadRequestId')
  private onDownloadRequestIdChanged(requestId?: number): void {
    if (requestId) {
      this.pulse(LlmSignalType.DOWNLOAD, {
        model: this.body?.downloadModel,
      });
    }
  }

  @onDispositionChanged<number>('sessionRequestId')
  private onSessionRequestIdChanged(requestId?: number): void {
    if (requestId) {
      console.log('[AssistantUca] 🏗️ Preparando asistente: solicitando CREATE_SESSION a LLM...');
      this.pulse(LlmSignalType.CREATE_SESSION, {
        systemInstruction: this.body?.systemInstruction,
        initialPrompts: this.body?.initialPrompts,
        language: this.body?.listenLanguage,
      });
    }
  }

  @onDispositionChanged<number>('sessionRotateRequestId')
  private onSessionRotateRequestIdChanged(requestId?: number): void {
    if (requestId) {
      const mode = this.body?.sessionRecreateMode ?? 'clone';
      console.log(`[AssistantUca] 🔄 Rotando sesión de LLM (modo: ${mode})...`);
      this.pulse(LlmSignalType.CREATE_SESSION, {
        systemInstruction: this.resolveEffectiveSystemInstruction(),
        initialPrompts: this.body?.initialPrompts,
        language: this.body?.listenLanguage,
        force: true,
        cloneFromBase: mode === 'clone',
        resetBase: mode === 'reset',
      });
    }
  }

  @onDispositionChanged<number>('thinkRequestId')
  private onThinkRequestIdChanged(requestId?: number): void {
    if (requestId) {
      const promptText = this.body?.thoughtPrompt ?? '';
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
        systemInstruction: this.resolveEffectiveSystemInstruction(),
        initialPrompts: this.body?.initialPrompts,
        language: this.body?.listenLanguage,
        temperature: DEFAULT_ASSISTANT_TEMPERATURE,
        topK: DEFAULT_ASSISTANT_TOP_K,
        responseConstraint: this.resolveResponseConstraint(this.body?.listenLanguage),
        omitResponseConstraintInput: true,
      });
    }
  }

  @onDispositionChanged<number>('appendRequestId')
  private onAppendRequestIdChanged(requestId?: number): void {
    if (requestId && this.body?.pendingAppendPayload) {
      this.pulse(LlmSignalType.APPEND, this.body.pendingAppendPayload);
    }
  }

  @onDispositionChanged<number>('responseId')
  private onResponseIdChanged(responseId?: number): void {
    if (responseId) {
      this.pulse(SignalType.RESPONSE, {
        speakText: this.body?.thoughtResult ?? '',
        status: 'speaking',
      });
    }
  }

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

  @onDispositionChanged<number>('suitabilityCheckId')
  private onSuitabilityCheckIdChanged(checkId?: number): void {
    if (checkId && this.body?.suitability) {
      this.pulse(SignalType.SUITABILITY, this.body.suitability);
    }
  }

  @onDispositionChanged<number>('suitabilityCheckId')
  private onSuitabilityCheckSync(checkId?: number): void {
    if (checkId && this.body?.suitability) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.suitability',
        value: this.body.suitability,
      });
    }
  }

  @onDispositionPresent<AssistantAvailableResult>('availableResult')
  private onAvailableResultPresent(result: AssistantAvailableResult): void {
    this.pulse(SignalType.AVAILABLE, result);
  }

  @onDispositionChanged<number>('availableSyncId')
  private onAvailableSyncIdChanged(syncId?: number): void {
    if (syncId && this.body?.availableResult) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.available',
        value: this.body.availableResult,
      });
    }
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

  @onDispositionEqual('status', 'listening')
  private onStatusListening(): void {
    this.pulse(SignalType.LISTENING, {
      status: 'listening',
      language: this.body?.listenLanguage,
    });
  }

  @onDispositionChanged<AssistantCallResult | undefined>('lastCall')
  private onLastCallEmit(call: AssistantCallResult | undefined): void {
    if (call) {
      this.pulse(SignalType.CALL, call);
    }
  }

  protected shouldDispatchDirectNavigation(): boolean {
    return true;
  }

  @onDispositionChanged<AssistantCallResult | undefined>('lastCall')
  private onLastCallChanged(call: AssistantCallResult | undefined): void {
    const tool = call?.name ?? call?.tool;
    if (tool && this.shouldDispatchDirectNavigation()) {
      const args = ((call?.args ?? call?.arguments) as Record<string, unknown>) || {};
      switch (tool) {
        case 'navigate': {
          const url = (args.url as string) || '';
          if (url) {
            this.pulse(NavigationSignalType.NAVIGATE, { url });
          }
          break;
        }
        case 'search': {
          const query = (args.query as string) || '';
          if (query) {
            this.pulse(NavigationSignalType.SEARCH, { query });
          }
          break;
        }
        case 'open_tab': {
          const url = (args.url as string) || '';
          this.pulse(NavigationSignalType.OPEN, { url });
          break;
        }
        case 'close_tab': {
          const tabId = args.tabId as number | undefined;
          this.pulse(NavigationSignalType.CLOSE, { tabId });
          break;
        }
        case 'focus': {
          const tabId = args.tabId as number | undefined;
          this.pulse(NavigationSignalType.FOCUS, { tabId });
          break;
        }
        case 'back': {
          this.pulse(NavigationSignalType.BACK, {});
          break;
        }
        case 'forward': {
          this.pulse(NavigationSignalType.FORWARD, {});
          break;
        }
        case 'reload': {
          this.pulse(NavigationSignalType.RELOAD, {});
          break;
        }
        case 'get_history': {
          this.pulse(NavigationSignalType.GET_HISTORY, {});
          break;
        }
      }
    }
  }

  @onDispositionChanged<NavigationSession | undefined>('navigationSession')
  private onNavigationSessionChanged(session: NavigationSession | undefined): void {
    if (session) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'navigation.session',
        value: session,
      });
    }
  }
}

export default AssistantUca;
