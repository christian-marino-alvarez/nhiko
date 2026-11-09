import {
  Capability,
  onDispositionEqual,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  SignalType,
  DataType,
} from '../constants.mjs';
import {
  streamTransformerPayloadSchema,
  streamTransformerChunkResultSchema,
  streamTransformerCompleteResultSchema,
  streamTransformerErrorResultSchema,
  streamTransformerBodySchema,
} from '../schema.mjs';
import type {
  StreamTransformerBody,
  StreamTransformerPayload,
  StreamTransformerParsedToolCall,
} from '../types.mjs';

/**
 * Helper para parsear bloques de fallback tool calling en texto acumulado:
 * Formatos soportados:
 * 1. ```json { "tool": "name", "arguments": { ... } } ```
 * 2. {"tool": "name", "arguments": { ... }}
 * 3. [CALL: toolName(arg1=val1)]
 */
function extractFallbackToolCall(text: string): StreamTransformerParsedToolCall | undefined {
  if (!text) return undefined;

  // 1. Intentar bloque JSON explícito o markdown
  const jsonMatch = text.match(/```(?:json)?\s*(\{[\s\S]*?"tool"[\s\S]*?\})\s*```/) ??
                    text.match(/(\{[\s\S]*?"tool"\s*:\s*"[^"]+"[\s\S]*?\})/);
  if (jsonMatch && jsonMatch[1]) {
    try {
      const parsed = JSON.parse(jsonMatch[1]);
      if (typeof parsed.tool === 'string') {
        return {
          tool: parsed.tool,
          arguments: (parsed.arguments && typeof parsed.arguments === 'object') ? parsed.arguments : {},
          supported: false,
          rawCallText: jsonMatch[1],
        };
      }
    } catch {
      // Stream todavía incompleto o JSON parcial
    }
  }

  // 2. Intentar formato de llamada directa por comandos tipo CALL: tool(args)
  const callMatch = text.match(/\[CALL:\s*([a-zA-Z0-9_-]+)\s*(?:\(([\s\S]*?)\))?\]/);
  if (callMatch && callMatch[1]) {
    let argsObj: Record<string, unknown> = {};
    if (callMatch[2]) {
      try {
        argsObj = JSON.parse(`{${callMatch[2]}}`);
      } catch {
        argsObj = { raw: callMatch[2] };
      }
    }
    return {
      tool: callMatch[1],
      arguments: argsObj,
      supported: false,
      rawCallText: callMatch[0],
    };
  }

  return undefined;
}

/**
 * StreamTransformer Capability (`@nhiko/capability-stream-transformer`).
 * Procesa chunks de stream en tiempo real, acumulando texto, detectando completitud
 * y aislando llamadas a herramientas cuando el driver no las soporta nativamente.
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
        signal: SignalType.CHUNK,
        type: DataType.CHUNK_RESULT,
        schema: streamTransformerChunkResultSchema,
        description: 'Chunk clasificado e individual emitido',
      },
      {
        signal: SignalType.COMPLETE,
        type: DataType.COMPLETE_RESULT,
        schema: streamTransformerCompleteResultSchema,
        description: 'Stream completado con texto acumulado y posible tool call detectado',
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

  private handleTransform(signal: Signal): void {
    const payload = this.extractPayload<StreamTransformerPayload>(signal.value);
    if (!payload) return;

    const streamId = payload.streamId ?? this.body?.activeStreamId ?? 'default';
    const isNewStream = streamId !== this.body?.activeStreamId;
    const prevAccumulated = isNewStream ? '' : (this.body?.accumulatedText ?? '');

    let delta = payload.chunk ?? '';
    let accumulated = payload.accumulated ?? (prevAccumulated + delta);

    if (payload.accumulated !== undefined && !payload.chunk) {
      delta = payload.accumulated.startsWith(prevAccumulated)
        ? payload.accumulated.slice(prevAccumulated.length)
        : payload.accumulated;
    }

    const isDone = Boolean(payload.done);

    let detectedCall: StreamTransformerParsedToolCall | undefined = isNewStream
      ? undefined
      : this.body?.parsedToolCall;
    if (payload.expectToolCall || !detectedCall) {
      detectedCall = extractFallbackToolCall(accumulated);
    }

    this.updateDisposition({
      activeStreamId: streamId,
      accumulatedText: accumulated,
      parsedToolCall: detectedCall,
      isComplete: isDone,
    });

    this.pulse(SignalType.CHUNK, {
      deltaText: delta,
      accumulatedText: accumulated,
      isDone,
      streamId,
      detectedToolCall: detectedCall,
    });
  }

  // --- Reacciones Encadenadas Desacopladas con Decoradores ---

  @onDispositionEqual('isComplete', true)
  private onStreamComplete(): void {
    this.pulse(SignalType.COMPLETE, {
      accumulatedText: this.body?.accumulatedText ?? '',
      streamId: this.body?.activeStreamId,
      detectedToolCall: this.body?.parsedToolCall,
    });
  }
}

export { SignalType, DataType } from '../constants.mjs';
export default StreamTransformer;

