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
    if (this.body?.activeAbortController) {
      try {
        this.body.activeAbortController.abort();
      } catch {
        // Ignorar
      }
      this.updateDisposition({ activeAbortController: null });
    }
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

    if (this.body?.activeSession && !payload.force) {
      console.log(
        '[OffscreenPromptApi] ℹ️ Sesión ya activa en LanguageModel. Reutilizando instancia existente sin recrear.',
      );
      if (emitSignals) {
        const res: PromptApiSessionCreatedResult = {
          created: true,
          timestamp: Date.now(),
          requestId: payload.requestId,
        };
        this.pulse(SignalType.SESSION_CREATED, res);
      }
    } else {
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

      let sessionInstance: any;
      if (fewShotTurns.length > 0) {
        try {
          sessionInstance = await lmApi.create({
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
            sessionInstance = await lmApi.create({
              ...baseOptions,
              initialPrompts: combinedInitialPrompts,
            });
          } catch {
            sessionInstance = await lmApi.create({
              ...baseOptions,
              systemPrompt: payload.systemInstruction,
            });
          }
        }
      } else {
        sessionInstance = await lmApi.create({
          ...baseOptions,
          systemPrompt: payload.systemInstruction,
        });
      }

      // Warmup aislado sobre un clon desechable para precalentar GPU/Metal y KV-Cache
      // sin dejar ningún turno fantasma (' ') en el historial de activeSession.
      try {
        console.log('[OffscreenPromptApi] 🔥 Calentando sesión de LanguageModel sobre clon efímero...');
        if (typeof sessionInstance.clone === 'function') {
          const warmClone = await sessionInstance.clone();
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

      this.updateDisposition({
        activeSession: sessionInstance,
        systemInstruction: payload.systemInstruction,
        initialPromptsSignature: incomingSignature,
        sessionLanguage: targetLang,
      });

      if (emitSignals) {
        const res: PromptApiSessionCreatedResult = {
          created: true,
          timestamp: Date.now(),
          requestId: payload.requestId,
        };
        this.pulse(SignalType.SESSION_CREATED, res);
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

  private renewAbortController(): AbortController {
    if (this.body?.activeAbortController) {
      try {
        this.body.activeAbortController.abort();
      } catch {
        // Ignorar
      }
    }
    const controller = new AbortController();
    this.updateDisposition({ activeAbortController: controller });
    return controller;
  }

  private cleanupAbortController(controller: AbortController | null): void {
    if (this.body?.activeAbortController === controller) {
      this.updateDisposition({ activeAbortController: null });
    }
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
    const stream = this.body!.activeSession.promptStreaming(prompt, options);
    return stream;
  }

  private async handleStreamError(
    err: any,
    requestId?: string,
    abortSignal?: AbortSignal,
  ): Promise<void> {
    if (err?.name === 'AbortError' || abortSignal?.aborted) {
      console.log('[OffscreenPromptApi] ⏹️ Stream de Prompt API abortado intencionadamente.');
    } else {
      const errRes = {
        operation: 'stream',
        message: err?.message ?? 'Error durante streaming en Prompt API',
        code: 'STREAM_FAILED',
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
      console.error('[OffscreenPromptApi] ❌ Error en session.prompt:', err?.name, err?.message, err);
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
      abortController = this.renewAbortController();

      console.log('[OffscreenPromptApi] 🚀 Despachando promptStreaming nativo con prompt:', payload.prompt);
      const options = this.resolveStreamingOptions(payload, abortController.signal);
      const stream = this.dispatchNativeStream(payload.prompt, options);

      const streamedRes: PromptApiStreamedResult = {
        stream,
        requestId: payload.requestId,
      };
      this.pulse(SignalType.STREAMED, streamedRes);
    } catch (err: any) {
      await this.handleStreamError(err, payload.requestId, abortController?.signal);
    } finally {
      this.cleanupAbortController(abortController);
    }
  }

  private destroyActiveSession(): void {
    if (this.body?.activeSession) {
      try {
        this.body.activeSession.destroy?.();
      } catch {
        // Ignorar error al destruir
      }
      this.updateDisposition({
        activeSession: null,
        systemInstruction: undefined,
        initialPromptsSignature: undefined,
        sessionLanguage: undefined,
      });
    }
  }
}

export default OffscreenPromptApiUca;
