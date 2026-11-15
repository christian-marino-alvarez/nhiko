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
} from '@nhiko/capability-communication/engine';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  __ID__,
  SignalType,
  DataType,
  PROMPT_API_BRIDGE_EVENTS,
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
 * Como UCA, cataloga Communication y orquesta peticiones y respuestas con Offscreen
 * íntegramente a través de disposition (`updateDisposition` + `@onDispositionChanged`
 * + `@onStorageChanged`), respetando Cero Variables de Clase y 1 Handler = 1 Pulso.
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
      CommunicationSignalType.CHANGED,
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
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Reaccionar a resultados de Prompt API sincronizados desde Offscreen vía Session Storage',
        handler: PromptApiUca.prototype.handleCommunicationChanged,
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
        description: 'Persistir peticiones en Session Storage',
      },
    ],
  };

  constructor(id: string = PromptApiUca.__ID__) {
    super(id);
  }

  // --- Recepción Reactiva desde Session Storage (Communication UCA) ---

  private handleCommunicationChanged(signal: Signal): void {
    this.handleStorageAvailability(signal as any);
    this.handleStorageProgress(signal as any);
    this.handleStorageSessionCreated(signal as any);
    this.handleStorageInferred(signal as any);
    this.handleStorageStreamed(signal as any);
    this.handleStorageQuota(signal as any);
    this.handleStorageError(signal as any);
  }

  @onStorageChanged<PromptApiAvailabilityResult>(SignalType.AVAILABILITY)
  private handleStorageAvailability(signal: Signal<PromptApiAvailabilityResult>): void {
    if (signal.value) {
      this.updateDisposition({
        availability: signal.value.availability,
        lastAvailabilityResult: signal.value,
        availabilityEventId: (this.body?.availabilityEventId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged<PromptApiProgressResult>(SignalType.PROGRESS)
  private handleStorageProgress(signal: Signal<PromptApiProgressResult>): void {
    if (signal.value) {
      this.updateDisposition({
        downloadProgress: signal.value.percentage,
        lastProgressResult: signal.value,
        progressEventId: (this.body?.progressEventId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged<PromptApiSessionCreatedResult>(SignalType.SESSION_CREATED)
  private handleStorageSessionCreated(signal: Signal<PromptApiSessionCreatedResult>): void {
    if (signal.value) {
      this.updateDisposition({
        lastSessionCreatedResult: signal.value,
        sessionCreatedEventId: (this.body?.sessionCreatedEventId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged<PromptApiInferredResult>(SignalType.INFERRED)
  private handleStorageInferred(signal: Signal<PromptApiInferredResult>): void {
    if (signal.value) {
      this.updateDisposition({
        lastInferredResult: signal.value,
        inferredEventId: (this.body?.inferredEventId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged<PromptApiStreamedResult>(SignalType.STREAMED)
  private handleStorageStreamed(signal: Signal<PromptApiStreamedResult>): void {
    if (signal.value) {
      this.updateDisposition({
        pendingStreamedResult: signal.value,
        streamedEventId: (this.body?.streamedEventId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged<PromptApiQuotaResult>(SignalType.QUOTA)
  private handleStorageQuota(signal: Signal<PromptApiQuotaResult>): void {
    if (signal.value) {
      this.updateDisposition({
        lastQuotaResult: signal.value,
        quotaEventId: (this.body?.quotaEventId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged<PromptApiErrorResult>(SignalType.ERROR)
  private handleStorageError(signal: Signal<PromptApiErrorResult>): void {
    if (signal.value) {
      this.updateDisposition({
        lastError: signal.value,
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    }
  }

  // --- Handlers de entrada (1 Handler = mutación única de disposition; 0 pulsos directos) ---

  private dispatchBridgeRequest(event: string, value: unknown): void {
    this.updateDisposition({
      pendingBridgeRequest: { event, value },
      bridgeRequestId: (this.body?.bridgeRequestId ?? 0) + 1,
    });
  }

  private handleCheckAvailability(_signal: Signal): void {
    this.dispatchBridgeRequest(PROMPT_API_BRIDGE_EVENTS.REQ_AVAILABILITY, {
      timestamp: Date.now(),
    });
  }

  private handleDownload(_signal: Signal): void {
    this.dispatchBridgeRequest(PROMPT_API_BRIDGE_EVENTS.REQ_DOWNLOAD, {
      timestamp: Date.now(),
    });
  }

  private handleCreateSession(signal: Signal): void {
    const payload = this.extractPayload<PromptApiCreateSessionPayload>(signal.value);
    this.dispatchBridgeRequest(PROMPT_API_BRIDGE_EVENTS.REQ_CREATE_SESSION, payload ?? {});
  }

  private handleInfer(signal: Signal): void {
    const payload = this.extractPayload<PromptApiInferPayload>(signal.value);
    this.dispatchBridgeRequest(PROMPT_API_BRIDGE_EVENTS.REQ_INFER, payload ?? {});
  }

  private handleStream(signal: Signal): void {
    const payload = this.extractPayload<PromptApiStreamPayload>(signal.value);
    this.dispatchBridgeRequest(PROMPT_API_BRIDGE_EVENTS.REQ_STREAM, payload ?? {});
  }

  private handleAppend(signal: Signal): void {
    const payload = this.extractPayload<PromptApiAppendPayload>(signal.value);
    this.dispatchBridgeRequest(PROMPT_API_BRIDGE_EVENTS.REQ_APPEND, payload ?? {});
  }

  private handleAbort(_signal: Signal): void {
    this.dispatchBridgeRequest(PROMPT_API_BRIDGE_EVENTS.REQ_ABORT, {
      timestamp: Date.now(),
    });
  }

  private handleDestroy(_signal: Signal): void {
    this.dispatchBridgeRequest(PROMPT_API_BRIDGE_EVENTS.REQ_DESTROY, {
      timestamp: Date.now(),
    });
  }

  // --- Encadenamiento Causal Reactivo (1 Decorador = 1 Pulso) ---

  @onDispositionChanged<number>('bridgeRequestId')
  private onBridgeRequestIdChanged(requestId?: number): void {
    if (requestId && this.body?.pendingBridgeRequest) {
      this.pulse(CommunicationSignalType.SET, this.body.pendingBridgeRequest);
    }
  }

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

  @onDispositionChanged<number>('quotaEventId')
  private onQuotaEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastQuotaResult) {
      this.pulse(SignalType.QUOTA, this.body.lastQuotaResult);
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastError) {
      this.pulse(SignalType.ERROR, this.body.lastError);
    }
  }
}

export default PromptApiUca;
