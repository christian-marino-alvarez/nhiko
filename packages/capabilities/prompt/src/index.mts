import { z } from 'zod';
import { NeuralTts } from '@extensio/driver-neural-tts';
import {
  Prompt as PromptDriver,
  PromptAvailability,
  PromptEvent,
  PromptRole,
  type PromptMessage,
  type PromptSession,
} from '@extensio/driver-prompt';
import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  CONVERSATION_STORAGE_KEY,
  DEFAULT_IMAGINATION,
  DEFAULT_LANGUAGE,
  DEFAULT_TOP_K,
  MAX_PERSISTED_TURNS,
  SYSTEM_INSTRUCTION,
} from './constants.mts';

export interface PersistedConversationTurn {
  user: string;
  assistant: string;
  assistantJson: string;
  action?: string;
  timestamp: number;
}

export interface PersistedConversationMemory {
  turns: PersistedConversationTurn[];
  memorySummary: string;
  updatedAt: number;
}
import {
  abortPayloadSchema,
  availabilityPayloadSchema,
  downloadPayloadSchema,
  downloadProgressPayloadSchema,
  errorPayloadSchema,
  inferPayloadSchema,
  inferResultSchema,
  inferStreamPayloadSchema,
  streamChunkPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type AbortPayload,
  type Body,
  type DownloadPayload,
  type InferPayload,
  type InferStreamPayload,
} from './types.mts';

export class Prompt extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: Prompt.AIM,
      body: {
        imagination: DEFAULT_IMAGINATION,
        topK: DEFAULT_TOP_K,
      },
    },
    reactTo: Prompt.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.INFER,
        type: DataType.INFER_PAYLOAD,
        schema: inferPayloadSchema,
        description: 'Ejecutar inferencia estructurada local con la Prompt API de Chrome',
        handler: Prompt.prototype.handleInfer,
      },
      {
        signal: SignalType.INFER_STREAM,
        type: DataType.INFER_STREAM_PAYLOAD,
        schema: inferStreamPayloadSchema,
        description: 'Leer un ReadableStream de transcripciones en vivo y crear peticiones estructuradas al modelo de la Prompt API',
        handler: Prompt.prototype.handleInferStream,
      },
      {
        signal: SignalType.DOWNLOAD,
        type: DataType.DOWNLOAD_PAYLOAD,
        schema: downloadPayloadSchema,
        description: 'Iniciar o verificar la descarga del modelo local Gemini Nano emitiendo progreso (0-100%)',
        handler: Prompt.prototype.handleDownload,
      },
      {
        signal: SignalType.ABORT,
        type: DataType.ABORT_PAYLOAD,
        schema: abortPayloadSchema,
        description: 'Cancelar la inferencia en curso de la Prompt API',
        handler: Prompt.prototype.handleAbort,
      },
    ],
    outputs: [
      {
        signal: SignalType.STREAM_CHUNK,
        type: DataType.STREAM_CHUNK_PAYLOAD,
        schema: streamChunkPayloadSchema,
        description: 'Fragmento en vivo de spokenResponse emitido durante el streaming antes de que finalice la respuesta del modelo',
      },
      {
        signal: SignalType.INFERRED,
        type: DataType.INFER_RESULT,
        schema: inferResultSchema,
        description: 'Resultado estructurado y métricas de cuota/latencia de la inferencia local',
      },
      {
        signal: SignalType.DOWNLOAD_PROGRESS,
        type: DataType.DOWNLOAD_PROGRESS_PAYLOAD,
        schema: downloadProgressPayloadSchema,
        description: 'Progreso de descarga del modelo local Gemini Nano (loaded 0..1 y percent 0..100)',
      },
      {
        signal: SignalType.AVAILABILITY,
        type: DataType.AVAILABILITY_PAYLOAD,
        schema: availabilityPayloadSchema,
        description: 'Estado de disponibilidad del modelo local Gemini Nano (Prompt API)',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_PAYLOAD,
        schema: errorPayloadSchema,
        description: 'Error producido durante la inferencia, lectura de stream o creación de sesión en la Prompt API',
      },
    ],
  };

  private static readonly jsonSchemaCache = new WeakMap<
    z.ZodType,
    Record<string, unknown>
  >();

  private static readonly ASSISTANT_WARMUP_SCHEMA = z.object({
    spokenResponse: z.string().min(1),
    action: z.enum([
      'save',
      'sort',
      'compare',
      'filter',
      'evaluate',
      'navigate',
    ]),
    score: z.number().min(0).max(100).optional(),
    navigationType: z
      .enum([
        'open_url',
        'search_google',
        'go_back',
        'go_forward',
        'reload',
        'close_tab',
        'none',
      ])
      .optional(),
    targetUrl: z.string().optional(),
    searchQuery: z.string().optional(),
    memorySummary: z.string().optional(),
    updatedRequirements: z.record(z.string(), z.unknown()).optional(),
  });

  private session?: PromptSession;
  private sessionPromise?: Promise<PromptSession>;
  private grammarWarmedUp = false;
  private abortController?: AbortController;
  private streamReaderAbortController?: AbortController;

  private static sanitizeJsonSchema(
    schema: Record<string, unknown>,
  ): Record<string, unknown> {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(schema)) {
      if (
        key === '$schema' ||
        key === 'propertyNames' ||
        key === 'minLength' ||
        key === 'maxLength'
      ) {
        continue;
      }
      if (key === 'properties' && typeof val === 'object' && val !== null) {
        const cleanProps: Record<string, unknown> = {};
        for (const [propName, propDef] of Object.entries(
          val as Record<string, unknown>,
        )) {
          if (typeof propDef === 'object' && propDef !== null) {
            const defRecord = propDef as Record<string, unknown>;
            // Chrome LanguageModel GBNF compiler rejects open-ended record objects without fixed properties
            if (defRecord.type === 'object' && !('properties' in defRecord)) {
              continue;
            }
            cleanProps[propName] = Prompt.sanitizeJsonSchema(defRecord);
          } else {
            cleanProps[propName] = propDef;
          }
        }
        cleaned.properties = cleanProps;
        continue;
      }
      if (typeof val === 'object' && val !== null && !Array.isArray(val)) {
        cleaned[key] = Prompt.sanitizeJsonSchema(val as Record<string, unknown>);
      } else {
        cleaned[key] = val;
      }
    }
    if (
      Array.isArray(cleaned.required) &&
      typeof cleaned.properties === 'object' &&
      cleaned.properties !== null
    ) {
      const validKeys = new Set(Object.keys(cleaned.properties));
      cleaned.required = (cleaned.required as string[]).filter((reqKey) =>
        validKeys.has(reqKey),
      );
    }
    return cleaned;
  }

  private static resolveResponseConstraint(
    outputSchema?: z.ZodType | Record<string, unknown>,
  ): Record<string, unknown> | undefined {
    if (!outputSchema) {
      return undefined;
    }
    if (outputSchema instanceof z.ZodType) {
      let cached = Prompt.jsonSchemaCache.get(outputSchema);
      if (!cached) {
        const rawSchema = z.toJSONSchema(outputSchema) as Record<string, unknown>;
        cached = Prompt.sanitizeJsonSchema(rawSchema);
        Prompt.jsonSchemaCache.set(outputSchema, cached);
      }
      return cached;
    }
    return Prompt.sanitizeJsonSchema(outputSchema);
  }

  private static isActiveDomScope(): boolean {
    if (typeof document === 'undefined') {
      return false;
    }
    return Boolean(globalThis.location?.protocol?.endsWith('-extension:'));
  }

  private static resolveReactTo(): string[] {
    if (!Prompt.isActiveDomScope()) {
      return [];
    }
    return [
      SignalType.INFER,
      SignalType.INFER_STREAM,
      SignalType.DOWNLOAD,
      SignalType.ABORT,
    ];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    if (!Prompt.isActiveDomScope()) {
      return;
    }
    void this.checkAvailability();
  }

  public override denervate(): void {
    this.abortController?.abort();
    this.abortController = undefined;
    this.streamReaderAbortController?.abort();
    this.streamReaderAbortController = undefined;
    this.session?.destroy();
    this.session = undefined;
    super.denervate();
  }

  private static isOffscreenContext(): boolean {
    return (
      typeof document !== 'undefined' &&
      Boolean(globalThis.location?.pathname?.endsWith('/engine/offscreen.html'))
    );
  }

  public static loadConversationMemory(): PersistedConversationMemory {
    try {
      if (typeof localStorage === 'undefined') {
        return { turns: [], memorySummary: '', updatedAt: 0 };
      }
      const raw = localStorage.getItem(CONVERSATION_STORAGE_KEY);
      if (!raw) {
        return { turns: [], memorySummary: '', updatedAt: 0 };
      }
      const parsed = JSON.parse(raw) as Partial<PersistedConversationMemory>;
      return {
        turns: Array.isArray(parsed.turns) ? parsed.turns.slice(-MAX_PERSISTED_TURNS) : [],
        memorySummary: typeof parsed.memorySummary === 'string' ? parsed.memorySummary : '',
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    } catch {
      return { turns: [], memorySummary: '', updatedAt: 0 };
    }
  }

  public static saveConversationTurn(turn: {
    user: string;
    assistant: string;
    assistantJson?: string;
    action?: string;
    memorySummary?: string;
  }): PersistedConversationMemory {
    const current = Prompt.loadConversationMemory();
    const updatedSummary = turn.memorySummary?.trim()
      ? turn.memorySummary.trim()
      : current.memorySummary;
    const nextTurns = [
      ...current.turns,
      {
        user: turn.user,
        assistant: turn.assistant,
        assistantJson:
          turn.assistantJson ??
          JSON.stringify({
            spokenResponse: turn.assistant,
            action: turn.action ?? 'navigate',
            ...(updatedSummary && { memorySummary: updatedSummary }),
          }),
        action: turn.action,
        timestamp: Date.now(),
      },
    ].slice(-MAX_PERSISTED_TURNS);

    const updated: PersistedConversationMemory = {
      turns: nextTurns,
      memorySummary: updatedSummary,
      updatedAt: Date.now(),
    };
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(CONVERSATION_STORAGE_KEY, JSON.stringify(updated));
      }
    } catch (err) {
      console.warn('[Nhiko:Prompt] No se pudo guardar la conversación en localStorage:', err);
    }
    return updated;
  }

  private buildInitialPrompts(): PromptMessage[] {
    if (!this.id.includes('assistant')) {
      return [];
    }
    const memory = Prompt.loadConversationMemory();
    const messages: PromptMessage[] = [];
    for (const turn of memory.turns.slice(-8)) {
      if (turn.user && turn.assistantJson) {
        messages.push(
          {
            role: PromptRole.User,
            content: turn.user,
          },
          {
            role: PromptRole.Assistant,
            content: turn.assistantJson,
          },
        );
      }
    }
    return messages;
  }

  private async ensureBaseSession(
    imagination?: number,
    topK?: number,
    signal?: AbortSignal,
  ): Promise<PromptSession> {
    if (this.session) {
      const quota = this.session.inputQuota ?? 0;
      const usage = this.session.inputUsage ?? 0;
      if (quota > 0 && usage > quota * 0.8) {
        console.info(
          `[Nhiko:Prompt] (${this.id}) Cuota de contexto al 80% (${usage}/${quota}), rotando sesión con historial de localStorage...`,
        );
        try {
          this.session.destroy();
        } catch {
          // Ignore destroy errors
        }
        this.session = undefined;
      } else {
        return this.session;
      }
    }
    if (this.sessionPromise) {
      return this.sessionPromise;
    }
    const warmStart = Date.now();
    const initialPrompts = this.buildInitialPrompts();
    const memory = Prompt.loadConversationMemory();
    const systemPromptWithMemory =
      this.id.includes('assistant') && memory.memorySummary
        ? `${SYSTEM_INSTRUCTION}\nMEMORIA ACUMULADA DEL USUARIO: ${memory.memorySummary}`
        : SYSTEM_INSTRUCTION;

    console.info(
      `[Nhiko:Prompt] (${this.id}) Creando sesión persistente de Gemini Nano (turnos restaurados de localStorage: ${initialPrompts.length / 2}, memoria="${memory.memorySummary || 'vacía'}")...`,
    );
    this.sessionPromise = PromptDriver.create({
      systemPrompt: systemPromptWithMemory,
      ...(initialPrompts.length > 0 && { initialPrompts }),
      temperature: imagination ?? this.body?.imagination ?? DEFAULT_IMAGINATION,
      topK: topK ?? this.body?.topK ?? DEFAULT_TOP_K,
      expectedInputs: [{ type: 'text', languages: [DEFAULT_LANGUAGE] }],
      expectedOutputs: [{ type: 'text', languages: [DEFAULT_LANGUAGE] }],
      ...(signal && { signal }),
    })
      .then(async (created) => {
        this.session = created;
        console.info(
          `[Nhiko:Prompt] (${this.id}) Sesión persistente de Gemini Nano lista en ${Date.now() - warmStart}ms (tokens iniciales=${created.inputUsage}/${created.inputQuota}).`,
        );
        if (this.id.includes('assistant') && !this.grammarWarmedUp) {
          this.grammarWarmedUp = true;
          this.pulse(SignalType.DOWNLOAD_PROGRESS, {
            loaded: 0.65,
            percent: 65,
          });
          await this.prewarmGrammarOnClone(created);
        }
        this.sessionPromise = undefined;
        return created;
      })
      .catch((err) => {
        this.sessionPromise = undefined;
        throw err;
      });
    return this.sessionPromise;
  }

  private async prewarmGrammarOnClone(baseSession: PromptSession): Promise<void> {
    const start = Date.now();
    let warmClone: PromptSession | undefined;
    try {
      const exactConstraint = Prompt.resolveResponseConstraint(
        Prompt.ASSISTANT_WARMUP_SCHEMA,
      );
      warmClone = await baseSession.clone();
      await warmClone.prompt('{"mensajeUsuario":"hola"}', {
        ...(exactConstraint && { responseConstraint: exactConstraint }),
      });
      console.info(
        `[Nhiko:Prompt] (${this.id}) Pre-warm de pesos GPU + gramática GBNF exacta completado en ${Date.now() - start}ms.`,
      );
    } catch (err) {
      console.warn(`[Nhiko:Prompt] (${this.id}) Aviso en pre-warm de gramática:`, err);
    } finally {
      try {
        warmClone?.destroy();
      } catch {
        // Ignore clone destroy errors
      }
    }
  }

  private async checkAvailability(): Promise<void> {
    const availability = await PromptDriver.availability({
      expectedInputs: [{ type: 'text', languages: [DEFAULT_LANGUAGE] }],
      expectedOutputs: [{ type: 'text', languages: [DEFAULT_LANGUAGE] }],
    });
    console.info(`[Nhiko:Prompt] (${this.id}) Disponibilidad de Gemini Nano: "${availability}"`);
    if (
      availability === PromptAvailability.Available &&
      Prompt.isOffscreenContext() &&
      this.id.includes('assistant')
    ) {
      this.pulse(SignalType.DOWNLOAD_PROGRESS, {
        loaded: 0.25,
        percent: 25,
      });
      try {
        await Promise.all([
          this.ensureBaseSession(),
          NeuralTts.prefetchAudio(
            '¡Hola! Soy Nhiko, tu asistente inmobiliario personal. Encantado de acompañarte hoy; dime qué piso o qué web te gustaría que veamos juntos.',
            DEFAULT_LANGUAGE,
          ),
        ]);
      } catch (err) {
        console.warn(`[Nhiko:Prompt] (${this.id}) Aviso al precalentar sesión:`, err);
      }
      this.pulse(SignalType.DOWNLOAD_PROGRESS, {
        loaded: 1,
        percent: 100,
      });
      this.pulse(SignalType.AVAILABILITY, {
        availability,
      });
      return;
    }

    if (availability !== PromptAvailability.Available) {
      this.pulse(SignalType.AVAILABILITY, {
        availability,
      });
    }
  }

  private async handleDownload(signal: Signal): Promise<void> {
    const {
      source: replyTo,
      value,
    } = signal;
    const rawPayload = this.extractPayload<DownloadPayload>(value);
    const parsed = downloadPayloadSchema.safeParse(rawPayload ?? {});
    const payload = parsed.success ? parsed.data : {};

    try {
      const availability = await PromptDriver.availability({
        expectedInputs: [{ type: 'text', languages: [DEFAULT_LANGUAGE] }],
        expectedOutputs: [{ type: 'text', languages: [DEFAULT_LANGUAGE] }],
      });
      console.info(
        `[Nhiko:Prompt] (${this.id}) handleDownload — availability="${availability}"`,
      );
      if (availability === PromptAvailability.Available) {
        this.pulse(
          SignalType.DOWNLOAD_PROGRESS,
          {
            loaded: 0.25,
            percent: 25,
          },
          replyTo,
        );

        if (Prompt.isOffscreenContext()) {
          await Promise.all([
            this.ensureBaseSession(payload.imagination, payload.topK).catch(
              () => undefined,
            ),
            NeuralTts.prefetchAudio(
              '¡Hola! Soy Nhiko, tu asistente inmobiliario personal. Encantado de acompañarte hoy; dime qué piso o qué web te gustaría que veamos juntos.',
              DEFAULT_LANGUAGE,
            ).catch(() => undefined),
          ]);
        } else {
          // En la Page (Start Page), dejamos que Offscreen precaliente la sesión y gramática GBNF en GPU sin competir
          await new Promise((resolve) => setTimeout(resolve, 650));
          this.pulse(
            SignalType.DOWNLOAD_PROGRESS,
            {
              loaded: 0.65,
              percent: 65,
            },
            replyTo,
          );
          await new Promise((resolve) => setTimeout(resolve, 850));
        }

        this.pulse(
          SignalType.DOWNLOAD_PROGRESS,
          {
            loaded: 1,
            percent: 100,
          },
          replyTo,
        );
        this.pulse(
          SignalType.AVAILABILITY,
          {
            availability: PromptAvailability.Available,
          },
          replyTo,
        );
        return;
      }

      this.pulse(
        SignalType.DOWNLOAD_PROGRESS,
        {
          loaded: 0,
          percent: 0,
        },
        replyTo,
      );

      const session = await PromptDriver.create({
        systemPrompt: SYSTEM_INSTRUCTION,
        temperature: payload.imagination ?? this.body?.imagination ?? DEFAULT_IMAGINATION,
        topK: payload.topK ?? this.body?.topK ?? DEFAULT_TOP_K,
        expectedInputs: [{ type: 'text', languages: [DEFAULT_LANGUAGE] }],
        expectedOutputs: [{ type: 'text', languages: [DEFAULT_LANGUAGE] }],
        monitor: (monitor: EventTarget) => {
          monitor.addEventListener(PromptEvent.DownloadProgress, (event: Event) => {
            const progressEvent = event as Event & { loaded?: number };
            const loaded = Math.min(1, Math.max(0, Number(progressEvent.loaded ?? 0)));
            const percent = Math.round(loaded * 100);
            console.info(`[Nhiko:Prompt] Descargando modelo Gemini Nano: ${percent}%`);
            this.pulse(
              SignalType.DOWNLOAD_PROGRESS,
              {
                loaded,
                percent,
              },
              replyTo,
            );
          });
        },
      });

      this.session?.destroy();
      this.session = session;
      console.info(`[Nhiko:Prompt] (${this.id}) Modelo Gemini Nano descargado y sesión creada (100%).`);

      this.pulse(
        SignalType.DOWNLOAD_PROGRESS,
        {
          loaded: 1,
          percent: 100,
        },
        replyTo,
      );
      this.pulse(
        SignalType.AVAILABILITY,
        {
          availability: PromptAvailability.Available,
        },
        replyTo,
      );
    } catch (error) {
      this.emitError(error, 'download', undefined, replyTo);
    }
  }

  private async handleInferStream(signal: Signal): Promise<void> {
    const {
      source: replyTo,
      value,
    } = signal;
    const rawPayload = this.extractPayload<InferStreamPayload>(value);
    const parsedPayload = inferStreamPayloadSchema.safeParse(rawPayload);
    if (!parsedPayload.success) {
      this.emitError(
        new Error('Invalid Prompt infer-stream payload'),
        rawPayload?.id,
        {
          ...rawPayload?.context,
          issues: parsedPayload.error.issues,
        },
        replyTo,
      );
      return;
    }

    const {
      id,
      stream,
      purpose,
      intention,
      goal,
      limits,
      imagination,
      topK,
      context,
      outputSchema,
    } = parsedPayload.data;

    this.streamReaderAbortController?.abort();
    const streamController = new AbortController();
    this.streamReaderAbortController = streamController;

    console.info(
      `[Nhiko:Prompt] (${this.id}) Lector de ReadableStream iniciado en Offscreen (id="${id ?? 'stream'}"). Esperando transcripciones...`,
    );
    const reader = stream.getReader();
    try {
      while (!streamController.signal.aborted) {
        const { done, value: chunk } = await reader.read();
        if (done || streamController.signal.aborted) {
          console.info(`[Nhiko:Prompt] (${this.id}) ReadableStream finalizado (done=${done}).`);
          break;
        }

        const transcript = Prompt.extractTranscriptFromChunk(chunk);
        if (!transcript) {
          continue;
        }

        console.info(
          `[Nhiko:Prompt] (${this.id}) Chunk leído del ReadableStream: "${transcript}" -> Creando petición en streaming a Gemini Nano...`,
        );

        void this.executePromptInference(
          {
            id: id ? `${id}:${Date.now()}` : `stream:${Date.now()}`,
            purpose,
            intention,
            goal,
            limits,
            imagination,
            topK,
            context: {
              ...context,
              transcript,
            },
            outputSchema,
          },
          replyTo,
        );
      }
    } catch (error) {
      if (!streamController.signal.aborted) {
        this.emitError(error, id, context, replyTo);
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // Ignore lock release errors
      }
      if (this.streamReaderAbortController === streamController) {
        this.streamReaderAbortController = undefined;
      }
    }
  }

  /**
   * Extrae de forma incremental el primer campo `"spokenResponse"` mientras el JSON se está
   * generando por stream (`session.promptStreaming`), permitiendo locutar frases (alphas)
   * antes de que termine el stream completo (`stream ended`).
   */
  private static extractStreamingSpokenResponse(
    partialJson: string,
  ): { text: string; isComplete: boolean } | null {
    const keyMatch = /"spokenResponse"\s*:\s*"/.exec(partialJson);
    if (!keyMatch || keyMatch.index === undefined) {
      return null;
    }
    const startIdx = keyMatch.index + keyMatch[0].length;
    let decoded = '';
    let escaped = false;
    for (let i = startIdx; i < partialJson.length; i++) {
      const ch = partialJson[i]!;
      if (escaped) {
        switch (ch) {
          case '"':
            decoded += '"';
            break;
          case '\\':
            decoded += '\\';
            break;
          case '/':
            decoded += '/';
            break;
          case 'n':
          case 'r':
          case 't':
            decoded += ' ';
            break;
          case 'u': {
            if (i + 4 < partialJson.length) {
              const hex = partialJson.slice(i + 1, i + 5);
              const code = Number.parseInt(hex, 16);
              if (!Number.isNaN(code)) {
                decoded += String.fromCharCode(code);
                i += 4;
              }
            } else {
              return { text: decoded, isComplete: false };
            }
            break;
          }
          default:
            decoded += ch;
            break;
        }
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        return { text: decoded, isComplete: true };
      }
      decoded += ch;
    }
    return { text: decoded, isComplete: false };
  }

  /**
   * Detecta si el fragmento acumulado de `spokenResponse` contiene ya una cláusula o frase
   * pronunciable (con caracteres alfabéticos y puntuación o pausa natural) para hablar en vivo
   * sin esperar al cierre del stream.
   */
  private static findSpeakablePhraseBoundary(unspoken: string): number {
    if (unspoken.length < 12) {
      return -1;
    }
    // Fin de oración (. ? ! ; :) seguido de espacio
    const sentenceMatch = /^(.{10,}?[.?!;:])\s+/.exec(unspoken);
    if (sentenceMatch?.[1] && /[a-zA-ZáéíóúüñÁÉÍÓÚÜÑ]{2,}/.test(sentenceMatch[1])) {
      return sentenceMatch[0].length;
    }
    // Pausa de coma tras al menos 26 caracteres alfabéticos
    const commaMatch = /^(.{26,}?,)\s+/.exec(unspoken);
    if (commaMatch?.[1] && /[a-zA-ZáéíóúüñÁÉÍÓÚÜÑ]{3,}/.test(commaMatch[1])) {
      return commaMatch[0].length;
    }
    return -1;
  }

  private async consumePromptStream(
    session: PromptSession,
    serializedPrompt: string,
    responseConstraint: Record<string, unknown> | undefined,
    controller: AbortController,
    emitSpeechProgress: boolean,
    id: string | undefined,
    context: Record<string, unknown> | undefined,
    replyTo: string | undefined,
    startTime: number,
  ): Promise<{ response: string; alreadySpoken: boolean }> {
    if (typeof session.promptStreaming !== 'function') {
      const full = await session.prompt(serializedPrompt, {
        ...(responseConstraint && { responseConstraint }),
        signal: controller.signal,
      });
      return { response: full, alreadySpoken: false };
    }

    const tokenStream = session.promptStreaming(serializedPrompt, {
      ...(responseConstraint && { responseConstraint }),
      signal: controller.signal,
    });
    const reader = tokenStream.getReader();
    let accumulated = '';
    let emittedSpeechLength = 0;
    let chunkIndex = 0;
    let spokenFieldCompleted = false;
    let alreadySpoken = false;

    try {
      while (!controller.signal.aborted) {
        const { done, value } = await reader.read();
        if (done || controller.signal.aborted) {
          break;
        }
        const chunkText = typeof value === 'string' ? value : String(value ?? '');
        if (!chunkText) {
          continue;
        }
        // Soporta tanto deltas incrementales (Chrome 132+) como snapshots acumulativos (Chrome 128-131)
        if (accumulated.length > 0 && chunkText.startsWith(accumulated)) {
          accumulated = chunkText;
        } else {
          accumulated += chunkText;
        }

        if (emitSpeechProgress && !spokenFieldCompleted) {
          const extracted = Prompt.extractStreamingSpokenResponse(accumulated);
          if (extracted) {
            if (!extracted.isComplete) {
              const unspoken = extracted.text.slice(emittedSpeechLength);
              const boundaryLen = Prompt.findSpeakablePhraseBoundary(unspoken);
              if (boundaryLen > 0) {
                const phrase = unspoken.slice(0, boundaryLen).trim();
                emittedSpeechLength += boundaryLen;
                if (phrase.length > 0) {
                  alreadySpoken = true;
                  console.info(
                    `[Nhiko:Prompt] (${this.id}) Stream alpha/frase #${chunkIndex} lista en ${Date.now() - startTime}ms (antes de stream ended): "${phrase}"`,
                  );
                  this.pulse(
                    SignalType.STREAM_CHUNK,
                    {
                      id,
                      text: phrase,
                      accumulatedText: extracted.text
                        .slice(0, emittedSpeechLength)
                        .trim(),
                      isFinalChunk: false,
                      chunkIndex: chunkIndex++,
                      context,
                    },
                    replyTo,
                  );
                }
              }
            } else {
              spokenFieldCompleted = true;
              const remainder = extracted.text.slice(emittedSpeechLength).trim();
              emittedSpeechLength = extracted.text.length;
              if (remainder.length > 0) {
                alreadySpoken = true;
                console.info(
                  `[Nhiko:Prompt] (${this.id}) Primer campo "spokenResponse" completado en stream a los ${Date.now() - startTime}ms (antes de stream ended): "${remainder}"`,
                );
                this.pulse(
                  SignalType.STREAM_CHUNK,
                  {
                    id,
                    text: remainder,
                    accumulatedText: extracted.text.trim(),
                    isFinalChunk: true,
                    chunkIndex: chunkIndex++,
                    context,
                  },
                  replyTo,
                );
              }
            }
          }
        }
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // Ignore reader release errors
      }
    }

    return { response: accumulated, alreadySpoken };
  }

  private static extractTranscriptFromChunk(chunk: unknown): string {
    if (typeof chunk === 'string') {
      return chunk.trim();
    }
    if (typeof chunk === 'object' && chunk !== null) {
      const record = chunk as Record<string, unknown>;
      if ('isFinal' in record && record.isFinal === false) {
        return '';
      }
      if (typeof record.transcript === 'string') {
        return record.transcript.trim();
      }
    }
    return '';
  }

  private async handleInfer(signal: Signal): Promise<void> {
    const {
      source: replyTo,
      value,
    } = signal;
    const rawPayload = this.extractPayload<InferPayload>(value);
    const parsedPayload = inferPayloadSchema.safeParse(rawPayload);
    if (!parsedPayload.success) {
      this.emitError(
        new Error('Invalid Prompt infer payload'),
        rawPayload?.id,
        {
          ...rawPayload?.context,
          issues: parsedPayload.error.issues,
        },
        replyTo,
      );
      return;
    }
    await this.executePromptInference(parsedPayload.data, replyTo);
  }

  private async executePromptInference(
    payload: InferPayload,
    replyTo?: string,
  ): Promise<void> {
    const {
      id,
      purpose,
      intention,
      goal,
      limits,
      imagination = this.body?.imagination ?? DEFAULT_IMAGINATION,
      topK = this.body?.topK ?? DEFAULT_TOP_K,
      context,
      outputSchema,
    } = payload;

    this.abortController?.abort();
    const controller = new AbortController();
    this.abortController = controller;
    const startTime = Date.now();

    try {
      const session = await this.ensureBaseSession(
        imagination,
        topK,
        controller.signal,
      );

      const isAssistantTranscript =
        this.id.includes('assistant') &&
        typeof context?.transcript === 'string' &&
        context.transcript.trim().length > 0;

      const memory = isAssistantTranscript
        ? Prompt.loadConversationMemory()
        : undefined;

      const serializedPrompt = isAssistantTranscript
        ? JSON.stringify({
            mensajeUsuario: String(context.transcript).trim(),
            ...(memory?.memorySummary && {
              memoriaAcumulada: memory.memorySummary,
            }),
            ...(Boolean(context.propertyData) && {
              pisoActual: context.propertyData,
            }),
            ...(Boolean(context.requirements) && {
              requisitos: context.requirements,
            }),
          })
        : JSON.stringify({
            purpose,
            ...(intention && { intention }),
            ...(goal && { goal }),
            ...(limits && { limits }),
            ...(context && { context }),
          });

      const responseConstraint = Prompt.resolveResponseConstraint(outputSchema);
      console.info(
        `[Nhiko:Prompt] (${this.id}) Enviando petición a sesión persistente de Gemini Nano (id="${id ?? 'infer'}", turnosEnMemoria=${memory?.turns.length ?? 0}, memoria="${memory?.memorySummary ?? ''}"):`,
        { prompt: serializedPrompt, responseConstraint },
      );

      let response: string;
      let alreadySpoken = false;
      try {
        const streamed = await this.consumePromptStream(
          session,
          serializedPrompt,
          responseConstraint,
          controller,
          isAssistantTranscript,
          id,
          context,
          replyTo,
          startTime,
        );
        response = streamed.response;
        alreadySpoken = streamed.alreadySpoken;
      } catch (constraintErr) {
        if (responseConstraint && !controller.signal.aborted) {
          console.warn(
            `[Nhiko:Prompt] (${this.id}) Aviso en responseConstraint, reintentando por stream con esquema en prompt:`,
            constraintErr,
          );
          const fallbackPrompt = `${serializedPrompt}\nResponde exclusivamente con un objeto JSON válido cuyo primer campo sea "spokenResponse" y que cumpla este esquema: ${JSON.stringify(responseConstraint)}`;
          const fallbackStreamed = await this.consumePromptStream(
            session,
            fallbackPrompt,
            undefined,
            controller,
            isAssistantTranscript,
            id,
            context,
            replyTo,
            startTime,
          );
          response = fallbackStreamed.response;
          alreadySpoken = fallbackStreamed.alreadySpoken;
        } else {
          throw constraintErr;
        }
      }

      const cleanedResponse = response
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      let data: unknown;
      if (outputSchema) {
        const rawJson: unknown = JSON.parse(cleanedResponse);
        if (outputSchema instanceof z.ZodType) {
          const validated = outputSchema.safeParse(rawJson);
          if (!validated.success) {
            console.error(
              `[Nhiko:Prompt] (${this.id}) Respuesta de Gemini Nano no superó validación Zod:`,
              validated.error.issues,
              rawJson,
            );
            this.emitError(
              new Error('Prompt response failed Zod schema validation'),
              id,
              {
                ...context,
                issues: validated.error.issues,
              },
              replyTo,
            );
            return;
          }
          data = validated.data;
        } else {
          data = rawJson;
        }
      }

      if (isAssistantTranscript && typeof data === 'object' && data !== null) {
        const dataRecord = data as Record<string, unknown>;
        const spokenResponse =
          typeof dataRecord.spokenResponse === 'string'
            ? dataRecord.spokenResponse
            : cleanedResponse;
        const action =
          typeof dataRecord.action === 'string' ? dataRecord.action : undefined;
        const memorySummary =
          typeof dataRecord.memorySummary === 'string'
            ? dataRecord.memorySummary
            : undefined;
        const savedMemory = Prompt.saveConversationTurn({
          user: String(context.transcript).trim(),
          assistant: spokenResponse,
          assistantJson: cleanedResponse,
          action,
          memorySummary,
        });
        console.info(
          `[Nhiko:Prompt] (${this.id}) Conversación persistida en localStorage (turnos=${savedMemory.turns.length}, memoria="${savedMemory.memorySummary}", tokens=${session.inputUsage ?? 0}/${session.inputQuota ?? 0})`,
        );
      }

      const latencyMs = Date.now() - startTime;
      console.info(
        `[Nhiko:Prompt] (${this.id}) Inferencia completada en ${latencyMs}ms (id="${id ?? 'infer'}", tokens=${session.inputUsage ?? 0}/${session.inputQuota ?? 0}):`,
        data ?? cleanedResponse,
      );
      const result = inferResultSchema.parse({
        id,
        response: cleanedResponse,
        data,
        alreadySpoken,
        context,
        metrics: {
          inputUsage: session.inputUsage ?? 0,
          inputQuota: session.inputQuota ?? 0,
          latencyMs,
        },
      });

      this.pulse(SignalType.INFERRED, result, replyTo);
    } catch (error) {
      this.emitError(error, id, context, replyTo);
    } finally {
      if (this.abortController === controller) {
        this.abortController = undefined;
      }
    }
  }

  private handleAbort(signal: Signal): void {
    const {
      value,
    } = signal;
    const _payload = this.extractPayload<AbortPayload>(value);
    this.abortController?.abort();
    this.abortController = undefined;
  }

  private emitError(
    error: unknown,
    id?: string,
    context?: Record<string, unknown>,
    replyTo?: string,
  ): void {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[Nhiko:Prompt] (${this.id}) Error (id="${id ?? 'unknown'}"):`, message, context);
    this.pulse(
      SignalType.ERROR,
      {
        id,
        error: message,
        context,
      },
      replyTo,
    );
  }
}
