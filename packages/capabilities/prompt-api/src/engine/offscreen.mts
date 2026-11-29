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
    let queueUpdates: Partial<PromptApiBody> = {};
    let nextAppend: PromptApiAppendPayload | null = null;
    let nextStream: PromptApiStreamPayload | null = null;
    let nextInfer: PromptApiInferPayload | null = null;

    if (!isBusy) {
      const remaining = [...(mergedBase.pendingAppends ?? [])];
      let nextAppendKey: string | null = null;

      while (remaining.length > 0 && !nextAppend) {
        const candidate = remaining.shift()!;
        const candidateKey = candidate.resetDraftClone
          ? `draft-reset:${Date.now()}:${candidate.role ?? 'user'}:${candidate.content}`
          : `${candidate.useFreshClone ? 'draft' : 'active'}:${candidate.role ?? 'user'}:${candidate.content}`;
        if (!candidate.resetDraftClone && candidateKey === mergedBase.lastAppendKey) {
          console.log('[OffscreenPromptApi] 🧹 Descartando append duplicado en cola');
        } else {
          nextAppend = candidate;
          nextAppendKey = candidateKey;
        }
      }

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
      } else if (mergedBase.pendingInferPayload) {
        nextInfer = mergedBase.pendingInferPayload;
        queueUpdates = {
          pendingAppends: remaining,
          isInferringActive: true,
          pendingInferPayload: null,
        };
      } else if (remaining.length !== (mergedBase.pendingAppends ?? []).length) {
        queueUpdates = {
          pendingAppends: remaining,
        };
      }
    }

    const nextState: PromptApiBody = {
      ...mergedBase,
      ...queueUpdates,
    };
    const patch: Partial<PromptApiBody> = {
      ...basePatch,
      ...this.extractQueueSnapshot(nextState),
    };

    return { patch, nextState, nextAppend, nextStream, nextInfer };
  }

  private applyQueueTransition(basePatch: Partial<PromptApiBody>): void {
    const { patch, nextState, nextAppend, nextStream, nextInfer } =
      this.resolveQueueTransition(basePatch);
    OffscreenPromptApi.latestQueueState.set(this, this.extractQueueSnapshot(nextState));
    this.updateDisposition(patch);
    if (nextAppend) {
      void this.executePromptAppend(nextAppend);
    } else if (nextStream) {
      void this.executePromptStream(nextStream);
    } else if (nextInfer) {
      void this.executePromptInfer(nextInfer);
    }
  }

  private enqueueAppendRequest(payload: PromptApiAppendPayload): void {
    const cleanContent = sanitizeConversationalUrls(payload.content ?? '').trim();
    if (cleanContent) {
      const normalizedPayload: PromptApiAppendPayload = {
        ...payload,
        content: cleanContent,
      };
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
      try {
        await sessionInstance.append(normalizedSeeds);
      } catch (batchErr: any) {
        if (batchErr?.name === 'InvalidStateError') {
          throw batchErr;
        }
        for (const msg of normalizedSeeds) {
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

    let clonedFromBaseOk = false;
    if (canCloneFromBase) {
      const prevActive = this.body?.activeSession;
      const base = this.body!.baseSession;

      console.log('[OffscreenPromptApi] 🧬 Clonando sesión limpia desde baseSession inmaculada...');
      try {
        const clonedSession = await base.clone();
        await this.appendSeedPromptsToSession(clonedSession, payload.seedPrompts);
        this.attachQuotaListener(clonedSession);

        if (prevActive && prevActive !== base) {
          try {
            prevActive.destroy?.();
          } catch {
            // Ignorar error al destruir sesión activa previa
          }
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
    }

    if (canReuseSession) {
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
    } else if (!clonedFromBaseOk) {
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
      if (prevActive) {
        try {
          prevActive.destroy?.();
        } catch {
          // Ignorar error al destruir sesión previa
        }
      }
      if (prevBase && prevBase !== prevActive) {
        try {
          prevBase.destroy?.();
        } catch {
          // Ignorar error al destruir baseSession previa
        }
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
      const combinedInitialPrompts = [...systemTurns, ...fewShotTurns];

      console.log('[OffscreenPromptApi] 🏗️ Creando sesión de LanguageModel coordinada por LLM:', {
        language: targetLang,
        temperature: baseOptions.temperature,
        topK: baseOptions.topK,
        fewShotCount: fewShotTurns.length,
        hasSystemInstruction: systemTurns.length > 0,
      });

      let baseSession: any;
      if (combinedInitialPrompts.length > 0) {
        try {
          baseSession = await lmApi.create({
            ...baseOptions,
            initialPrompts: combinedInitialPrompts,
          });
        } catch {
          try {
            baseSession = await lmApi.create({
              ...baseOptions,
              systemPrompt: payload.systemInstruction,
              ...(fewShotTurns.length > 0 ? { initialPrompts: fewShotTurns } : {}),
            });
          } catch {
            baseSession = await lmApi.create({
              ...baseOptions,
              systemPrompt: payload.systemInstruction,
            });
          }
        }
      } else {
        baseSession = await lmApi.create(baseOptions);
      }

      const sessionInstance =
        typeof baseSession.clone === 'function' ? await baseSession.clone() : baseSession;
      await this.appendSeedPromptsToSession(sessionInstance, payload.seedPrompts);
      this.attachQuotaListener(sessionInstance);

      const hasSeedHydration = (payload.seedPrompts?.length ?? 0) > 0;
      if (emitSignals && !hasSeedHydration) {
        try {
          console.log('[OffscreenPromptApi] 🔥 Calentando sesión de LanguageModel sobre clon efímero...');
          if (typeof baseSession.clone === 'function') {
            const warmClone = await baseSession.clone();
            try {
              if (typeof warmClone.append === 'function') {
                await warmClone.append([{ role: 'user', content: 'Hola' }]);
              }
            } finally {
              try {
                warmClone.destroy?.();
              } catch {
                // Ignorar error al destruir clon de warmup
              }
            }
          }
          console.log('[OffscreenPromptApi] ⚡ Sesión calentada con historial inmaculado');
        } catch (warmupErr) {
          console.warn('[OffscreenPromptApi] Advertencia en warmup de sesión:', warmupErr);
        }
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
    const existing = OffscreenPromptApi.inFlightCreateSessions.get(this);
    let waitedMatching = false;

    if (existing) {
      if (existing.key === createKey) {
        console.log(
          '[OffscreenPromptApi] ⏳ Sesión ya creándose en vuelo con las mismas directivas. Reutilizando promesa...',
        );
        await existing.promise;
        waitedMatching = true;
      } else {
        console.log(
          '[OffscreenPromptApi] ⏳ Esperando a que finalice creación de sesión en curso antes de recrear...',
        );
        await existing.promise.catch(() => {});
      }
    }

    if (!waitedMatching || !this.body?.activeSession) {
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
      if (payload.omitResponseConstraintInput !== undefined) {
        options.omitResponseConstraintInput = payload.omitResponseConstraintInput;
      }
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

      let cloneMs = 0;
      const isMultimodalImage = Boolean(payload.imageDataUrl);
      if (isMultimodalImage) {
        const lmApi = this.getLanguageModelApi();
        if (!lmApi?.create) {
          throw new Error('Chrome Built-in AI LanguageModel no está disponible para visión');
        }
        const targetLang = (payload.language ?? this.body?.sessionLanguage ?? 'es')
          .split('-')[0]
          .toLowerCase();
        const createStart = performance.now();
        inferSession = await lmApi.create({
          expectedInputs: [{ type: 'text', languages: [targetLang] }, { type: 'image' }],
          expectedOutputs: [{ type: 'text', languages: [targetLang] }],
          temperature: payload.temperature ?? 0.2,
          topK: payload.topK ?? 10,
          ...(payload.systemInstruction
            ? { initialPrompts: [{ role: 'system', content: payload.systemInstruction }] }
            : {}),
        });
        cloneMs = performance.now() - createStart;
        ephemeralClone = true;
      } else if (payload.useFreshClone && typeof this.body?.baseSession?.clone === 'function') {
        console.log('[OffscreenPromptApi] 🧬 Clonando sesión efímera desde baseSession para inferencia puntual...');
        const cloneStart = performance.now();
        inferSession = await this.body.baseSession.clone();
        cloneMs = performance.now() - cloneStart;
        ephemeralClone = true;
      } else {
        this.assertActiveSession();
        inferSession = this.body!.activeSession;
      }

      const options: Record<string, unknown> = {
        signal: abortController.signal,
      };
      if (payload.responseConstraint) {
        options.responseConstraint = payload.responseConstraint;
        if (payload.omitResponseConstraintInput !== undefined) {
          options.omitResponseConstraintInput = payload.omitResponseConstraintInput;
        }
      }

      const promptStart = performance.now();
      let responseText: string;
      if (isMultimodalImage && payload.imageDataUrl) {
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
      const promptMs = performance.now() - promptStart;

      console.log(
        `[OffscreenPromptApi] ⏱️ Métricas inferencia puntual: cloneMs=${cloneMs.toFixed(1)}ms | promptMs=${promptMs.toFixed(1)}ms | totalMs=${(cloneMs + promptMs).toFixed(1)}ms | chars=${responseText.length} | text=${responseText.replace(/\s+/g, ' ').slice(0, 160)}`,
      );

      const inferredRes: PromptApiInferredResult = {
        text: responseText,
        requestId: payload.requestId,
      };
      this.publishLocalHybridStatus();

      this.updateDisposition({
        lastInferredResult: inferredRes,
        inferredEventId: (this.body?.inferredEventId ?? 0) + 1,
      });
    } catch (err: any) {
      if (err?.name === 'AbortError' || abortController?.signal?.aborted) {
        console.log('[OffscreenPromptApi] ⏹️ Inferencia puntual abortada intencionadamente.');
      } else {
        this.publishError({
          operation: 'infer',
          message: err?.message ?? 'Error ejecutando inferencia en Prompt API',
          code: 'INFER_FAILED',
          requestId: payload.requestId,
        });
      }
    } finally {
      if (ephemeralClone && inferSession) {
        try {
          inferSession.destroy?.();
        } catch {
          // Ignorar error al destruir clon efímero
        }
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
  }

  private async executePromptAppend(payload: PromptApiAppendPayload): Promise<void> {
    const cleanContent = sanitizeConversationalUrls(payload.content).trim() || payload.content;
    try {
      if (payload.useFreshClone) {
        if (typeof this.body?.baseSession?.clone === 'function') {
          const startEpoch = this.body?.draftCloneEpoch ?? 0;
          let draftSession = this.body?.draftCloneSession;
          if (payload.resetDraftClone && draftSession) {
            this.destroySessionInstance(draftSession);
            draftSession = null;
            this.updateDisposition({ draftCloneSession: null });
          }
          if (!draftSession) {
            console.log(
              '[OffscreenPromptApi] 🧬 Clonando draftCloneSession desde baseSession para append incremental...',
            );
            const clonedDraft = await this.body.baseSession.clone();
            if ((this.body?.draftCloneEpoch ?? 0) !== startEpoch) {
              this.destroySessionInstance(clonedDraft);
              draftSession = null;
            } else {
              draftSession = clonedDraft;
              this.updateDisposition({ draftCloneSession: draftSession });
            }
          }
          if (draftSession && typeof draftSession.append === 'function') {
            console.log('[OffscreenPromptApi] ➕ draftCloneSession.append con contenido:', cleanContent);
            try {
              await draftSession.append([{ role: payload.role ?? 'user', content: cleanContent }]);
            } catch {
              await draftSession.append({ role: payload.role ?? 'user', content: cleanContent });
            }
          }
        }
      } else {
        this.assertActiveSession();

        console.log('[OffscreenPromptApi] ➕ session.append con contenido:', cleanContent);
        if (typeof this.body?.activeSession?.append === 'function') {
          try {
            await this.body.activeSession.append([
              { role: payload.role ?? 'user', content: cleanContent },
            ]);
          } catch {
            await this.body.activeSession.append({
              role: payload.role ?? 'user',
              content: cleanContent,
            });
          }
          this.emitQuotaSnapshot(false);
        }
      }
    } catch (err: any) {
      if (payload.useFreshClone) {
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
    } finally {
      this.applyQueueTransition({
        isAppendingActive: false,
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
    let result: {
      reader: ReadableStreamDefaultReader<string>;
      firstRead: ReadableStreamReadResult<string>;
    } | null = null;

    if (abortSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const inFlightCreate = OffscreenPromptApi.inFlightCreateSessions.get(this);
    if (inFlightCreate) {
      await inFlightCreate.promise.catch(() => {});
      if (abortSignal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
    }

    const sanitizedRetryPrompt = prompt.replace(/https?:\/\/\S+/gi, '').trim() || prompt;

    if (!preferFullRecreate && typeof this.body?.baseSession?.clone === 'function') {
      let cloneReader: ReadableStreamDefaultReader<string> | null = null;
      const onAbortCloneRead = () => {
        void cloneReader?.cancel('ABORTED').catch(() => {});
      };
      abortSignal?.addEventListener('abort', onAbortCloneRead, { once: true });
      try {
        const prevActive = this.body?.activeSession;
        const base = this.body.baseSession;
        if (prevActive && prevActive !== base) {
          try {
            prevActive.destroy?.();
          } catch {
            // Ignore cleanup errors on damaged session
          }
        }
        const clonedSession = await base.clone();
        if (abortSignal?.aborted) {
          try {
            clonedSession.destroy?.();
          } catch {
            // Ignore cleanup errors on aborted clone
          }
          throw new DOMException('Aborted', 'AbortError');
        }
        await this.appendSeedPromptsToSession(clonedSession, this.body?.lastSeedPrompts);
        if (abortSignal?.aborted) {
          try {
            clonedSession.destroy?.();
          } catch {
            // Ignore cleanup errors on aborted clone
          }
          throw new DOMException('Aborted', 'AbortError');
        }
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
    }

    if (!result) {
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
      result = { reader: freshReader, firstRead };
    }

    return result;
  }

  private async executePromptStream(payload: PromptApiStreamPayload): Promise<void> {
    let abortController: AbortController | null = null;
    let ephemeralCloneSession: any = null;
    const destroyEphemeralClone = () => {
      if (ephemeralCloneSession) {
        try {
          ephemeralCloneSession.destroy?.();
        } catch {
          // Ignore destroy errors on already-settled clone
        }
        ephemeralCloneSession = null;
      }
    };

    try {
      abortController = this.abortPreviousController();
      this.updateDisposition({ activeAbortController: abortController });
      if (abortController.signal.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const useFreshClone = Boolean(
        payload.useFreshClone && typeof this.body?.baseSession?.clone === 'function',
      );
      let adoptedDraftClone = false;
      if (useFreshClone) {
        if (payload.adoptDraftClone && this.body?.draftCloneSession) {
          console.log(
            '[OffscreenPromptApi] ⚡ Adoptando draftCloneSession pre-calentada para streaming...',
          );
          ephemeralCloneSession = this.body.draftCloneSession;
          adoptedDraftClone = true;
          this.updateDisposition({
            draftCloneSession: null,
            lastAppendKey: null,
          });
        } else {
          if (this.body?.draftCloneSession) {
            this.destroySessionInstance(this.body.draftCloneSession);
            this.updateDisposition({
              draftCloneSession: null,
              lastAppendKey: null,
            });
          }
          console.log('[OffscreenPromptApi] 🧬 Clonando sesión efímera desde baseSession para streaming...');
          try {
            ephemeralCloneSession = await this.body!.baseSession.clone({
              signal: abortController.signal,
            });
          } catch (cloneErr: any) {
            if (abortController.signal.aborted || cloneErr?.name === 'AbortError') {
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
            if (abortController.signal.aborted) {
              throw new DOMException('Aborted', 'AbortError');
            }
            ephemeralCloneSession = await this.body!.baseSession.clone({
              signal: abortController.signal,
            });
          }
        }
      } else {
        this.assertActiveSession();
      }

      const effectivePrompt = adoptedDraftClone
        ? payload.prompt
        : (payload.fallbackPrompt ?? payload.prompt);
      const fallbackFullPrompt = payload.fallbackPrompt ?? payload.prompt;

      console.log('[OffscreenPromptApi] 🚀 Despachando promptStreaming nativo con prompt:', effectivePrompt);
      const options = this.resolveStreamingOptions(payload, abortController.signal);
      console.log('[OffscreenPromptApi] 📋 Stream preflight:', {
        constraintKeys: Object.keys(
          (options.responseConstraint as { properties?: Record<string, unknown> })?.properties ?? {},
        ),
        promptChars: effectivePrompt.length,
        useFreshClone,
        adoptedDraftClone,
        inputUsage: useFreshClone
          ? (ephemeralCloneSession?.inputUsage ?? 0)
          : (this.body?.activeSession?.inputUsage ?? null),
        inputQuota: this.body?.activeSession?.inputQuota ?? null,
      });
      let cloneRetried = false;
      let preRecoveredRead: ReadableStreamReadResult<string> | null = null;
      let activeReader: ReadableStreamDefaultReader<string> | null = null;
      let emittedChunks = 0;
      let streamTerminated = false;
      let nativeStreamDone = false;

      abortController.signal.addEventListener(
        'abort',
        () => {
          streamTerminated = true;
          if (activeReader) {
            void activeReader
              .cancel('ABORTED')
              .catch(() => {})
              .finally(() => {
                destroyEphemeralClone();
                this.notifyStreamIdle();
              });
          } else {
            destroyEphemeralClone();
            this.notifyStreamIdle();
          }
        },
        { once: true },
      );

      try {
        const rawStream = this.dispatchNativeStream(
          effectivePrompt,
          options,
          ephemeralCloneSession ?? undefined,
        );
        activeReader = rawStream.getReader();
      } catch (openErr: any) {
        const canRecoverDraft =
          adoptedDraftClone &&
          !abortController.signal.aborted &&
          openErr?.name !== 'AbortError' &&
          typeof this.body?.baseSession?.clone === 'function';
        const canRecover =
          !useFreshClone &&
          !abortController.signal.aborted &&
          openErr?.name !== 'AbortError';
        if (canRecoverDraft) {
          console.warn(
            `[OffscreenPromptApi] 🔄 Error abriendo stream en draftCloneSession (${openErr?.name ?? 'Error'}). Reintentando en clon fresco con prompt completo...`,
          );
          destroyEphemeralClone();
          ephemeralCloneSession = await this.body!.baseSession.clone({
            signal: abortController.signal,
          });
          const retryStream = this.dispatchNativeStream(
            fallbackFullPrompt,
            options,
            ephemeralCloneSession ?? undefined,
          );
          activeReader = retryStream.getReader();
        } else if (!canRecover) {
          destroyEphemeralClone();
          throw openErr;
        } else {
          cloneRetried = true;
          console.warn(
            `[OffscreenPromptApi] 🔄 Sesión destruida o inválida al abrir promptStreaming (${openErr?.name ?? 'Error'}). Recuperando sesión y reintentando...`,
          );
          try {
            const recovered = await this.recoverStreamReaderAfterFailure(
              fallbackFullPrompt,
              options,
              openErr?.name === 'InvalidStateError',
              abortController.signal,
            );
            activeReader = recovered.reader;
            preRecoveredRead = recovered.firstRead;
          } catch (recoverErr: any) {
            if (!abortController.signal.aborted && recoverErr?.name !== 'AbortError') {
              this.updateDisposition({
                activeSession: null,
                baseSession: null,
              });
            }
            throw recoverErr;
          }
        }
      }

      const safeClose = (controller: ReadableStreamDefaultController<string>) => {
        if (!streamTerminated) {
          streamTerminated = true;
          try {
            controller.close();
          } catch {
            // Ignorar si ya fue cerrado o cancelado aguas abajo
          }
        }
      };

      const safeEnqueue = (
        controller: ReadableStreamDefaultController<string>,
        chunk: string,
      ): boolean => {
        let enqueued = false;
        if (!streamTerminated) {
          try {
            controller.enqueue(chunk);
            enqueued = true;
          } catch {
            streamTerminated = true;
          }
        }
        return enqueued;
      };

      const safeError = (
        controller: ReadableStreamDefaultController<string>,
        err: unknown,
      ) => {
        if (!streamTerminated) {
          streamTerminated = true;
          try {
            controller.error(err);
          } catch {
            // Ignorar si ya fue cerrado o cancelado aguas abajo
          }
        }
      };

      const drainRemainingTokensGracefully = async () => {
        if (nativeStreamDone) {
          if (!useFreshClone) {
            this.emitQuotaSnapshot(false);
          }
          destroyEphemeralClone();
          this.notifyStreamIdle();
        } else {
          let tailChars = 0;
          const startedAt = Date.now();
          let draining = true;
          try {
            while (draining && activeReader && !abortController?.signal.aborted) {
              const { done, value } = await activeReader.read();
              if (done) {
                nativeStreamDone = true;
                draining = false;
              } else {
                tailChars += String(value ?? '').length;
                if (tailChars > 320 || Date.now() - startedAt > 2200) {
                  draining = false;
                  await activeReader.cancel('TAIL_LIMIT').catch(() => {});
                }
              }
            }
          } catch {
            // Ignorar cierre/aborto de drenaje residual
          } finally {
            console.log('[OffscreenPromptApi] 🏁 Stream nativo cerrado limpiamente tras JSON.');
            if (!useFreshClone) {
              this.emitQuotaSnapshot(false);
            }
            destroyEphemeralClone();
            this.notifyStreamIdle();
          }
        }
      };

      const stream = new ReadableStream<string>({
        pull: async (controller) => {
          if (!streamTerminated) {
            try {
              if (!activeReader) {
                throw new DOMException('Aborted', 'AbortError');
              }
              const readResult = preRecoveredRead ?? (await activeReader.read());
              preRecoveredRead = null;
              const { done, value } = readResult;
              if (done) {
                nativeStreamDone = true;
              }
              if (!streamTerminated) {
                if (done) {
                  this.notifyStreamIdle();
                  if (!useFreshClone) {
                    this.emitQuotaSnapshot(false);
                  }
                  destroyEphemeralClone();
                  safeClose(controller);
                } else if (safeEnqueue(controller, value)) {
                  emittedChunks++;
                }
              }
            } catch (err: any) {
              if (streamTerminated) {
                destroyEphemeralClone();
                this.notifyStreamIdle();
              } else {
                const isOutputTruncated =
                  err?.name === 'QuotaExceededError' &&
                  emittedChunks > 0 &&
                  /output limits|truncated/i.test(String(err?.message ?? ''));
                const canRetryViaRecovery =
                  !useFreshClone &&
                  !isOutputTruncated &&
                  emittedChunks === 0 &&
                  !cloneRetried &&
                  !abortController?.signal.aborted &&
                  err?.name !== 'AbortError';

                if (isOutputTruncated) {
                  nativeStreamDone = true;
                  this.notifyStreamIdle();
                  console.warn(
                    '[OffscreenPromptApi] ⚠️ Respuesta truncada por límite de salida de Chrome tras emitir chunks. Cerrando stream limpiamente.',
                  );
                  if (!useFreshClone) {
                    this.emitQuotaSnapshot(true);
                  }
                  destroyEphemeralClone();
                  safeClose(controller);
                } else if (canRetryViaRecovery) {
                  cloneRetried = true;
                  const preferFullRecreate = err?.name === 'InvalidStateError';
                  console.warn(
                    `[OffscreenPromptApi] 🔄 Error transitorio sin salida (${err?.name ?? 'Error'}). ${preferFullRecreate ? 'Recreando baseSession' : 'Clonando baseSession / recreando'} y reintentando turno...`,
                  );
                  try {
                    const recovered = await this.recoverStreamReaderAfterFailure(
                      payload.prompt,
                      options,
                      preferFullRecreate,
                      abortController?.signal,
                    );
                    activeReader = recovered.reader;
                    const { done: retryDone, value: retryValue } = recovered.firstRead;
                    if (retryDone) {
                      nativeStreamDone = true;
                    }
                    if (!streamTerminated) {
                      if (retryDone) {
                        this.notifyStreamIdle();
                        this.emitQuotaSnapshot(false);
                        safeClose(controller);
                      } else if (safeEnqueue(controller, retryValue)) {
                        emittedChunks++;
                      }
                    }
                  } catch (retryErr: any) {
                    if (
                      retryErr?.name === 'InvalidStateError' &&
                      !abortController?.signal.aborted
                    ) {
                      this.updateDisposition({
                        activeSession: null,
                        baseSession: null,
                      });
                    }
                    this.notifyStreamIdle();
                    if (!streamTerminated) {
                      await this.handleStreamError(retryErr, payload.requestId, abortController?.signal);
                      safeError(controller, retryErr);
                    }
                  }
                } else {
                  destroyEphemeralClone();
                  this.notifyStreamIdle();
                  await this.handleStreamError(err, payload.requestId, abortController?.signal);
                  safeError(controller, err);
                }
              }
            }
          }
        },
        cancel: async (reason) => {
          streamTerminated = true;
          if (reason === 'JSON_COMPLETE') {
            void drainRemainingTokensGracefully();
          } else {
            await activeReader?.cancel(reason).catch(() => {});
            destroyEphemeralClone();
            this.notifyStreamIdle();
            if (!abortController?.signal.aborted) {
              abortController?.abort();
            }
          }
        },
      });

      const streamedRes: PromptApiStreamedResult = {
        stream,
        requestId: payload.requestId,
      };
      this.publishLocalHybridStatus();
      this.updateDisposition({
        isStreamingActive: true,
        activeAbortController: abortController,
        pendingStreamedResult: streamedRes,
        streamedEventId: (this.body?.streamedEventId ?? 0) + 1,
      });
    } catch (err: any) {
      destroyEphemeralClone();
      this.notifyStreamIdle();
      await this.handleStreamError(err, payload.requestId, abortController?.signal);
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
        const quotaRes: PromptApiQuotaResult = {
          inputUsage,
          inputQuota,
          ratio,
          overflow,
          timestamp: now,
        };
        this.updateDisposition({
          lastQuotaResult: quotaRes,
          quotaEventId: (this.body?.quotaEventId ?? 0) + 1,
        });
      }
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
