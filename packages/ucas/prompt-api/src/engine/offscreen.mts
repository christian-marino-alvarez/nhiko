import {
  Uca,
  type Cooky,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/engine/offscreen';
import {
  __ID__,
  SignalType,
  DataType,
  PromptApiAvailability,
  DEFAULT_PROMPT_API_BODY,
  DEFAULT_SESSION_ID,
} from '../constants.mjs';
import {
  promptApiCheckAvailabilityPayloadSchema,
  promptApiDownloadPayloadSchema,
  promptApiCreateSessionPayloadSchema,
  promptApiInferPayloadSchema,
  promptApiStreamPayloadSchema,
  promptApiAppendPayloadSchema,
  promptApiAbortPayloadSchema,
  promptApiDestroyPayloadSchema,
  promptApiAvailabilityResultSchema,
  promptApiProgressResultSchema,
  promptApiSessionCreatedResultSchema,
  promptApiInferredResultSchema,
  promptApiStreamedResultSchema,
  promptApiErrorResultSchema,
} from '../schema.mjs';
import type {
  PromptApiBody,
  PromptApiSessionEntry,
  PromptApiCreateSessionPayload,
  PromptApiInferPayload,
  PromptApiStreamPayload,
  PromptApiAppendPayload,
  PromptApiAbortPayload,
  PromptApiDestroyPayload,
  PromptApiSessionCreatedResult,
  PromptApiInferredResult,
  PromptApiStreamedResult,
  PromptApiInitialMessage,
} from '../types.mjs';

// =============================================================================
// HELPERS PUROS DE MÓDULO (DRIVERS NATIVOS Y TRANSFORMACIONES DESACOPLADAS)
// =============================================================================

const STRIPPED_SCHEMA_KEYS = new Set([
  '$schema',
  'title',
  'description',
  'default',
  'examples',
  'minLength',
  'maxLength',
  'propertyNames',
]);

const SUPPORTED_PRIMARY_LANGUAGES = new Set(['de', 'en', 'es', 'fr', 'ja']);

/**
 * Obtiene la API nativa de Chrome Built-in AI (LanguageModel) de forma segura y agnóstica de contexto.
 */
function getLanguageModelApi(): any {
  let api: any = undefined;
  if (typeof globalThis !== 'undefined') {
    api = (globalThis as any).LanguageModel || (globalThis as any).ai?.languageModel;
  }
  if (!api && typeof window !== 'undefined') {
    api = (window as any).LanguageModel || (window as any).ai?.languageModel;
  }
  return api;
}

/**
 * Resuelve y normaliza el idioma a un código primario soportado por Gemini Nano.
 */
function resolveLanguage(lang?: string): string {
  let result = 'es';
  const raw = lang || (typeof navigator !== 'undefined' ? navigator.language : 'es');
  const primary = raw.split('-')[0].toLowerCase();
  if (SUPPORTED_PRIMARY_LANGUAGES.has(primary)) {
    result = primary;
  }
  return result;
}

/**
 * Genera una firma determinista de los initialPrompts (few-shots) para detectar cambios de configuración.
 */
function computeInitialPromptsSignature(
  initialPrompts?: Array<{ role: string; content: string }>,
): string {
  let signature = '';
  if (initialPrompts && initialPrompts.length > 0) {
    signature = JSON.stringify(initialPrompts);
  }
  return signature;
}

/**
 * Registro de promesas de creación de sesión en curso para evitar condiciones de carrera y duplicación JIT.
 */
const inFlightSessionCreations = new Map<string, Promise<void>>();

/**
 * Sanitiza recursivamente esquemas JSON Schema para cumplir la gramática GBNF estricta de Chromium.
 */
function sanitizeResponseConstraint(
  schema: Record<string, unknown>,
): Record<string, unknown> {
  const sanitizeNode = (node: unknown): unknown => {
    let result: unknown = node;
    if (Array.isArray(node)) {
      result = node.map(sanitizeNode);
    } else if (node && typeof node === 'object') {
      const record = node as Record<string, unknown>;
      const cleaned: Record<string, unknown> = {};

      for (const [key, value] of Object.entries(record)) {
        if (!STRIPPED_SCHEMA_KEYS.has(key)) {
          if (key === 'properties' && value && typeof value === 'object') {
            const props: Record<string, unknown> = {};
            for (const [propKey, propVal] of Object.entries(value as Record<string, unknown>)) {
              props[propKey] = sanitizeNode(propVal);
            }
            cleaned.properties = props;
          } else {
            cleaned[key] = sanitizeNode(value);
          }
        }
      }

      if (cleaned.type === 'object' || (!cleaned.type && cleaned.properties)) {
        cleaned.type = 'object';
        const hasProps =
          cleaned.properties &&
          typeof cleaned.properties === 'object' &&
          Object.keys(cleaned.properties as Record<string, unknown>).length > 0;
        if (!hasProps && cleaned.additionalProperties !== true) {
          cleaned.properties = { value: { type: 'string' } };
        }
        if (cleaned.additionalProperties === undefined) {
          cleaned.additionalProperties = false;
        }
      }
      result = cleaned;
    }
    return result;
  };

  const sanitized = sanitizeNode(schema) as Record<string, unknown>;
  if (sanitized && !sanitized.type) {
    sanitized.type = 'object';
  }
  return sanitized;
}

/**
 * Consulta de forma pura la disponibilidad de LanguageModel en el entorno Chromium.
 */
async function queryNativeAvailability(
  lmApi: any,
  lang: string,
): Promise<PromptApiAvailability> {
  let availability: PromptApiAvailability = PromptApiAvailability.NO;

  if (!lmApi) {
    return availability;
  }

  const expectedOptions = {
    expectedInputs: [{ type: 'text', languages: [lang] }],
    expectedOutputs: [{ type: 'text', languages: [lang] }],
  };

  let rawStatus: string | undefined = undefined;

  if (typeof lmApi.availability === 'function') {
    try {
      rawStatus = await lmApi.availability(expectedOptions);
    } catch {
      rawStatus = await lmApi.availability();
    }
  } else if (typeof lmApi.capabilities === 'function') {
    const caps = await lmApi.capabilities();
    rawStatus = caps?.available;
  }

  if (rawStatus === 'readily' || rawStatus === 'available') {
    availability = PromptApiAvailability.READILY;
  } else if (
    rawStatus === 'after-download' ||
    rawStatus === 'downloadable' ||
    rawStatus === 'downloading'
  ) {
    availability = PromptApiAvailability.AFTER_DOWNLOAD;
  }

  return availability;
}

/**
 * Crea una instancia nativa de LanguageModel ejecutando fallbacks seguros de configuración.
 */
async function createNativeLanguageModelSession(
  lmApi: any,
  options: {
    language: string;
    systemInstruction?: string;
    initialPrompts?: Array<{ role: string; content: string }>;
    temperature?: number;
    topK?: number;
  },
): Promise<any> {
  const baseOptions = {
    expectedInputs: [{ type: 'text', languages: [options.language] }],
    expectedOutputs: [{ type: 'text', languages: [options.language] }],
    temperature: options.temperature ?? 0.62,
    topK: options.topK ?? 30,
  };

  const fewShotTurns = (options.initialPrompts ?? []).filter((m) => m.role !== 'system');
  let sessionInstance: any = null;

  if (fewShotTurns.length > 0) {
    try {
      sessionInstance = await lmApi.create({
        ...baseOptions,
        systemPrompt: options.systemInstruction,
        initialPrompts: fewShotTurns,
      });
    } catch {
      try {
        const combinedInitialPrompts = [
          ...(options.systemInstruction
            ? [{ role: 'system' as const, content: options.systemInstruction }]
            : []),
          ...fewShotTurns,
        ];
        sessionInstance = await lmApi.create({
          ...baseOptions,
          initialPrompts: combinedInitialPrompts,
        });
      } catch {
        sessionInstance = await lmApi.create({
          ...baseOptions,
          systemPrompt: options.systemInstruction,
        });
      }
    }
  } else {
    sessionInstance = await lmApi.create({
      ...baseOptions,
      systemPrompt: options.systemInstruction,
    });
  }

  return sessionInstance;
}

/**
 * Ejecuta un warmup asíncrono y aislado sobre un clon efímero para precalentar GPU/Metal y KV-Cache
 * sin alterar el historial conversacional de la sesión principal.
 */
async function performEphemeralWarmup(sessionInstance: any, sessionId: string): Promise<void> {
  if (typeof sessionInstance?.clone !== 'function') {
    return;
  }

  try {
    console.log(`[OffscreenPromptApi] 🔥 Calentando sesión "${sessionId}" sobre clon efímero...`);
    const warmClone = await sessionInstance.clone();
    try {
      if (typeof warmClone.append === 'function') {
        await warmClone.append([{ role: 'user', content: 'Hola' }]);
      }
    } finally {
      try {
        warmClone.destroy?.();
      } catch {
        // Ignorar destrucción de clon de prueba
      }
    }
    console.log(`[OffscreenPromptApi] ⚡ Sesión "${sessionId}" calentada con historial inmaculado`);
  } catch (warmupErr) {
    console.warn(`[OffscreenPromptApi] Advertencia en warmup de sesión "${sessionId}":`, warmupErr);
  }
}

// =============================================================================
// UCA: OFFSCREEN PROMPT API (MULTI-TENANT SESSION POOL)
// =============================================================================

/**
 * Offscreen Prompt API UCA (`@nhiko/uca-prompt-api`).
 * Se ejecuta en el documento Offscreen de Chrome con acceso nativo al DOM Window
 * y a la API Chrome Built-in AI (`window.ai.languageModel`).
 * Cataloga Communication para persistir y sincronizar señales entre scopes.
 */
export class OffscreenPromptApiUca extends Uca<PromptApiBody> {
  static readonly __ID__: string = `${__ID__}:offscreen`;
  static readonly AIM: string =
    'Ejecutar Chrome Built-in AI LanguageModel en el contexto DOM del documento Offscreen';

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
    ];
  }

  static override disposition: Disposition<PromptApiBody> = {
    aim: {
      description: OffscreenPromptApiUca.AIM,
      body: DEFAULT_PROMPT_API_BODY,
    },
    reactTo: [
      SignalType.CHECK_AVAILABILITY,
      SignalType.DOWNLOAD,
      SignalType.CREATE_SESSION,
      SignalType.INFER,
      SignalType.STREAM,
      SignalType.APPEND,
      SignalType.ABORT,
      SignalType.DESTROY,
    ],
    inputs: [
      {
        signal: SignalType.CHECK_AVAILABILITY,
        type: DataType.CHECK_AVAILABILITY_PAYLOAD,
        schema: promptApiCheckAvailabilityPayloadSchema,
        description: 'Consultar disponibilidad de LanguageModel en el DOM Offscreen',
        handler: OffscreenPromptApiUca.prototype.handleCheckAvailability,
      },
      {
        signal: SignalType.DOWNLOAD,
        type: DataType.DOWNLOAD_PAYLOAD,
        schema: promptApiDownloadPayloadSchema,
        description: 'Descargar o calentar el modelo Gemini Nano',
        handler: OffscreenPromptApiUca.prototype.handleDownload,
      },
      {
        signal: SignalType.CREATE_SESSION,
        type: DataType.CREATE_SESSION_PAYLOAD,
        schema: promptApiCreateSessionPayloadSchema,
        description: 'Crear explícitamente una sesión de LanguageModel coordinada por LLM',
        handler: OffscreenPromptApiUca.prototype.handleCreateSession,
      },
      {
        signal: SignalType.INFER,
        type: DataType.INFER_PAYLOAD,
        schema: promptApiInferPayloadSchema,
        description: 'Inferencia puntual en Offscreen',
        handler: OffscreenPromptApiUca.prototype.handleInfer,
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_PAYLOAD,
        schema: promptApiStreamPayloadSchema,
        description: 'Inferencia con streaming en Offscreen',
        handler: OffscreenPromptApiUca.prototype.handleStream,
      },
      {
        signal: SignalType.APPEND,
        type: DataType.APPEND_PAYLOAD,
        schema: promptApiAppendPayloadSchema,
        description: 'Añadir delta o contexto a la sesión de LanguageModel',
        handler: OffscreenPromptApiUca.prototype.handleAppend,
      },
      {
        signal: SignalType.ABORT,
        type: DataType.ABORT_PAYLOAD,
        schema: promptApiAbortPayloadSchema,
        description: 'Abortar inferencia en curso',
        handler: OffscreenPromptApiUca.prototype.handleAbort,
      },
      {
        signal: SignalType.DESTROY,
        type: DataType.DESTROY_PAYLOAD,
        schema: promptApiDestroyPayloadSchema,
        description: 'Destruir la sesión activa en Offscreen',
        handler: OffscreenPromptApiUca.prototype.handleDestroy,
      },
    ],
    outputs: [
      {
        signal: SignalType.AVAILABILITY,
        type: DataType.AVAILABILITY_RESULT,
        schema: promptApiAvailabilityResultSchema,
        description: 'Disponibilidad de Gemini Nano',
      },
      {
        signal: SignalType.PROGRESS,
        type: DataType.PROGRESS_RESULT,
        schema: promptApiProgressResultSchema,
        description: 'Progreso de descarga',
      },
      {
        signal: SignalType.SESSION_CREATED,
        type: DataType.SESSION_CREATED_RESULT,
        schema: promptApiSessionCreatedResultSchema,
        description: 'Confirmación de sesión de LanguageModel creada',
      },
      {
        signal: SignalType.INFERRED,
        type: DataType.INFERRED_RESULT,
        schema: promptApiInferredResultSchema,
        description: 'Texto inferido completado',
      },
      {
        signal: SignalType.STREAMED,
        type: DataType.STREAMED_RESULT,
        schema: promptApiStreamedResultSchema,
        description: 'ReadableStream de inferencia en Offscreen',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: promptApiErrorResultSchema,
        description: 'Notificación de error en Offscreen',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Persistir en Session Storage',
      },
    ],
  };

  constructor(id: string = OffscreenPromptApiUca.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    super.onInnervated();
    this.setupStorageBridgeListeners();
  }

  /**
   * Conecta los oyentes de eventos cross-context procedentes de Communication Session Storage.
   */
  private setupStorageBridgeListeners(): void {
    Communication.addSignalListener(
      'prompt-api.request.check-availability',
      () => {
        void this.checkAndPublishAvailability();
      },
    );

    Communication.addSignalListener(
      'prompt-api.request.download',
      () => {
        void this.startDownloadAndMonitor();
      },
    );

    Communication.addSignalListener<PromptApiCreateSessionPayload>(
      'prompt-api.request.create-session',
      (payload) => {
        void this.executeCreateSession(payload);
      },
    );

    Communication.addSignalListener<PromptApiInferPayload>(
      'prompt-api.request.infer',
      (payload) => {
        void this.executePromptInfer(payload);
      },
    );

    Communication.addSignalListener<PromptApiStreamPayload>(
      'prompt-api.request.stream',
      (payload) => {
        void this.executePromptStream(payload);
      },
    );

    Communication.addSignalListener<PromptApiAppendPayload>(
      'prompt-api.request.append',
      (payload) => {
        void this.executePromptAppend(payload);
      },
    );

    Communication.addSignalListener(
      'prompt-api.request.destroy',
      () => {
        this.destroyActiveSession();
      },
    );
  }

  // ===========================================================================
  // HANDLERS DE ENTRADA (1 HANDLER = 1 PULSO O DELEGACIÓN ATÓMICA)
  // ===========================================================================

  private handleCheckAvailability(_signal: Signal): void {
    void this.checkAndPublishAvailability();
  }

  private handleDownload(_signal: Signal): void {
    void this.startDownloadAndMonitor();
  }

  private handleCreateSession(signal: Signal): void {
    const payload = this.extractPayload<PromptApiCreateSessionPayload>(signal.value);
    void this.executeCreateSession(payload ?? {});
  }

  private handleInfer(signal: Signal): void {
    const payload = this.extractPayload<PromptApiInferPayload>(signal.value);
    if (payload) {
      void this.executePromptInfer(payload);
    }
  }

  private handleStream(signal: Signal): void {
    const payload = this.extractPayload<PromptApiStreamPayload>(signal.value);
    if (payload) {
      void this.executePromptStream(payload);
    }
  }

  private handleAppend(signal: Signal): void {
    const payload = this.extractPayload<PromptApiAppendPayload>(signal.value);
    if (payload) {
      void this.executePromptAppend(payload);
    }
  }

  private handleAbort(signal: Signal): void {
    const payload = this.extractPayload<PromptApiAbortPayload>(signal.value);
    const targetSessionId = payload?.sessionId;
    console.log(
      '[OffscreenPromptApi] 🛑 Abortando inferencia/stream en Prompt API...',
      targetSessionId ? `(sessionId: "${targetSessionId}")` : '(todas las sesiones)',
    );

    if (targetSessionId) {
      const entry = this.resolveSession(targetSessionId);
      if (entry?.activeAbortController) {
        try {
          entry.activeAbortController.abort();
        } catch {
          // Ignorar excepciones al abortar
        }
        entry.activeAbortController = null;
        this.saveSession(targetSessionId, entry);
      }
    } else {
      if (this.body?.sessions) {
        for (const [, entry] of Object.entries(this.body.sessions)) {
          if (entry?.activeAbortController) {
            try {
              entry.activeAbortController.abort();
            } catch {
              // Ignorar excepciones
            }
            entry.activeAbortController = null;
          }
        }
      }
      if (this.body?.activeAbortController) {
        try {
          this.body.activeAbortController.abort();
        } catch {
          // Ignorar excepciones
        }
      }
      this.updateDisposition({ activeAbortController: null });
    }
  }

  private handleDestroy(signal: Signal): void {
    const payload = this.extractPayload<PromptApiDestroyPayload>(signal.value);
    this.destroyActiveSession(payload?.sessionId);
  }

  // ===========================================================================
  // GESTIÓN DEL MULTI-TENANT SESSION POOL (ESTADO Y SINGLE RETURN)
  // ===========================================================================

  private resolveTargetSessionId(payloadSessionId?: string): string {
    let result: string;
    if (payloadSessionId) {
      result = payloadSessionId;
    } else if (this.body?.activeSessionId) {
      result = this.body.activeSessionId;
    } else {
      result = DEFAULT_SESSION_ID;
    }
    return result;
  }

  private resolveSession(sessionId: string): PromptApiSessionEntry | undefined {
    let result: PromptApiSessionEntry | undefined = undefined;
    const existing = this.body?.sessions?.[sessionId];

    if (existing) {
      result = existing;
    } else if (sessionId === DEFAULT_SESSION_ID && this.body?.activeSession) {
      result = {
        session: this.body.activeSession,
        systemInstruction: this.body.systemInstruction,
        initialPromptsSignature: this.body.initialPromptsSignature,
        sessionLanguage: this.body.sessionLanguage,
        activeAbortController: this.body.activeAbortController,
      };
    }

    return result;
  }

  private saveSession(sessionId: string, entry: PromptApiSessionEntry | null): void {
    const currentSessions = { ...(this.body?.sessions ?? {}) };
    if (entry) {
      currentSessions[sessionId] = entry;
    } else {
      delete currentSessions[sessionId];
    }

    const updates: Partial<PromptApiBody> = {
      sessions: currentSessions,
      activeSessionId: sessionId,
    };

    if (sessionId === DEFAULT_SESSION_ID || !this.body?.activeSession) {
      updates.activeSession = entry?.session ?? null;
      updates.systemInstruction = entry?.systemInstruction;
      updates.initialPromptsSignature = entry?.initialPromptsSignature;
      updates.sessionLanguage = entry?.sessionLanguage;
      updates.activeAbortController = entry?.activeAbortController ?? null;
    }

    this.updateDisposition(updates);
  }

  private async ensureSession(
    sessionId: string,
    fallbackPayload?: {
      systemInstruction?: string;
      initialPrompts?: PromptApiInitialMessage[];
      language?: string;
      temperature?: number;
      topK?: number;
      requestId?: string;
    },
  ): Promise<PromptApiSessionEntry> {
    const inFlight = inFlightSessionCreations.get(sessionId);
    if (inFlight) {
      console.log(
        `[OffscreenPromptApi] ⏳ Esperando finalización de creación en curso para sesión "${sessionId}"...`,
      );
      await inFlight;
    }

    let entry = this.resolveSession(sessionId);

    if (!entry?.session) {
      console.warn(
        `[OffscreenPromptApi] 🔄 Sesión "${sessionId}" no inicializada previamente. Creando sesión Just-In-Time...`,
      );
      await this.createSession(
        {
          sessionId,
          systemInstruction: fallbackPayload?.systemInstruction,
          initialPrompts: fallbackPayload?.initialPrompts,
          language: fallbackPayload?.language,
          temperature: fallbackPayload?.temperature,
          topK: fallbackPayload?.topK,
          requestId: fallbackPayload?.requestId,
        },
        false,
      );
      entry = this.resolveSession(sessionId);
    }

    if (!entry?.session) {
      const defaultEntry = this.resolveSession(DEFAULT_SESSION_ID);
      if (defaultEntry?.session) {
        console.warn(`[OffscreenPromptApi] ⚠️ Usando sesión fallback "default" para sessionId: "${sessionId}"`);
        entry = defaultEntry;
      } else {
        throw new Error(`No hay sesión activa para sessionId: "${sessionId}" en Prompt API`);
      }
    }

    return entry;
  }

  private renewAbortController(sessionId: string): AbortController {
    const entry = this.resolveSession(sessionId);
    if (entry?.activeAbortController) {
      try {
        entry.activeAbortController.abort();
      } catch {
        // Ignorar excepciones al abortar
      }
    }
    const controller = new AbortController();
    if (entry) {
      entry.activeAbortController = controller;
      this.saveSession(sessionId, entry);
    }
    return controller;
  }

  private cleanupAbortController(sessionId: string, controller: AbortController | null): void {
    const entry = this.resolveSession(sessionId);
    if (entry && entry.activeAbortController === controller) {
      entry.activeAbortController = null;
      this.saveSession(sessionId, entry);
    }
  }

  private destroyActiveSession(targetSessionId?: string): void {
    if (targetSessionId) {
      inFlightSessionCreations.delete(targetSessionId);
      const entry = this.resolveSession(targetSessionId);
      if (entry?.session) {
        try {
          entry.session.destroy?.();
        } catch {
          // Ignorar error al destruir
        }
      }
      this.saveSession(targetSessionId, null);
    } else {
      inFlightSessionCreations.clear();
      if (this.body?.sessions) {
        for (const [, entry] of Object.entries(this.body.sessions)) {
          try {
            entry?.session?.destroy?.();
          } catch {
            // Ignorar excepciones al destruir
          }
        }
      }
      if (this.body?.activeSession) {
        try {
          this.body.activeSession.destroy?.();
        } catch {
          // Ignorar excepciones
        }
      }
      this.updateDisposition({
        sessions: {},
        activeSession: null,
        systemInstruction: undefined,
        initialPromptsSignature: undefined,
        sessionLanguage: undefined,
        activeAbortController: null,
      });
    }
  }

  // ===========================================================================
  // OPERACIONES ASÍNCRONAS DE VIDA Y CONSULTA
  // ===========================================================================

  private async checkAndPublishAvailability(): Promise<void> {
    try {
      const lmApi = getLanguageModelApi();
      const targetLang = resolveLanguage();
      const availability = await queryNativeAvailability(lmApi, targetLang);

      const res = {
        availability,
        supported: availability !== PromptApiAvailability.NO,
        timestamp: Date.now(),
      };

      this.pulse(SignalType.AVAILABILITY, res);
    } catch (err: any) {
      const errRes = {
        operation: 'check-availability',
        message: err?.message ?? 'Fallo al verificar disponibilidad de Prompt API',
        code: 'PROMPT_API_UNAVAILABLE',
      };
      this.pulse(SignalType.ERROR, errRes);
    }
  }

  private async startDownloadAndMonitor(): Promise<void> {
    try {
      const lmApi = getLanguageModelApi();
      if (!lmApi?.create) {
        throw new Error('Chrome Built-in AI LanguageModel no está disponible en este entorno');
      }

      const targetLang = resolveLanguage();
      const probeSession = await lmApi.create({
        expectedInputs: [{ type: 'text', languages: [targetLang] }],
        expectedOutputs: [{ type: 'text', languages: [targetLang] }],
        monitor: (m: any) => {
          m.addEventListener('downloadprogress', (e: any) => {
            const loaded = Number(e.loaded ?? 0);
            const total = Number(e.total ?? 1);
            const percentage = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
            const progressRes = { loaded, total, percentage };
            this.pulse(SignalType.PROGRESS, progressRes);
          });
        },
      });

      // Destrucción inmediata de la sesión probe para forzar que CREATE_SESSION inicialice
      // la sesión formal con el systemPrompt y directivas reales
      try {
        probeSession.destroy?.();
      } catch {
        // Ignorar excepciones
      }

      this.updateDisposition({
        activeSession: null,
        systemInstruction: undefined,
        initialPromptsSignature: undefined,
        sessionLanguage: undefined,
      });

      const readyRes = { loaded: 100, total: 100, percentage: 100 };
      this.pulse(SignalType.PROGRESS, readyRes);
    } catch (err: any) {
      const errRes = {
        operation: 'download',
        message: err?.message ?? 'Fallo al descargar modelo Gemini Nano',
        code: 'DOWNLOAD_FAILED',
      };
      this.pulse(SignalType.ERROR, errRes);
    }
  }

  private async createSession(
    payload: PromptApiCreateSessionPayload,
    emitSignals: boolean = true,
  ): Promise<void> {
    const sessionId = this.resolveTargetSessionId(payload.sessionId);
    const existingInFlight = inFlightSessionCreations.get(sessionId);

    if (existingInFlight) {
      console.log(
        `[OffscreenPromptApi] ⏳ Sesión "${sessionId}" ya en proceso de creación/calentamiento. Esperando promesa existente...`,
      );
      await existingInFlight;
      if (emitSignals) {
        const res: PromptApiSessionCreatedResult = {
          created: true,
          timestamp: Date.now(),
          sessionId,
          requestId: payload.requestId,
        };
        this.pulse(SignalType.SESSION_CREATED, res);
      }
    } else {
      const targetLang = resolveLanguage(payload.language);
      const incomingSignature = computeInitialPromptsSignature(payload.initialPrompts);
      const existingEntry = this.resolveSession(sessionId);

      const systemPromptMatches = existingEntry?.systemInstruction === payload.systemInstruction;
      const languageMatches = existingEntry?.sessionLanguage === targetLang;
      const signatureMatches = existingEntry?.initialPromptsSignature === incomingSignature;

      if (
        existingEntry?.session &&
        !payload.force &&
        systemPromptMatches &&
        languageMatches &&
        signatureMatches
      ) {
        console.log(
          `[OffscreenPromptApi] ℹ️ Sesión ya activa en LanguageModel para sessionId: "${sessionId}". Reutilizando instancia sin recrear.`,
        );
        if (emitSignals) {
          const res: PromptApiSessionCreatedResult = {
            created: true,
            timestamp: Date.now(),
            sessionId,
            requestId: payload.requestId,
          };
          this.pulse(SignalType.SESSION_CREATED, res);
        }
      } else {
        if (existingEntry?.session) {
          console.log(
            `[OffscreenPromptApi] 🔄 Recreando sesión para sessionId: "${sessionId}" (cambio de directivas o force)...`,
          );
          this.destroyActiveSession(sessionId);
        }

        const lmApi = getLanguageModelApi();
        if (!lmApi?.create) {
          throw new Error('Chrome Built-in AI LanguageModel no está disponible en este entorno');
        }

        console.log(
          `[OffscreenPromptApi] 🏗️ Creando sesión de LanguageModel para sessionId: "${sessionId}":`,
          {
            language: targetLang,
            temperature: payload.temperature ?? 0.62,
            topK: payload.topK ?? 30,
          },
        );

        const creationPromise = (async () => {
          try {
            const sessionInstance = await createNativeLanguageModelSession(lmApi, {
              language: targetLang,
              systemInstruction: payload.systemInstruction,
              initialPrompts: payload.initialPrompts,
              temperature: payload.temperature,
              topK: payload.topK,
            });

            await performEphemeralWarmup(sessionInstance, sessionId);

            this.saveSession(sessionId, {
              session: sessionInstance,
              systemInstruction: payload.systemInstruction,
              initialPromptsSignature: incomingSignature,
              sessionLanguage: targetLang,
              activeAbortController: null,
            });

            if (emitSignals) {
              const res: PromptApiSessionCreatedResult = {
                created: true,
                timestamp: Date.now(),
                sessionId,
                requestId: payload.requestId,
              };
              this.pulse(SignalType.SESSION_CREATED, res);
            }
          } finally {
            inFlightSessionCreations.delete(sessionId);
          }
        })();

        inFlightSessionCreations.set(sessionId, creationPromise);
        await creationPromise;
      }
    }
  }

  private async executeCreateSession(payload: PromptApiCreateSessionPayload): Promise<void> {
    try {
      await this.createSession(payload, true);
    } catch (err: any) {
      const errRes = {
        operation: 'create-session',
        message: err?.message ?? 'Fallo al crear sesión de LanguageModel',
        code: 'CREATE_SESSION_FAILED',
        sessionId: payload.sessionId,
        requestId: payload.requestId,
      };
      this.pulse(SignalType.ERROR, errRes);
    }
  }

  // ===========================================================================
  // OPERACIONES DE INFERENCIA, STREAMING Y APPEND
  // ===========================================================================

  private async executePromptInfer(payload: PromptApiInferPayload): Promise<void> {
    const sessionId = this.resolveTargetSessionId(payload.sessionId);
    try {
      const entry = await this.ensureSession(sessionId, payload);

      const options: any = {};
      if (payload.responseConstraint) {
        options.responseConstraint = sanitizeResponseConstraint(payload.responseConstraint);
        if (payload.omitResponseConstraintInput !== undefined) {
          options.omitResponseConstraintInput = payload.omitResponseConstraintInput;
        }
      }

      const responseText = await entry.session.prompt(payload.prompt, options);

      const inferredRes: PromptApiInferredResult = {
        text: responseText,
        sessionId,
        requestId: payload.requestId,
      };

      this.pulse(SignalType.INFERRED, inferredRes);
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        const errRes = {
          operation: 'infer',
          message: err?.message ?? 'Error ejecutando inferencia en Prompt API',
          code: 'INFER_FAILED',
          sessionId,
          requestId: payload.requestId,
        };
        this.pulse(SignalType.ERROR, errRes);
      }
    }
  }

  private async executePromptStream(payload: PromptApiStreamPayload): Promise<void> {
    const sessionId = this.resolveTargetSessionId(payload.sessionId);
    let abortController: AbortController | null = null;

    try {
      const entry = await this.ensureSession(sessionId, payload);
      abortController = this.renewAbortController(sessionId);

      console.log(
        `[OffscreenPromptApi] 🚀 Despachando promptStreaming nativo (sessionId: "${sessionId}") con prompt:`,
        payload.prompt,
      );

      const options: Record<string, unknown> = {
        signal: abortController.signal,
      };
      if (payload.responseConstraint) {
        options.responseConstraint = sanitizeResponseConstraint(payload.responseConstraint);
        if (payload.omitResponseConstraintInput !== undefined) {
          options.omitResponseConstraintInput = payload.omitResponseConstraintInput;
        }
      }

      const stream: ReadableStream<string> = entry.session.promptStreaming(payload.prompt, options);

      const streamedRes: PromptApiStreamedResult = {
        stream,
        sessionId,
        requestId: payload.requestId,
      };
      this.pulse(SignalType.STREAMED, streamedRes);
    } catch (err: any) {
      if (err?.name === 'AbortError' || abortController?.signal?.aborted) {
        console.log('[OffscreenPromptApi] ⏹️ Stream de Prompt API abortado intencionadamente.');
      } else {
        const errRes = {
          operation: 'stream',
          message: err?.message ?? 'Error durante streaming en Prompt API',
          code: 'STREAM_FAILED',
          sessionId,
          requestId: payload.requestId,
        };
        this.pulse(SignalType.ERROR, errRes);
      }
    } finally {
      this.cleanupAbortController(sessionId, abortController);
    }
  }

  private async executePromptAppend(payload: PromptApiAppendPayload): Promise<void> {
    const sessionId = this.resolveTargetSessionId(payload.sessionId);
    try {
      const entry = await this.ensureSession(sessionId);

      console.log(
        `[OffscreenPromptApi] ➕ session.append (sessionId: "${sessionId}") con contenido:`,
        payload.content,
      );
      if (typeof entry.session?.append === 'function') {
        try {
          await entry.session.append([{ role: payload.role ?? 'user', content: payload.content }]);
        } catch {
          await entry.session.append({ role: payload.role ?? 'user', content: payload.content });
        }
      }
    } catch (err: any) {
      console.warn(`[OffscreenPromptApi] Error ejecutando append en session "${sessionId}":`, err);
      const errRes = {
        operation: 'append',
        message: err?.message ?? 'Fallo en append de session',
        code: 'SESSION_APPEND_FAILED',
        sessionId,
      };
      this.pulse(SignalType.ERROR, errRes);
    }
  }
}

export default OffscreenPromptApiUca;
