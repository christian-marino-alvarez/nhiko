import {
  Capability,
  type Disposition,
  type Signal,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  ASSISTANT_SESSION_STORAGE_KEY,
  DataType,
  DEFAULT_EXPLORE_RETAINED_TURNS,
  DEFAULT_MAX_PERSISTED_TURNS,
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
import type { SessionMemoryBody, SessionTurn } from '../types.mjs';

interface NativeSummarizerInstance {
  summarize(input: string, options?: { context?: string }): Promise<string>;
  destroy?(): void;
}

interface NativeSummarizerFactory {
  availability?(options?: Record<string, unknown>): Promise<string>;
  create(options?: Record<string, unknown>): Promise<NativeSummarizerInstance>;
}

interface SessionMemoryRuntime {
  summarizer?: NativeSummarizerInstance;
  summarizerLanguage?: string;
  isRotating: boolean;
  lastRotationAt: number;
}

const runtimeRegistry = new WeakMap<OffscreenSessionMemory, SessionMemoryRuntime>();

function getRuntime(instance: OffscreenSessionMemory): SessionMemoryRuntime {
  let runtime = runtimeRegistry.get(instance);
  if (!runtime) {
    runtime = { isRotating: false, lastRotationAt: 0 };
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
      localStorage.setItem(key, JSON.stringify(value));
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
    const summary =
      generated ||
      buildExtractiveFallbackSummary(turns, priorSummary || resolveSetupCompletionSummary(language));

    return { summary, usedFallback };
  }

  private handleHydrate(signal: Signal): void {
    const parsed = sessionMemoryHydratePayloadSchema.safeParse(signal.value ?? {});
    const storageKey = parsed.success
      ? (parsed.data.key ?? ASSISTANT_SESSION_STORAGE_KEY)
      : ASSISTANT_SESSION_STORAGE_KEY;

    void this.readStorageKey(storageKey)
      .then((rawValue) => {
        if (rawValue !== undefined) {
          const validated = persistedSessionMemorySchema.safeParse(
            normalizeLegacySessionMemoryPayload(rawValue),
          );
          if (validated.success) {
            const data = validated.data;
            const dialogs = data.dialogs.slice(-DEFAULT_MAX_PERSISTED_TURNS);
            const summary = data.summary ?? undefined;
            const workflow = data.workflow ?? undefined;
            const activeContext = data.activeContext ?? undefined;
            if (summary || dialogs.length > 0 || workflow || activeContext) {
              const initialPrompts = dialogs.slice(-3).map((d) => ({
                role: d.role,
                content: d.text,
              }));
              this.updateDisposition({
                pendingHydratedResult: {
                  id: data.id,
                  goal: data.goal,
                  status: data.status,
                  ...(workflow ? { workflow } : {}),
                  timestamp: data.timestamp,
                  ...(summary ? { summary } : {}),
                  ...(activeContext ? { activeContext } : {}),
                  dialogs,
                  initialPrompts,
                },
                hydratedEventId: (this.body?.hydratedEventId ?? 0) + 1,
              });
            }
          }
        }
      })
      .catch((err: unknown) => {
        this.updateDisposition({
          lastError: {
            operation: 'hydrate',
            message: err instanceof Error ? err.message : String(err),
          },
          errorEventId: (this.body?.errorEventId ?? 0) + 1,
        });
      });
  }

  private handlePersist(signal: Signal): void {
    const parsed = sessionMemoryPersistPayloadSchema.safeParse(signal.value);
    if (parsed.success) {
      const storageKey = parsed.data.key ?? ASSISTANT_SESSION_STORAGE_KEY;
      void this.writeStorageKey(storageKey, parsed.data.session)
        .then(() => {
          this.updateDisposition({
            lastPersistedKey: storageKey,
            lastPersistedAt: Date.now(),
            persistedEventId: (this.body?.persistedEventId ?? 0) + 1,
          });
        })
        .catch((err: unknown) => {
          this.updateDisposition({
            lastError: {
              operation: 'persist',
              message: err instanceof Error ? err.message : String(err),
            },
            errorEventId: (this.body?.errorEventId ?? 0) + 1,
          });
        });
    } else {
      this.updateDisposition({
        lastError: {
          operation: 'persist',
          message: parsed.error.message,
        },
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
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
        this.updateDisposition({
          pendingRotationResult: {
            mode: 'clone',
            summary,
            retainedTurns,
            seedPrompts,
            usedFallback,
          },
          rotationReadyEventId: (this.body?.rotationReadyEventId ?? 0) + 1,
        });
      })
      .catch(() => {
        runtime.isRotating = false;
        const retainedTurns = turns.slice(-DEFAULT_EXPLORE_RETAINED_TURNS);
        const fallbackSummary = buildExtractiveFallbackSummary(
          turns,
          priorSummary || resolveSetupCompletionSummary(language),
        );
        this.updateDisposition({
          pendingRotationResult: {
            mode: 'clone',
            summary: fallbackSummary,
            retainedTurns,
            seedPrompts: buildExploreRotationSeedPrompts(
              fallbackSummary,
              retainedTurns,
              language,
              seedOptions,
            ),
            usedFallback: true,
          },
          rotationReadyEventId: (this.body?.rotationReadyEventId ?? 0) + 1,
        });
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
    this.updateDisposition({
      pendingRotationResult: {
        mode: 'clone',
        summary: fallbackSummary,
        retainedTurns: [],
        seedPrompts: buildExploreRotationSeedPrompts(
          fallbackSummary,
          [],
          language,
          seedOptions,
        ),
        usedFallback: true,
      },
      rotationReadyEventId: (this.body?.rotationReadyEventId ?? 0) + 1,
    });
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

  @onDispositionChanged<number>('hydratedEventId')
  private onHydratedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingHydratedResult) {
      this.pulse(SignalType.HYDRATED, this.body.pendingHydratedResult);
    }
  }

  @onDispositionChanged<number>('persistedEventId')
  private onPersistedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastPersistedKey) {
      this.pulse(SignalType.PERSISTED, {
        key: this.body.lastPersistedKey,
        timestamp: this.body.lastPersistedAt ?? Date.now(),
      });
    }
  }

  @onDispositionChanged<number>('rotationReadyEventId')
  private onRotationReadyEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingRotationResult) {
      this.pulse(SignalType.ROTATION_READY, this.body.pendingRotationResult);
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastError) {
      this.pulse(SignalType.ERROR, this.body.lastError);
    }
  }
}

export default OffscreenSessionMemory;
