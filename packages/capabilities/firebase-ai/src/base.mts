import { Capability, onDispositionChanged, type Signal } from '@christian-marino-alvarez/uca-core';
import {
  DEFAULT_FIREBASE_AI_BODY,
  DataType,
  FIREBASE_AI_CAPABILITY_ID,
  FirebaseAiAppCheckMode,
  FirebaseAiStatus,
  SignalType,
} from './constants.mts';
import {
  extractRequestId,
  formatFirebaseAiError,
  isFirebaseCallerAbortError,
} from './helpers.mts';
import {
  abortFirebaseRequests,
  checkFirebaseAvailability,
  consumePendingStream,
  destroyFirebaseRuntime,
  ensureFirebaseInitialized,
  executeFirebaseInfer,
  executeFirebaseStream,
  storePendingStream,
} from './runtime.mts';
import {
  abortPayloadSchema,
  abortedResultSchema,
  availabilityResultSchema,
  checkAvailabilityPayloadSchema,
  configurePayloadSchema,
  destroyPayloadSchema,
  errorResultSchema,
  firebaseAiBodySchema,
  inferPayloadSchema,
  inferredResultSchema,
  readyResultSchema,
  streamPayloadSchema,
  streamedResultSchema,
} from './schema.mts';
import type {
  FirebaseAiBody,
  FirebaseAiCheckAvailabilityPayload,
  FirebaseAiConfigurePayload,
  FirebaseAiInferPayload,
  FirebaseAiStreamPayload,
} from './types.mts';

/**
 * Abstract reactive Capability wrapping Firebase AI Logic (hybrid on-device & cloud),
 * MV3 anonymous Auth (`firebase/auth/web-extension`), and MV3-safe App Check (`CustomProvider` / debug).
 * All non-serializable SDK instances live in a module WeakMap to preserve zero instance fields.
 */
export abstract class BaseFirebaseAi extends Capability<FirebaseAiBody> {
  public static override disposition = {
    reactTo: [
      SignalType.CONFIGURE,
      SignalType.CHECK_AVAILABILITY,
      SignalType.INFER,
      SignalType.STREAM,
      SignalType.ABORT,
      SignalType.DESTROY,
    ],
    aim: {
      description:
        'Execute hybrid on-device and cloud Gemini inference and native tool calling through Firebase AI Logic with MV3-safe anonymous Auth and App Check',
      body: { ...DEFAULT_FIREBASE_AI_BODY },
      schema: firebaseAiBodySchema,
    },
    inputs: [
      {
        signal: SignalType.CONFIGURE,
        type: DataType.CONFIGURE_PAYLOAD,
        schema: configurePayloadSchema,
        handler: BaseFirebaseAi.prototype.handleConfigure,
        description: 'Initialize Firebase App, optional anonymous Auth, MV3-safe App Check, and AI backend',
      },
      {
        signal: SignalType.CHECK_AVAILABILITY,
        type: DataType.CHECK_AVAILABILITY_PAYLOAD,
        schema: checkAvailabilityPayloadSchema,
        handler: BaseFirebaseAi.prototype.handleCheckAvailability,
        description: 'Inspect cloud readiness, connectivity, and browser on-device LanguageModel availability',
      },
      {
        signal: SignalType.INFER,
        type: DataType.INFER_PAYLOAD,
        schema: inferPayloadSchema,
        handler: BaseFirebaseAi.prototype.handleInfer,
        description: 'Execute single-turn Firebase AI inference with optional structured output or native tool declarations',
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_PAYLOAD,
        schema: streamPayloadSchema,
        handler: BaseFirebaseAi.prototype.handleStream,
        description: 'Execute streaming Firebase AI inference emitting a Web ReadableStream<string>',
      },
      {
        signal: SignalType.ABORT,
        type: DataType.ABORT_PAYLOAD,
        schema: abortPayloadSchema,
        handler: BaseFirebaseAi.prototype.handleAbort,
        description: 'Abort one or all active Firebase AI inference or stream requests',
      },
      {
        signal: SignalType.DESTROY,
        type: DataType.DESTROY_PAYLOAD,
        schema: destroyPayloadSchema,
        handler: BaseFirebaseAi.prototype.handleDestroy,
        description: 'Abort active requests and release WeakMap Firebase runtime handles',
      },
    ],
    outputs: [
      {
        signal: SignalType.READY,
        type: DataType.READY_RESULT,
        schema: readyResultSchema,
        description: 'Firebase AI runtime initialized and ready',
      },
      {
        signal: SignalType.AVAILABILITY,
        type: DataType.AVAILABILITY_RESULT,
        schema: availabilityResultSchema,
        description: 'Cloud and on-device hybrid suitability report',
      },
      {
        signal: SignalType.INFERRED,
        type: DataType.INFERRED_RESULT,
        schema: inferredResultSchema,
        description: 'Single-turn generation text, native function calls, and inferenceSource metadata',
      },
      {
        signal: SignalType.STREAMED,
        type: DataType.STREAMED_RESULT,
        schema: streamedResultSchema,
        description: 'Web ReadableStream<string> for incremental response consumption',
      },
      {
        signal: SignalType.ABORTED,
        type: DataType.ABORTED_RESULT,
        schema: abortedResultSchema,
        description: 'Confirmation of aborted Firebase AI requests',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: errorResultSchema,
        description: 'Structured Firebase AI operation error',
      },
    ],
  };

  public constructor(id: string = FIREBASE_AI_CAPABILITY_ID) {
    super(id);
  }

  protected override onDenervated(): void {
    void destroyFirebaseRuntime(this);
  }

  private applyConfigureIfChanged(data: (typeof configurePayloadSchema)['_output']): void {
    const isDuplicateConfigure = Boolean(
      !data.requestId &&
        (this.body?.status === FirebaseAiStatus.CONFIGURING ||
          (this.body?.configured && this.body?.status === FirebaseAiStatus.READY)) &&
        this.body?.backend === data.backend &&
        this.body?.defaultModel === data.defaultModel &&
        this.body?.fastModel === data.fastModel,
    );
    if (!isDuplicateConfigure) {
      this.updateDisposition({
        status: FirebaseAiStatus.CONFIGURING,
        backend: data.backend,
        defaultModel: data.defaultModel,
        fastModel: data.fastModel,
        defaultMode: data.defaultMode,
        language: data.language,
        appCheckMode: data.appCheck?.mode ?? FirebaseAiAppCheckMode.NONE,
      });
      void this.runConfigure(data);
    }
  }

  protected handleConfigure(signal: Signal): void {
    const raw = this.extractPayload<unknown>(signal.value);
    const parsed = configurePayloadSchema.safeParse(raw);

    if (!parsed.success) {
      this.updateDisposition({
        status: FirebaseAiStatus.ERROR,
        lastError: formatFirebaseAiError(parsed.error, SignalType.CONFIGURE, extractRequestId(raw)),
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    } else {
      this.applyConfigureIfChanged(parsed.data);
    }
  }

  protected handleCheckAvailability(signal: Signal): void {
    const raw = this.extractPayload<unknown>(signal.value) ?? {};
    const parsed = checkAvailabilityPayloadSchema.safeParse(raw);

    if (!parsed.success) {
      this.updateDisposition({
        status: FirebaseAiStatus.ERROR,
        lastError: formatFirebaseAiError(
          parsed.error,
          SignalType.CHECK_AVAILABILITY,
          extractRequestId(raw),
        ),
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    } else {
      void this.runCheckAvailability(parsed.data);
    }
  }

  protected handleInfer(signal: Signal): void {
    const raw = this.extractPayload<unknown>(signal.value);
    const parsed = inferPayloadSchema.safeParse(raw);

    if (!parsed.success) {
      this.updateDisposition({
        status: FirebaseAiStatus.ERROR,
        lastError: formatFirebaseAiError(parsed.error, SignalType.INFER, extractRequestId(raw)),
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    } else {
      this.updateDisposition({
        status: FirebaseAiStatus.INFERRING,
      });
      void this.runInfer(parsed.data);
    }
  }

  protected handleStream(signal: Signal): void {
    const raw = this.extractPayload<unknown>(signal.value);
    const parsed = streamPayloadSchema.safeParse(raw);

    if (!parsed.success) {
      this.updateDisposition({
        status: FirebaseAiStatus.ERROR,
        lastError: formatFirebaseAiError(parsed.error, SignalType.STREAM, extractRequestId(raw)),
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    } else {
      this.updateDisposition({
        status: FirebaseAiStatus.STREAMING,
      });
      void this.runStream(parsed.data);
    }
  }

  protected handleAbort(signal: Signal): void {
    const raw = this.extractPayload<unknown>(signal.value) ?? {};
    const parsed = abortPayloadSchema.safeParse(raw);

    if (!parsed.success) {
      this.updateDisposition({
        status: FirebaseAiStatus.ERROR,
        lastError: formatFirebaseAiError(parsed.error, SignalType.ABORT),
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    } else {
      const abortedRequestIds = abortFirebaseRequests(this, parsed.data.requestId);
      this.updateDisposition({
        status: this.body?.configured ? FirebaseAiStatus.READY : FirebaseAiStatus.UNCONFIGURED,
        lastAborted: {
          abortedRequestIds,
          ...(parsed.data.requestId ? { requestId: parsed.data.requestId } : {}),
          ...(parsed.data.reason ? { reason: parsed.data.reason } : {}),
          timestamp: Date.now(),
        },
        abortedEventId: (this.body?.abortedEventId ?? 0) + 1,
      });
    }
  }

  protected handleDestroy(_signal: Signal): void {
    void this.runDestroy();
  }

  private async runConfigure(payload: FirebaseAiConfigurePayload): Promise<void> {
    try {
      const ready = await ensureFirebaseInitialized(this, payload);
      this.updateDisposition({
        status: FirebaseAiStatus.READY,
        configured: true,
        online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
        uid: ready.uid,
        lastReady: ready,
        lastError: null,
        readyEventId: (this.body?.readyEventId ?? 0) + 1,
      });
    } catch (error) {
      this.updateDisposition({
        status: FirebaseAiStatus.ERROR,
        configured: false,
        lastError: formatFirebaseAiError(error, SignalType.CONFIGURE, payload.requestId),
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    }
  }

  private async runCheckAvailability(payload: FirebaseAiCheckAvailabilityPayload): Promise<void> {
    try {
      const availability = await checkFirebaseAvailability(this, payload);
      this.updateDisposition({
        online: availability.online,
        availabilityResult: availability,
        availabilityEventId: (this.body?.availabilityEventId ?? 0) + 1,
      });
    } catch (error) {
      this.updateDisposition({
        status: FirebaseAiStatus.ERROR,
        lastError: formatFirebaseAiError(error, SignalType.CHECK_AVAILABILITY, payload.requestId),
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    }
  }

  private async runInfer(payload: FirebaseAiInferPayload): Promise<void> {
    try {
      const inferred = await executeFirebaseInfer(this, payload);
      this.updateDisposition({
        status: FirebaseAiStatus.READY,
        lastInferred: inferred,
        lastError: null,
        inferredEventId: (this.body?.inferredEventId ?? 0) + 1,
      });
    } catch (error) {
      if (isFirebaseCallerAbortError(error)) {
        console.info(
          `[FirebaseAi] ⏹️ infer cancelado intencionalmente (model=${payload.model ?? this.body?.defaultModel ?? 'default'}).`,
        );
        this.updateDisposition({
          status: this.body?.configured ? FirebaseAiStatus.READY : FirebaseAiStatus.UNCONFIGURED,
        });
      } else {
        const formatted = formatFirebaseAiError(error, SignalType.INFER, payload.requestId);
        console.error(
          `[FirebaseAi] ❌ infer error (model=${payload.model ?? this.body?.defaultModel ?? 'default'} | thinking=${payload.thinkingLevel ?? 'default'}): ${formatted.code ? `[${formatted.code}] ` : ''}${formatted.message}`,
        );
        this.updateDisposition({
          status: this.body?.configured ? FirebaseAiStatus.READY : FirebaseAiStatus.ERROR,
          lastError: formatted,
          errorEventId: (this.body?.errorEventId ?? 0) + 1,
        });
      }
    }
  }

  private async runStream(payload: FirebaseAiStreamPayload): Promise<void> {
    try {
      const started = await executeFirebaseStream(
        this,
        payload,
        () => {
          this.updateDisposition({
            status: this.body?.configured ? FirebaseAiStatus.READY : FirebaseAiStatus.UNCONFIGURED,
          });
        },
        (streamError) => {
          if (isFirebaseCallerAbortError(streamError)) {
            this.updateDisposition({
              status: this.body?.configured ? FirebaseAiStatus.READY : FirebaseAiStatus.UNCONFIGURED,
            });
          } else {
            const formatted = formatFirebaseAiError(streamError, SignalType.STREAM, payload.requestId);
            console.error(
              `[FirebaseAi] ❌ stream error (model=${payload.model ?? this.body?.defaultModel ?? 'default'} | thinking=${payload.thinkingLevel ?? 'default'}): ${formatted.code ? `[${formatted.code}] ` : ''}${formatted.message}`,
            );
            this.updateDisposition({
              status: this.body?.configured ? FirebaseAiStatus.READY : FirebaseAiStatus.ERROR,
              lastError: formatted,
              errorEventId: (this.body?.errorEventId ?? 0) + 1,
            });
          }
        },
      );

      storePendingStream(this, started.streamId, started.stream);

      this.updateDisposition({
        lastStreamed: {
          streamId: started.streamId,
          model: started.model,
          mode: started.mode,
          ...(started.requestId ? { requestId: started.requestId } : {}),
          timestamp: Date.now(),
        },
        lastError: null,
        streamedEventId: (this.body?.streamedEventId ?? 0) + 1,
      });
    } catch (error) {
      if (isFirebaseCallerAbortError(error)) {
        console.info(
          `[FirebaseAi] ⏹️ stream cancelado intencionalmente (model=${payload.model ?? this.body?.defaultModel ?? 'default'}).`,
        );
        this.updateDisposition({
          status: this.body?.configured ? FirebaseAiStatus.READY : FirebaseAiStatus.UNCONFIGURED,
        });
      } else {
        const formatted = formatFirebaseAiError(error, SignalType.STREAM, payload.requestId);
        console.error(
          `[FirebaseAi] ❌ stream start error (model=${payload.model ?? this.body?.defaultModel ?? 'default'} | thinking=${payload.thinkingLevel ?? 'default'}): ${formatted.code ? `[${formatted.code}] ` : ''}${formatted.message}`,
        );
        this.updateDisposition({
          status: this.body?.configured ? FirebaseAiStatus.READY : FirebaseAiStatus.ERROR,
          lastError: formatted,
          errorEventId: (this.body?.errorEventId ?? 0) + 1,
        });
      }
    }
  }

  private async runDestroy(): Promise<void> {
    await destroyFirebaseRuntime(this);
    this.updateDisposition({
      ...DEFAULT_FIREBASE_AI_BODY,
      online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
    });
  }

  @onDispositionChanged('readyEventId')
  protected onReadyEventChanged(): void {
    const ready = this.body?.lastReady;
    if (ready) {
      this.pulse(SignalType.READY, ready);
    }
  }

  @onDispositionChanged('availabilityEventId')
  protected onAvailabilityEventChanged(): void {
    const availability = this.body?.availabilityResult;
    if (availability) {
      this.pulse(SignalType.AVAILABILITY, availability);
    }
  }

  @onDispositionChanged('inferredEventId')
  protected onInferredEventChanged(): void {
    const inferred = this.body?.lastInferred;
    if (inferred) {
      this.pulse(SignalType.INFERRED, inferred);
    }
  }

  @onDispositionChanged('streamedEventId')
  protected onStreamedEventChanged(): void {
    const meta = this.body?.lastStreamed;
    const stream = meta ? consumePendingStream(this, meta.streamId) : undefined;
    if (meta && stream) {
      this.pulse(SignalType.STREAMED, {
        ...meta,
        stream,
      });
    }
  }

  @onDispositionChanged('abortedEventId')
  protected onAbortedEventChanged(): void {
    const aborted = this.body?.lastAborted;
    if (aborted) {
      this.pulse(SignalType.ABORTED, aborted);
    }
  }

  @onDispositionChanged('errorEventId')
  protected onErrorEventChanged(): void {
    const error = this.body?.lastError;
    if (error) {
      this.pulse(SignalType.ERROR, error);
    }
  }
}
