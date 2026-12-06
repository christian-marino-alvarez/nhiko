import {
  Capability,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  DEFAULT_EMBEDDINGS_BODY,
  DataType,
  EMBEDDINGS_AIM,
  EMBEDDINGS_CAPABILITY_ID,
  EMBEDDINGS_WORKER_PATH,
  SignalType,
} from '../constants.mjs';
import {
  embeddingsClearPayloadSchema,
  embeddingsEmbedPayloadSchema,
  embeddingsIndexPayloadSchema,
  embeddingsPreparePayloadSchema,
  embeddingsSearchPayloadSchema,
} from '../schema.mjs';
import type {
  EmbeddingsBody,
  EmbeddingsClearedResult,
  EmbeddingsEmbeddedResult,
  EmbeddingsError,
  EmbeddingsIndexedResult,
  EmbeddingsReadyResult,
  EmbeddingsResults,
} from '../types.mjs';

interface EmbeddingsRuntime {
  worker: Worker | null;
}

const RUNTIME_MAP = new WeakMap<OffscreenEmbeddings, EmbeddingsRuntime>();

type WorkerOutputMessage =
  | { type: 'ready'; payload: EmbeddingsReadyResult }
  | { type: 'embedded'; payload: EmbeddingsEmbeddedResult }
  | { type: 'indexed'; payload: EmbeddingsIndexedResult }
  | { type: 'results'; payload: EmbeddingsResults }
  | { type: 'cleared'; payload: EmbeddingsClearedResult }
  | { type: 'error'; payload: EmbeddingsError };

export class OffscreenEmbeddings extends Capability<EmbeddingsBody> {
  public static readonly __ID__: string = EMBEDDINGS_CAPABILITY_ID;
  public static readonly AIM: string = EMBEDDINGS_AIM;

  public static override disposition: Disposition<EmbeddingsBody> = {
    aim: {
      description: EMBEDDINGS_AIM,
      body: { ...DEFAULT_EMBEDDINGS_BODY },
    },
    reactTo: [
      SignalType.PREPARE,
      SignalType.EMBED,
      SignalType.INDEX,
      SignalType.SEARCH,
      SignalType.CLEAR,
    ],
    inputs: [
      {
        signal: SignalType.PREPARE,
        type: DataType.PREPARE_PAYLOAD,
        schema: embeddingsPreparePayloadSchema,
        description: 'Lazily initialize the local embeddings Web Worker (WebGPU -> WASM -> lexical)',
        handler: OffscreenEmbeddings.prototype.handlePrepare,
      },
      {
        signal: SignalType.EMBED,
        type: DataType.EMBED_PAYLOAD,
        schema: embeddingsEmbedPayloadSchema,
        description: 'Compute an embedding vector for a query or document using the active storage strategy',
        handler: OffscreenEmbeddings.prototype.handleEmbed,
      },
      {
        signal: SignalType.INDEX,
        type: DataType.INDEX_PAYLOAD,
        schema: embeddingsIndexPayloadSchema,
        description: 'Index an analyzed page (url, title, facts) into IndexedDB with local vector embeddings',
        handler: OffscreenEmbeddings.prototype.handleIndex,
      },
      {
        signal: SignalType.SEARCH,
        type: DataType.SEARCH_PAYLOAD,
        schema: embeddingsSearchPayloadSchema,
        description: 'Search indexed pages by semantic cosine similarity (with lexical fallback)',
        handler: OffscreenEmbeddings.prototype.handleSearch,
      },
      {
        signal: SignalType.CLEAR,
        type: DataType.CLEAR_PAYLOAD,
        schema: embeddingsClearPayloadSchema,
        description: 'Clear all indexed pages from IndexedDB',
        handler: OffscreenEmbeddings.prototype.handleClear,
      },
    ],
    outputs: [
      {
        signal: SignalType.READY,
        type: DataType.READY_RESULT,
        description: 'Emitted when the embeddings worker finishes backend/model initialization',
      },
      {
        signal: SignalType.EMBEDDED,
        type: DataType.EMBEDDED_RESULT,
        description: 'Emitted with the computed vector and strategy descriptor for a query or document',
      },
      {
        signal: SignalType.INDEXED,
        type: DataType.INDEXED_RESULT,
        description: 'Emitted after a page has been persisted and embedded',
      },
      {
        signal: SignalType.RESULTS,
        type: DataType.RESULTS_PAYLOAD,
        description: 'Top-K matching pages returned for a semantic or lexical search query',
      },
      {
        signal: SignalType.CLEARED,
        type: DataType.CLEARED_RESULT,
        description: 'Confirmation that the local embeddings store has been cleared',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        description: 'Error payload emitted when worker initialization or operation fails',
      },
    ],
  };

  public constructor(id: string = OffscreenEmbeddings.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    RUNTIME_MAP.set(this, { worker: null });
  }

  private handlePrepare(signal: Signal): void {
    const parsed = embeddingsPreparePayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      this.postToWorker({ type: 'prepare' });
    } else {
      const errorPayload = this.buildError('prepare', parsed.error.message);
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private handleEmbed(signal: Signal): void {
    const parsed = embeddingsEmbedPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      this.postToWorker({ type: 'embed', payload: parsed.data });
    } else {
      const raw = signal?.value as { requestId?: string } | undefined;
      const errorPayload = this.buildError('embed', parsed.error.message, raw?.requestId);
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private handleIndex(signal: Signal): void {
    const parsed = embeddingsIndexPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      this.postToWorker({ type: 'index', payload: parsed.data });
    } else {
      const errorPayload = this.buildError('index', parsed.error.message);
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private handleSearch(signal: Signal): void {
    const parsed = embeddingsSearchPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      this.postToWorker({ type: 'search', payload: parsed.data });
    } else {
      const raw = signal?.value as { requestId?: string } | undefined;
      const errorPayload = this.buildError('search', parsed.error.message, raw?.requestId);
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private handleClear(_signal: Signal): void {
    this.postToWorker({ type: 'clear' });
  }

  private getRuntime(): EmbeddingsRuntime {
    let runtime = RUNTIME_MAP.get(this);
    if (!runtime) {
      runtime = { worker: null };
      RUNTIME_MAP.set(this, runtime);
    }
    return runtime;
  }

  private ensureWorker(): Worker | null {
    const runtime = this.getRuntime();
    if (!runtime.worker && typeof Worker !== 'undefined') {
      const workerUrl =
        typeof chrome !== 'undefined' && chrome.runtime?.getURL
          ? chrome.runtime.getURL(EMBEDDINGS_WORKER_PATH)
          : EMBEDDINGS_WORKER_PATH;
      const worker = new Worker(workerUrl, { type: 'module' });
      worker.onmessage = (event: MessageEvent<WorkerOutputMessage>) => {
        this.handleWorkerMessage(event.data);
      };
      worker.onerror = (event: ErrorEvent) => {
        const errorPayload = this.buildError('worker', event.message || 'Embeddings worker error');
        this.updateDisposition({ lastError: errorPayload });
      };
      runtime.worker = worker;
    }
    return runtime.worker;
  }

  private postToWorker(message: Record<string, unknown>): void {
    const worker = this.ensureWorker();
    if (worker) {
      worker.postMessage(message);
    } else {
      const errorPayload = this.buildError('worker', 'Web Worker API is unavailable');
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private handleWorkerMessage(message: WorkerOutputMessage | undefined): void {
    let patch: Partial<EmbeddingsBody> | null = null;
    switch (message?.type) {
      case 'ready':
        patch = {
          ready: true,
          backend: message.payload.backend,
          modelId: message.payload.modelId,
          lastReady: message.payload,
        };
        break;
      case 'embedded':
        patch = {
          backend: message.payload.strategy.backend,
          modelId: message.payload.strategy.modelId,
          lastEmbedded: message.payload,
        };
        break;
      case 'indexed':
        patch = {
          backend: message.payload.backend,
          modelId: message.payload.modelId,
          lastIndexed: message.payload,
        };
        break;
      case 'results':
        patch = {
          backend: message.payload.backend,
          modelId: message.payload.modelId,
          lastResults: message.payload,
        };
        break;
      case 'cleared':
        patch = { lastCleared: message.payload };
        break;
      case 'error':
        patch = { lastError: message.payload };
        break;
      default:
        break;
    }
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private buildError(operation: string, message: string, requestId?: string): EmbeddingsError {
    return {
      ...(requestId ? { requestId } : {}),
      operation,
      message,
      timestamp: Date.now(),
    };
  }

  @onDispositionPresent<EmbeddingsReadyResult>('lastReady')
  private onReadyPresent(payload: EmbeddingsReadyResult): void {
    this.pulse(SignalType.READY, payload);
  }

  @onDispositionPresent<EmbeddingsEmbeddedResult>('lastEmbedded')
  private onEmbeddedPresent(payload: EmbeddingsEmbeddedResult): void {
    this.pulse(SignalType.EMBEDDED, payload);
  }

  @onDispositionPresent<EmbeddingsIndexedResult>('lastIndexed')
  private onIndexedPresent(payload: EmbeddingsIndexedResult): void {
    this.pulse(SignalType.INDEXED, payload);
  }

  @onDispositionPresent<EmbeddingsResults>('lastResults')
  private onResultsPresent(payload: EmbeddingsResults): void {
    this.pulse(SignalType.RESULTS, payload);
  }

  @onDispositionPresent<EmbeddingsClearedResult>('lastCleared')
  private onClearedPresent(payload: EmbeddingsClearedResult): void {
    this.pulse(SignalType.CLEARED, payload);
  }

  @onDispositionPresent<EmbeddingsError>('lastError')
  private onErrorPresent(payload: EmbeddingsError): void {
    this.pulse(SignalType.ERROR, payload);
  }
}

export default OffscreenEmbeddings;
