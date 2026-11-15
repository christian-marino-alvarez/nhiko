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
} from '@nhiko/capability-communication/pages';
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
  PromptApiAvailabilityResult,
  PromptApiSessionCreatedResult,
  PromptApiInferredResult,
  PromptApiStreamedResult,
  PromptApiErrorResult,
} from '../types.mjs';

/**
 * Prompt API UCA para Pages (Extension Pages / Popup).
 * Ejecuta directamente Chrome Built-in AI en el contexto DOM del documento
 * respetando Cero Variables de Clase, Single Return y 1 Handler = 1 Pulso.
 */
export class PagePromptApiUca extends Uca<PromptApiBody> {
  static readonly __ID__: string = `${__ID__}:page`;
  static readonly AIM: string =
    'Ejecutar LanguageModel directamente en páginas de extensión con DOM activo';

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
    ];
  }

  static override disposition: Disposition<PromptApiBody> = {
    aim: {
      description: PagePromptApiUca.AIM,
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
        description: 'Verificar disponibilidad en Page',
        handler: PagePromptApiUca.prototype.handleCheckAvailability,
      },
      {
        signal: SignalType.DOWNLOAD,
        type: DataType.DOWNLOAD_PAYLOAD,
        schema: promptApiDownloadPayloadSchema,
        description: 'Descargar o calentar el modelo en Page',
        handler: PagePromptApiUca.prototype.handleDownload,
      },
      {
        signal: SignalType.CREATE_SESSION,
        type: DataType.CREATE_SESSION_PAYLOAD,
        schema: promptApiCreateSessionPayloadSchema,
        description: 'Crear sesión de LanguageModel coordinada por LLM en Page',
        handler: PagePromptApiUca.prototype.handleCreateSession,
      },
      {
        signal: SignalType.INFER,
        type: DataType.INFER_PAYLOAD,
        schema: promptApiInferPayloadSchema,
        description: 'Inferencia puntual en Page',
        handler: PagePromptApiUca.prototype.handleInfer,
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_PAYLOAD,
        schema: promptApiStreamPayloadSchema,
        description: 'Inferencia con streaming en Page',
        handler: PagePromptApiUca.prototype.handleStream,
      },
      {
        signal: SignalType.APPEND,
        type: DataType.APPEND_PAYLOAD,
        schema: promptApiAppendPayloadSchema,
        description: 'Añadir delta o contexto a la sesión en Page',
        handler: PagePromptApiUca.prototype.handleAppend,
      },
      {
        signal: SignalType.ABORT,
        type: DataType.ABORT_PAYLOAD,
        schema: promptApiAbortPayloadSchema,
        description: 'Abortar inferencia en curso',
        handler: PagePromptApiUca.prototype.handleAbort,
      },
      {
        signal: SignalType.DESTROY,
        type: DataType.DESTROY_PAYLOAD,
        schema: promptApiDestroyPayloadSchema,
        description: 'Destruir sesión en Page',
        handler: PagePromptApiUca.prototype.handleDestroy,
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
        description: 'Confirmación de sesión creada en Page',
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
        description: 'ReadableStream de inferencia emitido',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: promptApiErrorResultSchema,
        description: 'Error reportado en Page',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Persistir en Session Storage',
      },
    ],
  };

  constructor(id: string = PagePromptApiUca.__ID__) {
    super(id);
  }

  private resolveLanguageModelApi(): any {
    const ai = (globalThis as any).ai ?? (typeof window !== 'undefined' ? (window as any).ai : undefined);
    return (globalThis as any).LanguageModel ?? ai?.languageModel;
  }

  private publishError(errRes: PromptApiErrorResult): void {
    this.updateDisposition({
      lastError: errRes,
      errorEventId: (this.body?.errorEventId ?? 0) + 1,
    });
  }

  private async handleCheckAvailability(_signal: Signal): Promise<void> {
    try {
      const lmApi = this.resolveLanguageModelApi();
      let availability: PromptApiAvailability = PromptApiAvailability.NO;

      if (lmApi?.availability) {
        const result = await lmApi.availability();
        if (result === 'readily' || result === 'available') {
          availability = PromptApiAvailability.READILY;
        } else if (result === 'after-download' || result === 'downloadable' || result === 'downloading') {
          availability = PromptApiAvailability.AFTER_DOWNLOAD;
        }
      }

      const res: PromptApiAvailabilityResult = {
        availability,
        supported: availability !== PromptApiAvailability.NO,
        timestamp: Date.now(),
      };

      this.updateDisposition({
        availability,
        lastAvailabilityResult: res,
        availabilityEventId: (this.body?.availabilityEventId ?? 0) + 1,
      });
    } catch (err: any) {
      this.publishError({
        operation: 'check-availability',
        message: err?.message ?? 'Error verificando disponibilidad en Page',
      });
    }
  }

  private async handleDownload(_signal: Signal): Promise<void> {
    try {
      const lmApi = this.resolveLanguageModelApi();
      if (!lmApi?.create) {
        throw new Error('Chrome Built-in AI LanguageModel no está disponible');
      }

      const session = await lmApi.create({
        monitor: (m: any) => {
          m.addEventListener('downloadprogress', (e: any) => {
            const loaded = Number(e.loaded ?? 0);
            const total = Number(e.total ?? 1);
            const percentage = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
            this.updateDisposition({
              downloadProgress: percentage,
              lastProgressResult: { loaded, total, percentage },
              progressEventId: (this.body?.progressEventId ?? 0) + 1,
            });
          });
        },
      });

      this.updateDisposition({
        activeSession: session,
        downloadProgress: 100,
        lastProgressResult: { loaded: 100, total: 100, percentage: 100 },
        progressEventId: (this.body?.progressEventId ?? 0) + 1,
      });
    } catch (err: any) {
      this.publishError({
        operation: 'download',
        message: err?.message ?? 'Fallo al inicializar sesión en Page',
      });
    }
  }

  private async handleCreateSession(signal: Signal): Promise<void> {
    const payload = this.extractPayload<PromptApiCreateSessionPayload>(signal.value);
    try {
      this.destroyActiveSession();
      const lmApi = this.resolveLanguageModelApi();
      if (!lmApi?.create) {
        throw new Error('Chrome Built-in AI LanguageModel no está disponible en este entorno');
      }

      const fewShotTurns = (payload?.initialPrompts ?? []).filter((m) => m.role !== 'system');
      const systemTurns = payload?.systemInstruction
        ? [{ role: 'system' as const, content: payload.systemInstruction }]
        : [];
      const combinedInitialPrompts = [...systemTurns, ...fewShotTurns];

      let session: any;
      if (combinedInitialPrompts.length > 0) {
        try {
          session = await lmApi.create({
            initialPrompts: combinedInitialPrompts,
            temperature: payload?.temperature,
            topK: payload?.topK,
          });
        } catch {
          session = await lmApi.create({
            systemPrompt: payload?.systemInstruction,
            ...(fewShotTurns.length > 0 ? { initialPrompts: fewShotTurns } : {}),
            temperature: payload?.temperature,
            topK: payload?.topK,
          });
        }
      } else {
        session = await lmApi.create({
          temperature: payload?.temperature,
          topK: payload?.topK,
        });
      }

      const sessionCreatedRes: PromptApiSessionCreatedResult = {
        created: true,
        timestamp: Date.now(),
        requestId: payload?.requestId,
      };

      this.updateDisposition({
        activeSession: session,
        systemInstruction: payload?.systemInstruction,
        sessionLanguage: payload?.language,
        lastSessionCreatedResult: sessionCreatedRes,
        sessionCreatedEventId: (this.body?.sessionCreatedEventId ?? 0) + 1,
      });
    } catch (err: any) {
      this.publishError({
        operation: 'create-session',
        message: err?.message ?? 'Fallo al crear sesión en Page',
        requestId: payload?.requestId,
      });
    }
  }

  private async handleInfer(signal: Signal): Promise<void> {
    const payload = this.extractPayload<PromptApiInferPayload>(signal.value);
    if (payload?.prompt) {
      try {
        const session = this.body?.activeSession;
        if (!session) {
          throw new Error('No hay sesión activa para inferencia. Debe crearse previamente con CREATE_SESSION.');
        }

        const text = await session.prompt(payload.prompt);
        const inferredRes: PromptApiInferredResult = {
          text,
          requestId: payload.requestId,
        };
        this.updateDisposition({
          lastInferredResult: inferredRes,
          inferredEventId: (this.body?.inferredEventId ?? 0) + 1,
        });
      } catch (err: any) {
        this.publishError({
          operation: 'infer',
          message: err?.message ?? 'Fallo en inferencia en Page',
          requestId: payload.requestId,
        });
      }
    }
  }

  private async handleStream(signal: Signal): Promise<void> {
    const payload = this.extractPayload<PromptApiStreamPayload>(signal.value);
    if (payload?.prompt) {
      try {
        const session = this.body?.activeSession;
        if (!session) {
          throw new Error('No hay sesión activa para streaming. Debe crearse previamente con CREATE_SESSION.');
        }

        if (this.body?.activeAbortController) {
          try {
            this.body.activeAbortController.abort();
          } catch {
            // Ignorar
          }
        }
        const abortController = new AbortController();
        const stream = session.promptStreaming(payload.prompt, { signal: abortController.signal });
        const streamedRes: PromptApiStreamedResult = {
          stream,
          requestId: payload.requestId,
        };

        this.updateDisposition({
          activeAbortController: abortController,
          pendingStreamedResult: streamedRes,
          streamedEventId: (this.body?.streamedEventId ?? 0) + 1,
        });
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          this.publishError({
            operation: 'stream',
            message: err?.message ?? 'Fallo en streaming en Page',
            requestId: payload.requestId,
          });
        }
      }
    }
  }

  private async handleAppend(signal: Signal): Promise<void> {
    const payload = this.extractPayload<PromptApiAppendPayload>(signal.value);
    if (payload?.content) {
      try {
        const session = this.body?.activeSession;
        if (!session) {
          throw new Error('No hay sesión activa para append. Debe crearse previamente con CREATE_SESSION.');
        }
        if (typeof session.append === 'function') {
          try {
            await session.append([{ role: payload.role ?? 'user', content: payload.content }]);
          } catch {
            await session.append({ role: payload.role ?? 'user', content: payload.content });
          }
        }
      } catch (err: any) {
        console.warn('[PagePromptApi] Error en append:', err);
      }
    }
  }

  private handleAbort(_signal: Signal): void {
    if (this.body?.activeAbortController) {
      try {
        this.body.activeAbortController.abort();
      } catch {
        // Ignorar
      }
      this.updateDisposition({ activeAbortController: null });
    }
  }

  private destroyActiveSession(): void {
    const session = this.body?.activeSession;
    if (session) {
      try {
        session.destroy?.();
      } catch {
        // ignore
      }
      this.updateDisposition({
        activeSession: null,
        activeAbortController: null,
        systemInstruction: undefined,
        sessionLanguage: undefined,
      });
    }
  }

  private handleDestroy(_signal: Signal): void {
    this.destroyActiveSession();
  }

  // --- Encadenamiento Causal Reactivo (1 Decorador = 1 Pulso) ---

  @onDispositionChanged<number>('availabilityEventId')
  private onAvailabilityEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastAvailabilityResult) {
      this.pulse(SignalType.AVAILABILITY, this.body.lastAvailabilityResult);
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

  @onDispositionChanged<number>('inferredEventId')
  private onInferredEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastInferredResult) {
      this.pulse(SignalType.INFERRED, this.body.lastInferredResult);
    }
  }

  @onDispositionChanged<number>('streamedEventId')
  private onStreamedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingStreamedResult) {
      this.pulse(SignalType.STREAMED, this.body.pendingStreamedResult);
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastError) {
      this.pulse(SignalType.ERROR, this.body.lastError);
    }
  }
}

export default PagePromptApiUca;
