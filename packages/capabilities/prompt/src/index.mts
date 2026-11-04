import {
  Prompt as PromptDriver,
  PromptEvent,
  type PromptSession,
} from '@extensio/driver-prompt';
import {
  Capability,
  type Disposition,
  type Signal,
} from '@extensio/uca/core';
import { z } from 'zod';
import {
  __ID__,
  AIM,
  DEFAULT_IMAGINATION,
  DEFAULT_LANGUAGE,
  DEFAULT_TOP_K,
  serializeRequest,
  SYSTEM_INSTRUCTION,
  UNSUPPORTED_SCHEMA_KEYS,
} from './constants.mts';
import {
  abortPayloadSchema,
  availabilityResultSchema,
  bodySchema,
  errorPayloadSchema,
  inferPayloadSchema,
  inferResultSchema,
  preparePayloadSchema,
  progressResultSchema,
  streamResultSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type InferPayload,
} from './types.mts';

export class Prompt extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  private static readonly schemaCache = new WeakMap<
    z.ZodType,
    Record<string, unknown>
  >();

  private static warmSession?: PromptSession;
  private static warmSystemPrompt?: string;
  private static warmTemperature?: number;
  private static warmSessionPromise?: Promise<PromptSession>;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: Prompt.AIM,
      body: {
        imagination: DEFAULT_IMAGINATION,
        language: DEFAULT_LANGUAGE,
        systemInstruction: SYSTEM_INSTRUCTION,
      },
    },
    reactTo: [
      SignalType.PREPARE,
      SignalType.INFER,
      SignalType.STREAM,
      SignalType.ABORT,
    ],
    inputs: [
      {
        signal: SignalType.PREPARE,
        type: DataType.PREPARE_PAYLOAD,
        schema: preparePayloadSchema,
        description:
          'Verificar la disponibilidad del modelo local LanguageModel, iniciar su descarga/preparación y emitir el progreso (0..100%)',
        handler: Prompt.prototype.handlePrepare,
      },
      {
        signal: SignalType.INFER,
        type: DataType.INFER_PAYLOAD,
        schema: inferPayloadSchema,
        description:
          'Ejecutar inferencia estructurada local con Chrome Built-in AI (Prompt API)',
        handler: Prompt.prototype.handleInfer,
      },
      {
        signal: SignalType.STREAM,
        type: DataType.INFER_PAYLOAD,
        schema: inferPayloadSchema,
        description:
          'Ejecutar inferencia estructurada en streaming progresivo con Chrome Built-in AI (Prompt API)',
        handler: Prompt.prototype.handleStream,
      },
      {
        signal: SignalType.ABORT,
        type: DataType.ABORT_PAYLOAD,
        schema: abortPayloadSchema,
        description: 'Abortar la petición de inferencia activa',
        handler: Prompt.prototype.handleAbort,
      },
    ],
    outputs: [
      {
        signal: SignalType.PROGRESS,
        type: DataType.PROGRESS_RESULT,
        schema: progressResultSchema,
        description:
          'Progreso porcentual (0..100%) de descarga y preparación del modelo local LanguageModel',
      },
      {
        signal: SignalType.INFERRED,
        type: DataType.INFER_RESULT,
        schema: inferResultSchema,
        description:
          'Resultado de inferencia validado frente al esquema de salida',
      },
      {
        signal: SignalType.STREAMED,
        type: DataType.STREAM_RESULT,
        schema: streamResultSchema,
        description:
          'ReadableStream<string> de deltas JSON emitidos por la Prompt API en tiempo real',
      },
      {
        signal: SignalType.AVAILABILITY,
        type: DataType.AVAILABILITY_RESULT,
        schema: availabilityResultSchema,
        description:
          'Estado de disponibilidad del modelo local LanguageModel en el navegador',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR,
        schema: errorPayloadSchema,
        description:
          'Error de disponibilidad, ejecución o validación de esquema en Prompt API',
      },
    ],
  };

  private abortController?: AbortController;

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    void this.emitAvailability();
  }

  private async emitAvailability(): Promise<void> {
    const supported = PromptDriver.isSupported();
    const availability = supported
      ? await PromptDriver.availability()
      : 'unavailable';
    this.pulse(SignalType.AVAILABILITY, {
      availability,
      percent: availability === 'available' ? 100 : 0,
      supported,
    });
  }

  private async handlePrepare(signal: Signal): Promise<void> {
    const {
      source: replyTo,
      value,
    } = signal;
    const payload = this.extractPayload<{ systemInstruction?: string }>(value);
    const systemPrompt =
      payload?.systemInstruction ??
      this.body?.systemInstruction ??
      SYSTEM_INSTRUCTION;
    const temperature = this.body?.imagination ?? DEFAULT_IMAGINATION;
    const supported = PromptDriver.isSupported();
    if (!supported) {
      this.emitProgress(100, 100, 'ready', replyTo);
      this.pulse(
        SignalType.AVAILABILITY,
        {
          availability: 'unavailable',
          percent: 100,
          supported: false,
        },
        replyTo,
      );
      return;
    }
    this.emitProgress(0, 100, 'checking', replyTo);
    try {
      const availability = await PromptDriver.availability();
      const needsDownload =
        availability === 'downloadable' || availability === 'downloading';
      let receivedDownloadProgress = false;
      if (!needsDownload) {
        this.emitProgress(100, 100, 'configuring', replyTo);
      }
      const session = await Prompt.acquireWarmSession(
        systemPrompt,
        temperature,
        (loaded, total) => {
          receivedDownloadProgress = true;
          this.emitProgress(loaded, total, 'downloading', replyTo);
        },
      );
      if (receivedDownloadProgress) {
        this.emitProgress(100, 100, 'configuring', replyTo);
      }
      const probeClone = await session.clone();
      probeClone.destroy();
      this.emitProgress(100, 100, 'ready', replyTo);
      this.pulse(
        SignalType.AVAILABILITY,
        {
          availability: 'available',
          percent: 100,
          supported: true,
        },
        replyTo,
      );
    } catch {
      this.emitProgress(100, 100, 'ready', replyTo);
      this.pulse(
        SignalType.AVAILABILITY,
        {
          availability: 'unavailable',
          percent: 100,
          supported: true,
        },
        replyTo,
      );
    }
  }

  private emitProgress(
    loaded: number,
    total: number,
    stage: 'checking' | 'downloading' | 'configuring' | 'ready',
    replyTo?: string,
  ): void {
    const safeTotal = total > 0 ? total : 100;
    const ratio =
      loaded <= 1 && safeTotal === 1
        ? loaded
        : loaded / safeTotal;
    const percent = Math.min(
      100,
      Math.max(0, Math.round(ratio * 100)),
    );
    this.pulse(
      SignalType.PROGRESS,
      {
        loaded: Math.max(0, loaded),
        percent,
        stage,
        total: safeTotal,
      },
      replyTo,
    );
  }

  private handleAbort(): void {
    this.abortController?.abort();
    this.abortController = undefined;
  }

  private async handleInfer(signal: Signal): Promise<void> {
    const {
      source: replyTo,
      value,
    } = signal;
    const rawPayload = this.extractPayload<InferPayload>(value);
    const parsed = inferPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      this.emitError('Invalid infer payload', parsed.error.issues, replyTo);
      return;
    }
    await this.executeInference(parsed.data, replyTo);
  }

  private handleStream(signal: Signal): void {
    const {
      source: replyTo,
      value,
    } = signal;
    const rawPayload = this.extractPayload<InferPayload>(value);
    const parsed = inferPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      this.emitError('Invalid stream payload', parsed.error.issues, replyTo);
      return;
    }
    this.executeStream(parsed.data, replyTo);
  }

  private executeStream(payload: InferPayload, replyTo?: string): void {
    const isRepair = Boolean(payload.streamId);
    if (!isRepair) {
      this.abortController?.abort();
    }
    const controller = new AbortController();
    if (!isRepair) {
      this.abortController = controller;
    }
    try {
      const stream = this.createPromptStream(payload, controller.signal);
      this.pulse(
        SignalType.STREAMED,
        {
          context: payload.context,
          request: payload,
          stream,
          streamId: payload.streamId,
        },
        replyTo,
      );
    } catch (error) {
      this.emitError(String(error), payload.context, replyTo);
    }
  }

  private createPromptStream(
    payload: InferPayload,
    signal: AbortSignal,
  ): ReadableStream<string> {
    const {
      imagination = this.body?.imagination ?? DEFAULT_IMAGINATION,
      outputSchema,
      systemInstruction = this.body?.systemInstruction ?? SYSTEM_INSTRUCTION,
    } = payload;
    const input = serializeRequest(payload);
    const responseConstraint = Prompt.resolveResponseConstraint(outputSchema);
    return PromptDriver.promptStreaming(input, {
      monitor: (monitor) => {
        monitor.addEventListener(
          PromptEvent.DownloadProgress,
          (event: Event) => {
            const progressEvent = event as Event & {
              loaded?: number;
              total?: number;
            };
            const loaded = Number(progressEvent.loaded ?? 0);
            const total = Number(progressEvent.total ?? 1) || 1;
            const ratio = loaded <= 1 && total === 1 ? loaded : loaded / total;
            const percent = Math.min(
              98,
              Math.max(10, Math.round(ratio * 100)),
            );
            this.emitProgress(percent, 100, 'downloading');
          },
        );
      },
      responseConstraint,
      signal,
      systemPrompt: systemInstruction,
      temperature: imagination,
      topK: DEFAULT_TOP_K,
    });
  }

  private async executeInference(
    payload: InferPayload,
    replyTo?: string,
  ): Promise<void> {
    this.abortController?.abort();
    const controller = new AbortController();
    this.abortController = controller;
    try {
      const response = await this.runPromptSession(payload, controller.signal);
      this.processRawResponse(payload, response, replyTo);
    } catch (error) {
      this.emitError(String(error), payload.context, replyTo);
    }
  }

  private async runPromptSession(
    payload: InferPayload,
    signal: AbortSignal,
  ): Promise<string> {
    const session = await this.createSession(payload, signal);
    const input = serializeRequest(payload);
    const constraint = Prompt.resolveResponseConstraint(payload.outputSchema);
    try {
      return await this.promptWithFallback(session, input, constraint, signal);
    } finally {
      session.destroy();
    }
  }

  private async createSession(
    payload: InferPayload,
    signal: AbortSignal,
  ): Promise<PromptSession> {
    const {
      imagination = this.body?.imagination ?? DEFAULT_IMAGINATION,
      systemInstruction = this.body?.systemInstruction ?? SYSTEM_INSTRUCTION,
    } = payload;
    try {
      const warm = await Prompt.acquireWarmSession(
        systemInstruction,
        imagination,
      );
      return await warm.clone({
        signal,
      });
    } catch {
      return PromptDriver.create({
        signal,
        systemPrompt: systemInstruction,
        temperature: imagination,
        topK: DEFAULT_TOP_K,
      });
    }
  }

  private static async acquireWarmSession(
    systemPrompt: string,
    temperature: number,
    onDownloadProgress?: (loaded: number, total: number) => void,
  ): Promise<PromptSession> {
    if (
      Prompt.warmSession &&
      Prompt.warmSystemPrompt === systemPrompt &&
      Prompt.warmTemperature === temperature
    ) {
      return Prompt.warmSession;
    }
    if (
      Prompt.warmSessionPromise &&
      Prompt.warmSystemPrompt === systemPrompt &&
      Prompt.warmTemperature === temperature
    ) {
      return Prompt.warmSessionPromise;
    }
    if (Prompt.warmSession) {
      try {
        Prompt.warmSession.destroy();
      } catch {
        // Ignore destroy errors on stale sessions
      }
      Prompt.warmSession = undefined;
    }
    Prompt.warmSystemPrompt = systemPrompt;
    Prompt.warmTemperature = temperature;
    const creationPromise = PromptDriver.create({
      monitor: (monitor) => {
        monitor.addEventListener(
          PromptEvent.DownloadProgress,
          (event: Event) => {
            const progressEvent = event as Event & {
              loaded?: number;
              total?: number;
            };
            const loaded = Number(progressEvent.loaded ?? 0);
            const total = Number(progressEvent.total ?? 1) || 1;
            onDownloadProgress?.(loaded, total);
          },
        );
      },
      systemPrompt,
      temperature,
      topK: DEFAULT_TOP_K,
    });
    Prompt.warmSessionPromise = creationPromise;
    try {
      const session = await creationPromise;
      Prompt.warmSession = session;
      return session;
    } finally {
      Prompt.warmSessionPromise = undefined;
    }
  }

  private async promptWithFallback(
    session: PromptSession,
    input: string,
    constraint: Record<string, unknown> | undefined,
    signal: AbortSignal,
  ): Promise<string> {
    if (!constraint) {
      return session.prompt(input, {
        signal,
      });
    }
    try {
      return await session.prompt(input, {
        responseConstraint: constraint,
        signal,
      });
    } catch {
      const fallbackPrompt = `${input}\n\nJSON_SCHEMA:\n${JSON.stringify(constraint)}`;
      return session.prompt(fallbackPrompt, {
        signal,
      });
    }
  }

  private processRawResponse(
    payload: InferPayload,
    response: string,
    replyTo?: string,
  ): void {
    const parsedJson = Prompt.parseJsonOutput(response);
    const validated = Prompt.validateOutput(payload.outputSchema, parsedJson);
    if (!validated.ok) {
      this.emitError('Output validation failed', validated.issues, replyTo);
      return;
    }
    this.pulse(
      SignalType.INFERRED,
      {
        context: payload.context,
        data: validated.data,
        request: payload,
        response,
      },
      replyTo,
    );
  }

  private emitError(
    error: string,
    context?: unknown,
    replyTo?: string,
  ): void {
    this.pulse(
      SignalType.ERROR,
      {
        context,
        error,
      },
      replyTo,
    );
  }

  private static parseJsonOutput(raw: string): unknown {
    const trimmed = raw.trim();
    const cleaned = trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    return JSON.parse(cleaned);
  }

  private static validateOutput(
    outputSchema: InferPayload['outputSchema'],
    data: unknown,
  ): { ok: true; data: unknown } | { ok: false; issues: unknown } {
    if (!(outputSchema instanceof z.ZodType)) {
      return {
        data,
        ok: true,
      };
    }
    const result = outputSchema.safeParse(data);
    return result.success
      ? { data: result.data, ok: true }
      : { issues: result.error.issues, ok: false };
  }

  private static resolveResponseConstraint(
    outputSchema?: InferPayload['outputSchema'],
  ): Record<string, unknown> | undefined {
    if (!outputSchema) {
      return undefined;
    }
    if (outputSchema instanceof z.ZodType) {
      const cached = Prompt.schemaCache.get(outputSchema);
      if (cached) {
        return cached;
      }
      const rawJson = z.toJSONSchema(outputSchema) as Record<string, unknown>;
      const sanitized = Prompt.sanitizeJsonSchema(rawJson) as Record<string, unknown>;
      Prompt.schemaCache.set(outputSchema, sanitized);
      return sanitized;
    }
    return Prompt.sanitizeJsonSchema(outputSchema) as Record<string, unknown>;
  }

  private static sanitizeJsonSchema(node: unknown): unknown {
    if (Array.isArray(node)) {
      return node.map((item) => Prompt.sanitizeJsonSchema(item));
    }
    if (!node || typeof node !== 'object') {
      return node;
    }
    return Prompt.sanitizeSchemaObject(node as Record<string, unknown>);
  }

  private static sanitizeSchemaObject(
    source: Record<string, unknown>,
  ): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(source)) {
      if (!UNSUPPORTED_SCHEMA_KEYS.has(key)) {
        result[key] = Prompt.sanitizeJsonSchema(value);
      }
    }
    if (result.type === 'object' && !result.properties) {
      result.properties = {};
    }
    return result;
  }
}
