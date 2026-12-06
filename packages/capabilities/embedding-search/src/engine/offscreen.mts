import {
  Capability,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import type { EmbeddingsStrategy } from '@nhiko/capability-embeddings/types';
import {
  DEFAULT_EMBEDDING_SEARCH_BODY,
  DataType,
  EMBEDDING_SEARCH_AIM,
  EMBEDDING_SEARCH_CAPABILITY_ID,
  EMBEDDING_SEARCH_IDB_NAME,
  EMBEDDING_SEARCH_IDB_STORE,
  EMBEDDING_SEARCH_LEXICAL_MODEL,
  EMBEDDING_SEARCH_LEXICAL_WEIGHT,
  EMBEDDING_SEARCH_SEMANTIC_WEIGHT,
  SignalType,
} from '../constants.mjs';
import {
  embeddingSearchGetStatsPayloadSchema,
  embeddingSearchQueryPayloadSchema,
} from '../schema.mjs';
import type {
  EmbeddingSearchBody,
  EmbeddingSearchError,
  EmbeddingSearchFilters,
  EmbeddingSearchHit,
  EmbeddingSearchQueryPayload,
  EmbeddingSearchResults,
  EmbeddingSearchStats,
  StoredEmbeddingRecord,
} from '../types.mjs';

export class OffscreenEmbeddingSearch extends Capability<EmbeddingSearchBody> {
  public static readonly __ID__: string = EMBEDDING_SEARCH_CAPABILITY_ID;
  public static readonly AIM: string = EMBEDDING_SEARCH_AIM;

  public static override disposition: Disposition<EmbeddingSearchBody> = {
    aim: {
      description: EMBEDDING_SEARCH_AIM,
      body: { ...DEFAULT_EMBEDDING_SEARCH_BODY },
    },
    reactTo: [SignalType.QUERY, SignalType.GET_STATS],
    inputs: [
      {
        signal: SignalType.QUERY,
        type: DataType.QUERY_PAYLOAD,
        schema: embeddingSearchQueryPayloadSchema,
        description:
          'Search IndexedDB page embeddings using a query vector encoded with the exact same storage strategy (with lexical fallback)',
        handler: OffscreenEmbeddingSearch.prototype.handleQuery,
      },
      {
        signal: SignalType.GET_STATS,
        type: DataType.GET_STATS_PAYLOAD,
        schema: embeddingSearchGetStatsPayloadSchema,
        description: 'Return total indexed pages and breakdown by embedding strategy modelId',
        handler: OffscreenEmbeddingSearch.prototype.handleGetStats,
      },
    ],
    outputs: [
      {
        signal: SignalType.RESULTS,
        type: DataType.RESULTS_PAYLOAD,
        description: 'Ranked top-K search hits matching the storage embedding strategy',
      },
      {
        signal: SignalType.STATS,
        type: DataType.STATS_PAYLOAD,
        description: 'IndexedDB page embedding counts grouped by strategy modelId',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        description: 'Error payload emitted when query validation or IndexedDB read fails',
      },
    ],
  };

  public constructor(id: string = OffscreenEmbeddingSearch.__ID__) {
    super(id);
  }

  private handleQuery(signal: Signal): void {
    const parsed = embeddingSearchQueryPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      void this.runQuery(parsed.data);
    } else {
      const raw = signal?.value as { requestId?: string } | undefined;
      const errorPayload = this.buildError('query', parsed.error.message, raw?.requestId);
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private handleGetStats(signal: Signal): void {
    const parsed = embeddingSearchGetStatsPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      void this.runGetStats(parsed.data.requestId);
    } else {
      const errorPayload = this.buildError('get_stats', parsed.error.message);
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private async runQuery(payload: EmbeddingSearchQueryPayload): Promise<void> {
    let patch: Partial<EmbeddingSearchBody>;
    try {
      const records = await this.readAllStoredEmbeddings();
      const results = this.executeStrategyMatchedSearch(records, payload);
      patch = { lastResults: results };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const errorPayload = this.buildError('query', message, payload.requestId);
      patch = { lastError: errorPayload };
    }
    this.updateDisposition(patch);
  }

  private async runGetStats(requestId?: string): Promise<void> {
    let patch: Partial<EmbeddingSearchBody>;
    try {
      const records = await this.readAllStoredEmbeddings();
      const stats = this.buildEmbeddingStoreStats(records, requestId);
      patch = { lastStats: stats };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const errorPayload = this.buildError('get_stats', message, requestId);
      patch = { lastError: errorPayload };
    }
    this.updateDisposition(patch);
  }

  private openEmbeddingStore(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(EMBEDDING_SEARCH_IDB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(EMBEDDING_SEARCH_IDB_STORE)) {
          db.createObjectStore(EMBEDDING_SEARCH_IDB_STORE, { keyPath: 'url' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
    });
  }

  private readRecordsFromDb(db: IDBDatabase): Promise<StoredEmbeddingRecord[]> {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(EMBEDDING_SEARCH_IDB_STORE, 'readonly');
      const store = tx.objectStore(EMBEDDING_SEARCH_IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as StoredEmbeddingRecord[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'));
    });
  }

  private async readAllStoredEmbeddings(): Promise<StoredEmbeddingRecord[]> {
    let records: StoredEmbeddingRecord[] = [];
    if (typeof indexedDB !== 'undefined') {
      const db = await this.openEmbeddingStore();
      records = await this.readRecordsFromDb(db);
      db.close();
    }
    return records;
  }

  private extractRecordHost(rawUrl: string): string {
    let host = '';
    try {
      const parsedUrl = new URL(rawUrl);
      host = parsedUrl.hostname.toLowerCase();
    } catch {
      host = '';
    }
    return host;
  }

  private matchesRecordFilters(
    record: StoredEmbeddingRecord,
    filters?: EmbeddingSearchFilters,
  ): boolean {
    const targetHost = filters?.host?.trim().toLowerCase() ?? '';
    const recordHost = targetHost ? this.extractRecordHost(record.url) : '';
    const hostOk = !targetHost || recordHost.includes(targetHost);
    const targetSub = filters?.urlContains?.trim().toLowerCase() ?? '';
    const lowerUrl = record.url.toLowerCase();
    const urlOk = !targetSub || lowerUrl.includes(targetSub);
    const sinceTs = filters?.sinceTimestamp;
    const sinceOk = typeof sinceTs !== 'number' || record.updatedAt >= sinceTs;
    return hostOk && urlOk && sinceOk;
  }

  private tokenizeNormalized(text: string): string[] {
    const normalized = text.toLowerCase().normalize('NFD');
    const stripped = normalized.replace(/[\u0300-\u036f]/g, '');
    const cleaned = stripped.replace(/[^a-z0-9\s]/g, ' ');
    return cleaned.split(/\s+/).filter((token) => token.length >= 2);
  }

  private scoreLexicalOverlap(queryTokens: string[], record: StoredEmbeddingRecord): number {
    const tokens = this.tokenizeNormalized(`${record.title} ${record.url} ${record.facts}`);
    const docTokens = new Set(tokens);
    let matched = 0;
    for (const token of queryTokens) {
      if (docTokens.has(token)) {
        matched += 1;
      }
    }
    return queryTokens.length > 0 ? matched / queryTokens.length : 0;
  }

  private computeCosineSimilarity(a: number[], b: number[]): number {
    const len = Math.min(a.length, b.length);
    let dot = 0;
    for (let i = 0; i < len; i += 1) {
      dot += (a[i] ?? 0) * (b[i] ?? 0);
    }
    return dot;
  }

  private matchesEmbeddingStrategy(
    record: StoredEmbeddingRecord,
    strategy: EmbeddingsStrategy,
    queryVector?: number[] | null,
  ): boolean {
    const hasQueryVec = Boolean(queryVector && queryVector.length > 0);
    const hasRecordVec = Boolean(record.vector && record.vector.length > 0);
    const sameModel = record.modelId === strategy.modelId;
    const sameDim = Boolean(
      hasQueryVec &&
        hasRecordVec &&
        queryVector &&
        record.vector &&
        queryVector.length === record.vector.length,
    );
    return strategy.backend !== 'lexical' && sameModel && sameDim;
  }

  private resolveEffectiveStrategy(payload: EmbeddingSearchQueryPayload): EmbeddingsStrategy {
    const hasVector = Boolean(payload.queryVector && payload.queryVector.length > 0);
    const fallback: EmbeddingsStrategy = {
      backend: 'lexical',
      modelId: EMBEDDING_SEARCH_LEXICAL_MODEL,
      dim: 0,
    };
    const isUsable = Boolean(
      payload.strategy && (payload.strategy.backend === 'lexical' || hasVector),
    );
    return isUsable && payload.strategy ? payload.strategy : fallback;
  }

  private buildScoredHit(
    record: StoredEmbeddingRecord,
    queryTokens: string[],
    strategy: EmbeddingsStrategy,
    queryVector?: number[] | null,
  ): { isMatched: boolean; hit: EmbeddingSearchHit } {
    const isMatched = this.matchesEmbeddingStrategy(record, strategy, queryVector);
    const lexicalScore = this.scoreLexicalOverlap(queryTokens, record);
    const semanticScore =
      isMatched && queryVector && record.vector
        ? this.computeCosineSimilarity(queryVector, record.vector)
        : 0;
    const rawScore = isMatched
      ? semanticScore * EMBEDDING_SEARCH_SEMANTIC_WEIGHT +
        lexicalScore * EMBEDDING_SEARCH_LEXICAL_WEIGHT
      : lexicalScore;
    return {
      isMatched,
      hit: {
        url: record.url,
        title: record.title,
        facts: record.facts,
        score: Number(rawScore.toFixed(4)),
        semanticScore: Number(semanticScore.toFixed(4)),
        lexicalScore: Number(lexicalScore.toFixed(4)),
        modelId: record.modelId,
        updatedAt: record.updatedAt,
      },
    };
  }

  private executeStrategyMatchedSearch(
    records: StoredEmbeddingRecord[],
    payload: EmbeddingSearchQueryPayload,
  ): EmbeddingSearchResults {
    const strategy = this.resolveEffectiveStrategy(payload);
    const filtered = records.filter((rec) => this.matchesRecordFilters(rec, payload.filters));
    const queryTokens = this.tokenizeNormalized(payload.query);
    let strategyMatched = 0;
    const scored: EmbeddingSearchHit[] = [];
    for (const record of filtered) {
      const entry = this.buildScoredHit(record, queryTokens, strategy, payload.queryVector);
      if (entry.isMatched) {
        strategyMatched += 1;
      }
      scored.push(entry.hit);
    }
    const hits = scored
      .filter((item) => item.score >= payload.minScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, payload.topK);
    return {
      ...(payload.requestId ? { requestId: payload.requestId } : {}),
      query: payload.query,
      strategy,
      totalScanned: filtered.length,
      strategyMatched,
      hits,
      timestamp: Date.now(),
    };
  }

  private buildEmbeddingStoreStats(
    records: StoredEmbeddingRecord[],
    requestId?: string,
  ): EmbeddingSearchStats {
    const strategies: Record<string, number> = {};
    for (const record of records) {
      const key = record.modelId || EMBEDDING_SEARCH_LEXICAL_MODEL;
      strategies[key] = (strategies[key] ?? 0) + 1;
    }
    return {
      ...(requestId ? { requestId } : {}),
      totalPages: records.length,
      strategies,
      timestamp: Date.now(),
    };
  }

  private buildError(operation: string, message: string, requestId?: string): EmbeddingSearchError {
    return {
      ...(requestId ? { requestId } : {}),
      operation,
      message,
      timestamp: Date.now(),
    };
  }

  @onDispositionPresent<EmbeddingSearchResults>('lastResults')
  private onResultsPresent(payload: EmbeddingSearchResults): void {
    this.pulse(SignalType.RESULTS, payload);
  }

  @onDispositionPresent<EmbeddingSearchStats>('lastStats')
  private onStatsPresent(payload: EmbeddingSearchStats): void {
    this.pulse(SignalType.STATS, payload);
  }

  @onDispositionPresent<EmbeddingSearchError>('lastError')
  private onErrorPresent(payload: EmbeddingSearchError): void {
    this.pulse(SignalType.ERROR, payload);
  }
}

export default OffscreenEmbeddingSearch;
