import { z } from 'zod';
import {
  Prompt as PromptDriver,
  PromptAvailability,
  PromptEvent,
  type PromptSession,
} from '@extensio/driver-prompt';
import {
  Summarizer,
  SummarizerAvailability,
  SummarizerFormat,
  SummarizerLength,
  SummarizerType,
  type SummarizerSession,
} from '@extensio/driver-summarizer';
import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_IMAGINATION,
  DEFAULT_LANGUAGE,
  DEFAULT_STORAGE_KEY,
  DEFAULT_SYSTEM_INSTRUCTION,
  DEFAULT_TOP_K,
  MAX_PERSISTED_TURNS,
} from './constants.mts';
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

export class Prompt extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: Prompt.AIM,
      body: {
        imagination: DEFAULT_IMAGINATION,
        topK: DEFAULT_TOP_K,
        language: DEFAULT_LANGUAGE,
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
        description: 'Leer un ReadableStream de entradas en vivo y crear peticiones estructuradas al modelo de la Prompt API',
        handler: Prompt.prototype.handleInferStream,
      },
      {
        signal: SignalType.DOWNLOAD,
        type: DataType.DOWNLOAD_PAYLOAD,
        schema: downloadPayloadSchema,
        description: 'Iniciar o verificar la descarga del modelo local emitiendo progreso (0-100%)',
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
        description: 'Fragmento en vivo del primer campo de texto emitido durante el streaming antes de que finalice la respuesta del modelo',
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
        description: 'Progreso de descarga y precalentamiento del modelo local (loaded 0..1 y percent 0..100)',
      },
      {
        signal: SignalType.AVAILABILITY,
        type: DataType.AVAILABILITY_PAYLOAD,
        schema: availabilityPayloadSchema,
        description: 'Estado de disponibilidad del modelo local (Prompt API)',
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

  private static summarizerSessions = new Map<string, SummarizerSession>();
  private static summarizerPromises = new Map<string, Promise<SummarizerSession | null>>();
  private session?: PromptSession;
  private sessionPromise?: Promise<PromptSession>;
  private activeSystemInstruction?: string;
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
    queueMicrotask(() => {
      if (this.target) {
        void this.checkAvailability();
      }
    });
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

  private getStorageKey(): string {
    return this.body?.storageKey ?? DEFAULT_STORAGE_KEY;
  }

  private getLanguage(): string {
    return this.body?.language ?? DEFAULT_LANGUAGE;
  }

  private static sanitizeSummaryText(summary?: string): string {
    if (!summary) {
      return '';
    }
    const trimmed = summary.trim();
    if (
      trimmed.includes('Usuario: Carlos | Ciudad: Madrid | Presupuesto: 350.000€')
    ) {
      return '';
    }
    return trimmed;
  }

  public static loadConversationMemory(
    storageKey: string = DEFAULT_STORAGE_KEY,
  ): PersistedConversationMemory {
    try {
      if (typeof localStorage === 'undefined') {
        return { turns: [], memorySummary: '', updatedAt: 0 };
      }
      const raw = localStorage.getItem(storageKey);
      if (!raw) {
        return { turns: [], memorySummary: '', updatedAt: 0 };
      }
      const parsed = JSON.parse(raw) as Partial<PersistedConversationMemory>;
      const rawTurns = Array.isArray(parsed.turns)
        ? parsed.turns.slice(-MAX_PERSISTED_TURNS)
        : [];
      return {
        turns: rawTurns,
        memorySummary: Prompt.sanitizeSummaryText(parsed.memorySummary),
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    } catch {
      return { turns: [], memorySummary: '', updatedAt: 0 };
    }
  }

  private static buildDeterministicCompactSummary(
    turns: PersistedConversationTurn[],
    fallbackSummary: string,
  ): string {
    const recentTurns = turns.slice(-4);
    if (recentTurns.length === 0) {
      return Prompt.sanitizeSummaryText(fallbackSummary);
    }
    const digest = recentTurns
      .map((t) => `Input: "${t.user}" → Output: "${t.assistant}"`)
      .join(' | ');
    return digest.slice(0, 420);
  }

  private static async getOrCreateSummarizerSession(
    sharedContext = '',
    lang: string = DEFAULT_LANGUAGE,
  ): Promise<SummarizerSession | null> {
    const cacheKey = `${lang}::${sharedContext}`;
    const existing = Prompt.summarizerSessions.get(cacheKey);
    if (existing) {
      return existing;
    }
    const inflight = Prompt.summarizerPromises.get(cacheKey);
    if (inflight) {
      return inflight;
    }
    const promise = (async () => {
      try {
        const availability = await Summarizer.availability({
          type: SummarizerType.Tldr,
          format: SummarizerFormat.PlainText,
          length: SummarizerLength.Short,
          expectedInputLanguages: [lang],
          outputLanguage: lang,
        });
        if (availability !== SummarizerAvailability.Available) {
          return null;
        }
        const created = await Summarizer.create({
          type: SummarizerType.Tldr,
          format: SummarizerFormat.PlainText,
          length: SummarizerLength.Short,
          ...(sharedContext && { sharedContext }),
          expectedInputLanguages: [lang],
          expectedContextLanguages: [lang],
          outputLanguage: lang,
        });
        Prompt.summarizerSessions.set(cacheKey, created);
        return created;
      } catch {
        return null;
      } finally {
        Prompt.summarizerPromises.delete(cacheKey);
      }
    })();
    Prompt.summarizerPromises.set(cacheKey, promise);
    return promise;
  }

  public static async summarizeConversationWithSummarizer(
    turns: PersistedConversationTurn[],
    existingSummary = '',
    options: {
      storageKey?: string;
      summarizerContext?: string;
      language?: string;
    } = {},
  ): Promise<string> {
    const storageKey = options.storageKey ?? DEFAULT_STORAGE_KEY;
    const lang = options.language ?? DEFAULT_LANGUAGE;
    const cleanExisting = Prompt.sanitizeSummaryText(existingSummary);
    if (turns.length === 0) {
      return cleanExisting;
    }

    const transcriptText = turns
      .slice(-6)
      .map((t) => `Usuario: ${t.user}\nRespuesta: ${t.assistant}`)
      .join('\n');

    try {
      const summarizer = await Prompt.getOrCreateSummarizerSession(
        options.summarizerContext,
        lang,
      );
      if (summarizer) {
        const start = Date.now();
        const summary = await summarizer.summarize(transcriptText, {
          context: cleanExisting
            ? `Contexto previo: ${cleanExisting}. Prioriza siempre los datos más recientes.`
            : options.summarizerContext,
        });
        const cleanResult = summary.replace(/\s+/g, ' ').trim();
        if (cleanResult) {
          console.info(
            `[Extensio:Prompt] Sesión resumida con Summarizer API en ${Date.now() - start}ms: "${cleanResult}"`,
          );
          Prompt.persistSummaryOnly(cleanResult, storageKey);
          return cleanResult;
        }
      }
    } catch {
      // Fallback to deterministic compact summary
    }

    const fallback = Prompt.buildDeterministicCompactSummary(turns, cleanExisting);
    if (fallback) {
      Prompt.persistSummaryOnly(fallback, storageKey);
    }
    return fallback;
  }

  private static persistSummaryOnly(
    summary: string,
    storageKey: string = DEFAULT_STORAGE_KEY,
  ): void {
    try {
      if (typeof localStorage === 'undefined') {
        return;
      }
      const current = Prompt.loadConversationMemory(storageKey);
      const updated: PersistedConversationMemory = {
        ...current,
        memorySummary: Prompt.sanitizeSummaryText(summary),
        updatedAt: Date.now(),
      };
      localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch {
      // Ignore storage write errors
    }
  }

  public static saveConversationTurn(
    turn: {
      user: string;
      assistant: string;
      assistantJson?: string;
      action?: string;
      memorySummary?: string;
    },
    options: {
      storageKey?: string;
      summarizerContext?: string;
      language?: string;
    } = {},
  ): PersistedConversationMemory {
    const storageKey = options.storageKey ?? DEFAULT_STORAGE_KEY;
    const current = Prompt.loadConversationMemory(storageKey);
    const candidateSummary = Prompt.sanitizeSummaryText(turn.memorySummary);
    const updatedSummary = candidateSummary || current.memorySummary;
    const nextTurns = [
      ...current.turns,
      {
        user: turn.user,
        assistant: turn.assistant,
        assistantJson:
          turn.assistantJson ??
          JSON.stringify({
            response: turn.assistant,
            ...(turn.action && { action: turn.action }),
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
        localStorage.setItem(storageKey, JSON.stringify(updated));
      }
    } catch {
      // Ignore storage write errors
    }

    void Prompt.summarizeConversationWithSummarizer(nextTurns, updatedSummary, options);
    return updated;
  }

  private async ensureBaseSession(
    imagination?: number,
    topK?: number,
    signal?: AbortSignal,
  ): Promise<PromptSession> {
    const storageKey = this.getStorageKey();
    const lang = this.getLanguage();
    const hasStatefulMemory = Boolean(this.body?.storageKey);
    const baseSystemInstruction =
      this.body?.systemInstruction ?? DEFAULT_SYSTEM_INSTRUCTION;

    if (this.session) {
      const instructionChanged =
        Boolean(this.activeSystemInstruction) &&
        this.activeSystemInstruction !== baseSystemInstruction;
      const quota = this.session.inputQuota ?? 0;
      const usage = this.session.inputUsage ?? 0;
      if (instructionChanged || (quota > 0 && usage > quota * 0.75)) {
        if (hasStatefulMemory && !instructionChanged) {
          const currentMem = Prompt.loadConversationMemory(storageKey);
          await Prompt.summarizeConversationWithSummarizer(
            currentMem.turns,
            currentMem.memorySummary,
            {
              storageKey,
              summarizerContext: this.body?.summarizerContext,
              language: lang,
            },
          );
        }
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
    this.activeSystemInstruction = baseSystemInstruction;

    let compactSummary = '';
    if (hasStatefulMemory) {
      const memory = Prompt.loadConversationMemory(storageKey);
      compactSummary = memory.memorySummary;
      if (!compactSummary && memory.turns.length > 0) {
        compactSummary = await Prompt.summarizeConversationWithSummarizer(
          memory.turns,
          memory.memorySummary,
          {
            storageKey,
            summarizerContext: this.body?.summarizerContext,
            language: lang,
          },
        );
      }
    }

    const systemPromptWithSummary = compactSummary
      ? `${baseSystemInstruction}\nRESUMEN DE LA SESIÓN PREVIA (Summarizer API): ${compactSummary}`
      : baseSystemInstruction;

    this.sessionPromise = PromptDriver.create({
      systemPrompt: systemPromptWithSummary,
      temperature: imagination ?? this.body?.imagination ?? DEFAULT_IMAGINATION,
      topK: topK ?? this.body?.topK ?? DEFAULT_TOP_K,
      expectedInputs: [{ type: 'text', languages: [lang] }],
      expectedOutputs: [{ type: 'text', languages: [lang] }],
      ...(signal && { signal }),
    })
      .then(async (created) => {
        this.session = created;
        console.info(
          `[Extensio:Prompt] (${this.id}) Sesión de LanguageModel lista en ${Date.now() - warmStart}ms (tokens iniciales=${created.inputUsage}/${created.inputQuota}).`,
        );
        if (this.body?.warmupSchema && !this.grammarWarmedUp) {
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
    if (!this.body?.warmupSchema) {
      return;
    }
    const start = Date.now();
    let warmClone: PromptSession | undefined;
    try {
      const exactConstraint = Prompt.resolveResponseConstraint(
        this.body.warmupSchema,
      );
      warmClone = await baseSession.clone();
      const warmupInput =
        this.body.warmupPrompt ?? '{"input":"warmup"}';
      await warmClone.prompt(warmupInput, {
        ...(exactConstraint && { responseConstraint: exactConstraint }),
      });
      console.info(
        `[Extensio:Prompt] (${this.id}) Pre-warm de pesos GPU + gramática GBNF completado en ${Date.now() - start}ms.`,
      );
    } catch (err) {
      console.warn(`[Extensio:Prompt] (${this.id}) Aviso en pre-warm de gramática:`, err);
    } finally {
      try {
        warmClone?.destroy();
      } catch {
        // Ignore clone destroy errors
      }
    }
  }

  private async checkAvailability(): Promise<void> {
    const lang = this.getLanguage();
    const availability = await PromptDriver.availability({
      expectedInputs: [{ type: 'text', languages: [lang] }],
      expectedOutputs: [{ type: 'text', languages: [lang] }],
    });
    if (
      availability === PromptAvailability.Available &&
      Prompt.isOffscreenContext() &&
      Boolean(this.body?.warmupSchema)
    ) {
      this.pulse(SignalType.DOWNLOAD_PROGRESS, {
        loaded: 0.25,
        percent: 25,
      });
      try {
        await this.ensureBaseSession();
      } catch (err) {
        console.warn(`[Extensio:Prompt] (${this.id}) Aviso al precalentar sesión:`, err);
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
    const lang = this.getLanguage();

    try {
      const availability = await PromptDriver.availability({
        expectedInputs: [{ type: 'text', languages: [lang] }],
        expectedOutputs: [{ type: 'text', languages: [lang] }],
      });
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
          await this.ensureBaseSession(payload.imagination, payload.topK).catch(
            () => undefined,
          );
        } else {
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
        systemPrompt:
          this.body?.systemInstruction ?? DEFAULT_SYSTEM_INSTRUCTION,
        temperature: payload.imagination ?? this.body?.imagination ?? DEFAULT_IMAGINATION,
        topK: payload.topK ?? this.body?.topK ?? DEFAULT_TOP_K,
        expectedInputs: [{ type: 'text', languages: [lang] }],
        expectedOutputs: [{ type: 'text', languages: [lang] }],
        monitor: (monitor: EventTarget) => {
          monitor.addEventListener(PromptEvent.DownloadProgress, (event: Event) => {
            const progressEvent = event as Event & { loaded?: number };
            const loaded = Math.min(1, Math.max(0, Number(progressEvent.loaded ?? 0)));
            const percent = Math.round(loaded * 100);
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

    const reader = stream.getReader();
    try {
      while (!streamController.signal.aborted) {
        const { done, value: chunk } = await reader.read();
        if (done || streamController.signal.aborted) {
          break;
        }

        const transcript = Prompt.extractTranscriptFromChunk(chunk);
        if (!transcript) {
          continue;
        }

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
   * Extrae de forma incremental el campo de texto configurado en `streamFieldName`
   * mientras el JSON se está generando por stream (`session.promptStreaming`).
   */
  private static extractStreamingField(
    partialJson: string,
    fieldName: string,
  ): { text: string; isComplete: boolean } | null {
    const escapedField = fieldName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const keyRegex = new RegExp(`"${escapedField}"\\s*:\\s*"`);
    const keyMatch = keyRegex.exec(partialJson);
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

  private static findSpeakablePhraseBoundary(unspoken: string): number {
    if (unspoken.length < 12) {
      return -1;
    }
    const sentenceMatch = /^(.{10,}?[.?!;:])\s+/.exec(unspoken);
    if (sentenceMatch?.[1] && /[a-zA-ZáéíóúüñÁÉÍÓÚÜÑ]{2,}/.test(sentenceMatch[1])) {
      return sentenceMatch[0].length;
    }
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
    streamFieldName: string | undefined,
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
        if (accumulated.length > 0 && chunkText.startsWith(accumulated)) {
          accumulated = chunkText;
        } else {
          accumulated += chunkText;
        }

        if (streamFieldName && !spokenFieldCompleted) {
          const extracted = Prompt.extractStreamingField(
            accumulated,
            streamFieldName,
          );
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
                    `[Extensio:Prompt] (${this.id}) Stream alpha/frase #${chunkIndex} lista en ${Date.now() - startTime}ms (antes de stream ended): "${phrase}"`,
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
                  `[Extensio:Prompt] (${this.id}) Campo "${streamFieldName}" completado en stream a los ${Date.now() - startTime}ms (antes de stream ended): "${remainder}"`,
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
    const storageKey = this.getStorageKey();
    const lang = this.getLanguage();
    const streamFieldName = this.body?.streamFieldName;
    const memoryFieldName = this.body?.memoryFieldName;

    try {
      const session = await this.ensureBaseSession(
        imagination,
        topK,
        controller.signal,
      );

      const hasTranscript =
        Boolean(streamFieldName) &&
        typeof context?.transcript === 'string' &&
        context.transcript.trim().length > 0;

      const memory = hasTranscript
        ? Prompt.loadConversationMemory(storageKey)
        : undefined;

      const serializedPrompt = hasTranscript
        ? JSON.stringify({
            ...context,
            transcript: String(context?.transcript ?? '').trim(),
            ...(memory?.memorySummary && {
              memorySummary: memory.memorySummary,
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

      let response: string;
      let alreadySpoken = false;
      try {
        const streamed = await this.consumePromptStream(
          session,
          serializedPrompt,
          responseConstraint,
          controller,
          hasTranscript ? streamFieldName : undefined,
          id,
          context,
          replyTo,
          startTime,
        );
        response = streamed.response;
        alreadySpoken = streamed.alreadySpoken;
      } catch (constraintErr) {
        if (responseConstraint && !controller.signal.aborted) {
          const fallbackPrompt = `${serializedPrompt}\nResponde exclusivamente con un objeto JSON válido que cumpla este esquema: ${JSON.stringify(responseConstraint)}`;
          const fallbackStreamed = await this.consumePromptStream(
            session,
            fallbackPrompt,
            undefined,
            controller,
            hasTranscript ? streamFieldName : undefined,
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

      if (hasTranscript && typeof data === 'object' && data !== null) {
        const dataRecord = data as Record<string, unknown>;
        const primaryText =
          streamFieldName && typeof dataRecord[streamFieldName] === 'string'
            ? (dataRecord[streamFieldName] as string)
            : cleanedResponse;
        const action =
          typeof dataRecord.action === 'string' ? dataRecord.action : undefined;
        const extractedMemory =
          memoryFieldName && typeof dataRecord[memoryFieldName] === 'string'
            ? (dataRecord[memoryFieldName] as string)
            : undefined;
        Prompt.saveConversationTurn(
          {
            user: String(context?.transcript ?? '').trim(),
            assistant: primaryText,
            assistantJson: cleanedResponse,
            action,
            memorySummary: extractedMemory,
          },
          {
            storageKey,
            summarizerContext: this.body?.summarizerContext,
            language: lang,
          },
        );
      }

      const latencyMs = Date.now() - startTime;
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
