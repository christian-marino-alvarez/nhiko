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
import { createJsonStreamDemux } from '../json-demux.mjs';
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
  ): ReadableStream<string> {
    return new ReadableStream<string>({
      start: async (controller) => {
        try {
          if (Symbol.asyncIterator in sourceStream) {
            for await (const rawChunk of sourceStream as AsyncIterable<string>) {
              const delta = String(rawChunk ?? '');
              if (delta.length > 0) {
                controller.enqueue(delta);
              }
            }
          } else {
            const reader = (sourceStream as ReadableStream<string>).getReader();
            try {
              let reading = true;
              while (reading) {
                const { done, value } = await reader.read();
                if (done) {
                  reading = false;
                } else {
                  const delta = String(value ?? '');
                  if (delta.length > 0) {
                    controller.enqueue(delta);
                  }
                }
              }
            } finally {
              reader.releaseLock();
            }
          }
          controller.close();
        } catch (err) {
          controller.error(err);
        }
      },
    });
  }

  private handleTransform(signal: Signal): void {
    const payload = this.extractPayload<StreamTransformerPayload>(signal.value);
    if (payload?.stream) {
      const streamId = payload.streamId ?? this.body?.activeStreamId ?? 'default';
      const transformedStream = this.createTransformedStream(payload.stream);

      // Descomponer incrementalmente el stream estructurado ({ speech, chat, actions })
      const [streamForDemux, streamForPassthrough] = transformedStream.tee();
      const demux = createJsonStreamDemux(streamForDemux);

      this.pulse(SignalType.TRANSFORMED, {
        stream: streamForPassthrough,
        speechStream: demux.speechStream,
        chatStream: demux.chatStream,
        actions: demux.actionsPromise,
        streamId,
      });
    }
  }
}

export { SignalType, DataType } from '../constants.mjs';
export default StreamTransformer;

