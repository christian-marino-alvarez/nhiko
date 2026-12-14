import {
  Capability,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  DEFAULT_STREAM_PIPELINE_BODY,
  DEFAULT_STREAM_PIPELINE_MAX_BUFFERED,
  DEFAULT_STREAM_PIPELINE_TRANSFORM_TIMEOUT_MS,
  DEFAULT_STREAM_PIPELINE_WRITE_TIMEOUT_MS,
  DataType,
  STREAM_PIPELINE_AIM,
  STREAM_PIPELINE_ID,
  SignalType,
} from '../constants.mjs';
import {
  streamPipelineConfigurePayloadSchema,
  streamPipelineControlPayloadSchema,
  streamPipelineDrainedEventSchema,
  streamPipelineEnqueuePayloadSchema,
  streamPipelineErrorEventSchema,
  streamPipelineFailPayloadSchema,
  streamPipelineProcessEventSchema,
  streamPipelineTransformedPayloadSchema,
  streamPipelineWriteEventSchema,
  streamPipelineWrittenPayloadSchema,
} from '../schema.mjs';
import type {
  StreamPipelineBody,
  StreamPipelineConfigurePayload,
  StreamPipelineDrainedEvent,
  StreamPipelineEnqueuePayload,
  StreamPipelineErrorEvent,
  StreamPipelineFailPayload,
  StreamPipelineProcessEvent,
  StreamPipelineTransformedPayload,
  StreamPipelineWriteEvent,
  StreamPipelineWrittenPayload,
} from '../types.mjs';

type TransformOutcome =
  | { kind: 'output'; output: unknown }
  | { kind: 'skip' }
  | { kind: 'fail'; operation: string; message: string }
  | { kind: 'cancelled' };

type WriteOutcome =
  | { kind: 'written' }
  | { kind: 'fail'; operation: string; message: string }
  | { kind: 'cancelled' };

interface BufferedEntry {
  id: string;
  item: unknown;
  coalesceKey?: string;
  priority: number;
}

interface PipelineChunk {
  id: string;
  item: unknown;
  generation: number;
}

interface TransformedChunk {
  id: string;
  output: unknown;
  generation: number;
}

interface PendingStage<TOutcome> {
  itemId: string;
  generation: number;
  resolve: (outcome: TOutcome) => void;
  timerId: ReturnType<typeof setTimeout> | null;
}

interface PipelineRuntime {
  configured: boolean;
  paused: boolean;
  hasManualGateToggle: boolean;
  maxBuffered: number;
  transformTimeoutMs: number;
  writeTimeoutMs: number;
  generation: number;
  buffer: BufferedEntry[];
  activeItemId: string | null;
  controller: ReadableStreamDefaultController<PipelineChunk> | null;
  pendingTransform: PendingStage<TransformOutcome> | null;
  pendingWrite: PendingStage<WriteOutcome> | null;
}

const PIPELINE_RUNTIME_BY_INSTANCE = new WeakMap<OffscreenStreamPipeline, PipelineRuntime>();
let pipelineItemSeq = 0;

function nextPipelineItemId(): string {
  pipelineItemSeq += 1;
  return `sp_${pipelineItemSeq}`;
}

function clearStageTimer<TOutcome>(stage: PendingStage<TOutcome>): void {
  if (stage.timerId !== null) {
    clearTimeout(stage.timerId);
    stage.timerId = null;
  }
}

function clearMatchingPendingTransform(
  runtime: PipelineRuntime,
  stage: PendingStage<TransformOutcome>,
): void {
  if (runtime.pendingTransform === stage) {
    runtime.pendingTransform = null;
  }
}

function clearMatchingPendingWrite(
  runtime: PipelineRuntime,
  stage: PendingStage<WriteOutcome>,
): void {
  if (runtime.pendingWrite === stage) {
    runtime.pendingWrite = null;
  }
}

function selectNextBufferIndex(buffer: BufferedEntry[]): number {
  let bestIdx = 0;
  let bestPriority = buffer[0]?.priority ?? 0;
  for (let i = 1; i < buffer.length; i += 1) {
    const candidate = buffer[i];
    if (candidate !== undefined && candidate.priority > bestPriority) {
      bestIdx = i;
      bestPriority = candidate.priority;
    }
  }
  return bestIdx;
}

function selectEvictionBufferIndex(buffer: BufferedEntry[]): number {
  let worstIdx = 0;
  let worstPriority = buffer[0]?.priority ?? 0;
  for (let i = 1; i < buffer.length; i += 1) {
    const candidate = buffer[i];
    if (candidate !== undefined && candidate.priority < worstPriority) {
      worstIdx = i;
      worstPriority = candidate.priority;
    }
  }
  return worstIdx;
}

function enqueueBufferEntry(
  runtime: PipelineRuntime,
  payload: StreamPipelineEnqueuePayload,
): void {
  const coalesceKey =
    typeof payload.coalesceKey === 'string' && payload.coalesceKey.length > 0
      ? payload.coalesceKey
      : undefined;
  const priority = payload.priority ?? 0;
  const entry: BufferedEntry = {
    id: nextPipelineItemId(),
    item: payload.item,
    ...(coalesceKey !== undefined ? { coalesceKey } : {}),
    priority,
  };
  const existingIdx =
    coalesceKey !== undefined
      ? runtime.buffer.findIndex((item) => item.coalesceKey === coalesceKey)
      : -1;
  if (existingIdx >= 0) {
    runtime.buffer[existingIdx] = entry;
  } else {
    runtime.buffer.push(entry);
  }
  if (runtime.buffer.length > runtime.maxBuffered) {
    const victimIdx = selectEvictionBufferIndex(runtime.buffer);
    runtime.buffer.splice(victimIdx, 1);
  }
}

function resolvePendingTransformSuccess(
  runtime: PipelineRuntime,
  payload: StreamPipelineTransformedPayload,
): void {
  const pending = runtime.pendingTransform;
  const isMatch =
    pending !== null &&
    pending.itemId === payload.id &&
    pending.generation === runtime.generation;
  if (isMatch) {
    const outcome: TransformOutcome = payload.skip
      ? { kind: 'skip' }
      : { kind: 'output', output: payload.output };
    pending.resolve(outcome);
  }
}

function resolvePendingWriteSuccess(
  runtime: PipelineRuntime,
  payload: StreamPipelineWrittenPayload,
): void {
  const pending = runtime.pendingWrite;
  const isMatch =
    pending !== null &&
    pending.itemId === payload.id &&
    pending.generation === runtime.generation;
  if (isMatch) {
    pending.resolve({ kind: 'written' });
  }
}

function resolvePendingFailure(
  runtime: PipelineRuntime,
  payload: StreamPipelineFailPayload,
): void {
  const pendingTransform = runtime.pendingTransform;
  const matchesTransform =
    payload.stage !== 'write' &&
    pendingTransform !== null &&
    pendingTransform.itemId === payload.id &&
    pendingTransform.generation === runtime.generation;
  if (matchesTransform) {
    pendingTransform.resolve({
      kind: 'fail',
      operation: 'transform',
      message: payload.reason ?? 'Transform stage failed',
    });
  }
  const pendingWrite = runtime.pendingWrite;
  const matchesWrite =
    !matchesTransform &&
    payload.stage !== 'transform' &&
    pendingWrite !== null &&
    pendingWrite.itemId === payload.id &&
    pendingWrite.generation === runtime.generation;
  if (matchesWrite) {
    pendingWrite.resolve({
      kind: 'fail',
      operation: 'write',
      message: payload.reason ?? 'Write stage failed',
    });
  }
}

function cancelInFlightRuntime(runtime: PipelineRuntime): void {
  runtime.generation += 1;
  runtime.buffer = [];
  runtime.activeItemId = null;
  const pendingTransform = runtime.pendingTransform;
  if (pendingTransform !== null) {
    pendingTransform.resolve({ kind: 'cancelled' });
  }
  const pendingWrite = runtime.pendingWrite;
  if (pendingWrite !== null) {
    pendingWrite.resolve({ kind: 'cancelled' });
  }
}

function closePipelineController(runtime: PipelineRuntime): void {
  if (runtime.controller !== null) {
    try {
      runtime.controller.close();
    } catch {
      // Stream controller may already be closed or errored.
    }
    runtime.controller = null;
  }
}

/**
 * OffscreenStreamPipeline: Atomic Web Streams sequential pipeline capability.
 * Enforces single-item backpressure (`highWaterMark: 1` writable / `0` transform readable),
 * bounded priority/coalescing buffer, pause/resume gating without prefetch leaks,
 * generation-safe reset, and multi-instance owner isolation.
 */
export class OffscreenStreamPipeline extends Capability<StreamPipelineBody> {
  public static readonly __ID__: string = STREAM_PIPELINE_ID;
  public static readonly AIM: string = STREAM_PIPELINE_AIM;

  public static override disposition: Disposition<StreamPipelineBody> = {
    aim: {
      description: STREAM_PIPELINE_AIM,
      body: { ...DEFAULT_STREAM_PIPELINE_BODY },
    },
    reactTo: [
      SignalType.CONFIGURE,
      SignalType.ENQUEUE,
      SignalType.TRANSFORMED,
      SignalType.WRITTEN,
      SignalType.FAIL,
      SignalType.PAUSE,
      SignalType.RESUME,
      SignalType.RESET,
    ],
    inputs: [
      {
        signal: SignalType.CONFIGURE,
        type: DataType.CONFIGURE_PAYLOAD,
        schema: streamPipelineConfigurePayloadSchema,
        description: 'Configure buffer capacity, stage timeouts, and initial pause gate once on first setup',
        handler: OffscreenStreamPipeline.prototype.handleConfigure,
      },
      {
        signal: SignalType.ENQUEUE,
        type: DataType.ENQUEUE_PAYLOAD,
        schema: streamPipelineEnqueuePayloadSchema,
        description: 'Enqueue an item into the bounded coalescing priority buffer',
        handler: OffscreenStreamPipeline.prototype.handleEnqueue,
      },
      {
        signal: SignalType.TRANSFORMED,
        type: DataType.TRANSFORMED_PAYLOAD,
        schema: streamPipelineTransformedPayloadSchema,
        description: 'Resolve the active transform stage with transformed output or skip=true',
        handler: OffscreenStreamPipeline.prototype.handleTransformed,
      },
      {
        signal: SignalType.WRITTEN,
        type: DataType.WRITTEN_PAYLOAD,
        schema: streamPipelineWrittenPayloadSchema,
        description: 'Acknowledge completion of the active write stage',
        handler: OffscreenStreamPipeline.prototype.handleWritten,
      },
      {
        signal: SignalType.FAIL,
        type: DataType.FAIL_PAYLOAD,
        schema: streamPipelineFailPayloadSchema,
        description: 'Fail the active transform or write stage by item id',
        handler: OffscreenStreamPipeline.prototype.handleFail,
      },
      {
        signal: SignalType.PAUSE,
        type: DataType.CONTROL_PAYLOAD,
        schema: streamPipelineControlPayloadSchema,
        description: 'Pause pumping new buffered items without prefetching into TransformStream',
        handler: OffscreenStreamPipeline.prototype.handlePause,
      },
      {
        signal: SignalType.RESUME,
        type: DataType.CONTROL_PAYLOAD,
        schema: streamPipelineControlPayloadSchema,
        description: 'Resume pumping buffered items sequentially',
        handler: OffscreenStreamPipeline.prototype.handleResume,
      },
      {
        signal: SignalType.RESET,
        type: DataType.CONTROL_PAYLOAD,
        schema: streamPipelineControlPayloadSchema,
        description: 'Bump generation, clear buffer, and cancel in-flight deferreds cleanly',
        handler: OffscreenStreamPipeline.prototype.handleReset,
      },
    ],
    outputs: [
      {
        signal: SignalType.PROCESS,
        type: DataType.PROCESS_EVENT,
        schema: streamPipelineProcessEventSchema,
        description: 'Emitted when the active item enters TransformStream',
      },
      {
        signal: SignalType.WRITE,
        type: DataType.WRITE_EVENT,
        schema: streamPipelineWriteEventSchema,
        description: 'Emitted when the transformed output enters WritableStream',
      },
      {
        signal: SignalType.DRAINED,
        type: DataType.DRAINED_EVENT,
        schema: streamPipelineDrainedEventSchema,
        description: 'Emitted after an item finishes writing or is skipped cleanly',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_EVENT,
        schema: streamPipelineErrorEventSchema,
        description: 'Emitted when validation, stage failure, or stage watchdog timeout occurs',
      },
    ],
  };

  public constructor(id: string = OffscreenStreamPipeline.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    this.ensurePipelineRuntime();
  }

  public override denervate(): void {
    const runtime = PIPELINE_RUNTIME_BY_INSTANCE.get(this);
    if (runtime !== undefined) {
      cancelInFlightRuntime(runtime);
      closePipelineController(runtime);
      PIPELINE_RUNTIME_BY_INSTANCE.delete(this);
    }
    super.denervate();
  }

  private handleConfigure(signal: Signal): void {
    if (this.isSignalFromOwner(signal)) {
      this.processConfigureSignal(signal);
    }
  }

  private handleEnqueue(signal: Signal): void {
    if (this.isSignalFromOwner(signal)) {
      this.processEnqueueSignal(signal);
    }
  }

  private handleTransformed(signal: Signal): void {
    if (this.isSignalFromOwner(signal)) {
      this.processTransformedSignal(signal);
    }
  }

  private handleWritten(signal: Signal): void {
    if (this.isSignalFromOwner(signal)) {
      this.processWrittenSignal(signal);
    }
  }

  private handleFail(signal: Signal): void {
    if (this.isSignalFromOwner(signal)) {
      this.processFailSignal(signal);
    }
  }

  private handlePause(signal: Signal): void {
    if (this.isSignalFromOwner(signal)) {
      this.processPauseSignal(signal);
    }
  }

  private handleResume(signal: Signal): void {
    if (this.isSignalFromOwner(signal)) {
      this.processResumeSignal(signal);
    }
  }

  private handleReset(signal: Signal): void {
    if (this.isSignalFromOwner(signal)) {
      this.processResetSignal(signal);
    }
  }

  private processConfigureSignal(signal: Signal): void {
    const parsed = streamPipelineConfigurePayloadSchema.safeParse(signal?.value ?? {});
    const runtime = this.ensurePipelineRuntime();
    const patch = parsed.success
      ? this.applyConfigureRuntime(runtime, parsed.data)
      : this.buildErrorPatch('configure', parsed.error.message);
    this.updateDisposition(patch);
    if (parsed.success) {
      this.pumpNext(runtime);
    }
  }

  private processEnqueueSignal(signal: Signal): void {
    const parsed = streamPipelineEnqueuePayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const runtime = this.ensurePipelineRuntime();
      enqueueBufferEntry(runtime, parsed.data);
      this.pumpNext(runtime);
    } else {
      const patch = this.buildErrorPatch('enqueue', parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private processTransformedSignal(signal: Signal): void {
    const parsed = streamPipelineTransformedPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const runtime = this.ensurePipelineRuntime();
      resolvePendingTransformSuccess(runtime, parsed.data);
    } else {
      const raw = signal?.value as { id?: string } | undefined;
      const patch = this.buildErrorPatch('transformed', parsed.error.message, raw?.id);
      this.updateDisposition(patch);
    }
  }

  private processWrittenSignal(signal: Signal): void {
    const parsed = streamPipelineWrittenPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const runtime = this.ensurePipelineRuntime();
      resolvePendingWriteSuccess(runtime, parsed.data);
    } else {
      const raw = signal?.value as { id?: string } | undefined;
      const patch = this.buildErrorPatch('written', parsed.error.message, raw?.id);
      this.updateDisposition(patch);
    }
  }

  private processFailSignal(signal: Signal): void {
    const parsed = streamPipelineFailPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const runtime = this.ensurePipelineRuntime();
      resolvePendingFailure(runtime, parsed.data);
    } else {
      const raw = signal?.value as { id?: string } | undefined;
      const patch = this.buildErrorPatch('fail', parsed.error.message, raw?.id);
      this.updateDisposition(patch);
    }
  }

  private processPauseSignal(signal: Signal): void {
    const parsed = streamPipelineControlPayloadSchema.safeParse(signal?.value ?? {});
    const cleared = this.buildClearedOutputSlotsPatch();
    let patch: Partial<StreamPipelineBody>;
    if (parsed.success) {
      const runtime = this.ensurePipelineRuntime();
      runtime.paused = true;
      runtime.hasManualGateToggle = true;
      patch = { ...cleared, paused: true };
    } else {
      patch = this.buildErrorPatch('pause', parsed.error.message);
    }
    this.updateDisposition(patch);
  }

  private processResumeSignal(signal: Signal): void {
    const parsed = streamPipelineControlPayloadSchema.safeParse(signal?.value ?? {});
    const cleared = this.buildClearedOutputSlotsPatch();
    let runtime: PipelineRuntime | null = null;
    let patch: Partial<StreamPipelineBody>;
    if (parsed.success) {
      runtime = this.ensurePipelineRuntime();
      runtime.paused = false;
      runtime.hasManualGateToggle = true;
      patch = { ...cleared, paused: false };
    } else {
      patch = this.buildErrorPatch('resume', parsed.error.message);
    }
    this.updateDisposition(patch);
    if (runtime !== null) {
      this.pumpNext(runtime);
    }
  }

  private processResetSignal(signal: Signal): void {
    const parsed = streamPipelineControlPayloadSchema.safeParse(signal?.value ?? {});
    let patch: Partial<StreamPipelineBody>;
    if (parsed.success) {
      const runtime = this.ensurePipelineRuntime();
      cancelInFlightRuntime(runtime);
      patch = this.buildClearedOutputSlotsPatch();
    } else {
      patch = this.buildErrorPatch('reset', parsed.error.message);
    }
    this.updateDisposition(patch);
  }

  private applyConfigureRuntime(
    runtime: PipelineRuntime,
    config: StreamPipelineConfigurePayload,
  ): Partial<StreamPipelineBody> {
    const canApplyInitialPaused = !runtime.configured && !runtime.hasManualGateToggle;
    if (canApplyInitialPaused && config.initialPaused !== undefined) {
      runtime.paused = config.initialPaused;
    }
    if (config.maxBuffered !== undefined) {
      runtime.maxBuffered = config.maxBuffered;
    }
    if (config.transformTimeoutMs !== undefined) {
      runtime.transformTimeoutMs = config.transformTimeoutMs;
    }
    if (config.writeTimeoutMs !== undefined) {
      runtime.writeTimeoutMs = config.writeTimeoutMs;
    }
    runtime.configured = true;
    const cleared = this.buildClearedOutputSlotsPatch();
    return {
      ...cleared,
      configured: true,
      paused: runtime.paused,
    };
  }

  private ensurePipelineRuntime(): PipelineRuntime {
    let runtime = PIPELINE_RUNTIME_BY_INSTANCE.get(this);
    if (runtime === undefined) {
      runtime = this.createPipelineRuntime();
      PIPELINE_RUNTIME_BY_INSTANCE.set(this, runtime);
    }
    return runtime;
  }

  private createPipelineRuntime(): PipelineRuntime {
    const runtime: PipelineRuntime = {
      configured: false,
      paused: false,
      hasManualGateToggle: false,
      maxBuffered: DEFAULT_STREAM_PIPELINE_MAX_BUFFERED,
      transformTimeoutMs: DEFAULT_STREAM_PIPELINE_TRANSFORM_TIMEOUT_MS,
      writeTimeoutMs: DEFAULT_STREAM_PIPELINE_WRITE_TIMEOUT_MS,
      generation: 1,
      buffer: [],
      activeItemId: null,
      controller: null,
      pendingTransform: null,
      pendingWrite: null,
    };
    const readable = new ReadableStream<PipelineChunk>({
      start: (controller) => {
        runtime.controller = controller;
      },
      cancel: () => {
        runtime.controller = null;
      },
    });
    const transformStream = new TransformStream<PipelineChunk, TransformedChunk>(
      {
        transform: (chunk, controller) => this.executeTransformChunk(runtime, chunk, controller),
      },
      { highWaterMark: 1 },
      { highWaterMark: 0 },
    );
    const writableStream = new WritableStream<TransformedChunk>(
      {
        write: (chunk) => this.executeWriteChunk(runtime, chunk),
      },
      { highWaterMark: 1 },
    );
    readable
      .pipeThrough(transformStream)
      .pipeTo(writableStream)
      .catch(() => {});
    return runtime;
  }

  private pumpNext(runtime: PipelineRuntime): void {
    const canPump =
      !runtime.paused &&
      runtime.activeItemId === null &&
      runtime.buffer.length > 0 &&
      runtime.controller !== null;
    if (canPump && runtime.controller !== null) {
      const nextIdx = selectNextBufferIndex(runtime.buffer);
      const nextEntry = runtime.buffer.splice(nextIdx, 1)[0] as BufferedEntry;
      runtime.activeItemId = nextEntry.id;
      runtime.controller.enqueue({
        id: nextEntry.id,
        item: nextEntry.item,
        generation: runtime.generation,
      });
    }
  }

  private async executeTransformChunk(
    runtime: PipelineRuntime,
    chunk: PipelineChunk,
    controller: TransformStreamDefaultController<TransformedChunk>,
  ): Promise<void> {
    if (chunk.generation === runtime.generation) {
      const transformPromise = this.awaitTransformStage(runtime, chunk.id, chunk.generation);
      const processEvent: StreamPipelineProcessEvent = {
        id: chunk.id,
        item: chunk.item,
        timestamp: Date.now(),
      };
      const cleared = this.buildClearedOutputSlotsPatch();
      const patch: Partial<StreamPipelineBody> = {
        ...cleared,
        pendingProcess: processEvent,
      };
      this.updateDisposition(patch);
      const outcome = await transformPromise;
      this.applyTransformOutcome(runtime, chunk, controller, outcome);
    }
  }

  private async executeWriteChunk(
    runtime: PipelineRuntime,
    chunk: TransformedChunk,
  ): Promise<void> {
    if (chunk.generation === runtime.generation) {
      const writePromise = this.awaitWriteStage(runtime, chunk.id, chunk.generation);
      const writeEvent: StreamPipelineWriteEvent = {
        id: chunk.id,
        output: chunk.output,
        timestamp: Date.now(),
      };
      const cleared = this.buildClearedOutputSlotsPatch();
      const patch: Partial<StreamPipelineBody> = {
        ...cleared,
        pendingWrite: writeEvent,
      };
      this.updateDisposition(patch);
      const outcome = await writePromise;
      this.applyWriteOutcome(runtime, chunk, outcome);
    }
  }

  private awaitTransformStage(
    runtime: PipelineRuntime,
    itemId: string,
    generation: number,
  ): Promise<TransformOutcome> {
    return new Promise<TransformOutcome>((resolve) => {
      let settled = false;
      let stageRef: PendingStage<TransformOutcome>;
      const settle = (outcome: TransformOutcome): void => {
        if (!settled) {
          settled = true;
          clearStageTimer(stageRef);
          clearMatchingPendingTransform(runtime, stageRef);
          resolve(outcome);
        }
      };
      const timerId = setTimeout(() => {
        const timeoutOutcome: TransformOutcome = {
          kind: 'fail',
          operation: 'transform',
          message: `Transform stage timed out after ${runtime.transformTimeoutMs}ms`,
        };
        settle(timeoutOutcome);
      }, runtime.transformTimeoutMs);
      stageRef = {
        itemId,
        generation,
        resolve: settle,
        timerId,
      };
      runtime.pendingTransform = stageRef;
    });
  }

  private awaitWriteStage(
    runtime: PipelineRuntime,
    itemId: string,
    generation: number,
  ): Promise<WriteOutcome> {
    return new Promise<WriteOutcome>((resolve) => {
      let settled = false;
      let stageRef: PendingStage<WriteOutcome>;
      const settle = (outcome: WriteOutcome): void => {
        if (!settled) {
          settled = true;
          clearStageTimer(stageRef);
          clearMatchingPendingWrite(runtime, stageRef);
          resolve(outcome);
        }
      };
      const timerId = setTimeout(() => {
        const timeoutOutcome: WriteOutcome = {
          kind: 'fail',
          operation: 'write',
          message: `Write stage timed out after ${runtime.writeTimeoutMs}ms`,
        };
        settle(timeoutOutcome);
      }, runtime.writeTimeoutMs);
      stageRef = {
        itemId,
        generation,
        resolve: settle,
        timerId,
      };
      runtime.pendingWrite = stageRef;
    });
  }

  private applyTransformOutcome(
    runtime: PipelineRuntime,
    chunk: PipelineChunk,
    controller: TransformStreamDefaultController<TransformedChunk>,
    outcome: TransformOutcome,
  ): void {
    const timestamp = Date.now();
    let slotPatch: Partial<StreamPipelineBody> | null = null;
    switch (outcome.kind) {
      case 'output':
        controller.enqueue({
          id: chunk.id,
          output: outcome.output,
          generation: chunk.generation,
        });
        break;
      case 'skip':
        slotPatch = {
          pendingDrained: {
            id: chunk.id,
            skipped: true,
            timestamp,
          },
        };
        break;
      case 'fail':
        slotPatch = {
          pendingError: {
            id: chunk.id,
            operation: outcome.operation,
            message: outcome.message,
            timestamp,
          },
        };
        break;
      case 'cancelled':
        break;
    }
    if (slotPatch !== null) {
      this.emitOutcomePatchAndAdvance(runtime, chunk.id, chunk.generation, slotPatch);
    }
  }

  private applyWriteOutcome(
    runtime: PipelineRuntime,
    chunk: TransformedChunk,
    outcome: WriteOutcome,
  ): void {
    const timestamp = Date.now();
    let slotPatch: Partial<StreamPipelineBody> | null = null;
    switch (outcome.kind) {
      case 'written':
        slotPatch = {
          pendingDrained: {
            id: chunk.id,
            skipped: false,
            timestamp,
          },
        };
        break;
      case 'fail':
        slotPatch = {
          pendingError: {
            id: chunk.id,
            operation: outcome.operation,
            message: outcome.message,
            timestamp,
          },
        };
        break;
      case 'cancelled':
        break;
    }
    if (slotPatch !== null) {
      this.emitOutcomePatchAndAdvance(runtime, chunk.id, chunk.generation, slotPatch);
    }
  }

  private emitOutcomePatchAndAdvance(
    runtime: PipelineRuntime,
    itemId: string,
    generation: number,
    slotPatch: Partial<StreamPipelineBody>,
  ): void {
    const cleared = this.buildClearedOutputSlotsPatch();
    const patch: Partial<StreamPipelineBody> = {
      ...cleared,
      ...slotPatch,
    };
    this.updateDisposition(patch);
    if (generation === runtime.generation && runtime.activeItemId === itemId) {
      runtime.activeItemId = null;
      this.pumpNext(runtime);
    }
  }

  private isSignalFromOwner(signal: Signal): boolean {
    const separatorIndex = this.id.lastIndexOf(':');
    const ownerId = separatorIndex > 0 ? this.id.slice(0, separatorIndex) : null;
    const matchesOwner = ownerId === null || signal.source === ownerId;
    return matchesOwner;
  }

  private buildClearedOutputSlotsPatch(): Partial<StreamPipelineBody> {
    return {
      pendingProcess: null,
      pendingWrite: null,
      pendingDrained: null,
      pendingError: null,
    };
  }

  private buildErrorPatch(
    operation: string,
    message: string,
    id?: string,
  ): Partial<StreamPipelineBody> {
    const cleared = this.buildClearedOutputSlotsPatch();
    const errorEvent: StreamPipelineErrorEvent = {
      ...(id ? { id } : {}),
      operation,
      message,
      timestamp: Date.now(),
    };
    return {
      ...cleared,
      pendingError: errorEvent,
    };
  }

  @onDispositionPresent<StreamPipelineProcessEvent>('pendingProcess')
  private onPendingProcessPresent(payload: StreamPipelineProcessEvent): void {
    this.pulse(SignalType.PROCESS, payload);
  }

  @onDispositionPresent<StreamPipelineWriteEvent>('pendingWrite')
  private onPendingWritePresent(payload: StreamPipelineWriteEvent): void {
    this.pulse(SignalType.WRITE, payload);
  }

  @onDispositionPresent<StreamPipelineDrainedEvent>('pendingDrained')
  private onPendingDrainedPresent(payload: StreamPipelineDrainedEvent): void {
    this.pulse(SignalType.DRAINED, payload);
  }

  @onDispositionPresent<StreamPipelineErrorEvent>('pendingError')
  private onPendingErrorPresent(payload: StreamPipelineErrorEvent): void {
    this.pulse(SignalType.ERROR, payload);
  }
}

export default OffscreenStreamPipeline;
