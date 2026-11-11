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
  writeSignal,
} from '@nhiko/capability-communication/engine/offscreen';
import {
  __ID__,
  SignalType,
  DataType,
  PromptApiAvailability,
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
  PromptApiCreateSessionPayload,
  PromptApiInferPayload,
  PromptApiStreamPayload,
  PromptApiAppendPayload,
  PromptApiSessionCreatedResult,
  PromptApiStreamedResult,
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

  private activeSession: any = null;
  private activeSystemInstruction: string | undefined = undefined;
  private activeInitialPromptsSignature: string | undefined = undefined;
  private activeSessionLanguage: string | undefined = undefined;
  private sessionOpChain: Promise<void> = Promise.resolve();
  private unsubscribeListeners: Array<() => void> = [];
  private activeAbortController: AbortController | null = null;
  private activeStreamDoneResolver: (() => void) | null = null;

  private queueSessionOp<T>(op: () => Promise<T>): Promise<T> {
    const res = this.sessionOpChain.then(op);
    this.sessionOpChain = res.then(() => { }, () => { });
    return res;
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
    ];
  }

  static override disposition: Disposition<PromptApiBody> = {
    aim: {
      description: OffscreenPromptApiUca.AIM,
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

  private setupStorageBridgeListeners(): void {
    const unsubAvailability = Communication.addSignalListener(
      'prompt-api.request.check-availability',
      () => {
        void this.checkAndPublishAvailability();
      },
    );

    const unsubDownload = Communication.addSignalListener(
      'prompt-api.request.download',
      () => {
        void this.startDownloadAndMonitor();
      },
    );

    const unsubCreateSession = Communication.addSignalListener<PromptApiCreateSessionPayload>(
      'prompt-api.request.create-session',
      (payload) => {
        void this.executeCreateSession(payload);
      },
    );

    const unsubInfer = Communication.addSignalListener<PromptApiInferPayload>(
      'prompt-api.request.infer',
      (payload) => {
        void this.executePromptInfer(payload);
      },
    );

    const unsubStream = Communication.addSignalListener<PromptApiStreamPayload>(
      'prompt-api.request.stream',
      (payload) => {
        void this.executePromptStream(payload);
      },
    );

    const unsubAppend = Communication.addSignalListener<PromptApiAppendPayload>(
      'prompt-api.request.append',
      (payload) => {
        void this.executePromptAppend(payload);
      },
    );

    const unsubDestroy = Communication.addSignalListener(
      'prompt-api.request.destroy',
      () => {
        this.destroyActiveSession();
      },
    );

    this.unsubscribeListeners.push(
      unsubAvailability,
      unsubDownload,
      unsubCreateSession,
      unsubInfer,
      unsubStream,
      unsubAppend,
      unsubDestroy,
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
      void this.executePromptAppend(payload);
    }
  }

  private handleAbort(signal: Signal): void {
    console.log('[OffscreenPromptApi] 🛑 Abortando inferencia/stream activo en Prompt API...');
    if (this.activeAbortController) {
      try {
        this.activeAbortController.abort();
      } catch {
        // Ignorar
      }
      this.activeAbortController = null;
    }
    if (this.activeStreamDoneResolver) {
      this.activeStreamDoneResolver();
      this.activeStreamDoneResolver = null;
    }
  }

  private handleDestroy(signal: Signal): void {
    this.destroyActiveSession();
  }

  // --- Operaciones Nativas Chrome Built-in AI ---

  private getLanguageModelApi(): any {
    if (typeof globalThis !== 'undefined') {
      if ((globalThis as any).LanguageModel) return (globalThis as any).LanguageModel;
      if ((globalThis as any).ai?.languageModel) return (globalThis as any).ai.languageModel;
    }
    if (typeof window !== 'undefined') {
      if ((window as any).LanguageModel) return (window as any).LanguageModel;
      if ((window as any).ai?.languageModel) return (window as any).ai.languageModel;
    }
    return undefined;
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

      await writeSignal('prompt-api.availability', res);
      this.pulse(SignalType.AVAILABILITY, res);
    } catch (err: any) {
      const errRes = {
        operation: 'check-availability',
        message: err?.message ?? 'Fallo al verificar disponibilidad de Prompt API',
        code: 'PROMPT_API_UNAVAILABLE',
      };
      await writeSignal('prompt-api.error', errRes);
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
            this.pulse(SignalType.PROGRESS, progressRes);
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
      this.activeSession = null;
      this.activeSystemInstruction = undefined;
      this.activeInitialPromptsSignature = undefined;
      this.activeSessionLanguage = undefined;

      const readyRes = { loaded: 100, total: 100, percentage: 100 };
      await writeSignal('prompt-api.progress', readyRes);
      this.pulse(SignalType.PROGRESS, readyRes);
    } catch (err: any) {
      const errRes = {
        operation: 'download',
        message: err?.message ?? 'Fallo al descargar modelo Gemini Nano',
        code: 'DOWNLOAD_FAILED',
      };
      await writeSignal('prompt-api.error', errRes);
      this.pulse(SignalType.ERROR, errRes);
    }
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
      if (Array.isArray(node)) {
        return node.map(sanitizeNode);
      }
      if (!node || typeof node !== 'object') {
        return node;
      }
      const record = node as Record<string, unknown>;
      const cleaned: Record<string, unknown> = {};

      for (const [key, value] of Object.entries(record)) {
        if (STRIPPED_KEYS.has(key)) continue;
        if (key === 'properties' && value && typeof value === 'object') {
          const props: Record<string, unknown> = {};
          for (const [propKey, propVal] of Object.entries(value as Record<string, unknown>)) {
            props[propKey] = sanitizeNode(propVal);
          }
          cleaned.properties = props;
          continue;
        }
        cleaned[key] = sanitizeNode(value);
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

      return cleaned;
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
    if (!initialPrompts || initialPrompts.length === 0) return '';
    return JSON.stringify(initialPrompts);
  }

  private async createSessionInternal(
    payload: PromptApiCreateSessionPayload,
    emitSignals: boolean,
  ): Promise<void> {
    const targetLang = this.resolveLanguage(payload.language);
    const incomingSignature = this.computeInitialPromptsSignature(payload.initialPrompts);
    const hasMatchingInstruction =
      this.activeSystemInstruction === payload.systemInstruction &&
      this.activeInitialPromptsSignature === incomingSignature &&
      this.activeSessionLanguage === targetLang;

    if (this.activeSession && hasMatchingInstruction && !payload.force) {
      console.log(
        '[OffscreenPromptApi] ℹ️ Sesión ya activa en LanguageModel con el mismo systemPrompt, initialPrompts e idioma. Reutilizando instancia existente.',
      );
      if (emitSignals) {
        const res: PromptApiSessionCreatedResult = {
          created: true,
          timestamp: Date.now(),
          requestId: payload.requestId,
        };
        await writeSignal('prompt-api.session-created', res);
        this.pulse(SignalType.SESSION_CREATED, res);
      }
      return;
    }

    this.destroyActiveSession();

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

    if (fewShotTurns.length > 0) {
      try {
        this.activeSession = await lmApi.create({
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
          this.activeSession = await lmApi.create({
            ...baseOptions,
            initialPrompts: combinedInitialPrompts,
          });
        } catch {
          this.activeSession = await lmApi.create({
            ...baseOptions,
            systemPrompt: payload.systemInstruction,
          });
        }
      }
    } else {
      this.activeSession = await lmApi.create({
        ...baseOptions,
        systemPrompt: payload.systemInstruction,
      });
    }

    this.activeSystemInstruction = payload.systemInstruction;
    this.activeInitialPromptsSignature = incomingSignature;
    this.activeSessionLanguage = targetLang;

    // Warmup aislado sobre un clon desechable para precalentar GPU/Metal y KV-Cache
    // sin dejar ningún turno fantasma (' ') en el historial de activeSession.
    try {
      console.log('[OffscreenPromptApi] 🔥 Calentando sesión de LanguageModel sobre clon efímero...');
      if (typeof this.activeSession.clone === 'function') {
        const warmClone = await this.activeSession.clone();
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

    this.updateDisposition({ activeSession: true });
    if (emitSignals) {
      const res: PromptApiSessionCreatedResult = {
        created: true,
        timestamp: Date.now(),
        requestId: payload.requestId,
      };
      await writeSignal('prompt-api.session-created', res);
      this.pulse(SignalType.SESSION_CREATED, res);
    }
  }

  private async executeCreateSession(payload: PromptApiCreateSessionPayload): Promise<void> {
    return this.queueSessionOp(async () => {
      try {
        await this.createSessionInternal(payload, true);
      } catch (err: any) {
        const errRes = {
          operation: 'create-session',
          message: err?.message ?? 'Fallo al crear sesión de LanguageModel',
          code: 'CREATE_SESSION_FAILED',
          requestId: payload.requestId,
        };
        await writeSignal('prompt-api.error', errRes);
        this.pulse(SignalType.ERROR, errRes);
      }
    });
  }

  private async executePromptInfer(payload: PromptApiInferPayload): Promise<void> {
    return this.queueSessionOp(async () => {
      try {
        if (!this.activeSession) {
          await this.createSessionInternal(
            {
              systemInstruction: payload.systemInstruction,
              initialPrompts: payload.initialPrompts,
              language: payload.language,
              temperature: payload.temperature,
              topK: payload.topK,
            },
            false,
          );
        }

        let responseText: string;
        if (payload.responseConstraint) {
          const sanitizedConstraint = this.sanitizeResponseConstraint(payload.responseConstraint);
          try {
            responseText = await this.activeSession.prompt(payload.prompt, {
              responseConstraint: sanitizedConstraint,
              omitResponseConstraintInput: payload.omitResponseConstraintInput ?? true,
            });
          } catch {
            responseText = await this.activeSession.prompt(payload.prompt);
          }
        } else {
          responseText = await this.activeSession.prompt(payload.prompt);
        }

        const inferredRes = {
          text: responseText,
          requestId: payload.requestId,
        };

        await writeSignal('prompt-api.inferred', inferredRes);
        this.pulse(SignalType.INFERRED, inferredRes);
      } catch (err: any) {
        const errRes = {
          operation: 'infer',
          message: err?.message ?? 'Error ejecutando inferencia en Prompt API',
          code: 'INFER_FAILED',
          requestId: payload.requestId,
        };
        await writeSignal('prompt-api.error', errRes);
        this.pulse(SignalType.ERROR, errRes);
      }
    });
  }

  private async executePromptAppend(payload: PromptApiAppendPayload): Promise<void> {
    return this.queueSessionOp(async () => {
      try {
        if (!this.activeSession) {
          console.warn('[OffscreenPromptApi] 🔄 Sesión no activa detectada en append. Recreando sesión automáticamente...');
          await this.createSessionInternal({}, false);
        }

        console.log('[OffscreenPromptApi] ➕ session.append con contenido:', payload.content);
        if (typeof this.activeSession?.append === 'function') {
          try {
            await this.activeSession.append([{ role: payload.role ?? 'user', content: payload.content }]);
          } catch {
            await this.activeSession.append({ role: payload.role ?? 'user', content: payload.content });
          }
        }
      } catch (err: any) {
        console.warn('[OffscreenPromptApi] Error ejecutando append en session:', err);
        this.activeSession = null;
        this.pulse(SignalType.ERROR, {
          operation: 'append',
          message: err?.message ?? 'Fallo en append de session',
          code: 'SESSION_APPEND_FAILED',
        });
      }
    });
  }

  private async executePromptStream(payload: PromptApiStreamPayload): Promise<void> {
    return this.queueSessionOp(async () => {
      let abortController: AbortController | null = null;
      let resolveStreamDone!: () => void;

      try {
        const targetLang = this.resolveLanguage(payload.language ?? this.activeSessionLanguage);
        const incomingSignature = this.computeInitialPromptsSignature(payload.initialPrompts);
        const hasMatchingInstruction =
          (!payload.systemInstruction || this.activeSystemInstruction === payload.systemInstruction) &&
          (!payload.initialPrompts || this.activeInitialPromptsSignature === incomingSignature) &&
          this.activeSessionLanguage === targetLang;

        if (!this.activeSession || !hasMatchingInstruction) {
          console.log('[OffscreenPromptApi] 🔄 Inicializando/sincronizando sesión de LanguageModel con directivas cognitivas estructuradas...');
          await this.createSessionInternal(
            {
              systemInstruction: payload.systemInstruction ?? this.activeSystemInstruction,
              initialPrompts: payload.initialPrompts,
              language: targetLang,
              temperature: payload.temperature,
              topK: payload.topK,
            },
            false,
          );
        }

        if (this.activeAbortController) {
          try {
            this.activeAbortController.abort();
          } catch {
            // Ignorar
          }
          this.activeAbortController = null;
        }
        if (this.activeStreamDoneResolver) {
          this.activeStreamDoneResolver();
          this.activeStreamDoneResolver = null;
        }

        abortController = new AbortController();
        this.activeAbortController = abortController;

        console.log('[OffscreenPromptApi] 🚀 Obteniendo stream desde LanguageModel con prompt:', payload.prompt);

        const openStream = (useConstraint: boolean): ReadableStream<string> => {
          if (useConstraint && payload.responseConstraint) {
            const sanitizedConstraint = this.sanitizeResponseConstraint(payload.responseConstraint);
            return this.activeSession.promptStreaming(payload.prompt, {
              signal: abortController!.signal,
              responseConstraint: sanitizedConstraint,
            });
          }
          return this.activeSession.promptStreaming(payload.prompt, {
            signal: abortController!.signal,
          });
        };

        let usedConstraint = Boolean(payload.responseConstraint);
        let rawStream: ReadableStream<string>;
        try {
          rawStream = openStream(usedConstraint);
        } catch (constraintErr) {
          console.warn(
            '[OffscreenPromptApi] ⚠️ responseConstraint rechazado síncronamente; usando fallback limpio:',
            constraintErr,
          );
          usedConstraint = false;
          rawStream = openStream(false);
        }

        const streamFinishedPromise = new Promise<void>((resolve) => {
          resolveStreamDone = resolve;
        });
        this.activeStreamDoneResolver = resolveStreamDone;

        const timeoutId = setTimeout(() => {
          resolveStreamDone();
        }, 30000);

        const stream = new ReadableStream<string>({
          start: async (controller) => {
            let emittedAnyChunk = false;
            const pumpReader = async (source: ReadableStream<string>): Promise<void> => {
              const reader = source.getReader();
              try {
                while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  emittedAnyChunk = true;
                  controller.enqueue(value);
                }
              } finally {
                try {
                  reader.releaseLock();
                } catch {
                  // Ignorar
                }
              }
            };

            try {
              await pumpReader(rawStream);
              controller.close();
            } catch (readErr: any) {
              if (
                usedConstraint &&
                !emittedAnyChunk &&
                !abortController?.signal.aborted &&
                readErr?.name !== 'AbortError'
              ) {
                const errorDetail =
                  readErr instanceof Error
                    ? `${readErr.name}: ${readErr.message}`
                    : String(readErr);
                console.warn(
                  `[OffscreenPromptApi] ⚠️ responseConstraint falló en primer chunk; reintentando stream sin restricción GBNF: ${errorDetail}`,
                );
                usedConstraint = false;
                try {
                  const fallbackStream = openStream(false);
                  await pumpReader(fallbackStream);
                  controller.close();
                  return;
                } catch (fallbackErr) {
                  controller.error(fallbackErr);
                  return;
                }
              }
              if (abortController?.signal.aborted || readErr?.name === 'AbortError') {
                try {
                  controller.close();
                } catch {
                  // Ignorar
                }
                return;
              }
              controller.error(readErr);
            } finally {
              clearTimeout(timeoutId);
              resolveStreamDone();
            }
          },
          cancel: () => {
            clearTimeout(timeoutId);
            resolveStreamDone();
          },
        });

        const streamedRes: PromptApiStreamedResult = {
          stream,
          requestId: payload.requestId,
        };
        this.pulse(SignalType.STREAMED, streamedRes);

        // Mantener la cola de la sesión bloqueada hasta que el consumidor termine de leer el stream
        await streamFinishedPromise;
      } catch (err: any) {
        if (err?.name === 'AbortError' || abortController?.signal?.aborted) {
          console.log('[OffscreenPromptApi] ⏹️ Stream de Prompt API abortado intencionadamente.');
          return;
        }
        const errRes = {
          operation: 'stream',
          message: err?.message ?? 'Error durante streaming en Prompt API',
          code: 'STREAM_FAILED',
          requestId: payload.requestId,
        };
        await writeSignal('prompt-api.error', errRes);
        this.pulse(SignalType.ERROR, errRes);
      } finally {
        if (this.activeAbortController === abortController) {
          this.activeAbortController = null;
        }
        if (this.activeStreamDoneResolver === resolveStreamDone) {
          this.activeStreamDoneResolver = null;
        }
      }
    });
  }

  private destroyActiveSession(): void {
    if (this.activeSession) {
      try {
        this.activeSession.destroy?.();
      } catch {
        // Ignorar error al destruir
      }
      this.activeSession = null;
      this.activeSystemInstruction = undefined;
      this.activeInitialPromptsSignature = undefined;
      this.activeSessionLanguage = undefined;
    }
  }
}

export default OffscreenPromptApiUca;
