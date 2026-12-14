import {
  type Cooky,
  type Disposition,
  type Signal,
  Uca,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import { OffscreenStreamPipeline } from '@nhiko/capability-stream-pipeline/engine/offscreen';
import {
  DataType as StreamPipelineDataType,
  SignalType as StreamPipelineSignalType,
} from '@nhiko/capability-stream-pipeline/constants';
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
  MemoryRecalledResult,
  MemoryStoredResult,
} from '@nhiko/capability-embedding-search/types';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  DataType as LlmDataType,
  LlmRoutingPolicy,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import type { LlmErrorDetail, LlmResponseResult, LlmStatusResult } from '@nhiko/uca-llm/types';
import {
  DEFAULT_HIPPOCAMPUS_BODY,
  DataType,
  HIPPOCAMPUS_AIM,
  HIPPOCAMPUS_DEFAULT_PERSONALITY_QUERY,
  HIPPOCAMPUS_RECALL_MAX_TOKENS,
  HIPPOCAMPUS_STREAM_MAX_BUFFERED,
  HIPPOCAMPUS_SYNTHESIZER_SYSTEM_PROMPT,
  HIPPOCAMPUS_TIER1_DOMAINS,
  HIPPOCAMPUS_TRANSFORM_TIMEOUT_MS,
  HIPPOCAMPUS_UCA_ID,
  HIPPOCAMPUS_WRITE_TIMEOUT_MS,
  SignalType,
} from '../constants.mjs';
import {
  buildDeterministicProfile,
  buildEmbeddedMatchPatch,
  buildHippocampusError,
  buildLlmAvailabilityPatch,
  buildPipelineErrorPatch,
  buildPipelineProcessPatch,
  buildPipelineWritePatch,
  buildRecalledOutputPayload,
  buildTier1RefreshEnqueuePayload,
  buildTier1SynthesisPatch,
  isOwnPipelineSignal,
  nextHippocampusRequestId,
  parseSynthesizedProfile,
  resolveRecallPurpose,
} from '../helpers.mjs';
import {
  hippocampusConsolidatePayloadSchema,
  hippocampusHydratePayloadSchema,
  hippocampusQueuedOpSchema,
  hippocampusRecallPayloadSchema,
  hippocampusRememberPayloadSchema,
} from '../schema.mjs';
import type {
  HippocampusActivePipelineOp,
  HippocampusBody,
  HippocampusConsolidatedResult,
  HippocampusError,
  HippocampusHydratePayload,
  HippocampusPersonalityUpdated,
  HippocampusQueuedOp,
  HippocampusReadyResult,
  HippocampusRecalledResult,
  StreamPipelineDrainedEvent,
  StreamPipelineErrorEvent,
  StreamPipelineProcessEvent,
  StreamPipelineWriteEvent,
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
      StreamPipelineSignalType.PROCESS,
      StreamPipelineSignalType.WRITE,
      StreamPipelineSignalType.DRAINED,
      StreamPipelineSignalType.ERROR,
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
      { signal: SignalType.HYDRATE, type: DataType.HYDRATE_PAYLOAD, schema: hippocampusHydratePayloadSchema, description: 'Prepare shared embeddings, configure pipeline and local Nano synthesizer, and hydrate Tier-1 personality', handler: OffscreenHippocampusUca.prototype.handleHydrate },
      { signal: SignalType.REMEMBER, type: DataType.REMEMBER_PAYLOAD, schema: hippocampusRememberPayloadSchema, description: 'Enqueue a cognitive memory upsert into StreamPipeline', handler: OffscreenHippocampusUca.prototype.handleRemember },
      { signal: SignalType.CONSOLIDATE, type: DataType.CONSOLIDATE_PAYLOAD, schema: hippocampusConsolidatePayloadSchema, description: 'Enqueue a Cingulate consolidation batch into StreamPipeline', handler: OffscreenHippocampusUca.prototype.handleConsolidate },
      { signal: SignalType.RECALL, type: DataType.RECALL_PAYLOAD, schema: hippocampusRecallPayloadSchema, description: 'Enqueue a 3-tier cognitive memory recall into StreamPipeline', handler: OffscreenHippocampusUca.prototype.handleRecall },
      { signal: StreamPipelineSignalType.PROCESS, type: StreamPipelineDataType.PROCESS_EVENT, description: 'Transform active pipeline item by embedding required text or passing skipEmbed fast path', handler: OffscreenHippocampusUca.prototype.handlePipelineProcess },
      { signal: StreamPipelineSignalType.WRITE, type: StreamPipelineDataType.WRITE_EVENT, description: 'Dispatch transformed active pipeline item to IndexedDB EmbeddingSearch', handler: OffscreenHippocampusUca.prototype.handlePipelineWrite },
      { signal: StreamPipelineSignalType.DRAINED, type: StreamPipelineDataType.DRAINED_EVENT, description: 'Flush transient pipeline slots after item drains cleanly', handler: OffscreenHippocampusUca.prototype.handlePipelineDrained },
      { signal: StreamPipelineSignalType.ERROR, type: StreamPipelineDataType.ERROR_EVENT, description: 'Recover from pipeline stage failure or watchdog timeout preserving caller requestId', handler: OffscreenHippocampusUca.prototype.handlePipelineError },
      { signal: EmbeddingsSignalType.READY, type: EmbeddingsDataType.READY_RESULT, description: 'Track shared embeddings worker readiness and active vector strategy', handler: OffscreenHippocampusUca.prototype.handleEmbeddingsReady },
      { signal: EmbeddingsSignalType.EMBEDDED, type: EmbeddingsDataType.EMBEDDED_RESULT, description: 'Receive encoded vector for activeEmbedRequestId and advance transform stage', handler: OffscreenHippocampusUca.prototype.handleEmbeddingsEmbedded },
      { signal: EmbeddingsSignalType.ERROR, type: EmbeddingsDataType.ERROR_RESULT, description: 'Fail matching active transform or surface prepare errors without aborting unrelated ops', handler: OffscreenHippocampusUca.prototype.handleEmbeddingsError },
      { signal: EmbeddingSearchSignalType.MEMORY_STORED, type: EmbeddingSearchDataType.MEMORY_STORED_RESULT, description: 'Acknowledge memory-upsert write completion and enqueue decoupled Tier-1 refresh when impacted', handler: OffscreenHippocampusUca.prototype.handleMemoryStored },
      { signal: EmbeddingSearchSignalType.MEMORY_CONSOLIDATED, type: EmbeddingSearchDataType.MEMORY_CONSOLIDATED_RESULT, description: 'Emit consolidation summary, acknowledge write completion, and enqueue decoupled Tier-1 refresh if impacted', handler: OffscreenHippocampusUca.prototype.handleMemoryConsolidated },
      { signal: EmbeddingSearchSignalType.MEMORY_RECALLED, type: EmbeddingSearchDataType.MEMORY_RECALLED_RESULT, description: 'Route 3-tier recall hits, acknowledge write completion, and trigger out-of-band Nano synthesis on Tier-1 changes', handler: OffscreenHippocampusUca.prototype.handleMemoryRecalled },
      { signal: EmbeddingSearchSignalType.ERROR, type: EmbeddingSearchDataType.ERROR_RESULT, description: 'Fail matching active write stage or propagate IndexedDB cognitive memory error safely', handler: OffscreenHippocampusUca.prototype.handleEmbeddingSearchError },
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
      { signal: StreamPipelineSignalType.CONFIGURE, type: StreamPipelineDataType.CONFIGURE_PAYLOAD, description: 'Configure Hippocampus StreamPipeline buffer and stage watchdogs' },
      { signal: StreamPipelineSignalType.ENQUEUE, type: StreamPipelineDataType.ENQUEUE_PAYLOAD, description: 'Enqueue sequential memory operation into Hippocampus StreamPipeline' },
      { signal: StreamPipelineSignalType.TRANSFORMED, type: StreamPipelineDataType.TRANSFORMED_PAYLOAD, description: 'Resolve active StreamPipeline TransformStream stage' },
      { signal: StreamPipelineSignalType.WRITTEN, type: StreamPipelineDataType.WRITTEN_PAYLOAD, description: 'Acknowledge active StreamPipeline WritableStream stage completion' },
      { signal: StreamPipelineSignalType.FAIL, type: StreamPipelineDataType.FAIL_PAYLOAD, description: 'Abort active StreamPipeline stage cleanly and unlock next buffered operation' },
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
      this.addToCatalog(OffscreenStreamPipeline, { source: `${this.id}:${OffscreenStreamPipeline.__ID__}` }),
      this.addToCatalog(OffscreenEmbeddings, { source: `${this.id}:${OffscreenEmbeddings.__ID__}` }),
      this.addToCatalog(OffscreenEmbeddingSearch, { source: `${this.id}:${OffscreenEmbeddingSearch.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
    ];
  }

  public override denervate(): void {
    super.denervate();
    for (const child of this.registry.values()) {
      child.denervate();
    }
  }

  private handleHydrate(signal: Signal): void {
    const parsed = hippocampusHydratePayloadSchema.safeParse(signal?.value ?? {});
    const data: HippocampusHydratePayload = parsed.success ? parsed.data : {};
    const current = this.readBody();
    const sessionId = data.sessionId ?? current.sessionId;
    const language = data.language ?? current.language;
    const now = Date.now();
    const requestId = nextHippocampusRequestId('hippo_hydrate');
    const cleared = this.buildClearedPendingSlotsPatch();
    const queuedOp: HippocampusQueuedOp = {
      kind: 'recall',
      requestId,
      purpose: 'hydrate',
      skipEmbed: true,
      recall: {
        requestId,
        query: data.query ?? HIPPOCAMPUS_DEFAULT_PERSONALITY_QUERY,
        sessionId: sessionId || undefined,
        maxTokens: HIPPOCAMPUS_RECALL_MAX_TOKENS,
        tier1Only: false,
      },
    };
    this.updateDisposition({
      ...current,
      ...cleared,
      sessionId,
      language,
      pendingPreparePayload: { timestamp: now },
      pendingPipelineConfigurePayload: {
        initialPaused: false,
        maxBuffered: HIPPOCAMPUS_STREAM_MAX_BUFFERED,
        transformTimeoutMs: HIPPOCAMPUS_TRANSFORM_TIMEOUT_MS,
        writeTimeoutMs: HIPPOCAMPUS_WRITE_TIMEOUT_MS,
      },
      pendingLlmCreateSessionPayload: {
        policy: LlmRoutingPolicy.LOCAL_ONLY,
        systemInstruction: HIPPOCAMPUS_SYNTHESIZER_SYSTEM_PROMPT,
        language,
        isolatedBridge: true,
      },
      pendingPipelineEnqueuePayload: { item: queuedOp },
    });
  }

  private handleRemember(signal: Signal): void {
    const parsed = hippocampusRememberPayloadSchema.safeParse(signal?.value ?? {});
    let outSignal: string = SignalType.ERROR;
    let outPayload: unknown;
    if (parsed.success) {
      const item = parsed.data;
      const requestId = item.requestId ?? nextHippocampusRequestId('hippo_mem');
      const queuedOp: HippocampusQueuedOp = {
        kind: 'remember',
        requestId,
        remember: { ...item, requestId },
      };
      outSignal = StreamPipelineSignalType.ENQUEUE;
      outPayload = { item: queuedOp };
    } else {
      outPayload = buildHippocampusError('remember', parsed.error.message);
    }
    this.pulse(outSignal, outPayload);
  }

  private handleConsolidate(signal: Signal): void {
    const parsed = hippocampusConsolidatePayloadSchema.safeParse(signal?.value ?? {});
    let outSignal: string = SignalType.ERROR;
    let outPayload: unknown;
    if (parsed.success) {
      const payload = parsed.data;
      const requestId = payload.requestId ?? nextHippocampusRequestId('hippo_batch');
      const queuedOp: HippocampusQueuedOp = {
        kind: 'consolidate',
        requestId,
        consolidate: { ...payload, requestId },
      };
      outSignal = StreamPipelineSignalType.ENQUEUE;
      outPayload = { item: queuedOp };
    } else {
      outPayload = buildHippocampusError('consolidate', parsed.error.message);
    }
    this.pulse(outSignal, outPayload);
  }

  private handleRecall(signal: Signal): void {
    const parsed = hippocampusRecallPayloadSchema.safeParse(signal?.value ?? {});
    let outSignal: string = SignalType.ERROR;
    let outPayload: unknown;
    if (parsed.success) {
      const payload = parsed.data;
      const requestId = payload.requestId ?? nextHippocampusRequestId('hippo_recall');
      const queuedOp: HippocampusQueuedOp = {
        kind: 'recall',
        requestId,
        purpose: payload.tier1Only ? 'personality' : 'turn',
        recall: { ...payload, requestId },
        skipEmbed: payload.tier1Only,
      };
      outSignal = StreamPipelineSignalType.ENQUEUE;
      outPayload = { item: queuedOp };
    } else {
      outPayload = buildHippocampusError('recall', parsed.error.message);
    }
    this.pulse(outSignal, outPayload);
  }

  private handlePipelineProcess(signal: Signal): void {
    const event = this.extractPayload<StreamPipelineProcessEvent>(signal?.value);
    const isOwn = isOwnPipelineSignal(this.id, signal);
    if (event && isOwn) {
      const parsed = hippocampusQueuedOpSchema.safeParse(event.item);
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch = parsed.success
        ? buildPipelineProcessPatch(event.id, parsed.data)
        : {
            activePipelineOp: null,
            pendingPipelineFailPayload: { id: event.id, stage: 'transform' as const, reason: parsed.error.message },
          };
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handlePipelineWrite(signal: Signal): void {
    const event = this.extractPayload<StreamPipelineWriteEvent>(signal?.value);
    const isOwn = isOwnPipelineSignal(this.id, signal);
    const current = this.readBody();
    const outputOp = (event?.output as { op?: HippocampusActivePipelineOp } | undefined)?.op;
    const activeOp = current.activePipelineOp;
    const op = outputOp ?? activeOp;
    const matchesActive = Boolean(event && op && activeOp && activeOp.pipelineId === event.id);
    if (isOwn && matchesActive && op) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch = buildPipelineWritePatch(current, op);
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handlePipelineDrained(signal: Signal): void {
    const event = this.extractPayload<StreamPipelineDrainedEvent>(signal?.value);
    const isOwn = isOwnPipelineSignal(this.id, signal);
    const current = this.readBody();
    const clearsStaleActive = Boolean(event && current.activePipelineOp?.pipelineId === event.id);
    if (isOwn && (clearsStaleActive || this.hasPendingTransientSlots(current))) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const activePatch = clearsStaleActive ? { activePipelineOp: null } : {};
      this.updateDisposition({ ...cleared, ...activePatch });
    }
  }

  private handlePipelineError(signal: Signal): void {
    const payload = this.extractPayload<StreamPipelineErrorEvent>(signal?.value);
    const isOwn = isOwnPipelineSignal(this.id, signal);
    if (payload && isOwn) {
      const current = this.readBody();
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch = buildPipelineErrorPatch(current, payload);
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleEmbeddingsReady(signal: Signal): void {
    const result = this.extractPayload<EmbeddingsReadyResult>(signal?.value);
    const current = this.readBody();
    if (result) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const readyPayload: HippocampusReadyResult = {
        embeddingsReady: true,
        llmAvailable: current.llmAvailable,
        embeddingsBackend: result.backend,
        timestamp: Date.now(),
      };
      this.updateDisposition({
        ...cleared,
        embeddingsReady: true,
        embeddingsBackend: result.backend,
        lastReady: readyPayload,
      });
    }
  }

  private handleEmbeddingsEmbedded(signal: Signal): void {
    const result = this.extractPayload<EmbeddingsEmbeddedResult>(signal?.value);
    const current = this.readBody();
    const activeOp = current.activePipelineOp;
    const matchesActive = Boolean(
      result && activeOp && result.requestId && result.requestId === activeOp.activeEmbedRequestId,
    );
    if (matchesActive && result && activeOp) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch = buildEmbeddedMatchPatch(activeOp, result);
      this.updateDisposition({ ...cleared, ...patch });
    } else if (this.hasPendingTransientSlots(current)) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared });
    }
  }

  private handleEmbeddingsError(signal: Signal): void {
    const err = this.extractPayload<EmbeddingsError>(signal?.value);
    const current = this.readBody();
    const activeOp = current.activePipelineOp;
    if (err) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const matchesActiveEmbed = Boolean(
        activeOp && err.requestId && err.requestId === activeOp.activeEmbedRequestId,
      );
      const fallbackErr = buildHippocampusError(`embeddings.${err.operation}`, err.message, err.requestId);
      const patch: Partial<HippocampusBody> =
        matchesActiveEmbed && activeOp
          ? { pendingPipelineFailPayload: { id: activeOp.pipelineId, stage: 'transform', reason: err.message } }
          : { lastError: fallbackErr };
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleMemoryStored(signal: Signal): void {
    const stored = this.extractPayload<MemoryStoredResult>(signal?.value);
    const current = this.readBody();
    const patch = this.buildMemoryStoredPatch(current, stored);
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleMemoryConsolidated(signal: Signal): void {
    const result = this.extractPayload<MemoryConsolidatedResult>(signal?.value);
    const current = this.readBody();
    const patch = result ? this.buildMemoryConsolidatedPatch(current, result) : null;
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleMemoryRecalled(signal: Signal): void {
    const result = this.extractPayload<MemoryRecalledResult>(signal?.value);
    const current = this.readBody();
    const patch = result ? this.buildMemoryRecalledPatch(current, result) : null;
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleEmbeddingSearchError(signal: Signal): void {
    const err = this.extractPayload<EmbeddingSearchError>(signal?.value);
    const current = this.readBody();
    const activeOp = current.activePipelineOp;
    if (err) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const matchesActiveOp = Boolean(
        activeOp && (!err.requestId || err.requestId === activeOp.requestId),
      );
      const fallbackErr = buildHippocampusError(`memory.${err.operation}`, err.message, err.requestId);
      const patch: Partial<HippocampusBody> =
        matchesActiveOp && activeOp
          ? { pendingPipelineFailPayload: { id: activeOp.pipelineId, stage: 'write', reason: err.message } }
          : { lastError: fallbackErr };
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleLlmStatus(signal: Signal): void {
    const statusPayload = this.extractPayload<LlmStatusResult>(signal?.value);
    const current = this.readBody();
    const isUsable = statusPayload
      ? statusPayload.status === 'ready' ||
        statusPayload.suitability?.promptApiStatus === 'readily'
      : current.llmAvailable;
    const patch = statusPayload ? buildLlmAvailabilityPatch(current, isUsable) : {};
    const shouldFlush = Object.keys(patch).length > 0 || this.hasPendingTransientSlots(current);
    if (shouldFlush) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    const current = this.readBody();
    const patch = buildLlmAvailabilityPatch(current, true);
    const shouldFlush = Object.keys(patch).length > 0 || this.hasPendingTransientSlots(current);
    if (shouldFlush) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleLlmResponse(signal: Signal): void {
    const response = this.extractPayload<LlmResponseResult>(signal?.value);
    const current = this.readBody();
    if (response && current.isSynthesizing) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const profile = parseSynthesizedProfile(response.text, current.lastTier1Hits);
      const updateEvent: HippocampusPersonalityUpdated = {
        profile,
        directivesCount: profile.activeDirectives.length,
        source: profile.source,
        timestamp: profile.updatedAt,
      };
      this.updateDisposition({
        ...cleared,
        isSynthesizing: false,
        lastPersonalityUpdate: updateEvent,
      });
    } else if (this.hasPendingTransientSlots(current)) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared });
    }
  }

  private handleLlmError(signal: Signal): void {
    const err = this.extractPayload<LlmErrorDetail>(signal?.value);
    const current = this.readBody();
    if (err && current.isSynthesizing) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const profile = buildDeterministicProfile(current.lastTier1Hits);
      const updateEvent: HippocampusPersonalityUpdated = {
        profile,
        directivesCount: profile.activeDirectives.length,
        source: 'deterministic',
        timestamp: profile.updatedAt,
      };
      this.updateDisposition({
        ...cleared,
        isSynthesizing: false,
        lastPersonalityUpdate: updateEvent,
      });
    } else if (this.hasPendingTransientSlots(current)) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared });
    }
  }

  private readBody(): HippocampusBody {
    return { ...DEFAULT_HIPPOCAMPUS_BODY, ...(this.body ?? {}) };
  }

  private buildClearedPendingSlotsPatch(): Partial<HippocampusBody> {
    return {
      pendingPreparePayload: null,
      pendingPipelineConfigurePayload: null,
      pendingPipelineEnqueuePayload: null,
      pendingPipelineTransformedPayload: null,
      pendingPipelineWrittenPayload: null,
      pendingPipelineFailPayload: null,
      pendingLlmCreateSessionPayload: null,
      pendingEmbedPayload: null,
      pendingUpsertPayload: null,
      pendingFeedbackPayload: null,
      pendingRecallDispatchPayload: null,
      pendingSynthInferPayload: null,
      lastReady: null,
      lastRecalled: null,
      lastPersonalityUpdate: null,
      lastConsolidated: null,
      lastError: null,
    };
  }

  private hasPendingTransientSlots(current: HippocampusBody): boolean {
    return Boolean(
      current.pendingPreparePayload ||
        current.pendingPipelineConfigurePayload ||
        current.pendingPipelineEnqueuePayload ||
        current.pendingPipelineTransformedPayload ||
        current.pendingPipelineWrittenPayload ||
        current.pendingPipelineFailPayload ||
        current.pendingLlmCreateSessionPayload ||
        current.pendingEmbedPayload ||
        current.pendingUpsertPayload ||
        current.pendingFeedbackPayload ||
        current.pendingRecallDispatchPayload ||
        current.pendingSynthInferPayload ||
        current.lastReady ||
        current.lastRecalled ||
        current.lastPersonalityUpdate ||
        current.lastConsolidated ||
        current.lastError,
    );
  }

  private buildMemoryStoredPatch(
    current: HippocampusBody,
    stored?: MemoryStoredResult,
  ): Partial<HippocampusBody> | null {
    const activeOp = current.activePipelineOp;
    const matchesRemember = Boolean(
      stored &&
        activeOp &&
        activeOp.kind === 'remember' &&
        (!stored.requestId || stored.requestId === activeOp.requestId),
    );
    const tier1Set: readonly string[] = HIPPOCAMPUS_TIER1_DOMAINS;
    const touchesTier1 =
      Boolean(stored && tier1Set.includes(stored.record.topic)) ||
      (matchesRemember && Boolean(activeOp?.tier1Impacted));
    let patch: Partial<HippocampusBody> | null = null;
    if (matchesRemember || touchesTier1 || this.hasPendingTransientSlots(current)) {
      const tier1Enqueue = touchesTier1 ? buildTier1RefreshEnqueuePayload(current) : undefined;
      patch = {
        ...(matchesRemember && activeOp
          ? { activePipelineOp: null, pendingPipelineWrittenPayload: { id: activeOp.pipelineId } }
          : {}),
        ...(tier1Enqueue ? { pendingPipelineEnqueuePayload: tier1Enqueue } : {}),
      };
    }
    return patch;
  }

  private buildMemoryConsolidatedPatch(
    current: HippocampusBody,
    result: MemoryConsolidatedResult,
  ): Partial<HippocampusBody> | null {
    const activeOp = current.activePipelineOp;
    const matchesConsolidate = Boolean(
      activeOp && activeOp.kind === 'consolidate' && (!result.requestId || result.requestId === activeOp.requestId),
    );
    const isStaleOtherOp = Boolean(activeOp && !matchesConsolidate && result.requestId);
    let patch: Partial<HippocampusBody> | null = null;
    if (!isStaleOtherOp) {
      const consolidatedPayload: HippocampusConsolidatedResult = {
        requestId: result.requestId,
        appliedCount: result.appliedCount,
        createdIds: result.createdIds,
        updatedIds: result.updatedIds,
        forgottenIds: result.forgottenIds,
        totalMemories: result.totalMemories,
        timestamp: result.timestamp,
      };
      const tier1Impacted = matchesConsolidate && Boolean(activeOp?.tier1Impacted);
      const tier1Enqueue = tier1Impacted ? buildTier1RefreshEnqueuePayload(current) : undefined;
      patch = {
        ...(matchesConsolidate && activeOp
          ? { activePipelineOp: null, pendingPipelineWrittenPayload: { id: activeOp.pipelineId } }
          : {}),
        ...(tier1Enqueue ? { pendingPipelineEnqueuePayload: tier1Enqueue } : {}),
        lastConsolidated: consolidatedPayload,
      };
    } else if (this.hasPendingTransientSlots(current)) {
      patch = {};
    }
    return patch;
  }

  private buildMemoryRecalledPatch(
    current: HippocampusBody,
    result: MemoryRecalledResult,
  ): Partial<HippocampusBody> | null {
    const activeOp = current.activePipelineOp;
    const matchesActive = Boolean(
      activeOp && activeOp.kind === 'recall' && (!result.requestId || result.requestId === activeOp.requestId),
    );
    const isStaleOtherOp = Boolean(activeOp && !matchesActive && result.requestId);
    let patch: Partial<HippocampusBody> | null = null;
    if (!isStaleOtherOp) {
      const purpose = resolveRecallPurpose(result, activeOp, matchesActive);
      const tier1Patch = buildTier1SynthesisPatch(current, result.tier1);
      const isTurnPurpose = purpose !== 'personality';
      const recalledPayload = isTurnPurpose
        ? buildRecalledOutputPayload(result, purpose, activeOp, matchesActive)
        : undefined;
      patch = {
        ...(matchesActive && activeOp
          ? { activePipelineOp: null, pendingPipelineWrittenPayload: { id: activeOp.pipelineId } }
          : {}),
        ...tier1Patch,
        ...(recalledPayload ? { lastRecalled: recalledPayload } : {}),
      };
    } else if (this.hasPendingTransientSlots(current)) {
      patch = {};
    }
    return patch;
  }

  @onDispositionPresent<{ timestamp: number }>('pendingPreparePayload')
  private onPreparePresent(): void {
    this.pulse(EmbeddingsSignalType.PREPARE, {});
  }

  @onDispositionPresent<HippocampusBody['pendingPipelineConfigurePayload']>('pendingPipelineConfigurePayload')
  private onPipelineConfigurePresent(
    payload: NonNullable<HippocampusBody['pendingPipelineConfigurePayload']>,
  ): void {
    this.pulse(StreamPipelineSignalType.CONFIGURE, payload);
  }

  @onDispositionPresent<HippocampusBody['pendingPipelineEnqueuePayload']>('pendingPipelineEnqueuePayload')
  private onPipelineEnqueuePresent(
    payload: NonNullable<HippocampusBody['pendingPipelineEnqueuePayload']>,
  ): void {
    this.pulse(StreamPipelineSignalType.ENQUEUE, payload);
  }

  @onDispositionPresent<HippocampusBody['pendingPipelineTransformedPayload']>('pendingPipelineTransformedPayload')
  private onPipelineTransformedPresent(
    payload: NonNullable<HippocampusBody['pendingPipelineTransformedPayload']>,
  ): void {
    this.pulse(StreamPipelineSignalType.TRANSFORMED, payload);
  }

  @onDispositionPresent<HippocampusBody['pendingPipelineWrittenPayload']>('pendingPipelineWrittenPayload')
  private onPipelineWrittenPresent(
    payload: NonNullable<HippocampusBody['pendingPipelineWrittenPayload']>,
  ): void {
    this.pulse(StreamPipelineSignalType.WRITTEN, payload);
  }

  @onDispositionPresent<HippocampusBody['pendingPipelineFailPayload']>('pendingPipelineFailPayload')
  private onPipelineFailPresent(payload: NonNullable<HippocampusBody['pendingPipelineFailPayload']>): void {
    this.pulse(StreamPipelineSignalType.FAIL, payload);
  }

  @onDispositionPresent<HippocampusBody['pendingLlmCreateSessionPayload']>('pendingLlmCreateSessionPayload')
  private onCreateSessionLlmPresent(
    payload: NonNullable<HippocampusBody['pendingLlmCreateSessionPayload']>,
  ): void {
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
