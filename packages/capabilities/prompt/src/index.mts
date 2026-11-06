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
  SYSTEM_INSTRUCTION,
  UNSUPPORTED_SCHEMA_KEYS,
} from './constants.mts';
import {
  abortPayloadSchema,
  availabilityResultSchema,
  bodySchema,
  errorPayloadSchema,
  firstChunkResultSchema,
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
  type Contract,
  type InferPayload,
  type PromptDeltaChunk,
  type StreamMetrics,
} from './types.mts';

type PromptAvailabilityType =
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable';

interface PromptRunOptions {
  responseConstraint?: Record<string, unknown>;
  omitResponseConstraintInput?: boolean;
  signal?: AbortSignal;
}

interface PromptAppendMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface PromptSession {
  append?: (
    messages: PromptAppendMessage[],
    options?: { signal?: AbortSignal },
  ) => Promise<void>;
  prompt: (input: string, options?: PromptRunOptions) => Promise<string>;
  promptStreaming: (
    input: string,
    options?: PromptRunOptions,
  ) => ReadableStream<string>;
  clone: (options?: { signal?: AbortSignal }) => Promise<PromptSession>;
  destroy: () => void;
}

interface PromptMonitor {
  addEventListener: (type: string, listener: (event: Event) => void) => void;
}

interface PromptCreateOptions {
  systemPrompt?: string;
  temperature?: number;
  topK?: number;
  signal?: AbortSignal;
  monitor?: (monitor: PromptMonitor) => void;
}

interface LanguageModelFactory {
  availability?: (options?: Record<string, unknown>) => Promise<string>;
  capabilities?: () => Promise<{ available?: string }>;
  create: (options?: Record<string, unknown>) => Promise<PromptSession>;
}

interface PrepareContext {
  readonly replyTo?: string;
  readonly systemPrompt: string;
  readonly temperature: number;
  readonly constraint?: Record<string, unknown>;
}

const DOWNLOAD_PROGRESS_EVENT = 'downloadprogress';

class PromptRuntime {
  private static readonly DEFAULT_MODALITIES = [
    {
      languages: ['es'],
      type: 'text',
    },
  ];

  private static resolveFactory(): LanguageModelFactory | undefined {
    const scope = globalThis as typeof globalThis & {
      LanguageModel?: LanguageModelFactory;
      ai?: {
        languageModel?: LanguageModelFactory;
      };
    };
    return scope.LanguageModel ?? scope.ai?.languageModel;
  }

  private static buildCreateOptions(
    options?: PromptCreateOptions,
  ): Record<string, unknown> {
    const {
      systemPrompt,
      ...rest
    } = options ?? {};
    return {
      expectedInputs: PromptRuntime.DEFAULT_MODALITIES,
      expectedOutputs: PromptRuntime.DEFAULT_MODALITIES,
      ...rest,
      ...(systemPrompt && {
        initialPrompts: [{ content: systemPrompt, role: 'system' }],
      }),
    };
  }

  public static isSupported(): boolean {
    return Boolean(PromptRuntime.resolveFactory());
  }

  public static async availability(): Promise<PromptAvailabilityType> {
    const factory = PromptRuntime.resolveFactory();
    let status: PromptAvailabilityType = 'unavailable';
    if (factory) {
      try {
        if (typeof factory.availability === 'function') {
          const raw = await factory.availability(
            PromptRuntime.buildCreateOptions(),
          );
          if (
            raw === 'available' ||
            raw === 'downloadable' ||
            raw === 'downloading'
          ) {
            status = raw;
          }
        } else if (typeof factory.capabilities === 'function') {
          const caps = await factory.capabilities();
          if (caps?.available === 'readily') {
            status = 'available';
          } else if (caps?.available === 'after-download') {
            status = 'downloadable';
          }
        }
      } catch {
        status = 'unavailable';
      }
    }
    return status;
  }

  public static async create(
    options?: PromptCreateOptions,
  ): Promise<PromptSession> {
    const factory = PromptRuntime.resolveFactory();
    if (!factory) {
      throw new Error(
        'Prompt API (LanguageModel) is not supported in this browser context.',
      );
    }
    return factory.create(PromptRuntime.buildCreateOptions(options));
  }
}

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
  private static standbyClonePromise?: Promise<PromptSession>;
  private static standbyCloneSystemPrompt?: string;
  private static standbyCloneTemperature?: number;
  private static conversationSession?: PromptSession;
  private static conversationSessionPromise?: Promise<PromptSession>;
  private static conversationSystemPrompt?: string;
  private static conversationTemperature?: number;
  private static conversationTurnCount = 0;
  private static conversationSeededSignature?: string;
  private static availabilityPromise?: Promise<PromptAvailabilityType>;
  private static readonly downloadProgressListeners = new Set<
    (loaded: number, total: number) => void
  >();
  private static prewarmedConstraints = new WeakSet<Record<string, unknown>>();
  private static grammarPrewarmController?: AbortController;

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
          'Prefiltrar deltas intermedios (isLast: false) en la sesión de LanguageModel o ejecutar inferencia estructurada en streaming progresivo al finalizar el turno (isLast: true)',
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
        signal: SignalType.FIRST_CHUNK,
        type: DataType.FIRST_CHUNK_RESULT,
        schema: firstChunkResultSchema,
        description:
          'Métrica de tiempo hasta el primer chunk (TTFT) y primer delta recibido en streaming desde LanguageModel',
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
  private stagedTurnSessionPromise?: Promise<PromptSession>;
  private stagedTurnAbortController?: AbortController;
  private stagedAppendChain: Promise<void> = Promise.resolve();
  private stagedAppendedCount = 0;

  public constructor(id: string = __ID__) {
    super(id);
  }

  private static isOffscreenScope(): boolean {
    return (
      typeof document !== 'undefined' &&
      Boolean(globalThis.location?.pathname?.endsWith('/engine/offscreen.html'))
    );
  }

  private static serializeRequest(payload: Contract): string {
    const {
      context,
      goal,
      intention,
      limits,
      personality,
      purpose,
    } = payload;
    return JSON.stringify({
      ...(intention || limits || goal || personality ? { purpose } : {}),
      ...(personality && {
        personality,
      }),
      ...(intention && {
        intention,
      }),
      ...(goal && {
        goal,
      }),
      ...(limits && {
        limits,
      }),
      ...(context !== undefined ? { context } : { purpose }),
    });
  }

  protected override onInnervated(): void {
    if (!Prompt.isOffscreenScope()) {
      void this.emitAvailability();
    }
  }

  private async emitAvailability(): Promise<void> {
    const supported = PromptRuntime.isSupported();
    const availability = supported
      ? await Prompt.checkAvailability()
      : 'unavailable';
    this.pulse(SignalType.AVAILABILITY, {
      availability,
      percent: availability === 'available' ? 100 : 0,
      supported,
    });
  }

  private static checkAvailability(): Promise<PromptAvailabilityType> {
    let resultPromise: Promise<PromptAvailabilityType>;
    if (Prompt.warmSession) {
      resultPromise = Promise.resolve('available');
    } else if (Prompt.availabilityPromise) {
      resultPromise = Prompt.availabilityPromise;
    } else {
      const pending = PromptRuntime.availability().finally(() => {
        Prompt.availabilityPromise = undefined;
      });
      Prompt.availabilityPromise = pending;
      resultPromise = pending;
    }
    return resultPromise;
  }

  private async handlePrepare(signal: Signal): Promise<void> {
    const context = this.buildPrepareContext(signal);
    if (!PromptRuntime.isSupported()) {
      this.pulseAvailabilityStatus('unavailable', false, context.replyTo);
    } else if (Prompt.isOffscreenScope()) {
      await this.prepareOffscreenSession(context);
    } else {
      await this.prepareSurfaceVerification(context);
    }
  }

  private buildPrepareContext(signal: Signal): PrepareContext {
    const {
      source: replyTo,
      value,
    } = signal;
    const payload = this.extractPayload<{
      outputSchema?: InferPayload['outputSchema'];
      systemInstruction?: string;
    }>(value);
    const systemPrompt =
      payload?.systemInstruction ??
      this.body?.systemInstruction ??
      SYSTEM_INSTRUCTION;
    const temperature = this.body?.imagination ?? DEFAULT_IMAGINATION;
    const constraint = payload?.outputSchema
      ? Prompt.resolveResponseConstraint(payload.outputSchema)
      : undefined;
    return {
      constraint,
      replyTo,
      systemPrompt,
      temperature,
    };
  }

  private async prepareOffscreenSession(
    context: PrepareContext,
  ): Promise<void> {
    try {
      const session = await Prompt.acquireWarmSession(
        context.systemPrompt,
        context.temperature,
      );
      this.pulseAvailabilityStatus('available', true, context.replyTo);
      void Prompt.scheduleBackgroundWarmup(
        session,
        context.systemPrompt,
        context.temperature,
        context.constraint,
      );
    } catch {
      this.pulseAvailabilityStatus('unavailable', true, context.replyTo);
    }
  }

  private async prepareSurfaceVerification(
    context: PrepareContext,
  ): Promise<void> {
    this.emitProgress(0, 100, 'checking', context.replyTo);
    try {
      const availability = await Prompt.checkAvailability();
      const needsDownload =
        availability === 'downloadable' || availability === 'downloading';
      if (needsDownload) {
        await this.downloadModelForSurface(context);
      }
      this.emitProgress(100, 100, 'ready', context.replyTo);
      this.pulseAvailabilityStatus('available', true, context.replyTo);
    } catch {
      this.pulseAvailabilityStatus('unavailable', true, context.replyTo);
    }
  }

  private async downloadModelForSurface(
    context: PrepareContext,
  ): Promise<void> {
    this.emitProgress(0, 100, 'configuring', context.replyTo);
    const session = await Prompt.acquireWarmSession(
      context.systemPrompt,
      context.temperature,
      (loaded, total) => {
        this.emitProgress(loaded, total, 'downloading', context.replyTo);
      },
    );
    this.emitProgress(100, 100, 'configuring', context.replyTo);
    void Prompt.scheduleBackgroundWarmup(
      session,
      context.systemPrompt,
      context.temperature,
      context.constraint,
    );
  }

  private pulseAvailabilityStatus(
    availability: PromptAvailabilityType,
    supported: boolean,
    replyTo?: string,
  ): void {
    this.pulse(
      SignalType.AVAILABILITY,
      {
        availability,
        percent: 100,
        supported,
      },
      replyTo,
    );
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

  private resetStagedTurnSession(): void {
    this.stagedTurnAbortController?.abort();
    this.stagedTurnAbortController = undefined;
    const pendingSession = this.stagedTurnSessionPromise;
    this.stagedTurnSessionPromise = undefined;
    this.stagedAppendChain = Promise.resolve();
    this.stagedAppendedCount = 0;
    if (pendingSession) {
      void pendingSession
        .then((session) => {
          if (session !== Prompt.conversationSession) {
            try {
              session.destroy();
            } catch {
              // Ignore destroy errors
            }
          }
        })
        .catch(() => {
          // Ignore creation errors
        });
    }
  }

  private static discardConversationSession(target?: PromptSession): void {
    const active = target ?? Prompt.conversationSession;
    if (!target || Prompt.conversationSession === target) {
      Prompt.conversationSession = undefined;
      Prompt.conversationSessionPromise = undefined;
      Prompt.conversationTurnCount = 0;
      Prompt.conversationSeededSignature = undefined;
    }
    if (active) {
      try {
        active.destroy();
      } catch {
        // Ignore session destroy errors
      }
    }
  }

  private handleAbort(): void {
    this.abortController?.abort();
    this.abortController = undefined;
    this.resetStagedTurnSession();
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
    } else {
      await this.executeInference(parsed.data, replyTo);
    }
  }

  private onPromptDeltaChunk(
    payload: InferPayload,
    replyTo: string | undefined,
    chunk: PromptDeltaChunk,
  ): void {
    const {
      accumulated = '',
      delta = '',
      isLast = false,
    } = chunk ?? {};
    const rawContext =
      payload.context && typeof payload.context === 'object'
        ? { ...(payload.context as Record<string, unknown>) }
        : {};
    const stepPayload: InferPayload = {
      ...payload,
      accumulated,
      context: {
        ...rawContext,
        ...(accumulated ? { userText: accumulated } : {}),
      },
      delta,
      isLast,
      stream: undefined,
    };

    if (isLast) {
      this.executeStream(stepPayload, replyTo);
    } else {
      this.stageIntermediateDelta(stepPayload);
    }
  }

  private consumeDeltaInputStream(
    payload: InferPayload,
    stream: ReadableStream<PromptDeltaChunk>,
    replyTo?: string,
  ): void {
    const writable = new WritableStream<PromptDeltaChunk>({
      write: (chunk) => this.onPromptDeltaChunk(payload, replyTo, chunk),
    });
    void stream.pipeTo(writable).catch(() => {
      // Ignore stream close or abort
    });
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
    } else if (parsed.data.stream instanceof ReadableStream) {
      this.consumeDeltaInputStream(
        parsed.data,
        parsed.data.stream as ReadableStream<PromptDeltaChunk>,
        replyTo,
      );
    } else if (parsed.data.isLast === false) {
      this.stageIntermediateDelta(parsed.data);
    } else {
      this.executeStream(parsed.data, replyTo);
    }
  }

  private stageIntermediateDelta(payload: InferPayload): void {
    const deltaText = payload.delta?.trim() ?? '';
    const isInitialEnvelopePrefill =
      !this.stagedTurnSessionPromise && !deltaText;
    if (deltaText || isInitialEnvelopePrefill) {
      Prompt.abortGrammarPrewarm();
      if (payload.outputSchema) {
        Prompt.resolveResponseConstraint(payload.outputSchema);
      }
      if (!this.stagedTurnSessionPromise) {
        const controller = new AbortController();
        this.stagedTurnAbortController = controller;
        this.stagedTurnSessionPromise = this.acquireConversationSession(
          payload,
          controller.signal,
        );
        this.stagedAppendChain = Promise.resolve();
        this.stagedAppendedCount = 0;
      }
      const activeSessionPromise = this.stagedTurnSessionPromise;
      const activeSignal = this.stagedTurnAbortController?.signal;
      this.stagedAppendChain = this.stagedAppendChain
        .then(async () => {
          const session = await activeSessionPromise;
          if (activeSignal && !activeSignal.aborted) {
            await this.seedConversationSessionIfNeeded(
              session,
              payload,
              activeSignal,
            );
            if (typeof session.append === 'function') {
              let appendContent = deltaText
                ? JSON.stringify({
                    userTextDelta: deltaText,
                  })
                : '';
              if (this.stagedAppendedCount === 0) {
                const rawContext =
                  payload.context && typeof payload.context === 'object'
                    ? { ...(payload.context as Record<string, unknown>) }
                    : {};
                delete rawContext.userText;
                appendContent = Prompt.serializeRequest({
                  ...payload,
                  context: {
                    ...rawContext,
                    ...(deltaText ? { userTextDelta: deltaText } : {}),
                  },
                });
              }
              if (appendContent) {
                await session.append(
                  [
                    {
                      content: appendContent,
                      role: 'user',
                    },
                  ],
                  { signal: activeSignal },
                );
                this.stagedAppendedCount += 1;
              }
            }
          }
        })
        .catch(() => {
          this.stagedAppendedCount = 0;
        });
    }
  }

  private executeStream(payload: InferPayload, replyTo?: string): void {
    const isRepair = Boolean(payload.streamId);
    if (!isRepair) {
      Prompt.abortGrammarPrewarm();
      this.abortController?.abort();
    }
    const controller = new AbortController();
    if (!isRepair) {
      this.abortController = controller;
    }

    const prewarmedSessionPromise = !isRepair
      ? this.stagedTurnSessionPromise
      : undefined;
    const prewarmedAppendChain = !isRepair
      ? this.stagedAppendChain
      : Promise.resolve();
    const stagedFragments = !isRepair ? this.stagedAppendedCount : 0;
    if (!isRepair) {
      this.stagedTurnSessionPromise = undefined;
      this.stagedTurnAbortController = undefined;
      this.stagedAppendChain = Promise.resolve();
      this.stagedAppendedCount = 0;
    }

    try {
      const stream = this.createPromptStream(
        payload,
        controller.signal,
        replyTo,
        undefined,
        prewarmedSessionPromise,
        prewarmedAppendChain,
        stagedFragments,
      );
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
    replyTo?: string,
    onMetrics?: (metrics: StreamMetrics) => void,
    prewarmedSessionPromise?: Promise<PromptSession>,
    prewarmedAppendChain?: Promise<void>,
    stagedFragments = 0,
  ): ReadableStream<string> {
    const requestStartTime = Prompt.nowMs();
    const closingContext =
      payload.context && typeof payload.context === 'object'
        ? (payload.context as Record<string, unknown>)
        : undefined;
    const closingDelta = payload.delta?.trim() ?? '';
    let fullInput = Prompt.serializeRequest(payload);
    const responseConstraint = Prompt.resolveResponseConstraint(
      payload.outputSchema,
    );
    let session: PromptSession | undefined;
    let reader: ReadableStreamDefaultReader<string> | undefined;
    let accumulated = '';
    let chunkCount = 0;
    let sessionAcquireMs = 0;
    let firstChunkMs = 0;
    let firstChunkEmitted = false;
    let settled = false;

    const releaseBrokenSession = () => {
      if (!settled) {
        settled = true;
        Prompt.discardConversationSession(session);
      }
    };

    const completeTurnOnSession = () => {
      if (!settled) {
        settled = true;
        Prompt.discardConversationSession(session);
      }
    };

    return new ReadableStream<string>({
      start: async (controller) => {
        try {
          const acquireStart = Prompt.nowMs();
          if (prewarmedSessionPromise) {
            await (prewarmedAppendChain ?? Promise.resolve());
            session = await prewarmedSessionPromise;
            if (stagedFragments > 0 && closingContext) {
              const finalUserText =
                (typeof closingContext.userText === 'string'
                  ? closingContext.userText.trim()
                  : '') ||
                (payload.accumulated?.trim() ?? '') ||
                closingDelta;
              fullInput = JSON.stringify({
                ...(closingDelta ? { userTextDelta: closingDelta } : {}),
                userText: finalUserText,
              });
            }
          } else {
            session = await this.acquireConversationSession(payload, signal);
          }
          await this.seedConversationSessionIfNeeded(session, payload, signal);
          sessionAcquireMs = Prompt.roundMs(Prompt.nowMs() - acquireStart);
          const rawStream = this.openSessionStream(
            session,
            fullInput,
            responseConstraint,
            signal,
          );
          reader = rawStream.getReader();
        } catch (error) {
          releaseBrokenSession();
          controller.error(error);
        }
      },
      pull: async (controller) => {
        if (!reader) {
          completeTurnOnSession();
          controller.close();
        } else {
          try {
            let chunkEnqueued = false;
            while (!chunkEnqueued) {
              let chunkTimer: ReturnType<typeof setTimeout> | undefined;
              const { done, value } = await Promise.race([
                reader.read(),
                new Promise<{ done: true; value: undefined }>((resolve) => {
                  chunkTimer = setTimeout(() => {
                    resolve({ done: true, value: undefined });
                  }, 4500);
                }),
              ]);
              if (chunkTimer !== undefined) {
                clearTimeout(chunkTimer);
              }
              if (done) {
                reader.releaseLock();
                completeTurnOnSession();
                const totalDurationMs = Prompt.roundMs(
                  Prompt.nowMs() - requestStartTime,
                );
                const metrics: StreamMetrics = {
                  chunkCount,
                  firstChunkMs,
                  sessionAcquireMs,
                  totalChars: accumulated.length,
                  totalDurationMs,
                };
                onMetrics?.(metrics);
                controller.close();
                chunkEnqueued = true;
              } else {
                const rawChunk = String(value ?? '');
                if (rawChunk) {
                  const isCumulative =
                    accumulated.length > 0 &&
                    rawChunk.length >= accumulated.length &&
                    rawChunk.startsWith(accumulated);
                  const delta = isCumulative
                    ? rawChunk.slice(accumulated.length)
                    : rawChunk;
                  accumulated = isCumulative ? rawChunk : accumulated + rawChunk;
                  if (delta) {
                    chunkCount += 1;
                    if (!firstChunkEmitted) {
                      firstChunkEmitted = true;
                      firstChunkMs = Prompt.roundMs(
                        Prompt.nowMs() - requestStartTime,
                      );
                      this.pulse(
                        SignalType.FIRST_CHUNK,
                        {
                          firstChunk: delta,
                          firstChunkLength: delta.length,
                          firstChunkMs,
                          intention: payload.intention,
                          purpose: payload.purpose,
                          sessionAcquireMs,
                          streamId: payload.streamId,
                        },
                        replyTo,
                      );
                    }
                    controller.enqueue(delta);
                    chunkEnqueued = true;
                  }
                }
              }
            }
          } catch (error) {
            reader.releaseLock();
            releaseBrokenSession();
            controller.error(error);
          }
        }
      },
      cancel: async (reason) => {
        try {
          await reader?.cancel(reason);
        } catch {
          // Ignore cancel errors
        } finally {
          reader?.releaseLock();
          releaseBrokenSession();
        }
      },
    });
  }

  private openSessionStream(
    session: PromptSession,
    input: string,
    constraint: Record<string, unknown> | undefined,
    signal: AbortSignal,
  ): ReadableStream<string> {
    let streamResult: ReadableStream<string>;
    if (!constraint) {
      streamResult = session.promptStreaming(input, {
        signal,
      });
    } else {
      try {
        streamResult = session.promptStreaming(input, {
          omitResponseConstraintInput: true,
          responseConstraint: constraint,
          signal,
        });
      } catch {
        const fallbackPrompt = `${input}\n\nJSON_SCHEMA:\n${JSON.stringify(constraint)}`;
        streamResult = session.promptStreaming(fallbackPrompt, {
          signal,
        });
      }
    }
    return streamResult;
  }

  private async executeInference(
    payload: InferPayload,
    replyTo?: string,
  ): Promise<void> {
    Prompt.abortGrammarPrewarm();
    this.abortController?.abort();
    const controller = new AbortController();
    this.abortController = controller;
    try {
      const { response, metrics } = await this.runPromptSession(
        payload,
        controller.signal,
        replyTo,
      );
      this.processRawResponse(payload, response, replyTo, metrics);
    } catch (error) {
      this.emitError(String(error), payload.context, replyTo);
    }
  }

  private async runPromptSession(
    payload: InferPayload,
    signal: AbortSignal,
    replyTo?: string,
  ): Promise<{ response: string; metrics: StreamMetrics }> {
    const requestStartTime = Prompt.nowMs();
    let capturedMetrics: StreamMetrics | undefined;
    const stream = this.createPromptStream(
      payload,
      signal,
      replyTo,
      (metrics) => {
        capturedMetrics = metrics;
      },
    );
    const reader = stream.getReader();
    let fullResponse = '';
    try {
      let reading = true;
      while (reading) {
        const { done, value } = await reader.read();
        if (done) {
          reading = false;
        } else if (value) {
          fullResponse += value;
        }
      }
    } finally {
      reader.releaseLock();
    }
    const totalDurationMs = Prompt.roundMs(Prompt.nowMs() - requestStartTime);
    const metrics: StreamMetrics = capturedMetrics ?? {
      chunkCount: fullResponse ? 1 : 0,
      firstChunkMs: totalDurationMs,
      sessionAcquireMs: 0,
      totalChars: fullResponse.length,
      totalDurationMs,
    };
    return {
      metrics,
      response: fullResponse,
    };
  }

  private async acquireConversationSession(
    payload: InferPayload,
    signal: AbortSignal,
  ): Promise<PromptSession> {
    const {
      imagination = this.body?.imagination ?? DEFAULT_IMAGINATION,
      systemInstruction = this.body?.systemInstruction ?? SYSTEM_INSTRUCTION,
    } = payload;
    let sessionPromise: Promise<PromptSession>;
    if (
      Prompt.conversationSession &&
      Prompt.conversationSystemPrompt === systemInstruction &&
      Prompt.conversationTemperature === imagination
    ) {
      sessionPromise = Promise.resolve(Prompt.conversationSession);
    } else if (
      Prompt.conversationSessionPromise &&
      Prompt.conversationSystemPrompt === systemInstruction &&
      Prompt.conversationTemperature === imagination
    ) {
      sessionPromise = Prompt.conversationSessionPromise;
    } else {
      Prompt.discardConversationSession();
      Prompt.conversationSystemPrompt = systemInstruction;
      Prompt.conversationTemperature = imagination;
      const pending = this.createSession(payload, signal)
        .then((created) => {
          Prompt.conversationSession = created;
          return created;
        })
        .catch((error) => {
          if (Prompt.conversationSessionPromise === pending) {
            Prompt.conversationSessionPromise = undefined;
          }
          throw error;
        });
      Prompt.conversationSessionPromise = pending;
      sessionPromise = pending;
    }
    return sessionPromise;
  }

  private async seedConversationSessionIfNeeded(
    session: PromptSession,
    payload: InferPayload,
    signal?: AbortSignal,
  ): Promise<void> {
    if (
      Prompt.conversationTurnCount === 0 &&
      typeof session.append === 'function' &&
      payload.context &&
      typeof payload.context === 'object'
    ) {
      const rawSnapshot = (payload.context as Record<string, unknown>)
        .sessionSnapshot as
        | {
            readonly userName?: string;
            readonly requisitos?: readonly unknown[];
            readonly lastIteration?: {
              readonly userText?: string;
              readonly speakText?: string;
            };
          }
        | undefined;
      const seedSpeakText = rawSnapshot?.lastIteration?.speakText?.trim() ?? '';
      if (
        seedSpeakText &&
        Prompt.conversationSeededSignature !== seedSpeakText
      ) {
        Prompt.conversationSeededSignature = seedSpeakText;
        const seedUserText =
          rawSnapshot?.lastIteration?.userText?.trim() ?? '';
        const assistantJson = JSON.stringify({
          speakText: seedSpeakText,
          snapshotUpdated: {
            userName: rawSnapshot?.userName?.trim() ?? '',
            requisitos: Array.isArray(rawSnapshot?.requisitos)
              ? rawSnapshot.requisitos
              : [],
          },
        });
        const seedMessages: PromptAppendMessage[] = [
          ...(seedUserText
            ? [
                {
                  content: seedUserText,
                  role: 'user' as const,
                },
              ]
            : []),
          {
            content: assistantJson,
            role: 'assistant',
          },
        ];
        try {
          await session.append(
            seedMessages,
            signal ? { signal } : undefined,
          );
          Prompt.conversationTurnCount = 1;
        } catch {
          // Non-fatal if session.append is unsupported in current runtime
        }
      }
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
    let sessionResult: PromptSession;
    try {
      const standby = Prompt.consumeStandbyClone(
        systemInstruction,
        imagination,
      );
      if (standby) {
        sessionResult = await standby;
      } else {
        const warm = await Prompt.acquireWarmSession(
          systemInstruction,
          imagination,
        );
        sessionResult = await warm.clone({
          signal,
        });
        Prompt.replenishStandbyClone(warm, systemInstruction, imagination);
      }
    } catch {
      sessionResult = await PromptRuntime.create({
        signal,
        systemPrompt: systemInstruction,
        temperature: imagination,
        topK: DEFAULT_TOP_K,
      });
    }
    return sessionResult;
  }

  private static consumeStandbyClone(
    systemPrompt: string,
    temperature: number,
  ): Promise<PromptSession> | undefined {
    let matchedClone: Promise<PromptSession> | undefined;
    if (
      Prompt.standbyClonePromise &&
      Prompt.standbyCloneSystemPrompt === systemPrompt &&
      Prompt.standbyCloneTemperature === temperature
    ) {
      matchedClone = Prompt.standbyClonePromise;
      Prompt.standbyClonePromise = undefined;
      if (Prompt.warmSession) {
        Prompt.replenishStandbyClone(
          Prompt.warmSession,
          systemPrompt,
          temperature,
        );
      }
    }
    return matchedClone;
  }

  private static replenishStandbyClone(
    warmSession: PromptSession,
    systemPrompt: string,
    temperature: number,
  ): void {
    if (
      !Prompt.standbyClonePromise &&
      Prompt.warmSession === warmSession &&
      Prompt.warmSystemPrompt === systemPrompt &&
      Prompt.warmTemperature === temperature
    ) {
      Prompt.standbyCloneSystemPrompt = systemPrompt;
      Prompt.standbyCloneTemperature = temperature;
      const clonePromise = warmSession.clone().catch((error) => {
        if (Prompt.standbyClonePromise === clonePromise) {
          Prompt.standbyClonePromise = undefined;
        }
        throw error;
      });
      Prompt.standbyClonePromise = clonePromise;
    }
  }

  private static async scheduleBackgroundWarmup(
    session: PromptSession,
    systemPrompt: string,
    temperature: number,
    constraint?: Record<string, unknown>,
  ): Promise<void> {
    Prompt.replenishStandbyClone(session, systemPrompt, temperature);
    if (constraint && !Prompt.prewarmedConstraints.has(constraint)) {
      try {
        const grammarClone = await session.clone();
        await Prompt.prewarmGrammarOnClone(grammarClone, constraint);
      } catch {
        // Ignore background grammar prewarm errors
      }
    }
  }

  private static async acquireWarmSession(
    systemPrompt: string,
    temperature: number,
    onDownloadProgress?: (loaded: number, total: number) => void,
  ): Promise<PromptSession> {
    if (onDownloadProgress) {
      Prompt.downloadProgressListeners.add(onDownloadProgress);
    }
    let warmResult: Promise<PromptSession>;
    if (
      Prompt.warmSession &&
      Prompt.warmSystemPrompt === systemPrompt &&
      Prompt.warmTemperature === temperature
    ) {
      warmResult = Promise.resolve(Prompt.warmSession);
    } else if (
      Prompt.warmSessionPromise &&
      Prompt.warmSystemPrompt === systemPrompt &&
      Prompt.warmTemperature === temperature
    ) {
      warmResult = Prompt.warmSessionPromise;
    } else {
      if (Prompt.warmSession) {
        try {
          Prompt.warmSession.destroy();
        } catch {
          // Ignore destroy errors on stale sessions
        }
        Prompt.warmSession = undefined;
      }
      if (Prompt.standbyClonePromise) {
        const staleStandby = Prompt.standbyClonePromise;
        Prompt.standbyClonePromise = undefined;
        void staleStandby
          .then((cloned) => {
            try {
              cloned.destroy();
            } catch {
              // Ignore destroy errors
            }
          })
          .catch(() => {
            // Ignore clone errors
          });
      }
      Prompt.warmSystemPrompt = systemPrompt;
      Prompt.warmTemperature = temperature;
      const creationPromise = PromptRuntime.create({
        monitor: (monitor) => {
          monitor.addEventListener(
            DOWNLOAD_PROGRESS_EVENT,
            (event: Event) => {
              const progressEvent = event as Event & {
                loaded?: number;
                total?: number;
              };
              const loaded = Number(progressEvent.loaded ?? 0);
              const total = Number(progressEvent.total ?? 1) || 1;
              for (const listener of Prompt.downloadProgressListeners) {
                listener(loaded, total);
              }
            },
          );
        },
        systemPrompt,
        temperature,
        topK: DEFAULT_TOP_K,
      });
      Prompt.warmSessionPromise = creationPromise;
      warmResult = creationPromise
        .then((session) => {
          Prompt.warmSession = session;
          return session;
        })
        .finally(() => {
          Prompt.warmSessionPromise = undefined;
          Prompt.downloadProgressListeners.clear();
        });
    }
    if (onDownloadProgress) {
      warmResult = warmResult.finally(() => {
        Prompt.downloadProgressListeners.delete(onDownloadProgress);
      });
    }
    return warmResult;
  }

  private static abortGrammarPrewarm(): void {
    Prompt.grammarPrewarmController?.abort();
    Prompt.grammarPrewarmController = undefined;
  }

  private static async prewarmGrammarOnClone(
    warmClone: PromptSession,
    constraint: Record<string, unknown>,
  ): Promise<void> {
    Prompt.prewarmedConstraints.add(constraint);
    Prompt.abortGrammarPrewarm();
    const controller = new AbortController();
    Prompt.grammarPrewarmController = controller;
    let reader: ReadableStreamDefaultReader<string> | undefined;
    try {
      const stream = warmClone.promptStreaming('{}', {
        responseConstraint: constraint,
        signal: controller.signal,
      });
      reader = stream.getReader();
      await reader.read();
      controller.abort();
    } catch {
      // Ignore background grammar prewarm abort or constraint errors
    } finally {
      try {
        reader?.releaseLock();
      } catch {
        // Ignore lock release errors
      }
      try {
        warmClone.destroy();
      } catch {
        // Ignore destroy errors
      }
      if (Prompt.grammarPrewarmController === controller) {
        Prompt.grammarPrewarmController = undefined;
      }
    }
  }

  private processRawResponse(
    payload: InferPayload,
    response: string,
    replyTo?: string,
    metrics?: StreamMetrics,
  ): void {
    let parsedJson: unknown;
    try {
      parsedJson = Prompt.parseJsonOutput(response);
    } catch {
      parsedJson = undefined;
    }
    const validated = Prompt.validateOutput(payload.outputSchema, parsedJson);
    if (!validated.ok) {
      this.emitError('Output validation failed', validated.issues, replyTo);
    } else {
      this.pulse(
        SignalType.INFERRED,
        {
          context: payload.context,
          data: validated.data,
          ...(metrics && { metrics }),
          request: payload,
          response,
        },
        replyTo,
      );
    }
  }

  private static nowMs(): number {
    return typeof performance !== 'undefined' &&
      typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  }

  private static roundMs(ms: number): number {
    return Math.max(0, Math.round(ms * 100) / 100);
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
    let validationResult:
      | { ok: true; data: unknown }
      | { ok: false; issues: unknown };
    if (!(outputSchema instanceof z.ZodType)) {
      validationResult = {
        data,
        ok: true,
      };
    } else {
      const result = outputSchema.safeParse(data);
      validationResult = result.success
        ? { data: result.data, ok: true }
        : { issues: result.error.issues, ok: false };
    }
    return validationResult;
  }

  private static resolveResponseConstraint(
    outputSchema?: InferPayload['outputSchema'],
  ): Record<string, unknown> | undefined {
    let constraint: Record<string, unknown> | undefined;
    if (outputSchema instanceof z.ZodType) {
      const cached = Prompt.schemaCache.get(outputSchema);
      if (cached) {
        constraint = cached;
      } else {
        const rawJson = z.toJSONSchema(outputSchema) as Record<string, unknown>;
        const sanitized = Prompt.sanitizeJsonSchema(rawJson) as Record<
          string,
          unknown
        >;
        Prompt.schemaCache.set(outputSchema, sanitized);
        constraint = sanitized;
      }
    } else if (outputSchema) {
      constraint = Prompt.sanitizeJsonSchema(outputSchema) as Record<
        string,
        unknown
      >;
    }
    return constraint;
  }

  private static sanitizeJsonSchema(node: unknown): unknown {
    let sanitized: unknown = node;
    if (Array.isArray(node)) {
      sanitized = node.map((item) => Prompt.sanitizeJsonSchema(item));
    } else if (node && typeof node === 'object') {
      sanitized = Prompt.sanitizeSchemaObject(node as Record<string, unknown>);
    }
    return sanitized;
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
