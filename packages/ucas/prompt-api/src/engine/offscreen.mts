import {
  Uca,
  onDispositionChanged,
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
  promptApiQuotaResultSchema,
  promptApiErrorResultSchema,
} from '../schema.mjs';
import type {
  PromptApiBody,
  PromptApiCreateSessionPayload,
  PromptApiInferPayload,
  PromptApiStreamPayload,
  PromptApiAppendPayload,
  PromptApiSessionCreatedResult,
  PromptApiStreamedResult,
  PromptApiQuotaResult,
} from '../types.mjs';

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
        signal: SignalType.QUOTA,
        type: DataType.QUOTA_RESULT,
        schema: promptApiQuotaResultSchema,
        description: 'Estado de cuota de contexto de LanguageModel en Offscreen',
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
    this.initAppendQueuePipeline();
    this.setupStorageBridgeListeners();
  }

  public override denervate(): void {
    this.closeAppendQueuePipeline();
    super.denervate();
  }

  private initAppendQueuePipeline(): void {
    if (!this.body?.appendStreamController) {
      let streamController: ReadableStreamDefaultController<PromptApiAppendPayload> | null = null;
      const inputStream = new ReadableStream<PromptApiAppendPayload>({
        start: (controller) => {
          streamController = controller;
        },
        cancel: () => {
          this.updateDisposition({ appendStreamController: null });
        },
      });

      this.updateDisposition({
        appendStreamController: streamController,
        streamIdleResolvers: this.body?.streamIdleResolvers ?? [],
      });

      const dedupAndValidateTransform = new TransformStream<PromptApiAppendPayload, PromptApiAppendPayload>({
        transform: async (payload, controller) => {
          const content = typeof payload?.content === 'string' ? payload.content.trim() : '';
          if (content) {
            const key = `${payload.role ?? 'user'}:${content}`;
            if (key === this.body?.lastAppendKey) {
              console.log('[OffscreenPromptApi] 🧹 Descartando append duplicado en cola');
            } else {
              await this.waitUntilSessionCanAppend();
              if (this.body?.activeSession) {
                this.updateDisposition({ lastAppendKey: key });
                controller.enqueue({ ...payload, content });
              }
            }
          }
        },
      });

      const appendSink = new WritableStream<PromptApiAppendPayload>({
        write: async (payload) => {
          await this.executePromptAppend(payload);
        },
      });

      void inputStream
        .pipeThrough(dedupAndValidateTransform)
        .pipeTo(appendSink)
        .catch((err) => {
          console.warn('[OffscreenPromptApi] ⚠️ Pipeline de cola append finalizado con error:', err);
        });
    }
  }

  private closeAppendQueuePipeline(): void {
    const controller = this.body?.appendStreamController;
    if (controller) {
      try {
        controller.close();
      } catch {
        // Ignorar si ya está cerrado
      }
      this.updateDisposition({ appendStreamController: null });
    }
    this.notifyStreamIdle();
  }

  private enqueueAppendRequest(payload: PromptApiAppendPayload): void {
    if (!this.body?.appendStreamController) {
      this.initAppendQueuePipeline();
    }
    try {
      this.body?.appendStreamController?.enqueue(payload);
    } catch (err) {
      console.warn('[OffscreenPromptApi] ⚠️ No se pudo encolar petición de append:', err);
    }
  }

  private async waitUntilSessionCanAppend(): Promise<void> {
    while (this.body?.isStreamingActive) {
      await new Promise<void>((resolve) => {
        const resolvers = this.body?.streamIdleResolvers ?? [];
        resolvers.push(resolve);
        this.updateDisposition({ streamIdleResolvers: resolvers });
      });
    }
  }

  private notifyStreamIdle(): void {
    const resolvers = [...(this.body?.streamIdleResolvers ?? [])];
    this.updateDisposition({
      isStreamingActive: false,
      streamIdleResolvers: [],
    });
    for (const resolve of resolvers) {
      resolve();
    }
  }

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
        this.enqueueAppendRequest(payload);
      },
    );

    Communication.addSignalListener(
      'prompt-api.request.destroy',
      () => {
        this.destroyActiveSession();
      },
    );
  }

  // --- Handlers de entrada directos ---

  private handleCheckAvailability(signal: Signal): void {
    void this.checkAndPublishAvailability();
  }

  private handleDownload(signal: Signal): void {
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
      this.enqueueAppendRequest(payload);
    }
  }

  private handleAbort(signal: Signal): void {
    console.log('[OffscreenPromptApi] 🛑 Abortando inferencia/stream activo en Prompt API...');
    if (this.body?.activeAbortController) {
      try {
        this.body.activeAbortController.abort();
      } catch {
        // Ignorar
      }
      this.updateDisposition({ activeAbortController: null });
    }
    this.notifyStreamIdle();
  }

  private handleDestroy(signal: Signal): void {
    this.destroyActiveSession();
  }

  // --- Operaciones Nativas Chrome Built-in AI ---

  private getLanguageModelApi(): any {
    let api: any = undefined;
    if (typeof globalThis !== 'undefined') {
      api = (globalThis as any).LanguageModel || (globalThis as any).ai?.languageModel;
    }
    if (!api && typeof window !== 'undefined') {
      api = (window as any).LanguageModel || (window as any).ai?.languageModel;
    }
    return api;
  }

  private resolveLanguage(lang?: string): string {
    const raw = lang || (typeof navigator !== 'undefined' ? navigator.language : 'es');
    const primary = raw.split('-')[0].toLowerCase();
    const supported = ['de', 'en', 'es', 'fr', 'ja'];
    return supported.includes(primary) ? primary : 'es';
  }

  private async checkAndPublishAvailability(): Promise<void> {
    try {
      const lmApi = this.getLanguageModelApi();
      let availability: PromptApiAvailability = PromptApiAvailability.NO;

      const targetLang = this.resolveLanguage();
      const expectedOptions = {
        expectedInputs: [{ type: 'text', languages: [targetLang] }],
        expectedOutputs: [{ type: 'text', languages: [targetLang] }],
      };

      if (lmApi?.availability) {
        let result: string;
        try {
          result = await lmApi.availability(expectedOptions);
        } catch {
          result = await lmApi.availability();
        }

        if (result === 'readily' || result === 'available') {
          availability = PromptApiAvailability.READILY;
        } else if (result === 'after-download' || result === 'downloadable' || result === 'downloading') {
          availability = PromptApiAvailability.AFTER_DOWNLOAD;
        } else {
          availability = PromptApiAvailability.NO;
        }
      } else if (lmApi?.capabilities) {
        const caps = await lmApi.capabilities();
        const avail = caps?.available;
        if (avail === 'readily' || avail === 'available') {
          availability = PromptApiAvailability.READILY;
        } else if (avail === 'after-download' || avail === 'downloadable' || avail === 'downloading') {
          availability = PromptApiAvailability.AFTER_DOWNLOAD;
        } else {
          availability = PromptApiAvailability.NO;
        }
      }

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
      const lmApi = this.getLanguageModelApi();
      if (!lmApi?.create) {
        throw new Error('Chrome Built-in AI LanguageModel no está disponible en este entorno');
      }

      const targetLang = this.resolveLanguage();
      const probeSession = await lmApi.create({
        expectedInputs: [{ type: 'text', languages: [targetLang] }],
        expectedOutputs: [{ type: 'text', languages: [targetLang] }],
        monitor: (m: any) => {
          m.addEventListener('downloadprogress', (e: any) => {
            const loaded = Number(e.loaded ?? 0);
            const total = Number(e.total ?? 1);
            const percentage = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
            const progressRes = { loaded, total, percentage };
            this.updateDisposition({
              downloadProgress: percentage,
              lastProgressResult: progressRes,
              progressEventId: (this.body?.progressEventId ?? 0) + 1,
            });
          });
        },
      });

      // La sesión de descarga/monitoreo no tiene el systemPrompt configurado.
      // Se destruye inmediatamente para forzar que CREATE_SESSION inicialice
      // la sesión definitiva con el systemPrompt y directivas idiomáticas reales.
      try {
        probeSession.destroy?.();
      } catch {
        // Ignorar
      }
      const readyRes = { loaded: 100, total: 100, percentage: 100 };
      this.updateDisposition({
        activeSession: null,
        systemInstruction: undefined,
        initialPromptsSignature: undefined,
        sessionLanguage: undefined,
        downloadProgress: 100,
        lastProgressResult: readyRes,
        progressEventId: (this.body?.progressEventId ?? 0) + 1,
      });
    } catch (err: any) {
      this.emitDownloadError(err);
    }
  }

  private emitDownloadError(err: any): void {
    this.pulse(SignalType.ERROR, {
      operation: 'download',
      message: err?.message ?? 'Fallo al descargar modelo Gemini Nano',
      code: 'DOWNLOAD_FAILED',
    });
  }

  private sanitizeResponseConstraint(
    schema: Record<string, unknown>,
  ): Record<string, unknown> {
    const STRIPPED_KEYS = new Set([
      '$schema',
      'title',
      'description',
      'default',
      'examples',
      'minLength',
      'maxLength',
      'propertyNames',
    ]);

    const sanitizeNode = (node: unknown): unknown => {
      let result: unknown = node;
      if (Array.isArray(node)) {
        result = node.map(sanitizeNode);
      } else if (node && typeof node === 'object') {
        const record = node as Record<string, unknown>;
        const cleaned: Record<string, unknown> = {};

        for (const [key, value] of Object.entries(record)) {
          if (!STRIPPED_KEYS.has(key)) {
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

  private computeInitialPromptsSignature(
    initialPrompts?: Array<{ role: string; content: string }>,
  ): string {
    let signature = '';
    if (initialPrompts && initialPrompts.length > 0) {
      signature = JSON.stringify(initialPrompts);
    }
    return signature;
  }

  private async createSession(
    payload: PromptApiCreateSessionPayload,
    emitSignals: boolean = true,
  ): Promise<void> {
    const targetLang = this.resolveLanguage(payload.language);
    const incomingSignature = this.computeInitialPromptsSignature(payload.initialPrompts);

    const canCloneFromBase =
      Boolean(payload.cloneFromBase) &&
      !payload.resetBase &&
      Boolean(this.body?.baseSession) &&
      typeof this.body?.baseSession?.clone === 'function' &&
      (!payload.systemInstruction || this.body?.systemInstruction === payload.systemInstruction) &&
      (!incomingSignature || this.body?.initialPromptsSignature === incomingSignature);

    const canReuseSession =
      !canCloneFromBase &&
      Boolean(this.body?.activeSession) &&
      !payload.force &&
      !payload.resetBase &&
      (!payload.systemInstruction || this.body?.systemInstruction === payload.systemInstruction);

    if (canReuseSession) {
      console.log(
        '[OffscreenPromptApi] ℹ️ Sesión ya activa en LanguageModel con directivas compatibles. Reutilizando instancia existente sin recrear.',
      );
      if (emitSignals) {
        const res: PromptApiSessionCreatedResult = {
          created: true,
          timestamp: Date.now(),
          requestId: payload.requestId,
        };
        this.updateDisposition({
          lastSessionCreatedResult: res,
          sessionCreatedEventId: (this.body?.sessionCreatedEventId ?? 0) + 1,
        });
      }
    } else if (canCloneFromBase) {
      const prevActive = this.body?.activeSession;
      const base = this.body!.baseSession;
      if (prevActive && prevActive !== base) {
        try {
          prevActive.destroy?.();
        } catch {
          // Ignorar error al destruir sesión activa previa
        }
      }

      console.log('[OffscreenPromptApi] 🧬 Clonando sesión limpia desde baseSession inmaculada...');
      const clonedSession = await base.clone();
      this.attachQuotaListener(clonedSession);

      const sessionCreatedRes: PromptApiSessionCreatedResult | undefined = emitSignals
        ? {
            created: true,
            timestamp: Date.now(),
            requestId: payload.requestId,
          }
        : undefined;

      this.updateDisposition({
        activeSession: clonedSession,
        lastAppendKey: null,
        ...(sessionCreatedRes
          ? {
              lastSessionCreatedResult: sessionCreatedRes,
              sessionCreatedEventId: (this.body?.sessionCreatedEventId ?? 0) + 1,
            }
          : {}),
      });
    } else {
      const prevActive = this.body?.activeSession;
      const prevBase = this.body?.baseSession;
      if (prevActive) {
        try {
          prevActive.destroy?.();
        } catch {
          // Ignorar error al destruir sesión previa
        }
      }
      if (prevBase && prevBase !== prevActive) {
        try {
          prevBase.destroy?.();
        } catch {
          // Ignorar error al destruir baseSession previa
        }
      }

      const lmApi = this.getLanguageModelApi();
      if (!lmApi?.create) {
        throw new Error('Chrome Built-in AI LanguageModel no está disponible en este entorno');
      }

      const baseOptions = {
        expectedInputs: [{ type: 'text', languages: [targetLang] }],
        expectedOutputs: [{ type: 'text', languages: [targetLang] }],
        temperature: payload.temperature ?? 0.62,
        topK: payload.topK ?? 30,
      };

      const fewShotTurns = (payload.initialPrompts ?? []).filter((m) => m.role !== 'system');

      console.log('[OffscreenPromptApi] 🏗️ Creando sesión de LanguageModel coordinada por LLM:', {
        language: targetLang,
        temperature: baseOptions.temperature,
        topK: baseOptions.topK,
        fewShotCount: fewShotTurns.length,
      });

      let baseSession: any;
      if (fewShotTurns.length > 0) {
        try {
          baseSession = await lmApi.create({
            ...baseOptions,
            systemPrompt: payload.systemInstruction,
            initialPrompts: fewShotTurns,
          });
        } catch {
          try {
            const combinedInitialPrompts = [
              ...(payload.systemInstruction
                ? [{ role: 'system' as const, content: payload.systemInstruction }]
                : []),
              ...fewShotTurns,
            ];
            baseSession = await lmApi.create({
              ...baseOptions,
              initialPrompts: combinedInitialPrompts,
            });
          } catch {
            baseSession = await lmApi.create({
              ...baseOptions,
              systemPrompt: payload.systemInstruction,
            });
          }
        }
      } else {
        baseSession = await lmApi.create({
          ...baseOptions,
          systemPrompt: payload.systemInstruction,
        });
      }

      const sessionInstance =
        typeof baseSession.clone === 'function' ? await baseSession.clone() : baseSession;
      this.attachQuotaListener(sessionInstance);

      // Warmup aislado sobre un clon desechable para precalentar GPU/Metal y KV-Cache
      // sin dejar ningún turno fantasma (' ') en el historial de activeSession ni baseSession.
      try {
        console.log('[OffscreenPromptApi] 🔥 Calentando sesión de LanguageModel sobre clon efímero...');
        if (typeof baseSession.clone === 'function') {
          const warmClone = await baseSession.clone();
          try {
            if (typeof warmClone.append === 'function') {
              await warmClone.append([{ role: 'user', content: 'Hola' }]);
            }
          } finally {
            try {
              warmClone.destroy?.();
            } catch {
              // Ignorar error al destruir clon de warmup
            }
          }
        }
        console.log('[OffscreenPromptApi] ⚡ Sesión calentada con historial inmaculado');
      } catch (warmupErr) {
        console.warn('[OffscreenPromptApi] Advertencia en warmup de sesión:', warmupErr);
      }

      const sessionCreatedRes: PromptApiSessionCreatedResult | undefined = emitSignals
        ? {
            created: true,
            timestamp: Date.now(),
            requestId: payload.requestId,
          }
        : undefined;

      this.updateDisposition({
        activeSession: sessionInstance,
        baseSession,
        systemInstruction: payload.systemInstruction,
        initialPromptsSignature: incomingSignature,
        sessionLanguage: targetLang,
        ...(sessionCreatedRes
          ? {
              lastSessionCreatedResult: sessionCreatedRes,
              sessionCreatedEventId: (this.body?.sessionCreatedEventId ?? 0) + 1,
            }
          : {}),
      });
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
        requestId: payload.requestId,
      };
      this.pulse(SignalType.ERROR, errRes);
    }
  }

  private assertActiveSession(): void {
    if (!this.body?.activeSession) {
      throw new Error('No hay sesión activa de LanguageModel en Prompt API');
    }
  }

  private abortPreviousController(): AbortController {
    if (this.body?.activeAbortController) {
      try {
        this.body.activeAbortController.abort();
      } catch {
        // Ignorar
      }
    }
    return new AbortController();
  }

  private resolveStreamingOptions(
    payload: PromptApiStreamPayload,
    abortSignal: AbortSignal,
  ): Record<string, unknown> {
    const options: Record<string, unknown> = {
      signal: abortSignal,
    };
    if (payload.responseConstraint) {
      options.responseConstraint = this.sanitizeResponseConstraint(payload.responseConstraint);
      if (payload.omitResponseConstraintInput !== undefined) {
        options.omitResponseConstraintInput = payload.omitResponseConstraintInput;
      }
    }
    return options;
  }

  private dispatchNativeStream(
    prompt: string,
    options: Record<string, unknown>,
  ): ReadableStream<string> {
    const rawStream = this.body!.activeSession.promptStreaming(prompt, options);
    let chunkCount = 0;
    let totalChars = 0;

    const loggingStream = new TransformStream<string, string>({
      transform(chunk, controller) {
        chunkCount++;
        const str = String(chunk ?? '');
        totalChars += str.length;
        console.log(`[OffscreenPromptApi] 📥 Chunk #${chunkCount} (${str.length} chars, acumulado: ${totalChars}): "${str.slice(0, 100)}"`);
        controller.enqueue(chunk);
      },
      flush() {
        console.log(`[OffscreenPromptApi] 🏁 Stream nativo completado. Total chunks: ${chunkCount}, Total caracteres: ${totalChars}`);
      },
    });

    return rawStream.pipeThrough(loggingStream);
  }

  private async handleStreamError(
    err: any,
    requestId?: string,
    abortSignal?: AbortSignal,
  ): Promise<void> {
    if (err?.name === 'AbortError' || abortSignal?.aborted) {
      console.log('[OffscreenPromptApi] ⏹️ Stream de Prompt API abortado intencionadamente.');
    } else {
      const errDetail = err instanceof Error || err?.name
        ? `${err?.name ?? 'Error'}: ${err?.message ?? String(err)}`
        : String(err);
      console.error(`[OffscreenPromptApi] ❌ Error durante streaming nativo en Prompt API (${errDetail}):`, err);
      const errRes = {
        operation: 'stream',
        message: err?.message ?? 'Error durante streaming en Prompt API',
        code: err?.name || 'STREAM_FAILED',
        requestId,
      };
      this.pulse(SignalType.ERROR, errRes);
    }
  }

  private async executePromptInfer(payload: PromptApiInferPayload): Promise<void> {
    try {
      this.assertActiveSession();

      const options: any = {};
      if (payload.responseConstraint) {
        options.responseConstraint = this.sanitizeResponseConstraint(payload.responseConstraint);
        if (payload.omitResponseConstraintInput !== undefined) {
          options.omitResponseConstraintInput = payload.omitResponseConstraintInput;
        }
      }

      const responseText = await this.body!.activeSession.prompt(payload.prompt, options);

      const inferredRes = {
        text: responseText,
        requestId: payload.requestId,
      };

      this.pulse(SignalType.INFERRED, inferredRes);
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        const errRes = {
          operation: 'infer',
          message: err?.message ?? 'Error ejecutando inferencia en Prompt API',
          code: 'INFER_FAILED',
          requestId: payload.requestId,
        };
        this.pulse(SignalType.ERROR, errRes);
      }
    }
  }

  private async executePromptAppend(payload: PromptApiAppendPayload): Promise<void> {
    try {
      this.assertActiveSession();

      console.log('[OffscreenPromptApi] ➕ session.append con contenido:', payload.content);
      if (typeof this.body?.activeSession?.append === 'function') {
        try {
          await this.body.activeSession.append([{ role: payload.role ?? 'user', content: payload.content }]);
        } catch {
          await this.body.activeSession.append({ role: payload.role ?? 'user', content: payload.content });
        }
        this.emitQuotaSnapshot(false);
      }
    } catch (err: any) {
      console.warn('[OffscreenPromptApi] Error ejecutando append en session:', err);
      const errRes = {
        operation: 'append',
        message: err?.message ?? 'Fallo en append de session',
        code: 'SESSION_APPEND_FAILED',
      };
      this.pulse(SignalType.ERROR, errRes);
    }
  }

  private async executePromptStream(payload: PromptApiStreamPayload): Promise<void> {
    let abortController: AbortController | null = null;

    try {
      this.assertActiveSession();
      abortController = this.abortPreviousController();

      console.log('[OffscreenPromptApi] 🚀 Despachando promptStreaming nativo con prompt:', payload.prompt);
      const options = this.resolveStreamingOptions(payload, abortController.signal);
      abortController.signal.addEventListener('abort', () => this.notifyStreamIdle(), { once: true });
      const rawStream = this.dispatchNativeStream(payload.prompt, options);
      const reader = rawStream.getReader();
      const stream = new ReadableStream<string>({
        pull: async (controller) => {
          try {
            const { done, value } = await reader.read();
            if (done) {
              this.notifyStreamIdle();
              this.emitQuotaSnapshot(false);
              controller.close();
            } else {
              controller.enqueue(value);
            }
          } catch (err: any) {
            this.notifyStreamIdle();
            await this.handleStreamError(err, payload.requestId, abortController?.signal);
            controller.error(err);
          }
        },
        cancel: async (reason) => {
          this.notifyStreamIdle();
          await reader.cancel(reason).catch(() => {});
        },
      });

      const streamedRes: PromptApiStreamedResult = {
        stream,
        requestId: payload.requestId,
      };
      this.updateDisposition({
        isStreamingActive: true,
        activeAbortController: abortController,
        pendingStreamedResult: streamedRes,
        streamedEventId: (this.body?.streamedEventId ?? 0) + 1,
      });
    } catch (err: any) {
      this.notifyStreamIdle();
      await this.handleStreamError(err, payload.requestId, abortController?.signal);
    }
  }

  @onDispositionChanged<number>('progressEventId')
  private onProgressEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastProgressResult) {
      this.pulse(SignalType.PROGRESS, this.body.lastProgressResult);
    }
  }

  @onDispositionChanged<number>('sessionCreatedEventId')
  private onSessionCreatedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastSessionCreatedResult) {
      this.pulse(SignalType.SESSION_CREATED, this.body.lastSessionCreatedResult);
    }
  }

  @onDispositionChanged<number>('streamedEventId')
  private onStreamedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingStreamedResult) {
      this.pulse(SignalType.STREAMED, this.body.pendingStreamedResult);
    }
  }

  @onDispositionChanged<number>('quotaEventId')
  private onQuotaEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastQuotaResult) {
      this.pulse(SignalType.QUOTA, this.body.lastQuotaResult);
    }
  }

  private attachQuotaListener(session: any): void {
    if (typeof session?.addEventListener === 'function') {
      const onOverflow = () => {
        console.warn('[OffscreenPromptApi] ⚠️ Evento quotaoverflow/contextoverflow detectado en LanguageModel');
        this.emitQuotaSnapshot(true, session);
      };
      session.addEventListener('quotaoverflow', onOverflow);
      session.addEventListener('contextoverflow', onOverflow);
    }
  }

  private emitQuotaSnapshot(overflow: boolean, targetSession?: any): void {
    const session = targetSession ?? this.body?.activeSession;
    if (session) {
      const inputUsage = Number(session.inputUsage ?? session.contextUsage ?? session.tokensSoFar ?? 0);
      const inputQuota = Number(session.inputQuota ?? session.contextWindow ?? session.maxTokens ?? 0);
      const ratio = inputQuota > 0 ? inputUsage / inputQuota : 0;

      if (inputQuota > 0) {
        console.log(
          `[OffscreenPromptApi] 📊 Cuota de sesión: ${inputUsage} / ${inputQuota} tokens (${Math.round(ratio * 100)}%)`,
        );
      }

      if (overflow || (inputQuota > 0 && ratio >= 0.8)) {
        const quotaRes: PromptApiQuotaResult = {
          inputUsage,
          inputQuota,
          ratio,
          overflow,
          timestamp: Date.now(),
        };
        this.updateDisposition({
          lastQuotaResult: quotaRes,
          quotaEventId: (this.body?.quotaEventId ?? 0) + 1,
        });
      }
    }
  }

  private destroyActiveSession(): void {
    const resolvers = [...(this.body?.streamIdleResolvers ?? [])];
    for (const resolve of resolvers) {
      resolve();
    }
    const prevActive = this.body?.activeSession;
    const prevBase = this.body?.baseSession;
    if (prevActive) {
      try {
        prevActive.destroy?.();
      } catch {
        // Ignorar error al destruir
      }
    }
    if (prevBase && prevBase !== prevActive) {
      try {
        prevBase.destroy?.();
      } catch {
        // Ignorar error al destruir baseSession
      }
    }
    if (prevActive || prevBase) {
      this.updateDisposition({
        activeSession: null,
        baseSession: null,
        systemInstruction: undefined,
        initialPromptsSignature: undefined,
        sessionLanguage: undefined,
        lastAppendKey: null,
        isStreamingActive: false,
        streamIdleResolvers: [],
      });
    } else {
      this.updateDisposition({
        lastAppendKey: null,
        isStreamingActive: false,
        streamIdleResolvers: [],
      });
    }
  }
}

export default OffscreenPromptApiUca;
