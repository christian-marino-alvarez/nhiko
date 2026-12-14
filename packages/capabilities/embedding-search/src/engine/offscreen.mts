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
  EMBEDDING_SEARCH_IDB_VERSION,
  EMBEDDING_SEARCH_LEXICAL_MODEL,
  EMBEDDING_SEARCH_LEXICAL_WEIGHT,
  EMBEDDING_SEARCH_MEMORIES_BY_TOPIC,
  EMBEDDING_SEARCH_MEMORIES_STORE,
  EMBEDDING_SEARCH_SEMANTIC_WEIGHT,
  MEMORY_BUDGET_DEDUPE_THRESHOLD,
  MEMORY_DEDUPE_COSINE_THRESHOLD,
  MEMORY_DEDUPE_LEXICAL_MIN_TOKENS,
  MEMORY_DEDUPE_LEXICAL_THRESHOLD,
  MEMORY_FORGET_MIN_IMPORTANCE,
  MEMORY_OTHER_WINDOW_HOURS,
  MEMORY_SUPERSEDE_OVERLAP_THRESHOLD,
  MEMORY_TIER1_DOMAINS,
  MEMORY_TIER1_WINDOW_HOURS,
  MEMORY_TIER2_DOMAINS,
  MEMORY_TIER_MIN_SCORES,
  MEMORY_TIER_QUOTAS,
  MEMORY_TOPIC_CAPS,
  SignalType,
} from '../constants.mjs';
import {
  embeddingSearchGetStatsPayloadSchema,
  embeddingSearchQueryPayloadSchema,
  memoryFeedbackPayloadSchema,
  memoryRecallPayloadSchema,
  memoryUpsertPayloadSchema,
} from '../schema.mjs';
import type {
  EmbeddingSearchBody,
  EmbeddingSearchError,
  EmbeddingSearchFilters,
  EmbeddingSearchHit,
  EmbeddingSearchQueryPayload,
  EmbeddingSearchResults,
  EmbeddingSearchStats,
  MemoryConsolidatedResult,
  MemoryDomain,
  MemoryFeedbackItem,
  MemoryFeedbackPayload,
  MemoryRecallPayload,
  MemoryRecalledResult,
  MemoryStoredResult,
  MemoryTier,
  MemoryUpsertPayload,
  ScoredMemoryHit,
  StoredEmbeddingRecord,
  StoredMemoryRecord,
} from '../types.mjs';

interface MemoryBatchState {
  records: StoredMemoryRecord[];
  puts: Map<string, StoredMemoryRecord>;
  deletes: Set<string>;
  createdIds: string[];
  updatedIds: string[];
  forgottenIds: string[];
  appliedCount: number;
}

export class OffscreenEmbeddingSearch extends Capability<EmbeddingSearchBody> {
  public static readonly __ID__: string = EMBEDDING_SEARCH_CAPABILITY_ID;
  public static readonly AIM: string = EMBEDDING_SEARCH_AIM;

  public static override disposition: Disposition<EmbeddingSearchBody> = {
    aim: { description: EMBEDDING_SEARCH_AIM, body: { ...DEFAULT_EMBEDDING_SEARCH_BODY } },
    reactTo: [SignalType.QUERY, SignalType.GET_STATS, SignalType.MEMORY_UPSERT, SignalType.MEMORY_FEEDBACK, SignalType.MEMORY_RECALL],
    inputs: [
      { signal: SignalType.QUERY, type: DataType.QUERY_PAYLOAD, schema: embeddingSearchQueryPayloadSchema, description: 'Search IndexedDB page embeddings matching the storage strategy', handler: OffscreenEmbeddingSearch.prototype.handleQuery },
      { signal: SignalType.GET_STATS, type: DataType.GET_STATS_PAYLOAD, schema: embeddingSearchGetStatsPayloadSchema, description: 'Return total indexed pages and breakdown by modelId', handler: OffscreenEmbeddingSearch.prototype.handleGetStats },
      { signal: SignalType.MEMORY_UPSERT, type: DataType.MEMORY_UPSERT_PAYLOAD, schema: memoryUpsertPayloadSchema, description: 'Upsert cognitive memory with cosine deduplication and topic caps', handler: OffscreenEmbeddingSearch.prototype.handleMemoryUpsert },
      { signal: SignalType.MEMORY_FEEDBACK, type: DataType.MEMORY_FEEDBACK_PAYLOAD, schema: memoryFeedbackPayloadSchema, description: 'Apply Cingulate memory feedback batch actions', handler: OffscreenEmbeddingSearch.prototype.handleMemoryFeedback },
      { signal: SignalType.MEMORY_RECALL, type: DataType.MEMORY_RECALL_PAYLOAD, schema: memoryRecallPayloadSchema, description: 'Run 3-tier isolated activation competition recall', handler: OffscreenEmbeddingSearch.prototype.handleMemoryRecall },
    ],
    outputs: [
      { signal: SignalType.RESULTS, type: DataType.RESULTS_PAYLOAD, description: 'Ranked top-K search hits matching storage embedding strategy' },
      { signal: SignalType.STATS, type: DataType.STATS_PAYLOAD, description: 'IndexedDB page counts grouped by modelId' },
      { signal: SignalType.MEMORY_STORED, type: DataType.MEMORY_STORED_RESULT, description: 'Upserted cognitive memory confirmation' },
      { signal: SignalType.MEMORY_CONSOLIDATED, type: DataType.MEMORY_CONSOLIDATED_RESULT, description: 'Batch memory feedback summary' },
      { signal: SignalType.MEMORY_RECALLED, type: DataType.MEMORY_RECALLED_RESULT, description: '3-tier cognitive memory recall hits bounded by token budget' },
      { signal: SignalType.ERROR, type: DataType.ERROR_RESULT, description: 'IndexedDB or validation error payload' },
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

  private handleMemoryUpsert(signal: Signal): void {
    const parsed = memoryUpsertPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      void this.runMemoryUpsert(parsed.data);
    } else {
      const raw = signal?.value as { requestId?: string } | undefined;
      const errorPayload = this.buildError('memory_upsert', parsed.error.message, raw?.requestId);
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private handleMemoryFeedback(signal: Signal): void {
    const parsed = memoryFeedbackPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      void this.runMemoryFeedback(parsed.data);
    } else {
      const raw = signal?.value as { requestId?: string } | undefined;
      const errorPayload = this.buildError('memory_feedback', parsed.error.message, raw?.requestId);
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private handleMemoryRecall(signal: Signal): void {
    const parsed = memoryRecallPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      void this.runMemoryRecall(parsed.data);
    } else {
      const raw = signal?.value as { requestId?: string } | undefined;
      const errorPayload = this.buildError('memory_recall', parsed.error.message, raw?.requestId);
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private async runQuery(payload: EmbeddingSearchQueryPayload): Promise<void> {
    let patch: Partial<EmbeddingSearchBody>;
    try {
      const records = await this.readStoreAll<StoredEmbeddingRecord>(EMBEDDING_SEARCH_IDB_STORE);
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
      const records = await this.readStoreAll<StoredEmbeddingRecord>(EMBEDDING_SEARCH_IDB_STORE);
      const stats = this.buildEmbeddingStoreStats(records, requestId);
      patch = { lastStats: stats };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const errorPayload = this.buildError('get_stats', message, requestId);
      patch = { lastError: errorPayload };
    }
    this.updateDisposition(patch);
  }

  private async runMemoryUpsert(payload: MemoryUpsertPayload): Promise<void> {
    let patch: Partial<EmbeddingSearchBody>;
    try {
      const existing = await this.readStoreAll<StoredMemoryRecord>(EMBEDDING_SEARCH_MEMORIES_STORE);
      const state: MemoryBatchState = {
        records: [...existing],
        puts: new Map<string, StoredMemoryRecord>(),
        deletes: new Set<string>(),
        createdIds: [],
        updatedIds: [],
        forgottenIds: [],
        appliedCount: 0,
      };
      const outcome = this.upsertMemoryIntoState(state, payload);
      await this.persistMemoryDelta(state);
      const result: MemoryStoredResult = {
        ...(payload.requestId ? { requestId: payload.requestId } : {}),
        record: outcome.record,
        deduplicated: outcome.deduplicated,
        totalMemories: state.records.length,
        timestamp: Date.now(),
      };
      patch = { lastMemoryStored: result };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const errorPayload = this.buildError('memory_upsert', message, payload.requestId);
      patch = { lastError: errorPayload };
    }
    this.updateDisposition(patch);
  }

  private async runMemoryFeedback(payload: MemoryFeedbackPayload): Promise<void> {
    let patch: Partial<EmbeddingSearchBody>;
    try {
      const existing = await this.readStoreAll<StoredMemoryRecord>(EMBEDDING_SEARCH_MEMORIES_STORE);
      const state: MemoryBatchState = {
        records: [...existing],
        puts: new Map<string, StoredMemoryRecord>(),
        deletes: new Set<string>(),
        createdIds: [],
        updatedIds: [],
        forgottenIds: [],
        appliedCount: 0,
      };
      for (const item of payload.items) {
        this.applyFeedbackItem(state, item, payload.sessionId);
      }
      await this.persistMemoryDelta(state);
      const result: MemoryConsolidatedResult = {
        ...(payload.requestId ? { requestId: payload.requestId } : {}),
        appliedCount: state.appliedCount,
        createdIds: state.createdIds,
        updatedIds: state.updatedIds,
        forgottenIds: state.forgottenIds,
        totalMemories: state.records.length,
        timestamp: Date.now(),
      };
      patch = { lastMemoryConsolidated: result };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const errorPayload = this.buildError('memory_feedback', message, payload.requestId);
      patch = { lastError: errorPayload };
    }
    this.updateDisposition(patch);
  }

  private async runMemoryRecall(payload: MemoryRecallPayload): Promise<void> {
    let patch: Partial<EmbeddingSearchBody>;
    try {
      const records = await this.readStoreAll<StoredMemoryRecord>(EMBEDDING_SEARCH_MEMORIES_STORE);
      const recalled = this.executeThreeTierRecall(records, payload);
      patch = { lastMemoryRecalled: recalled };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const errorPayload = this.buildError('memory_recall', message, payload.requestId);
      patch = { lastError: errorPayload };
    }
    this.updateDisposition(patch);
  }

  private openEmbeddingStore(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(EMBEDDING_SEARCH_IDB_NAME, EMBEDDING_SEARCH_IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(EMBEDDING_SEARCH_IDB_STORE)) {
          db.createObjectStore(EMBEDDING_SEARCH_IDB_STORE, { keyPath: 'url' });
        }
        if (!db.objectStoreNames.contains(EMBEDDING_SEARCH_MEMORIES_STORE)) {
          const memStore = db.createObjectStore(EMBEDDING_SEARCH_MEMORIES_STORE, { keyPath: 'id' });
          memStore.createIndex(EMBEDDING_SEARCH_MEMORIES_BY_TOPIC, 'topic', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
    });
  }

  private async readStoreAll<T>(storeName: string): Promise<T[]> {
    let records: T[] = [];
    if (typeof indexedDB !== 'undefined') {
      const db = await this.openEmbeddingStore();
      records = await new Promise<T[]>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as T[]) ?? []);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'));
      });
      db.close();
    }
    return records;
  }

  private async persistMemoryDelta(state: MemoryBatchState): Promise<void> {
    const hasChanges = state.puts.size > 0 || state.deletes.size > 0;
    if (hasChanges && typeof indexedDB !== 'undefined') {
      const db = await this.openEmbeddingStore();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(EMBEDDING_SEARCH_MEMORIES_STORE, 'readwrite');
        const store = tx.objectStore(EMBEDDING_SEARCH_MEMORIES_STORE);
        for (const id of state.deletes) {
          store.delete(id);
        }
        for (const record of state.puts.values()) {
          store.put(record);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB memory write failed'));
      });
      db.close();
    }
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

  private scoreTokenOverlap(queryTokens: string[], docText: string): number {
    const tokens = this.tokenizeNormalized(docText);
    const docTokens = new Set(tokens);
    let matched = 0;
    for (const token of queryTokens) {
      if (docTokens.has(token)) {
        matched += 1;
      }
    }
    return queryTokens.length > 0 ? matched / queryTokens.length : 0;
  }

  private computeSymmetricTokenOverlap(textA: string, textB: string): number {
    const tokensA = this.tokenizeNormalized(textA);
    const tokensB = this.tokenizeNormalized(textB);
    const setA = new Set(tokensA);
    const setB = new Set(tokensB);
    let intersection = 0;
    for (const token of setA) {
      if (setB.has(token)) {
        intersection += 1;
      }
    }
    const unionSize = setA.size + setB.size - intersection;
    const meetsMinTokens =
      setA.size >= MEMORY_DEDUPE_LEXICAL_MIN_TOKENS &&
      setB.size >= MEMORY_DEDUPE_LEXICAL_MIN_TOKENS &&
      unionSize > 0;
    const overlap = meetsMinTokens ? intersection / unionSize : 0;
    return overlap;
  }

  private computeCosineSimilarity(a: number[], b: number[]): number {
    const len = Math.min(a.length, b.length);
    let dot = 0;
    for (let i = 0; i < len; i += 1) {
      dot += (a[i] ?? 0) * (b[i] ?? 0);
    }
    return dot;
  }

  private matchesVectorStrategy(
    recordModelId: string,
    recordVector: number[] | null,
    strategy: EmbeddingsStrategy,
    queryVector?: number[] | null,
  ): boolean {
    const hasQueryVec = Boolean(queryVector && queryVector.length > 0);
    const hasRecordVec = Boolean(recordVector && recordVector.length > 0);
    const sameModel = recordModelId === strategy.modelId;
    const sameDim = Boolean(
      hasQueryVec &&
        hasRecordVec &&
        queryVector &&
        recordVector &&
        queryVector.length === recordVector.length,
    );
    return strategy.backend !== 'lexical' && sameModel && sameDim;
  }

  private resolveEffectiveStrategy(
    requestedStrategy?: EmbeddingsStrategy,
    queryVector?: number[] | null,
  ): EmbeddingsStrategy {
    const hasVector = Boolean(queryVector && queryVector.length > 0);
    const fallback: EmbeddingsStrategy = {
      backend: 'lexical',
      modelId: EMBEDDING_SEARCH_LEXICAL_MODEL,
      dim: 0,
    };
    const isUsable = Boolean(
      requestedStrategy && (requestedStrategy.backend === 'lexical' || hasVector),
    );
    return isUsable && requestedStrategy ? requestedStrategy : fallback;
  }

  private buildScoredHit(
    record: StoredEmbeddingRecord,
    queryTokens: string[],
    strategy: EmbeddingsStrategy,
    queryVector?: number[] | null,
  ): { isMatched: boolean; hit: EmbeddingSearchHit } {
    const isMatched = this.matchesVectorStrategy(
      record.modelId,
      record.vector,
      strategy,
      queryVector,
    );
    const lexicalScore = this.scoreTokenOverlap(
      queryTokens,
      `${record.title} ${record.url} ${record.facts}`,
    );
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
    const strategy = this.resolveEffectiveStrategy(payload.strategy, payload.queryVector);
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

  private resolveMemoryTier(topic: MemoryDomain): MemoryTier {
    const tier1Set: readonly string[] = MEMORY_TIER1_DOMAINS;
    const tier2Set: readonly string[] = MEMORY_TIER2_DOMAINS;
    let tier: MemoryTier = 'tier3';
    if (tier1Set.includes(topic)) {
      tier = 'tier1';
    } else if (tier2Set.includes(topic)) {
      tier = 'tier2';
    }
    return tier;
  }

  private clampUnit(value: number): number {
    const nonNegative = Math.max(0, value);
    return Math.min(1, nonNegative);
  }

  private isMatchingMemoryCandidate(
    candidate: StoredMemoryRecord,
    payload: MemoryUpsertPayload,
    normalizedText: string,
  ): boolean {
    const sameId = Boolean(payload.id && candidate.id === payload.id);
    const sameCanonical = Boolean(
      payload.canonicalName &&
        candidate.canonicalName &&
        candidate.canonicalName === payload.canonicalName,
    );
    const sameTopicText =
      candidate.topic === payload.topic &&
      candidate.content.trim().toLowerCase() === normalizedText;
    const canCompareVector = Boolean(
      candidate.topic === payload.topic &&
        payload.vector &&
        payload.vector.length > 0 &&
        candidate.vector &&
        candidate.vector.length === payload.vector.length &&
        payload.strategy?.modelId === candidate.modelId,
    );
    const cosine =
      canCompareVector && payload.vector && candidate.vector
        ? this.computeCosineSimilarity(payload.vector, candidate.vector)
        : 0;
    const canCompareLexical = !canCompareVector && candidate.topic === payload.topic;
    const lexicalOverlap = canCompareLexical
      ? this.computeSymmetricTokenOverlap(candidate.content, payload.content)
      : 0;
    return (
      sameId ||
      sameCanonical ||
      sameTopicText ||
      cosine >= MEMORY_DEDUPE_COSINE_THRESHOLD ||
      lexicalOverlap >= MEMORY_DEDUPE_LEXICAL_THRESHOLD
    );
  }

  private upsertMemoryIntoState(
    state: MemoryBatchState,
    payload: MemoryUpsertPayload,
  ): { record: StoredMemoryRecord; deduplicated: boolean } {
    const now = Date.now();
    const cleanContent = payload.content.trim();
    const normalizedText = cleanContent.toLowerCase();
    const matchIdx = state.records.findIndex((item) =>
      this.isMatchingMemoryCandidate(item, payload, normalizedText),
    );
    const strategy = payload.strategy ?? {
      backend: 'lexical' as const,
      modelId: EMBEDDING_SEARCH_LEXICAL_MODEL,
      dim: 0,
    };
    let resultRecord: StoredMemoryRecord;
    let deduplicated = false;
    if (matchIdx >= 0) {
      const prev = state.records[matchIdx] as StoredMemoryRecord;
      const mergedTags = Array.from(new Set([...prev.tags, ...(payload.tags ?? [])]));
      const nextConfidence = this.clampUnit(Math.max(prev.confidence, payload.confidence) + 0.05);
      resultRecord = {
        ...prev,
        content: cleanContent,
        topic: payload.topic,
        importance: Math.max(prev.importance, payload.importance),
        confidence: nextConfidence,
        modelId: strategy.modelId,
        strategy,
        vector: payload.vector !== undefined ? payload.vector : prev.vector,
        tags: mergedTags,
        isNorm: prev.isNorm || Boolean(payload.isNorm),
        canonicalName: payload.canonicalName ?? prev.canonicalName,
        sessionId: payload.sessionId ?? prev.sessionId,
        updatedAt: now,
        accessCount: prev.accessCount + 1,
        decay: 1,
      };
      state.records[matchIdx] = resultRecord;
      state.updatedIds.push(resultRecord.id);
      deduplicated = true;
    } else {
      const assignedId =
        payload.id ?? `mem_${now}_${Math.random().toString(36).slice(2, 7)}`;
      resultRecord = {
        id: assignedId,
        content: cleanContent,
        topic: payload.topic,
        importance: payload.importance,
        confidence: payload.confidence,
        modelId: strategy.modelId,
        strategy,
        vector: payload.vector ?? null,
        tags: payload.tags ?? [],
        isNorm: Boolean(payload.isNorm),
        canonicalName: payload.canonicalName,
        sessionId: payload.sessionId,
        createdAt: now,
        updatedAt: now,
        accessCount: 1,
        decay: 1,
      };
      state.records.push(resultRecord);
      state.createdIds.push(resultRecord.id);
    }
    state.puts.set(resultRecord.id, resultRecord);
    state.deletes.delete(resultRecord.id);
    this.enforceTopicCap(state, resultRecord.topic);
    return { record: resultRecord, deduplicated };
  }

  private enforceTopicCap(state: MemoryBatchState, topic: MemoryDomain): void {
    const cap = MEMORY_TOPIC_CAPS[topic];
    const topicRecords = state.records.filter((item) => item.topic === topic);
    if (topicRecords.length > cap) {
      const rankedForEviction = [...topicRecords].sort((a, b) => {
        const diff = a.importance * a.decay - b.importance * b.decay;
        return diff !== 0 ? diff : a.updatedAt - b.updatedAt;
      });
      const victims = rankedForEviction.slice(0, topicRecords.length - cap);
      const victimIds = new Set(victims.map((item) => item.id));
      state.records = state.records.filter((item) => !victimIds.has(item.id));
      for (const id of victimIds) {
        state.puts.delete(id);
        state.deletes.add(id);
        state.forgottenIds.push(id);
      }
    }
  }

  private removeMemoryById(state: MemoryBatchState, id?: string): boolean {
    const idx = id ? state.records.findIndex((item) => item.id === id) : -1;
    if (idx >= 0 && id) {
      state.records.splice(idx, 1);
      state.puts.delete(id);
      state.deletes.add(id);
      state.forgottenIds.push(id);
    }
    return idx >= 0;
  }

  private writeAdjustedStrength(
    state: MemoryBatchState,
    idx: number,
    prev: StoredMemoryRecord,
    nextImportance: number,
    deltaImportance: number,
    deltaConfidence: number,
    decayMultiplier: number,
  ): void {
    const nextConfidence = this.clampUnit(prev.confidence + deltaConfidence);
    const nextDecay = this.clampUnit(prev.decay * decayMultiplier);
    const updated: StoredMemoryRecord = {
      ...prev,
      importance: nextImportance,
      confidence: nextConfidence,
      decay: decayMultiplier > 1 ? 1 : nextDecay,
      accessCount: prev.accessCount + (deltaImportance > 0 ? 1 : 0),
      updatedAt: Date.now(),
    };
    state.records[idx] = updated;
    state.puts.set(updated.id, updated);
    state.updatedIds.push(updated.id);
  }

  private adjustMemoryStrength(
    state: MemoryBatchState,
    item: MemoryFeedbackItem,
    deltaImportance: number,
    deltaConfidence: number,
    decayMultiplier: number,
  ): void {
    const idx = item.targetId
      ? state.records.findIndex((rec) => rec.id === item.targetId)
      : -1;
    const prev = idx >= 0 ? (state.records[idx] as StoredMemoryRecord) : null;
    const nextImportance = prev ? this.clampUnit(prev.importance + deltaImportance) : 0;
    if (prev && nextImportance < MEMORY_FORGET_MIN_IMPORTANCE) {
      this.removeMemoryById(state, prev.id);
      state.appliedCount += 1;
    } else if (prev) {
      this.writeAdjustedStrength(
        state,
        idx,
        prev,
        nextImportance,
        deltaImportance,
        deltaConfidence,
        decayMultiplier,
      );
      state.appliedCount += 1;
    }
  }

  private applyUpdateOrMerge(state: MemoryBatchState, item: MemoryFeedbackItem): void {
    const idx = item.targetId
      ? state.records.findIndex((rec) => rec.id === item.targetId)
      : -1;
    if (idx >= 0) {
      const prev = state.records[idx] as StoredMemoryRecord;
      const other = item.mergeWithId
        ? state.records.find((rec) => rec.id === item.mergeWithId)
        : undefined;
      const mergedText = item.content?.trim()
        ? item.content.trim()
        : other
          ? `${prev.content} | ${other.content}`
          : prev.content;
      const updated: StoredMemoryRecord = {
        ...prev,
        content: mergedText,
        topic: item.topic ?? prev.topic,
        importance: item.importance ?? Math.max(prev.importance, other?.importance ?? 0),
        confidence: item.confidence ?? Math.max(prev.confidence, other?.confidence ?? 0),
        vector: item.vector !== undefined ? item.vector : prev.vector,
        strategy: item.strategy ?? prev.strategy,
        modelId: item.strategy?.modelId ?? prev.modelId,
        tags: Array.from(new Set([...prev.tags, ...(other?.tags ?? []), ...(item.tags ?? [])])),
        isNorm: prev.isNorm || Boolean(item.isNorm) || Boolean(other?.isNorm),
        canonicalName: item.canonicalName ?? prev.canonicalName,
        updatedAt: Date.now(),
      };
      state.records[idx] = updated;
      state.puts.set(updated.id, updated);
      state.updatedIds.push(updated.id);
      this.removeMemoryById(state, other?.id);
      state.appliedCount += 1;
    }
  }

  private applyFeedbackItem(
    state: MemoryBatchState,
    item: MemoryFeedbackItem,
    sessionId?: string,
  ): void {
    switch (item.action) {
      case 'CREATE_MEMORY':
        if (item.content && item.topic) {
          this.upsertMemoryIntoState(state, {
            id: item.targetId,
            content: item.content,
            topic: item.topic,
            importance: item.importance ?? 0.7,
            confidence: item.confidence ?? 0.75,
            vector: item.vector,
            strategy: item.strategy,
            tags: item.tags ?? [],
            isNorm: Boolean(item.isNorm),
            canonicalName: item.canonicalName,
            sessionId,
          });
          state.appliedCount += 1;
        }
        break;
      case 'UPDATE_MEMORY':
      case 'MERGE':
        this.applyUpdateOrMerge(state, item);
        break;
      case 'REINFORCE':
        this.adjustMemoryStrength(state, item, 0.08, 0.1, 1.25);
        break;
      case 'WEAKEN':
        this.adjustMemoryStrength(state, item, -0.15, -0.1, 0.75);
        break;
      case 'FORGET':
        if (this.removeMemoryById(state, item.targetId)) {
          state.appliedCount += 1;
        }
        break;
      default:
        break;
    }
  }

  private scoreMemoryHit(
    record: StoredMemoryRecord,
    queryTokens: string[],
    strategy: EmbeddingsStrategy,
    payload: MemoryRecallPayload,
    now: number,
  ): ScoredMemoryHit {
    const tier = this.resolveMemoryTier(record.topic);
    const isMatched = this.matchesVectorStrategy(
      record.modelId,
      record.vector,
      strategy,
      payload.queryVector,
    );
    const lexical = this.scoreTokenOverlap(queryTokens, record.content);
    const rawSim =
      isMatched && payload.queryVector && record.vector
        ? this.computeCosineSimilarity(payload.queryVector, record.vector)
        : lexical;
    const windowHours =
      tier === 'tier1' ? MEMORY_TIER1_WINDOW_HOURS : MEMORY_OTHER_WINDOW_HOURS;
    const ageHours = Math.max(0, (now - record.updatedAt) / 3_600_000);
    const recency = Math.max(0.05, 1 - ageHours / windowHours);
    const sessionBoost =
      payload.sessionId && record.sessionId === payload.sessionId ? 0.3 : 0;
    const priorityBoost =
      record.importance >= 0.9 ? 0.35 : record.isNorm ? 0.2 : 0;
    const canonicalBoost =
      record.canonicalName && record.canonicalName.length > 0 ? 0.4 : 0;
    const rawActivation =
      rawSim * 0.25 +
      record.importance * 0.25 +
      record.confidence * 0.15 +
      recency * 0.25 +
      sessionBoost +
      priorityBoost +
      canonicalBoost;
    const score = rawActivation * record.decay;
    return {
      id: record.id,
      content: record.content,
      topic: record.topic,
      tier,
      importance: record.importance,
      confidence: record.confidence,
      isNorm: record.isNorm,
      canonicalName: record.canonicalName,
      tags: record.tags,
      score: Number(score.toFixed(4)),
      rawSimilarity: Number(rawSim.toFixed(4)),
      updatedAt: record.updatedAt,
    };
  }

  private resolveTier1Superseding(candidates: ScoredMemoryHit[]): ScoredMemoryHit[] {
    const byRecency = [...candidates].sort((a, b) => b.updatedAt - a.updatedAt);
    const survivors: ScoredMemoryHit[] = [];
    for (const item of byRecency) {
      const superseded = survivors.some((newer) => {
        const sameCanonical = Boolean(
          newer.canonicalName && item.canonicalName && newer.canonicalName === item.canonicalName,
        );
        const newerTokens = this.tokenizeNormalized(newer.content);
        const overlap = this.scoreTokenOverlap(newerTokens, item.content);
        return sameCanonical || (overlap >= MEMORY_SUPERSEDE_OVERLAP_THRESHOLD && newer.importance >= 0.7);
      });
      if (!superseded) {
        survivors.push(item);
      }
    }
    return survivors.sort((a, b) => b.score - a.score);
  }

  private collectBudgetedTierHits(
    candidates: ScoredMemoryHit[],
    quota: number,
    budgetState: { remainingTokens: number; seenHits: ScoredMemoryHit[]; usedTokens: number },
  ): ScoredMemoryHit[] {
    const selected: ScoredMemoryHit[] = [];
    for (const hit of candidates) {
      const tokenCost = Math.ceil(hit.content.length / 4);
      const candText = hit.content.toLowerCase();
      const candTokens = this.tokenizeNormalized(candText);
      const isDup = budgetState.seenHits.some((existing) => {
        const existText = existing.content.toLowerCase();
        const includesSub = existText.includes(candText) || candText.includes(existText);
        return includesSub || this.scoreTokenOverlap(candTokens, existText) >= MEMORY_BUDGET_DEDUPE_THRESHOLD;
      });
      if (selected.length < quota && tokenCost <= budgetState.remainingTokens && !isDup) {
        selected.push(hit);
        budgetState.seenHits.push(hit);
        budgetState.remainingTokens -= tokenCost;
        budgetState.usedTokens += tokenCost;
      }
    }
    return selected;
  }

  private collectQualifiedBuckets(
    records: StoredMemoryRecord[],
    queryTokens: string[],
    strategy: EmbeddingsStrategy,
    payload: MemoryRecallPayload,
    now: number,
  ): Record<MemoryTier, ScoredMemoryHit[]> {
    const buckets: Record<MemoryTier, ScoredMemoryHit[]> = {
      tier1: [],
      tier2: [],
      tier3: [],
    };
    const filteredRecords = payload.tier1Only
      ? records.filter((rec) => this.resolveMemoryTier(rec.topic) === 'tier1')
      : records;
    for (const record of filteredRecords) {
      const tier = this.resolveMemoryTier(record.topic);
      const hit = this.scoreMemoryHit(record, queryTokens, strategy, payload, now);
      if (hit.score >= MEMORY_TIER_MIN_SCORES[tier]) {
        buckets[tier].push(hit);
      }
    }
    return buckets;
  }

  private executeThreeTierRecall(
    records: StoredMemoryRecord[],
    payload: MemoryRecallPayload,
  ): MemoryRecalledResult {
    const now = Date.now();
    const strategy = this.resolveEffectiveStrategy(payload.strategy, payload.queryVector);
    const queryTokens = this.tokenizeNormalized(payload.query);
    const buckets = this.collectQualifiedBuckets(records, queryTokens, strategy, payload, now);
    const tier1Candidates = this.resolveTier1Superseding(buckets.tier1);
    const tier2Candidates = buckets.tier2.sort((a, b) => b.score - a.score);
    const tier3Candidates = buckets.tier3.sort((a, b) => b.score - a.score);
    const budgetState = {
      remainingTokens: payload.maxTokens,
      seenHits: [] as ScoredMemoryHit[],
      usedTokens: 0,
    };
    const tier1 = this.collectBudgetedTierHits(
      tier1Candidates,
      payload.topKOverrides?.tier1 ?? MEMORY_TIER_QUOTAS.tier1,
      budgetState,
    );
    const tier2 = payload.tier1Only
      ? []
      : this.collectBudgetedTierHits(
          tier2Candidates,
          payload.topKOverrides?.tier2 ?? MEMORY_TIER_QUOTAS.tier2,
          budgetState,
        );
    const tier3 = payload.tier1Only
      ? []
      : this.collectBudgetedTierHits(
          tier3Candidates,
          payload.topKOverrides?.tier3 ?? MEMORY_TIER_QUOTAS.tier3,
          budgetState,
        );
    return {
      ...(payload.requestId ? { requestId: payload.requestId } : {}),
      query: payload.query,
      tier1,
      tier2,
      tier3,
      totalScanned: records.length,
      estimatedTokens: budgetState.usedTokens,
      timestamp: now,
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

  @onDispositionPresent<MemoryStoredResult>('lastMemoryStored')
  private onMemoryStoredPresent(payload: MemoryStoredResult): void {
    this.pulse(SignalType.MEMORY_STORED, payload);
  }

  @onDispositionPresent<MemoryConsolidatedResult>('lastMemoryConsolidated')
  private onMemoryConsolidatedPresent(payload: MemoryConsolidatedResult): void {
    this.pulse(SignalType.MEMORY_CONSOLIDATED, payload);
  }

  @onDispositionPresent<MemoryRecalledResult>('lastMemoryRecalled')
  private onMemoryRecalledPresent(payload: MemoryRecalledResult): void {
    this.pulse(SignalType.MEMORY_RECALLED, payload);
  }

  @onDispositionPresent<EmbeddingSearchError>('lastError')
  private onErrorPresent(payload: EmbeddingSearchError): void {
    this.pulse(SignalType.ERROR, payload);
  }
}

export default OffscreenEmbeddingSearch;
