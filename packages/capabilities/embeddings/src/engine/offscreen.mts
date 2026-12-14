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

interface OwnedRequestEntry {
  owner: OffscreenEmbeddings;
  originalRequestId: string;
}

const ACTIVE_INSTANCES = new Set<OffscreenEmbeddings>();
const REQUEST_OWNERS = new Map<string, OwnedRequestEntry>();
let sharedWorker: Worker | null = null;
let cachedReadyResult: EmbeddingsReadyResult | null = null;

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
    ACTIVE_INSTANCES.add(this);
  }

  protected override onDenervated(): void {
    ACTIVE_INSTANCES.delete(this);
    this.purgeOwnedRequests();
    this.maybeTerminateSharedWorker();
    super.onDenervated();
  }

  private purgeOwnedRequests(): void {
    for (const [wireId, entry] of REQUEST_OWNERS.entries()) {
      if (entry.owner === this) {
        REQUEST_OWNERS.delete(wireId);
      }
    }
  }

  private maybeTerminateSharedWorker(): void {
    if (ACTIVE_INSTANCES.size === 0 && sharedWorker) {
      sharedWorker.terminate();
      sharedWorker = null;
      cachedReadyResult = null;
    }
  }

  private dispatchPrepare(): void {
    if (cachedReadyResult && cachedReadyResult.backend !== 'lexical') {
      this.updateDisposition({
        ready: true,
        backend: cachedReadyResult.backend,
        modelId: cachedReadyResult.modelId,
        lastReady: cachedReadyResult,
      });
    } else {
      this.postToWorker({ type: 'prepare' });
    }
  }

  private handlePrepare(signal: Signal): void {
    const parsed = embeddingsPreparePayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      this.dispatchPrepare();
    } else {
      const errorPayload = this.buildError('prepare', parsed.error.message);
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private handleEmbed(signal: Signal): void {
    const parsed = embeddingsEmbedPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const wireId = this.registerOwnedRequest(parsed.data.requestId);
      const outgoing = wireId ? { ...parsed.data, requestId: wireId } : parsed.data;
      this.postToWorker({ type: 'embed', payload: outgoing });
    } else {
      const raw = signal?.value as { requestId?: string } | undefined;
      const errorPayload = this.buildError('embed', parsed.error.message, raw?.requestId);
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private handleIndex(signal: Signal): void {
    const parsed = embeddingsIndexPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const reqId =
        parsed.data.requestId ?? `idx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const wireId = this.registerOwnedRequest(reqId);
      const outgoing = wireId ? { ...parsed.data, requestId: wireId } : parsed.data;
      this.postToWorker({ type: 'index', payload: outgoing });
    } else {
      const raw = signal?.value as { requestId?: string } | undefined;
      const errorPayload = this.buildError('index', parsed.error.message, raw?.requestId);
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private handleSearch(signal: Signal): void {
    const parsed = embeddingsSearchPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const wireId = this.registerOwnedRequest(parsed.data.requestId);
      const outgoing = wireId ? { ...parsed.data, requestId: wireId } : parsed.data;
      this.postToWorker({ type: 'search', payload: outgoing });
    } else {
      const raw = signal?.value as { requestId?: string } | undefined;
      const errorPayload = this.buildError('search', parsed.error.message, raw?.requestId);
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private registerOwnedRequest(requestId?: string): string | undefined {
    let wireId: string | undefined;
    if (requestId) {
      wireId = `${this.id}::${requestId}`;
      REQUEST_OWNERS.set(wireId, { owner: this, originalRequestId: requestId });
    }
    return wireId;
  }

  private handleClear(_signal: Signal): void {
    this.postToWorker({ type: 'clear' });
  }

  private createSharedWorker(): Worker {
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
      for (const instance of ACTIVE_INSTANCES) {
        instance.updateDisposition({ lastError: errorPayload });
      }
    };
    return worker;
  }

  private ensureSharedWorker(): Worker | null {
    if (!sharedWorker && typeof Worker !== 'undefined') {
      sharedWorker = this.createSharedWorker();
    }
    return sharedWorker;
  }

  private postToWorker(message: Record<string, unknown>): void {
    const worker = this.ensureSharedWorker();
    if (worker) {
      worker.postMessage(message);
    } else {
      const errorPayload = this.buildError('worker', 'Web Worker API is unavailable');
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private extractWireRequestId(message: WorkerOutputMessage | undefined): string | undefined {
    let wireId: string | undefined;
    switch (message?.type) {
      case 'embedded':
      case 'indexed':
      case 'results':
      case 'error':
        wireId = message.payload.requestId;
        break;
      default:
        break;
    }
    return wireId;
  }

  private claimOwnedRequest(wireId?: string): {
    targets: OffscreenEmbeddings[];
    originalRequestId?: string;
  } {
    let targets = Array.from(ACTIVE_INSTANCES);
    let originalRequestId = wireId;
    const entry = wireId ? REQUEST_OWNERS.get(wireId) : undefined;
    if (entry && wireId) {
      REQUEST_OWNERS.delete(wireId);
      originalRequestId = entry.originalRequestId;
      targets = ACTIVE_INSTANCES.has(entry.owner) ? [entry.owner] : targets;
    }
    return { targets, originalRequestId };
  }

  private buildPatchForWorkerMessage(
    message: WorkerOutputMessage | undefined,
    restoredRequestId?: string,
  ): Partial<EmbeddingsBody> | null {
    let patch: Partial<EmbeddingsBody> | null = null;
    switch (message?.type) {
      case 'ready':
        cachedReadyResult = message.payload;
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
          lastEmbedded: {
            ...message.payload,
            ...(restoredRequestId ? { requestId: restoredRequestId } : {}),
          },
        };
        break;
      case 'indexed':
        patch = {
          backend: message.payload.backend,
          modelId: message.payload.modelId,
          lastIndexed: {
            ...message.payload,
            ...(restoredRequestId ? { requestId: restoredRequestId } : {}),
          },
        };
        break;
      case 'results':
        patch = {
          backend: message.payload.backend,
          modelId: message.payload.modelId,
          lastResults: {
            ...message.payload,
            ...(restoredRequestId ? { requestId: restoredRequestId } : {}),
          },
        };
        break;
      case 'cleared':
        patch = { lastCleared: message.payload };
        break;
      case 'error':
        patch = {
          lastError: {
            ...message.payload,
            ...(restoredRequestId ? { requestId: restoredRequestId } : {}),
          },
        };
        break;
      default:
        break;
    }
    return patch;
  }

  private handleWorkerMessage(message: WorkerOutputMessage | undefined): void {
    const wireId = this.extractWireRequestId(message);
    const { targets, originalRequestId } = this.claimOwnedRequest(wireId);
    const patch = this.buildPatchForWorkerMessage(message, originalRequestId);
    if (patch) {
      for (const target of targets) {
        target.updateDisposition(patch);
      }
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
