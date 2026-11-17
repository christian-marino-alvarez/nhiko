import {
  Capability,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  SignalType,
  DataType,
} from '../constants.mjs';
import { createJsonStreamDemux, type JsonDemuxCancelReason } from '../json-demux.mjs';
import {
  streamTransformerPayloadSchema,
  streamTransformerTransformedResultSchema,
  streamTransformerErrorResultSchema,
  streamTransformerBodySchema,
} from '../schema.mjs';
import type {
  StreamTransformerBody,
  StreamTransformerPayload,
} from '../types.mjs';

/**
 * StreamTransformer Capability (`@nhiko/capability-stream-transformer`).
 * Procesa streams continuos de texto o JSON en tiempo real mediante Web Streams,
 * consumiendo directamente los chunks incrementales emitidos por el driver LLM.
 */
export class StreamTransformer extends Capability<StreamTransformerBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM = AIM;

  static override disposition: Disposition<StreamTransformerBody> = {
    aim: {
      description: StreamTransformer.AIM,
      body: {},
    },
    reactTo: [SignalType.TRANSFORM],
    inputs: [
      {
        signal: SignalType.TRANSFORM,
        type: DataType.TRANSFORM_PAYLOAD,
        schema: streamTransformerPayloadSchema,
        description: 'Procesar un chunk de stream recibido de LLM o Prompt API',
        handler: StreamTransformer.prototype.handleTransform,
      },
    ],
    outputs: [
      {
        signal: SignalType.TRANSFORMED,
        type: DataType.TRANSFORMED_RESULT,
        schema: streamTransformerTransformedResultSchema,
        description: 'ReadableStream continuo transformado',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: streamTransformerErrorResultSchema,
        description: 'Error durante el procesamiento del stream',
      },
    ],
  };

  constructor(id: string = StreamTransformer.__ID__) {
    super(id);
  }

  // --- Handlers de entrada (1 Handler = 1 Pulso / Mutación Atómica) ---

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
              // Ignorar si ya estaba cerrado o cancelado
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

      // Descomponer incrementalmente el stream estructurado ({ speech, chat, actions, intent })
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

      this.pulse(SignalType.TRANSFORMED, {
        stream: streamForPassthrough,
        speechStream: demux.speechStream,
        chatStream: demux.chatStream,
        actions: demux.actionsPromise,
        intent: demux.intentPromise,
        status: demux.statusPromise,
        streamId,
      });
    }
  }
}

export { SignalType, DataType } from '../constants.mjs';
export default StreamTransformer;

