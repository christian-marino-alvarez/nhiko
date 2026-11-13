import {
  Uca,
  onDispositionEqual,
  onDispositionPresent,
  type Cooky,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  SignalType as LlmSignalType,
  DataType as LlmDataType,
  LlmIntent,
} from '@nhiko/uca-llm/constants';
import type { LlmStreamedResult } from '@nhiko/uca-llm/types';
import {
  DEFAULT_REFLEX_SYSTEM_INSTRUCTION,
  ReflexSignalType,
  buildReflexLeadInPrompt,
} from '../constants.mjs';
import type {
  ReflexBody,
  ReflexPreparePayload,
  ReflexStreamPayload,
  ReflexStreamedResult,
} from '../types.mjs';

function sanitizeFirstPersonLeadIn(rawText: string): string {
  let text = rawText.trim();
  if (text.startsWith('{') && text.endsWith('}')) {
    try {
      const parsed = JSON.parse(text);
      if (typeof parsed?.speech === 'string' && parsed.speech.trim()) {
        text = parsed.speech;
      } else if (typeof parsed?.speak === 'string' && parsed.speak.trim()) {
        text = parsed.speak;
      }
    } catch {
      // Ignorar error de parseo y continuar con texto sin modificar
    }
  }

  // Quitar citas y comillas
  text = text.replace(/^["'«»“]+|["'«»”]+$/g, '').trim();

  // Erradicar terceras personas y forzar primera persona
  text = text
    .replace(/(?:[Cc]onfigurando|[Pp]reparando)\s+N(?:h)?[ik]o/gi, 'Me preparo')
    .replace(/\bN(?:h)?[ik]o\s+está\s+listo\b/gi, 'Estoy listo')
    .replace(/\bN(?:h)?[ik]o\s+va\s+a\b/gi, 'Voy a')
    .replace(/\bN(?:h)?[ik]o\b/gi, 'mí')
    .replace(/\b(?:por\s+el\s+usuario|del\s+usuario|al\s+usuario)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Podar conjunciones, preposiciones o verbos colgando al final ("...y pulsar", "...y", "...para")
  text = text.replace(/[,;:\s]+(?:y(?:\s+pulsar)?|para|de|a|o|que|con|en)\s*$/i, '').trim();

  // Si tras podar no termina en puntuación adecuada, asegurar cierre limpio
  if (text && !/[.!?]$/.test(text)) {
    text = `${text}.`;
  }

  return text;
}

export class OffscreenReflexUca extends Uca<ReflexBody> {
  static readonly __ID__ = 'reflex';
  static readonly AIM =
    'Generar acuses de recibo conversacionales inmediatos y respuestas reflejas (de 8 a 12 palabras) para puenteo acústico sin latencia (Sistema 1)';

  static override disposition = {
    aim: {
      description: OffscreenReflexUca.AIM,
      body: {
        status: 'idle' as const,
      },
    },
    reactTo: [
      ReflexSignalType.PREPARE,
      ReflexSignalType.REQUEST,
      ReflexSignalType.STREAM,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.RESPONSE,
      LlmSignalType.STREAMED,
      LlmSignalType.ERROR,
    ],
    inputs: [
      {
        signal: ReflexSignalType.PREPARE,
        type: ReflexSignalType.PREPARE,
        description: 'Preparar sesión ligera y rápida de LLM para coletillas de puenteo acústico',
        handler: OffscreenReflexUca.prototype.handlePrepare,
      },
      {
        signal: ReflexSignalType.REQUEST,
        type: ReflexSignalType.REQUEST,
        description: 'Solicitar acuse conversacional inmediato (no-stream) a partir de una acción o prompt',
        handler: OffscreenReflexUca.prototype.handleRequest,
      },
      {
        signal: ReflexSignalType.STREAM,
        type: ReflexSignalType.STREAM,
        description: 'Solicitar coletilla de puenteo en tiempo real a partir de una acción o prompt',
        handler: OffscreenReflexUca.prototype.handleStream,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Confirmación de sesión creada en LLM',
        handler: OffscreenReflexUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: LlmSignalType.RESPONSE,
        type: LlmDataType.RESPONSE_RESULT,
        description: 'Recibir respuesta puntual (no-stream) de LLM',
        handler: OffscreenReflexUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.STREAMED,
        type: LlmDataType.STREAMED_RESULT,
        description: 'Recibir stream de coletilla desde LLM',
        handler: OffscreenReflexUca.prototype.handleLlmStreamed,
      },
    ],
    outputs: [
      {
        signal: ReflexSignalType.READY,
        type: ReflexSignalType.READY,
        description: 'Notificar que la sesión de Reflex está precalentada y lista',
      },
      {
        signal: ReflexSignalType.STREAMED,
        type: ReflexSignalType.STREAMED,
        description: 'Emitir ReadableStream con la coletilla verbal generada',
      },
      {
        signal: ReflexSignalType.COMPLETED,
        type: ReflexSignalType.COMPLETED,
        description: 'Notificar que la coletilla ha finalizado, suministrando el texto completo',
      },
      {
        signal: LlmSignalType.CREATE_SESSION,
        type: LlmSignalType.CREATE_SESSION,
        description: 'Crear sesión de LLM dedicada a Reflex',
      },
      {
        signal: LlmSignalType.INFER,
        type: LlmSignalType.INFER,
        description: 'Despachar prompt puntual de acuse (no-stream) a LLM',
      },
      {
        signal: LlmSignalType.STREAM,
        type: LlmSignalType.STREAM,
        description: 'Despachar prompt de coletilla a LLM',
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
    ];
  }

  constructor(id: string = OffscreenReflexUca.__ID__) {
    super(id);
  }

  private handlePrepare(signal: Signal): void {
    const payload = signal.value as ReflexPreparePayload | undefined;
    const lang = payload?.language ?? 'es-ES';
    console.log('[Reflex] ⚡ Preparando sesión ligera de Reflex para idioma:', lang);
    this.updateDisposition({
      status: 'preparing',
      language: lang,
    });
    this.pulse(
      LlmSignalType.CREATE_SESSION,
      {
        sessionId: 'reflex',
        systemInstruction: DEFAULT_REFLEX_SYSTEM_INSTRUCTION,
        language: lang,
      },
      `${this.id}:${OffscreenLlmUca.__ID__}`,
    );
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    console.log('[Reflex] ✅ Sesión ligera de Reflex creada y lista');
    this.updateDisposition({
      status: 'ready',
      sessionReady: true,
    });
    this.pulse(ReflexSignalType.READY, { ready: true });
  }

  private extractSemanticIntent(promptText: string, action?: string, context?: string): string {
    const knownActionStates: Record<string, string> = {
      modelo_preparado: 'Preparación completada y listos para comenzar',
      continuar_paso2: 'Configuración del audio y micrófono en marcha',
      microfono_concedido: 'Micrófono conectado y sonido activo',
    };
    const act = action || /"action":\s*"([^"]+)"/i.exec(promptText)?.[1];
    if (act && knownActionStates[act]) {
      return knownActionStates[act];
    }

    // 1. Si viene un contexto explícito, sanearlo de directivas procedimentales e instrucciones de botones
    if (context && typeof context === 'string') {
      const sanitized = context
        .replace(/^(?:dile|pide|indica|explica|pregunta)(?:\s+al\s+usuario)?\s+que\s+/i, '')
        .replace(/^(?:confirma|asegura)(?:\s+la\s+escucha|\s+que)?(?:\s+y\s+dile\s+que)?\s+/i, '')
        .replace(/^(?:preséntate(?:\s+cálidamente)?(?:\s+en\s+primera\s+persona)?(?:\s+como\s+Nhiko)?|saluda\s+al\s+usuario)[^,.]*[,.]?\s*/i, '')
        .replace(/\b(?:pulse|haga\s+clic|elija|seleccione)\s+en\s+["'][^"']+["']/gi, '')
        .replace(/\b(?:por\s+el\s+usuario|del\s+usuario|al\s+usuario)\b/gi, '')
        .trim();
      if (sanitized) return sanitized;
    }

    // 2. Extraer context desde JSON en promptText si existe
    const contextMatch = /"context":\s*"([^"]+)"/i.exec(promptText);
    if (contextMatch?.[1]) {
      const sanitized = contextMatch[1]
        .replace(/^(?:dile|pide|indica|explica|pregunta)(?:\s+al\s+usuario)?\s+que\s+/i, '')
        .replace(/^(?:confirma|asegura)(?:\s+la\s+escucha|\s+que)?(?:\s+y\s+dile\s+que)?\s+/i, '')
        .replace(/^(?:preséntate(?:\s+cálidamente)?(?:\s+en\s+primera\s+persona)?(?:\s+como\s+Nhiko)?|saluda\s+al\s+usuario)[^,.]*[,.]?\s*/i, '')
        .replace(/\b(?:pulse|haga\s+clic|elija|seleccione)\s+en\s+["'][^"']+["']/gi, '')
        .replace(/\b(?:por\s+el\s+usuario|del\s+usuario|al\s+usuario)\b/gi, '')
        .trim();
      if (sanitized) return sanitized;
    }

    // 3. Si viene una acción genérica
    if (act) {
      return act.replace(/_/g, ' ').trim();
    }

    // 4. Fallback directo: texto plano del prompt saneado
    return promptText
      .replace(/[{}"\n]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private handleRequest(signal: Signal): void {
    const payload = signal.value as ReflexStreamPayload | undefined;
    const promptText = payload?.prompt ?? '';
    const lang = payload?.language ?? this.body?.language ?? 'es-ES';
    const actionIntent = this.extractSemanticIntent(
      promptText,
      payload?.action,
      payload?.context || payload?.contextDesc,
    );
    console.log('[Reflex] ⚡ Solicitando acuse conversacional puntual (no-stream, Sistema 1) para:', actionIntent);

    const leadInPrompt = buildReflexLeadInPrompt(actionIntent, payload?.hasIntroduced);

    this.updateDisposition({
      status: 'reacting',
      thoughtPrompt: promptText,
      actionIntent,
      leadInPrompt,
      language: lang,
      lastLeadIn: undefined,
    });
  }

  @onDispositionEqual('status', 'reacting')
  private onStatusReacting(): void {
    const leadInPrompt = this.body?.leadInPrompt ?? '';
    const lang = this.body?.language ?? 'es-ES';

    this.pulse(
      LlmSignalType.INFER,
      {
        sessionId: 'reflex',
        prompt: leadInPrompt,
        systemInstruction: DEFAULT_REFLEX_SYSTEM_INSTRUCTION,
        intent: LlmIntent.FAST,
        language: lang,
      },
      `${this.id}:${OffscreenLlmUca.__ID__}`,
    );
  }

  @onDispositionPresent<string>('lastLeadIn')
  private onLeadInCompleted(): void {
    const text = this.body?.lastLeadIn ?? '';
    this.pulse(ReflexSignalType.COMPLETED, { text });
  }

  private handleStream(signal: Signal): void {
    this.handleRequest(signal);
  }

  private handleLlmResponse(signal: Signal): void {
    const payload = signal.value as { text?: string } | undefined;
    const rawText = (payload?.text ?? '').trim();
    const text = sanitizeFirstPersonLeadIn(rawText);
    console.log('[Reflex] ✅ Acuse de recibo de Reflex completado (no-stream, 1ª persona):', text);
    this.updateDisposition({
      status: 'ready',
      lastLeadIn: text,
    });
  }

  private handleLlmStreamed(signal: Signal): void {
    const payload = signal.value as LlmStreamedResult | undefined;
    if (payload?.stream) {
      let accumulated = '';
      const collector = new WritableStream<string>({
        write(chunk) {
          accumulated += chunk;
        },
        close: () => {
          const rawText = accumulated.trim();
          const text = sanitizeFirstPersonLeadIn(rawText);
          console.log('[Reflex] ✅ Acuse de recibo de Reflex completado (1ª persona):', text);
          this.updateDisposition({
            status: 'ready',
            lastLeadIn: text,
          });
        },
      });

      this.updateDisposition({
        status: 'streaming',
      });

      const sourceStream = payload.speechStream ?? payload.stream;
      void sourceStream.pipeTo(collector);
    }
  }
}

export default OffscreenReflexUca;
export type { ReflexStreamedResult, ReflexPreparePayload, ReflexStreamPayload } from '../types.mjs';
export { ReflexSignalType, DEFAULT_REFLEX_SYSTEM_INSTRUCTION, buildReflexLeadInPrompt } from '../constants.mjs';
