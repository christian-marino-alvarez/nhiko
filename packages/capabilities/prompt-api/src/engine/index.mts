import {
  Capability,
  onDispositionChanged,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/engine';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  __ID__,
  SignalType,
  DataType,
  PROMPT_API_BRIDGE_EVENTS,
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
 * Prompt API Capability for Engine (Service Worker).
 * Routes requests and responses with Offscreen exclusively through disposition
 * (`updateDisposition` + `@onDispositionPresent`/`@onDispositionChanged` + `@onStorageChanged`),
 * enforcing zero instance fields and `1 Handler = 1 Pulso`.
 */
export class EnginePromptApi extends Capability<PromptApiBody> {
  static readonly __ID__: string = __ID__;
  static readonly AIM: string =
    'Execute Chrome Built-in AI LanguageModel requests from Service Worker via Offscreen bridge';

  static override disposition: Disposition<PromptApiBody> = {
    aim: {
      description: EnginePromptApi.AIM,
      body: {} as PromptApiBody,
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
        description: 'Check Prompt API availability via Offscreen',
        handler: EnginePromptApi.prototype.handleCheckAvailability,
      },
      {
        signal: SignalType.DOWNLOAD,
        type: DataType.DOWNLOAD_PAYLOAD,
        schema: promptApiDownloadPayloadSchema,
        description: 'Request model download/warmup from Offscreen',
        handler: EnginePromptApi.prototype.handleDownload,
      },
      {
        signal: SignalType.CREATE_SESSION,
        type: DataType.CREATE_SESSION_PAYLOAD,
        schema: promptApiCreateSessionPayloadSchema,
        description: 'Dispatch explicit LanguageModel session creation to Offscreen',
        handler: EnginePromptApi.prototype.handleCreateSession,
      },
      {
        signal: SignalType.INFER,
        type: DataType.INFER_PAYLOAD,
        schema: promptApiInferPayloadSchema,
        description: 'Dispatch one-shot inference to Offscreen',
        handler: EnginePromptApi.prototype.handleInfer,
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_PAYLOAD,
        schema: promptApiStreamPayloadSchema,
        description: 'Dispatch streaming inference to Offscreen',
        handler: EnginePromptApi.prototype.handleStream,
      },
      {
        signal: SignalType.APPEND,
        type: DataType.APPEND_PAYLOAD,
        schema: promptApiAppendPayloadSchema,
        description: 'Append context delta to LanguageModel session via Offscreen',
        handler: EnginePromptApi.prototype.handleAppend,
      },
      {
        signal: SignalType.ABORT,
        type: DataType.ABORT_PAYLOAD,
        schema: promptApiAbortPayloadSchema,
        description: 'Abort active inference',
        handler: EnginePromptApi.prototype.handleAbort,
      },
      {
        signal: SignalType.DESTROY,
        type: DataType.DESTROY_PAYLOAD,
        schema: promptApiDestroyPayloadSchema,
        description: 'Destroy active session in Offscreen',
        handler: EnginePromptApi.prototype.handleDestroy,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'React to Prompt API results synced from Offscreen via Session Storage',
        handler: EnginePromptApi.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      {
        signal: SignalType.AVAILABILITY,
        type: DataType.AVAILABILITY_RESULT,
        schema: promptApiAvailabilityResultSchema,
        description: 'Availability result reported by Offscreen',
      },
      {
        signal: SignalType.PROGRESS,
        type: DataType.PROGRESS_RESULT,
        schema: promptApiProgressResultSchema,
        description: 'Download progress reported by Offscreen',
      },
      {
        signal: SignalType.SESSION_CREATED,
        type: DataType.SESSION_CREATED_RESULT,
        schema: promptApiSessionCreatedResultSchema,
        description: 'Session creation confirmation from Offscreen',
      },
      {
        signal: SignalType.INFERRED,
        type: DataType.INFERRED_RESULT,
        schema: promptApiInferredResultSchema,
        description: 'Completed inferred text from Offscreen',
      },
      {
        signal: SignalType.STREAMED,
        type: DataType.STREAMED_RESULT,
        schema: promptApiStreamedResultSchema,
        description: 'ReadableStream emitted from Offscreen',
      },
      {
        signal: SignalType.QUOTA,
        type: DataType.QUOTA_RESULT,
        schema: promptApiQuotaResultSchema,
        description: 'LanguageModel context quota status reported by Offscreen',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: promptApiErrorResultSchema,
        description: 'Error reported by Prompt API',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Persist requests in Session Storage',
      },
    ],
  };

  public constructor(id: string = EnginePromptApi.__ID__) {
    super(id);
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

  private handleCommunicationChanged(signal: Signal): void {
    this.handleStorageAvailability(signal as any);
    this.handleStorageProgress(signal as any);
    this.handleStorageSessionCreated(signal as any);
    this.handleStorageInferred(signal as any);
    this.handleStorageStreamed(signal as any);
    this.handleStorageQuota(signal as any);
    this.handleStorageError(signal as any);
  }

  private buildClearedOutputSlotsPatch(): Partial<PromptApiBody> {
    return {
      pendingAvailabilityResult: null,
      pendingProgressResult: null,
      pendingSessionCreatedResult: null,
      pendingInferredResult: null,
      pendingQuotaResult: null,
      pendingStreamedResult: null,
      pendingErrorResult: null,
      pendingBridgeRequest: null,
    };
  }

  private dispatchBridgeRequest(event: string, value: unknown): void {
    const cleared = this.buildClearedOutputSlotsPatch();
    this.updateDisposition({
      ...cleared,
      pendingBridgeRequest: { event, value },
      bridgeRequestId: (this.body?.bridgeRequestId ?? 0) + 1,
    });
  }

  @onStorageChanged<PromptApiAvailabilityResult>(SignalType.AVAILABILITY)
  private handleStorageAvailability(signal: Signal<PromptApiAvailabilityResult>): void {
    if (signal.value) {
      const cleared = this.buildClearedOutputSlotsPatch();
      this.updateDisposition({
        ...cleared,
        availability: signal.value.availability,
        pendingAvailabilityResult: {
          ...signal.value,
          timestamp: signal.value.timestamp ?? Date.now(),
        },
      });
    }
  }

  @onStorageChanged<PromptApiProgressResult>(SignalType.PROGRESS)
  private handleStorageProgress(signal: Signal<PromptApiProgressResult>): void {
    if (signal.value) {
      const cleared = this.buildClearedOutputSlotsPatch();
      this.updateDisposition({
        ...cleared,
        downloadProgress: signal.value.percentage,
        pendingProgressResult: {
          ...signal.value,
          timestamp: signal.value.timestamp ?? Date.now(),
        },
      });
    }
  }

  @onStorageChanged<PromptApiSessionCreatedResult>(SignalType.SESSION_CREATED)
  private handleStorageSessionCreated(signal: Signal<PromptApiSessionCreatedResult>): void {
    if (signal.value) {
      const cleared = this.buildClearedOutputSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingSessionCreatedResult: {
          ...signal.value,
          timestamp: signal.value.timestamp ?? Date.now(),
        },
      });
    }
  }

  @onStorageChanged<PromptApiInferredResult>(SignalType.INFERRED)
  private handleStorageInferred(signal: Signal<PromptApiInferredResult>): void {
    if (signal.value) {
      const cleared = this.buildClearedOutputSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingInferredResult: {
          ...signal.value,
          timestamp: signal.value.timestamp ?? Date.now(),
        },
      });
    }
  }

  @onStorageChanged<PromptApiStreamedResult>(SignalType.STREAMED)
  private handleStorageStreamed(signal: Signal<PromptApiStreamedResult>): void {
    if (signal.value) {
      const cleared = this.buildClearedOutputSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingStreamedResult: {
          ...signal.value,
          timestamp: signal.value.timestamp ?? Date.now(),
        },
      });
    }
  }

  @onStorageChanged<PromptApiQuotaResult>(SignalType.QUOTA)
  private handleStorageQuota(signal: Signal<PromptApiQuotaResult>): void {
    if (signal.value) {
      const cleared = this.buildClearedOutputSlotsPatch();
      const quotaResult: PromptApiQuotaResult = {
        ...signal.value,
        timestamp: signal.value.timestamp ?? Date.now(),
      };
      this.updateDisposition({
        ...cleared,
        lastQuotaResult: quotaResult,
        pendingQuotaResult: quotaResult,
      });
    }
  }

  @onStorageChanged<PromptApiErrorResult>(SignalType.ERROR)
  private handleStorageError(signal: Signal<PromptApiErrorResult>): void {
    if (signal.value) {
      const cleared = this.buildClearedOutputSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingErrorResult: {
          ...signal.value,
          timestamp: signal.value.timestamp ?? Date.now(),
        },
      });
    }
  }

  @onDispositionChanged<number>('bridgeRequestId')
  private onBridgeRequestIdChanged(requestId?: number): void {
    if (requestId && this.body?.pendingBridgeRequest) {
      this.pulse(CommunicationSignalType.SET, this.body.pendingBridgeRequest);
    }
  }

  @onDispositionPresent<PromptApiAvailabilityResult | null>('pendingAvailabilityResult')
  private onPendingAvailabilityResultPresent(result?: PromptApiAvailabilityResult | null): void {
    if (result) {
      this.pulse(SignalType.AVAILABILITY, result);
    }
  }

  @onDispositionPresent<PromptApiProgressResult | null>('pendingProgressResult')
  private onPendingProgressResultPresent(result?: PromptApiProgressResult | null): void {
    if (result) {
      this.pulse(SignalType.PROGRESS, result);
    }
  }

  @onDispositionPresent<PromptApiSessionCreatedResult | null>('pendingSessionCreatedResult')
  private onPendingSessionCreatedResultPresent(result?: PromptApiSessionCreatedResult | null): void {
    if (result) {
      this.pulse(SignalType.SESSION_CREATED, result);
    }
  }

  @onDispositionPresent<PromptApiInferredResult | null>('pendingInferredResult')
  private onPendingInferredResultPresent(result?: PromptApiInferredResult | null): void {
    if (result) {
      this.pulse(SignalType.INFERRED, result);
    }
  }

  @onDispositionPresent<PromptApiStreamedResult | null>('pendingStreamedResult')
  private onPendingStreamedResultPresent(result?: PromptApiStreamedResult | null): void {
    if (result) {
      this.pulse(SignalType.STREAMED, result);
    }
  }

  @onDispositionPresent<PromptApiQuotaResult | null>('pendingQuotaResult')
  private onPendingQuotaResultPresent(result?: PromptApiQuotaResult | null): void {
    if (result) {
      this.pulse(SignalType.QUOTA, result);
    }
  }

  @onDispositionPresent<PromptApiErrorResult | null>('pendingErrorResult')
  private onPendingErrorResultPresent(result?: PromptApiErrorResult | null): void {
    if (result) {
      this.pulse(SignalType.ERROR, result);
    }
  }
}

export default EnginePromptApi;
