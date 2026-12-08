import {
  type Cooky,
  type Disposition,
  type Signal,
  Uca,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import { OffscreenEmbeddings } from '@nhiko/capability-embeddings/engine/offscreen';
import {
  DataType as EmbeddingsDataType,
  SignalType as EmbeddingsSignalType,
} from '@nhiko/capability-embeddings/constants';
import type {
  EmbeddingsEmbeddedResult,
  EmbeddingsError,
  EmbeddingsReadyResult,
} from '@nhiko/capability-embeddings/types';
import { OffscreenEmbeddingSearch } from '@nhiko/capability-embedding-search/engine/offscreen';
import {
  DataType as EmbeddingSearchDataType,
  SignalType as EmbeddingSearchSignalType,
} from '@nhiko/capability-embedding-search/constants';
import type {
  EmbeddingSearchError,
  MemoryConsolidatedResult,
  MemoryFeedbackItem,
  MemoryRecalledResult,
  MemoryStoredResult,
  ScoredMemoryHit,
} from '@nhiko/capability-embedding-search/types';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  DataType as LlmDataType,
  LlmIntent,
  LlmRoutingPolicy,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import type { LlmErrorDetail, LlmResponseResult, LlmStatusResult } from '@nhiko/uca-llm/types';
import {
  DEFAULT_HIPPOCAMPUS_BODY,
  DataType,
  HIPPOCAMPUS_AIM,
  HIPPOCAMPUS_DEFAULT_PERSONALITY_QUERY,
  HIPPOCAMPUS_MAX_DIRECTIVES,
  HIPPOCAMPUS_MAX_NANO_INPUT_CHARS,
  HIPPOCAMPUS_RECALL_MAX_TOKENS,
  HIPPOCAMPUS_SYNTHESIZER_JSON_SCHEMA,
  HIPPOCAMPUS_SYNTHESIZER_SYSTEM_PROMPT,
  HIPPOCAMPUS_TIER1_DOMAINS,
  HIPPOCAMPUS_UCA_ID,
  SignalType,
} from '../constants.mjs';
import {
  hippocampusConsolidatePayloadSchema,
  hippocampusHydratePayloadSchema,
  hippocampusRecallPayloadSchema,
  hippocampusRememberPayloadSchema,
  hippocampusSynthesizerOutputSchema,
} from '../schema.mjs';
import type {
  HippocampusBody,
  HippocampusConsolidatedResult,
  HippocampusConsolidatePayload,
  HippocampusError,
  HippocampusHydratePayload,
  HippocampusPersonalityUpdated,
  HippocampusReadyResult,
  HippocampusRecallPayload,
  HippocampusRecalledResult,
  PendingConsolidationBatch,
  PendingEmbedRequest,
  PendingRecallMetadata,
  PersonalityProfile,
} from '../types.mjs';

export class OffscreenHippocampusUca extends Uca<HippocampusBody> {
  public static readonly __ID__: string = HIPPOCAMPUS_UCA_ID;
  public static readonly AIM: string = HIPPOCAMPUS_AIM;

  public static override disposition: Disposition<HippocampusBody> = {
    aim: { description: HIPPOCAMPUS_AIM, body: {} as HippocampusBody },
    reactTo: [
      SignalType.HYDRATE,
      SignalType.REMEMBER,
      SignalType.CONSOLIDATE,
      SignalType.RECALL,
      EmbeddingsSignalType.READY,
      EmbeddingsSignalType.EMBEDDED,
      EmbeddingsSignalType.ERROR,
      EmbeddingSearchSignalType.MEMORY_STORED,
      EmbeddingSearchSignalType.MEMORY_CONSOLIDATED,
      EmbeddingSearchSignalType.MEMORY_RECALLED,
      EmbeddingSearchSignalType.ERROR,
      LlmSignalType.STATUS,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.RESPONSE,
      LlmSignalType.ERROR,
    ],
    inputs: [
      { signal: SignalType.HYDRATE, type: DataType.HYDRATE_PAYLOAD, schema: hippocampusHydratePayloadSchema, description: 'Prepare shared embeddings, configure local Nano synthesizer, and hydrate Tier-1 personality', handler: OffscreenHippocampusUca.prototype.handleHydrate },
      { signal: SignalType.REMEMBER, type: DataType.REMEMBER_PAYLOAD, schema: hippocampusRememberPayloadSchema, description: 'Embed and store a new cognitive memory into IndexedDB with dedupe', handler: OffscreenHippocampusUca.prototype.handleRemember },
      { signal: SignalType.CONSOLIDATE, type: DataType.CONSOLIDATE_PAYLOAD, schema: hippocampusConsolidatePayloadSchema, description: 'Embed needed items and dispatch Cingulate feedback batch to IndexedDB', handler: OffscreenHippocampusUca.prototype.handleConsolidate },
      { signal: SignalType.RECALL, type: DataType.RECALL_PAYLOAD, schema: hippocampusRecallPayloadSchema, description: 'Run 3-tier isolated competition recall for turn learnings and context', handler: OffscreenHippocampusUca.prototype.handleRecall },
      { signal: EmbeddingsSignalType.READY, type: EmbeddingsDataType.READY_RESULT, description: 'Track shared embeddings worker readiness and active vector strategy', handler: OffscreenHippocampusUca.prototype.handleEmbeddingsReady },
      { signal: EmbeddingsSignalType.EMBEDDED, type: EmbeddingsDataType.EMBEDDED_RESULT, description: 'Receive encoded vector and advance upsert, consolidation, or recall', handler: OffscreenHippocampusUca.prototype.handleEmbeddingsEmbedded },
      { signal: EmbeddingsSignalType.ERROR, type: EmbeddingsDataType.ERROR_RESULT, description: 'Surface shared embeddings error without blocking recall pipeline', handler: OffscreenHippocampusUca.prototype.handleEmbeddingsError },
      { signal: EmbeddingSearchSignalType.MEMORY_STORED, type: EmbeddingSearchDataType.MEMORY_STORED_RESULT, description: 'React to persisted memory and refresh Tier-1 personality when needed', handler: OffscreenHippocampusUca.prototype.handleMemoryStored },
      { signal: EmbeddingSearchSignalType.MEMORY_CONSOLIDATED, type: EmbeddingSearchDataType.MEMORY_CONSOLIDATED_RESULT, description: 'Emit consolidation summary and refresh Tier-1 personality if needed', handler: OffscreenHippocampusUca.prototype.handleMemoryConsolidated },
      { signal: EmbeddingSearchSignalType.MEMORY_RECALLED, type: EmbeddingSearchDataType.MEMORY_RECALLED_RESULT, description: 'Route 3-tier recall hits to turn consumers and trigger Nano synthesis on Tier-1 changes', handler: OffscreenHippocampusUca.prototype.handleMemoryRecalled },
      { signal: EmbeddingSearchSignalType.ERROR, type: EmbeddingSearchDataType.ERROR_RESULT, description: 'Propagate IndexedDB cognitive memory error safely', handler: OffscreenHippocampusUca.prototype.handleEmbeddingSearchError },
      { signal: LlmSignalType.STATUS, type: LlmDataType.STATUS_RESULT, description: 'Track dedicated local-only Gemini Nano synthesizer availability', handler: OffscreenHippocampusUca.prototype.handleLlmStatus },
      { signal: LlmSignalType.SESSION_CREATED, type: LlmDataType.SESSION_CREATED_RESULT, description: 'Mark dedicated local-only Gemini Nano synthesizer ready once session is created', handler: OffscreenHippocampusUca.prototype.handleLlmSessionCreated },
      { signal: LlmSignalType.RESPONSE, type: LlmDataType.RESPONSE_RESULT, description: 'Parse Gemini Nano MemorySynthesizer output into cached PersonalityProfile', handler: OffscreenHippocampusUca.prototype.handleLlmResponse },
      { signal: LlmSignalType.ERROR, type: LlmDataType.ERROR_RESULT, description: 'Fall back deterministically when Gemini Nano synthesis errors', handler: OffscreenHippocampusUca.prototype.handleLlmError },
    ],
    outputs: [
      { signal: SignalType.READY, type: DataType.READY_RESULT, description: 'Hippocampus readiness snapshot' },
      { signal: SignalType.RECALLED, type: DataType.RECALLED_RESULT, description: '3-tier cognitive memory recall hits plus formatted Tier-2/Tier-3 blocks' },
      { signal: SignalType.PERSONALITY_UPDATED, type: DataType.PERSONALITY_UPDATED_RESULT, description: 'Updated cached adaptive PersonalityProfile synthesized for 0ms Prefrontal injection' },
      { signal: SignalType.CONSOLIDATED, type: DataType.CONSOLIDATED_RESULT, description: 'Consolidated memory mutation summary after Cingulate feedback' },
      { signal: SignalType.ERROR, type: DataType.ERROR_RESULT, description: 'Error payload from Hippocampus orchestration' },
      { signal: EmbeddingsSignalType.PREPARE, type: EmbeddingsDataType.PREPARE_PAYLOAD, description: 'Initialize shared embeddings worker' },
      { signal: EmbeddingsSignalType.EMBED, type: EmbeddingsDataType.EMBED_PAYLOAD, description: 'Encode document or query vector using shared worker' },
      { signal: EmbeddingSearchSignalType.MEMORY_UPSERT, type: EmbeddingSearchDataType.MEMORY_UPSERT_PAYLOAD, description: 'Store or dedupe a cognitive memory record in IndexedDB' },
      { signal: EmbeddingSearchSignalType.MEMORY_FEEDBACK, type: EmbeddingSearchDataType.MEMORY_FEEDBACK_PAYLOAD, description: 'Apply consolidation actions to IndexedDB memories' },
      { signal: EmbeddingSearchSignalType.MEMORY_RECALL, type: EmbeddingSearchDataType.MEMORY_RECALL_PAYLOAD, description: 'Execute 3-tier isolated competition search in IndexedDB' },
      { signal: LlmSignalType.CREATE_SESSION, type: LlmDataType.CREATE_SESSION_PAYLOAD, description: 'Configure and create dedicated local-only PromptApi synthesizer base session' },
      { signal: LlmSignalType.INFER, type: LlmDataType.INFER_PAYLOAD, description: 'Synthesize Tier-1 memories into cached PersonalityProfile via Gemini Nano' },
    ],
  };

  public constructor(id: string = OffscreenHippocampusUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(OffscreenEmbeddings, { source: `${this.id}:${OffscreenEmbeddings.__ID__}` }),
      this.addToCatalog(OffscreenEmbeddingSearch, { source: `${this.id}:${OffscreenEmbeddingSearch.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
    ];
  }

  private handleHydrate(signal: Signal): void {
    const parsed = hippocampusHydratePayloadSchema.safeParse(signal?.value ?? {});
    const data: HippocampusHydratePayload = parsed.success ? parsed.data : {};
    const current = this.readBody();
    const sessionId = data.sessionId ?? current.sessionId;
    const language = data.language ?? current.language;
    const now = Date.now();
    const requestId = `hippo_hydrate_${now}`;
    const recallMeta: PendingRecallMetadata = { requestId, purpose: 'hydrate' };
    this.updateDisposition({
      ...current,
      sessionId,
      language,
      pendingPreparePayload: { timestamp: now },
      pendingLlmCreateSessionPayload: {
        policy: LlmRoutingPolicy.LOCAL_ONLY,
        systemInstruction: HIPPOCAMPUS_SYNTHESIZER_SYSTEM_PROMPT,
        language,
        isolatedBridge: true,
      },
      pendingRecallRequests: [...current.pendingRecallRequests, recallMeta],
      pendingRecallDispatchPayload: {
        requestId,
        query: data.query ?? HIPPOCAMPUS_DEFAULT_PERSONALITY_QUERY,
        sessionId: sessionId || undefined,
        maxTokens: HIPPOCAMPUS_RECALL_MAX_TOKENS,
        tier1Only: false,
      },
    });
  }

  private handleRemember(signal: Signal): void {
    const parsed = hippocampusRememberPayloadSchema.safeParse(signal?.value ?? {});
    const current = this.readBody();
    let patch: Partial<HippocampusBody>;
    if (parsed.success) {
      const item = parsed.data;
      const requestId = item.requestId ?? `hippo_mem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const tier1Set: readonly string[] = HIPPOCAMPUS_TIER1_DOMAINS;
      const pendingReq: PendingEmbedRequest = { requestId, kind: 'upsert', remember: { ...item, requestId } };
      patch = {
        pendingTier1Refresh: current.pendingTier1Refresh || tier1Set.includes(item.topic),
        pendingEmbedRequests: [...current.pendingEmbedRequests, pendingReq],
        pendingEmbedPayload: { requestId, text: item.content, role: 'document' },
      };
    } else {
      patch = { lastError: this.buildError('remember', parsed.error.message) };
    }
    this.updateDisposition(patch);
  }

  private handleConsolidate(signal: Signal): void {
    const parsed = hippocampusConsolidatePayloadSchema.safeParse(signal?.value ?? {});
    const current = this.readBody();
    const patch = parsed.success
      ? this.buildConsolidationDispatchPatch(current, parsed.data)
      : { lastError: this.buildError('consolidate', parsed.error.message) };
    this.updateDisposition(patch);
  }

  private handleRecall(signal: Signal): void {
    const parsed = hippocampusRecallPayloadSchema.safeParse(signal?.value ?? {});
    const current = this.readBody();
    let patch: Partial<HippocampusBody>;
    if (parsed.success) {
      const payload = parsed.data;
      const requestId = payload.requestId ?? `hippo_recall_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const pendingEmbed: PendingEmbedRequest = { requestId, kind: 'recall', recall: { ...payload, requestId } };
      patch = {
        pendingEmbedRequests: [...current.pendingEmbedRequests, pendingEmbed],
        pendingEmbedPayload: { requestId, text: payload.query, role: 'query' },
      };
    } else {
      patch = { lastError: this.buildError('recall', parsed.error.message) };
    }
    this.updateDisposition(patch);
  }

  private handleEmbeddingsReady(signal: Signal): void {
    const result = this.extractPayload<EmbeddingsReadyResult>(signal?.value);
    const current = this.readBody();
    if (result) {
      const readyPayload: HippocampusReadyResult = {
        embeddingsReady: true,
        llmAvailable: current.llmAvailable,
        embeddingsBackend: result.backend,
        timestamp: Date.now(),
      };
      this.updateDisposition({
        embeddingsReady: true,
        embeddingsBackend: result.backend,
        strategy: { backend: result.backend, modelId: result.modelId, dim: result.dim },
        lastReady: readyPayload,
      });
    }
  }

  private handleEmbeddingsEmbedded(signal: Signal): void {
    const result = this.extractPayload<EmbeddingsEmbeddedResult>(signal?.value);
    const current = this.readBody();
    const requestId = result?.requestId ?? '';
    const match = current.pendingEmbedRequests.find((req) => req.requestId === requestId);
    if (result && match) {
      const remaining = current.pendingEmbedRequests.filter((req) => req.requestId !== requestId);
      let patch: Partial<HippocampusBody> = { pendingEmbedRequests: remaining };
      switch (match.kind) {
        case 'upsert':
          patch = this.buildEmbeddedUpsertPatch(current, remaining, match, result);
          break;
        case 'recall':
          patch = this.buildEmbeddedRecallPatch(current, remaining, match, result);
          break;
        case 'consolidate':
          patch = this.buildEmbeddedConsolidatePatch(current, remaining, match, result);
          break;
        default:
          break;
      }
      this.updateDisposition(patch);
    }
  }

  private handleEmbeddingsError(signal: Signal): void {
    const err = this.extractPayload<EmbeddingsError>(signal?.value);
    if (err) {
      const errorPayload = this.buildError(`embeddings.${err.operation}`, err.message, err.requestId);
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private handleMemoryStored(signal: Signal): void {
    const stored = this.extractPayload<MemoryStoredResult>(signal?.value);
    const current = this.readBody();
    const tier1Set: readonly string[] = HIPPOCAMPUS_TIER1_DOMAINS;
    const touchesTier1 =
      Boolean(stored && tier1Set.includes(stored.record.topic)) || current.pendingTier1Refresh;
    if (touchesTier1) {
      const refreshPatch = this.buildTier1RefreshPatch(current);
      this.updateDisposition(refreshPatch);
    }
  }

  private handleMemoryConsolidated(signal: Signal): void {
    const result = this.extractPayload<MemoryConsolidatedResult>(signal?.value);
    const current = this.readBody();
    if (result) {
      const consolidatedPayload: HippocampusConsolidatedResult = {
        requestId: result.requestId,
        appliedCount: result.appliedCount,
        createdIds: result.createdIds,
        updatedIds: result.updatedIds,
        forgottenIds: result.forgottenIds,
        totalMemories: result.totalMemories,
        timestamp: result.timestamp,
      };
      const refreshPatch = current.pendingTier1Refresh ? this.buildTier1RefreshPatch(current) : {};
      this.updateDisposition({ lastConsolidated: consolidatedPayload, ...refreshPatch });
    }
  }

  private handleMemoryRecalled(signal: Signal): void {
    const result = this.extractPayload<MemoryRecalledResult>(signal?.value);
    const current = this.readBody();
    if (result) {
      const meta = result.requestId
        ? current.pendingRecallRequests.find((entry) => entry.requestId === result.requestId)
        : undefined;
      const remainingMeta = result.requestId
        ? current.pendingRecallRequests.filter((entry) => entry.requestId !== result.requestId)
        : current.pendingRecallRequests;
      const tier1Patch = this.buildTier1SynthesisPatch(current, result.tier1);
      const isTurnPurpose = meta?.purpose !== 'personality';
      const recalledPayload = isTurnPurpose
        ? this.buildRecalledOutputPayload(result, meta)
        : current.lastRecalled;
      this.updateDisposition({
        pendingRecallRequests: remainingMeta,
        ...tier1Patch,
        ...(isTurnPurpose && recalledPayload ? { lastRecalled: recalledPayload } : {}),
      });
    }
  }

  private handleEmbeddingSearchError(signal: Signal): void {
    const err = this.extractPayload<EmbeddingSearchError>(signal?.value);
    if (err) {
      const errorPayload = this.buildError(`memory.${err.operation}`, err.message, err.requestId);
      this.updateDisposition({ lastError: errorPayload });
    }
  }

  private handleLlmStatus(signal: Signal): void {
    const statusPayload = this.extractPayload<LlmStatusResult>(signal?.value);
    const current = this.readBody();
    const isUsable = statusPayload
      ? statusPayload.status === 'ready' ||
        statusPayload.suitability?.promptApiStatus === 'readily'
      : current.llmAvailable;
    const patch = statusPayload ? this.buildLlmAvailabilityPatch(current, isUsable) : {};
    if (Object.keys(patch).length > 0) {
      this.updateDisposition(patch);
    }
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    const current = this.readBody();
    const patch = this.buildLlmAvailabilityPatch(current, true);
    if (Object.keys(patch).length > 0) {
      this.updateDisposition(patch);
    }
  }

  private handleLlmResponse(signal: Signal): void {
    const response = this.extractPayload<LlmResponseResult>(signal?.value);
    const current = this.readBody();
    if (response && current.isSynthesizing) {
      const profile = this.parseSynthesizedProfile(response.text, current.lastTier1Hits);
      const updateEvent: HippocampusPersonalityUpdated = {
        profile,
        directivesCount: profile.activeDirectives.length,
        source: profile.source,
        timestamp: profile.updatedAt,
      };
      this.updateDisposition({
        isSynthesizing: false,
        pendingSynthInferPayload: null,
        personalityProfile: profile,
        lastPersonalityUpdate: updateEvent,
      });
    }
  }

  private handleLlmError(signal: Signal): void {
    const err = this.extractPayload<LlmErrorDetail>(signal?.value);
    const current = this.readBody();
    if (err && current.isSynthesizing) {
      const profile = this.buildDeterministicProfile(current.lastTier1Hits);
      const updateEvent: HippocampusPersonalityUpdated = {
        profile,
        directivesCount: profile.activeDirectives.length,
        source: 'deterministic',
        timestamp: profile.updatedAt,
      };
      this.updateDisposition({
        isSynthesizing: false,
        pendingSynthInferPayload: null,
        personalityProfile: profile,
        lastPersonalityUpdate: updateEvent,
      });
    }
  }

  private readBody(): HippocampusBody {
    return { ...DEFAULT_HIPPOCAMPUS_BODY, ...(this.body ?? {}) };
  }

  private buildLlmAvailabilityPatch(current: HippocampusBody, isUsable: boolean): Partial<HippocampusBody> {
    let patch: Partial<HippocampusBody> = {};
    if (isUsable !== current.llmAvailable) {
      const readyPayload: HippocampusReadyResult = {
        embeddingsReady: current.embeddingsReady,
        llmAvailable: isUsable,
        embeddingsBackend: current.embeddingsBackend,
        timestamp: Date.now(),
      };
      patch = { llmAvailable: isUsable, lastReady: readyPayload };
    }
    return patch;
  }

  private buildConsolidationDispatchPatch(
    current: HippocampusBody,
    payload: HippocampusConsolidatePayload,
  ): Partial<HippocampusBody> {
    const tier1Set: readonly string[] = HIPPOCAMPUS_TIER1_DOMAINS;
    const tier1Impacted = payload.items.some(
      (item) => (item.topic && tier1Set.includes(item.topic)) || item.action === 'FORGET' || item.action === 'WEAKEN',
    );
    const indicesNeedingVectors: number[] = [];
    payload.items.forEach((item, index) => {
      const needsVector =
        Boolean(item.content && item.content.trim().length > 0) &&
        (item.action === 'CREATE_MEMORY' || item.action === 'UPDATE_MEMORY' || item.action === 'MERGE');
      if (needsVector) {
        indicesNeedingVectors.push(index);
      }
    });
    const batchReqId = payload.requestId ?? `hippo_batch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let patch: Partial<HippocampusBody>;
    if (indicesNeedingVectors.length === 0) {
      patch = {
        pendingTier1Refresh: current.pendingTier1Refresh || tier1Impacted,
        pendingFeedbackPayload: {
          requestId: batchReqId,
          sessionId: payload.sessionId ?? (current.sessionId || undefined),
          items: payload.items,
        },
      };
    } else {
      const firstIndex = indicesNeedingVectors[0] as number;
      const batch: PendingConsolidationBatch = {
        requestId: batchReqId,
        sessionId: payload.sessionId ?? (current.sessionId || undefined),
        items: payload.items,
        remainingIndices: indicesNeedingVectors,
      };
      const reqId = `hippo_consolidate_${Date.now()}_${firstIndex}`;
      const pendingReq: PendingEmbedRequest = { requestId: reqId, kind: 'consolidate', itemIndex: firstIndex };
      const targetItem = payload.items[firstIndex] as MemoryFeedbackItem;
      patch = {
        pendingTier1Refresh: current.pendingTier1Refresh || tier1Impacted,
        pendingConsolidationQueue: [...current.pendingConsolidationQueue, batch],
        pendingEmbedRequests: [...current.pendingEmbedRequests, pendingReq],
        pendingEmbedPayload: { requestId: reqId, text: targetItem.content ?? '', role: 'document' },
      };
    }
    return patch;
  }

  private buildEmbeddedUpsertPatch(
    current: HippocampusBody,
    remaining: PendingEmbedRequest[],
    match: PendingEmbedRequest,
    embedded: EmbeddingsEmbeddedResult,
  ): Partial<HippocampusBody> {
    const remember = match.remember;
    const patch: Partial<HippocampusBody> = remember
      ? {
          pendingEmbedRequests: remaining,
          pendingUpsertPayload: {
            requestId: remember.requestId ?? match.requestId,
            id: remember.id,
            content: remember.content,
            topic: remember.topic,
            importance: remember.importance,
            confidence: remember.confidence,
            vector: embedded.vector,
            strategy: embedded.strategy,
            tags: remember.tags,
            isNorm: remember.isNorm,
            canonicalName: remember.canonicalName,
            sessionId: remember.sessionId ?? (current.sessionId || undefined),
          },
        }
      : { pendingEmbedRequests: remaining };
    return patch;
  }

  private buildEmbeddedRecallPatch(
    current: HippocampusBody,
    remaining: PendingEmbedRequest[],
    match: PendingEmbedRequest,
    embedded: EmbeddingsEmbeddedResult,
  ): Partial<HippocampusBody> {
    const recall = match.recall;
    let patch: Partial<HippocampusBody> = { pendingEmbedRequests: remaining };
    if (recall) {
      const requestId = recall.requestId ?? match.requestId;
      const meta: PendingRecallMetadata = {
        requestId,
        purpose: recall.tier1Only ? 'personality' : 'turn',
        queryVector: embedded.vector,
        strategy: embedded.strategy,
      };
      patch = {
        pendingEmbedRequests: remaining,
        pendingRecallRequests: [...current.pendingRecallRequests, meta],
        pendingRecallDispatchPayload: {
          requestId,
          query: recall.query,
          queryVector: embedded.vector,
          strategy: embedded.strategy,
          sessionId: recall.sessionId ?? (current.sessionId || undefined),
          maxTokens: recall.maxTokens,
          tier1Only: recall.tier1Only,
        },
      };
    }
    return patch;
  }

  private advanceConsolidationQueue(
    remaining: PendingEmbedRequest[],
    queue: PendingConsolidationBatch[],
    head: PendingConsolidationBatch,
    itemIndex: number,
    embedded: EmbeddingsEmbeddedResult,
  ): Partial<HippocampusBody> {
    const updatedItems = [...head.items];
    const item = updatedItems[itemIndex];
    if (item) {
      updatedItems[itemIndex] = { ...item, vector: embedded.vector, strategy: embedded.strategy };
    }
    const nextIndices = head.remainingIndices.slice(1);
    let patch: Partial<HippocampusBody>;
    if (nextIndices.length === 0) {
      queue.shift();
      patch = {
        pendingEmbedRequests: remaining,
        pendingConsolidationQueue: queue,
        pendingFeedbackPayload: { requestId: head.requestId, sessionId: head.sessionId, items: updatedItems },
      };
    } else {
      const nextIndex = nextIndices[0] as number;
      queue[0] = { ...head, items: updatedItems, remainingIndices: nextIndices };
      const nextItem = updatedItems[nextIndex] as MemoryFeedbackItem;
      const reqId = `hippo_consolidate_${Date.now()}_${nextIndex}`;
      const nextReq: PendingEmbedRequest = { requestId: reqId, kind: 'consolidate', itemIndex: nextIndex };
      patch = {
        pendingEmbedRequests: [...remaining, nextReq],
        pendingConsolidationQueue: queue,
        pendingEmbedPayload: { requestId: reqId, text: nextItem.content ?? '', role: 'document' },
      };
    }
    return patch;
  }

  private buildEmbeddedConsolidatePatch(
    current: HippocampusBody,
    remaining: PendingEmbedRequest[],
    match: PendingEmbedRequest,
    embedded: EmbeddingsEmbeddedResult,
  ): Partial<HippocampusBody> {
    const queue = [...current.pendingConsolidationQueue];
    const head = queue[0];
    const patch =
      head && typeof match.itemIndex === 'number'
        ? this.advanceConsolidationQueue(remaining, queue, head, match.itemIndex, embedded)
        : { pendingEmbedRequests: remaining };
    return patch;
  }

  private buildTier1RefreshPatch(current: HippocampusBody): Partial<HippocampusBody> {
    const requestId = `hippo_tier1_${Date.now()}`;
    const meta: PendingRecallMetadata = { requestId, purpose: 'personality' };
    return {
      pendingTier1Refresh: false,
      pendingRecallRequests: [...current.pendingRecallRequests, meta],
      pendingRecallDispatchPayload: {
        requestId,
        query: HIPPOCAMPUS_DEFAULT_PERSONALITY_QUERY,
        sessionId: current.sessionId || undefined,
        maxTokens: HIPPOCAMPUS_RECALL_MAX_TOKENS,
        tier1Only: true,
      },
    };
  }

  private buildDeterministicProfile(tier1Hits: ScoredMemoryHit[]): PersonalityProfile {
    const identityHit = tier1Hits.find((item) => item.topic === 'identity' || item.topic === 'self');
    const prefHit = tier1Hits.find((item) => item.topic === 'preferences');
    const directives = tier1Hits
      .filter((item) => item.isNorm || item.topic === 'constraint')
      .map((item) => item.content.trim())
      .filter((text) => text.length > 0)
      .slice(0, HIPPOCAMPUS_MAX_DIRECTIVES);
    return {
      overridePersonality: identityHit ? identityHit.content : null,
      overrideTone: prefHit ? prefHit.content : null,
      overrideBehavior: directives[0] ?? null,
      activeDirectives: directives,
      source: 'deterministic',
      updatedAt: Date.now(),
    };
  }

  private createSynthesisTransitionPatch(
    current: HippocampusBody,
    tier1Hits: ScoredMemoryHit[],
    fingerprint: string,
  ): Partial<HippocampusBody> {
    let patch: Partial<HippocampusBody>;
    if (tier1Hits.length === 0) {
      const emptyProfile: PersonalityProfile = {
        overridePersonality: null,
        overrideTone: null,
        overrideBehavior: null,
        activeDirectives: [],
        source: 'deterministic',
        updatedAt: Date.now(),
      };
      patch = {
        lastTier1Hits: tier1Hits,
        lastTier1Fingerprint: fingerprint,
        personalityProfile: emptyProfile,
        lastPersonalityUpdate: { profile: emptyProfile, directivesCount: 0, source: 'deterministic', timestamp: emptyProfile.updatedAt },
      };
    } else if (current.llmAvailable && !current.isSynthesizing) {
      const promptLines = tier1Hits
        .map((hit) => `- [${hit.topic}${hit.isNorm ? '|norm' : ''}] ${hit.content}`)
        .join('\n')
        .slice(0, HIPPOCAMPUS_MAX_NANO_INPUT_CHARS);
      patch = {
        lastTier1Hits: tier1Hits,
        lastTier1Fingerprint: fingerprint,
        isSynthesizing: true,
        pendingSynthInferPayload: {
          prompt: `SessionLanguage: ${current.language}\nTier1Memories:\n${promptLines}`,
          intent: LlmIntent.FAST,
          language: current.language,
          responseConstraint: HIPPOCAMPUS_SYNTHESIZER_JSON_SCHEMA,
          useFreshClone: true,
          isolatedBridge: true,
        },
      };
    } else {
      const detProfile = this.buildDeterministicProfile(tier1Hits);
      patch = {
        lastTier1Hits: tier1Hits,
        lastTier1Fingerprint: fingerprint,
        personalityProfile: detProfile,
        lastPersonalityUpdate: {
          profile: detProfile,
          directivesCount: detProfile.activeDirectives.length,
          source: 'deterministic',
          timestamp: detProfile.updatedAt,
        },
      };
    }
    return patch;
  }

  private buildTier1SynthesisPatch(current: HippocampusBody, tier1Hits: ScoredMemoryHit[]): Partial<HippocampusBody> {
    const fingerprint = tier1Hits.map((hit) => `${hit.id}:${hit.updatedAt}`).join('|');
    const patch =
      fingerprint !== current.lastTier1Fingerprint
        ? this.createSynthesisTransitionPatch(current, tier1Hits, fingerprint)
        : { lastTier1Hits: tier1Hits };
    return patch;
  }

  private parseSynthesizedProfile(rawText: string, fallbackHits: ScoredMemoryHit[]): PersonalityProfile {
    let profile: PersonalityProfile | null = null;
    try {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      const parsedJson: unknown = jsonMatch ? JSON.parse(jsonMatch[0]) : null;
      const validated = parsedJson ? hippocampusSynthesizerOutputSchema.safeParse(parsedJson) : null;
      if (validated?.success) {
        profile = {
          overridePersonality: validated.data.overridePersonality,
          overrideTone: validated.data.overrideTone,
          overrideBehavior: validated.data.overrideBehavior,
          activeDirectives: validated.data.activeDirectives.slice(0, HIPPOCAMPUS_MAX_DIRECTIVES),
          source: 'nano',
          updatedAt: Date.now(),
        };
      }
    } catch {
      profile = null;
    }
    return profile ?? this.buildDeterministicProfile(fallbackHits);
  }

  private buildRecalledOutputPayload(
    result: MemoryRecalledResult,
    meta?: PendingRecallMetadata,
  ): HippocampusRecalledResult {
    const tier2Formatted = result.tier2.map((hit) => `- [${hit.topic}] ${hit.content}`).join('\n');
    const tier3Formatted = result.tier3.map((hit) => `- [${hit.topic}] ${hit.content}`).join('\n');
    return {
      requestId: result.requestId,
      purpose: meta?.purpose ?? 'turn',
      query: result.query,
      tier1: result.tier1,
      tier2: result.tier2,
      tier3: result.tier3,
      tier2Formatted,
      tier3Formatted,
      ...(meta?.queryVector ? { queryVector: meta.queryVector } : {}),
      ...(meta?.strategy ? { strategy: meta.strategy } : {}),
      estimatedTokens: result.estimatedTokens,
      timestamp: result.timestamp,
    };
  }

  private buildError(operation: string, message: string, requestId?: string): HippocampusError {
    return { ...(requestId ? { requestId } : {}), operation, message, timestamp: Date.now() };
  }

  @onDispositionPresent<{ timestamp: number }>('pendingPreparePayload')
  private onPreparePresent(): void {
    this.pulse(EmbeddingsSignalType.PREPARE, {});
  }

  @onDispositionPresent<HippocampusBody['pendingLlmCreateSessionPayload']>('pendingLlmCreateSessionPayload')
  private onCreateSessionLlmPresent(payload: NonNullable<HippocampusBody['pendingLlmCreateSessionPayload']>): void {
    this.pulse(LlmSignalType.CREATE_SESSION, payload);
  }

  @onDispositionPresent<HippocampusBody['pendingEmbedPayload']>('pendingEmbedPayload')
  private onEmbedPresent(payload: NonNullable<HippocampusBody['pendingEmbedPayload']>): void {
    this.pulse(EmbeddingsSignalType.EMBED, payload);
  }

  @onDispositionPresent<HippocampusBody['pendingUpsertPayload']>('pendingUpsertPayload')
  private onUpsertPresent(payload: NonNullable<HippocampusBody['pendingUpsertPayload']>): void {
    this.pulse(EmbeddingSearchSignalType.MEMORY_UPSERT, payload);
  }

  @onDispositionPresent<HippocampusBody['pendingFeedbackPayload']>('pendingFeedbackPayload')
  private onFeedbackPresent(payload: NonNullable<HippocampusBody['pendingFeedbackPayload']>): void {
    this.pulse(EmbeddingSearchSignalType.MEMORY_FEEDBACK, payload);
  }

  @onDispositionPresent<HippocampusBody['pendingRecallDispatchPayload']>('pendingRecallDispatchPayload')
  private onRecallDispatchPresent(
    payload: NonNullable<HippocampusBody['pendingRecallDispatchPayload']>,
  ): void {
    this.pulse(EmbeddingSearchSignalType.MEMORY_RECALL, payload);
  }

  @onDispositionPresent<HippocampusBody['pendingSynthInferPayload']>('pendingSynthInferPayload')
  private onSynthInferPresent(payload: NonNullable<HippocampusBody['pendingSynthInferPayload']>): void {
    this.pulse(LlmSignalType.INFER, payload);
  }

  @onDispositionPresent<HippocampusReadyResult>('lastReady')
  private onReadyPresent(payload: HippocampusReadyResult): void {
    this.pulse(SignalType.READY, payload);
  }

  @onDispositionPresent<HippocampusRecalledResult>('lastRecalled')
  private onRecalledPresent(payload: HippocampusRecalledResult): void {
    this.pulse(SignalType.RECALLED, payload);
  }

  @onDispositionPresent<HippocampusPersonalityUpdated>('lastPersonalityUpdate')
  private onPersonalityPresent(payload: HippocampusPersonalityUpdated): void {
    this.pulse(SignalType.PERSONALITY_UPDATED, payload);
  }

  @onDispositionPresent<HippocampusConsolidatedResult>('lastConsolidated')
  private onConsolidatedPresent(payload: HippocampusConsolidatedResult): void {
    this.pulse(SignalType.CONSOLIDATED, payload);
  }

  @onDispositionPresent<HippocampusError>('lastError')
  private onErrorPresent(payload: HippocampusError): void {
    this.pulse(SignalType.ERROR, payload);
  }
}

export default OffscreenHippocampusUca;
