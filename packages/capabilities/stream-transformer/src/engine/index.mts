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
  createJsonStreamDemux,
  type JsonDemuxCancelReason,
  type StreamDemuxResult,
} from '../json-demux.mjs';
import {
  streamTransformerErrorResultSchema,
  streamTransformerIntentResultSchema,
  streamTransformerPayloadSchema,
  streamTransformerTransformedResultSchema,
} from '../schema.mjs';
import type {
  StreamTransformerBody,
  StreamTransformerIntentResult,
  StreamTransformerPayload,
  StreamTransformerTransformedResult,
} from '../types.mjs';

export class StreamTransformer extends Capability<StreamTransformerBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM = AIM;

  static override disposition: Disposition<StreamTransformerBody> = {
    aim: {
      description: StreamTransformer.AIM,
      body: { ...DEFAULT_STREAM_TRANSFORMER_BODY },
    },
    reactTo: [SignalType.TRANSFORM],
    inputs: [
      {
        signal: SignalType.TRANSFORM,
        type: DataType.TRANSFORM_PAYLOAD,
        schema: streamTransformerPayloadSchema,
        description: 'Demultiplex incoming LLM or Prompt API text stream',
        handler: StreamTransformer.prototype.handleTransform,
      },
    ],
    outputs: [
      {
        signal: SignalType.TRANSFORMED,
        type: DataType.TRANSFORMED_RESULT,
        schema: streamTransformerTransformedResultSchema,
        description: 'Transformed continuous ReadableStream bundle',
      },
      {
        signal: SignalType.INTENT,
        type: DataType.INTENT_RESULT,
        schema: streamTransformerIntentResultSchema,
        description: 'Resolved stateUpdate delta emitted upon JSON completion',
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

  private handleTransform(signal: Signal): void {
    const payload = this.extractPayload<StreamTransformerPayload>(signal.value);
    if (payload?.stream) {
      const streamId = payload.streamId ?? this.body?.activeStreamId ?? 'default';
      const completionController = new AbortController();
      let cancelReason: JsonDemuxCancelReason = 'JSON_COMPLETE';
      const transformedStream = this.createTransformedStream(
        payload.stream,
        completionController.signal,
        () => cancelReason,
      );

      const [streamForDemux, streamForPassthrough] = transformedStream.tee();
      const demux = createJsonStreamDemux(
        streamForDemux,
        undefined,
        (reason) => {
          cancelReason = reason;
          completionController.abort();
        },
        { expectIntent: payload.expectIntent },
      );

      this.observeDemuxCompletion(demux);
      const cleared = this.buildClearedOutputSlotsPatch();
      const timestamp = Date.now();
      const patch: Partial<StreamTransformerBody> = {
        ...cleared,
        activeStreamId: streamId,
        pendingTransformedResult: {
          stream: streamForPassthrough,
          speechStream: demux.speechStream,
          chatStream: demux.chatStream,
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
      pendingIntentResult: null,
    };
  }

  private createTransformedStream(
    sourceStream: ReadableStream<string> | AsyncIterable<string>,
    completionSignal?: AbortSignal,
    getCancelReason?: () => JsonDemuxCancelReason,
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

  private observeDemuxCompletion(demux: StreamDemuxResult): void {
    void demux.intentPromise
      .then((intent) => {
        if (intent && typeof intent === 'object') {
          const cleared = this.buildClearedOutputSlotsPatch();
          const timestamp = Date.now();
          const patch: Partial<StreamTransformerBody> = {
            ...cleared,
            pendingIntentResult: {
              ...intent,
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

  @onDispositionPresent<StreamTransformerIntentResult>('pendingIntentResult')
  private onIntentPresent(intent: StreamTransformerIntentResult): void {
    this.pulse(SignalType.INTENT, intent);
  }
}

export { createObservedTextStream } from '../json-demux.mjs';
export { SignalType, DataType } from '../constants.mjs';
export default StreamTransformer;
