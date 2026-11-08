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
  private unsubscribeListeners: Array<() => void> = [];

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
        signal: SignalType.INFERRED,
        type: DataType.INFERRED_RESULT,
        schema: promptApiInferredResultSchema,
        description: 'Texto inferido completado',
      },
      {
        signal: SignalType.STREAM_CHUNK,
        type: DataType.STREAM_CHUNK_RESULT,
        schema: promptApiStreamChunkResultSchema,
        description: 'Delta de stream',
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

    const unsubDestroy = Communication.addSignalListener(
      'prompt-api.request.destroy',
      () => {
        this.destroyActiveSession();
      },
    );

    this.unsubscribeListeners.push(
      unsubAvailability,
      unsubDownload,
      unsubInfer,
      unsubStream,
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

  private handleAbort(signal: Signal): void {
    // Abort controller o cancelación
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

  private async checkAndPublishAvailability(): Promise<void> {
    try {
      const lmApi = this.getLanguageModelApi();
      let availability: PromptApiAvailability = PromptApiAvailability.NO;

      const expectedOptions = {
        expectedInputs: [{ type: 'text', languages: ['es', 'en'] }],
        expectedOutputs: [{ type: 'text', languages: ['es', 'en'] }],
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

      this.activeSession = await lmApi.create({
        expectedInputs: [{ type: 'text', languages: ['es', 'en'] }],
        expectedOutputs: [{ type: 'text', languages: ['es', 'en'] }],
        monitor: (m: any) => {
          m.addEventListener('downloadprogress', async (e: any) => {
            const loaded = Number(e.loaded ?? 0);
            const total = Number(e.total ?? 1);
            const percentage = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
            const progressRes = { loaded, total, percentage };
            await writeSignal('prompt-api.progress', progressRes);
            this.pulse(SignalType.PROGRESS, progressRes);
          });
        },
      });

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

  private async executePromptInfer(payload: PromptApiInferPayload): Promise<void> {
    try {
      if (!this.activeSession) {
        const lmApi = this.getLanguageModelApi();
        if (lmApi?.create) {
          this.activeSession = await lmApi.create({
            expectedInputs: [{ type: 'text', languages: ['es', 'en'] }],
            expectedOutputs: [{ type: 'text', languages: ['es', 'en'] }],
            systemPrompt: payload.systemInstruction,
            temperature: payload.temperature,
            topK: payload.topK,
          });
        }
      }

      if (!this.activeSession) {
        throw new Error('No hay sesión activa de Prompt API para inferencia');
      }

      const responseText = await this.activeSession.prompt(payload.prompt);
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
  }

  private async executePromptStream(payload: PromptApiStreamPayload): Promise<void> {
    try {
      if (!this.activeSession) {
        const lmApi = this.getLanguageModelApi();
        if (lmApi?.create) {
          this.activeSession = await lmApi.create({
            expectedInputs: [{ type: 'text', languages: ['es', 'en'] }],
            expectedOutputs: [{ type: 'text', languages: ['es', 'en'] }],
            systemPrompt: payload.systemInstruction,
            temperature: payload.temperature,
            topK: payload.topK,
          });
        }
      }

      if (!this.activeSession) {
        throw new Error('No hay sesión activa de Prompt API para streaming');
      }

      const stream = this.activeSession.promptStreaming(payload.prompt);
      let previous = '';

      for await (const chunk of stream) {
        const currentText = String(chunk);
        const delta = currentText.startsWith(previous)
          ? currentText.slice(previous.length)
          : currentText;
        previous = currentText;

        const chunkRes = {
          chunk: delta,
          accumulated: currentText,
          done: false,
          requestId: payload.requestId,
        };

        await writeSignal('prompt-api.stream-chunk', chunkRes);
        this.pulse(SignalType.STREAM_CHUNK, chunkRes);
      }

      // Chunk final done: true
      const doneRes = {
        chunk: '',
        accumulated: previous,
        done: true,
        requestId: payload.requestId,
      };
      await writeSignal('prompt-api.stream-chunk', doneRes);
      this.pulse(SignalType.STREAM_CHUNK, doneRes);

      // También emitir inferred completado
      const inferredRes = {
        text: previous,
        requestId: payload.requestId,
      };
      await writeSignal('prompt-api.inferred', inferredRes);
      this.pulse(SignalType.INFERRED, inferredRes);
    } catch (err: any) {
      const errRes = {
        operation: 'stream',
        message: err?.message ?? 'Error durante streaming en Prompt API',
        code: 'STREAM_FAILED',
        requestId: payload.requestId,
      };
      await writeSignal('prompt-api.error', errRes);
      this.pulse(SignalType.ERROR, errRes);
    }
  }

  private destroyActiveSession(): void {
    if (this.activeSession) {
      try {
        this.activeSession.destroy?.();
      } catch {
        // Ignorar error al destruir
      }
      this.activeSession = null;
    }
  }
}

export default OffscreenPromptApiUca;
