import {
  Capability,
  onDispositionChanged,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/engine/offscreen';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  __ID__,
  SignalType,
  DataType,
  PromptApiAvailability,
  PROMPT_API_BRIDGE_EVENTS,
  PROMPT_API_HYBRID_STATUS_STORAGE_KEY,
  PROMPT_API_QUOTA_WARNING_RATIO,
  DEFAULT_PROMPT_API_BODY,
} from '../constants.mjs';
import {
  promptApiCheckAvailabilityPayloadSchema,
  promptApiDownloadPayloadSchema,
  promptApiCreateSessionPayloadSchema,
  promptApiInferPayloadSchema,
  promptApiStreamPayloadSchema,
  promptApiAppendPayloadSchema,
  promptApiAbortPayloadSchema,
  promptApiDestroyPayloadSchema,
  promptApiAvailabilityResultSchema,
  promptApiProgressResultSchema,
  promptApiSessionCreatedResultSchema,
  promptApiInferredResultSchema,
  promptApiStreamedResultSchema,
  promptApiQuotaResultSchema,
  promptApiErrorResultSchema,
} from '../schema.mjs';
import type {
  PromptApiBody,
  PromptApiInitialMessage,
  PromptApiCreateSessionPayload,
  PromptApiInferPayload,
  PromptApiStreamPayload,
  PromptApiAppendPayload,
  PromptApiAvailabilityResult,
  PromptApiSessionCreatedResult,
  PromptApiInferredResult,
  PromptApiStreamedResult,
  PromptApiQuotaResult,
  PromptApiErrorResult,
} from '../types.mjs';

function sanitizeConversationalUrls(text: string): string {
  return text.replace(/https?:\/\/(?:www\.)?([^\s/"')]+)\S*/gi, '$1');
}

/**
 * Offscreen Prompt API UCA (`@nhiko/uca-prompt-api`).
 * Se ejecuta en el documento Offscreen de Chrome con acceso nativo al DOM Window
 * y a la API Chrome Built-in AI (`window.ai.languageModel`).
 * Cataloga Communication para persistir y sincronizar señales entre scopes.
 */
export class OffscreenPromptApi extends Capability<PromptApiBody> {
  static readonly __ID__: string = `${__ID__}:offscreen`;
  static readonly AIM: string =
    'Execute Chrome Built-in AI LanguageModel in Offscreen DOM context';

  static override disposition: Disposition<PromptApiBody> = {
    aim: {
      description: OffscreenPromptApi.AIM,
      body: {} as PromptApiBody,
    },
    reactTo: [
      SignalType.CHECK_AVAILABILITY,
      SignalType.DOWNLOAD,
      SignalType.CREATE_SESSION,
      SignalType.INFER,
      SignalType.STREAM,
      SignalType.APPEND,
      SignalType.ABORT,
      SignalType.DESTROY,
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      {
        signal: SignalType.CHECK_AVAILABILITY,
        type: DataType.CHECK_AVAILABILITY_PAYLOAD,
        schema: promptApiCheckAvailabilityPayloadSchema,
        description: 'Consultar disponibilidad de LanguageModel en el DOM Offscreen',
        handler: OffscreenPromptApi.prototype.handleCheckAvailability,
      },
      {
        signal: SignalType.DOWNLOAD,
        type: DataType.DOWNLOAD_PAYLOAD,
        schema: promptApiDownloadPayloadSchema,
        description: 'Descargar o calentar el modelo Gemini Nano',
        handler: OffscreenPromptApi.prototype.handleDownload,
      },
      {
        signal: SignalType.CREATE_SESSION,
        type: DataType.CREATE_SESSION_PAYLOAD,
        schema: promptApiCreateSessionPayloadSchema,
        description: 'Crear explícitamente una sesión de LanguageModel coordinada por LLM',
        handler: OffscreenPromptApi.prototype.handleCreateSession,
      },
      {
        signal: SignalType.INFER,
        type: DataType.INFER_PAYLOAD,
        schema: promptApiInferPayloadSchema,
        description: 'Inferencia puntual en Offscreen',
        handler: OffscreenPromptApi.prototype.handleInfer,
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_PAYLOAD,
        schema: promptApiStreamPayloadSchema,
        description: 'Inferencia con streaming en Offscreen',
        handler: OffscreenPromptApi.prototype.handleStream,
      },
      {
        signal: SignalType.APPEND,
        type: DataType.APPEND_PAYLOAD,
        schema: promptApiAppendPayloadSchema,
        description: 'Añadir delta o contexto a la sesión de LanguageModel',
        handler: OffscreenPromptApi.prototype.handleAppend,
      },
      {
        signal: SignalType.ABORT,
        type: DataType.ABORT_PAYLOAD,
        schema: promptApiAbortPayloadSchema,
        description: 'Abortar inferencia en curso',
        handler: OffscreenPromptApi.prototype.handleAbort,
      },
      {
        signal: SignalType.DESTROY,
        type: DataType.DESTROY_PAYLOAD,
        schema: promptApiDestroyPayloadSchema,
        description: 'Destruir la sesión activa en Offscreen',
        handler: OffscreenPromptApi.prototype.handleDestroy,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Reaccionar a peticiones de Prompt API recibidas desde Service Worker vía Session Storage',
        handler: OffscreenPromptApi.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      {
        signal: SignalType.AVAILABILITY,
        type: DataType.AVAILABILITY_RESULT,
        schema: promptApiAvailabilityResultSchema,
        description: 'Disponibilidad de Gemini Nano',
      },
      {
        signal: SignalType.PROGRESS,
        type: DataType.PROGRESS_RESULT,
        schema: promptApiProgressResultSchema,
        description: 'Progreso de descarga',
      },
      {
        signal: SignalType.SESSION_CREATED,
        type: DataType.SESSION_CREATED_RESULT,
        schema: promptApiSessionCreatedResultSchema,
        description: 'Confirmación de sesión de LanguageModel creada',
      },
      {
        signal: SignalType.INFERRED,
        type: DataType.INFERRED_RESULT,
        schema: promptApiInferredResultSchema,
        description: 'Texto inferido completado',
      },
      {
        signal: SignalType.STREAMED,
        type: DataType.STREAMED_RESULT,
        schema: promptApiStreamedResultSchema,
        description: 'ReadableStream de inferencia en Offscreen',
      },
      {
        signal: SignalType.QUOTA,
        type: DataType.QUOTA_RESULT,
        schema: promptApiQuotaResultSchema,
        description: 'Estado de cuota de contexto de LanguageModel en Offscreen',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: promptApiErrorResultSchema,
        description: 'Notificación de error en Offscreen',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Persistir en Session Storage',
      },
    ],
  };

  constructor(id: string = OffscreenPromptApi.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    super.onInnervated();
  }

  private static readonly latestQueueState = new WeakMap<
    OffscreenPromptApi,
    Pick<
      PromptApiBody,
      | 'isCreatingSession'
      | 'isAppendingActive'
      | 'isStreamingActive'
      | 'isInferringActive'
      | 'lastAppendKey'
      | 'pendingAppends'
      | 'pendingStreamPayload'
      | 'pendingInferPayload'
    >
  >();

  public override denervate(): void {
    this.notifyStreamIdle();
    OffscreenPromptApi.latestQueueState.delete(this);
    super.denervate();
  }

  private getEffectiveQueueState(): PromptApiBody {
    const shadow = OffscreenPromptApi.latestQueueState.get(this);
    return {
      ...(this.body ?? {}),
      ...(shadow ?? {}),
    };
  }

  private extractQueueSnapshot(
    state: PromptApiBody,
  ): Pick<
    PromptApiBody,
    | 'isCreatingSession'
    | 'isAppendingActive'
    | 'isStreamingActive'
    | 'isInferringActive'
    | 'lastAppendKey'
    | 'pendingAppends'
    | 'pendingStreamPayload'
    | 'pendingInferPayload'
  > {
    return {
      isCreatingSession: Boolean(state.isCreatingSession),
      isAppendingActive: Boolean(state.isAppendingActive),
      isStreamingActive: Boolean(state.isStreamingActive),
      isInferringActive: Boolean(state.isInferringActive),
      lastAppendKey: state.lastAppendKey ?? null,
      pendingAppends: state.pendingAppends ?? [],
      pendingStreamPayload: state.pendingStreamPayload ?? null,
      pendingInferPayload: state.pendingInferPayload ?? null,
    };
  }

  private resolveQueueTransition(basePatch: Partial<PromptApiBody>): {
    patch: Partial<PromptApiBody>;
    nextState: PromptApiBody;
    nextAppend: PromptApiAppendPayload | null;
    nextStream: PromptApiStreamPayload | null;
    nextInfer: PromptApiInferPayload | null;
  } {
    const mergedBase: PromptApiBody = {
      ...this.getEffectiveQueueState(),
      ...basePatch,
    };
    const isBusy = Boolean(
      mergedBase.isCreatingSession ||
        mergedBase.isAppendingActive ||
        mergedBase.isStreamingActive ||
        mergedBase.isInferringActive,
    );
    const idleTransition = isBusy
      ? {
          queueUpdates: {} as Partial<PromptApiBody>,
          nextAppend: null as PromptApiAppendPayload | null,
          nextStream: null as PromptApiStreamPayload | null,
          nextInfer: null as PromptApiInferPayload | null,
        }
      : this.resolveIdleQueueTransition(mergedBase);

    const nextState: PromptApiBody = {
      ...mergedBase,
      ...idleTransition.queueUpdates,
    };
    const patch: Partial<PromptApiBody> = {
      ...basePatch,
      ...this.extractQueueSnapshot(nextState),
    };

    return {
      patch,
      nextState,
      nextAppend: idleTransition.nextAppend,
      nextStream: idleTransition.nextStream,
      nextInfer: idleTransition.nextInfer,
    };
  }

  private resolveIdleQueueTransition(mergedBase: PromptApiBody): {
    queueUpdates: Partial<PromptApiBody>;
    nextAppend: PromptApiAppendPayload | null;
    nextStream: PromptApiStreamPayload | null;
    nextInfer: PromptApiInferPayload | null;
  } {
    const { remaining, nextAppend, nextAppendKey } = this.pickNextQueuedAppend(
      mergedBase.pendingAppends ?? [],
      mergedBase.lastAppendKey ?? null,
    );
    let queueUpdates: Partial<PromptApiBody> = {};
    let nextStream: PromptApiStreamPayload | null = null;
    let nextInfer: PromptApiInferPayload | null = null;

    if (nextAppend && nextAppendKey) {
      queueUpdates = {
        isAppendingActive: true,
        lastAppendKey: nextAppendKey,
        pendingAppends: remaining,
      };
    } else if (mergedBase.pendingStreamPayload) {
      nextStream = mergedBase.pendingStreamPayload;
      queueUpdates = {
        pendingAppends: remaining,
        isStreamingActive: true,
        pendingStreamPayload: null,
      };
    } else {
      const fallback = this.resolveIdleInferOrTrimUpdates(mergedBase, remaining);
      queueUpdates = fallback.queueUpdates;
      nextInfer = fallback.nextInfer;
    }

    return { queueUpdates, nextAppend, nextStream, nextInfer };
  }

  private pickNextQueuedAppend(
    pendingAppends: readonly PromptApiAppendPayload[],
    lastAppendKey: string | null,
  ): {
    remaining: PromptApiAppendPayload[];
    nextAppend: PromptApiAppendPayload | null;
    nextAppendKey: string | null;
  } {
    const remaining = [...pendingAppends];
    let nextAppend: PromptApiAppendPayload | null = null;
    let nextAppendKey: string | null = null;

    while (remaining.length > 0 && !nextAppend) {
      const candidate = remaining.shift()!;
      const candidateKey = candidate.resetDraftClone
        ? `draft-reset:${Date.now()}:${candidate.role ?? 'user'}:${candidate.content}`
        : `${candidate.useFreshClone ? 'draft' : 'active'}:${candidate.role ?? 'user'}:${candidate.content}`;
      if (!candidate.resetDraftClone && candidateKey === lastAppendKey) {
        console.log('[OffscreenPromptApi] 🧹 Descartando append duplicado en cola');
      } else {
        nextAppend = candidate;
        nextAppendKey = candidateKey;
      }
    }

    return { remaining, nextAppend, nextAppendKey };
  }

  private resolveIdleInferOrTrimUpdates(
    mergedBase: PromptApiBody,
    remaining: PromptApiAppendPayload[],
  ): {
    queueUpdates: Partial<PromptApiBody>;
    nextInfer: PromptApiInferPayload | null;
  } {
    let queueUpdates: Partial<PromptApiBody> = {};
    let nextInfer: PromptApiInferPayload | null = null;

    if (mergedBase.pendingInferPayload) {
      nextInfer = mergedBase.pendingInferPayload;
      queueUpdates = {
        pendingAppends: remaining,
        isInferringActive: true,
        pendingInferPayload: null,
      };
    } else if (remaining.length !== (mergedBase.pendingAppends ?? []).length) {
      queueUpdates = { pendingAppends: remaining };
    }

    return { queueUpdates, nextInfer };
  }

  private applyQueueTransition(basePatch: Partial<PromptApiBody>): void {
    const { patch, nextState, nextAppend, nextStream, nextInfer } =
      this.resolveQueueTransition(basePatch);
    OffscreenPromptApi.latestQueueState.set(this, this.extractQueueSnapshot(nextState));
    this.updateDisposition(patch);
    const dispatchNext = nextAppend
      ? () => this.executePromptAppend(nextAppend)
      : nextStream
        ? () => this.executePromptStream(nextStream)
        : nextInfer
          ? () => this.executePromptInfer(nextInfer)
          : null;
    if (dispatchNext) {
      void dispatchNext();
    }
  }

  private enqueueAppendRequest(payload: PromptApiAppendPayload): void {
    const cleanContent = sanitizeConversationalUrls(payload.content ?? '').trim();
    if (cleanContent) {
      this.enqueueNormalizedAppend({ ...payload, content: cleanContent });
    }
  }

  private enqueueNormalizedAppend(normalizedPayload: PromptApiAppendPayload): void {
    const existing = this.getEffectiveQueueState().pendingAppends ?? [];
    const lastQueued = existing[existing.length - 1];
    const isDuplicateOfTail = Boolean(
      !normalizedPayload.resetDraftClone &&
        lastQueued &&
        Boolean(lastQueued.useFreshClone) === Boolean(normalizedPayload.useFreshClone) &&
        (lastQueued.role ?? 'user') === (normalizedPayload.role ?? 'user') &&
        lastQueued.content === normalizedPayload.content,
    );
    if (isDuplicateOfTail) {
      console.log('[OffscreenPromptApi] 🧹 Descartando append duplicado consecutivo en cola');
    } else {
      this.applyQueueTransition({
        pendingAppends: [...existing, normalizedPayload],
      });
    }
  }

  private enqueueStreamRequest(payload: PromptApiStreamPayload): void {
    if (this.body?.activeAbortController) {
      try {
        this.body.activeAbortController.abort();
      } catch {
        // Ignore abort errors on already-settled controller
      }
    }
    this.applyQueueTransition({
      pendingStreamPayload: payload,
    });
  }

  private enqueueInferRequest(payload: PromptApiInferPayload): void {
    const usesEphemeralSession = Boolean(
      payload.imageDataUrl ||
        (payload.useFreshClone && typeof this.body?.baseSession?.clone === 'function'),
    );
    if (usesEphemeralSession) {
      void this.executePromptInfer(payload);
    } else {
      this.abortActiveAndQueueInfer(payload);
    }
  }

  private abortActiveAndQueueInfer(payload: PromptApiInferPayload): void {
    if (this.body?.activeAbortController) {
      try {
        this.body.activeAbortController.abort();
      } catch {
        // Ignore abort errors on already-settled controller
      }
    }
    this.applyQueueTransition({
      pendingInferPayload: payload,
    });
  }

  private notifyStreamIdle(): void {
    if (this.getEffectiveQueueState().isStreamingActive) {
      this.applyQueueTransition({
        isStreamingActive: false,
      });
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    if (!this.body?.isolatedBridge) {
      this.handleStorageCheckAvailability(signal);
      this.handleStorageDownload(signal);
      this.handleStorageCreateSession(signal as any);
      this.handleStorageInfer(signal as any);
      this.handleStorageStream(signal as any);
      this.handleStorageAppend(signal as any);
      this.handleStorageAbort(signal);
      this.handleStorageDestroy(signal);
    }
  }

  @onStorageChanged(PROMPT_API_BRIDGE_EVENTS.REQ_AVAILABILITY)
  private handleStorageCheckAvailability(_signal: Signal): void {
    void this.executeCheckAvailability();
  }

  @onStorageChanged(PROMPT_API_BRIDGE_EVENTS.REQ_DOWNLOAD)
  private handleStorageDownload(_signal: Signal): void {
    void this.executeDownload();
  }

  @onStorageChanged<PromptApiCreateSessionPayload>(PROMPT_API_BRIDGE_EVENTS.REQ_CREATE_SESSION)
  private handleStorageCreateSession(signal: Signal<PromptApiCreateSessionPayload>): void {
    void this.executeCreateSession(signal.value ?? {});
  }

  @onStorageChanged<PromptApiInferPayload>(PROMPT_API_BRIDGE_EVENTS.REQ_INFER)
  private handleStorageInfer(signal: Signal<PromptApiInferPayload>): void {
    if (signal.value) {
      this.enqueueInferRequest(signal.value);
    }
  }

  @onStorageChanged<PromptApiStreamPayload>(PROMPT_API_BRIDGE_EVENTS.REQ_STREAM)
  private handleStorageStream(signal: Signal<PromptApiStreamPayload>): void {
    if (signal.value) {
      this.enqueueStreamRequest(signal.value);
    }
  }

  @onStorageChanged<PromptApiAppendPayload>(PROMPT_API_BRIDGE_EVENTS.REQ_APPEND)
  private handleStorageAppend(signal: Signal<PromptApiAppendPayload>): void {
    if (signal.value) {
      this.enqueueAppendRequest(signal.value);
    }
  }

  @onStorageChanged(PROMPT_API_BRIDGE_EVENTS.REQ_ABORT)
  private handleStorageAbort(signal: Signal): void {
    this.handleAbort(signal);
  }

  @onStorageChanged(PROMPT_API_BRIDGE_EVENTS.REQ_DESTROY)
  private handleStorageDestroy(_signal: Signal): void {
    this.destroyActiveSession();
  }

  // --- Handlers de entrada directos ---

  private handleCheckAvailability(_signal: Signal): void {
    void this.executeCheckAvailability();
  }

  private handleDownload(_signal: Signal): void {
    void this.executeDownload();
  }

  private handleCreateSession(signal: Signal): void {
    const payload = this.extractPayload<PromptApiCreateSessionPayload>(signal.value);
    void this.executeCreateSession(payload ?? {});
  }

  private handleInfer(signal: Signal): void {
    const payload = this.extractPayload<PromptApiInferPayload>(signal.value);
    if (payload) {
      this.enqueueInferRequest(payload);
    }
  }

  private handleStream(signal: Signal): void {
    const payload = this.extractPayload<PromptApiStreamPayload>(signal.value);
    if (payload) {
      this.enqueueStreamRequest(payload);
    }
  }

  private handleAppend(signal: Signal): void {
    const payload = this.extractPayload<PromptApiAppendPayload>(signal.value);
    if (payload) {
      this.enqueueAppendRequest(payload);
    }
  }

  private destroySessionInstance(session: any): void {
    if (session) {
      try {
        session.destroy?.();
      } catch {
        // Ignore destroy errors on already-settled session
      }
    }
  }

  private handleAbort(_signal: Signal): void {
    console.log('[OffscreenPromptApi] 🛑 Abortando inferencia/stream activo en Prompt API...');
    if (this.body?.activeAbortController) {
      try {
        this.body.activeAbortController.abort();
      } catch {
        // Ignorar
      }
    }
    this.destroySessionInstance(this.body?.draftCloneSession);
    const remainingActiveAppends = (this.body?.pendingAppends ?? []).filter(
      (item) => !item.useFreshClone,
    );
    this.applyQueueTransition({
      activeAbortController: null,
      draftCloneSession: null,
      draftCloneEpoch: (this.body?.draftCloneEpoch ?? 0) + 1,
      pendingAppends: remainingActiveAppends,
      isStreamingActive: false,
      pendingStreamPayload: null,
      pendingInferPayload: null,
    });
  }

  private handleDestroy(signal: Signal): void {
    this.destroyActiveSession();
  }

  // --- Operaciones Nativas Chrome Built-in AI ---

  private getLanguageModelApi(): any {
    let api: any = undefined;
    if (typeof globalThis !== 'undefined') {
      api = (globalThis as any).LanguageModel || (globalThis as any).ai?.languageModel;
    }
    if (!api && typeof window !== 'undefined') {
      api = (window as any).LanguageModel || (window as any).ai?.languageModel;
    }
    return api;
  }

  private resolveLanguage(lang?: string): string {
    const raw = lang || (typeof navigator !== 'undefined' ? navigator.language : 'es');
    const primary = raw.split('-')[0].toLowerCase();
    const supported = ['de', 'en', 'es', 'fr', 'ja'];
    return supported.includes(primary) ? primary : 'es';
  }

  private mapAvailabilityStatus(raw?: string): PromptApiAvailability {
    let availability: PromptApiAvailability = PromptApiAvailability.NO;
    if (raw === 'readily' || raw === 'available') {
      availability = PromptApiAvailability.READILY;
    } else if (
      raw === 'after-download' ||
      raw === 'downloadable' ||
      raw === 'downloading'
    ) {
      availability = PromptApiAvailability.AFTER_DOWNLOAD;
    }
    return availability;
  }

  private async checkAvailability(): Promise<PromptApiAvailability> {
    const lmApi = this.getLanguageModelApi();
    let availability: PromptApiAvailability = PromptApiAvailability.NO;

    const targetLang = this.resolveLanguage();
    const expectedOptions = {
      expectedInputs: [{ type: 'text', languages: [targetLang] }],
      expectedOutputs: [{ type: 'text', languages: [targetLang] }],
    };

    if (lmApi?.availability) {
      let result: string;
      try {
        result = await lmApi.availability(expectedOptions);
      } catch {
        result = await lmApi.availability();
      }
      availability = this.mapAvailabilityStatus(result);
    } else if (lmApi?.capabilities) {
      const caps = await lmApi.capabilities();
      availability = this.mapAvailabilityStatus(caps?.available);
    }

    return availability;
  }

  private publishAvailability(availability: PromptApiAvailability): void {
    const res: PromptApiAvailabilityResult = {
      availability,
      supported: availability !== PromptApiAvailability.NO,
      timestamp: Date.now(),
    };

    this.updateDisposition({
      availability,
      lastAvailabilityResult: res,
      availabilityEventId: (this.body?.availabilityEventId ?? 0) + 1,
    });
  }

  private async executeCheckAvailability(): Promise<void> {
    try {
      const availability = await this.checkAvailability();
      this.publishAvailability(availability);
    } catch (err: any) {
      this.publishError({
        operation: 'check-availability',
        message: err?.message ?? 'Fallo al verificar disponibilidad de Prompt API',
        code: 'PROMPT_API_UNAVAILABLE',
      });
    }
  }

  private publishDownloadProgress(
    loaded: number,
    total: number,
    percentage: number,
    clearSession: boolean = false,
  ): void {
    const progressRes = { loaded, total, percentage };
    this.updateDisposition({
      ...(clearSession
        ? {
            activeSession: null,
            systemInstruction: undefined,
            initialPromptsSignature: undefined,
            sessionLanguage: undefined,
          }
        : {}),
      downloadProgress: percentage,
      lastProgressResult: progressRes,
      progressEventId: (this.body?.progressEventId ?? 0) + 1,
    });
  }

  private async downloadModel(lmApi: any, targetLang: string): Promise<void> {
    const probeSession = await lmApi.create({
      expectedInputs: [{ type: 'text', languages: [targetLang] }],
      expectedOutputs: [{ type: 'text', languages: [targetLang] }],
      monitor: (m: any) => {
        m.addEventListener('downloadprogress', (e: any) => {
          const loaded = Number(e.loaded ?? 0);
          const total = Number(e.total ?? 1);
          const percentage =
            total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
          this.publishDownloadProgress(loaded, total, percentage);
        });
      },
    });

    try {
      probeSession.destroy?.();
    } catch {
      // Ignorar
    }
  }

  private async executeDownload(): Promise<void> {
    try {
      const lmApi = this.getLanguageModelApi();
      if (!lmApi?.create) {
        throw new Error('Chrome Built-in AI LanguageModel no está disponible en este entorno');
      }

      const availability = await this.checkAvailability();
      if (availability === PromptApiAvailability.READILY) {
        this.publishDownloadProgress(100, 100, 100);
      } else {
        await this.downloadModel(lmApi, this.resolveLanguage());
        this.publishDownloadProgress(100, 100, 100, true);
      }
    } catch (err: any) {
      this.emitDownloadError(err);
    }
  }

  private emitDownloadError(err: any): void {
    this.publishError({
      operation: 'download',
      message: err?.message ?? 'Fallo al descargar modelo Gemini Nano',
      code: 'DOWNLOAD_FAILED',
    });
  }

  private publishError(errRes: PromptApiErrorResult): void {
    this.updateDisposition({
      lastError: errRes,
      errorEventId: (this.body?.errorEventId ?? 0) + 1,
    });
  }

  private computeInitialPromptsSignature(
    initialPrompts?: Array<{ role: string; content: string }>,
  ): string {
    let signature = '';
    if (initialPrompts && initialPrompts.length > 0) {
      signature = JSON.stringify(initialPrompts);
    }
    return signature;
  }

  private async appendSeedPromptsToSession(
    sessionInstance: any,
    seedPrompts?: PromptApiInitialMessage[],
  ): Promise<void> {
    const rawValid = (seedPrompts ?? []).filter(
      (m) => m && (m.role === 'user' || m.role === 'assistant') && m.content.trim().length > 0,
    );
    const normalizedSeeds: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    for (const item of rawValid) {
      const role = item.role === 'assistant' ? 'assistant' : 'user';
      const content = item.content.trim();
      const prev = normalizedSeeds[normalizedSeeds.length - 1];
      if (prev && prev.role === role) {
        prev.content = `${prev.content}\n${content}`;
      } else {
        normalizedSeeds.push({ role, content });
      }
    }

    if (normalizedSeeds.length > 0 && typeof sessionInstance?.append === 'function') {
      await this.appendSeedBatchWithFallback(sessionInstance, normalizedSeeds);
    }
  }

  private async appendSeedBatchWithFallback(
    sessionInstance: any,
    normalizedSeeds: Array<{ role: 'user' | 'assistant'; content: string }>,
  ): Promise<void> {
    try {
      await sessionInstance.append(normalizedSeeds);
    } catch (batchErr: any) {
      if (batchErr?.name === 'InvalidStateError') {
        throw batchErr;
      }
      for (const msg of normalizedSeeds) {
        await this.appendSingleSeedWithFallback(sessionInstance, msg);
      }
    }
  }

  private async appendSingleSeedWithFallback(
    sessionInstance: any,
    msg: { role: 'user' | 'assistant'; content: string },
  ): Promise<void> {
    try {
      await sessionInstance.append([msg]);
    } catch (singleErr: any) {
      if (singleErr?.name === 'InvalidStateError') {
        throw singleErr;
      }
      try {
        await sessionInstance.append(msg);
      } catch (finalErr: any) {
        if (finalErr?.name === 'InvalidStateError') {
          throw finalErr;
        }
        console.warn(
          `[OffscreenPromptApi] ⚠️ No se pudo hidratar seedPrompt (${finalErr?.name ?? singleErr?.name ?? 'DOMException'}: ${finalErr?.message ?? singleErr?.message ?? 'append failed'})`,
        );
      }
    }
  }

  private async createSession(
    payload: PromptApiCreateSessionPayload,
    emitSignals: boolean = true,
  ): Promise<void> {
    if (payload.isolatedBridge !== undefined) {
      this.updateDisposition({ isolatedBridge: payload.isolatedBridge });
    }
    const targetLang = this.resolveLanguage(payload.language);
    const incomingSignature = this.computeInitialPromptsSignature(payload.initialPrompts);

    const canCloneFromBase =
      Boolean(payload.cloneFromBase) &&
      !payload.resetBase &&
      Boolean(this.body?.baseSession) &&
      typeof this.body?.baseSession?.clone === 'function' &&
      (!payload.systemInstruction || this.body?.systemInstruction === payload.systemInstruction) &&
      (!incomingSignature || this.body?.initialPromptsSignature === incomingSignature);

    const canReuseSession =
      !canCloneFromBase &&
      Boolean(this.body?.activeSession) &&
      !payload.force &&
      !payload.resetBase &&
      (!payload.systemInstruction || this.body?.systemInstruction === payload.systemInstruction);

    const clonedFromBaseOk = canCloneFromBase
      ? await this.tryCloneSessionFromBase(payload, emitSignals)
      : false;

    if (canReuseSession) {
      this.reuseActiveSession(payload, emitSignals);
    } else if (!clonedFromBaseOk) {
      await this.recreateBaseAndActiveSession(payload, targetLang, incomingSignature, emitSignals);
    }
  }

  private async tryCloneSessionFromBase(
    payload: PromptApiCreateSessionPayload,
    emitSignals: boolean,
  ): Promise<boolean> {
    let clonedFromBaseOk = false;
    const prevActive = this.body?.activeSession;
    const base = this.body!.baseSession;

    console.log('[OffscreenPromptApi] 🧬 Clonando sesión limpia desde baseSession inmaculada...');
    try {
      const clonedSession = await base.clone();
      await this.appendSeedPromptsToSession(clonedSession, payload.seedPrompts);
      this.attachQuotaListener(clonedSession);

      if (prevActive && prevActive !== base) {
        this.destroySessionInstance(prevActive);
      }

      const sessionCreatedRes: PromptApiSessionCreatedResult | undefined = emitSignals
        ? {
            created: true,
            timestamp: Date.now(),
            requestId: payload.requestId,
          }
        : undefined;

      this.updateDisposition({
        activeSession: clonedSession,
        lastSeedPrompts: payload.seedPrompts ?? [],
        lastAppendKey: null,
        lastQuotaResult: undefined,
        ...(sessionCreatedRes
          ? {
              lastSessionCreatedResult: sessionCreatedRes,
              sessionCreatedEventId: (this.body?.sessionCreatedEventId ?? 0) + 1,
            }
          : {}),
      });
      clonedFromBaseOk = true;
    } catch (cloneErr) {
      console.warn(
        '[OffscreenPromptApi] ⚠️ baseSession destruida al intentar clonar; se recreará desde cero:',
        cloneErr,
      );
      this.updateDisposition({
        activeSession: null,
        baseSession: null,
      });
    }
    return clonedFromBaseOk;
  }

  private reuseActiveSession(
    payload: PromptApiCreateSessionPayload,
    emitSignals: boolean,
  ): void {
    console.log(
      '[OffscreenPromptApi] ℹ️ Sesión ya activa en LanguageModel con directivas compatibles. Reutilizando instancia existente sin recrear.',
    );
    if (emitSignals) {
      const res: PromptApiSessionCreatedResult = {
        created: true,
        timestamp: Date.now(),
        requestId: payload.requestId,
      };
      this.updateDisposition({
        lastSessionCreatedResult: res,
        sessionCreatedEventId: (this.body?.sessionCreatedEventId ?? 0) + 1,
      });
    }
  }

  private async recreateBaseAndActiveSession(
    payload: PromptApiCreateSessionPayload,
    targetLang: string,
    incomingSignature: string | undefined,
    emitSignals: boolean,
  ): Promise<void> {
    const prevActive = this.body?.activeSession;
    const prevBase = this.body?.baseSession;
    const prevDraft = this.body?.draftCloneSession;
    this.updateDisposition({
      activeSession: null,
      baseSession: null,
      draftCloneSession: null,
      draftCloneEpoch: (this.body?.draftCloneEpoch ?? 0) + 1,
    });
    this.destroySessionInstance(prevDraft);
    this.destroySessionInstance(prevActive);
    if (prevBase && prevBase !== prevActive) {
      this.destroySessionInstance(prevBase);
    }

    const lmApi = this.getLanguageModelApi();
    if (!lmApi?.create) {
      throw new Error('Chrome Built-in AI LanguageModel no está disponible en este entorno');
    }

    const baseOptions = {
      expectedInputs: [{ type: 'text', languages: [targetLang] }],
      expectedOutputs: [{ type: 'text', languages: [targetLang] }],
      temperature: payload.temperature ?? 0.62,
      topK: payload.topK ?? 30,
    };

    const fewShotTurns = (payload.initialPrompts ?? []).filter((m) => m.role !== 'system');
    const systemTurns = payload.systemInstruction
      ? [{ role: 'system' as const, content: payload.systemInstruction }]
      : [];

    console.log('[OffscreenPromptApi] 🏗️ Creando sesión de LanguageModel coordinada por LLM:', {
      language: targetLang,
      temperature: baseOptions.temperature,
      topK: baseOptions.topK,
      fewShotCount: fewShotTurns.length,
      hasSystemInstruction: systemTurns.length > 0,
    });

    const baseSession = await this.createBaseModelSession(
      lmApi,
      baseOptions,
      payload.systemInstruction,
      fewShotTurns,
      [...systemTurns, ...fewShotTurns],
    );

    const sessionInstance =
      typeof baseSession.clone === 'function' ? await baseSession.clone() : baseSession;
    await this.appendSeedPromptsToSession(sessionInstance, payload.seedPrompts);
    this.attachQuotaListener(sessionInstance);

    const hasSeedHydration = (payload.seedPrompts?.length ?? 0) > 0;
    if (emitSignals && !hasSeedHydration) {
      await this.warmupClonedBaseSessionIfNeeded(baseSession);
    }

    const sessionCreatedRes: PromptApiSessionCreatedResult | undefined = emitSignals
      ? {
          created: true,
          timestamp: Date.now(),
          requestId: payload.requestId,
        }
      : undefined;

    this.updateDisposition({
      activeSession: sessionInstance,
      baseSession,
      systemInstruction: payload.systemInstruction,
      initialPromptsSignature: incomingSignature,
      lastSeedPrompts: payload.seedPrompts ?? [],
      sessionLanguage: targetLang,
      lastQuotaResult: undefined,
      ...(sessionCreatedRes
        ? {
            lastSessionCreatedResult: sessionCreatedRes,
            sessionCreatedEventId: (this.body?.sessionCreatedEventId ?? 0) + 1,
          }
        : {}),
    });
  }

  private async createBaseModelSession(
    lmApi: any,
    baseOptions: Record<string, unknown>,
    systemInstruction: string | undefined,
    fewShotTurns: PromptApiInitialMessage[],
    combinedInitialPrompts: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  ): Promise<any> {
    let baseSession: any;
    if (combinedInitialPrompts.length > 0) {
      try {
        baseSession = await lmApi.create({
          ...baseOptions,
          initialPrompts: combinedInitialPrompts,
        });
      } catch {
        baseSession = await this.createBaseSessionWithSystemPromptFallback(
          lmApi,
          baseOptions,
          systemInstruction,
          fewShotTurns,
        );
      }
    } else {
      baseSession = await lmApi.create(baseOptions);
    }
    return baseSession;
  }

  private async createBaseSessionWithSystemPromptFallback(
    lmApi: any,
    baseOptions: Record<string, unknown>,
    systemInstruction: string | undefined,
    fewShotTurns: PromptApiInitialMessage[],
  ): Promise<any> {
    let baseSession: any;
    try {
      baseSession = await lmApi.create({
        ...baseOptions,
        systemPrompt: systemInstruction,
        ...(fewShotTurns.length > 0 ? { initialPrompts: fewShotTurns } : {}),
      });
    } catch {
      baseSession = await lmApi.create({
        ...baseOptions,
        systemPrompt: systemInstruction,
      });
    }
    return baseSession;
  }

  private async warmupClonedBaseSessionIfNeeded(baseSession: any): Promise<void> {
    try {
      console.log('[OffscreenPromptApi] 🔥 Calentando sesión de LanguageModel sobre clon efímero...');
      if (typeof baseSession.clone === 'function') {
        const warmClone = await baseSession.clone();
        try {
          await warmClone.append?.([{ role: 'user', content: 'Hola' }]);
        } finally {
          this.destroySessionInstance(warmClone);
        }
      }
      console.log('[OffscreenPromptApi] ⚡ Sesión calentada con historial inmaculado');
    } catch (warmupErr) {
      console.warn('[OffscreenPromptApi] Advertencia en warmup de sesión:', warmupErr);
    }
  }

  private static readonly inFlightCreateSessions = new WeakMap<
    OffscreenPromptApi,
    { key: string; promise: Promise<void> }
  >();

  private buildCreateKey(payload: PromptApiCreateSessionPayload): string {
    const targetLang = this.resolveLanguage(payload.language);
    const incomingSignature = this.computeInitialPromptsSignature(payload.initialPrompts);
    const seedSignature = this.computeInitialPromptsSignature(payload.seedPrompts);
    return `${targetLang}|${payload.systemInstruction ?? ''}|${incomingSignature ?? ''}|${seedSignature ?? ''}|${Boolean(payload.cloneFromBase)}|${Boolean(payload.resetBase)}`;
  }

  private async runTrackedCreateSession(
    payload: PromptApiCreateSessionPayload,
    emitSignals: boolean,
  ): Promise<void> {
    const createKey = this.buildCreateKey(payload);
    const waitedMatching = await this.waitForExistingCreateSession(createKey);

    if (!waitedMatching || !this.body?.activeSession) {
      await this.launchTrackedCreateSession(payload, createKey, emitSignals, waitedMatching);
    }
  }

  private async waitForExistingCreateSession(createKey: string): Promise<boolean> {
    const existing = OffscreenPromptApi.inFlightCreateSessions.get(this);
    let waitedMatching = false;

    if (existing && existing.key === createKey) {
      console.log(
        '[OffscreenPromptApi] ⏳ Sesión ya creándose en vuelo con las mismas directivas. Reutilizando promesa...',
      );
      await existing.promise;
      waitedMatching = true;
    } else if (existing) {
      console.log(
        '[OffscreenPromptApi] ⏳ Esperando a que finalice creación de sesión en curso antes de recrear...',
      );
      await existing.promise.catch(() => {});
    }
    return waitedMatching;
  }

  private async launchTrackedCreateSession(
    payload: PromptApiCreateSessionPayload,
    createKey: string,
    emitSignals: boolean,
    waitedMatching: boolean,
  ): Promise<void> {
    const concurrent = OffscreenPromptApi.inFlightCreateSessions.get(this);
    if (concurrent) {
      await concurrent.promise.catch(() => {});
    }
    if (!waitedMatching || !this.body?.activeSession) {
      this.applyQueueTransition({ isCreatingSession: true });
      const createPromise = this.createSession(payload, emitSignals).finally(() => {
        this.applyQueueTransition({
          isCreatingSession: false,
        });
        const current = OffscreenPromptApi.inFlightCreateSessions.get(this);
        if (current?.promise === createPromise) {
          OffscreenPromptApi.inFlightCreateSessions.delete(this);
        }
      });
      OffscreenPromptApi.inFlightCreateSessions.set(this, {
        key: createKey,
        promise: createPromise,
      });
      await createPromise;
    }
  }

  private async executeCreateSession(payload: PromptApiCreateSessionPayload): Promise<void> {
    try {
      const hadInFlight = Boolean(OffscreenPromptApi.inFlightCreateSessions.get(this));
      await this.runTrackedCreateSession(payload, true);
      if (hadInFlight && this.body?.activeSession && !this.body?.sessionCreatedEventId) {
        const res: PromptApiSessionCreatedResult = {
          created: true,
          timestamp: Date.now(),
          requestId: payload.requestId,
        };
        this.updateDisposition({
          lastSessionCreatedResult: res,
          sessionCreatedEventId: (this.body?.sessionCreatedEventId ?? 0) + 1,
        });
      }
    } catch (err: any) {
      this.publishError({
        operation: 'create-session',
        message: err?.message ?? 'Fallo al crear sesión de LanguageModel',
        code: 'CREATE_SESSION_FAILED',
        requestId: payload.requestId,
      });
    }
  }

  private assertActiveSession(): void {
    if (!this.body?.activeSession) {
      throw new Error('No hay sesión activa de LanguageModel en Prompt API');
    }
  }

  private abortPreviousController(): AbortController {
    if (this.body?.activeAbortController) {
      try {
        this.body.activeAbortController.abort();
      } catch {
        // Ignorar
      }
    }
    return new AbortController();
  }

  private resolveStreamingOptions(
    payload: PromptApiStreamPayload,
    abortSignal: AbortSignal,
  ): Record<string, unknown> {
    const options: Record<string, unknown> = {
      signal: abortSignal,
    };
    if (payload.responseConstraint) {
      options.responseConstraint = payload.responseConstraint;
    }
    if (payload.responseConstraint && payload.omitResponseConstraintInput !== undefined) {
      options.omitResponseConstraintInput = payload.omitResponseConstraintInput;
    }
    return options;
  }

  private dispatchNativeStream(
    prompt: string,
    options: Record<string, unknown>,
    sessionOverride?: any,
  ): ReadableStream<string> {
    const cleanPrompt = sanitizeConversationalUrls(prompt).trim() || prompt;
    const targetSession = sessionOverride ?? this.body!.activeSession;
    const rawStream = targetSession.promptStreaming(cleanPrompt, options);
    let chunkCount = 0;
    let totalChars = 0;

    const loggingStream = new TransformStream<string, string>({
      transform(chunk, controller) {
        chunkCount++;
        const str = String(chunk ?? '');
        totalChars += str.length;
        controller.enqueue(chunk);
      },
      flush() {
        console.log(`[OffscreenPromptApi] 🏁 Stream nativo completado. Total chunks: ${chunkCount}, Total caracteres: ${totalChars}`);
      },
    });

    return rawStream.pipeThrough(loggingStream);
  }

  private async handleStreamError(
    err: any,
    requestId?: string,
    abortSignal?: AbortSignal,
  ): Promise<void> {
    if (err?.name === 'AbortError' || abortSignal?.aborted) {
      console.log('[OffscreenPromptApi] ⏹️ Stream de Prompt API abortado intencionadamente.');
    } else {
      const errDetail = err instanceof Error || err?.name
        ? `${err?.name ?? 'Error'}: ${err?.message ?? String(err)}`
        : String(err);
      console.error(`[OffscreenPromptApi] ❌ Error durante streaming nativo en Prompt API (${errDetail}):`, err);
      this.publishError({
        operation: 'stream',
        message: err?.message ?? 'Error durante streaming en Prompt API',
        code: err?.name || 'STREAM_FAILED',
        requestId,
      });
    }
  }

  private async executePromptInfer(payload: PromptApiInferPayload): Promise<void> {
    let abortController: AbortController | null = null;
    let inferSession: any = null;
    let ephemeralClone = false;

    try {
      abortController = this.abortPreviousController();
      this.updateDisposition({ activeAbortController: abortController });

      const resolved = await this.resolveInferSession(payload);
      inferSession = resolved.session;
      ephemeralClone = resolved.ephemeralClone;

      const options = this.buildInferOptions(payload, abortController.signal);
      const promptStart = performance.now();
      const responseText = await this.runInferPromptCall(inferSession, payload, options);
      const promptMs = performance.now() - promptStart;

      console.log(
        `[OffscreenPromptApi] ⏱️ Métricas inferencia puntual: cloneMs=${resolved.cloneMs.toFixed(1)}ms | promptMs=${promptMs.toFixed(1)}ms | totalMs=${(resolved.cloneMs + promptMs).toFixed(1)}ms | chars=${responseText.length} | text=${responseText.replace(/\s+/g, ' ').slice(0, 160)}`,
      );

      this.publishLocalHybridStatus();
      this.updateDisposition({
        lastInferredResult: { text: responseText, requestId: payload.requestId },
        inferredEventId: (this.body?.inferredEventId ?? 0) + 1,
      });
    } catch (err: any) {
      this.handleInferError(err, payload.requestId, abortController?.signal);
    } finally {
      this.cleanupInferSession(ephemeralClone, inferSession, abortController);
    }
  }

  private async resolveInferSession(
    payload: PromptApiInferPayload,
  ): Promise<{ session: any; ephemeralClone: boolean; cloneMs: number }> {
    let resolved: { session: any; ephemeralClone: boolean; cloneMs: number };

    if (payload.imageDataUrl) {
      resolved = await this.createMultimodalVisionSession(payload);
    } else if (payload.useFreshClone && typeof this.body?.baseSession?.clone === 'function') {
      console.log('[OffscreenPromptApi] 🧬 Clonando sesión efímera desde baseSession para inferencia puntual...');
      const cloneStart = performance.now();
      const session = await this.body.baseSession.clone();
      resolved = { session, ephemeralClone: true, cloneMs: performance.now() - cloneStart };
    } else {
      this.assertActiveSession();
      resolved = { session: this.body!.activeSession, ephemeralClone: false, cloneMs: 0 };
    }

    return resolved;
  }

  private async createMultimodalVisionSession(
    payload: PromptApiInferPayload,
  ): Promise<{ session: any; ephemeralClone: boolean; cloneMs: number }> {
    const lmApi = this.getLanguageModelApi();
    if (!lmApi?.create) {
      throw new Error('Chrome Built-in AI LanguageModel no está disponible para visión');
    }
    const targetLang = (payload.language ?? this.body?.sessionLanguage ?? 'es')
      .split('-')[0]
      .toLowerCase();
    const createStart = performance.now();
    const session = await lmApi.create({
      expectedInputs: [{ type: 'text', languages: [targetLang] }, { type: 'image' }],
      expectedOutputs: [{ type: 'text', languages: [targetLang] }],
      temperature: payload.temperature ?? 0.2,
      topK: payload.topK ?? 10,
      ...(payload.systemInstruction
        ? { initialPrompts: [{ role: 'system', content: payload.systemInstruction }] }
        : {}),
    });
    return {
      session,
      ephemeralClone: true,
      cloneMs: performance.now() - createStart,
    };
  }

  private buildInferOptions(
    payload: PromptApiInferPayload,
    signal: AbortSignal,
  ): Record<string, unknown> {
    const options: Record<string, unknown> = { signal };
    if (payload.responseConstraint) {
      options.responseConstraint = payload.responseConstraint;
    }
    if (payload.responseConstraint && payload.omitResponseConstraintInput !== undefined) {
      options.omitResponseConstraintInput = payload.omitResponseConstraintInput;
    }
    return options;
  }

  private async runInferPromptCall(
    inferSession: any,
    payload: PromptApiInferPayload,
    options: Record<string, unknown>,
  ): Promise<string> {
    let responseText: string;
    if (payload.imageDataUrl) {
      const imageBlob = await (await fetch(payload.imageDataUrl)).blob();
      responseText = await inferSession.prompt(
        [
          {
            role: 'user',
            content: [
              { type: 'text', value: payload.prompt },
              { type: 'image', value: imageBlob },
            ],
          },
        ],
        options,
      );
    } else {
      responseText = await inferSession.prompt(payload.prompt, options);
    }
    return responseText;
  }

  private handleInferError(
    err: any,
    requestId?: string,
    abortSignal?: AbortSignal,
  ): void {
    if (err?.name === 'AbortError' || abortSignal?.aborted) {
      console.log('[OffscreenPromptApi] ⏹️ Inferencia puntual abortada intencionadamente.');
    } else {
      this.publishError({
        operation: 'infer',
        message: err?.message ?? 'Error ejecutando inferencia en Prompt API',
        code: 'INFER_FAILED',
        requestId,
      });
    }
  }

  private cleanupInferSession(
    ephemeralClone: boolean,
    inferSession: any,
    abortController: AbortController | null,
  ): void {
    if (ephemeralClone && inferSession) {
      this.destroySessionInstance(inferSession);
    }
    if (this.body?.activeAbortController === abortController) {
      this.updateDisposition({ activeAbortController: null });
    }
    if (!ephemeralClone && this.body?.isInferringActive) {
      this.applyQueueTransition({
        isInferringActive: false,
      });
    }
  }

  private async executePromptAppend(payload: PromptApiAppendPayload): Promise<void> {
    const cleanContent = sanitizeConversationalUrls(payload.content).trim() || payload.content;
    try {
      if (payload.useFreshClone) {
        await this.executeDraftCloneAppend(payload, cleanContent);
      } else {
        await this.executeActiveSessionAppend(payload, cleanContent);
      }
    } catch (err: any) {
      this.handlePromptAppendError(err, Boolean(payload.useFreshClone));
    } finally {
      this.applyQueueTransition({
        isAppendingActive: false,
      });
    }
  }

  private async executeDraftCloneAppend(
    payload: PromptApiAppendPayload,
    cleanContent: string,
  ): Promise<void> {
    const draftSession =
      typeof this.body?.baseSession?.clone === 'function'
        ? await this.ensureDraftCloneSessionForAppend(Boolean(payload.resetDraftClone))
        : null;
    if (draftSession && typeof draftSession.append === 'function') {
      console.log('[OffscreenPromptApi] ➕ draftCloneSession.append con contenido:', cleanContent);
      await this.appendTurnWithFallback(draftSession, payload.role ?? 'user', cleanContent);
    }
  }

  private async ensureDraftCloneSessionForAppend(resetDraftClone: boolean): Promise<any> {
    const startEpoch = this.body?.draftCloneEpoch ?? 0;
    let draftSession = this.body?.draftCloneSession ?? null;
    if (resetDraftClone && draftSession) {
      this.destroySessionInstance(draftSession);
      draftSession = null;
      this.updateDisposition({ draftCloneSession: null });
    }
    if (!draftSession && this.body?.baseSession?.clone) {
      console.log(
        '[OffscreenPromptApi] 🧬 Clonando draftCloneSession desde baseSession para append incremental...',
      );
      const clonedDraft = await this.body.baseSession.clone();
      draftSession = this.adoptClonedDraftIfEpochMatches(clonedDraft, startEpoch);
    }
    return draftSession;
  }

  private adoptClonedDraftIfEpochMatches(clonedDraft: any, startEpoch: number): any {
    let result: any = null;
    if ((this.body?.draftCloneEpoch ?? 0) !== startEpoch) {
      this.destroySessionInstance(clonedDraft);
    } else {
      result = clonedDraft;
      this.updateDisposition({ draftCloneSession: clonedDraft });
    }
    return result;
  }

  private async executeActiveSessionAppend(
    payload: PromptApiAppendPayload,
    cleanContent: string,
  ): Promise<void> {
    this.assertActiveSession();
    console.log('[OffscreenPromptApi] ➕ session.append con contenido:', cleanContent);
    if (typeof this.body?.activeSession?.append === 'function') {
      await this.appendTurnWithFallback(this.body.activeSession, payload.role ?? 'user', cleanContent);
      this.emitQuotaSnapshot(false);
    }
  }

  private async appendTurnWithFallback(
    sessionInstance: any,
    role: string,
    cleanContent: string,
  ): Promise<void> {
    try {
      await sessionInstance.append([{ role, content: cleanContent }]);
    } catch {
      await sessionInstance.append({ role, content: cleanContent });
    }
  }

  private handlePromptAppendError(err: any, useFreshClone: boolean): void {
    if (useFreshClone) {
      console.warn('[OffscreenPromptApi] ⚠️ Error ejecutando append en draftCloneSession; descartando clon borrador:', err);
      this.destroySessionInstance(this.body?.draftCloneSession);
      this.updateDisposition({ draftCloneSession: null });
    } else {
      console.warn('[OffscreenPromptApi] Error ejecutando append en session:', err);
      this.publishError({
        operation: 'append',
        message: err?.message ?? 'Fallo en append de session',
        code: 'SESSION_APPEND_FAILED',
      });
    }
  }

  private async recoverStreamReaderAfterFailure(
    prompt: string,
    options: Record<string, unknown>,
    preferFullRecreate: boolean,
    abortSignal?: AbortSignal,
  ): Promise<{
    reader: ReadableStreamDefaultReader<string>;
    firstRead: ReadableStreamReadResult<string>;
  }> {
    if (abortSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const inFlightCreate = OffscreenPromptApi.inFlightCreateSessions.get(this);
    if (inFlightCreate) {
      await inFlightCreate.promise.catch(() => {});
    }
    if (abortSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const sanitizedRetryPrompt = prompt.replace(/https?:\/\/\S+/gi, '').trim() || prompt;
    const canTryClone = !preferFullRecreate && typeof this.body?.baseSession?.clone === 'function';
    const clonedResult = canTryClone
      ? await this.tryRecoverStreamViaClone(sanitizedRetryPrompt, options, abortSignal)
      : null;

    const result =
      clonedResult ??
      (await this.recreateAndDispatchStreamReader(sanitizedRetryPrompt, options, abortSignal));
    return result;
  }

  private async tryRecoverStreamViaClone(
    sanitizedRetryPrompt: string,
    options: Record<string, unknown>,
    abortSignal?: AbortSignal,
  ): Promise<{
    reader: ReadableStreamDefaultReader<string>;
    firstRead: ReadableStreamReadResult<string>;
  } | null> {
    let result: {
      reader: ReadableStreamDefaultReader<string>;
      firstRead: ReadableStreamReadResult<string>;
    } | null = null;
    let cloneReader: ReadableStreamDefaultReader<string> | null = null;
    const onAbortCloneRead = () => {
      void cloneReader?.cancel('ABORTED').catch(() => {});
    };
    abortSignal?.addEventListener('abort', onAbortCloneRead, { once: true });

    try {
      const prevActive = this.body?.activeSession;
      const base = this.body!.baseSession;
      if (prevActive && prevActive !== base) {
        this.destroySessionInstance(prevActive);
      }
      const clonedSession = await base.clone();
      this.throwIfAbortedAndDestroy(abortSignal, clonedSession);
      await this.appendSeedPromptsToSession(clonedSession, this.body?.lastSeedPrompts);
      this.throwIfAbortedAndDestroy(abortSignal, clonedSession);
      this.attachQuotaListener(clonedSession);
      this.updateDisposition({ activeSession: clonedSession, lastQuotaResult: undefined });
      cloneReader = this.dispatchNativeStream(sanitizedRetryPrompt, options).getReader();
      const firstRead = await cloneReader.read();
      result = { reader: cloneReader, firstRead };
    } catch (cloneErr: any) {
      void cloneReader?.cancel('ABORTED').catch(() => {});
      if (abortSignal?.aborted || cloneErr?.name === 'AbortError') {
        throw cloneErr;
      }
      console.warn('[OffscreenPromptApi] ⚠️ clone() falló durante recuperación de stream:', cloneErr);
      result = null;
    } finally {
      abortSignal?.removeEventListener('abort', onAbortCloneRead);
    }
    return result;
  }

  private throwIfAbortedAndDestroy(abortSignal: AbortSignal | undefined, session: any): void {
    if (abortSignal?.aborted) {
      this.destroySessionInstance(session);
      throw new DOMException('Aborted', 'AbortError');
    }
  }

  private async recreateAndDispatchStreamReader(
    sanitizedRetryPrompt: string,
    options: Record<string, unknown>,
    abortSignal?: AbortSignal,
  ): Promise<{
    reader: ReadableStreamDefaultReader<string>;
    firstRead: ReadableStreamReadResult<string>;
  }> {
    if (abortSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    console.warn(
      '[OffscreenPromptApi] 🛠️ Recreando baseSession completa en caliente para recuperar el turno...',
    );
    await this.runTrackedCreateSession(
      {
        systemInstruction: this.body?.systemInstruction,
        language: this.body?.sessionLanguage,
        force: true,
        resetBase: true,
        ...(this.body?.lastSeedPrompts?.length ? { seedPrompts: this.body.lastSeedPrompts } : {}),
      },
      false,
    );
    if (abortSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const freshReader = this.dispatchNativeStream(sanitizedRetryPrompt, options).getReader();
    const firstRead = await freshReader.read();
    return { reader: freshReader, firstRead };
  }

  private async executePromptStream(payload: PromptApiStreamPayload): Promise<void> {
    let abortController: AbortController | null = null;
    const state: {
      payload: PromptApiStreamPayload;
      abortController: AbortController | null;
      ephemeralCloneSession: any;
      useFreshClone: boolean;
      adoptedDraftClone: boolean;
      effectivePrompt: string;
      fallbackFullPrompt: string;
      options: Record<string, unknown>;
      cloneRetried: boolean;
      preRecoveredRead: ReadableStreamReadResult<string> | null;
      activeReader: ReadableStreamDefaultReader<string> | null;
      emittedChunks: number;
      streamTerminated: boolean;
      nativeStreamDone: boolean;
    } = {
      payload,
      abortController: null,
      ephemeralCloneSession: null,
      useFreshClone: false,
      adoptedDraftClone: false,
      effectivePrompt: payload.prompt,
      fallbackFullPrompt: payload.fallbackPrompt ?? payload.prompt,
      options: {},
      cloneRetried: false,
      preRecoveredRead: null,
      activeReader: null,
      emittedChunks: 0,
      streamTerminated: false,
      nativeStreamDone: false,
    };

    try {
      abortController = this.abortPreviousController();
      state.abortController = abortController;
      this.updateDisposition({ activeAbortController: abortController });
      if (abortController.signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }

      const sessionPrep = await this.prepareStreamSessionForExecution(
        payload,
        abortController.signal,
      );
      state.useFreshClone = sessionPrep.useFreshClone;
      state.adoptedDraftClone = sessionPrep.adoptedDraftClone;
      state.ephemeralCloneSession = sessionPrep.ephemeralCloneSession;
      state.effectivePrompt = sessionPrep.adoptedDraftClone
        ? payload.prompt
        : (payload.fallbackPrompt ?? payload.prompt);
      state.options = this.resolveStreamingOptions(payload, abortController.signal);

      console.log(
        '[OffscreenPromptApi] 🚀 Despachando promptStreaming nativo con prompt:',
        state.effectivePrompt,
      );
      console.log('[OffscreenPromptApi] 📋 Stream preflight:', {
        constraintKeys: Object.keys(
          (state.options.responseConstraint as { properties?: Record<string, unknown> })
            ?.properties ?? {},
        ),
        promptChars: state.effectivePrompt.length,
        useFreshClone: state.useFreshClone,
        adoptedDraftClone: state.adoptedDraftClone,
        inputUsage: state.useFreshClone
          ? (state.ephemeralCloneSession?.inputUsage ?? 0)
          : (this.body?.activeSession?.inputUsage ?? null),
        inputQuota: this.body?.activeSession?.inputQuota ?? null,
      });

      this.bindStreamAbortSignalListener(abortController.signal, state);
      await this.openInitialStreamReader(state);

      const stream = new ReadableStream<string>({
        pull: (controller) => this.pullNextStreamChunk(controller, state),
        cancel: (reason) => this.cancelStreamExecution(reason, state),
      });

      this.publishLocalHybridStatus();
      this.updateDisposition({
        isStreamingActive: true,
        activeAbortController: abortController,
        pendingStreamedResult: {
          stream,
          requestId: payload.requestId,
        },
        streamedEventId: (this.body?.streamedEventId ?? 0) + 1,
      });
    } catch (err: any) {
      this.destroyStreamCloneRef(state);
      this.notifyStreamIdle();
      await this.handleStreamError(err, payload.requestId, abortController?.signal);
    }
  }

  private destroyStreamCloneRef(state: { ephemeralCloneSession: any }): void {
    if (state.ephemeralCloneSession) {
      this.destroySessionInstance(state.ephemeralCloneSession);
      state.ephemeralCloneSession = null;
    }
  }

  private async prepareStreamSessionForExecution(
    payload: PromptApiStreamPayload,
    abortSignal: AbortSignal,
  ): Promise<{
    useFreshClone: boolean;
    adoptedDraftClone: boolean;
    ephemeralCloneSession: any;
  }> {
    const useFreshClone = Boolean(
      payload.useFreshClone && typeof this.body?.baseSession?.clone === 'function',
    );
    let result = {
      useFreshClone,
      adoptedDraftClone: false,
      ephemeralCloneSession: null as any,
    };

    if (useFreshClone) {
      const freshPrep = await this.prepareFreshCloneStreamSession(payload, abortSignal);
      result = {
        useFreshClone,
        adoptedDraftClone: freshPrep.adoptedDraftClone,
        ephemeralCloneSession: freshPrep.ephemeralCloneSession,
      };
    } else {
      this.assertActiveSession();
    }

    return result;
  }

  private async prepareFreshCloneStreamSession(
    payload: PromptApiStreamPayload,
    abortSignal: AbortSignal,
  ): Promise<{ adoptedDraftClone: boolean; ephemeralCloneSession: any }> {
    let result: { adoptedDraftClone: boolean; ephemeralCloneSession: any };
    if (payload.adoptDraftClone && this.body?.draftCloneSession) {
      console.log(
        '[OffscreenPromptApi] ⚡ Adoptando draftCloneSession pre-calentada para streaming...',
      );
      const adopted = this.body.draftCloneSession;
      this.updateDisposition({
        draftCloneSession: null,
        lastAppendKey: null,
      });
      result = { adoptedDraftClone: true, ephemeralCloneSession: adopted };
    } else {
      this.clearStaleDraftCloneIfPresent();
      const cloned = await this.cloneBaseSessionForStreamWithFallback(abortSignal);
      result = { adoptedDraftClone: false, ephemeralCloneSession: cloned };
    }
    return result;
  }

  private clearStaleDraftCloneIfPresent(): void {
    if (this.body?.draftCloneSession) {
      this.destroySessionInstance(this.body.draftCloneSession);
      this.updateDisposition({
        draftCloneSession: null,
        lastAppendKey: null,
      });
    }
  }

  private async cloneBaseSessionForStreamWithFallback(abortSignal: AbortSignal): Promise<any> {
    let clonedSession: any;
    console.log('[OffscreenPromptApi] 🧬 Clonando sesión efímera desde baseSession para streaming...');
    try {
      clonedSession = await this.body!.baseSession.clone({
        signal: abortSignal,
      });
    } catch (cloneErr: any) {
      if (abortSignal.aborted || cloneErr?.name === 'AbortError') {
        throw cloneErr;
      }
      console.warn(
        '[OffscreenPromptApi] 🔄 Error clonando baseSession para streaming; recreando baseSession...',
        cloneErr,
      );
      await this.runTrackedCreateSession(
        {
          systemInstruction: this.body?.systemInstruction,
          language: this.body?.sessionLanguage,
          force: true,
          resetBase: true,
          ...(this.body?.lastSeedPrompts?.length ? { seedPrompts: this.body.lastSeedPrompts } : {}),
        },
        false,
      );
      if (abortSignal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      clonedSession = await this.body!.baseSession.clone({
        signal: abortSignal,
      });
    }
    return clonedSession;
  }

  private bindStreamAbortSignalListener(
    abortSignal: AbortSignal,
    state: {
      activeReader: ReadableStreamDefaultReader<string> | null;
      ephemeralCloneSession: any;
      streamTerminated: boolean;
    },
  ): void {
    abortSignal.addEventListener(
      'abort',
      () => {
        state.streamTerminated = true;
        if (state.activeReader) {
          void state.activeReader
            .cancel('ABORTED')
            .catch(() => {})
            .finally(() => {
              this.destroyStreamCloneRef(state);
              this.notifyStreamIdle();
            });
        } else {
          this.destroyStreamCloneRef(state);
          this.notifyStreamIdle();
        }
      },
      { once: true },
    );
  }

  private async openInitialStreamReader(state: {
    abortController: AbortController | null;
    ephemeralCloneSession: any;
    useFreshClone: boolean;
    adoptedDraftClone: boolean;
    effectivePrompt: string;
    fallbackFullPrompt: string;
    options: Record<string, unknown>;
    cloneRetried: boolean;
    preRecoveredRead: ReadableStreamReadResult<string> | null;
    activeReader: ReadableStreamDefaultReader<string> | null;
  }): Promise<void> {
    try {
      const rawStream = this.dispatchNativeStream(
        state.effectivePrompt,
        state.options,
        state.ephemeralCloneSession ?? undefined,
      );
      state.activeReader = rawStream.getReader();
    } catch (openErr: any) {
      await this.recoverInitialStreamOpen(openErr, state);
    }
  }

  private async recoverInitialStreamOpen(
    openErr: any,
    state: {
      abortController: AbortController | null;
      ephemeralCloneSession: any;
      useFreshClone: boolean;
      adoptedDraftClone: boolean;
      fallbackFullPrompt: string;
      options: Record<string, unknown>;
      cloneRetried: boolean;
      preRecoveredRead: ReadableStreamReadResult<string> | null;
      activeReader: ReadableStreamDefaultReader<string> | null;
    },
  ): Promise<void> {
    const aborted = Boolean(state.abortController?.signal.aborted);
    const isAbortErr = openErr?.name === 'AbortError';
    const canRecoverDraft =
      state.adoptedDraftClone &&
      !aborted &&
      !isAbortErr &&
      typeof this.body?.baseSession?.clone === 'function';
    const canRecoverActive = !state.useFreshClone && !aborted && !isAbortErr;

    if (canRecoverDraft) {
      console.warn(
        `[OffscreenPromptApi] 🔄 Error abriendo stream en draftCloneSession (${openErr?.name ?? 'Error'}). Reintentando en clon fresco con prompt completo...`,
      );
      this.destroyStreamCloneRef(state);
      state.ephemeralCloneSession = await this.body!.baseSession.clone({
        signal: state.abortController?.signal,
      });
      const retryStream = this.dispatchNativeStream(
        state.fallbackFullPrompt,
        state.options,
        state.ephemeralCloneSession ?? undefined,
      );
      state.activeReader = retryStream.getReader();
    } else if (!canRecoverActive) {
      this.destroyStreamCloneRef(state);
      throw openErr;
    } else {
      await this.recoverActiveReaderOnOpenFailure(openErr, state);
    }
  }

  private async recoverActiveReaderOnOpenFailure(
    openErr: any,
    state: {
      abortController: AbortController | null;
      fallbackFullPrompt: string;
      options: Record<string, unknown>;
      cloneRetried: boolean;
      preRecoveredRead: ReadableStreamReadResult<string> | null;
      activeReader: ReadableStreamDefaultReader<string> | null;
    },
  ): Promise<void> {
    state.cloneRetried = true;
    console.warn(
      `[OffscreenPromptApi] 🔄 Sesión destruida o inválida al abrir promptStreaming (${openErr?.name ?? 'Error'}). Recuperando sesión y reintentando...`,
    );
    try {
      const recovered = await this.recoverStreamReaderAfterFailure(
        state.fallbackFullPrompt,
        state.options,
        openErr?.name === 'InvalidStateError',
        state.abortController?.signal,
      );
      state.activeReader = recovered.reader;
      state.preRecoveredRead = recovered.firstRead;
    } catch (recoverErr: any) {
      if (!state.abortController?.signal.aborted && recoverErr?.name !== 'AbortError') {
        this.updateDisposition({
          activeSession: null,
          baseSession: null,
        });
      }
      throw recoverErr;
    }
  }

  private safeCloseStreamController(
    controller: ReadableStreamDefaultController<string>,
    state: { streamTerminated: boolean },
  ): void {
    if (!state.streamTerminated) {
      state.streamTerminated = true;
      try {
        controller.close();
      } catch {
        // Ignorar si ya fue cerrado o cancelado aguas abajo
      }
    }
  }

  private safeEnqueueStreamChunk(
    controller: ReadableStreamDefaultController<string>,
    state: { streamTerminated: boolean },
    chunk: string,
  ): boolean {
    let enqueued = false;
    if (!state.streamTerminated) {
      try {
        controller.enqueue(chunk);
        enqueued = true;
      } catch {
        state.streamTerminated = true;
      }
    }
    return enqueued;
  }

  private safeErrorStreamController(
    controller: ReadableStreamDefaultController<string>,
    state: { streamTerminated: boolean },
    err: unknown,
  ): void {
    if (!state.streamTerminated) {
      state.streamTerminated = true;
      try {
        controller.error(err);
      } catch {
        // Ignorar si ya fue cerrado o cancelado aguas abajo
      }
    }
  }

  private async pullNextStreamChunk(
    controller: ReadableStreamDefaultController<string>,
    state: {
      payload: PromptApiStreamPayload;
      abortController: AbortController | null;
      ephemeralCloneSession: any;
      useFreshClone: boolean;
      options: Record<string, unknown>;
      cloneRetried: boolean;
      preRecoveredRead: ReadableStreamReadResult<string> | null;
      activeReader: ReadableStreamDefaultReader<string> | null;
      emittedChunks: number;
      streamTerminated: boolean;
      nativeStreamDone: boolean;
    },
  ): Promise<void> {
    if (!state.streamTerminated) {
      await this.readAndApplyNextChunk(controller, state);
    }
  }

  private async readAndApplyNextChunk(
    controller: ReadableStreamDefaultController<string>,
    state: {
      payload: PromptApiStreamPayload;
      abortController: AbortController | null;
      ephemeralCloneSession: any;
      useFreshClone: boolean;
      options: Record<string, unknown>;
      cloneRetried: boolean;
      preRecoveredRead: ReadableStreamReadResult<string> | null;
      activeReader: ReadableStreamDefaultReader<string> | null;
      emittedChunks: number;
      streamTerminated: boolean;
      nativeStreamDone: boolean;
    },
  ): Promise<void> {
    try {
      if (!state.activeReader) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const readResult = state.preRecoveredRead ?? (await state.activeReader.read());
      state.preRecoveredRead = null;
      this.applyStreamReadOutcome(controller, state, readResult);
    } catch (err: any) {
      await this.handleStreamPullFailure(err, controller, state);
    }
  }

  private applyStreamReadOutcome(
    controller: ReadableStreamDefaultController<string>,
    state: {
      ephemeralCloneSession: any;
      useFreshClone: boolean;
      emittedChunks: number;
      streamTerminated: boolean;
      nativeStreamDone: boolean;
    },
    readResult: ReadableStreamReadResult<string>,
  ): void {
    if (readResult.done) {
      state.nativeStreamDone = true;
    }
    if (!state.streamTerminated) {
      this.commitNonTerminatedReadResult(controller, state, readResult);
    }
  }

  private commitNonTerminatedReadResult(
    controller: ReadableStreamDefaultController<string>,
    state: {
      ephemeralCloneSession: any;
      useFreshClone: boolean;
      emittedChunks: number;
      streamTerminated: boolean;
    },
    readResult: ReadableStreamReadResult<string>,
  ): void {
    if (readResult.done) {
      this.finalizeCompletedStreamRead(controller, state);
    } else if (this.safeEnqueueStreamChunk(controller, state, readResult.value)) {
      state.emittedChunks += 1;
    }
  }

  private finalizeCompletedStreamRead(
    controller: ReadableStreamDefaultController<string>,
    state: {
      ephemeralCloneSession: any;
      useFreshClone: boolean;
      streamTerminated: boolean;
    },
  ): void {
    this.notifyStreamIdle();
    if (!state.useFreshClone) {
      this.emitQuotaSnapshot(false);
    }
    this.destroyStreamCloneRef(state);
    this.safeCloseStreamController(controller, state);
  }

  private async handleStreamPullFailure(
    err: any,
    controller: ReadableStreamDefaultController<string>,
    state: {
      payload: PromptApiStreamPayload;
      abortController: AbortController | null;
      ephemeralCloneSession: any;
      useFreshClone: boolean;
      options: Record<string, unknown>;
      cloneRetried: boolean;
      activeReader: ReadableStreamDefaultReader<string> | null;
      emittedChunks: number;
      streamTerminated: boolean;
      nativeStreamDone: boolean;
    },
  ): Promise<void> {
    if (state.streamTerminated) {
      this.destroyStreamCloneRef(state);
      this.notifyStreamIdle();
    } else {
      await this.handleLiveStreamPullError(err, controller, state);
    }
  }

  private async handleLiveStreamPullError(
    err: any,
    controller: ReadableStreamDefaultController<string>,
    state: {
      payload: PromptApiStreamPayload;
      abortController: AbortController | null;
      ephemeralCloneSession: any;
      useFreshClone: boolean;
      options: Record<string, unknown>;
      cloneRetried: boolean;
      activeReader: ReadableStreamDefaultReader<string> | null;
      emittedChunks: number;
      streamTerminated: boolean;
      nativeStreamDone: boolean;
    },
  ): Promise<void> {
    const isOutputTruncated =
      err?.name === 'QuotaExceededError' &&
      state.emittedChunks > 0 &&
      /output limits|truncated/i.test(String(err?.message ?? ''));
    const canRetryViaRecovery =
      !state.useFreshClone &&
      !isOutputTruncated &&
      state.emittedChunks === 0 &&
      !state.cloneRetried &&
      !state.abortController?.signal.aborted &&
      err?.name !== 'AbortError';
    const failureKind = isOutputTruncated ? 'truncated' : canRetryViaRecovery ? 'retry' : 'fatal';

    switch (failureKind) {
      case 'truncated':
        state.nativeStreamDone = true;
        this.notifyStreamIdle();
        console.warn(
          '[OffscreenPromptApi] ⚠️ Respuesta truncada por límite de salida de Chrome tras emitir chunks. Cerrando stream limpiamente.',
        );
        if (!state.useFreshClone) {
          this.emitQuotaSnapshot(true);
        }
        this.destroyStreamCloneRef(state);
        this.safeCloseStreamController(controller, state);
        break;
      case 'retry':
        await this.retryStreamPullViaRecovery(err, controller, state);
        break;
      default:
        this.destroyStreamCloneRef(state);
        this.notifyStreamIdle();
        await this.handleStreamError(err, state.payload.requestId, state.abortController?.signal);
        this.safeErrorStreamController(controller, state, err);
        break;
    }
  }

  private async retryStreamPullViaRecovery(
    err: any,
    controller: ReadableStreamDefaultController<string>,
    state: {
      payload: PromptApiStreamPayload;
      abortController: AbortController | null;
      options: Record<string, unknown>;
      cloneRetried: boolean;
      activeReader: ReadableStreamDefaultReader<string> | null;
      emittedChunks: number;
      streamTerminated: boolean;
      nativeStreamDone: boolean;
    },
  ): Promise<void> {
    state.cloneRetried = true;
    const preferFullRecreate = err?.name === 'InvalidStateError';
    console.warn(
      `[OffscreenPromptApi] 🔄 Error transitorio sin salida (${err?.name ?? 'Error'}). ${preferFullRecreate ? 'Recreando baseSession' : 'Clonando baseSession / recreando'} y reintentando turno...`,
    );
    try {
      const recovered = await this.recoverStreamReaderAfterFailure(
        state.payload.prompt,
        state.options,
        preferFullRecreate,
        state.abortController?.signal,
      );
      state.activeReader = recovered.reader;
      this.commitRecoveredFirstRead(controller, state, recovered.firstRead);
    } catch (retryErr: any) {
      await this.handleStreamRetryError(retryErr, controller, state);
    }
  }

  private commitRecoveredFirstRead(
    controller: ReadableStreamDefaultController<string>,
    state: {
      emittedChunks: number;
      streamTerminated: boolean;
      nativeStreamDone: boolean;
    },
    firstRead: ReadableStreamReadResult<string>,
  ): void {
    if (firstRead.done) {
      state.nativeStreamDone = true;
    }
    if (!state.streamTerminated) {
      this.commitRecoveredNonTerminatedRead(controller, state, firstRead);
    }
  }

  private commitRecoveredNonTerminatedRead(
    controller: ReadableStreamDefaultController<string>,
    state: {
      emittedChunks: number;
      streamTerminated: boolean;
    },
    firstRead: ReadableStreamReadResult<string>,
  ): void {
    if (firstRead.done) {
      this.notifyStreamIdle();
      this.emitQuotaSnapshot(false);
      this.safeCloseStreamController(controller, state);
    } else if (this.safeEnqueueStreamChunk(controller, state, firstRead.value)) {
      state.emittedChunks += 1;
    }
  }

  private async handleStreamRetryError(
    retryErr: any,
    controller: ReadableStreamDefaultController<string>,
    state: {
      payload: PromptApiStreamPayload;
      abortController: AbortController | null;
      streamTerminated: boolean;
    },
  ): Promise<void> {
    if (retryErr?.name === 'InvalidStateError' && !state.abortController?.signal.aborted) {
      this.updateDisposition({
        activeSession: null,
        baseSession: null,
      });
    }
    this.notifyStreamIdle();
    if (!state.streamTerminated) {
      await this.handleStreamError(
        retryErr,
        state.payload.requestId,
        state.abortController?.signal,
      );
      this.safeErrorStreamController(controller, state, retryErr);
    }
  }

  private async cancelStreamExecution(
    reason: unknown,
    state: {
      abortController: AbortController | null;
      ephemeralCloneSession: any;
      useFreshClone: boolean;
      activeReader: ReadableStreamDefaultReader<string> | null;
      streamTerminated: boolean;
      nativeStreamDone: boolean;
    },
  ): Promise<void> {
    state.streamTerminated = true;
    if (reason === 'JSON_COMPLETE') {
      void this.drainRemainingTokensGracefully(state);
    } else {
      await this.abortCancelledStreamReader(reason, state);
    }
  }

  private async abortCancelledStreamReader(
    reason: unknown,
    state: {
      abortController: AbortController | null;
      ephemeralCloneSession: any;
      activeReader: ReadableStreamDefaultReader<string> | null;
    },
  ): Promise<void> {
    await state.activeReader?.cancel(reason).catch(() => {});
    this.destroyStreamCloneRef(state);
    this.notifyStreamIdle();
    if (!state.abortController?.signal.aborted) {
      state.abortController?.abort();
    }
  }

  private async drainRemainingTokensGracefully(state: {
    abortController: AbortController | null;
    ephemeralCloneSession: any;
    useFreshClone: boolean;
    activeReader: ReadableStreamDefaultReader<string> | null;
    nativeStreamDone: boolean;
  }): Promise<void> {
    if (state.nativeStreamDone) {
      this.finishDrainedNativeStream(state);
    } else {
      await this.drainRemainingTailTokenLoop(state);
    }
  }

  private finishDrainedNativeStream(state: {
    ephemeralCloneSession: any;
    useFreshClone: boolean;
  }): void {
    if (!state.useFreshClone) {
      this.emitQuotaSnapshot(false);
    }
    this.destroyStreamCloneRef(state);
    this.notifyStreamIdle();
  }

  private async drainRemainingTailTokenLoop(state: {
    abortController: AbortController | null;
    ephemeralCloneSession: any;
    useFreshClone: boolean;
    activeReader: ReadableStreamDefaultReader<string> | null;
    nativeStreamDone: boolean;
  }): Promise<void> {
    const drainAcc = { tailChars: 0, draining: true };
    const startedAt = Date.now();
    try {
      while (drainAcc.draining && state.activeReader && !state.abortController?.signal.aborted) {
        const readStep = await state.activeReader.read();
        await this.processDrainReadStep(state, readStep, startedAt, drainAcc);
      }
    } catch {
      // Ignorar cierre/aborto de drenaje residual
    } finally {
      console.log('[OffscreenPromptApi] 🏁 Stream nativo cerrado limpiamente tras JSON.');
      if (!state.useFreshClone) {
        this.emitQuotaSnapshot(false);
      }
      this.destroyStreamCloneRef(state);
      this.notifyStreamIdle();
    }
  }

  private async processDrainReadStep(
    state: {
      activeReader: ReadableStreamDefaultReader<string> | null;
      nativeStreamDone: boolean;
    },
    readStep: ReadableStreamReadResult<string>,
    startedAt: number,
    drainAcc: { tailChars: number; draining: boolean },
  ): Promise<void> {
    if (readStep.done) {
      state.nativeStreamDone = true;
      drainAcc.draining = false;
    } else {
      await this.advanceDrainTailCounter(state, String(readStep.value ?? ''), startedAt, drainAcc);
    }
  }

  private async advanceDrainTailCounter(
    state: { activeReader: ReadableStreamDefaultReader<string> | null },
    chunkText: string,
    startedAt: number,
    drainAcc: { tailChars: number; draining: boolean },
  ): Promise<void> {
    drainAcc.tailChars += chunkText.length;
    if (drainAcc.tailChars > 320 || Date.now() - startedAt > 2200) {
      drainAcc.draining = false;
      await state.activeReader?.cancel('TAIL_LIMIT').catch(() => {});
    }
  }

  private publishLocalHybridStatus(): void {
    if (typeof chrome !== 'undefined' && chrome.storage?.local?.set) {
      void chrome.storage.local
        .set({
          [PROMPT_API_HYBRID_STATUS_STORAGE_KEY]: {
            source: 'on_device',
            engine: 'gemini-nano',
            model: 'gemini-nano',
            mode: 'on_device',
            updatedAt: Date.now(),
          },
        })
        .catch(() => {});
    }
  }

  @onDispositionChanged<number>('availabilityEventId')
  private onAvailabilityEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastAvailabilityResult) {
      this.pulse(SignalType.AVAILABILITY, this.body.lastAvailabilityResult);
    }
  }

  @onDispositionChanged<number>('availabilityEventId')
  private onAvailabilitySync(eventId?: number): void {
    if (!this.body?.isolatedBridge && eventId && this.body?.lastAvailabilityResult) {
      this.pulse(CommunicationSignalType.SET, {
        event: SignalType.AVAILABILITY,
        value: this.body.lastAvailabilityResult,
      });
    }
  }

  @onDispositionChanged<number>('progressEventId')
  private onProgressEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastProgressResult) {
      this.pulse(SignalType.PROGRESS, this.body.lastProgressResult);
    }
  }

  @onDispositionChanged<number>('progressEventId')
  private onProgressSync(eventId?: number): void {
    if (!this.body?.isolatedBridge && eventId && this.body?.lastProgressResult) {
      this.pulse(CommunicationSignalType.SET, {
        event: SignalType.PROGRESS,
        value: this.body.lastProgressResult,
      });
    }
  }

  @onDispositionChanged<number>('sessionCreatedEventId')
  private onSessionCreatedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastSessionCreatedResult) {
      this.pulse(SignalType.SESSION_CREATED, this.body.lastSessionCreatedResult);
    }
  }

  @onDispositionChanged<number>('sessionCreatedEventId')
  private onSessionCreatedSync(eventId?: number): void {
    if (!this.body?.isolatedBridge && eventId && this.body?.lastSessionCreatedResult) {
      this.pulse(CommunicationSignalType.SET, {
        event: SignalType.SESSION_CREATED,
        value: this.body.lastSessionCreatedResult,
      });
    }
  }

  @onDispositionChanged<number>('inferredEventId')
  private onInferredEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastInferredResult) {
      this.pulse(SignalType.INFERRED, this.body.lastInferredResult);
    }
  }

  @onDispositionChanged<number>('inferredEventId')
  private onInferredSync(eventId?: number): void {
    if (!this.body?.isolatedBridge && eventId && this.body?.lastInferredResult) {
      this.pulse(CommunicationSignalType.SET, {
        event: SignalType.INFERRED,
        value: this.body.lastInferredResult,
      });
    }
  }

  @onDispositionChanged<number>('streamedEventId')
  private onStreamedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingStreamedResult) {
      this.pulse(SignalType.STREAMED, this.body.pendingStreamedResult);
    }
  }

  @onDispositionChanged<number>('quotaEventId')
  private onQuotaEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastQuotaResult) {
      this.pulse(SignalType.QUOTA, this.body.lastQuotaResult);
    }
  }

  @onDispositionChanged<number>('quotaEventId')
  private onQuotaSync(eventId?: number): void {
    if (!this.body?.isolatedBridge && eventId && this.body?.lastQuotaResult) {
      this.pulse(CommunicationSignalType.SET, {
        event: SignalType.QUOTA,
        value: this.body.lastQuotaResult,
      });
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastError) {
      this.pulse(SignalType.ERROR, this.body.lastError);
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorSync(eventId?: number): void {
    if (!this.body?.isolatedBridge && eventId && this.body?.lastError) {
      this.pulse(CommunicationSignalType.SET, {
        event: SignalType.ERROR,
        value: this.body.lastError,
      });
    }
  }

  private attachQuotaListener(session: any): void {
    if (typeof session?.addEventListener === 'function') {
      const onOverflow = () => {
        this.emitQuotaSnapshot(true, session);
      };
      session.addEventListener('quotaoverflow', onOverflow);
      session.addEventListener('contextoverflow', onOverflow);
    }
  }

  private emitQuotaSnapshot(overflow: boolean, targetSession?: any): void {
    const session = targetSession ?? this.body?.activeSession;
    const isCurrentSession = Boolean(
      session && (!targetSession || !this.body?.activeSession || targetSession === this.body.activeSession),
    );
    if (session && isCurrentSession) {
      this.publishQuotaSnapshotIfNeeded(session, overflow);
    }
  }

  private publishQuotaSnapshotIfNeeded(session: any, overflow: boolean): void {
    const inputUsage = Number(session.inputUsage ?? session.contextUsage ?? session.tokensSoFar ?? 0);
    const inputQuota = Number(session.inputQuota ?? session.contextWindow ?? session.maxTokens ?? 0);
    const ratio = inputQuota > 0 ? inputUsage / inputQuota : 0;
    const now = Date.now();
    const prevQuota = this.body?.lastQuotaResult;
    const isDuplicateOverflow = Boolean(
      overflow && prevQuota?.overflow && now - prevQuota.timestamp < 10000,
    );
    const isDuplicateRatio = Boolean(
      !overflow &&
        prevQuota &&
        !prevQuota.overflow &&
        prevQuota.inputUsage === inputUsage &&
        now - prevQuota.timestamp < 5000,
    );

    if (overflow && !isDuplicateOverflow) {
      console.log(
        '[OffscreenPromptApi] 🔄 Evento quotaoverflow/contextoverflow detectado en LanguageModel (rotando sesión)',
      );
    }
    if (inputQuota > 0 && !isDuplicateOverflow && !isDuplicateRatio) {
      console.log(
        `[OffscreenPromptApi] 📊 Cuota de sesión: ${inputUsage} / ${inputQuota} tokens (${Math.round(ratio * 100)}%)`,
      );
    }

    if (
      !isDuplicateOverflow &&
      !isDuplicateRatio &&
      (overflow || (inputQuota > 0 && ratio >= PROMPT_API_QUOTA_WARNING_RATIO))
    ) {
      this.updateDisposition({
        lastQuotaResult: {
          inputUsage,
          inputQuota,
          ratio,
          overflow,
          timestamp: now,
        },
        quotaEventId: (this.body?.quotaEventId ?? 0) + 1,
      });
    }
  }

  private destroyActiveSession(): void {
    OffscreenPromptApi.latestQueueState.delete(this);
    const prevActive = this.body?.activeSession;
    const prevBase = this.body?.baseSession;
    const prevDraft = this.body?.draftCloneSession;
    this.destroySessionInstance(prevDraft);
    if (prevActive) {
      try {
        prevActive.destroy?.();
      } catch {
        // Ignorar error al destruir
      }
    }
    if (prevBase && prevBase !== prevActive) {
      try {
        prevBase.destroy?.();
      } catch {
        // Ignorar error al destruir baseSession
      }
    }
    const nextEpoch = (this.body?.draftCloneEpoch ?? 0) + 1;
    if (prevActive || prevBase || prevDraft) {
      this.updateDisposition({
        activeSession: null,
        baseSession: null,
        draftCloneSession: null,
        draftCloneEpoch: nextEpoch,
        systemInstruction: undefined,
        initialPromptsSignature: undefined,
        sessionLanguage: undefined,
        lastAppendKey: null,
        isStreamingActive: false,
        isAppendingActive: false,
        isInferringActive: false,
        pendingAppends: [],
        pendingStreamPayload: null,
        pendingInferPayload: null,
      });
    } else {
      this.updateDisposition({
        draftCloneSession: null,
        draftCloneEpoch: nextEpoch,
        lastAppendKey: null,
        isStreamingActive: false,
        isAppendingActive: false,
        isInferringActive: false,
        pendingAppends: [],
        pendingStreamPayload: null,
        pendingInferPayload: null,
      });
    }
  }
}

export default OffscreenPromptApi;
