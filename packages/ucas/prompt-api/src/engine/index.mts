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
  PromptApiAvailabilityResult,
  PromptApiProgressResult,
  PromptApiSessionCreatedResult,
  PromptApiInferredResult,
  PromptApiStreamedResult,
  PromptApiQuotaResult,
  PromptApiErrorResult,
} from '../types.mjs';

/**
 * Prompt API UCA para Engine (Service Worker).
 * Como UCA, cataloga Communication y orquesta peticiones hacia el documento Offscreen
 * de forma reactiva y desacoplada respetando la invariante 1 Handler = 1 Pulso.
 */
export class PromptApiUca extends Uca<PromptApiBody> {
  static readonly __ID__: string = __ID__;
  static readonly AIM: string =
    'Orquestar peticiones a Chrome Built-in AI LanguageModel desde Service Worker hacia Offscreen';

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
    ];
  }

  static override disposition: Disposition<PromptApiBody> = {
    aim: {
      description: PromptApiUca.AIM,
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
        description: 'Verificar disponibilidad de Prompt API vía Offscreen',
        handler: PromptApiUca.prototype.handleCheckAvailability,
      },
      {
        signal: SignalType.DOWNLOAD,
        type: DataType.DOWNLOAD_PAYLOAD,
        schema: promptApiDownloadPayloadSchema,
        description: 'Solicitar descarga/warmup del modelo a Offscreen',
        handler: PromptApiUca.prototype.handleDownload,
      },
      {
        signal: SignalType.CREATE_SESSION,
        type: DataType.CREATE_SESSION_PAYLOAD,
        schema: promptApiCreateSessionPayloadSchema,
        description: 'Despachar creación explícita de sesión de LanguageModel a Offscreen',
        handler: PromptApiUca.prototype.handleCreateSession,
      },
      {
        signal: SignalType.INFER,
        type: DataType.INFER_PAYLOAD,
        schema: promptApiInferPayloadSchema,
        description: 'Despachar inferencia puntual a Offscreen',
        handler: PromptApiUca.prototype.handleInfer,
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_PAYLOAD,
        schema: promptApiStreamPayloadSchema,
        description: 'Despachar inferencia con streaming a Offscreen',
        handler: PromptApiUca.prototype.handleStream,
      },
      {
        signal: SignalType.APPEND,
        type: DataType.APPEND_PAYLOAD,
        schema: promptApiAppendPayloadSchema,
        description: 'Añadir delta o contexto a la sesión de LanguageModel vía Offscreen',
        handler: PromptApiUca.prototype.handleAppend,
      },
      {
        signal: SignalType.ABORT,
        type: DataType.ABORT_PAYLOAD,
        schema: promptApiAbortPayloadSchema,
        description: 'Abortar inferencia en curso',
        handler: PromptApiUca.prototype.handleAbort,
      },
      {
        signal: SignalType.DESTROY,
        type: DataType.DESTROY_PAYLOAD,
        schema: promptApiDestroyPayloadSchema,
        description: 'Destruir sesión en Offscreen',
        handler: PromptApiUca.prototype.handleDestroy,
      },
    ],
    outputs: [
      {
        signal: SignalType.AVAILABILITY,
        type: DataType.AVAILABILITY_RESULT,
        schema: promptApiAvailabilityResultSchema,
        description: 'Resultado de disponibilidad reportado por Offscreen',
      },
      {
        signal: SignalType.PROGRESS,
        type: DataType.PROGRESS_RESULT,
        schema: promptApiProgressResultSchema,
        description: 'Progreso de descarga reportado por Offscreen',
      },
      {
        signal: SignalType.SESSION_CREATED,
        type: DataType.SESSION_CREATED_RESULT,
        schema: promptApiSessionCreatedResultSchema,
        description: 'Confirmación de sesión creada en Offscreen',
      },
      {
        signal: SignalType.INFERRED,
        type: DataType.INFERRED_RESULT,
        schema: promptApiInferredResultSchema,
        description: 'Texto inferido completado desde Offscreen',
      },
      {
        signal: SignalType.STREAMED,
        type: DataType.STREAMED_RESULT,
        schema: promptApiStreamedResultSchema,
        description: 'ReadableStream emitido desde Offscreen',
      },
      {
        signal: SignalType.QUOTA,
        type: DataType.QUOTA_RESULT,
        schema: promptApiQuotaResultSchema,
        description: 'Estado de cuota de contexto de LanguageModel reportado por Offscreen',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: promptApiErrorResultSchema,
        description: 'Error reportado por Prompt API',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Persistir en Session Storage',
      },
    ],
  };

  constructor(id: string = PromptApiUca.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    super.onInnervated();
    this.setupResponseListeners();
  }

  private setupResponseListeners(): void {
    Communication.addSignalListener<PromptApiAvailabilityResult>(
      'prompt-api.availability',
      (res) => {
        this.pulse(SignalType.AVAILABILITY, res);
      },
    );

    Communication.addSignalListener<PromptApiProgressResult>(
      'prompt-api.progress',
      (res) => {
        this.pulse(SignalType.PROGRESS, res);
      },
    );

    Communication.addSignalListener<PromptApiSessionCreatedResult>(
      'prompt-api.session-created',
      (res) => {
        this.pulse(SignalType.SESSION_CREATED, res);
      },
    );

    Communication.addSignalListener<PromptApiInferredResult>(
      'prompt-api.inferred',
      (res) => {
        this.pulse(SignalType.INFERRED, res);
      },
    );

    Communication.addSignalListener<PromptApiStreamedResult>(
      'prompt-api.streamed',
      (res) => {
        this.pulse(SignalType.STREAMED, res);
      },
    );

    Communication.addSignalListener<PromptApiQuotaResult>(
      'prompt-api.quota',
      (res) => {
        this.pulse(SignalType.QUOTA, res);
      },
    );

    Communication.addSignalListener<PromptApiErrorResult>(
      'prompt-api.error',
      (res) => {
        this.pulse(SignalType.ERROR, res);
      },
    );
  }

  // --- Handlers de entrada (1 Handler = 1 Acción / Pulso) ---

  private handleCheckAvailability(signal: Signal): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'prompt-api.request.check-availability',
      value: { timestamp: Date.now() },
    });
  }

  private handleDownload(signal: Signal): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'prompt-api.request.download',
      value: { timestamp: Date.now() },
    });
  }

  private handleCreateSession(signal: Signal): void {
    const payload = this.extractPayload<PromptApiCreateSessionPayload>(signal.value);
    this.pulse(CommunicationSignalType.SET, {
      event: 'prompt-api.request.create-session',
      value: payload ?? {},
    });
  }

  private handleInfer(signal: Signal): void {
    const payload = this.extractPayload<PromptApiInferPayload>(signal.value);
    this.pulse(CommunicationSignalType.SET, {
      event: 'prompt-api.request.infer',
      value: payload ?? {},
    });
  }

  private handleStream(signal: Signal): void {
    const payload = this.extractPayload<PromptApiStreamPayload>(signal.value);
    this.pulse(CommunicationSignalType.SET, {
      event: 'prompt-api.request.stream',
      value: payload ?? {},
    });
  }

  private handleAppend(signal: Signal): void {
    const payload = this.extractPayload<PromptApiAppendPayload>(signal.value);
    this.pulse(CommunicationSignalType.SET, {
      event: 'prompt-api.request.append',
      value: payload ?? {},
    });
  }

  private handleAbort(signal: Signal): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'prompt-api.request.abort',
      value: { timestamp: Date.now() },
    });
  }

  private handleDestroy(signal: Signal): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'prompt-api.request.destroy',
      value: { timestamp: Date.now() },
    });
  }
}

export default PromptApiUca;
