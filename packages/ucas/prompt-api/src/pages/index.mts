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
  promptApiInferPayloadSchema,
  promptApiStreamPayloadSchema,
  promptApiAbortPayloadSchema,
  promptApiDestroyPayloadSchema,
  promptApiAvailabilityResultSchema,
  promptApiProgressResultSchema,
  promptApiInferredResultSchema,
  promptApiStreamChunkResultSchema,
  promptApiErrorResultSchema,
} from '../schema.mjs';
import type {
  PromptApiBody,
  PromptApiInferPayload,
  PromptApiStreamPayload,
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
      SignalType.INFER,
      SignalType.STREAM,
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
        signal: SignalType.INFERRED,
        type: DataType.INFERRED_RESULT,
        schema: promptApiInferredResultSchema,
        description: 'Texto inferido completado',
      },
      {
        signal: SignalType.STREAM_CHUNK,
        type: DataType.STREAM_CHUNK_RESULT,
        schema: promptApiStreamChunkResultSchema,
        description: 'Chunk de streaming emitido',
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

  private async handleInfer(signal: Signal): Promise<void> {
    const payload = this.extractPayload<PromptApiInferPayload>(signal.value);
    if (!payload?.prompt) return;

    try {
      if (!this.activeSession) {
        const ai = (globalThis as any).ai ?? (typeof window !== 'undefined' ? (window as any).ai : undefined);
        if (ai?.languageModel?.create) {
          this.activeSession = await ai.languageModel.create({
            systemPrompt: payload.systemInstruction,
            temperature: payload.temperature,
            topK: payload.topK,
          });
        }
      }

      if (!this.activeSession) {
        throw new Error('No hay sesión activa para inferencia');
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
        const ai = (globalThis as any).ai ?? (typeof window !== 'undefined' ? (window as any).ai : undefined);
        if (ai?.languageModel?.create) {
          this.activeSession = await ai.languageModel.create({
            systemPrompt: payload.systemInstruction,
            temperature: payload.temperature,
            topK: payload.topK,
          });
        }
      }

      if (!this.activeSession) {
        throw new Error('No hay sesión activa para streaming');
      }

      const stream = this.activeSession.promptStreaming(payload.prompt);
      let previous = '';

      for await (const chunk of stream) {
        const currentText = String(chunk);
        const delta = currentText.startsWith(previous)
          ? currentText.slice(previous.length)
          : currentText;
        previous = currentText;

        this.pulse(SignalType.STREAM_CHUNK, {
          chunk: delta,
          accumulated: currentText,
          done: false,
          requestId: payload.requestId,
        });
      }

      this.pulse(SignalType.STREAM_CHUNK, {
        chunk: '',
        accumulated: previous,
        done: true,
        requestId: payload.requestId,
      });
      this.pulse(SignalType.INFERRED, {
        text: previous,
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

  private handleAbort(signal: Signal): void {
    // Abort logic
  }

  private handleDestroy(signal: Signal): void {
    if (this.activeSession) {
      try {
        this.activeSession.destroy?.();
      } catch {
        // ignore
      }
      this.activeSession = null;
    }
  }
}

export default PagePromptApiUca;
