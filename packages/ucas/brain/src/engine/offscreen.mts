import {
  Uca,
  onDispositionEqual,
  type Cooky,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  SignalType as LlmSignalType,
  DataType as LlmDataType,
  LlmIntent,
} from '@nhiko/uca-llm/constants';
import type { LlmStreamedResult, LlmToolCall } from '@nhiko/uca-llm/types';
import {
  DEFAULT_ASSISTANT_TEMPERATURE,
  DEFAULT_ASSISTANT_TOP_K,
  BrainSignalType,
  DataType,
} from '../constants.mjs';
import {
  ASSISTANT_RESPONSE_JSON_SCHEMA,
  brainPreparePayloadSchema,
  brainStreamPayloadSchema,
  brainInferPayloadSchema,
} from '../schema.mjs';
import type {
  BrainBody,
  BrainPreparePayload,
  BrainStreamPayload,
  BrainInferPayload,
  BrainAppendPayload,
  BrainStreamedResult,
} from '../types.mjs';

/**
 * Adapta el prompt de Brain para garantizar que actúe como un ÚNICO modelo cognitivo junto con Reflex,
 * comprendiendo que la primera cláusula ya ha sido emitida en voz alta y continuando la locución
 * de forma directa, sin saludos repetidos, sin muletillas de inicio y sin repetir palabras.
 */
export function adaptPromptForContinuity(prompt: string, leadIn: string): string {
  // 1. Desactivar instrucciones de saludo, confirmación o agradecimiento redundantes para mantener coherencia
  const adapted = prompt
    .replace(/Preséntate cálidamente en primera persona como Nhiko[^,.]*[,.]?/gi, 'Continúa la orientación como compañero cercano')
    .replace(/Preséntate como Nhiko[^,.]*[,.]?/gi, 'Continúa la orientación')
    .replace(/saluda al usuario[^,.]*[,.]?/gi, 'continúa la explicación')
    .replace(/explícale que ya estás listo para ayudarle[^,.]*[,.]?/gi, 'continúa directamente')
    .replace(/Confirma(?:\s+la\s+escucha|\s+que\s+estás\s+listo)?\s*(?:y\s+)?/gi, '')
    .replace(/Agradece[^,.]*y\s*/gi, '')
    .replace(/"ya estoy listo",?\s*"preparado",?\s*/gi, '')
    .replace(/\b(?:ya\s+estás\s+listo|ya\s+estoy\s+listo|preparado)\b/gi, 'dispuesto');

  // 2. Directiva formal de Modelo Único y Continuidad Oral
  const result = (
    `[REGLA DE MODELO ÚNICO: CONTINUIDAD COGNITIVA REFLEX → BRAIN]\n` +
    `Eres Nhiko. Tú y tu reflejo verbal inmediato formáis un ÚNICO modelo cognitivo y una sola voz humana ininterrumpida.\n` +
    `Tu voz YA ha comenzado a sonar en voz alta diciendo la primera cláusula: "${leadIn}".\n` +
    `Por tanto, el saludo, tu nombre, la confirmación inicial y el anclaje situacional YA ESTÁN EMITIDOS.\n` +
    `Tu cometido en "speech" es continuar con fluidez narrativa, calidez y elocución resolutiva, completando la respuesta o la acción con naturalidad en una sola frase de MÁXIMO 8 A 12 PALABRAS cerrada con signo de puntuación final '.' ortográfico (nunca escribas el nombre del signo en palabras).\n` +
    `DIRECTIVAS DE CONTINUIDAD Y PROSODIA:\n` +
    `- CONTINUIDAD RESOLUTIVA: Responde de forma sustantiva o describe la determinación que tomas con naturalidad viva y creatividad en el habla, sin reiterar disponibilidad o escucha.\n` +
    `- PROSODIA CONCLUSIVA: Cierra la frase con signo ortográfico de puntuación descendente (.). Evita oraciones interrogativas o preguntas abiertas.\n` +
    `- CERO REPETICIÓN: Evita repetir conceptos, términos o ideas ya pronunciados en la primera cláusula ("${leadIn}").\n` +
    `- ELOCUCIÓN GENUINA: Elude saludos redundantes, aperturas mecánicas, muletillas de asentimiento o fórmulas prefabricadas; entra directo al fondo con espontaneidad y calidez.\n` +
    `- TRATO DE IGUAL A IGUAL: Habla en primera persona con concordancia masculina sin utilizar vocativos ni apelativos dirigidos al interlocutor.\n` +
    `- CONCISIÓN VIVA: Entre 8 y 12 palabras con ritmo y pausas naturales.\n\n` +
    `Instrucción a completar:\n${adapted}`
  );

  return result;
}

function createSingleChunkStream(
  delta: string,
  isFinal = true,
): ReadableStream<{ isFinal: boolean; delta: string; accumulated?: string }> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue({ isFinal, delta, accumulated: delta });
      controller.close();
    },
  });
}

export class OffscreenBrainUca extends Uca<BrainBody> {
  static readonly __ID__ = 'brain';
  static readonly AIM =
    'Orquestar el razonamiento profundo, comprensión semántica, herramientas WebMCP, estado de navegación y JSON Schema (Sistema 2)';

  static override disposition = {
    aim: {
      description: OffscreenBrainUca.AIM,
      body: {
        status: 'idle' as const,
      },
    },
    reactTo: [
      BrainSignalType.PREPARE,
      BrainSignalType.DOWNLOAD,
      BrainSignalType.INFER,
      BrainSignalType.STREAM,
      BrainSignalType.APPEND,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.PROGRESS,
      LlmSignalType.STATUS,
      LlmSignalType.RESPONSE,
      LlmSignalType.STREAMED,
      LlmSignalType.CALL,
      LlmSignalType.ERROR,
    ],
    inputs: [
      {
        signal: BrainSignalType.PREPARE,
        type: BrainSignalType.PREPARE,
        schema: brainPreparePayloadSchema,
        description: 'Preparar sesión deliberativa profunda de LLM con instrucciones y herramientas',
        handler: OffscreenBrainUca.prototype.handlePrepare,
      },
      {
        signal: BrainSignalType.DOWNLOAD,
        type: BrainSignalType.DOWNLOAD,
        description: 'Iniciar la descarga del modelo en LLM',
        handler: OffscreenBrainUca.prototype.handleDownload,
      },
      {
        signal: BrainSignalType.INFER,
        type: DataType.INFER_PAYLOAD,
        schema: brainInferPayloadSchema,
        description: 'Ejecutar inferencia profunda a partir de prompt y leadIn opcional',
        handler: OffscreenBrainUca.prototype.handleInfer,
      },
      {
        signal: BrainSignalType.STREAM,
        type: DataType.STREAM_PAYLOAD,
        schema: brainStreamPayloadSchema,
        description: 'Consumir stream de audio o transcripción de entrada en Brain',
        handler: OffscreenBrainUca.prototype.handleStream,
      },
      {
        signal: BrainSignalType.APPEND,
        type: BrainSignalType.APPEND,
        description: 'Inyectar notas contextuales dinámicas de navegación o DOM al stream de LLM',
        handler: OffscreenBrainUca.prototype.handleAppend,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Confirmación de sesión creada en LLM',
        handler: OffscreenBrainUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: LlmSignalType.PROGRESS,
        type: LlmDataType.PROGRESS_RESULT,
        description: 'Progreso de descarga emitido por LLM',
        handler: OffscreenBrainUca.prototype.handleLlmProgress,
      },
      {
        signal: LlmSignalType.STATUS,
        type: LlmDataType.STATUS_RESULT,
        description: 'Estado de disponibilidad reportado por LLM',
        handler: OffscreenBrainUca.prototype.handleLlmStatus,
      },
      {
        signal: LlmSignalType.RESPONSE,
        type: LlmDataType.RESPONSE_RESULT,
        description: 'Recibir respuesta completa no-stream desde LLM',
        handler: OffscreenBrainUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.STREAMED,
        type: LlmDataType.STREAMED_RESULT,
        description: 'Recibir stream de respuesta estructurada desde LLM',
        handler: OffscreenBrainUca.prototype.handleLlmStreamed,
      },
      {
        signal: LlmSignalType.CALL,
        type: LlmDataType.CALL_RESULT,
        description: 'Recibir llamada a herramienta desde LLM',
        handler: OffscreenBrainUca.prototype.handleLlmCall,
      },
      {
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'Recibir error desde LLM',
        handler: OffscreenBrainUca.prototype.handleLlmError,
      },
    ],
    outputs: [
      {
        signal: BrainSignalType.READY,
        type: BrainSignalType.READY,
        description: 'Notificar que la sesión deliberativa de Brain está lista',
      },
      {
        signal: BrainSignalType.PROGRESS,
        type: BrainSignalType.PROGRESS,
        description: 'Progreso de descarga del modelo',
      },
      {
        signal: BrainSignalType.DOWNLOADED,
        type: BrainSignalType.DOWNLOADED,
        description: 'Notificación de descarga completada en Brain',
      },
      {
        signal: BrainSignalType.STREAMED,
        type: BrainSignalType.STREAMED,
        description: 'Emitir streams demultiplexados de voz y chat estructurado',
      },
      {
        signal: BrainSignalType.RESPONSE,
        type: BrainSignalType.RESPONSE,
        description: 'Emitir respuesta final completa de Brain UCA',
      },
      {
        signal: BrainSignalType.CALL,
        type: BrainSignalType.CALL,
        description: 'Emitir llamada a herramienta WebMCP resuelta por Brain',
      },
      {
        signal: BrainSignalType.ERROR,
        type: BrainSignalType.ERROR,
        description: 'Notificar fallo en inferencia de Brain',
      },
      {
        signal: LlmSignalType.DOWNLOAD,
        type: LlmSignalType.DOWNLOAD,
        description: 'Iniciar descarga en LLM',
      },
      {
        signal: LlmSignalType.CREATE_SESSION,
        type: LlmSignalType.CREATE_SESSION,
        description: 'Crear sesión de LLM dedicada a Brain',
      },
      {
        signal: LlmSignalType.STREAM,
        type: LlmSignalType.STREAM,
        description: 'Despachar inferencia o appends a LLM',
      },
      {
        signal: LlmSignalType.INFER,
        type: LlmSignalType.INFER,
        description: 'Despachar inferencia puntual no-stream a LLM',
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
    ];
  }

  constructor(id: string = OffscreenBrainUca.__ID__) {
    super(id);
  }

  private handleDownload(signal: Signal): void {
    console.log('[Brain] 📥 Iniciando descarga de modelo en Brain...');
    this.pulse(
      LlmSignalType.DOWNLOAD,
      signal.value ?? {},
      `${this.id}:${OffscreenLlmUca.__ID__}`,
    );
  }

  private handleLlmProgress(signal: Signal): void {
    const progress = signal.value;
    this.pulse(
      BrainSignalType.PROGRESS,
      progress,
    );
  }

  private handleLlmStatus(signal: Signal): void {
    const statusPayload = signal.value as { status?: string } | undefined;
    if (statusPayload?.status === 'downloaded') {
      console.log('[Brain] ✅ Modelo descargado exitosamente');
      this.pulse(BrainSignalType.DOWNLOADED, statusPayload);
    }
  }

  private handlePrepare(signal: Signal): void {
    const payload = signal.value as BrainPreparePayload | undefined;
    const lang = payload?.language ?? 'es-ES';
    const systemInstruction = payload?.systemInstruction;
    const initialPrompts = payload?.initialPrompts;
    const force = Boolean(payload?.force);

    console.log('[Brain] 🧠 Preparando sesión deliberativa profunda de Brain para idioma:', lang, 'force:', force);
    this.updateDisposition({
      status: 'preparing',
      language: lang,
      systemInstruction,
      initialPrompts,
      forceCreateSession: force,
      sessionReady: false,
    });
  }

  @onDispositionEqual('status', 'preparing')
  private onStatusPreparing(): void {
    this.pulse(
      LlmSignalType.CREATE_SESSION,
      {
        sessionId: 'brain',
        systemInstruction: this.body?.systemInstruction,
        initialPrompts: this.body?.initialPrompts,
        language: this.body?.language ?? 'es-ES',
        temperature: DEFAULT_ASSISTANT_TEMPERATURE,
        topK: DEFAULT_ASSISTANT_TOP_K,
        force: this.body?.forceCreateSession ?? false,
      },
      `${this.id}:${OffscreenLlmUca.__ID__}`,
    );
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    console.log('[Brain] ✅ Sesión profunda de Brain creada y lista');
    this.updateDisposition({
      status: 'ready',
      sessionReady: true,
    });
  }

  @onDispositionEqual('sessionReady', true)
  private onSessionReady(): void {
    this.pulse(BrainSignalType.READY, { ready: true });
  }

  private handleInfer(signal: Signal): void {
    const payload = signal.value as BrainInferPayload | undefined;
    const prompt = payload?.prompt;

    if (prompt && prompt.trim()) {
      const lang = payload?.language ?? this.body?.language ?? 'es-ES';
      const systemInstruction = payload?.systemInstruction ?? this.body?.systemInstruction;
      const initialPrompts = payload?.initialPrompts ?? this.body?.initialPrompts;
      const leadIn = payload?.leadIn;

      console.log(
        '[Brain] 🧠 Iniciando inferencia deliberativa profunda en Brain con leadIn previo:',
        leadIn ?? 'ninguno'
      );

      const fullPrompt = leadIn
        ? adaptPromptForContinuity(prompt, leadIn)
        : prompt;

      const stream = createSingleChunkStream(fullPrompt, true);

      this.pulse(
        LlmSignalType.STREAM,
        {
          sessionId: 'brain',
          stream,
          intent: LlmIntent.CONVERSATIONAL,
          systemInstruction,
          initialPrompts,
          language: lang,
          temperature: DEFAULT_ASSISTANT_TEMPERATURE,
          topK: DEFAULT_ASSISTANT_TOP_K,
          responseConstraint: ASSISTANT_RESPONSE_JSON_SCHEMA,
          omitResponseConstraintInput: true,
        },
        `${this.id}:${OffscreenLlmUca.__ID__}`,
      );
    } else {
      console.warn('[Brain] ⚠️ No se suministró un prompt válido a Brain.infer');
      this.pulse(BrainSignalType.ERROR, {
        error: 'Payload inválido: brain.infer requiere un prompt no vacío',
      });
    }
  }

  private handleStream(signal: Signal): void {
    const payload = signal.value as BrainStreamPayload | undefined;
    const stream = payload?.stream;

    if (stream) {
      const lang = payload?.language ?? this.body?.language ?? 'es-ES';
      const systemInstruction = payload?.systemInstruction ?? this.body?.systemInstruction;
      const initialPrompts = payload?.initialPrompts ?? this.body?.initialPrompts;

      console.log('[Brain] 🌊 Canalizando ReadableStream entrante hacia LLM (Sistema 2)...');
      this.pulse(
        LlmSignalType.STREAM,
        {
          sessionId: 'brain',
          stream,
          intent: LlmIntent.CONVERSATIONAL,
          systemInstruction,
          initialPrompts,
          language: lang,
          temperature: DEFAULT_ASSISTANT_TEMPERATURE,
          topK: DEFAULT_ASSISTANT_TOP_K,
          responseConstraint: ASSISTANT_RESPONSE_JSON_SCHEMA,
          omitResponseConstraintInput: true,
        },
        `${this.id}:${OffscreenLlmUca.__ID__}`,
      );
    } else {
      console.warn('[Brain] ⚠️ No se suministró un ReadableStream válido a Brain.stream');
      this.pulse(BrainSignalType.ERROR, {
        error: 'Payload inválido: brain.stream requiere un ReadableStream',
      });
    }
  }

  private handleAppend(signal: Signal): void {
    const payload = signal.value as BrainAppendPayload | undefined;
    const text = payload?.text;
    if (text) {
      console.log('[Brain] ➕ Inyectando append a la sesión activa de LLM:', text);
      const stream = createSingleChunkStream(text, false);
      this.pulse(
        LlmSignalType.STREAM,
        {
          sessionId: 'brain',
          stream,
        },
        `${this.id}:${OffscreenLlmUca.__ID__}`,
      );
    }
  }

  private handleLlmResponse(signal: Signal): void {
    const payload = signal.value as { text?: string } | undefined;
    const text = payload?.text ?? '';
    this.pulse(BrainSignalType.RESPONSE, { text });
  }

  private handleLlmStreamed(signal: Signal): void {
    const payload = signal.value as LlmStreamedResult | undefined;
    if (payload?.stream) {
      const hasLeadIn = Boolean(this.body?.lastLeadIn);
      this.pulse(BrainSignalType.STREAMED, {
        ...payload,
        hasLeadIn,
      });
    }
  }

  private handleLlmCall(signal: Signal): void {
    const call = signal.value as LlmToolCall | undefined;
    if (call) {
      this.pulse(BrainSignalType.CALL, call);
    }
  }

  private handleLlmError(signal: Signal): void {
    console.warn('[Brain] ⚠️ Error recibido desde LLM:', signal.value);
    this.pulse(BrainSignalType.ERROR, signal.value);
  }
}

export default OffscreenBrainUca;
export type { BrainStreamedResult, BrainPreparePayload, BrainStreamPayload, BrainInferPayload } from '../types.mjs';
export { BrainSignalType, DEFAULT_ASSISTANT_TEMPERATURE, DEFAULT_ASSISTANT_TOP_K } from '../constants.mjs';

