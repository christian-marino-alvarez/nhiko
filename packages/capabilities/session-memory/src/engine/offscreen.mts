import {
  Capability,
  type Disposition,
  type Signal,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  ASSISTANT_SESSION_STORAGE_KEY,
  DataType,
  DEFAULT_EXPLORE_RETAINED_TURNS,
  DEFAULT_MAX_PERSISTED_TURNS,
  DEFAULT_PERSIST_DEBOUNCE_MS,
  DEFAULT_QUOTA_ROTATION_COOLDOWN_MS,
  DEFAULT_QUOTA_ROTATION_RATIO,
  DEFAULT_SESSION_MEMORY_BODY,
  DEFAULT_SUMMARIZER_CONTEXT,
  SignalType,
} from '../constants.mjs';
import {
  buildExploreRotationSeedPrompts,
  buildExtractiveFallbackSummary,
  buildQuotaSummarizeTranscript,
  normalizeLegacySessionMemoryPayload,
  resolveSetupCompletionSummary,
} from '../helpers.mjs';
import {
  persistedSessionMemorySchema,
  sessionMemoryHydratePayloadSchema,
  sessionMemoryPersistPayloadSchema,
  sessionMemoryRotateQuotaPayloadSchema,
} from '../schema.mjs';
import type {
  SessionMemoryBody,
  SessionMemoryError,
  SessionMemoryHydratedResult,
  SessionMemoryPersistedResult,
  SessionMemoryRotationReadyResult,
  SessionTurn,
} from '../types.mjs';

interface NativeSummarizerInstance {
  summarize(input: string, options?: { context?: string }): Promise<string>;
  destroy?(): void;
}

interface NativeSummarizerFactory {
  availability?(options?: Record<string, unknown>): Promise<string>;
  create(options?: Record<string, unknown>): Promise<NativeSummarizerInstance>;
}

interface PendingPersistEntry {
  key: string;
  session: Record<string, unknown>;
}

interface SessionMemoryRuntime {
  summarizer?: NativeSummarizerInstance;
  summarizerLanguage?: string;
  isRotating: boolean;
  lastRotationAt: number;
  persistTimer: ReturnType<typeof setTimeout> | null;
  pendingPersist: PendingPersistEntry | null;
  persistInFlight: Promise<void> | null;
}

const runtimeRegistry = new WeakMap<OffscreenSessionMemory, SessionMemoryRuntime>();

function getRuntime(instance: OffscreenSessionMemory): SessionMemoryRuntime {
  let runtime = runtimeRegistry.get(instance);
  if (!runtime) {
    runtime = {
      isRotating: false,
      lastRotationAt: 0,
      persistTimer: null,
      pendingPersist: null,
      persistInFlight: null,
    };
    runtimeRegistry.set(instance, runtime);
  }
  return runtime;
}

/**
 * Capability OffscreenSessionMemory (`@nhiko/capability-session-memory/engine/offscreen`).
 * Encapsulates local session storage persistence (`chrome.storage.local` / `localStorage`)
 * and context-quota rotation via Chrome Built-in AI `Summarizer` with extractive fallback.
 */
export class OffscreenSessionMemory extends Capability<SessionMemoryBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM = AIM;

  static override disposition: Disposition<SessionMemoryBody> = {
    aim: {
      description: AIM,
      body: { ...DEFAULT_SESSION_MEMORY_BODY },
    },
    reactTo: [
      SignalType.HYDRATE,
      SignalType.PERSIST,
      SignalType.ROTATE_QUOTA,
      SignalType.CONFIRM_ROTATED,
      SignalType.RESET_ROTATION,
    ],
    inputs: [
      {
        signal: SignalType.HYDRATE,
        type: DataType.HYDRATE_PAYLOAD,
        schema: sessionMemoryHydratePayloadSchema,
        description: 'Hydrate persisted conversational session memory from local storage',
        handler: OffscreenSessionMemory.prototype.handleHydrate,
      },
      {
        signal: SignalType.PERSIST,
        type: DataType.PERSIST_PAYLOAD,
        schema: sessionMemoryPersistPayloadSchema,
        description: 'Persist conversational session snapshot into local storage',
        handler: OffscreenSessionMemory.prototype.handlePersist,
      },
      {
        signal: SignalType.ROTATE_QUOTA,
        type: DataType.ROTATE_QUOTA_PAYLOAD,
        schema: sessionMemoryRotateQuotaPayloadSchema,
        description: 'Summarize session dialogue on LLM quota pressure and build rotation seedPrompts',
        handler: OffscreenSessionMemory.prototype.handleRotateQuota,
      },
      {
        signal: SignalType.CONFIRM_ROTATED,
        type: DataType.BODY,
        description: 'Clear quota rotation cooldown lock once rotated LLM session is created',
        handler: OffscreenSessionMemory.prototype.handleConfirmRotated,
      },
      {
        signal: SignalType.RESET_ROTATION,
        type: DataType.BODY,
        description: 'Reset in-flight quota rotation lock when exploration closes',
        handler: OffscreenSessionMemory.prototype.handleResetRotation,
      },
    ],
    outputs: [
      {
        signal: SignalType.HYDRATED,
        type: DataType.HYDRATED_RESULT,
        description: 'Emits hydrated session, dialogs, summary, workflow, and initialPrompts',
      },
      {
        signal: SignalType.PERSISTED,
        type: DataType.PERSISTED_RESULT,
        description: 'Confirms session persistence into local storage',
      },
      {
        signal: SignalType.ROTATION_READY,
        type: DataType.ROTATION_READY_RESULT,
        description: 'Emits summarized context, retainedTurns, and seedPrompts ready for clone()',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        description: 'Emits storage or summarization errors',
      },
    ],
  };

  public constructor(id: string = OffscreenSessionMemory.__ID__) {
    super(id);
  }

  public override denervate(): void {
    void this.flushPendingPersist(false);
    super.denervate();
  }

  private handleHydrate(signal: Signal): void {
    const parsed = sessionMemoryHydratePayloadSchema.safeParse(signal.value ?? {});
    const storageKey = parsed.success
      ? (parsed.data.key ?? ASSISTANT_SESSION_STORAGE_KEY)
      : ASSISTANT_SESSION_STORAGE_KEY;
    void this.executeHydrate(storageKey);
  }

  private handlePersist(signal: Signal): void {
    const parsed = sessionMemoryPersistPayloadSchema.safeParse(signal.value);
    if (parsed.success) {
      const key = parsed.data.key ?? ASSISTANT_SESSION_STORAGE_KEY;
      this.scheduleDebouncedPersist({
        key,
        session: parsed.data.session,
      });
    } else {
      const patch = this.buildErrorPatch('persist', parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private handleRotateQuota(signal: Signal): void {
    const parsed = sessionMemoryRotateQuotaPayloadSchema.safeParse(signal.value);
    const data = parsed.success ? parsed.data : null;
    const now = Date.now();
    const runtime = getRuntime(this);
    const isCoolingDown =
      runtime.isRotating ||
      (runtime.lastRotationAt > 0 &&
        now - runtime.lastRotationAt < DEFAULT_QUOTA_ROTATION_COOLDOWN_MS);
    const shouldRotate =
      data !== null &&
      !isCoolingDown &&
      (Boolean(data.overflow) || data.ratio >= DEFAULT_QUOTA_ROTATION_RATIO);

    if (shouldRotate && data) {
      this.executeQuotaRotation(data, now, runtime);
    }
  }

  private handleConfirmRotated(_signal: Signal): void {
    const runtime = getRuntime(this);
    runtime.isRotating = false;
    runtime.lastRotationAt = 0;
  }

  private handleResetRotation(_signal: Signal): void {
    const runtime = getRuntime(this);
    runtime.isRotating = false;
    runtime.lastRotationAt = 0;
  }

  private buildClearedOutputSlotsPatch(): SessionMemoryBody {
    return {
      pendingHydratedResult: null,
      pendingPersistedResult: null,
      pendingRotationResult: null,
      pendingError: null,
    };
  }

  private buildErrorPatch(operation: string, err: unknown): SessionMemoryBody {
    const cleared = this.buildClearedOutputSlotsPatch();
    const message = err instanceof Error ? err.message : String(err);
    return {
      ...cleared,
      pendingError: {
        operation,
        message,
      },
    };
  }

  private buildHydratedResult(rawValue: unknown): SessionMemoryHydratedResult {
    const normalized =
      rawValue !== undefined ? normalizeLegacySessionMemoryPayload(rawValue) : undefined;
    const validated =
      normalized !== undefined ? persistedSessionMemorySchema.safeParse(normalized) : null;
    let result: SessionMemoryHydratedResult = {
      id: '',
      goal: '',
      status: 'active',
      timestamp: Date.now(),
      dialogs: [],
      initialPrompts: [],
    };
    if (validated?.success) {
      const data = validated.data;
      const dialogs = data.dialogs.slice(-DEFAULT_MAX_PERSISTED_TURNS);
      const summary = data.summary ?? undefined;
      const workflow = data.workflow ?? undefined;
      const activeContext = data.activeContext ?? undefined;
      const initialPrompts = dialogs.slice(-DEFAULT_EXPLORE_RETAINED_TURNS).map((d) => ({
        role: d.role,
        content: d.text,
      }));
      result = {
        id: data.id,
        goal: data.goal,
        status: data.status,
        ...(workflow ? { workflow } : {}),
        timestamp: data.timestamp,
        ...(summary ? { summary } : {}),
        ...(activeContext ? { activeContext } : {}),
        dialogs,
        initialPrompts,
      };
    }
    return result;
  }

  private clearPersistTimer(runtime: SessionMemoryRuntime): void {
    if (runtime.persistTimer !== null) {
      clearTimeout(runtime.persistTimer);
      runtime.persistTimer = null;
    }
  }

  private clearInFlightIfCurrent(
    runtime: SessionMemoryRuntime,
    currentWrite: Promise<void>,
  ): void {
    if (runtime.persistInFlight === currentWrite) {
      runtime.persistInFlight = null;
    }
  }

  private scheduleDebouncedPersist(entry: PendingPersistEntry): void {
    const runtime = getRuntime(this);
    const hasDifferentPendingKey =
      runtime.pendingPersist !== null && runtime.pendingPersist.key !== entry.key;
    if (hasDifferentPendingKey) {
      void this.flushPendingPersist(true);
    }
    runtime.pendingPersist = entry;
    this.clearPersistTimer(runtime);
    runtime.persistTimer = setTimeout(() => {
      runtime.persistTimer = null;
      void this.flushPendingPersist(true);
    }, DEFAULT_PERSIST_DEBOUNCE_MS);
  }

  private async flushPendingPersist(emitResult: boolean): Promise<void> {
    const runtime = getRuntime(this);
    this.clearPersistTimer(runtime);
    const entry = runtime.pendingPersist;
    runtime.pendingPersist = null;
    const previousWrite = runtime.persistInFlight;
    let writePromise: Promise<void> | null = previousWrite;

    if (entry !== null) {
      const chainedWrite = this.runChainedPersistWrite(previousWrite, entry, emitResult);
      runtime.persistInFlight = chainedWrite;
      writePromise = chainedWrite;
      void chainedWrite.finally(() => {
        this.clearInFlightIfCurrent(runtime, chainedWrite);
      });
    }

    if (writePromise !== null) {
      await writePromise;
    }
  }

  private async runChainedPersistWrite(
    previousWrite: Promise<void> | null,
    entry: PendingPersistEntry,
    emitResult: boolean,
  ): Promise<void> {
    if (previousWrite !== null) {
      await previousWrite;
    }
    let patch: SessionMemoryBody | null = null;
    try {
      await this.writeStorageKey(entry.key, entry.session);
      if (emitResult) {
        const cleared = this.buildClearedOutputSlotsPatch();
        const timestamp = Date.now();
        patch = {
          ...cleared,
          pendingPersistedResult: {
            key: entry.key,
            timestamp,
          },
        };
      }
    } catch (err: unknown) {
      if (emitResult) {
        patch = this.buildErrorPatch('persist', err);
      }
    }
    if (patch !== null) {
      this.updateDisposition(patch);
    }
  }

  private async executeHydrate(storageKey: string): Promise<void> {
    await this.flushPendingPersist(true);
    let patch: SessionMemoryBody;
    try {
      const rawValue = await this.readStorageKey(storageKey);
      const hydrated = this.buildHydratedResult(rawValue);
      const cleared = this.buildClearedOutputSlotsPatch();
      patch = {
        ...cleared,
        pendingHydratedResult: hydrated,
      };
    } catch (err: unknown) {
      patch = this.buildErrorPatch('hydrate', err);
    }
    this.updateDisposition(patch);
  }

  private async readStorageKey(key: string): Promise<unknown> {
    let storedValue: unknown;
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const record = await chrome.storage.local.get(key);
      storedValue = record?.[key];
    } else if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(key);
      storedValue = raw ? JSON.parse(raw) : undefined;
    }
    return storedValue;
  }

  private async writeStorageKey(key: string, value: unknown): Promise<void> {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [key]: value });
    } else if (typeof localStorage !== 'undefined') {
      const serialized = JSON.stringify(value);
      localStorage.setItem(key, serialized);
    }
  }

  private resolveSummarizerFactory(): NativeSummarizerFactory | undefined {
    const globalRef = globalThis as Record<string, unknown>;
    const aiNamespace = globalRef.ai as Record<string, unknown> | undefined;
    return (globalRef.Summarizer ?? aiNamespace?.summarizer) as
      | NativeSummarizerFactory
      | undefined;
  }

  private async ensureSummarizerInstance(
    factory: NativeSummarizerFactory,
    outputLang: string,
  ): Promise<Awaited<ReturnType<NativeSummarizerFactory['create']>>> {
    const runtime = getRuntime(this);
    if (!runtime.summarizer || runtime.summarizerLanguage !== outputLang) {
      runtime.summarizer?.destroy?.();
      runtime.summarizer = await factory.create({
        type: 'tldr',
        format: 'plain-text',
        length: 'short',
        sharedContext: DEFAULT_SUMMARIZER_CONTEXT,
        expectedInputLanguages: [outputLang],
        outputLanguage: outputLang,
      });
      runtime.summarizerLanguage = outputLang;
    }
    return runtime.summarizer;
  }

  private async tryNativeSummarize(
    factory: NativeSummarizerFactory,
    transcript: string,
    outputLang: string,
  ): Promise<string> {
    let generatedSummary = '';
    try {
      const availability = factory.availability
        ? await factory.availability({ outputLanguage: outputLang })
        : 'available';
      if (availability === 'available' || availability === 'readily') {
        const summarizer = await this.ensureSummarizerInstance(factory, outputLang);
        const generated = await summarizer.summarize(transcript, {
          context: DEFAULT_SUMMARIZER_CONTEXT,
        });
        generatedSummary = generated?.trim() ?? '';
      }
    } catch {
      generatedSummary = '';
    }
    return generatedSummary;
  }

  private async summarizeWithFallback(
    transcript: string,
    turns: readonly SessionTurn[],
    priorSummary: string | undefined,
    language: string,
  ): Promise<{ summary: string; usedFallback: boolean }> {
    const factory = this.resolveSummarizerFactory();
    const outputLang = language.split('-')[0].toLowerCase() === 'en' ? 'en' : 'es';
    const generated =
      factory && transcript ? await this.tryNativeSummarize(factory, transcript, outputLang) : '';
    const usedFallback = !generated;
    const fallbackBase = priorSummary || resolveSetupCompletionSummary(language);
    const summary = generated || buildExtractiveFallbackSummary(turns, fallbackBase);

    return { summary, usedFallback };
  }

  private executeQuotaRotation(
    data: ReturnType<typeof sessionMemoryRotateQuotaPayloadSchema.parse>,
    now: number,
    runtime: ReturnType<typeof getRuntime>,
  ): void {
    runtime.isRotating = true;
    runtime.lastRotationAt = now;
    const language = data.language ?? 'es';
    const turns = data.dialogs;
    const olderTurns =
      turns.length > DEFAULT_EXPLORE_RETAINED_TURNS
        ? turns.slice(0, -DEFAULT_EXPLORE_RETAINED_TURNS)
        : turns;
    const transcript = buildQuotaSummarizeTranscript(olderTurns, data.priorSummary);
    const stateContext = {
      ...(data.goal?.trim() ? { goal: data.goal.trim() } : {}),
      ...(data.requirements ? { requirements: data.requirements } : {}),
      ...(data.activeContext ? { activeContext: data.activeContext } : {}),
    };
    const seedOptions = {
      stateContext,
      isQuotaRotation: true,
    };

    if (transcript) {
      this.runSummarizeQuotaRotation(transcript, turns, data.priorSummary, language, seedOptions, runtime);
    } else {
      this.dispatchEmptyTranscriptRotation(runtime, data.priorSummary, language, seedOptions);
    }
  }

  private runSummarizeQuotaRotation(
    transcript: string,
    turns: SessionTurn[],
    priorSummary: string | undefined,
    language: string,
    seedOptions: { stateContext: Record<string, unknown>; isQuotaRotation: boolean },
    runtime: ReturnType<typeof getRuntime>,
  ): void {
    void this.summarizeWithFallback(transcript, turns, priorSummary, language)
      .then(({ summary, usedFallback }) => {
        runtime.isRotating = false;
        const retainedTurns = turns.slice(-DEFAULT_EXPLORE_RETAINED_TURNS);
        const seedPrompts = buildExploreRotationSeedPrompts(
          summary,
          retainedTurns,
          language,
          seedOptions,
        );
        const cleared = this.buildClearedOutputSlotsPatch();
        const patch: SessionMemoryBody = {
          ...cleared,
          pendingRotationResult: {
            mode: 'clone',
            summary,
            retainedTurns,
            seedPrompts,
            usedFallback,
          },
        };
        this.updateDisposition(patch);
      })
      .catch(() => {
        runtime.isRotating = false;
        const retainedTurns = turns.slice(-DEFAULT_EXPLORE_RETAINED_TURNS);
        const fallbackBase = priorSummary || resolveSetupCompletionSummary(language);
        const fallbackSummary = buildExtractiveFallbackSummary(turns, fallbackBase);
        const seedPrompts = buildExploreRotationSeedPrompts(
          fallbackSummary,
          retainedTurns,
          language,
          seedOptions,
        );
        const cleared = this.buildClearedOutputSlotsPatch();
        const patch: SessionMemoryBody = {
          ...cleared,
          pendingRotationResult: {
            mode: 'clone',
            summary: fallbackSummary,
            retainedTurns,
            seedPrompts,
            usedFallback: true,
          },
        };
        this.updateDisposition(patch);
      });
  }

  private dispatchEmptyTranscriptRotation(
    runtime: ReturnType<typeof getRuntime>,
    priorSummary: string | undefined,
    language: string,
    seedOptions: { stateContext: Record<string, unknown>; isQuotaRotation: boolean },
  ): void {
    runtime.isRotating = false;
    const fallbackSummary =
      priorSummary?.trim() || resolveSetupCompletionSummary(language);
    const seedPrompts = buildExploreRotationSeedPrompts(
      fallbackSummary,
      [],
      language,
      seedOptions,
    );
    const cleared = this.buildClearedOutputSlotsPatch();
    const patch: SessionMemoryBody = {
      ...cleared,
      pendingRotationResult: {
        mode: 'clone',
        summary: fallbackSummary,
        retainedTurns: [],
        seedPrompts,
        usedFallback: true,
      },
    };
    this.updateDisposition(patch);
  }

  @onDispositionPresent<SessionMemoryHydratedResult>('pendingHydratedResult')
  private onHydratedResultPresent(result: SessionMemoryHydratedResult): void {
    this.pulse(SignalType.HYDRATED, result);
  }

  @onDispositionPresent<SessionMemoryPersistedResult>('pendingPersistedResult')
  private onPersistedResultPresent(result: SessionMemoryPersistedResult): void {
    this.pulse(SignalType.PERSISTED, result);
  }

  @onDispositionPresent<SessionMemoryRotationReadyResult>('pendingRotationResult')
  private onRotationReadyResultPresent(result: SessionMemoryRotationReadyResult): void {
    this.pulse(SignalType.ROTATION_READY, result);
  }

  @onDispositionPresent<SessionMemoryError>('pendingError')
  private onErrorPresent(error: SessionMemoryError): void {
    this.pulse(SignalType.ERROR, error);
  }
}

export default OffscreenSessionMemory;
