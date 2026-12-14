import {
  type Cooky,
  type Disposition,
  type Signal,
  Uca,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import { z } from 'zod';
import { MEMORY_TIER1_DOMAINS } from '@nhiko/capability-embedding-search/constants';
import { memoryDomainSchema } from '@nhiko/capability-embedding-search/schema';
import type { MemoryFeedbackItem } from '@nhiko/capability-embedding-search/types';
import { OffscreenStreamPipeline } from '@nhiko/capability-stream-pipeline/engine/offscreen';
import {
  DataType as StreamPipelineDataType,
  SignalType as StreamPipelineSignalType,
} from '@nhiko/capability-stream-pipeline/constants';
import {
  streamPipelineDrainedEventSchema,
  streamPipelineEnqueuePayloadSchema,
  streamPipelineErrorEventSchema,
  streamPipelineProcessEventSchema,
  streamPipelineWriteEventSchema,
} from '@nhiko/capability-stream-pipeline/schema';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  DataType as LlmDataType,
  LlmDriver,
  LlmIntent,
  LlmProvider,
  LlmRoutingPolicy,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import type {
  LlmErrorDetail,
  LlmResponseResult,
  LlmSessionCreatedResult,
  LlmStatusResult,
} from '@nhiko/uca-llm/types';
import {
  CINGULATE_AIM,
  CINGULATE_ANALYST_TEMPERATURE,
  CINGULATE_ANALYST_TOP_K,
  CINGULATE_AUDIT_JSON_SCHEMA,
  CINGULATE_COOLDOWN_MS,
  CINGULATE_DEFAULT_TOPIC_BY_EVENT,
  CINGULATE_EVALUATOR_JSON_SCHEMA,
  CINGULATE_EVAL_PRIORITY_BY_EVENT,
  CINGULATE_IMPROVER_TEMPERATURE,
  CINGULATE_IMPROVER_TOP_K,
  CINGULATE_MAX_ITEMS_PER_EVAL,
  CINGULATE_MAX_KNOWN_MEMORY_IDS,
  CINGULATE_MAX_TRACE_ENTRIES,
  CINGULATE_MAX_TRACE_LINE_CHARS,
  CINGULATE_MIN_CONFIDENCE,
  CINGULATE_STREAM_MAX_BUFFERED,
  CINGULATE_TRANSFORM_TIMEOUT_MS,
  CINGULATE_UCA_ID,
  CINGULATE_WRITE_TIMEOUT_MS,
  DEFAULT_CINGULATE_BODY,
  DataType,
  SignalType,
} from '../constants.mjs';
import {
  CINGULATE_ANALYST_SYSTEM_PROMPT,
  CINGULATE_IMPROVER_SYSTEM_PROMPT,
} from '../prompts.mjs';
import {
  cingulateAuditOutputSchema,
  cingulateCancelPayloadSchema,
  cingulateConfigurePayloadSchema,
  cingulateEvaluatePayloadSchema,
  cingulateFeedbackResultSchema,
  cingulateNanoItemSchema,
  cingulateQueuedEpisodeSchema,
  cingulateSetGatePayloadSchema,
  cingulateTraceAppendPayloadSchema,
  cingulateWriteAckPayloadSchema,
} from '../schema.mjs';
import type {
  CingulateAuditOutput,
  CingulateBody,
  CingulateConfigurePayload,
  CingulateError,
  CingulateEvaluatePayload,
  CingulateEvaluatedResult,
  CingulateFeedbackResult,
  CingulateKnownMemoryEntry,
  CingulateNanoItem,
  CingulateQueuedEpisode,
  CingulateReadyResult,
  CingulateTraceAppendPayload,
  CingulateWriteAckPayload,
} from '../types.mjs';

type StreamPipelineEnqueuePayload = z.infer<typeof streamPipelineEnqueuePayloadSchema>;
type StreamPipelineErrorEvent = z.infer<typeof streamPipelineErrorEventSchema>;

export class OffscreenCingulateUca extends Uca<CingulateBody> {
  public static readonly __ID__: string = CINGULATE_UCA_ID;
  public static readonly AIM: string = CINGULATE_AIM;

  public static override disposition: Disposition<CingulateBody> = {
    aim: {
      description: CINGULATE_AIM,
      body: {} as CingulateBody,
    },
    reactTo: [
      SignalType.CONFIGURE,
      SignalType.TRACE_APPEND,
      SignalType.EVALUATE,
      SignalType.SET_GATE,
      SignalType.WRITE_ACK,
      SignalType.CANCEL,
      StreamPipelineSignalType.PROCESS,
      StreamPipelineSignalType.WRITE,
      StreamPipelineSignalType.DRAINED,
      StreamPipelineSignalType.ERROR,
      LlmSignalType.STATUS,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.RESPONSE,
      LlmSignalType.ERROR,
    ],
    inputs: [
      {
        signal: SignalType.CONFIGURE,
        type: DataType.CONFIGURE_PAYLOAD,
        schema: cingulateConfigurePayloadSchema,
        description: 'Configure StreamPipeline gate/timeouts and dedicated REMOTE_FIRST analyst session',
        handler: OffscreenCingulateUca.prototype.handleConfigure,
      },
      {
        signal: SignalType.TRACE_APPEND,
        type: DataType.TRACE_APPEND_PAYLOAD,
        schema: cingulateTraceAppendPayloadSchema,
        description: 'Accumulate bounded brain aim-trace steps in disposition before evaluation',
        handler: OffscreenCingulateUca.prototype.handleTraceAppend,
      },
      {
        signal: SignalType.EVALUATE,
        type: DataType.EVALUATE_PAYLOAD,
        schema: cingulateEvaluatePayloadSchema,
        description: 'Enqueue trusted episode telemetry into StreamPipeline with snapshotted trace',
        handler: OffscreenCingulateUca.prototype.handleEvaluate,
      },
      {
        signal: SignalType.SET_GATE,
        type: DataType.SET_GATE_PAYLOAD,
        schema: cingulateSetGatePayloadSchema,
        description: 'Pause or resume StreamPipeline pumping without prefetch leaks',
        handler: OffscreenCingulateUca.prototype.handleSetGate,
      },
      {
        signal: SignalType.WRITE_ACK,
        type: DataType.WRITE_ACK_PAYLOAD,
        schema: cingulateWriteAckPayloadSchema,
        description: 'Confirm Hippocampus write completion and append persisted memory IDs',
        handler: OffscreenCingulateUca.prototype.handleWriteAck,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        schema: cingulateCancelPayloadSchema,
        description: 'Reset StreamPipeline and abort any in-flight metacognitive evaluation cleanly',
        handler: OffscreenCingulateUca.prototype.handleCancel,
      },
      {
        signal: StreamPipelineSignalType.PROCESS,
        type: StreamPipelineDataType.PROCESS_EVENT,
        description: 'Start Phase 1 audit or skip dequeued episode from StreamPipeline',
        handler: OffscreenCingulateUca.prototype.handlePipelineProcess,
      },
      {
        signal: StreamPipelineSignalType.WRITE,
        type: StreamPipelineDataType.WRITE_EVENT,
        description: 'Emit cingulate.feedback with pipeline requestId and await write-ack',
        handler: OffscreenCingulateUca.prototype.handlePipelineWrite,
      },
      {
        signal: StreamPipelineSignalType.DRAINED,
        type: StreamPipelineDataType.DRAINED_EVENT,
        description: 'Flush transient slots once StreamPipeline drains an episode',
        handler: OffscreenCingulateUca.prototype.handlePipelineDrained,
      },
      {
        signal: StreamPipelineSignalType.ERROR,
        type: StreamPipelineDataType.ERROR_EVENT,
        description: 'Recover from StreamPipeline watchdog timeout or stage error',
        handler: OffscreenCingulateUca.prototype.handlePipelineError,
      },
      {
        signal: LlmSignalType.STATUS,
        type: LlmDataType.STATUS_RESULT,
        description: 'Track dedicated REMOTE_FIRST evaluator readiness across cloud and local Nano drivers',
        handler: OffscreenCingulateUca.prototype.handleLlmStatus,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Mark dedicated REMOTE_FIRST evaluator ready once session is created',
        handler: OffscreenCingulateUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: LlmSignalType.RESPONSE,
        type: LlmDataType.RESPONSE_RESULT,
        description: 'Route Phase 1 factual audit and Phase 2 3-tier improvement synthesis responses',
        handler: OffscreenCingulateUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'Fail active transform stage cleanly and emit error when evaluation fails',
        handler: OffscreenCingulateUca.prototype.handleLlmError,
      },
    ],
    outputs: [
      {
        signal: SignalType.READY,
        type: DataType.READY_RESULT,
        description: 'Cingulate readiness snapshot reflecting evaluator LLM availability',
      },
      {
        signal: SignalType.FEEDBACK,
        type: DataType.FEEDBACK_RESULT,
        description: 'Filtered high-confidence memory consolidation items for Hippocampus with requestId',
      },
      {
        signal: SignalType.EVALUATED,
        type: DataType.EVALUATED_RESULT,
        description: 'Completion marker emitted after skip, failure, or acknowledged Hippocampus write',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        description: 'Validation or evaluation error from Cingulate',
      },
      {
        signal: StreamPipelineSignalType.CONFIGURE,
        type: StreamPipelineDataType.CONFIGURE_PAYLOAD,
        description: 'Configure StreamPipeline initial pause state, buffer limit, and watchdogs',
      },
      {
        signal: StreamPipelineSignalType.ENQUEUE,
        type: StreamPipelineDataType.ENQUEUE_PAYLOAD,
        description: 'Enqueue prioritized or coalesced episode into StreamPipeline',
      },
      {
        signal: StreamPipelineSignalType.TRANSFORMED,
        type: StreamPipelineDataType.TRANSFORMED_PAYLOAD,
        description: 'Resolve active StreamPipeline transform stage with feedback output or skip',
      },
      {
        signal: StreamPipelineSignalType.WRITTEN,
        type: StreamPipelineDataType.WRITTEN_PAYLOAD,
        description: 'Resolve active StreamPipeline write stage after write-ack succeeds',
      },
      {
        signal: StreamPipelineSignalType.FAIL,
        type: StreamPipelineDataType.FAIL_PAYLOAD,
        description: 'Fail active StreamPipeline transform or write stage explicitly',
      },
      {
        signal: StreamPipelineSignalType.PAUSE,
        type: StreamPipelineDataType.CONTROL_PAYLOAD,
        description: 'Pause StreamPipeline pumping while assistant is active',
      },
      {
        signal: StreamPipelineSignalType.RESUME,
        type: StreamPipelineDataType.CONTROL_PAYLOAD,
        description: 'Resume StreamPipeline pumping while assistant is idle',
      },
      {
        signal: StreamPipelineSignalType.RESET,
        type: StreamPipelineDataType.CONTROL_PAYLOAD,
        description: 'Reset StreamPipeline buffers and active stage timers cleanly',
      },
      {
        signal: LlmSignalType.CREATE_SESSION,
        type: LlmDataType.CREATE_SESSION_PAYLOAD,
        description: 'Configure and create dedicated REMOTE_FIRST analyst base session',
      },
      {
        signal: LlmSignalType.INFER,
        type: LlmDataType.INFER_PAYLOAD,
        description: 'Run structured tiered cloud-first metacognitive evaluation with local Nano fallback',
      },
      {
        signal: LlmSignalType.CANCEL,
        type: LlmDataType.CANCEL_PAYLOAD,
        description: 'Abort active metacognitive evaluation cleanly',
      },
    ],
  };

  public constructor(id: string = OffscreenCingulateUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(OffscreenStreamPipeline, {
        source: `${this.id}:${OffscreenStreamPipeline.__ID__}`,
      }),
      this.addToCatalog(OffscreenLlmUca, {
        source: `${this.id}:${OffscreenLlmUca.__ID__}`,
      }),
    ];
  }

  public override denervate(): void {
    super.denervate();
    for (const child of this.registry.values()) {
      child.denervate();
    }
  }

  private handleConfigure(signal: Signal): void {
    const parsed = cingulateConfigurePayloadSchema.safeParse(signal?.value ?? {});
    const data: CingulateConfigurePayload = parsed.success
      ? parsed.data
      : { minConfidence: CINGULATE_MIN_CONFIDENCE };
    const current = this.readBody();
    const language = data.language ?? current.language;
    const cleared = this.buildClearedPendingSlotsPatch();
    const nextPatch: Partial<CingulateBody> = {
      ...current,
      ...cleared,
      sessionId: data.sessionId ?? current.sessionId,
      language,
      minConfidence: data.minConfidence ?? current.minConfidence,
      pendingPipelineConfigurePayload: {
        initialPaused: true,
        maxBuffered: CINGULATE_STREAM_MAX_BUFFERED,
        transformTimeoutMs: CINGULATE_TRANSFORM_TIMEOUT_MS,
        writeTimeoutMs: CINGULATE_WRITE_TIMEOUT_MS,
      },
      pendingLlmCreateSessionPayload: {
        policy: LlmRoutingPolicy.REMOTE_FIRST,
        temperature: CINGULATE_ANALYST_TEMPERATURE,
        topK: CINGULATE_ANALYST_TOP_K,
        systemInstruction: CINGULATE_ANALYST_SYSTEM_PROMPT,
        language,
        isolatedBridge: true,
      },
    };
    this.updateDisposition(nextPatch);
  }

  private handleTraceAppend(signal: Signal): void {
    const parsed = cingulateTraceAppendPayloadSchema.safeParse(signal?.value ?? {});
    const current = this.readBody();
    const patch = parsed.success ? this.buildTraceAppendPatch(current, parsed.data) : null;
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const nextPatch: Partial<CingulateBody> = {
        ...cleared,
        ...patch,
      };
      this.updateDisposition(nextPatch);
    }
  }

  private handleEvaluate(signal: Signal): void {
    const parsed = cingulateEvaluatePayloadSchema.safeParse(signal?.value ?? {});
    let targetSignal: string = SignalType.ERROR;
    let targetPayload: unknown = null;
    if (parsed.success) {
      targetSignal = StreamPipelineSignalType.ENQUEUE;
      targetPayload = this.buildQueuedPipelinePayload(parsed.data);
    } else {
      targetPayload = this.buildError('evaluate', parsed.error.message);
    }
    this.pulse(targetSignal, targetPayload);
  }

  private handleSetGate(signal: Signal): void {
    const parsed = cingulateSetGatePayloadSchema.safeParse(signal?.value ?? {});
    let targetSignal: string = SignalType.ERROR;
    let targetPayload: unknown = null;
    if (parsed.success) {
      targetSignal = parsed.data.open
        ? StreamPipelineSignalType.RESUME
        : StreamPipelineSignalType.PAUSE;
      targetPayload = {
        reason: parsed.data.open ? 'gate_open' : 'gate_closed',
        timestamp: parsed.data.timestamp ?? Date.now(),
      };
    } else {
      targetPayload = this.buildError('set-gate', parsed.error.message);
    }
    this.pulse(targetSignal, targetPayload);
  }

  private handleWriteAck(signal: Signal): void {
    const current = this.readBody();
    const patch = this.resolveWriteAckPatch(current, signal?.value ?? {});
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const nextPatch: Partial<CingulateBody> = {
        ...cleared,
        ...patch,
      };
      this.updateDisposition(nextPatch);
    }
  }

  private handleCancel(signal: Signal): void {
    const parsed = cingulateCancelPayloadSchema.safeParse(signal?.value ?? {});
    const reason = parsed.success ? (parsed.data.reason ?? 'cancelled') : 'cancelled';
    const now = Date.now();
    const cleared = this.buildClearedPendingSlotsPatch();
    const nextPatch: Partial<CingulateBody> = {
      ...cleared,
      isEvaluating: false,
      evalPhase: 'idle',
      activePipelineId: null,
      activeWritePipelineId: null,
      activeWriteEvent: null,
      activeWriteItemCount: 0,
      activeWriteBatchTopics: [],
      activeEvalEvent: null,
      activeAuditDiagnosis: null,
      activeTraceRootHash: null,
      activeTraceAim: null,
      traceDigestLines: [],
      activeEvalTraceLines: [],
      activeEvalTraceAim: null,
      pendingPipelineResetPayload: { reason: `${reason}:${now}`, timestamp: now },
      pendingCancelPayload: { reason: `${reason}:${now}` },
    };
    this.updateDisposition(nextPatch);
  }

  private handlePipelineProcess(signal: Signal): void {
    const current = this.readBody();
    const patch = this.resolvePipelineProcessPatch(current, signal?.value ?? {});
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const nextPatch: Partial<CingulateBody> = {
        ...cleared,
        ...patch,
      };
      this.updateDisposition(nextPatch);
    }
  }

  private handlePipelineWrite(signal: Signal): void {
    const current = this.readBody();
    const patch = this.resolvePipelineWritePatch(current, signal?.value ?? {});
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const nextPatch: Partial<CingulateBody> = {
        ...cleared,
        ...patch,
      };
      this.updateDisposition(nextPatch);
    }
  }

  private handlePipelineDrained(signal: Signal): void {
    const parsed = streamPipelineDrainedEventSchema.safeParse(signal?.value ?? {});
    const current = this.readBody();
    if (parsed.success && this.hasPendingTransientSlots(current)) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition(cleared);
    }
  }

  private handlePipelineError(signal: Signal): void {
    const parsed = streamPipelineErrorEventSchema.safeParse(signal?.value ?? {});
    const current = this.readBody();
    const patch = parsed.success ? this.buildPipelineErrorPatch(current, parsed.data) : null;
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const nextPatch: Partial<CingulateBody> = {
        ...cleared,
        ...patch,
      };
      this.updateDisposition(nextPatch);
    }
  }

  private handleLlmStatus(signal: Signal): void {
    const statusPayload = this.extractPayload<LlmStatusResult>(signal?.value);
    const current = this.readBody();
    const patch = statusPayload ? this.buildLlmAvailabilityPatch(current, statusPayload) : {};
    const hasPatch = Object.keys(patch).length > 0;
    const hasTransient = this.hasPendingTransientSlots(current);
    if (hasPatch || hasTransient) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const nextPatch: Partial<CingulateBody> = {
        ...cleared,
        ...patch,
      };
      this.updateDisposition(nextPatch);
    }
  }

  private handleLlmSessionCreated(signal: Signal): void {
    const sessionCreated = this.extractPayload<LlmSessionCreatedResult>(signal?.value);
    const current = this.readBody();
    const isCreated = sessionCreated ? sessionCreated.created !== false : true;
    const shouldEmitReady = Boolean(isCreated && !current.llmAvailable);
    const hasTransient = this.hasPendingTransientSlots(current);
    if (isCreated && (shouldEmitReady || hasTransient)) {
      const readyPatch: Partial<CingulateBody> = shouldEmitReady
        ? {
            llmAvailable: true,
            lastReady: {
              llmAvailable: true,
              timestamp: Date.now(),
            },
          }
        : {};
      const cleared = this.buildClearedPendingSlotsPatch();
      const nextPatch: Partial<CingulateBody> = {
        ...cleared,
        ...readyPatch,
      };
      this.updateDisposition(nextPatch);
    }
  }

  private handleLlmResponse(signal: Signal): void {
    const response = this.extractPayload<LlmResponseResult>(signal?.value);
    const current = this.readBody();
    if (
      response &&
      current.isEvaluating &&
      current.activeEvalEvent &&
      current.activePipelineId
    ) {
      const feedbackSource: CingulateFeedbackResult['source'] =
        response.inferenceSource === 'in_cloud' ? 'cloud' : 'nano';
      const patch = this.buildLlmResponsePatch(
        current,
        current.activePipelineId,
        current.activeEvalEvent,
        response.text,
        feedbackSource,
      );
      const cleared = this.buildClearedPendingSlotsPatch();
      const nextPatch: Partial<CingulateBody> = {
        ...cleared,
        ...patch,
      };
      this.updateDisposition(nextPatch);
    }
  }

  private handleLlmError(signal: Signal): void {
    const err = this.extractPayload<LlmErrorDetail>(signal?.value);
    const current = this.readBody();
    if (err && current.isEvaluating && current.activeEvalEvent) {
      const errorMessage = err.message || 'Cingulate evaluation failed';
      const errorPayload = this.buildError('evaluate', errorMessage);
      const traceResetPatch = this.buildCompletedEvalTraceResetPatch(current);
      const evaluatedPatch = this.buildEvaluatedOutputPatch(current.activeEvalEvent.event, 0);
      const failPatch: Partial<CingulateBody> = current.activePipelineId
        ? {
            pendingPipelineFailPayload: {
              id: current.activePipelineId,
              stage: 'transform',
              reason: errorMessage,
            },
          }
        : {};
      const cleared = this.buildClearedPendingSlotsPatch();
      const nextPatch: Partial<CingulateBody> = {
        ...cleared,
        ...traceResetPatch,
        ...failPatch,
        isEvaluating: false,
        activePipelineId: null,
        activeEvalEvent: null,
        lastError: errorPayload,
        ...evaluatedPatch,
      };
      this.updateDisposition(nextPatch);
    }
  }

  private readBody(): CingulateBody {
    return {
      ...DEFAULT_CINGULATE_BODY,
      ...(this.body ?? {}),
    };
  }

  private buildClearedPendingSlotsPatch(): Partial<CingulateBody> {
    return {
      pendingPipelineConfigurePayload: null,
      pendingPipelineResetPayload: null,
      pendingCancelPayload: null,
      pendingLlmCreateSessionPayload: null,
      pendingPipelineFailPayload: null,
      pendingPipelineTransformedPayload: null,
      pendingPipelineWrittenPayload: null,
      pendingInferPayload: null,
      lastReady: null,
      lastFeedback: null,
      lastEvaluated: null,
      lastError: null,
    };
  }

  private hasPendingTransientSlots(current: CingulateBody): boolean {
    return Boolean(
      current.pendingPipelineConfigurePayload ||
        current.pendingPipelineResetPayload ||
        current.pendingCancelPayload ||
        current.pendingLlmCreateSessionPayload ||
        current.pendingPipelineFailPayload ||
        current.pendingPipelineTransformedPayload ||
        current.pendingPipelineWrittenPayload ||
        current.pendingInferPayload ||
        current.lastReady ||
        current.lastFeedback ||
        current.lastEvaluated ||
        current.lastError,
    );
  }

  private isBrainEvalEvent(event: CingulateEvaluatePayload['event']): boolean {
    return (
      event === 'brain_completed' ||
      event === 'brain_failed' ||
      event === 'brain_preempted'
    );
  }

  private resolveLlmUsable(
    current: CingulateBody,
    statusPayload: LlmStatusResult,
  ): boolean {
    const status = statusPayload.status;
    const isRemoteDriver = Boolean(
      statusPayload.driver === LlmDriver.GEMINI ||
        statusPayload.resolvedDriver === LlmDriver.GEMINI ||
        statusPayload.provider === LlmProvider.REMOTE,
    );
    const promptApiStatus = isRemoteDriver ? undefined : statusPayload.suitability?.promptApiStatus;
    let usable = current.llmAvailable;
    if (status === 'ready' || promptApiStatus === 'readily') {
      usable = true;
    } else if (status === 'not-available' || promptApiStatus === 'no') {
      usable = false;
    }
    return usable;
  }

  private buildLlmAvailabilityPatch(
    current: CingulateBody,
    statusPayload: LlmStatusResult,
  ): Partial<CingulateBody> {
    const isUsable = this.resolveLlmUsable(current, statusPayload);
    let patch: Partial<CingulateBody> = {};
    if (isUsable !== current.llmAvailable) {
      const readyResult: CingulateReadyResult = {
        llmAvailable: isUsable,
        timestamp: Date.now(),
      };
      patch = {
        llmAvailable: isUsable,
        lastReady: readyResult,
      };
    }
    return patch;
  }

  private formatTraceAppendLine(payload: CingulateTraceAppendPayload): string {
    const header = `[TRACE #${payload.attempt}/${payload.maxAttempts} ${payload.stage}]`;
    const parts: string[] = [`aim=${payload.aim}`];
    if (payload.hostname) {
      parts.push(`host=${payload.hostname}`);
    }
    if (payload.stepAim) {
      parts.push(`stepAim=${payload.stepAim}`);
    }
    if (payload.actionsSummary) {
      parts.push(`actions=${payload.actionsSummary}`);
    }
    if (payload.stepSummary) {
      parts.push(`step=${payload.stepSummary}`);
    }
    if (payload.goalStatus) {
      parts.push(`status=${payload.goalStatus}`);
    }
    if (payload.visualSummary) {
      parts.push(`visual=${payload.visualSummary}`);
    }
    if (payload.nextActionsSummary) {
      parts.push(`next=${payload.nextActionsSummary}`);
    }
    const rawLine = `${header} ${parts.join(' | ')}`;
    return rawLine.replace(/\s+/g, ' ').trim().slice(0, CINGULATE_MAX_TRACE_LINE_CHARS);
  }

  private buildTraceAppendPatch(
    current: CingulateBody,
    payload: CingulateTraceAppendPayload,
  ): Partial<CingulateBody> | null {
    const line = this.formatTraceAppendLine(payload);
    const isNewTrace = Boolean(
      payload.reset || payload.rootActionHash !== current.activeTraceRootHash,
    );
    const canAppendLine =
      isNewTrace || current.traceDigestLines.length < CINGULATE_MAX_TRACE_ENTRIES;
    let patch: Partial<CingulateBody> | null = null;
    if (canAppendLine) {
      const nextLines = isNewTrace ? [line] : [...current.traceDigestLines, line];
      patch = {
        activeTraceRootHash: payload.rootActionHash,
        activeTraceAim: payload.aim,
        traceDigestLines: nextLines,
      };
    }
    return patch;
  }

  private buildQueuedPipelinePayload(
    payload: CingulateEvaluatePayload,
  ): StreamPipelineEnqueuePayload {
    const current = this.readBody();
    const hasMismatchedTrace = Boolean(
      payload.rootActionHash &&
        current.activeTraceRootHash &&
        current.activeTraceRootHash !== payload.rootActionHash,
    );
    const hasMatchingTrace = Boolean(
      payload.rootActionHash &&
        current.activeTraceRootHash === payload.rootActionHash &&
        current.traceDigestLines.length > 0,
    );
    const isBrainEvent = this.isBrainEvalEvent(payload.event);
    const shouldCaptureTrace = hasMatchingTrace || (isBrainEvent && !hasMismatchedTrace);
    const capturedTraceLines =
      shouldCaptureTrace && current.traceDigestLines.length > 0
        ? [...current.traceDigestLines]
        : undefined;
    const capturedTraceAim =
      shouldCaptureTrace && current.activeTraceAim ? current.activeTraceAim : null;
    const item: CingulateQueuedEpisode = {
      payload,
      ...(capturedTraceLines ? { capturedTraceLines } : {}),
      capturedTraceAim,
    };
    const coalesceKey =
      payload.event === 'passive_observation' ? 'passive_observation' : undefined;
    const priority = CINGULATE_EVAL_PRIORITY_BY_EVENT[payload.event];
    return {
      item,
      ...(coalesceKey ? { coalesceKey } : {}),
      priority,
    };
  }

  private resolvePipelineProcessPatch(
    current: CingulateBody,
    rawValue: unknown,
  ): Partial<CingulateBody> | null {
    const parsedProcess = streamPipelineProcessEventSchema.safeParse(rawValue);
    let patch: Partial<CingulateBody> | null = this.hasPendingTransientSlots(current) ? {} : null;
    if (parsedProcess.success) {
      patch = this.buildPipelineProcessItemPatch(
        current,
        parsedProcess.data.id,
        parsedProcess.data.item,
      );
    }
    return patch;
  }

  private buildPipelineProcessItemPatch(
    current: CingulateBody,
    pipelineId: string,
    rawItem: unknown,
  ): Partial<CingulateBody> {
    const parsedItem = cingulateQueuedEpisodeSchema.safeParse(rawItem);
    let patch: Partial<CingulateBody>;
    if (parsedItem.success) {
      patch = this.buildProcessEpisodePatch(current, pipelineId, parsedItem.data);
    } else {
      const errorPayload = this.buildError('process', parsedItem.error.message);
      patch = {
        isEvaluating: false,
        evalPhase: 'idle',
        activePipelineId: null,
        activeEvalEvent: null,
        activeAuditDiagnosis: null,
        activeEvalTraceLines: [],
        activeEvalTraceAim: null,
        pendingPipelineFailPayload: {
          id: pipelineId,
          stage: 'transform',
          reason: 'invalid_queued_episode',
        },
        lastError: errorPayload,
      };
    }
    return patch;
  }

  private buildProcessEpisodePatch(
    current: CingulateBody,
    pipelineId: string,
    queued: CingulateQueuedEpisode,
  ): Partial<CingulateBody> {
    const now = Date.now();
    const evalPayloadWithKnownIds = this.mergeKnownMemoryIds(
      queued.payload,
      current.knownMemoryEntries,
    );
    const event = evalPayloadWithKnownIds.event;
    const isPassiveObservation = event === 'passive_observation';
    const skipMidFlowTurn = isPassiveObservation && Boolean(current.activeTraceRootHash);
    const inCooldown =
      isPassiveObservation &&
      current.lastEvaluateAt > 0 &&
      now - current.lastEvaluateAt < CINGULATE_COOLDOWN_MS;
    const shouldSkip = !current.llmAvailable || skipMidFlowTurn || inCooldown;
    let patch: Partial<CingulateBody>;
    if (shouldSkip) {
      patch = this.buildSkippedProcessPatch(
        current,
        pipelineId,
        evalPayloadWithKnownIds,
        now,
        skipMidFlowTurn,
      );
    } else {
      patch = this.buildAuditInferPatch(
        current,
        pipelineId,
        queued,
        evalPayloadWithKnownIds,
        now,
      );
    }
    return patch;
  }

  private buildSkippedProcessPatch(
    current: CingulateBody,
    pipelineId: string,
    evalPayload: CingulateEvaluatePayload,
    now: number,
    skipMidFlowTurn: boolean,
  ): Partial<CingulateBody> {
    const matchesCurrentTrace = Boolean(
      !skipMidFlowTurn &&
        evalPayload.rootActionHash &&
        current.activeTraceRootHash === evalPayload.rootActionHash,
    );
    const tracePatch: Partial<CingulateBody> = matchesCurrentTrace
      ? {
          activeTraceRootHash: null,
          activeTraceAim: null,
          traceDigestLines: [],
        }
      : {};
    return {
      ...tracePatch,
      isEvaluating: false,
      evalPhase: 'idle',
      activePipelineId: null,
      activeEvalEvent: null,
      activeAuditDiagnosis: null,
      activeEvalTraceLines: [],
      activeEvalTraceAim: null,
      pendingPipelineTransformedPayload: { id: pipelineId, skip: true },
      lastEvaluated: {
        event: evalPayload.event,
        consolidatedCount: 0,
        timestamp: now,
      },
    };
  }

  private mergeKnownMemoryIds(
    evalPayload: CingulateEvaluatePayload,
    knownEntries: CingulateKnownMemoryEntry[],
  ): CingulateEvaluatePayload {
    const excludeTier1 = evalPayload.event === 'passive_observation';
    const eligibleKnownIds = knownEntries
      .filter((entry) => !excludeTier1 || !entry.isTier1)
      .map((entry) => entry.id);
    const combined = [...(evalPayload.recalledMemoryIds ?? []), ...eligibleKnownIds];
    const mergedSet = new Set(combined);
    const mergedIds = Array.from(mergedSet);
    let result = evalPayload;
    if (mergedIds.length > 0) {
      result = {
        ...evalPayload,
        recalledMemoryIds: mergedIds,
      };
    }
    return result;
  }

  private buildAuditInferPatch(
    current: CingulateBody,
    pipelineId: string,
    queued: CingulateQueuedEpisode,
    payload: CingulateEvaluatePayload,
    now: number,
  ): Partial<CingulateBody> {
    const language = payload.language ?? current.language;
    const hasMismatchedTrace = Boolean(
      payload.rootActionHash &&
        current.activeTraceRootHash &&
        current.activeTraceRootHash !== payload.rootActionHash,
    );
    const matchesCurrentTrace = Boolean(
      payload.rootActionHash && current.activeTraceRootHash === payload.rootActionHash,
    );
    const isBrainEvent = this.isBrainEvalEvent(payload.event);
    const canUseCurrentLines = matchesCurrentTrace || (isBrainEvent && !hasMismatchedTrace);
    const capturedLines = queued.capturedTraceLines ?? [];
    const fallbackLines = canUseCurrentLines ? current.traceDigestLines : [];
    const inlineTraceLines = capturedLines.length > 0 ? capturedLines : fallbackLines;
    const currentTraceAim = canUseCurrentLines ? current.activeTraceAim : null;
    const resolvedTraceAim = payload.aim ?? queued.capturedTraceAim ?? currentTraceAim ?? null;
    const prompt = this.formatTrustedEvaluationPrompt(payload, language, now, inlineTraceLines);
    const traceStatePatch: Partial<CingulateBody> = matchesCurrentTrace
      ? {
          activeTraceRootHash: null,
          activeTraceAim: null,
          traceDigestLines: inlineTraceLines,
        }
      : {};
    return {
      ...traceStatePatch,
      activePipelineId: pipelineId,
      isEvaluating: true,
      evalPhase: 'audit',
      activeAuditDiagnosis: null,
      lastEvaluateAt: now,
      activeEvalEvent: payload,
      activeEvalTraceLines: inlineTraceLines,
      activeEvalTraceAim: resolvedTraceAim,
      pendingInferPayload: {
        prompt,
        intent: LlmIntent.FAST,
        temperature: CINGULATE_ANALYST_TEMPERATURE,
        topK: CINGULATE_ANALYST_TOP_K,
        systemInstruction: CINGULATE_ANALYST_SYSTEM_PROMPT,
        language,
        responseConstraint: CINGULATE_AUDIT_JSON_SCHEMA,
        omitResponseConstraintInput: true,
        useFreshClone: true,
        isolatedBridge: true,
      },
    };
  }

  private buildImproverInferPatch(
    current: CingulateBody,
    payload: CingulateEvaluatePayload,
    audit: CingulateAuditOutput,
  ): Partial<CingulateBody> {
    const language = payload.language ?? current.language;
    const prompt = this.formatImproverPrompt(current, payload, audit, language);
    const now = Date.now();
    return {
      isEvaluating: true,
      evalPhase: 'improve',
      lastEvaluateAt: now,
      activeEvalEvent: payload,
      activeAuditDiagnosis: audit,
      pendingInferPayload: {
        prompt,
        intent: LlmIntent.REASONING,
        temperature: CINGULATE_IMPROVER_TEMPERATURE,
        topK: CINGULATE_IMPROVER_TOP_K,
        systemInstruction: CINGULATE_IMPROVER_SYSTEM_PROMPT,
        language,
        responseConstraint: CINGULATE_EVALUATOR_JSON_SCHEMA,
        omitResponseConstraintInput: true,
        useFreshClone: true,
        isolatedBridge: true,
      },
    };
  }

  private resolvePipelineWritePatch(
    current: CingulateBody,
    rawValue: unknown,
  ): Partial<CingulateBody> | null {
    const parsedWrite = streamPipelineWriteEventSchema.safeParse(rawValue);
    let patch: Partial<CingulateBody> | null = this.hasPendingTransientSlots(current) ? {} : null;
    if (parsedWrite.success) {
      patch = this.buildValidatedPipelineWritePatch(
        parsedWrite.data.id,
        parsedWrite.data.output,
      );
    }
    return patch;
  }

  private buildValidatedPipelineWritePatch(
    pipelineId: string,
    rawOutput: unknown,
  ): Partial<CingulateBody> {
    const parsedFeedback = cingulateFeedbackResultSchema.safeParse(rawOutput);
    let patch: Partial<CingulateBody>;
    if (parsedFeedback.success) {
      const feedback = parsedFeedback.data;
      const batchTopics = feedback.items
        .map((item) => item.topic)
        .filter((topic): topic is NonNullable<MemoryFeedbackItem['topic']> => Boolean(topic));
      patch = {
        activeWritePipelineId: pipelineId,
        activeWriteEvent: feedback.event,
        activeWriteItemCount: feedback.items.length,
        activeWriteBatchTopics: batchTopics,
        lastFeedback: {
          ...feedback,
          requestId: pipelineId,
        },
      };
    } else {
      const errorPayload = this.buildError('write', parsedFeedback.error.message);
      patch = {
        pendingPipelineFailPayload: {
          id: pipelineId,
          stage: 'write',
          reason: 'invalid_write_payload',
        },
        lastError: errorPayload,
      };
    }
    return patch;
  }

  private resolveWriteAckPatch(
    current: CingulateBody,
    rawValue: unknown,
  ): Partial<CingulateBody> | null {
    const parsed = cingulateWriteAckPayloadSchema.safeParse(rawValue);
    let patch: Partial<CingulateBody> | null = this.hasPendingTransientSlots(current) ? {} : null;
    if (!parsed.success) {
      const errorPayload = this.buildError('write-ack', parsed.error.message);
      patch = { lastError: errorPayload };
    } else if (current.activeWritePipelineId === parsed.data.requestId) {
      patch = this.buildWriteAckPatch(current, parsed.data);
    }
    return patch;
  }

  private buildWriteAckPatch(
    current: CingulateBody,
    ack: CingulateWriteAckPayload,
  ): Partial<CingulateBody> {
    const writeEvent = current.activeWriteEvent ?? 'turn_completed';
    const itemCount = current.activeWriteItemCount;
    const nextKnown = ack.ok
      ? this.buildUpdatedKnownMemoryEntries(
          current.knownMemoryEntries,
          current.activeWriteBatchTopics,
          ack.createdIds ?? [],
          ack.updatedIds ?? [],
        )
      : current.knownMemoryEntries;
    const pipelineDonePatch: Partial<CingulateBody> = ack.ok
      ? { pendingPipelineWrittenPayload: { id: ack.requestId } }
      : {
          pendingPipelineFailPayload: {
            id: ack.requestId,
            stage: 'write',
            reason: 'write_ack_failed',
          },
        };
    const evaluatedPatch = this.buildEvaluatedOutputPatch(
      writeEvent,
      ack.ok ? itemCount : 0,
    );
    return {
      ...pipelineDonePatch,
      ...evaluatedPatch,
      knownMemoryEntries: nextKnown,
      activeWritePipelineId: null,
      activeWriteEvent: null,
      activeWriteItemCount: 0,
      activeWriteBatchTopics: [],
    };
  }

  private buildUpdatedKnownMemoryEntries(
    existing: CingulateKnownMemoryEntry[],
    batchTopics: string[],
    createdIds: string[],
    updatedIds: string[],
  ): CingulateKnownMemoryEntry[] {
    const tier1Set = new Set<string>(MEMORY_TIER1_DOMAINS);
    const batchHasTier1 = batchTopics.some((topic) => tier1Set.has(topic));
    const existingPairs = existing.map((entry): [string, boolean] => [entry.id, entry.isTier1]);
    const existingMap = new Map<string, boolean>(existingPairs);
    const merged = [...existing];
    for (const id of createdIds) {
      const entry: CingulateKnownMemoryEntry = { id, isTier1: batchHasTier1 };
      this.upsertKnownMemoryEntry(merged, entry);
    }
    for (const id of updatedIds) {
      const priorTier1 = existingMap.get(id) ?? false;
      const entry: CingulateKnownMemoryEntry = {
        id,
        isTier1: priorTier1 || batchHasTier1,
      };
      this.upsertKnownMemoryEntry(merged, entry);
    }
    return merged.slice(-CINGULATE_MAX_KNOWN_MEMORY_IDS);
  }

  private upsertKnownMemoryEntry(
    list: CingulateKnownMemoryEntry[],
    entry: CingulateKnownMemoryEntry,
  ): void {
    const idx = list.findIndex((item) => item.id === entry.id);
    if (idx >= 0) {
      list.splice(idx, 1);
    }
    list.push(entry);
  }

  private buildPipelineErrorPatch(
    current: CingulateBody,
    err: StreamPipelineErrorEvent,
  ): Partial<CingulateBody> | null {
    const matchesActiveTransform = Boolean(err.id && current.activePipelineId === err.id);
    const matchesActiveWrite = Boolean(err.id && current.activeWritePipelineId === err.id);
    const isBusy = Boolean(
      current.isEvaluating || current.activePipelineId || current.activeWritePipelineId,
    );
    const shouldRecover = matchesActiveTransform || matchesActiveWrite || (!err.id && isBusy);
    let patch: Partial<CingulateBody> | null = null;
    if (shouldRecover) {
      const fallbackEvent =
        current.activeEvalEvent?.event ?? current.activeWriteEvent ?? 'turn_completed';
      const cancelPatch: Partial<CingulateBody> =
        current.evalPhase !== 'idle'
          ? { pendingCancelPayload: { reason: `pipeline_error:${Date.now()}` } }
          : {};
      const traceResetPatch = this.buildCompletedEvalTraceResetPatch(current);
      const evaluatedPatch = this.buildEvaluatedOutputPatch(fallbackEvent, 0);
      const errorPayload = this.buildError(err.operation || 'pipeline', err.message);
      patch = {
        ...traceResetPatch,
        ...cancelPatch,
        isEvaluating: false,
        activePipelineId: null,
        activeEvalEvent: null,
        activeWritePipelineId: null,
        activeWriteEvent: null,
        activeWriteItemCount: 0,
        activeWriteBatchTopics: [],
        lastError: errorPayload,
        ...evaluatedPatch,
      };
    }
    return patch;
  }

  private buildCompletedEvalTraceResetPatch(current: CingulateBody): Partial<CingulateBody> {
    const shouldClearTrace = !current.activeTraceRootHash;
    return {
      evalPhase: 'idle',
      activeAuditDiagnosis: null,
      activeEvalTraceLines: [],
      activeEvalTraceAim: null,
      traceDigestLines: shouldClearTrace ? [] : current.traceDigestLines,
    };
  }

  private buildLlmResponsePatch(
    current: CingulateBody,
    pipelineId: string,
    activeEvent: CingulateEvaluatePayload,
    rawText: string,
    feedbackSource: CingulateFeedbackResult['source'],
  ): Partial<CingulateBody> {
    let patch: Partial<CingulateBody> = {};
    switch (current.evalPhase) {
      case 'audit':
        patch = this.buildAuditResponsePatch(
          current,
          pipelineId,
          activeEvent,
          rawText,
          feedbackSource,
        );
        break;
      case 'improve':
        patch = this.buildImproveResponsePatch(
          current,
          pipelineId,
          activeEvent,
          rawText,
          feedbackSource,
        );
        break;
      default:
        patch = this.buildIdleResponseFallbackPatch(current, pipelineId);
        break;
    }
    return patch;
  }

  private buildAuditResponsePatch(
    current: CingulateBody,
    pipelineId: string,
    activeEvent: CingulateEvaluatePayload,
    rawText: string,
    feedbackSource: CingulateFeedbackResult['source'],
  ): Partial<CingulateBody> {
    const activeIds = new Set(activeEvent.recalledMemoryIds ?? []);
    const audit = this.parseAuditOutput(rawText, activeEvent.event, activeIds);
    const hasSubstantiveDiagnosis = Boolean(
      audit && (audit.hadError || audit.rootCause.trim().length > 0),
    );
    const shouldImprove = Boolean(
      audit && audit.shouldProposeImprovement && hasSubstantiveDiagnosis,
    );
    let patch: Partial<CingulateBody>;
    if (shouldImprove && audit) {
      patch = this.buildImproverInferPatch(current, activeEvent, audit);
    } else {
      patch = this.buildAuditShortCircuitPatch(
        current,
        pipelineId,
        activeEvent,
        audit,
        feedbackSource,
      );
    }
    return patch;
  }

  private buildAuditShortCircuitPatch(
    current: CingulateBody,
    pipelineId: string,
    activeEvent: CingulateEvaluatePayload,
    audit: CingulateAuditOutput | null,
    feedbackSource: CingulateFeedbackResult['source'],
  ): Partial<CingulateBody> {
    const rawDirectItems = audit?.directItems ?? [];
    const items = this.filterAuditDirectItems(
      rawDirectItems,
      current.minConfidence,
      activeEvent.event,
    );
    return this.buildTransformCompletionPatch(
      current,
      pipelineId,
      activeEvent,
      items,
      feedbackSource,
    );
  }

  private buildImproveResponsePatch(
    current: CingulateBody,
    pipelineId: string,
    activeEvent: CingulateEvaluatePayload,
    rawText: string,
    feedbackSource: CingulateFeedbackResult['source'],
  ): Partial<CingulateBody> {
    const items = this.parseImproveFeedbackItems(rawText, current.minConfidence, activeEvent);
    return this.buildTransformCompletionPatch(
      current,
      pipelineId,
      activeEvent,
      items,
      feedbackSource,
    );
  }

  private buildTransformCompletionPatch(
    current: CingulateBody,
    pipelineId: string,
    activeEvent: CingulateEvaluatePayload,
    items: MemoryFeedbackItem[],
    feedbackSource: CingulateFeedbackResult['source'],
  ): Partial<CingulateBody> {
    const traceResetPatch = this.buildCompletedEvalTraceResetPatch(current);
    const baseReset: Partial<CingulateBody> = {
      ...traceResetPatch,
      isEvaluating: false,
      activePipelineId: null,
      activeEvalEvent: null,
    };
    let outcomePatch: Partial<CingulateBody>;
    if (items.length > 0) {
      const feedbackResult = this.buildFeedbackResult(
        current,
        activeEvent,
        items,
        feedbackSource,
      );
      outcomePatch = {
        pendingPipelineTransformedPayload: {
          id: pipelineId,
          output: feedbackResult,
        },
      };
    } else {
      const evaluatedPatch = this.buildEvaluatedOutputPatch(activeEvent.event, 0);
      outcomePatch = {
        pendingPipelineTransformedPayload: {
          id: pipelineId,
          skip: true,
        },
        ...evaluatedPatch,
      };
    }
    return {
      ...baseReset,
      ...outcomePatch,
    };
  }

  private buildIdleResponseFallbackPatch(
    current: CingulateBody,
    pipelineId: string,
  ): Partial<CingulateBody> {
    const traceResetPatch = this.buildCompletedEvalTraceResetPatch(current);
    return {
      ...traceResetPatch,
      isEvaluating: false,
      activePipelineId: null,
      activeEvalEvent: null,
      pendingPipelineTransformedPayload: {
        id: pipelineId,
        skip: true,
      },
    };
  }

  private formatTrustedEvaluationPrompt(
    payload: CingulateEvaluatePayload,
    language: string,
    timestamp: number,
    inlineTraceLines: string[],
  ): string {
    const lines: string[] = [
      `Event: ${payload.event}`,
      `EventTimestamp: ${timestamp}`,
      `SessionLanguage: ${language}`,
    ];
    if (inlineTraceLines.length > 0) {
      const digestBlock = inlineTraceLines.join('\n');
      lines.push(`TraceDigest:\n${digestBlock}`);
    }
    if (payload.aim) {
      const aimText = payload.aim.slice(0, 220);
      lines.push(`Aim: ${aimText}`);
    }
    if (payload.goalStatus) {
      lines.push(`GoalStatus: ${payload.goalStatus}`);
    }
    if (payload.attempts !== undefined) {
      const maxAttempts = payload.maxAttempts ?? payload.attempts;
      lines.push(`Attempts: ${payload.attempts}/${maxAttempts}`);
    }
    if (payload.hostname) {
      const hostText = payload.hostname.slice(0, 120);
      lines.push(`Hostname: ${hostText}`);
    }
    if (payload.pageUrl) {
      const pageUrlText = payload.pageUrl.slice(0, 260);
      lines.push(`PageUrl: ${pageUrlText}`);
    }
    if (payload.pageTitle) {
      const pageTitleText = payload.pageTitle.slice(0, 180);
      lines.push(`PageTitle: ${pageTitleText}`);
    }
    if (payload.toolName) {
      const toolOkText = String(payload.toolOk ?? true);
      lines.push(`Tool: ${payload.toolName} | Ok: ${toolOkText}`);
    }
    if (payload.errorMessage) {
      const errorText = payload.errorMessage.slice(0, 350);
      lines.push(`Error: ${errorText}`);
    }
    if (payload.toolSummary) {
      const toolSummaryText = payload.toolSummary.slice(0, 350);
      lines.push(`ToolOutcomeSummary: ${toolSummaryText}`);
    }
    if (payload.userMessage) {
      const userMessageText = payload.userMessage.slice(0, 500);
      lines.push(`UserMessage: ${userMessageText}`);
    }
    if (payload.assistantSpeech) {
      const assistantSpeechText = payload.assistantSpeech.slice(0, 500);
      lines.push(`AssistantSpeech: ${assistantSpeechText}`);
    }
    if (payload.recalledMemoryIds && payload.recalledMemoryIds.length > 0) {
      const memoryIdsText = payload.recalledMemoryIds.join(', ');
      lines.push(`ActiveMemoryIds: ${memoryIdsText}`);
    } else {
      lines.push('ActiveMemoryIds: none (use CREATE_MEMORY only)');
    }
    return lines.join('\n');
  }

  private formatImproverPrompt(
    current: CingulateBody,
    payload: CingulateEvaluatePayload,
    audit: CingulateAuditOutput,
    language: string,
  ): string {
    const resolvedAim = payload.aim ?? current.activeEvalTraceAim ?? current.activeTraceAim ?? '';
    const lines: string[] = [
      `SessionLanguage: ${language}`,
      `Event: ${payload.event}`,
    ];
    if (resolvedAim) {
      const aimText = resolvedAim.slice(0, 220);
      lines.push(`Aim: ${aimText}`);
    }
    if (payload.hostname) {
      const hostText = payload.hostname.slice(0, 120);
      lines.push(`Hostname: ${hostText}`);
    }
    if (payload.pageUrl) {
      const pageUrlText = payload.pageUrl.slice(0, 260);
      lines.push(`PageUrl: ${pageUrlText}`);
    }
    if (payload.pageTitle) {
      const pageTitleText = payload.pageTitle.slice(0, 180);
      lines.push(`PageTitle: ${pageTitleText}`);
    }
    if (payload.userMessage) {
      const userMessageText = payload.userMessage.slice(0, 500);
      lines.push(`UserMessage: ${userMessageText}`);
    }
    if (payload.assistantSpeech) {
      const assistantSpeechText = payload.assistantSpeech.slice(0, 500);
      lines.push(`AssistantSpeech: ${assistantSpeechText}`);
    }
    if (payload.toolSummary) {
      const toolSummaryText = payload.toolSummary.slice(0, 350);
      lines.push(`ToolOutcomeSummary: ${toolSummaryText}`);
    }
    const traceLines =
      current.activeEvalTraceLines.length > 0
        ? current.activeEvalTraceLines
        : current.traceDigestLines;
    if (traceLines.length > 0) {
      const digestBlock = traceLines.join('\n');
      lines.push(`TraceDigest:\n${digestBlock}`);
    }
    lines.push(
      `FactualDiagnosis: severity=${audit.severity} | rootCause=${audit.rootCause} | evidenceFromTrace=${audit.evidenceFromTrace}`,
    );
    if (payload.recalledMemoryIds && payload.recalledMemoryIds.length > 0) {
      const memoryIdsText = payload.recalledMemoryIds.join(', ');
      lines.push(`ActiveMemoryIds: ${memoryIdsText}`);
    } else {
      lines.push('ActiveMemoryIds: none (use CREATE_MEMORY only)');
    }
    return lines.join('\n');
  }

  private isTopicPermittedForEvent(
    topic: string | undefined,
    event: CingulateEvaluatePayload['event'],
  ): boolean {
    const parsed = memoryDomainSchema.safeParse(topic);
    const tier1Domains: readonly string[] = MEMORY_TIER1_DOMAINS;
    const isBlockedTier1 =
      event === 'passive_observation' && Boolean(topic && tier1Domains.includes(topic));
    return parsed.success && !isBlockedTier1;
  }

  private shouldPreserveNorm(
    topic: string | undefined,
    event: CingulateEvaluatePayload['event'],
  ): boolean {
    const tier1Domains: readonly string[] = MEMORY_TIER1_DOMAINS;
    return event !== 'passive_observation' && Boolean(topic && tier1Domains.includes(topic));
  }

  private isValidFeedbackCandidate(
    item: MemoryFeedbackItem,
    minConfidence: number,
    event: CingulateEvaluatePayload['event'],
  ): boolean {
    const confidenceOk = (item.confidence ?? 0) >= minConfidence;
    const isCreate = item.action === 'CREATE_MEMORY';
    const hasCreateFields = Boolean(item.content && item.topic);
    const hasTarget = Boolean(item.targetId);
    const structureOk = isCreate ? hasCreateFields : hasTarget;
    const requiresTopic = isCreate || event === 'passive_observation';
    const topicAllowed = item.topic
      ? this.isTopicPermittedForEvent(item.topic, event)
      : !requiresTopic;
    return confidenceOk && structureOk && topicAllowed;
  }

  private stripNullFields(raw: Record<string, unknown>): Record<string, unknown> {
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(raw)) {
      if (value !== null && value !== undefined) {
        clean[key] = value;
      }
    }
    return clean;
  }

  private resolveNormalizedTopic(
    action: unknown,
    rawTopic: unknown,
    defaultTopic: string,
  ): string | undefined {
    const topicCheck = memoryDomainSchema.safeParse(rawTopic);
    let resolved: string | undefined;
    if (topicCheck.success) {
      resolved = topicCheck.data;
    }
    if (!resolved && action === 'CREATE_MEMORY') {
      resolved = defaultTopic;
    }
    return resolved;
  }

  private buildNormalizedNanoCandidate(
    cleaned: Record<string, unknown>,
    defaultTopic: string,
    activeIds: ReadonlySet<string>,
    event: CingulateEvaluatePayload['event'],
  ): Record<string, unknown> {
    const rawAction = cleaned.action;
    const rawTargetId = typeof cleaned.targetId === 'string' ? cleaned.targetId.trim() : '';
    const rawContent = typeof cleaned.content === 'string' ? cleaned.content.trim() : '';
    const rawReason = typeof cleaned.reason === 'string' ? cleaned.reason.trim() : '';
    const hasValidTarget = Boolean(rawTargetId && activeIds.has(rawTargetId));
    const shouldCoerceCreate =
      rawAction === 'UPDATE_MEMORY' && !hasValidTarget && rawContent.length > 0;
    const action = shouldCoerceCreate ? 'CREATE_MEMORY' : rawAction;
    const resolvedContent = rawContent || (action === 'CREATE_MEMORY' ? rawReason : '');
    const resolvedTopic = this.resolveNormalizedTopic(action, cleaned.topic, defaultTopic);
    const preserveNorm = this.shouldPreserveNorm(resolvedTopic, event);
    const base = { ...cleaned };
    if (action === 'CREATE_MEMORY') {
      delete base.targetId;
      delete base.mergeWithId;
    }
    if (!preserveNorm) {
      delete base.isNorm;
    }
    return {
      ...base,
      action,
      ...(resolvedContent ? { content: resolvedContent } : {}),
      ...(resolvedTopic ? { topic: resolvedTopic } : {}),
    };
  }

  private normalizeNanoItem(
    rawItem: unknown,
    defaultTopic: string,
    activeIds: ReadonlySet<string>,
    event: CingulateEvaluatePayload['event'],
  ): CingulateNanoItem | null {
    const isObj = Boolean(rawItem && typeof rawItem === 'object' && !Array.isArray(rawItem));
    let result: CingulateNanoItem | null = null;
    if (isObj) {
      const cleaned = this.stripNullFields(rawItem as Record<string, unknown>);
      const candidate = this.buildNormalizedNanoCandidate(cleaned, defaultTopic, activeIds, event);
      const parsed = cingulateNanoItemSchema.safeParse(candidate);
      result = parsed.success ? parsed.data : null;
    }
    return result;
  }

  private normalizeDirectItemsArray(
    rawItems: unknown[],
    event: CingulateEvaluatePayload['event'],
    activeIds: ReadonlySet<string>,
  ): CingulateNanoItem[] {
    const defaultTopic = CINGULATE_DEFAULT_TOPIC_BY_EVENT[event];
    const normalizedList: CingulateNanoItem[] = [];
    for (const rawItem of rawItems) {
      const normalized = this.normalizeNanoItem(rawItem, defaultTopic, activeIds, event);
      if (normalized) {
        normalizedList.push(normalized);
      }
    }
    return normalizedList;
  }

  private filterAuditDirectItems(
    rawDirectItems: CingulateNanoItem[],
    minConfidence: number,
    event: CingulateEvaluatePayload['event'],
  ): MemoryFeedbackItem[] {
    const accepted: MemoryFeedbackItem[] = [];
    for (const item of rawDirectItems) {
      const valid = this.isValidFeedbackCandidate(item, minConfidence, event);
      if (valid) {
        accepted.push(item);
      }
    }
    return accepted.slice(0, CINGULATE_MAX_ITEMS_PER_EVAL);
  }

  private parseAuditOutput(
    rawText: string,
    event: CingulateEvaluatePayload['event'],
    activeIds: ReadonlySet<string>,
  ): CingulateAuditOutput | null {
    let audit: CingulateAuditOutput | null = null;
    try {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      audit = jsonMatch
        ? this.validateAuditJson(jsonMatch[0], event, activeIds)
        : null;
    } catch {
      audit = null;
    }
    return audit;
  }

  private validateAuditJson(
    rawJsonText: string,
    event: CingulateEvaluatePayload['event'],
    activeIds: ReadonlySet<string>,
  ): CingulateAuditOutput | null {
    const parsedJson: unknown = JSON.parse(rawJsonText);
    const isObj = Boolean(
      parsedJson && typeof parsedJson === 'object' && !Array.isArray(parsedJson),
    );
    let result: CingulateAuditOutput | null = null;
    if (isObj) {
      const cleaned = this.stripNullFields(parsedJson as Record<string, unknown>);
      const rawDirect = Array.isArray(cleaned.directItems) ? cleaned.directItems : null;
      const directItems = rawDirect
        ? this.normalizeDirectItemsArray(rawDirect, event, activeIds)
        : undefined;
      const candidate = {
        ...cleaned,
        ...(directItems ? { directItems } : {}),
      };
      const parsed = cingulateAuditOutputSchema.safeParse(candidate);
      result = parsed.success ? parsed.data : null;
    }
    return result;
  }

  private validateImproveJsonItems(
    rawJsonText: string,
    minConfidence: number,
    payload: CingulateEvaluatePayload,
  ): MemoryFeedbackItem[] {
    const parsedJson: unknown = JSON.parse(rawJsonText);
    const isObj = Boolean(
      parsedJson && typeof parsedJson === 'object' && !Array.isArray(parsedJson),
    );
    const rawItems =
      isObj && Array.isArray((parsedJson as { items?: unknown }).items)
        ? (parsedJson as { items: unknown[] }).items
        : [];
    const activeIds = new Set(payload.recalledMemoryIds ?? []);
    const defaultTopic = CINGULATE_DEFAULT_TOPIC_BY_EVENT[payload.event];
    const accepted: MemoryFeedbackItem[] = [];
    for (const rawItem of rawItems) {
      const normalized = this.normalizeNanoItem(rawItem, defaultTopic, activeIds, payload.event);
      const isValid = normalized
        ? this.isValidFeedbackCandidate(normalized, minConfidence, payload.event)
        : false;
      if (normalized && isValid) {
        accepted.push(normalized);
      }
    }
    return accepted.slice(0, CINGULATE_MAX_ITEMS_PER_EVAL);
  }

  private parseImproveFeedbackItems(
    rawText: string,
    minConfidence: number,
    fallbackPayload: CingulateEvaluatePayload,
  ): MemoryFeedbackItem[] {
    let items: MemoryFeedbackItem[] | null = null;
    try {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      items = jsonMatch
        ? this.validateImproveJsonItems(jsonMatch[0], minConfidence, fallbackPayload)
        : null;
    } catch {
      items = null;
    }
    return items ?? [];
  }

  private buildFeedbackResult(
    current: CingulateBody,
    payload: CingulateEvaluatePayload,
    items: MemoryFeedbackItem[],
    source: CingulateFeedbackResult['source'],
  ): CingulateFeedbackResult {
    return {
      sessionId: payload.sessionId ?? (current.sessionId || undefined),
      event: payload.event,
      source,
      items,
      timestamp: Date.now(),
    };
  }

  private buildEvaluatedOutputPatch(
    event: CingulateEvaluatePayload['event'],
    consolidatedCount: number,
  ): Partial<CingulateBody> {
    return {
      lastEvaluated: {
        event,
        consolidatedCount,
        timestamp: Date.now(),
      },
    };
  }

  private buildError(operation: string, message: string): CingulateError {
    return {
      operation,
      message,
      timestamp: Date.now(),
    };
  }

  @onDispositionPresent<CingulateBody['pendingPipelineConfigurePayload']>(
    'pendingPipelineConfigurePayload',
  )
  private onPipelineConfigurePresent(
    payload: NonNullable<CingulateBody['pendingPipelineConfigurePayload']>,
  ): void {
    this.pulse(StreamPipelineSignalType.CONFIGURE, payload);
  }

  @onDispositionPresent<CingulateBody['pendingPipelineResetPayload']>(
    'pendingPipelineResetPayload',
  )
  private onPipelineResetPresent(
    payload: NonNullable<CingulateBody['pendingPipelineResetPayload']>,
  ): void {
    this.pulse(StreamPipelineSignalType.RESET, payload);
  }

  @onDispositionPresent<CingulateBody['pendingCancelPayload']>('pendingCancelPayload')
  private onCancelLlmPresent(payload: NonNullable<CingulateBody['pendingCancelPayload']>): void {
    this.pulse(LlmSignalType.CANCEL, payload);
  }

  @onDispositionPresent<CingulateBody['pendingLlmCreateSessionPayload']>(
    'pendingLlmCreateSessionPayload',
  )
  private onCreateSessionLlmPresent(
    payload: NonNullable<CingulateBody['pendingLlmCreateSessionPayload']>,
  ): void {
    this.pulse(LlmSignalType.CREATE_SESSION, payload);
  }

  @onDispositionPresent<CingulateBody['pendingPipelineFailPayload']>(
    'pendingPipelineFailPayload',
  )
  private onPipelineFailPresent(
    payload: NonNullable<CingulateBody['pendingPipelineFailPayload']>,
  ): void {
    this.pulse(StreamPipelineSignalType.FAIL, payload);
  }

  @onDispositionPresent<CingulateBody['pendingPipelineTransformedPayload']>(
    'pendingPipelineTransformedPayload',
  )
  private onPipelineTransformedPresent(
    payload: NonNullable<CingulateBody['pendingPipelineTransformedPayload']>,
  ): void {
    this.pulse(StreamPipelineSignalType.TRANSFORMED, payload);
  }

  @onDispositionPresent<CingulateBody['pendingPipelineWrittenPayload']>(
    'pendingPipelineWrittenPayload',
  )
  private onPipelineWrittenPresent(
    payload: NonNullable<CingulateBody['pendingPipelineWrittenPayload']>,
  ): void {
    this.pulse(StreamPipelineSignalType.WRITTEN, payload);
  }

  @onDispositionPresent<CingulateBody['pendingInferPayload']>('pendingInferPayload')
  private onInferPresent(payload: NonNullable<CingulateBody['pendingInferPayload']>): void {
    this.pulse(LlmSignalType.INFER, payload);
  }

  @onDispositionPresent<CingulateReadyResult>('lastReady')
  private onReadyPresent(payload: CingulateReadyResult): void {
    this.pulse(SignalType.READY, payload);
  }

  @onDispositionPresent<CingulateFeedbackResult>('lastFeedback')
  private onFeedbackPresent(payload: CingulateFeedbackResult): void {
    this.pulse(SignalType.FEEDBACK, payload);
  }

  @onDispositionPresent<CingulateEvaluatedResult>('lastEvaluated')
  private onEvaluatedPresent(payload: CingulateEvaluatedResult): void {
    this.pulse(SignalType.EVALUATED, payload);
  }

  @onDispositionPresent<CingulateError>('lastError')
  private onErrorPresent(payload: CingulateError): void {
    this.pulse(SignalType.ERROR, payload);
  }
}

export default OffscreenCingulateUca;
