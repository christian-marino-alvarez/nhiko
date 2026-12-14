import { Capability, onDispositionPresent, type Signal } from '@christian-marino-alvarez/uca-core';
import {
  DEFAULT_FIREBASE_AI_BODY,
  DataType,
  FIREBASE_AI_CAPABILITY_ID,
  FirebaseAiAppCheckMode,
  FirebaseAiInferenceMode,
  FirebaseAiInferenceSource,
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
  syncFirebaseIsolatedBridge,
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
  firebaseAiUsageResultSchema,
  inferPayloadSchema,
  inferredResultSchema,
  readyResultSchema,
  streamPayloadSchema,
  streamedResultSchema,
} from './schema.mts';
import type {
  FirebaseAiAbortedResult,
  FirebaseAiAvailabilityResult,
  FirebaseAiBody,
  FirebaseAiCheckAvailabilityPayload,
  FirebaseAiConfigurePayload,
  FirebaseAiErrorResult,
  FirebaseAiInferPayload,
  FirebaseAiInferredResult,
  FirebaseAiReadyResult,
  FirebaseAiStreamPayload,
  FirebaseAiStreamedMetadata,
  FirebaseAiUsageResult,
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
        signal: SignalType.USAGE,
        type: DataType.USAGE_RESULT,
        schema: firebaseAiUsageResultSchema,
        description: 'Completed stream inference usage metadata, inference source, and latency telemetry',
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

  protected handleConfigure(signal: Signal): void {
    const raw = this.extractPayload<unknown>(signal.value);
    const parsed = configurePayloadSchema.safeParse(raw);

    if (!parsed.success) {
      const requestId = extractRequestId(raw);
      const pendingError = formatFirebaseAiError(parsed.error, SignalType.CONFIGURE, requestId);
      const cleared = this.buildClearedOutputSlotsPatch();
      const patch: Partial<FirebaseAiBody> = {
        ...cleared,
        status: FirebaseAiStatus.ERROR,
        pendingError,
      };
      this.updateDisposition(patch);
    } else {
      this.applyConfigureIfChanged(parsed.data);
    }
  }

  protected handleCheckAvailability(signal: Signal): void {
    const raw = this.extractPayload<unknown>(signal.value) ?? {};
    const parsed = checkAvailabilityPayloadSchema.safeParse(raw);

    if (!parsed.success) {
      const requestId = extractRequestId(raw);
      const pendingError = formatFirebaseAiError(
        parsed.error,
        SignalType.CHECK_AVAILABILITY,
        requestId,
      );
      const cleared = this.buildClearedOutputSlotsPatch();
      const patch: Partial<FirebaseAiBody> = {
        ...cleared,
        status: FirebaseAiStatus.ERROR,
        pendingError,
      };
      this.updateDisposition(patch);
    } else {
      void this.runCheckAvailability(parsed.data);
    }
  }

  protected handleInfer(signal: Signal): void {
    const raw = this.extractPayload<unknown>(signal.value);
    const parsed = inferPayloadSchema.safeParse(raw);
    const cleared = this.buildClearedOutputSlotsPatch();
    let patch: Partial<FirebaseAiBody>;

    if (!parsed.success) {
      const requestId = extractRequestId(raw);
      const pendingError = formatFirebaseAiError(parsed.error, SignalType.INFER, requestId);
      patch = {
        ...cleared,
        status: FirebaseAiStatus.ERROR,
        pendingError,
      };
    } else {
      patch = {
        ...cleared,
        status: FirebaseAiStatus.INFERRING,
      };
    }

    this.updateDisposition(patch);
    if (parsed.success) {
      void this.runInfer(parsed.data);
    }
  }

  protected handleStream(signal: Signal): void {
    const raw = this.extractPayload<unknown>(signal.value);
    const parsed = streamPayloadSchema.safeParse(raw);
    const cleared = this.buildClearedOutputSlotsPatch();
    let patch: Partial<FirebaseAiBody>;

    if (!parsed.success) {
      const requestId = extractRequestId(raw);
      const pendingError = formatFirebaseAiError(parsed.error, SignalType.STREAM, requestId);
      patch = {
        ...cleared,
        status: FirebaseAiStatus.ERROR,
        pendingError,
      };
    } else {
      patch = {
        ...cleared,
        status: FirebaseAiStatus.STREAMING,
      };
    }

    this.updateDisposition(patch);
    if (parsed.success) {
      void this.runStream(parsed.data);
    }
  }

  protected handleAbort(signal: Signal): void {
    const raw = this.extractPayload<unknown>(signal.value) ?? {};
    const parsed = abortPayloadSchema.safeParse(raw);
    const cleared = this.buildClearedOutputSlotsPatch();
    let patch: Partial<FirebaseAiBody>;

    if (!parsed.success) {
      const pendingError = formatFirebaseAiError(parsed.error, SignalType.ABORT);
      patch = {
        ...cleared,
        status: FirebaseAiStatus.ERROR,
        pendingError,
      };
    } else {
      const abortedRequestIds = abortFirebaseRequests(this, parsed.data.requestId);
      const status = this.body?.configured ? FirebaseAiStatus.READY : FirebaseAiStatus.UNCONFIGURED;
      patch = {
        ...cleared,
        status,
        pendingAborted: {
          abortedRequestIds,
          ...(parsed.data.requestId ? { requestId: parsed.data.requestId } : {}),
          ...(parsed.data.reason ? { reason: parsed.data.reason } : {}),
          timestamp: Date.now(),
        },
      };
    }

    this.updateDisposition(patch);
  }

  protected handleDestroy(_signal: Signal): void {
    void this.runDestroy();
  }

  private buildClearedOutputSlotsPatch(): Partial<FirebaseAiBody> {
    return {
      pendingAvailability: null,
      pendingReady: null,
      pendingInferred: null,
      pendingStreamed: null,
      pendingUsage: null,
      pendingAborted: null,
      pendingError: null,
    };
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
      const cleared = this.buildClearedOutputSlotsPatch();
      const patch: Partial<FirebaseAiBody> = {
        ...cleared,
        status: FirebaseAiStatus.CONFIGURING,
        backend: data.backend,
        defaultModel: data.defaultModel,
        fastModel: data.fastModel,
        defaultMode: data.defaultMode,
        language: data.language,
        appCheckMode: data.appCheck?.mode ?? FirebaseAiAppCheckMode.NONE,
      };
      this.updateDisposition(patch);
      void this.runConfigure(data);
    } else {
      syncFirebaseIsolatedBridge(this, data.isolatedBridge);
    }
  }

  private async runConfigure(payload: FirebaseAiConfigurePayload): Promise<void> {
    const cleared = this.buildClearedOutputSlotsPatch();
    let patch: Partial<FirebaseAiBody>;

    try {
      const ready = await ensureFirebaseInitialized(this, payload);
      const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
      patch = {
        ...cleared,
        status: FirebaseAiStatus.READY,
        configured: true,
        online,
        uid: ready.uid,
        pendingReady: ready,
      };
    } catch (error) {
      const pendingError = formatFirebaseAiError(error, SignalType.CONFIGURE, payload.requestId);
      patch = {
        ...cleared,
        status: FirebaseAiStatus.ERROR,
        configured: false,
        pendingError,
      };
    }

    this.updateDisposition(patch);
  }

  private async runCheckAvailability(payload: FirebaseAiCheckAvailabilityPayload): Promise<void> {
    const cleared = this.buildClearedOutputSlotsPatch();
    let patch: Partial<FirebaseAiBody>;

    try {
      const availability = await checkFirebaseAvailability(this, payload);
      patch = {
        ...cleared,
        online: availability.online,
        pendingAvailability: availability,
      };
    } catch (error) {
      const pendingError = formatFirebaseAiError(
        error,
        SignalType.CHECK_AVAILABILITY,
        payload.requestId,
      );
      patch = {
        ...cleared,
        status: FirebaseAiStatus.ERROR,
        pendingError,
      };
    }

    this.updateDisposition(patch);
  }

  private async runInfer(payload: FirebaseAiInferPayload): Promise<void> {
    const cleared = this.buildClearedOutputSlotsPatch();
    let patch: Partial<FirebaseAiBody>;

    try {
      const inferred = await executeFirebaseInfer(this, payload);
      patch = {
        ...cleared,
        status: FirebaseAiStatus.READY,
        pendingInferred: inferred,
      };
    } catch (error) {
      if (isFirebaseCallerAbortError(error)) {
        const status = this.body?.configured ? FirebaseAiStatus.READY : FirebaseAiStatus.UNCONFIGURED;
        patch = {
          ...cleared,
          status,
        };
      } else {
        const pendingError = formatFirebaseAiError(error, SignalType.INFER, payload.requestId);
        const status = this.body?.configured ? FirebaseAiStatus.READY : FirebaseAiStatus.ERROR;
        patch = {
          ...cleared,
          status,
          pendingError,
        };
      }
    }

    this.updateDisposition(patch);
  }

  private resolveUsageInferenceSource(
    rawSource: string | undefined,
    mode: FirebaseAiUsageResult['mode'],
  ): FirebaseAiUsageResult['inferenceSource'] {
    let resolved: FirebaseAiUsageResult['inferenceSource'];
    switch (rawSource) {
      case FirebaseAiInferenceSource.ON_DEVICE:
        resolved = FirebaseAiInferenceSource.ON_DEVICE;
        break;
      case FirebaseAiInferenceSource.IN_CLOUD:
        resolved = FirebaseAiInferenceSource.IN_CLOUD;
        break;
      default:
        if (mode === FirebaseAiInferenceMode.ONLY_IN_CLOUD) {
          resolved = FirebaseAiInferenceSource.IN_CLOUD;
        }
        break;
    }
    return resolved;
  }

  private buildStreamCompletePatch(
    meta: {
      model: string;
      mode: FirebaseAiUsageResult['mode'];
      inferenceSource?: string;
      durationMs: number;
      vision: boolean;
      usageMetadata?: Record<string, unknown>;
    },
    requestId?: string,
  ): Partial<FirebaseAiBody> {
    const cleared = this.buildClearedOutputSlotsPatch();
    const status = this.body?.configured
      ? FirebaseAiStatus.READY
      : FirebaseAiStatus.UNCONFIGURED;
    const inferenceSource = this.resolveUsageInferenceSource(meta.inferenceSource, meta.mode);
    const pendingUsage: FirebaseAiUsageResult = {
      model: meta.model,
      mode: meta.mode,
      operation: 'stream',
      ...(inferenceSource ? { inferenceSource } : {}),
      durationMs: meta.durationMs,
      vision: meta.vision,
      ...(meta.usageMetadata ? { usageMetadata: meta.usageMetadata } : {}),
      ...(requestId ? { requestId } : {}),
      timestamp: Date.now(),
    };
    return {
      ...cleared,
      status,
      pendingUsage,
    };
  }

  private buildStreamErrorPatch(error: unknown, requestId?: string): Partial<FirebaseAiBody> {
    const cleared = this.buildClearedOutputSlotsPatch();
    let patch: Partial<FirebaseAiBody>;
    if (isFirebaseCallerAbortError(error)) {
      const abortStatus = this.body?.configured
        ? FirebaseAiStatus.READY
        : FirebaseAiStatus.UNCONFIGURED;
      patch = {
        ...cleared,
        status: abortStatus,
      };
    } else {
      const pendingError = formatFirebaseAiError(error, SignalType.STREAM, requestId);
      const errorStatus = this.body?.configured ? FirebaseAiStatus.READY : FirebaseAiStatus.ERROR;
      patch = {
        ...cleared,
        status: errorStatus,
        pendingError,
      };
    }
    return patch;
  }

  private async runStream(payload: FirebaseAiStreamPayload): Promise<void> {
    const cleared = this.buildClearedOutputSlotsPatch();
    let patch: Partial<FirebaseAiBody>;

    try {
      const started = await executeFirebaseStream(
        this,
        payload,
        (meta) => {
          const completePatch = this.buildStreamCompletePatch(meta, payload.requestId);
          this.updateDisposition(completePatch);
        },
        (streamError) => {
          const streamPatch = this.buildStreamErrorPatch(streamError, payload.requestId);
          this.updateDisposition(streamPatch);
        },
      );

      storePendingStream(this, started.streamId, started.stream);

      patch = {
        ...cleared,
        pendingStreamed: {
          streamId: started.streamId,
          model: started.model,
          mode: started.mode,
          ...(started.requestId ? { requestId: started.requestId } : {}),
          timestamp: Date.now(),
        },
      };
    } catch (error) {
      patch = this.buildStreamErrorPatch(error, payload.requestId);
    }

    this.updateDisposition(patch);
  }

  private async runDestroy(): Promise<void> {
    await destroyFirebaseRuntime(this);
    const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    const patch: Partial<FirebaseAiBody> = {
      ...DEFAULT_FIREBASE_AI_BODY,
      online,
    };
    this.updateDisposition(patch);
  }

  @onDispositionPresent<FirebaseAiReadyResult>('pendingReady')
  protected onReadyPresent(ready: FirebaseAiReadyResult): void {
    this.pulse(SignalType.READY, ready);
  }

  @onDispositionPresent<FirebaseAiAvailabilityResult>('pendingAvailability')
  protected onAvailabilityPresent(availability: FirebaseAiAvailabilityResult): void {
    this.pulse(SignalType.AVAILABILITY, availability);
  }

  @onDispositionPresent<FirebaseAiInferredResult>('pendingInferred')
  protected onInferredPresent(inferred: FirebaseAiInferredResult): void {
    this.pulse(SignalType.INFERRED, inferred);
  }

  @onDispositionPresent<FirebaseAiStreamedMetadata>('pendingStreamed')
  protected onStreamedPresent(meta: FirebaseAiStreamedMetadata): void {
    const stream = consumePendingStream(this, meta.streamId);
    if (stream) {
      this.pulse(SignalType.STREAMED, {
        ...meta,
        stream,
      });
    }
  }

  @onDispositionPresent<FirebaseAiUsageResult>('pendingUsage')
  protected onUsagePresent(usage: FirebaseAiUsageResult): void {
    this.pulse(SignalType.USAGE, usage);
  }

  @onDispositionPresent<FirebaseAiAbortedResult>('pendingAborted')
  protected onAbortedPresent(aborted: FirebaseAiAbortedResult): void {
    this.pulse(SignalType.ABORTED, aborted);
  }

  @onDispositionPresent<FirebaseAiErrorResult>('pendingError')
  protected onErrorPresent(error: FirebaseAiErrorResult): void {
    this.pulse(SignalType.ERROR, error);
  }
}
