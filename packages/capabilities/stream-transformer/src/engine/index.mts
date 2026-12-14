import {
  Capability,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  DataType,
  DEFAULT_STREAM_TRANSFORMER_BODY,
  SignalType,
} from '../constants.mjs';
import {
  createSchemaJsonStreamDemux,
  type SchemaJsonStreamCancelReason,
  type SchemaJsonStreamItemEvent,
  type SchemaJsonStreamOptions,
  type SchemaJsonStreamResult,
} from '../schema-json-stream.mjs';
import {
  streamTransformerCompletedResultSchema,
  streamTransformerDropPayloadSchema,
  streamTransformerErrorResultSchema,
  streamTransformerFieldsResultSchema,
  streamTransformerGatePayloadSchema,
  streamTransformerGatedResultSchema,
  streamTransformerItemResultSchema,
  streamTransformerPayloadSchema,
  streamTransformerTransformedResultSchema,
} from '../schema.mjs';
import type {
  StreamFieldChunk,
  StreamTransformerBody,
  StreamTransformerCompletedResult,
  StreamTransformerDropPayload,
  StreamTransformerFieldsResult,
  StreamTransformerGatePayload,
  StreamTransformerGatedResult,
  StreamTransformerItemResult,
  StreamTransformerPayload,
  StreamTransformerTransformedResult,
} from '../types.mjs';

interface ActiveGateState {
  streamId: string;
  dropped: boolean;
}

interface GateBufferState {
  text: string;
  fields: Record<string, unknown>;
}

const ACTIVE_GATE_BY_INSTANCE = new WeakMap<StreamTransformer, ActiveGateState>();
const SEEN_SIGNALS_BY_INSTANCE = new WeakMap<StreamTransformer, WeakSet<Signal>>();
let gateSequence = 0;

export class StreamTransformer extends Capability<StreamTransformerBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM = AIM;

  static override disposition: Disposition<StreamTransformerBody> = {
    aim: {
      description: StreamTransformer.AIM,
      body: { ...DEFAULT_STREAM_TRANSFORMER_BODY },
    },
    reactTo: [SignalType.TRANSFORM, SignalType.GATE, SignalType.DROP],
    inputs: [
      {
        signal: SignalType.TRANSFORM,
        type: DataType.TRANSFORM_PAYLOAD,
        schema: streamTransformerPayloadSchema,
        description: 'Parse incoming LLM or Prompt API text stream using an optional JSON Schema',
        handler: StreamTransformer.prototype.handleTransform,
      },
      {
        signal: SignalType.GATE,
        type: DataType.GATE_PAYLOAD,
        schema: streamTransformerGatePayloadSchema,
        description: 'Gate and record a live spoken or field-chunk Web Stream',
        handler: StreamTransformer.prototype.handleGate,
      },
      {
        signal: SignalType.DROP,
        type: DataType.DROP_PAYLOAD,
        schema: streamTransformerDropPayloadSchema,
        description: 'Drop or silence the active gated Web Stream without emitting completion',
        handler: StreamTransformer.prototype.handleDrop,
      },
    ],
    outputs: [
      {
        signal: SignalType.TRANSFORMED,
        type: DataType.TRANSFORMED_RESULT,
        schema: streamTransformerTransformedResultSchema,
        description: 'Per-key continuous StreamFieldChunk ReadableStream',
      },
      {
        signal: SignalType.ITEM,
        type: DataType.ITEM_RESULT,
        schema: streamTransformerItemResultSchema,
        description: 'Parsed top-level JSON array item emitted immediately as it completes during streaming',
      },
      {
        signal: SignalType.FIELDS,
        type: DataType.FIELDS_RESULT,
        schema: streamTransformerFieldsResultSchema,
        description: 'Resolved top-level JSON fields emitted upon stream completion',
      },
      {
        signal: SignalType.GATED,
        type: DataType.GATED_RESULT,
        schema: streamTransformerGatedResultSchema,
        description: 'Gated string ReadableStream ready for downstream TTS consumption',
      },
      {
        signal: SignalType.COMPLETED,
        type: DataType.COMPLETED_RESULT,
        schema: streamTransformerCompletedResultSchema,
        description: 'Full recorded text and optional fields emitted upon clean gated flush',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: streamTransformerErrorResultSchema,
        description: 'Stream processing error',
      },
    ],
  };

  constructor(id: string = StreamTransformer.__ID__) {
    super(id);
  }

  protected override onDenervated(): void {
    this.clearActiveGate();
  }

  public override denervate(): void {
    this.clearActiveGate();
    super.denervate();
  }

  private handleTransform(signal: Signal): void {
    const payload = this.extractPayload<StreamTransformerPayload>(signal.value);
    if (
      this.isSignalFromOwner(signal) &&
      this.markSignalSeenIfFresh(signal) &&
      payload?.stream
    ) {
      const streamId = payload.streamId ?? this.body?.activeStreamId ?? 'default';
      const completionController = new AbortController();
      let cancelReason: SchemaJsonStreamCancelReason = 'JSON_COMPLETE';
      const transformedStream = this.createTransformedStream(
        payload.stream,
        completionController.signal,
        () => cancelReason,
      );

      const demuxOptions: SchemaJsonStreamOptions = {
        emitFields: payload.emitFields,
        emitItemKeys: payload.emitItemKeys,
        onItem: (evt) => {
          this.emitStreamItem(evt, streamId);
        },
      };
      const demux = createSchemaJsonStreamDemux(
        transformedStream,
        payload.schema,
        (reason) => {
          cancelReason = reason;
          completionController.abort();
        },
        demuxOptions,
      );

      this.observeDemuxCompletion(demux, streamId);
      const cleared = this.buildClearedOutputSlotsPatch();
      const timestamp = Date.now();
      const patch: Partial<StreamTransformerBody> = {
        ...cleared,
        activeStreamId: streamId,
        pendingTransformedResult: {
          stream: demux.fieldStream,
          streamId,
          timestamp,
        },
      };
      this.updateDisposition(patch);
    }
  }

  private handleGate(signal: Signal): void {
    const payload = this.extractPayload<StreamTransformerGatePayload>(signal.value);
    if (
      this.isSignalFromOwner(signal) &&
      this.markSignalSeenIfFresh(signal) &&
      payload?.stream &&
      !payload.stream.locked
    ) {
      gateSequence += 1;
      const timestamp = Date.now();
      const streamId = payload.streamId ?? `gate_${timestamp}_${gateSequence}`;
      const allowEmit = payload.allowEmit !== false;
      const targetKey = payload.key;
      const gateState = this.activateGateState(streamId, allowEmit);
      const gateTransform = this.createGateTransform(gateState, targetKey);
      const gatedStream = payload.stream.pipeThrough(gateTransform);
      const cleared = this.buildClearedOutputSlotsPatch();
      const patch: Partial<StreamTransformerBody> = {
        ...cleared,
        pendingGatedResult: {
          stream: gatedStream,
          streamId,
          timestamp,
        },
      };
      this.updateDisposition(patch);
    }
  }

  private handleDrop(signal: Signal): void {
    const payload = this.extractPayload<StreamTransformerDropPayload>(signal.value);
    if (this.isSignalFromOwner(signal) && this.markSignalSeenIfFresh(signal)) {
      this.markActiveGateDropped(payload?.streamId);
    }
  }

  private markSignalSeenIfFresh(signal: Signal): boolean {
    let seen = SEEN_SIGNALS_BY_INSTANCE.get(this);
    if (!seen) {
      seen = new WeakSet<Signal>();
      SEEN_SIGNALS_BY_INSTANCE.set(this, seen);
    }
    const isFresh = !seen.has(signal);
    if (isFresh) {
      seen.add(signal);
    }
    return isFresh;
  }

  private isSignalFromOwner(signal: Signal): boolean {
    const separatorIndex = this.id.lastIndexOf(':');
    let allowed = true;
    if (separatorIndex > 0 && signal.source) {
      const ownerId = this.id.slice(0, separatorIndex);
      allowed = signal.source === ownerId;
    }
    return allowed;
  }

  private activateGateState(streamId: string, allowEmit: boolean): ActiveGateState {
    const prevGate = ACTIVE_GATE_BY_INSTANCE.get(this);
    if (prevGate) {
      prevGate.dropped = true;
    }
    const nextGate: ActiveGateState = {
      streamId,
      dropped: !allowEmit,
    };
    ACTIVE_GATE_BY_INSTANCE.set(this, nextGate);
    return nextGate;
  }

  private markActiveGateDropped(streamId?: string): void {
    const activeGate = ACTIVE_GATE_BY_INSTANCE.get(this);
    if (activeGate && (!streamId || activeGate.streamId === streamId)) {
      activeGate.dropped = true;
    }
  }

  private clearActiveGate(): void {
    const activeGate = ACTIVE_GATE_BY_INSTANCE.get(this);
    if (activeGate) {
      activeGate.dropped = true;
      ACTIVE_GATE_BY_INSTANCE.delete(this);
    }
  }

  private recordCompletedFieldChunk(
    chunk: Partial<StreamFieldChunk>,
    fields: Record<string, unknown>,
  ): void {
    if (chunk.done === true && typeof chunk.key === 'string' && chunk.value !== undefined) {
      fields[chunk.key] = chunk.value;
    }
  }

  private forwardFieldDeltaIfAllowed(
    chunk: Partial<StreamFieldChunk>,
    targetKey: string | undefined,
    gateState: ActiveGateState,
    bufferState: GateBufferState,
    controller: TransformStreamDefaultController<string>,
  ): void {
    const hasDelta = typeof chunk.delta === 'string' && chunk.delta.length > 0;
    const keyMatches = !targetKey || chunk.key === targetKey || chunk.isFallback === true;
    if (!gateState.dropped && hasDelta && keyMatches && chunk.delta) {
      bufferState.text += chunk.delta;
      controller.enqueue(chunk.delta);
    }
  }

  private applyGateChunk(
    chunk: unknown,
    targetKey: string | undefined,
    gateState: ActiveGateState,
    bufferState: GateBufferState,
    controller: TransformStreamDefaultController<string>,
  ): void {
    if (typeof chunk === 'string' && !gateState.dropped && chunk.length > 0) {
      bufferState.text += chunk;
      controller.enqueue(chunk);
    } else if (chunk !== null && typeof chunk === 'object') {
      const fieldChunk = chunk as Partial<StreamFieldChunk>;
      this.recordCompletedFieldChunk(fieldChunk, bufferState.fields);
      this.forwardFieldDeltaIfAllowed(fieldChunk, targetKey, gateState, bufferState, controller);
    }
  }

  private createGateTransform(
    gateState: ActiveGateState,
    targetKey?: string,
  ): TransformStream<unknown, string> {
    const bufferState: GateBufferState = { text: '', fields: {} };
    return new TransformStream<unknown, string>({
      transform: (chunk, controller): void => {
        this.applyGateChunk(chunk, targetKey, gateState, bufferState, controller);
      },
      flush: (): void => {
        if (ACTIVE_GATE_BY_INSTANCE.get(this) === gateState) {
          ACTIVE_GATE_BY_INSTANCE.delete(this);
        }
        const hasText = bufferState.text.trim().length > 0;
        const hasFields = Object.keys(bufferState.fields).length > 0;
        if (!gateState.dropped && (hasText || hasFields)) {
          this.emitGateCompleted(bufferState.text, bufferState.fields, gateState.streamId);
        }
      },
    });
  }

  private emitGateCompleted(
    text: string,
    fields: Record<string, unknown>,
    streamId: string,
  ): void {
    const cleared = this.buildClearedOutputSlotsPatch();
    const timestamp = Date.now();
    const hasFields = Object.keys(fields).length > 0;
    const patch: Partial<StreamTransformerBody> = {
      ...cleared,
      pendingCompletedResult: {
        text,
        ...(hasFields ? { fields } : {}),
        streamId,
        timestamp,
      },
    };
    this.updateDisposition(patch);
  }

  private emitStreamItem(event: SchemaJsonStreamItemEvent, streamId: string): void {
    if (this.body?.activeStreamId === streamId) {
      const cleared = this.buildClearedOutputSlotsPatch();
      const timestamp = Date.now();
      const patch: Partial<StreamTransformerBody> = {
        ...cleared,
        pendingItemResult: {
          key: event.key,
          item: event.item,
          index: event.index,
          streamId,
          timestamp,
        },
      };
      this.updateDisposition(patch);
    }
  }

  private buildClearedOutputSlotsPatch(): Partial<StreamTransformerBody> {
    return {
      lastError: null,
      pendingTransformedResult: null,
      pendingItemResult: null,
      pendingFieldsResult: null,
      pendingGatedResult: null,
      pendingCompletedResult: null,
    };
  }

  private createTransformedStream(
    sourceStream: ReadableStream<string> | AsyncIterable<string>,
    completionSignal?: AbortSignal,
    getCancelReason?: () => SchemaJsonStreamCancelReason,
  ): ReadableStream<string> {
    let cancelUpstream: ((reason?: unknown) => Promise<void>) | null = null;
    return new ReadableStream<string>({
      start: async (controller) => {
        let controllerClosed = false;
        const safeClose = () => {
          if (!controllerClosed) {
            controllerClosed = true;
            try {
              controller.close();
            } catch {
              // Ignore if already closed
            }
          }
        };
        try {
          if (Symbol.asyncIterator in sourceStream) {
            for await (const rawChunk of sourceStream as AsyncIterable<string>) {
              if (completionSignal?.aborted) {
                break;
              }
              const delta = String(rawChunk ?? '');
              if (delta.length > 0) {
                controller.enqueue(delta);
              }
            }
          } else {
            const reader = (sourceStream as ReadableStream<string>).getReader();
            cancelUpstream = async (reason?: unknown) => {
              await reader.cancel(reason).catch(() => {});
            };
            const onCompleteAbort = () => {
              const reason = getCancelReason ? getCancelReason() : 'JSON_COMPLETE';
              safeClose();
              void cancelUpstream?.(reason);
            };
            completionSignal?.addEventListener('abort', onCompleteAbort, { once: true });
            try {
              let reading = !completionSignal?.aborted;
              while (reading) {
                const { done, value } = await reader.read();
                if (done || completionSignal?.aborted) {
                  reading = false;
                } else {
                  const delta = String(value ?? '');
                  if (delta.length > 0) {
                    controller.enqueue(delta);
                  }
                }
              }
            } finally {
              completionSignal?.removeEventListener('abort', onCompleteAbort);
              cancelUpstream = null;
              reader.releaseLock();
            }
          }
          safeClose();
        } catch (err) {
          if (!completionSignal?.aborted) {
            controller.error(err);
          } else {
            safeClose();
          }
        }
      },
      cancel: async (reason) => {
        if (cancelUpstream) {
          await cancelUpstream(reason);
        }
      },
    });
  }

  private observeDemuxCompletion(demux: SchemaJsonStreamResult, streamId: string): void {
    void demux.fieldsPromise
      .then((fields) => {
        if (fields !== null && this.body?.activeStreamId === streamId) {
          const cleared = this.buildClearedOutputSlotsPatch();
          const timestamp = Date.now();
          const patch: Partial<StreamTransformerBody> = {
            ...cleared,
            pendingFieldsResult: {
              fields,
              streamId,
              timestamp,
            },
          };
          this.updateDisposition(patch);
        }
      })
      .catch(() => {});
  }

  @onDispositionPresent<StreamTransformerTransformedResult>('pendingTransformedResult')
  private onTransformedPresent(result: StreamTransformerTransformedResult): void {
    this.pulse(SignalType.TRANSFORMED, result);
  }

  @onDispositionPresent<StreamTransformerItemResult>('pendingItemResult')
  private onItemPresent(result: StreamTransformerItemResult): void {
    this.pulse(SignalType.ITEM, result);
  }

  @onDispositionPresent<StreamTransformerFieldsResult>('pendingFieldsResult')
  private onFieldsPresent(result: StreamTransformerFieldsResult): void {
    this.pulse(SignalType.FIELDS, result);
  }

  @onDispositionPresent<StreamTransformerGatedResult>('pendingGatedResult')
  private onGatedPresent(result: StreamTransformerGatedResult): void {
    this.pulse(SignalType.GATED, result);
  }

  @onDispositionPresent<StreamTransformerCompletedResult>('pendingCompletedResult')
  private onCompletedPresent(result: StreamTransformerCompletedResult): void {
    this.pulse(SignalType.COMPLETED, result);
  }
}

export { createObservedTextStream } from '../schema-json-stream.mjs';
export { SignalType, DataType } from '../constants.mjs';
export default StreamTransformer;
