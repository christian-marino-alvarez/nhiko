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
 * Procesa streams continuos en tiempo real mediante Web Streams, normalizando deltas
 * y aislando bucles degenerativos de repetición.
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
    let accumulated = '';
    const hasRepetitionLoop = (text: string): boolean => {
      let detected = false;
      if (text.length >= 24) {
        for (let len = 8; len <= 42 && !detected; len += 1) {
          if (text.length >= len * 3) {
            const part1 = text.slice(-len);
            const part2 = text.slice(-len * 2, -len);
            const part3 = text.slice(-len * 3, -len * 2);
            if (part1 === part2 && part2 === part3) {
              const lexicalChars = part1.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
              if (lexicalChars >= 4) {
                detected = true;
              }
            }
          }
        }
      }
      return detected;
    };

    return new ReadableStream<string>({
      start: async (controller) => {
        try {
          if (Symbol.asyncIterator in sourceStream) {
            for await (const rawChunk of sourceStream as AsyncIterable<string>) {
              const chunkStr = String(rawChunk ?? '');
              let delta = chunkStr;
              if (chunkStr.startsWith(accumulated)) {
                delta = chunkStr.slice(accumulated.length);
                accumulated = chunkStr;
              } else {
                accumulated += chunkStr;
              }

              if (hasRepetitionLoop(accumulated)) {
                console.warn('[StreamTransformer] ⚠️ Bucle degenerativo detectado en LLM. Cortando stream...');
                break;
              }

              if (delta) {
                controller.enqueue(delta);
              }
            }
          } else {
            const reader = (sourceStream as ReadableStream<string>).getReader();
            try {
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                const chunkStr = String(value ?? '');
                let delta = chunkStr;
                if (chunkStr.startsWith(accumulated)) {
                  delta = chunkStr.slice(accumulated.length);
                  accumulated = chunkStr;
                } else {
                  accumulated += chunkStr;
                }

                if (hasRepetitionLoop(accumulated)) {
                  console.warn('[StreamTransformer] ⚠️ Bucle degenerativo detectado en LLM. Cortando stream...');
                  await reader.cancel('Repetition loop');
                  break;
                }

                if (delta) {
                  controller.enqueue(delta);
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

