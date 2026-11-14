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
} from '@nhiko/capability-communication/engine';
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
 * Prompt API UCA para Pages (Extension Pages / Popup).
 * Ejecuta directamente Chrome Built-in AI en el contexto DOM del documento.
 */
export class PagePromptApiUca extends Uca<PromptApiBody> {
  static readonly __ID__: string = `${__ID__}:page`;
  static readonly AIM: string =
    'Ejecutar LanguageModel directamente en páginas de extensión con DOM activo';

  private activeSession: any = null;

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
    ];
  }

  static override disposition: Disposition<PromptApiBody> = {
    aim: {
      description: PagePromptApiUca.AIM,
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

  private async handleCheckAvailability(signal: Signal): Promise<void> {
    try {
      const ai = (globalThis as any).ai ?? (typeof window !== 'undefined' ? (window as any).ai : undefined);
      let availability: PromptApiAvailability = PromptApiAvailability.NO;

      if (ai?.languageModel?.availability) {
        const result = await ai.languageModel.availability();
        if (result === 'readily') availability = PromptApiAvailability.READILY;
        else if (result === 'after-download') availability = PromptApiAvailability.AFTER_DOWNLOAD;
      }

      this.pulse(SignalType.AVAILABILITY, {
        availability,
        supported: availability !== PromptApiAvailability.NO,
        timestamp: Date.now(),
      });
    } catch (err: any) {
      this.pulse(SignalType.ERROR, {
        operation: 'check-availability',
        message: err?.message ?? 'Error verificando disponibilidad en Page',
      });
    }
  }

  private async handleDownload(signal: Signal): Promise<void> {
    try {
      const ai = (globalThis as any).ai ?? (typeof window !== 'undefined' ? (window as any).ai : undefined);
      if (!ai?.languageModel?.create) {
        throw new Error('Chrome Built-in AI LanguageModel no está disponible');
      }

      this.activeSession = await ai.languageModel.create({
        monitor: (m: any) => {
          m.addEventListener('downloadprogress', (e: any) => {
            const loaded = Number(e.loaded ?? 0);
            const total = Number(e.total ?? 1);
            const percentage = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
            this.pulse(SignalType.PROGRESS, { loaded, total, percentage });
          });
        },
      });

      this.pulse(SignalType.PROGRESS, { loaded: 100, total: 100, percentage: 100 });
    } catch (err: any) {
      this.pulse(SignalType.ERROR, {
        operation: 'download',
        message: err?.message ?? 'Fallo al inicializar sesión en Page',
      });
    }
  }

  private async handleCreateSession(signal: Signal): Promise<void> {
    const payload = this.extractPayload<PromptApiCreateSessionPayload>(signal.value);
    try {
      this.destroyActiveSession();
      const lmApi =
        (globalThis as any).LanguageModel ??
        ((globalThis as any).ai ?? (typeof window !== 'undefined' ? (window as any).ai : undefined))?.languageModel;
      if (!lmApi?.create) {
        throw new Error('Chrome Built-in AI LanguageModel no está disponible en este entorno');
      }

      const fewShotTurns = (payload?.initialPrompts ?? []).filter((m) => m.role !== 'system');
      try {
        this.activeSession = await lmApi.create({
          systemPrompt: payload?.systemInstruction,
          ...(fewShotTurns.length > 0 ? { initialPrompts: fewShotTurns } : {}),
          temperature: payload?.temperature,
          topK: payload?.topK,
        });
      } catch {
        this.activeSession = await lmApi.create({
          systemPrompt: payload?.systemInstruction,
          temperature: payload?.temperature,
          topK: payload?.topK,
        });
      }

      this.updateDisposition({ activeSession: true });
      this.emitPageSessionCreated(payload?.requestId);
    } catch (err: any) {
      this.emitPageCreateSessionError(err, payload?.requestId);
    }
  }

  private emitPageSessionCreated(requestId?: string): void {
    this.pulse(SignalType.SESSION_CREATED, {
      created: true,
      timestamp: Date.now(),
      requestId,
    });
  }

  private emitPageCreateSessionError(err: any, requestId?: string): void {
    this.pulse(SignalType.ERROR, {
      operation: 'create-session',
      message: err?.message ?? 'Fallo al crear sesión en Page',
      requestId,
    });
  }

  private async handleInfer(signal: Signal): Promise<void> {
    const payload = this.extractPayload<PromptApiInferPayload>(signal.value);
    if (!payload?.prompt) return;

    try {
      if (!this.activeSession) {
        throw new Error('No hay sesión activa para inferencia. Debe crearse previamente con CREATE_SESSION.');
      }

      const text = await this.activeSession.prompt(payload.prompt);
      this.pulse(SignalType.INFERRED, { text, requestId: payload.requestId });
    } catch (err: any) {
      this.pulse(SignalType.ERROR, {
        operation: 'infer',
        message: err?.message ?? 'Fallo en inferencia en Page',
        requestId: payload.requestId,
      });
    }
  }

  private async handleStream(signal: Signal): Promise<void> {
    const payload = this.extractPayload<PromptApiStreamPayload>(signal.value);
    if (!payload?.prompt) return;

    try {
      if (!this.activeSession) {
        throw new Error('No hay sesión activa para streaming. Debe crearse previamente con CREATE_SESSION.');
      }

      const stream = this.activeSession.promptStreaming(payload.prompt);
      this.pulse(SignalType.STREAMED, {
        stream,
        requestId: payload.requestId,
      });
    } catch (err: any) {
      this.pulse(SignalType.ERROR, {
        operation: 'stream',
        message: err?.message ?? 'Fallo en streaming en Page',
        requestId: payload.requestId,
      });
    }
  }

  private async handleAppend(signal: Signal): Promise<void> {
    const payload = this.extractPayload<PromptApiAppendPayload>(signal.value);
    if (!payload?.content) return;
    try {
      if (!this.activeSession) {
        throw new Error('No hay sesión activa para append. Debe crearse previamente con CREATE_SESSION.');
      }
      if (typeof this.activeSession.append === 'function') {
        try {
          await this.activeSession.append([{ role: payload.role ?? 'user', content: payload.content }]);
        } catch {
          await this.activeSession.append({ role: payload.role ?? 'user', content: payload.content });
        }
      }
    } catch (err: any) {
      console.warn('[PagePromptApi] Error en append:', err);
    }
  }

  private handleAbort(signal: Signal): void {
    // Abort logic
  }

  private destroyActiveSession(): void {
    if (this.activeSession) {
      try {
        this.activeSession.destroy?.();
      } catch {
        // ignore
      }
      this.activeSession = null;
    }
  }

  private handleDestroy(signal: Signal): void {
    this.destroyActiveSession();
  }
}

export default PagePromptApiUca;
