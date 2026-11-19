import { type Cooky, type Signal, onDispositionEqual, onDispositionChanged } from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/engine/offscreen';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import type { ChangedPayload } from '@nhiko/capability-communication/types';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  SignalType as LlmSignalType,
  DataType as LlmDataType,
  LlmIntent,
} from '@nhiko/uca-llm/constants';
import type { LlmStreamedResult, LlmQuotaResult } from '@nhiko/uca-llm/types';
import { OffscreenHearingUca } from '@nhiko/uca-hearing/engine/offscreen';
import { SignalType as HearingSignalType } from '@nhiko/uca-hearing/constants';
import type {
  HearingStreamResult,
  TranscriptDelta,
} from '@nhiko/uca-hearing/types';
import { OffscreenVoiceUca } from '@nhiko/uca-voice/engine/offscreen';
import { SignalType as VoiceSignalType } from '@nhiko/uca-voice/constants';
import { OffscreenPageInteractionUca } from '@nhiko/uca-page-interaction/engine/offscreen';
import { OffscreenStorage } from '@nhiko/capability-storage/engine/offscreen';
import {
  SignalType as StorageSignalType,
  DataType as StorageDataType,
} from '@nhiko/capability-storage/constants';
import { OffscreenSummarizer } from '@nhiko/capability-summarizer/engine/offscreen';
import {
  SignalType as SummarizerSignalType,
  DataType as SummarizerDataType,
} from '@nhiko/capability-summarizer/constants';
import type { SummarizerSummarizedResult } from '@nhiko/capability-summarizer/types';
import type {
  DomChangedPayload,
} from '@nhiko/capability-dom/schema';
import {
  type NavigationChangedPayload,
  type NavigationSession,
} from '@nhiko/uca-navigation/types';
import { isConversationalNonNavigationIntent } from '@nhiko/uca-navigation/schema';
import {
  SignalType as ActionsSignalType,
  type ActionExecutionResult,
} from '@nhiko/uca-actions/types';
import { classifyActionIntentDomains } from '@nhiko/uca-actions/schema';
import { AssistantUca as BaseAssistantUca } from './index.mjs';
import {
  SignalType,
  DataType,
  DEFAULT_ASSISTANT_TEMPERATURE,
  DEFAULT_ASSISTANT_TOP_K,
  ASSISTANT_SESSION_STORAGE_KEY,
  DEFAULT_MAX_PERSISTED_TURNS,
  DEFAULT_WORKFLOW_STATES,
  PURE_STOP_COMMAND_REGEX,
} from '../constants.mjs';
import {
  assistantResponseSchema,
  assistantSpeakPayloadSchema,
  resolveContextualSystemInstruction,
  persistedAssistantMemorySchema,
} from '../schema.mjs';
import type {
  AssistantBody,
  AssistantConfigurePayload,
  AssistantDownloadPayload,
  AssistantPreparePayload,
  AssistantListenPayload,
  AssistantThinkPayload,
  AssistantSpeakPayload,
  AssistantCallResult,
  AssistantNavigationIntent,
  WorkflowStateName,
  WorkflowStateMachine,
  ConversationSession,
} from '../types.mjs';

/**
 * Offscreen Assistant UCA (`@nhiko/uca-assistant`).
 * Corre dentro del documento Offscreen de Chrome, inervando directamente a OffscreenLlmUca,
 * Communication y OffscreenSpeechRecognition con acceso completo al DOM Window y micrófono.
 */
export class OffscreenAssistantUca extends BaseAssistantUca {
  static override readonly __ID__ = 'offscreen-assistant';
  static override readonly AIM =
    'Gestionar las acciones, habla, navegación y pensamiento del asistente cognitivo en el contexto Offscreen';

  static override disposition = {
    ...BaseAssistantUca.disposition,
    reactTo: [
      ...((BaseAssistantUca.disposition.reactTo as string[]) ?? []),
      CommunicationSignalType.CHANGED,
      HearingSignalType.STREAM,
      HearingSignalType.STARTED,
      HearingSignalType.STOPPED,
      HearingSignalType.ERROR,
      LlmSignalType.STREAMED,
      LlmSignalType.INTENT,
      LlmSignalType.QUOTA,
      SummarizerSignalType.SUMMARIZED,
      SummarizerSignalType.ERROR,
      VoiceSignalType.SPEAKING,
      VoiceSignalType.SPOKEN,
      VoiceSignalType.STOPPED,
      VoiceSignalType.ERROR,
      StorageSignalType.GOT,
    ],
    inputs: [
      ...((BaseAssistantUca.disposition.inputs as any[]).filter(
        (input) =>
          input.signal !== LlmSignalType.SESSION_CREATED &&
          input.signal !== LlmSignalType.STREAMED &&
          input.signal !== LlmSignalType.RESPONSE &&
          input.signal !== SignalType.RESPONSE &&
          input.signal !== SignalType.SPEAK,
      ) ?? []),
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Confirmar creación de sesión LLM e inyectar resumen si existe',
        handler: OffscreenAssistantUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: SignalType.SPEAK,
        type: DataType.SPEAK_PAYLOAD,
        schema: assistantSpeakPayloadSchema,
        description: 'Emitir locución discreta a Voice UCA usando lector de payload',
        handler: OffscreenAssistantUca.prototype.handleSpeak,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Reaccionar a eventos de Session Storage sincronizados desde Pages',
        handler: OffscreenAssistantUca.prototype.handleCommunicationChanged,
      },
      {
        signal: HearingSignalType.STREAM,
        description: 'Recibir ReadableStream de deltas estables desde Hearing UCA',
        handler: OffscreenAssistantUca.prototype.handleHearingStream,
      },
      {
        signal: LlmSignalType.STREAMED,
        type: LlmDataType.STREAMED_RESULT,
        description: 'Recibir ReadableStream transformado desde LLM y ramificarlo a Voice UCA y PiP sin locks',
        handler: OffscreenAssistantUca.prototype.handleOffscreenLlmStreamed,
      },
      {
        signal: LlmSignalType.INTENT,
        type: LlmDataType.INTENT_RESULT,
        description: 'Recibir intención estructurada tras finalizar el stream de respuesta para delegarla a Navigation UCA',
        handler: OffscreenAssistantUca.prototype.handleOffscreenLlmIntent,
      },
      {
        signal: LlmSignalType.QUOTA,
        type: LlmDataType.QUOTA_RESULT,
        description: 'Monitorear cuota de contexto de Prompt API y rotar sesión vía clone()',
        handler: OffscreenAssistantUca.prototype.handleLlmQuota,
      },
      {
        signal: SummarizerSignalType.SUMMARIZED,
        type: SummarizerDataType.SUMMARIZED_RESULT,
        description: 'Recibir resumen de conversación y disparar rotación limpia de sesión',
        handler: OffscreenAssistantUca.prototype.handleSummarizerSummarized,
      },
      {
        signal: SummarizerSignalType.ERROR,
        type: SummarizerDataType.ERROR_RESULT,
        description: 'Recuperar rotación si Summarizer API falla',
        handler: OffscreenAssistantUca.prototype.handleSummarizerError,
      },
      {
        signal: VoiceSignalType.SPEAKING,
        type: VoiceSignalType.SPEAKING,
        description: 'Reaccionar al inicio de reproducción física de voz en altavoces',
        handler: OffscreenAssistantUca.prototype.handleVoiceSpeaking,
      },
      {
        signal: VoiceSignalType.SPOKEN,
        type: VoiceSignalType.SPOKEN,
        description: 'Reaccionar a la finalización de síntesis de voz en Voice UCA',
        handler: OffscreenAssistantUca.prototype.handleVoiceSpoken,
      },
      {
        signal: VoiceSignalType.STOPPED,
        type: VoiceSignalType.STOPPED,
        description: 'Reaccionar a la detención efectiva de voz en Voice UCA tras interrupción o stop',
        handler: OffscreenAssistantUca.prototype.handleVoiceStopped,
      },
      {
        signal: VoiceSignalType.ERROR,
        type: VoiceSignalType.ERROR,
        description: 'Reaccionar a errores en Voice UCA',
        handler: OffscreenAssistantUca.prototype.handleVoiceError,
      },
      {
        signal: StorageSignalType.GOT,
        type: StorageDataType.GOT,
        description: 'Hidratar memoria de sesión de asistente desde OffscreenStorage',
        handler: OffscreenAssistantUca.prototype.handleStorageGot,
      },
    ],
    outputs: [
      ...((BaseAssistantUca.disposition.outputs as any[]) ?? []),
      {
        signal: HearingSignalType.START,
        description: 'Iniciar escucha activa en Hearing UCA',
      },
      {
        signal: HearingSignalType.STOP,
        description: 'Detener escucha activa en Hearing UCA',
      },
      {
        signal: HearingSignalType.FEED_STREAM,
        description: 'Canalizar ReadableStream de locución hacia Hearing UCA para puerta Half-Duplex y eco',
      },
      {
        signal: HearingSignalType.FEED_SPOKEN,
        description: 'Alimentar estado y frases pronunciadas por el asistente a Hearing UCA',
      },
      {
        signal: LlmSignalType.STREAM,
        description: 'Compartir ReadableStream de voz hacia LLM',
      },
      {
        signal: LlmSignalType.CANCEL,
        description: 'Cancelar inferencia activa en LLM UCA ante interrupción o barge-in',
      },
      {
        signal: VoiceSignalType.SETUP,
        description: 'Configurar parámetros de voz en Voice UCA',
      },
      {
        signal: VoiceSignalType.STREAM,
        description: 'Canalizar flujo de texto en tiempo real hacia Voice UCA',
      },
      {
        signal: VoiceSignalType.SPEAK,
        description: 'Despachar locución a Voice UCA',
      },
      {
        signal: VoiceSignalType.STOP,
        description: 'Detener síntesis de voz activa en Voice UCA',
      },
      {
        signal: SignalType.SPOKEN,
        description: 'Notificar que la locución ha finalizado',
      },
      {
        signal: SummarizerSignalType.SUMMARIZE,
        description: 'Solicitar resumen compacto del historial de conversación antes de rotar sesión',
      },
      {
        signal: LlmSignalType.APPEND,
        description: 'Inyectar contexto o resumen en caliente en la sesión activa del LLM',
      },
      {
        signal: StorageSignalType.GET,
        type: StorageDataType.GET,
        description: 'Solicitar memoria de sesión persistida a OffscreenStorage',
      },
      {
        signal: StorageSignalType.SET,
        type: StorageDataType.SET,
        description: 'Persistir memoria de sesión en OffscreenStorage',
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
      this.addToCatalog(OffscreenHearingUca, { source: `${this.id}:${OffscreenHearingUca.__ID__}` }),
      this.addToCatalog(OffscreenVoiceUca, { source: `${this.id}:${OffscreenVoiceUca.__ID__}` }),
      this.addToCatalog(OffscreenPageInteractionUca, { source: `${this.id}:${OffscreenPageInteractionUca.__ID__}` }),
      this.addToCatalog(OffscreenSummarizer, { source: `${this.id}:${OffscreenSummarizer.__ID__}` }),
      this.addToCatalog(OffscreenStorage),
    ];
  }

  constructor(id: string = OffscreenAssistantUca.__ID__) {
    super(id);
  }

  protected override async onReady(): Promise<void> {
    await super.onReady?.();
    this.pulse(StorageSignalType.GET, { key: ASSISTANT_SESSION_STORAGE_KEY });
    queueMicrotask(() => {
      void this.prewarmPromptApiOnReady();
    });
  }

  private async prewarmPromptApiOnReady(): Promise<void> {
    try {
      const lm = (globalThis as any)?.LanguageModel ?? (globalThis as any)?.ai?.languageModel;
      if (typeof lm?.availability === 'function' && !this.body?.sessionRequested) {
        const lang = this.body?.listenLanguage ?? 'es';
        const normLang = lang.split('-')[0] || 'es';
        const availability = await lm.availability({
          expectedInputs: [{ type: 'text', languages: [normLang] }],
          expectedOutputs: [{ type: 'text', languages: [normLang] }],
        }).catch(() => 'unknown');
        if (
          (availability === 'available' || availability === 'readily') &&
          !this.body?.sessionRequested &&
          this.body?.status !== 'preparing' &&
          this.body?.status !== 'ready'
        ) {
          console.log('[OffscreenAssistant] ⚡ Precalentando LanguageModel en background al arrancar Offscreen...');
          this.handlePrepare({
            type: SignalType.PREPARE,
            source: this.id,
            property: 'prepare',
            value: {
              language: lang,
              systemInstruction: this.resolveSystemInstruction(lang),
            },
          } as unknown as Signal<AssistantPreparePayload>);
        }
      }
    } catch {
      // Ignorar fallo en precalentamiento proactivo
    }
  }

  private isSearchEngineUrl(url?: string): boolean {
    return /https?:\/\/(?:www\.)?(?:google\.|bing\.|duckduckgo\.|search\.yahoo\.)/i.test(
      url ?? '',
    );
  }

  private resolveWorkflowStateMachine(nextCurrent?: WorkflowStateName): WorkflowStateMachine {
    const existing = this.body?.workflowStateMachine;
    return {
      current: nextCurrent ?? existing?.current ?? 'analize',
      states: existing?.states ?? DEFAULT_WORKFLOW_STATES,
    };
  }

  private syncWorkflowMachineWithNavigation(
    url?: string,
    options?: { markNavigateDone?: boolean },
  ): WorkflowStateMachine {
    const prev = this.resolveWorkflowStateMachine();
    const isWeb = Boolean(url && this.isHttpUrl(url));
    const isSerp = isWeb && this.isSearchEngineUrl(url);
    const isPortal = isWeb && !isSerp;
    const nextCurrent: WorkflowStateName =
      options?.markNavigateDone && isPortal && prev.current === 'navigate'
        ? 'interaction'
        : options?.markNavigateDone && isSerp && prev.current === 'analize'
          ? 'navigate'
          : !isWeb && prev.current === 'interaction'
            ? 'speak'
            : prev.current;

    return {
      current: nextCurrent,
      states: {
        ...prev.states,
        analize: {
          ...prev.states.analize,
          status: 'ready',
        },
        speak: {
          ...prev.states.speak,
          status: 'ready',
        },
        navigate: {
          ...prev.states.navigate,
          status: options?.markNavigateDone && isPortal ? 'done' : 'ready',
        },
        interaction: {
          ...prev.states.interaction,
          status: isPortal ? 'ready' : 'pending',
        },
      },
    };
  }

  private resolveUpdatedAssistantSession(updates: {
    status?: WorkflowStateName;
    goal?: string;
    navigationSessionId?: string | null;
    workflow?: WorkflowStateMachine;
    summary?: string;
    dialogs?: Array<{ role: 'user' | 'assistant'; text: string; timestamp: number }>;
  }): ConversationSession {
    const prev = this.body?.assistantSession;
    const resolvedWorkflow =
      updates.workflow ?? prev?.workflow ?? this.body?.workflowStateMachine;
    const now = Date.now();
    return {
      id: prev?.id ?? `assistant_${now}`,
      goal: updates.goal ?? prev?.goal ?? '',
      navigationSessionId:
        updates.navigationSessionId !== undefined
          ? updates.navigationSessionId
          : (prev?.navigationSessionId ?? null),
      status: updates.status ?? resolvedWorkflow?.current ?? prev?.status ?? 'analize',
      ...(resolvedWorkflow ? { workflow: resolvedWorkflow } : {}),
      timestamp: now,
      ...(updates.summary !== undefined
        ? { summary: updates.summary }
        : prev?.summary !== undefined
          ? { summary: prev.summary }
          : {}),
      dialogs: updates.dialogs ?? prev?.dialogs ?? this.body?.conversationTurns ?? [],
    };
  }

  private formatOpenTabsSummary(): string {
    const rawTabs = this.body?.navigationSession?.openTabs ?? [];
    const webTabs = rawTabs.filter((t) => this.isHttpUrl(t.url));
    let summary = '';
    if (webTabs.length > 0) {
      const activeUrl =
        this.body?.navigationUrl ?? this.body?.navigationSession?.currentUrl ?? '';
      const activeTabId =
        this.body?.navigationSession?.workingTabId ??
        this.body?.navigationSession?.activeTabId;
      const formatted = webTabs
        .slice(0, 6)
        .map((t, idx) => {
          const isCurrent =
            typeof activeTabId === 'number'
              ? t.tabId === activeTabId
              : Boolean(t.active || (activeUrl && t.url === activeUrl));
          const label = (t.title || t.url).replace(/\s+/g, ' ').trim().slice(0, 48);
          const host = this.formatLinkHost(t.url) || t.url;
          return `${isCurrent ? '[ACTIVA] ' : ''}#${idx + 1} "${label}" (${host})`;
        })
        .join(' | ');
      summary = `[PESTAÑAS ABIERTAS (${webTabs.length})]: ${formatted}`;
    }
    return summary;
  }

  private buildSessionContextBlock(
    statusOverride?: WorkflowStateName,
    goalOverride?: string,
  ): string {
    const workflowMachine = this.resolveWorkflowStateMachine(statusOverride);
    const session = this.resolveUpdatedAssistantSession({
      status: workflowMachine.current,
      workflow: workflowMachine,
      ...(goalOverride !== undefined ? { goal: goalOverride } : {}),
    });
    const navUrl = this.body?.navigationUrl ?? this.body?.lastNavigationChanged?.url ?? '';
    const navigationStatus = !navUrl
      ? 'idle'
      : this.isSearchEngineUrl(navUrl)
        ? 'onsearch'
        : 'onpage';
    const compact = {
      sessionId: session.id,
      goal: session.goal,
      navigationStatus,
      status: session.status,
      timestamp: session.timestamp,
    };
    const activeDef = workflowMachine.states[workflowMachine.current];
    const compactWorkflowState = {
      current: workflowMachine.current,
      canTransition: (['analize', 'speak', 'navigate', 'interaction'] as const).filter(
        (s) => s !== workflowMachine.current,
      ),
      statuses: {
        analize: workflowMachine.states.analize.status,
        speak: workflowMachine.states.speak.status,
        navigate: workflowMachine.states.navigate.status,
        interaction: workflowMachine.states.interaction.status,
      },
      active: {
        goal: activeDef.goal,
        requirements: activeDef.requirements,
        limits: activeDef.limits,
      },
    };
    const tabsSummary = this.formatOpenTabsSummary();
    const lastDom = this.body?.lastDomChanged;
    const activePageLinks =
      lastDom?.url && navUrl && lastDom.url === navUrl
        ? (lastDom.links ?? [])
            .map((l) => (l.text ?? '').replace(/\s+/g, ' ').trim())
            .filter(Boolean)
            .slice(0, 6)
        : [];
    const activePageSummary =
      lastDom?.url && navUrl && lastDom.url === navUrl && (lastDom.title || activePageLinks.length > 0)
        ? `[PÁGINA ACTIVA]: "${(lastDom.title || navUrl).replace(/\s+/g, ' ').trim().slice(0, 64)}"${
            activePageLinks.length > 0 ? ` | Enlaces visibles: ${activePageLinks.join(' | ')}` : ''
          }`
        : '';
    return [
      `[SESIÓN DE ASISTENTE]: ${JSON.stringify(compact)}`,
      `[MAQUINA DE ESTADOS]: ${JSON.stringify(compactWorkflowState)}`,
      ...(tabsSummary ? [tabsSummary] : []),
      ...(activePageSummary ? [activePageSummary] : []),
    ].join('\n');
  }

  private handleStorageGot(signal: Signal<{ key?: string; value?: unknown }>): void {
    const payload = this.extractPayload<{ key?: string; value?: unknown }>(signal?.value);
    if (payload?.key === ASSISTANT_SESSION_STORAGE_KEY && payload.value !== undefined) {
      const parsed = persistedAssistantMemorySchema.safeParse(payload.value);
      if (parsed.success) {
        const data = parsed.data;
        const dialogs = (data.dialogs ?? data.turns ?? []).slice(-DEFAULT_MAX_PERSISTED_TURNS);
        const summary = data.summary;
        const recoveredWorkflow = data.workflow;
        if (summary || dialogs.length > 0 || recoveredWorkflow) {
          const recoveredSession: ConversationSession = {
            id: data.id ?? `assistant_${data.timestamp ?? Date.now()}`,
            goal: data.goal ?? '',
            navigationSessionId: data.navigationSessionId ?? null,
            status: recoveredWorkflow?.current ?? data.status ?? 'analize',
            ...(recoveredWorkflow ? { workflow: recoveredWorkflow } : {}),
            timestamp: data.timestamp ?? data.updatedAt ?? Date.now(),
            ...(summary ? { summary } : {}),
            dialogs,
          };
          const recoveredInitialPrompts = dialogs.slice(-3).map((d) => ({
            role: d.role,
            content: d.text,
          }));
          console.log(
            `[OffscreenAssistant] 💾 Sesión recuperada de Storage (id=${recoveredSession.id}, state=${recoveredSession.status}, dialogs=${dialogs.length}, seeded=${recoveredInitialPrompts.length}, summary=${summary?.length ?? 0} chars)`,
          );
          this.updateDisposition({
            ...(summary ? { sessionSummary: summary, pendingSummaryInject: true } : {}),
            ...(recoveredWorkflow ? { workflowStateMachine: recoveredWorkflow } : {}),
            assistantSession: recoveredSession,
            conversationTurns: dialogs,
            ...(recoveredInitialPrompts.length > 0
              ? { initialPrompts: recoveredInitialPrompts }
              : {}),
          });
        }
      }
    }
  }

  private buildRecordedTurnPatch(
    role: 'user' | 'assistant',
    rawText: string,
    sessionUpdates?: { status?: WorkflowStateName; goal?: string },
  ): Partial<AssistantBody> {
    const text = rawText.trim();
    let patch: Partial<AssistantBody> = {};
    if (text) {
      const existing = this.body?.assistantSession?.dialogs ?? this.body?.conversationTurns ?? [];
      const prevTurn = existing[existing.length - 1];
      const isDuplicate = prevTurn?.role === role && prevTurn?.text === text;
      const nextTurns = (
        isDuplicate
          ? existing
          : [...existing, { role, text, timestamp: Date.now() }]
      ).slice(-DEFAULT_MAX_PERSISTED_TURNS);
      patch = {
        conversationTurns: nextTurns,
        assistantSession: this.resolveUpdatedAssistantSession({
          ...sessionUpdates,
          dialogs: nextTurns,
        }),
      };
    }
    return patch;
  }

  private persistAssistantSessionToStorage(): void {
    const dialogs = this.body?.assistantSession?.dialogs ?? this.body?.conversationTurns ?? [];
    if (dialogs.length > 0 || this.body?.sessionSummary || this.body?.workflowStateMachine) {
      const session = this.resolveUpdatedAssistantSession({
        dialogs,
        ...(this.body?.workflowStateMachine ? { workflow: this.body.workflowStateMachine } : {}),
        ...(this.body?.sessionSummary ? { summary: this.body.sessionSummary } : {}),
      });
      this.pulse(StorageSignalType.SET, {
        key: ASSISTANT_SESSION_STORAGE_KEY,
        value: session,
      });
    }
  }

  @onDispositionChanged('conversationTurns')
  private onConversationTurnsPersist(): void {
    this.persistAssistantSessionToStorage();
  }

  @onDispositionChanged('workflowStateMachine')
  private onWorkflowStateMachinePersist(): void {
    this.persistAssistantSessionToStorage();
  }

  private recordConversationTurn(role: 'user' | 'assistant', rawText: string): void {
    const patch = this.buildRecordedTurnPatch(role, rawText);
    if (patch.conversationTurns) {
      this.updateDisposition(patch);
    }
  }

  private commitFinalizedUserTurn(userText: string): void {
    const trimmed = userText.trim();
    const turnPatch =
      this.body?.isExploring && trimmed
        ? this.buildRecordedTurnPatch('user', trimmed, {
          goal: trimmed,
        })
        : {};
    const needsFlagReset = Boolean(
      this.body?.isFeedbackTurn ||
      this.body?.awaitingNavigationResult ||
      this.body?.pendingDomRequestPayload,
    );

    if (needsFlagReset || turnPatch.conversationTurns || trimmed || this.body?.pendingAbortedUserText) {
      this.updateDisposition({
        ...(needsFlagReset
          ? {
            isFeedbackTurn: false,
            awaitingNavigationResult: false,
            pendingDomRequestPayload: null,
          }
          : {}),
        ...(trimmed
          ? {
            lastFinalizedUserText: trimmed,
            pendingAbortedUserText: null,
            abortNavigationEventId: (this.body?.abortNavigationEventId ?? 0) + 1,
          }
          : {}),
        ...turnPatch,
      });
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleStorageCheckSuitability(signal);
    this.handleStorageConfigure(signal as any);
    this.handleStorageDownload(signal as any);
    this.handleStoragePrepare(signal as any);
    this.handleStorageListen(signal as any);
    this.handleStorageThink(signal as any);
    this.handleStorageSpeak(signal as any);
    this.handleNavigationSessionChanged(signal as any);
    this.handleNavigationChanged(signal as any);
    this.handleDomChanged(signal as any);
    this.handleActionsResult(signal as any);
    this.handleActionsVisualContext(signal as any);
    this.handleNavigationExploringChanged(signal as any);
  }

  @onStorageChanged(SignalType.CHECK_SUITABILITY)
  private handleStorageCheckSuitability(signal: Signal): void {
    console.log('[OffscreenAssistant] Solicitud de verificación de viabilidad recibida desde Pages');
    this.handleCheckSuitability(signal);
  }

  @onStorageChanged<AssistantConfigurePayload>(SignalType.CONFIGURE)
  private handleStorageConfigure(signal: Signal<AssistantConfigurePayload>): void {
    const value = signal.value;
    console.log('[OffscreenAssistant] Configuración recibida desde Pages:', value);
    this.updateDisposition({
      ...this.buildConfigureDispositionPatch(value, true),
      status: 'downloading',
      availableResult: {
        available: true,
        status: 'available',
        isLocalFeasible: true,
      },
      availableSyncId: (this.body?.availableSyncId ?? 0) + 1,
    });
  }

  @onStorageChanged<AssistantDownloadPayload>(SignalType.DOWNLOAD)
  private handleStorageDownload(signal: Signal<AssistantDownloadPayload>): void {
    const value = signal.value;
    console.log('[OffscreenAssistant] Comando de descarga recibido desde Pages:', value);
    this.handleDownload({ ...signal, value });
  }

  @onStorageChanged<AssistantPreparePayload>(SignalType.PREPARE)
  private handleStoragePrepare(signal: Signal<AssistantPreparePayload>): void {
    const value = signal.value;
    console.log('[OffscreenAssistant] Comando de preparación recibido desde Pages:', value);
    this.handlePrepare({ ...signal, value });
  }

  @onStorageChanged<AssistantListenPayload>(SignalType.LISTEN)
  private handleStorageListen(signal: Signal<AssistantListenPayload>): void {
    const value = signal.value;
    console.log('[OffscreenAssistant] Comando listen recibido desde Pages:', value);
    this.updateDisposition({
      ...this.buildListenDispositionPatch(value),
      hasIntroduced: true,
      hearingStartRequestId: (this.body?.hearingStartRequestId ?? 0) + 1,
    });
  }

  @onStorageChanged<AssistantThinkPayload>(SignalType.THINK)
  private handleStorageThink(signal: Signal<AssistantThinkPayload>): void {
    const value = signal.value;
    console.log('[OffscreenAssistant] Comando think recibido desde Pages:', value);
    this.handleThink({ ...signal, value });
  }

  @onStorageChanged<AssistantSpeakPayload>(SignalType.SPEAK)
  private handleStorageSpeak(signal: Signal<AssistantSpeakPayload>): void {
    const value = signal.value;
    console.log('[OffscreenAssistant] Comando speak recibido desde Pages:', value);
    this.handleSpeak({ ...signal, value });
  }

  protected override resolveEffectiveSystemInstruction(): string {
    return this.resolveContextualSystemInstruction();
  }

  private resolveContextualSystemInstruction(): string {
    const customInstruction = this.body?.systemInstruction?.trim();
    const base =
      customInstruction || this.resolveSystemInstruction(this.body?.listenLanguage, { includeTools: true });
    return resolveContextualSystemInstruction({
      baseInstruction: base,
      hasIntroduced: this.body?.hasIntroduced,
    });
  }

  private handleHearingStream(signal: Signal): void {
    const payload = signal.value as HearingStreamResult | undefined;
    const stream = payload?.stream as ReadableStream<TranscriptDelta> | undefined;
    if (stream) {
      console.log('[OffscreenAssistant] 🎙️ ReadableStream recibido de Hearing UCA. Ramificando mediante tee()...');

      // Inspector de barge-in acústico/léxico en el stream de escucha:
      // detecta interrupciones vocales inmediatas (bargeIn: true) y activa la detención física del TTS
      const bargeInInspector = new TransformStream<TranscriptDelta, TranscriptDelta>({
        transform: (chunk, controller) => {
          const hasChunkSpeech = Boolean(
            (chunk.preview || chunk.delta || chunk.accumulated || '').trim(),
          );
          if (chunk.bargeIn) {
            this.interruptAssistantSpeech(chunk);
          } else if (!chunk.isFinal && hasChunkSpeech && !this.body?.isUserSpeaking) {
            this.updateDisposition({
              isUserSpeaking: true,
              lastUserVoiceAt: Date.now(),
              pendingDomFeedback: null,
              pendingTabEventPrompt: null,
              pendingActionResultFeedback: null,
            });
          } else if (chunk.isFinal && this.body?.isUserSpeaking) {
            this.updateDisposition({ isUserSpeaking: false });
          }
          controller.enqueue(chunk);
        },
      });

      const inspectedStream = stream.pipeThrough(bargeInInspector);

      // Ramificar el stream: una rama hacia LLM y otra hacia la UI (Session Storage / PiP)
      const [llmRawStream, uiStream] = inspectedStream.tee();

      // Transformador para el LLM: registra el turno del usuario e inyecta responseConstraint vivo por turno
      const llmStream = llmRawStream.pipeThrough(
        new TransformStream<
          TranscriptDelta,
          TranscriptDelta & {
            responseConstraint?: Record<string, unknown>;
            systemInstruction?: string;
            expectIntent?: boolean;
          }
        >({
          transform: (chunk, controller) => {
            if (chunk.isFinal) {
              const userText = chunk.accumulated || chunk.delta || '';
              const trimmedUserText = userText.trim();
              if (PURE_STOP_COMMAND_REGEX.test(trimmedUserText)) {
                console.log(
                  `[OffscreenAssistant] 🛑 Comando explícito de parada recibido ("${trimmedUserText}"). Deteniendo sin re-inferir.`,
                );
                if (this.body?.status === 'speaking' || this.body?.status === 'thinking') {
                  this.interruptAssistantSpeech({ ...chunk, bargeIn: true });
                } else {
                  this.commitFinalizedUserTurn('');
                }
              } else {
                const abortedPrefix = this.body?.pendingAbortedUserText?.trim();
                const mergedUserText = abortedPrefix
                  ? `${abortedPrefix} ${trimmedUserText}`.trim()
                  : userText;
                this.commitFinalizedUserTurn(mergedUserText);
                const turnPrompt = this.body?.isExploring
                  ? `${this.buildSessionContextBlock(undefined, mergedUserText)}\n\n${mergedUserText}`
                  : mergedUserText;
                controller.enqueue({
                  ...chunk,
                  accumulated: turnPrompt,
                  responseConstraint: this.resolveResponseConstraint(this.body?.listenLanguage, false),
                  systemInstruction: this.resolveContextualSystemInstruction(),
                  expectIntent: Boolean(this.body?.isExploring),
                });
              }
            } else {
              controller.enqueue(chunk);
            }
          },
        })
      );

      this.updateDisposition({
        pendingHearingLlmStream: llmStream,
        pendingHearingUiStream: uiStream,
        hearingStreamId: (this.body?.hearingStreamId ?? 0) + 1,
      });
    }
  }

  /**
   * Barge-in recibido dentro del stream de SpeechRecognition (`TranscriptDelta.bargeIn`):
   * actualiza disposition para que los decoradores reactivos detengan la locución física.
   */
  private interruptAssistantSpeech(chunk: TranscriptDelta): void {
    const hasLexicalBargeIn = Boolean(
      (chunk.preview || chunk.delta || chunk.accumulated || '').trim(),
    );
    const currentStatus = this.body?.status ?? '';
    const isInterruptible =
      currentStatus === 'speaking' ||
      currentStatus === 'thinking' ||
      (hasLexicalBargeIn && currentStatus === 'ready');

    if (isInterruptible) {
      console.log(
        '[OffscreenAssistant] ⚡ BARGE-IN recibido en stream:',
        chunk.preview || chunk.delta || '(acústico neuronal)',
        '| Estado previo:',
        this.body?.status
      );

      const controller = this.body?.activeStreamAbortController;
      if (controller) {
        try {
          controller.abort('Barge-in: usuario interrumpió');
        } catch {
          // Ignorar
        }
      }

      // Cero variables de clase y cero pulsos directos en el handler: todo el estado se gestiona en disposition
      // y los decoradores reactivos (@onDispositionEqual) ejecutan el pulso correspondiente sin desincronizar el flujo.
      const preservedUserText =
        this.body?.status === 'thinking' ? this.body?.lastFinalizedUserText?.trim() || null : null;

      this.updateDisposition({
        status: 'listening',
        interrupted: true,
        isFeedbackTurn: false,
        awaitingNavigationResult: false,
        activeStreamAbortController: null,
        pendingNavigationFeedback: null,
        pendingDomFeedback: null,
        pendingTabEventPrompt: null,
        pendingActionResultFeedback: null,
        pendingDomRequestPayload: null,
        lastFinalizedUserText: null,
        ...(preservedUserText ? { pendingAbortedUserText: preservedUserText } : {}),
        abortNavigationEventId: (this.body?.abortNavigationEventId ?? 0) + 1,
      });
    }
  }

  private handleOffscreenLlmStreamed(signal: Signal): void {
    const payload = this.extractPayload<LlmStreamedResult>(signal.value);
    if (payload?.stream) {
      console.log('[OffscreenAssistant] 🌊 handleOffscreenLlmStreamed despachando streams:', {
        hasSpeechStream: Boolean(payload.speechStream),
        hasChatStream: Boolean(payload.chatStream),
        hasActions: Boolean(payload.actions),
        hasIntroduced: this.body?.hasIntroduced,
      });

      // Si StreamTransformer ya demultiplexó speech y chat, se usan directamente;
      // de lo contrario (texto plano / passthrough), se utiliza un tee() limpio.
      const [rawSpeech, chatStream] =
        payload.speechStream && payload.chatStream
          ? [payload.speechStream, payload.chatStream]
          : payload.stream.tee();

      let assistantTurnBuffer = '';
      const speechStream = rawSpeech.pipeThrough(
        new TransformStream<string, string>({
          transform: (chunk, controller) => {
            assistantTurnBuffer += chunk;
            controller.enqueue(chunk);
          },
          flush: () => {
            if (this.body?.isExploring && assistantTurnBuffer.trim()) {
              this.recordConversationTurn('assistant', assistantTurnBuffer);
            }
          },
        }),
      );

      // Bifurcar speechStream:
      // 1) rama para síntesis física en Voice UCA
      // 2) rama para alimentar el filtro léxico de eco y la puerta Half-Duplex en Hearing UCA
      // 3) rama para transporte cruzado hacia Session Storage (Communication) para Document PiP y UI
      const [voiceStream, remainingSpeech] = speechStream.tee();
      const [hearingStream, pipStream] = remainingSpeech.tee();

      this.updateDisposition({
        status: 'thinking',
        interrupted: false,
        speechText: undefined,
        pendingVoiceStream: voiceStream,
        pendingPipStream: pipStream,
        pendingHearingFeedStream: hearingStream,
        llmStreamedId: (this.body?.llmStreamedId ?? 0) + 1,
      });
    }
  }

  @onDispositionEqual('status', 'speaking')
  private onOffscreenStatusSpeaking(): void {
    this.pulse(HearingSignalType.FEED_SPOKEN, {
      isSpeaking: true,
      ...(this.body?.speechText ? { text: this.body.speechText } : {}),
    });
  }

  private handleVoiceSpeaking(_signal: Signal): void {
    console.log('[OffscreenAssistant] 🔊 Audio físico comenzando a reproducirse en altavoces. Sincronizando assistant.speaking...');
    this.updateDisposition({
      status: 'speaking',
      speakingTimestamp: Date.now(),
      lastFinalizedUserText: null,
      pendingAbortedUserText: null,
      ...(this.body?.isExploring
        ? { assistantSession: this.resolveUpdatedAssistantSession({ status: 'speak' }) }
        : {}),
    });
  }

  @onDispositionChanged<number>('speakingTimestamp')
  private onOffscreenSpeakingChanged(timestamp: number): void {
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.SPEAKING,
      value: { status: 'speaking', timestamp },
    });
  }

  @onDispositionEqual('interrupted', true)
  private onDispositionInterrupted(): void {
    console.log('[OffscreenAssistant] ⚡ Reacción decorador: interrupción confirmada, deteniendo Voice UCA');
    this.pulse(VoiceSignalType.STOP, {});
  }

  @onDispositionEqual('interrupted', true)
  private onDispositionInterruptedCancelLlm(): void {
    this.pulse(LlmSignalType.CANCEL, {});
  }

  @onDispositionChanged<number>('abortNavigationEventId')
  private onAbortNavigationEventIdChanged(eventId?: number): void {
    if (eventId) {
      console.log('[OffscreenAssistant] 🛑 Emitiendo actions.abort hacia Actions UCA...');
      this.pulse(CommunicationSignalType.SET, {
        event: ActionsSignalType.ABORT,
        value: { reason: 'barge-in', timestamp: Date.now() },
      });
    }
  }

  private resolveLatestUserUtterance(): string {
    const dialogs =
      this.body?.assistantSession?.dialogs ?? this.body?.conversationTurns ?? [];
    let latest = '';
    for (let i = dialogs.length - 1; i >= 0; i--) {
      if (dialogs[i]?.role === 'user' && dialogs[i]?.text?.trim()) {
        latest = dialogs[i].text.trim();
        break;
      }
    }
    return (
      latest ||
      this.body?.lastFinalizedUserText?.trim() ||
      this.body?.assistantSession?.goal?.trim() ||
      ''
    );
  }

  private resolvePreviousAssistantOffer(): string {
    const dialogs =
      this.body?.assistantSession?.dialogs ?? this.body?.conversationTurns ?? [];
    let lastUserIdx = -1;
    for (let i = dialogs.length - 1; i >= 0; i--) {
      if (dialogs[i]?.role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    const startIdx = lastUserIdx >= 0 ? lastUserIdx - 1 : dialogs.length - 1;
    let offer = '';
    for (let i = startIdx; i >= 0; i--) {
      if (dialogs[i]?.role === 'assistant' && dialogs[i]?.text?.trim()) {
        offer = dialogs[i].text.trim().slice(0, 320);
        break;
      }
    }
    return offer;
  }

  private handleOffscreenLlmIntent(signal: Signal): void {
    const payload = this.extractPayload<AssistantNavigationIntent>(signal.value);
    const validWorkflowStates = new Set<WorkflowStateName>([
      'analize',
      'speak',
      'navigate',
      'interaction',
    ]);
    const incomingState = payload?.state ?? payload?.stateTurn;
    const prevMachine = this.resolveWorkflowStateMachine();
    const activeName: WorkflowStateName =
      incomingState?.name && validWorkflowStates.has(incomingState.name)
        ? incomingState.name
        : prevMachine.current;
    const transitionAvailable =
      incomingState?.transitionAvailable === true ||
      (incomingState?.transitionAvailable === undefined &&
        Boolean(incomingState?.transition && incomingState.transition !== activeName));
    const resolvedTransition =
      transitionAvailable &&
      incomingState?.transition &&
      incomingState.transition !== activeName &&
      validWorkflowStates.has(incomingState.transition)
        ? incomingState.transition
        : null;
    const nextState: WorkflowStateName =
      resolvedTransition ??
      (incomingState?.name && validWorkflowStates.has(incomingState.name)
        ? incomingState.name
        : payload?.workflowState && validWorkflowStates.has(payload.workflowState)
          ? payload.workflowState
          : activeName);
    const userUtterance = this.resolveLatestUserUtterance();
    const resolvedPurpose = userUtterance || (payload?.purpose ?? '').trim() || nextState;
    const previousOffer = this.resolvePreviousAssistantOffer();
    const resolvedContext = previousOffer
      ? `Decisión del usuario: ${resolvedPurpose} | Oferta previa del asistente: ${previousOffer}`
      : resolvedPurpose || (payload?.context ?? '').trim();

    if (!this.body?.interrupted && resolvedPurpose) {
      const resolvedStateTurn = {
        name: activeName,
        status: incomingState?.status ?? ('done' as const),
        transitionAvailable,
        transition: resolvedTransition,
      };
      const normalizedPayload: AssistantNavigationIntent = {
        ...payload,
        purpose: resolvedPurpose,
        context: resolvedContext,
        workflowState: nextState,
        state: resolvedStateTurn,
        stateTurn: resolvedStateTurn,
        ...(previousOffer ? { assistantOffer: previousOffer } : {}),
      };
      const serializedPayload = JSON.stringify(normalizedPayload);
      const domains = classifyActionIntentDomains(normalizedPayload);
      const hasActionableDomains =
        domains.includeUserData ||
        domains.includePageInteraction ||
        domains.includeNavigation;
      const isConversationalOnly = nextState === 'speak' && !hasActionableDomains;
      const effectiveWorkflowState =
        nextState === 'speak' && hasActionableDomains
          ? domains.includePageInteraction && this.isHttpUrl(this.body?.navigationUrl)
            ? 'interaction'
            : domains.includeNavigation
              ? 'navigate'
              : 'analize'
          : nextState;
      const effectivePayload: AssistantNavigationIntent =
        effectiveWorkflowState === normalizedPayload.workflowState
          ? normalizedPayload
          : { ...normalizedPayload, workflowState: effectiveWorkflowState };

      const updatedMachine: WorkflowStateMachine = {
        current: nextState,
        states: {
          ...prevMachine.states,
          [activeName]: {
            ...prevMachine.states[activeName],
            status: resolvedStateTurn.status,
            transition: resolvedTransition,
          },
        },
      };

      if (!this.body?.isExploring || this.body?.isFeedbackTurn) {
        console.warn(
          `[OffscreenAssistant] 🛡️ Intent emitido fuera de exploración o durante turno de feedback bloqueado: ${serializedPayload}`,
        );
      } else if (isConversationalOnly) {
        console.warn(
          `[OffscreenAssistant] 🛡️ Intent en estado speak descartado antes de despachar a Actions: ${serializedPayload}`,
        );
        this.updateDisposition({
          workflowStateMachine: updatedMachine,
          assistantSession: this.resolveUpdatedAssistantSession({
            status: nextState,
            workflow: updatedMachine,
          }),
        });
      } else {
        const expectsWebChange =
          (domains.includeNavigation || domains.includePageInteraction) &&
          !domains.isPureUserDataOrReport;
        console.log(
          `[OffscreenAssistant] 🧭 Intención delegada a Actions UCA | state=${effectiveWorkflowState} | offer="${previousOffer.slice(0, 70)}": ${JSON.stringify(effectivePayload)}`,
        );
        this.updateDisposition({
          workflowStateMachine: updatedMachine,
          assistantSession: this.resolveUpdatedAssistantSession({
            status: nextState,
            workflow: updatedMachine,
          }),
          pendingNavigationIntent: effectivePayload,
          awaitingNavigationResult: expectsWebChange,
          awaitingNavigationSince: expectsWebChange ? Date.now() : undefined,
          awaitingNavigationStartedUrl: expectsWebChange
            ? (this.body?.lastNavigationChanged?.url ?? this.body?.navigationUrl ?? '')
            : undefined,
          navigationIntentEventId: (this.body?.navigationIntentEventId ?? 0) + 1,
        });
      }
    }
  }

  @onDispositionChanged<number>('domRequestEventId')
  private onDomRequestEventIdChanged(eventId?: number): void {
      const req = this.body?.pendingDomRequestPayload;
      if(eventId && req) {
      console.log(
        `[OffscreenAssistant] 📡 Solicitando DOM bajo demanda a Actions UCA (actions.get-dom): ${JSON.stringify(req)}`,
      );
      this.pulse(CommunicationSignalType.SET, {
        event: ActionsSignalType.GET_DOM,
        value: req,
      });
    }
  }

  @onDispositionChanged<number>('navigationIntentEventId')
  private onNavigationIntentEventIdChanged(eventId?: number): void {
    const intent = this.body?.pendingNavigationIntent;
    if (eventId && intent) {
      console.log(
        `[OffscreenAssistant] 📡 Despachando actions.intent hacia Actions UCA: ${JSON.stringify(intent)}`,
      );
      this.pulse(CommunicationSignalType.SET, {
        event: ActionsSignalType.INTENT,
        value: {
          ...intent,
          sessionId: intent.sessionId ?? this.body?.assistantSession?.id ?? null,
          navigationId: intent.navigationId ?? this.body?.assistantSession?.navigationSessionId ?? null,
          timestamp: Date.now(),
        },
      });
    }
  }

  private handleVoiceStopped(_signal: Signal): void {
    console.log('[OffscreenAssistant] 🛑 Locución física detenida por Voice UCA (interrupción confirmada).');
    this.updateDisposition({
      interrupted: false,
      speechText: undefined,
    });
  }

  private handleVoiceSpoken(signal: Signal): void {
    const spokenText = (signal?.value as { text?: string } | undefined)?.text?.trim();
    const spokenTurnPatch =
      this.body?.isExploring && spokenText
        ? this.buildRecordedTurnPatch('assistant', spokenText, { status: 'speak' })
        : {};
    const pendingActionRes = this.body?.pendingActionResultFeedback;
    const pendingDom = this.body?.pendingDomFeedback;
    const pendingTabPrompt = this.body?.pendingTabEventPrompt;
    const userIsActive =
      Boolean(this.body?.isUserSpeaking) ||
      Date.now() - (this.body?.lastUserVoiceAt ?? 0) < 1500;
    let patch: Partial<AssistantBody>;

    if (pendingActionRes && !this.body?.interrupted && !userIsActive) {
      const feedbackPrompt = this.buildActionResultFeedbackPrompt(pendingActionRes);
      patch = {
        ...spokenTurnPatch,
        status: 'thinking',
        hasIntroduced: true,
        interrupted: false,
        isFeedbackTurn: true,
        speechText: undefined,
        pendingActionResultFeedback: null,
        pendingDomFeedback: null,
        pendingTabEventPrompt: null,
        pendingNavigationFeedback: null,
        thoughtPrompt: feedbackPrompt,
        thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
        spokenTimestamp: Date.now(),
      };
    } else if (pendingDom && !this.body?.interrupted && !userIsActive) {
      console.log(
        '[OffscreenAssistant] 🗣️ Locución finalizada con DOMChanged pendiente. Iniciando turno descriptivo para:',
        pendingDom.url,
      );
      const feedbackPrompt = this.buildDomFeedbackPrompt(pendingDom);
      patch = {
        ...spokenTurnPatch,
        status: 'thinking',
        hasIntroduced: true,
        interrupted: false,
        isFeedbackTurn: true,
        speechText: undefined,
        pendingDomFeedback: null,
        pendingTabEventPrompt: null,
        pendingNavigationFeedback: null,
        thoughtPrompt: feedbackPrompt,
        thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
        spokenTimestamp: Date.now(),
      };
    } else if (pendingTabPrompt && !this.body?.interrupted && !userIsActive) {
      console.log('[OffscreenAssistant] 🗣️ Locución finalizada con evento de pestaña pendiente. Avisando al usuario...');
      patch = {
        ...spokenTurnPatch,
        status: 'thinking',
        hasIntroduced: true,
        interrupted: false,
        isFeedbackTurn: true,
        speechText: undefined,
        pendingTabEventPrompt: null,
        pendingNavigationFeedback: null,
        thoughtPrompt: pendingTabPrompt,
        thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
        spokenTimestamp: Date.now(),
      };
    } else {
      console.log('[OffscreenAssistant] 🗣️ Locución completada por Voice UCA. Sincronizando disposition...');
      patch = {
        ...spokenTurnPatch,
        status: 'listening',
        hasIntroduced: true,
        interrupted: false,
        isFeedbackTurn: false,
        speechText: undefined,
        spokenTimestamp: Date.now(),
      };
    }

    this.updateDisposition(patch);
  }

  private handleVoiceError(signal: Signal): void {
    const errorDetails = signal?.value ? JSON.stringify(signal.value) : 'desconocido';
    console.warn(`[OffscreenAssistant] ⚠️ Error en Voice UCA: ${errorDetails}`);
    this.updateDisposition({
      status: 'ready',
      interrupted: false,
      lastVoiceError: errorDetails,
      configuredVoiceLanguage: undefined,
    });
  }

  @onDispositionChanged<number>('spokenTimestamp')
  private onOffscreenSpokenChanged(timestamp: number): void {
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.SPOKEN,
      value: { status: 'spoken', timestamp },
    });
  }

  protected override shouldDispatchDirectNavigation(): boolean {
    return false;
  }

  @onDispositionChanged<AssistantCallResult | undefined>('lastCall')
  private onOffscreenLastCallChanged(call: AssistantCallResult | undefined): void {
    if (call) {
      console.log('[OffscreenAssistant] 📡 Puenteando assistant.call hacia Communication:', call);
      this.pulse(CommunicationSignalType.SET, {
        event: SignalType.CALL,
        value: {
          name: call.name ?? call.tool,
          args: call.args ?? call.arguments,
          tool: call.tool,
          arguments: call.arguments,
          callId: call.callId,
        },
      });
    }
  }

  @onDispositionChanged<string>('lastVoiceError')
  private onOffscreenVoiceErrorChanged(error: string): void {
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.SPOKEN,
      value: { status: 'error', error, timestamp: Date.now() },
    });
  }

  @onDispositionChanged<string>('lastVoiceError')
  private onOffscreenVoiceErrorResumeHearing(): void {
    this.pulse(HearingSignalType.FEED_SPOKEN, {
      isSpeaking: false,
    });
  }

  @onDispositionChanged<number>('speakRequestId')
  private onOffscreenSpeakRequestIdChanged(requestId?: number): void {
    if (requestId && this.body?.speechText?.trim()) {
      this.pulse(VoiceSignalType.SPEAK, {
        text: this.body.speechText,
      });
    }
  }

  @onDispositionChanged<number>('hearingStartRequestId')
  private onHearingStartRequestIdChanged(requestId?: number): void {
    if (requestId) {
      this.pulse(HearingSignalType.START, {
        lang: this.body?.listenLanguage ?? 'es-ES',
        continuous: this.body?.listenContinuous ?? true,
        deviceId: this.body?.listenDeviceId,
      });
    }
  }

  @onDispositionChanged<number>('hearingStreamId')
  private onHearingStreamToLlm(streamId?: number): void {
    if (streamId && this.body?.pendingHearingLlmStream) {
      this.pulse(LlmSignalType.STREAM, {
        stream: this.body.pendingHearingLlmStream,
        intent: LlmIntent.CONVERSATIONAL,
        systemInstruction: this.resolveContextualSystemInstruction(),
        initialPrompts: this.body?.initialPrompts,
        language: this.body?.listenLanguage,
        temperature: DEFAULT_ASSISTANT_TEMPERATURE,
        topK: DEFAULT_ASSISTANT_TOP_K,
        responseConstraint: this.resolveResponseConstraint(this.body?.listenLanguage),
        omitResponseConstraintInput: true,
      });
    }
  }

  @onDispositionChanged<number>('hearingStreamId')
  private onHearingStreamToTranscript(streamId?: number): void {
    if (streamId && this.body?.pendingHearingUiStream) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.transcript',
        stream: this.body.pendingHearingUiStream,
      });
    }
  }

  @onDispositionChanged<number>('llmStreamedId')
  private onLlmStreamedToVoice(streamedId?: number): void {
    if (streamedId && this.body?.pendingVoiceStream) {
      this.pulse(VoiceSignalType.STREAM, {
        stream: this.body.pendingVoiceStream,
      });
    }
  }

  @onDispositionChanged<number>('llmStreamedId')
  private onLlmStreamedToPip(streamedId?: number): void {
    if (streamedId && this.body?.pendingPipStream) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.stream',
        stream: this.body.pendingPipStream,
      });
    }
  }

  @onDispositionChanged<number>('llmStreamedId')
  private onLlmStreamedToHearingFeed(streamedId?: number): void {
    if (streamedId && this.body?.pendingHearingFeedStream) {
      this.pulse(HearingSignalType.FEED_STREAM, {
        stream: this.body.pendingHearingFeedStream,
      });
    }
  }

  @onDispositionEqual('status', 'listening')
  private onOffscreenStatusListening(): void {
    this.pulse(HearingSignalType.FEED_SPOKEN, {
      isSpeaking: false,
    });
  }

  @onDispositionChanged<number>('voiceSetupRequestId')
  private onVoiceSetupRequestIdChanged(requestId?: number): void {
    const lang = this.body?.configuredVoiceLanguage;
    if (requestId && lang) {
      console.log(
        '[OffscreenAssistant] 🎙️ Configurando voz interna autónoma de Assistant para idioma:',
        lang,
      );
      this.pulse(VoiceSignalType.SETUP, {
        lang,
      });
    }
  }

  protected override handleLlmSessionCreated(signal: Signal): void {
    const isConversationalActive =
      Boolean(this.body?.isExploring) &&
      (this.body?.status === 'speaking' ||
        this.body?.status === 'listening' ||
        this.body?.status === 'thinking');
    const shouldInjectSummary =
      Boolean(this.body?.isExploring) &&
      Boolean(this.body?.sessionSummary) &&
      Boolean(this.body?.pendingSummaryInject);
    console.log('[OffscreenAssistant] ✅ Sesión de LLM confirmada y precalentada.');
    this.updateDisposition({
      ...(isConversationalActive ? {} : { status: 'ready', ...this.resolveVoiceSetupPatch() }),
      sessionRequested: false,
      ...(shouldInjectSummary
        ? {
          pendingSummaryInject: false,
          summaryInjectRequestId: (this.body?.summaryInjectRequestId ?? 0) + 1,
        }
        : {}),
    });
  }

  @onDispositionChanged<number>('summaryInjectRequestId')
  private onOffscreenSummaryInjectRequestIdChanged(requestId?: number): void {
    if (requestId && this.body?.sessionSummary) {
      console.log('[OffscreenAssistant] 🧠 Inyectando resumen de sesión previa en nueva sesión de LLM...');
      this.pulse(LlmSignalType.APPEND, {
        content: `[RESUMEN DE SESIÓN PREVIA]: ${this.body.sessionSummary}`,
        role: 'user',
      });
    }
  }

  private handleLlmQuota(signal: Signal): void {
    const payload = signal.value as LlmQuotaResult | undefined;
    let patch: Partial<AssistantBody> | undefined;

    if (payload && (payload.overflow || payload.ratio >= 0.8)) {
      const turns = this.body?.conversationTurns ?? [];
      const priorSummary = this.body?.sessionSummary;
      const lines: string[] = [];
      if (priorSummary) {
        lines.push(`Resumen previo: ${priorSummary}`);
      }
      for (const turn of turns) {
        lines.push(`${turn.role === 'user' ? 'Usuario' : 'Nhiko'}: ${turn.text}`);
      }
      const transcriptToSummarize = lines.join('\n').trim();

      if (transcriptToSummarize) {
        console.warn(
          `[OffscreenAssistant] ⚠️ Cuota de Prompt API al ${Math.round(payload.ratio * 100)}% (overflow: ${payload.overflow}). Resumiendo diálogo con Summarizer antes de rotar...`,
        );
        patch = {
          pendingQuotaRotate: true,
          pendingSummarizeText: transcriptToSummarize,
          summarizeRequestId: (this.body?.summarizeRequestId ?? 0) + 1,
        };
      } else {
        console.warn(
          `[OffscreenAssistant] ⚠️ Cuota de Prompt API al ${Math.round(payload.ratio * 100)}% (overflow: ${payload.overflow}). Rotando sesión limpia vía clone()...`,
        );
        patch = {
          sessionRecreateMode: 'clone',
          sessionRotateRequestId: (this.body?.sessionRotateRequestId ?? 0) + 1,
        };
      }
    }

    if (patch) {
      this.updateDisposition(patch);
    }
  }

  @onDispositionChanged<number>('summarizeRequestId')
  private onOffscreenSummarizeRequestIdChanged(requestId?: number): void {
    const text = this.body?.pendingSummarizeText;
    if (requestId && text) {
      this.pulse(SummarizerSignalType.SUMMARIZE, {
        text,
        context: 'Conversación entre usuario y Nhiko (asesor inmobiliario) buscando vivienda.',
        type: 'tldr',
        format: 'plain-text',
        length: 'short',
        language: this.body?.listenLanguage ?? 'es',
        requestId: 'assistant-session-memory',
      });
    }
  }

  private handleSummarizerSummarized(signal: Signal): void {
    const payload = signal.value as SummarizerSummarizedResult | undefined;
    if (!payload?.requestId || payload.requestId === 'assistant-session-memory') {
      const summary = payload?.summary?.trim();
      if (summary) {
        console.log(
          `[OffscreenAssistant] 📝 Resumen de sesión generado (${payload?.sourceLength ?? 0} -> ${summary.length} chars, fallback: ${Boolean(payload?.usedFallback)}).`,
        );
      }
      const shouldRotate = Boolean(this.body?.pendingQuotaRotate);
      this.updateDisposition({
        ...(summary ? { sessionSummary: summary, conversationTurns: [], pendingSummaryInject: true } : {}),
        pendingSummarizeText: undefined,
        pendingQuotaRotate: false,
        ...(shouldRotate
          ? {
            sessionRecreateMode: 'clone',
            sessionRotateRequestId: (this.body?.sessionRotateRequestId ?? 0) + 1,
          }
          : {}),
      });
    }
  }

  private handleSummarizerError(signal: Signal): void {
    const errPayload = signal?.value as { requestId?: string } | undefined;
    if (!errPayload?.requestId || errPayload.requestId === 'assistant-session-memory') {
      const shouldRotate = Boolean(this.body?.pendingQuotaRotate);
      this.updateDisposition({
        pendingSummarizeText: undefined,
        pendingQuotaRotate: false,
        ...(shouldRotate
          ? {
            sessionRecreateMode: 'clone',
            sessionRotateRequestId: (this.body?.sessionRotateRequestId ?? 0) + 1,
          }
          : {}),
      });
    }
  }

  @onStorageChanged<boolean | { exploring?: boolean }>('navigation.exploring')
  private handleNavigationExploringChanged(signal: Signal<boolean | { exploring?: boolean }>): void {
    const wasExploring = Boolean(this.body?.isExploring);
    const raw = signal?.value;
    const isExploring = typeof raw === 'object' && raw !== null ? Boolean(raw.exploring) : Boolean(raw);
    let patch: Partial<AssistantBody> | undefined;

    if (wasExploring !== isExploring) {
      console.log('[OffscreenAssistant] 🧭 Modo exploración actualizado desde Session Storage:', isExploring);
      if (!wasExploring && isExploring) {
        const recoveredDialogs = (this.body?.assistantSession?.dialogs ?? this.body?.conversationTurns ?? []).slice(-3);
        const seededInitialPrompts =
          recoveredDialogs.length > 0
            ? recoveredDialogs.map((d) => ({ role: d.role, content: d.text }))
            : this.body?.initialPrompts;
        const recreateMode = recoveredDialogs.length > 0 ? 'reset' : 'clone';
        console.log(
          `[OffscreenAssistant] 🔄 Transición Setup -> Exploración (modo=${recreateMode}, dialogsSeeded=${recoveredDialogs.length})...`,
        );
        patch = {
          isExploring,
          systemInstruction: this.resolveSystemInstruction(this.body?.listenLanguage, { includeTools: true }),
          initialPrompts: seededInitialPrompts,
          assistantSession: this.resolveUpdatedAssistantSession({ status: 'speak' }),
          sessionRecreateMode: recreateMode,
          sessionRotateRequestId: (this.body?.sessionRotateRequestId ?? 0) + 1,
        };
      } else {
        patch = { isExploring };
      }
    }

    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private formatLinkHost(href?: string): string {
    let host = '';
    if (href && this.isHttpUrl(href)) {
      try {
        host = new URL(href).hostname.replace(/^www\./i, '');
      } catch {
        host = '';
      }
    }
    return host;
  }

  private buildDomFeedbackPrompt(
    payload: DomChangedPayload,
    stateOverride?: WorkflowStateName,
  ): string {
    const isSearchEngine = this.isSearchEngineUrl(payload.url);
    const openTabsCount = (this.body?.navigationSession?.openTabs ?? []).filter((t) =>
      this.isHttpUrl(t.url),
    ).length;
    const currentState = stateOverride ?? this.body?.workflowStateMachine?.current ?? 'speak';
    console.log(
      `[AssistantNav] 🗣️ OFFER | openTabs=${openTabsCount} | state=${currentState} | source=${payload.source ?? 'nav'} | url=${payload.url}`,
    );
    const sections: string[] = [
      this.buildSessionContextBlock(currentState),
      `[RESULTADO DE NAVEGACIÓN COMPLETADO]: Se ha cargado la página "${payload.title || 'Sin título'}" (${payload.url}).`,
    ];

    if (payload.context?.trim()) {
      sections.push(`Contexto resumido de la página:\n${payload.context.trim()}`);
    }

    if (payload.forms && payload.forms.length > 0 && !isSearchEngine) {
      const formsList = payload.forms.slice(0, 6).map((f) => {
        const desc = f.label || f.placeholder || f.name || f.id || 'campo';
        const opts = f.options && f.options.length > 0 ? ` [opciones: ${f.options.slice(0, 5).join(', ')}]` : '';
        return `${desc} (${f.type ?? 'text'})${opts}`;
      });
      sections.push(`Formularios y campos disponibles:\n- ${formsList.join('\n- ')}`);
    }

    const hasGroupedListings = Boolean(payload.context?.includes('Anuncios destacados:'));
    if (payload.links && payload.links.length > 0 && (isSearchEngine || !hasGroupedListings)) {
      const linksList = payload.links
        .slice(0, 8)
        .map((l) => {
          const text = l.text?.trim() ?? '';
          let formatted = '';
          if (text) {
            const host = this.formatLinkHost(l.href);
            formatted = host && isSearchEngine ? `${text} (${host})` : text;
          }
          return formatted;
        })
        .filter(Boolean);
      if (linksList.length > 0) {
        sections.push(
          isSearchEngine
            ? `Resultados reales visibles en el buscador:\n- ${linksList.join('\n- ')}`
            : `Enlaces visibles destacados: ${linksList.join(' | ')}`,
        );
      }
    }

    if (payload.images && payload.images.length > 0 && !isSearchEngine) {
      const imagesList = payload.images.slice(0, 4).map((img) => img.alt).filter(Boolean);
      if (imagesList.length > 0) {
        sections.push(`Imágenes visibles: ${imagesList.join(' | ')}`);
      }
    }

    const multiTabHint =
      openTabsCount > 1
        ? ` Tienes ${openTabsCount} pestañas abiertas en [PESTAÑAS ABIERTAS]; si aporta valor comparar, recuérdalo brevemente o propón cambiar de pestaña.`
        : '';

    const isActionResultDom = payload.source === 'dom-action';
    const pageInstruction = isSearchEngine
      ? 'INSTRUCCIÓN (ESTÁS EN RESULTADOS DE BUSCADOR, NAVEGACIÓN GUIADA POR VOZ): Habla como una persona que asesora de tú a tú, NUNCA como un lector automático de páginas web que recita enlaces o títulos seguidos; explica en 2 frases naturales qué 2 o 3 opciones destacan arriba (en "speech" di solo el nombre limpio de marca sin ".com" ni ".es", y cifras en palabras) y pregunta en cuál quiere entrar o si prefiere abrir varios para comparar. NO ofrezcas filtros todavía ni inventes datos. En "chat", resume en 1-2 líneas sin viñetas usando dígitos solo si hay cifras reales arriba. Responde únicamente con "speech" y "chat".'
      : isActionResultDom
        ? `INSTRUCCIÓN (ACCIÓN 3 - PRESENTACIÓN DE RESULTADO TRAS ACCIÓN): Habla como una persona que asesora cara a cara, NUNCA como un lector automático de listas o menús; explica de forma natural qué ha cambiado tras la acción y qué opciones reales encajan mejor, manteniendo cada vivienda/entidad agrupada sin mezclar precios ni datos entre tarjetas (TERMINANTEMENTE PROHIBIDO inventar precios, plantas o datos). Si indica error, bloqueo o sin resultados, dilo claramente y propón alternativa. Propón el siguiente paso concreto (entrar en una ficha, abrirla en otra pestaña, ajustar filtros o seguir explorando).${multiTabHint} En "speech" usa 2-3 cláusulas fluidas con comas, escribe SIEMPRE precios, metros, plantas y cifras en palabras sin dígitos ni símbolos (€, m², ª), y portales sin ".com" ni ".es"; en "chat", resume en 1-2 líneas sin viñetas usando dígitos solo para cifras reales de arriba. Responde únicamente con "speech" y "chat".`
        : `INSTRUCCIÓN (ACCIÓN 1 - ORIENTACIÓN INICIAL HTML5, SIN PROFUNDIZAR): Habla como una persona que asesora de tú a tú, NUNCA como un lector automático que recita enlaces o menús de la web; explica con naturalidad en qué tipo de página estamos (listado, resultados o ficha), comenta si hay filtros o formularios útiles y destaca lo más interesante de 2 o 3 opciones reales sin mezclar datos entre tarjetas (TERMINANTEMENTE PROHIBIDO inventar precios, plantas o datos). Si "Textos visibles" indica error, página no encontrada, bloqueo o sin resultados, dilo claramente sin fingir que hay anuncios ni repetir el título genérico de portada, y propón probar el buscador de la página o buscar otra web. Pregunta al usuario qué prefiere hacer antes de profundizar, scrollear o filtrar.${multiTabHint} En "speech" usa 2-3 cláusulas fluidas con comas, escribe SIEMPRE precios, metros, plantas y cifras en palabras sin dígitos ni símbolos (€, m², ª), y portales sin ".com" ni ".es"; en "chat", resume en 1-2 líneas sin viñetas usando dígitos solo para cifras reales de arriba. Responde únicamente con "speech" y "chat".`;
    sections.push(pageInstruction);

    return sections.join('\n\n');
  }

  @onStorageChanged<NavigationSession>('navigation.session')
  private handleNavigationSessionChanged(signal: Signal<NavigationSession>): void {
    const session = signal?.value;
    if (session && typeof session === 'object') {
      const hasWebPage =
        Boolean(session.currentUrl && this.isHttpUrl(session.currentUrl)) &&
        (session.openTabsCount ?? 0) > 0;
      const navSessionId =
        session.domSessionId ?? (typeof session.tabId === 'number' ? `nav-${session.tabId}` : null);
      const syncedMachine = this.syncWorkflowMachineWithNavigation(
        hasWebPage ? session.currentUrl : undefined,
      );
      this.updateDisposition({
        navigationSession: session,
        workflowStateMachine: syncedMachine,
        assistantSession: this.resolveUpdatedAssistantSession({
          status: syncedMachine.current,
          navigationSessionId: hasWebPage ? navSessionId : null,
        }),
        ...(!hasWebPage && (this.body?.navigationUrl || this.body?.lastNavigationChanged)
          ? {
            navigationUrl: undefined,
            lastNavigationChanged: undefined,
            lastNavigationChangedSignature: undefined,
            pageActionCatalog: undefined,
            lastPageCatalogSignature: undefined,
          }
          : {}),
      });
    }
  }

  private buildTabFocusOrClosePrompt(payload: NavigationChangedPayload): string {
    const prevLabel = payload.previousUrl || 'la pestaña anterior';
    const nextLabel = payload.title?.trim() || payload.url || 'otra pestaña del navegador';
    let situation = '';

    if (payload.status === 'closed') {
      situation = `El usuario acaba de cerrar la pestaña activa (${prevLabel}) y no queda ninguna página web abierta.`;
    } else if (payload.eventType === 'tab-closed') {
      situation = `El usuario acaba de cerrar la pestaña anterior (${prevLabel}) y el foco ha pasado a "${nextLabel}" (${payload.url}).`;
    } else if (payload.status === 'left') {
      situation = `El usuario ha salido de la pestaña activa (${prevLabel}) hacia otra pestaña (${payload.url || 'pestaña interna o nueva'}).`;
    } else {
      situation = `El usuario ha cambiado manualmente el foco desde (${prevLabel}) a la pestaña "${nextLabel}" (${payload.url}).`;
    }

    return [
      `[EVENTO DE NAVEGADOR EN TIEMPO REAL]: ${situation}`,
      'INSTRUCCIÓN (AVISO POR CIERRE O CAMBIO DE FOCO DE PESTAÑA): Habla directo, cercano y sin saludos huecos; avisa brevemente al usuario de que has detectado el cierre o cambio de pestaña y pregúntale por qué ha querido cambiar el foco o cerrar esa página (si busca otra cosa, quiere comparar o retomar la búsqueda). No inventes datos de páginas no leídas. En "speech" usa 2 cláusulas breves separadas por coma sin dígitos ni símbolos; en "chat", 1 línea clara. Responde únicamente con "speech" y "chat".',
    ].join('\n\n');
  }

  @onStorageChanged<NavigationChangedPayload>('navigation.changed')
  private handleNavigationChanged(signal: Signal<NavigationChangedPayload>): void {
    const payload = signal?.value;
    const isSpeakingOrThinking =
      this.body?.status === 'speaking' || this.body?.status === 'thinking';
    const userIsActive =
      Boolean(this.body?.isUserSpeaking) ||
      Date.now() - (this.body?.lastUserVoiceAt ?? 0) < 1500;

    if (payload && (payload.status === 'left' || payload.status === 'closed') && !this.isHttpUrl(payload.url)) {
      const signature = `${payload.tabId}|${payload.status}|${payload.timestamp}`;
      if (signature !== this.body?.lastNavigationChangedSignature) {
        const shouldNotifyTabEvent = Boolean(this.body?.isExploring) && !payload.programmatic;
        const exitDesc =
          payload.status === 'closed'
            ? `[EVENTO DE NAVEGADOR: El usuario ha cerrado la pestaña web activa (${payload.previousUrl ?? 'sin URL'}) y no queda ninguna pestaña web activa.]`
            : `[EVENTO DE NAVEGADOR: El usuario ha salido de la pestaña activa (${payload.previousUrl ?? 'web anterior'}) hacia otra pestaña del navegador (${payload.url || 'pestaña interna/nueva'}).]`;
        const tabPrompt =
          shouldNotifyTabEvent && !userIsActive ? this.buildTabFocusOrClosePrompt(payload) : null;
        console.log(`[OffscreenAssistant] 🚪 Cambio/salida de tab activo detectado: ${exitDesc}`);
        this.updateDisposition({
          ...(payload.status === 'closed' ? { navigationUrl: undefined } : {}),
          lastNavigationChanged: payload,
          lastNavigationChangedSignature: signature,
          pageActionCatalog: undefined,
          lastPageCatalogSignature: undefined,
          ...(shouldNotifyTabEvent
            ? {
              pendingAppendPayload: {
                content: exitDesc,
                role: 'user' as const,
              },
              appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
            }
            : {}),
          ...(tabPrompt && isSpeakingOrThinking
            ? { pendingTabEventPrompt: tabPrompt }
            : tabPrompt
              ? {
                  status: 'thinking',
                  isFeedbackTurn: true,
                  pendingTabEventPrompt: null,
                  thoughtPrompt: tabPrompt,
                  thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
                }
              : {}),
        });
      }
    } else if (payload?.url && payload.status === 'complete' && this.isHttpUrl(payload.url)) {
      const signature = `${payload.tabId}|${payload.url}|${payload.timestamp}`;
      if (signature !== this.body?.lastNavigationChangedSignature) {
        const prev = this.body?.lastNavigationChanged;
        const tabIdChanged =
          typeof prev?.tabId === 'number' && payload.tabId !== prev.tabId;
        const urlOrTabChanged =
          payload.url !== (prev?.url ?? '') || payload.tabId !== prev?.tabId;
        const elapsedSinceIntent = Date.now() - (this.body?.awaitingNavigationSince ?? 0);
        const isAwaitingActive =
          Boolean(this.body?.awaitingNavigationResult) && elapsedSinceIntent < 25000;
        const startedUrl = this.body?.awaitingNavigationStartedUrl ?? '';
        const progressedFromStart =
          tabIdChanged || !startedUrl || payload.url !== startedUrl || elapsedSinceIntent > 800;
        const alreadyRequestedForUrl =
          payload.url === (this.body?.pendingDomRequestPayload?.url ?? '') &&
          payload.tabId === this.body?.pendingDomRequestPayload?.tabId;
        const shouldRequestDom =
          isAwaitingActive && progressedFromStart && !alreadyRequestedForUrl;
        const shouldAppend =
          Boolean(this.body?.isExploring) && urlOrTabChanged && !shouldRequestDom;
        const isManualFocusOrClose =
          Boolean(this.body?.isExploring) &&
          !shouldRequestDom &&
          !payload.programmatic &&
          (payload.eventType === 'tab-switched' || payload.eventType === 'tab-closed');
        const tabPrompt =
          isManualFocusOrClose && !userIsActive ? this.buildTabFocusOrClosePrompt(payload) : null;
        const switchPrefix =
          payload.eventType === 'tab-switched'
            ? 'El usuario ha cambiado manualmente a la pestaña: '
            : payload.eventType === 'tab-closed'
              ? 'El usuario cerró la pestaña anterior; ahora está activa la pestaña: '
              : '';

        console.log(
          `[OffscreenAssistant] 🌐 navigationChanged recibido: ${JSON.stringify({
            url: payload.url,
            tabId: payload.tabId,
            eventType: payload.eventType,
            shouldAppend,
            shouldRequestDom,
            isManualFocusOrClose,
          })}`,
        );

        this.updateDisposition({
          navigationUrl: payload.url,
          lastNavigationChanged: payload,
          lastNavigationChangedSignature: signature,
          ...(urlOrTabChanged
            ? { pageActionCatalog: undefined, lastPageCatalogSignature: undefined }
            : {}),
          ...(shouldAppend
            ? {
              pendingAppendPayload: {
                content: `[CONTEXTO DE NAVEGACIÓN ACTIVO: ${switchPrefix}url="${payload.url}" | title="${payload.title}" | tabId=${payload.tabId} | windowId=${payload.windowId} | status="complete"]`,
                role: 'user' as const,
              },
              appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
            }
            : {}),
          ...(shouldRequestDom
            ? {
              pendingDomRequestPayload: {
                tabId: payload.tabId,
                url: payload.url,
                requestId: `dom_req_${Date.now()}`,
              },
              domRequestEventId: (this.body?.domRequestEventId ?? 0) + 1,
            }
            : {}),
          ...(tabPrompt && isSpeakingOrThinking
            ? { pendingTabEventPrompt: tabPrompt }
            : tabPrompt
              ? {
                  status: 'thinking',
                  isFeedbackTurn: true,
                  pendingTabEventPrompt: null,
                  thoughtPrompt: tabPrompt,
                  thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
                }
              : {}),
        });
      }
    }
  }

  @onStorageChanged<DomChangedPayload>('dom.changed')
  private handleDomChanged(signal: Signal<DomChangedPayload>): void {
    const payload = signal?.value;
    let patch: Partial<AssistantBody> | undefined;

    if (payload?.url && this.isHttpUrl(payload.url)) {
      const signature = `${payload.url}|${payload.timestamp}|${payload.context?.length ?? 0}`;
      const contentKey = `${payload.url}|${payload.context ?? ''}`;
      const now = Date.now();
      const isRecentDuplicateContent =
        contentKey === this.body?.lastDomChangedContentKey &&
        now - (this.body?.lastDomChangedAt ?? 0) < 3500;

      if (signature !== this.body?.lastDomChangedSignature && !isRecentDuplicateContent) {
        const shouldInfer =
          Boolean(this.body?.awaitingNavigationResult) ||
          payload.source === 'assistant-request' ||
          payload.source === 'dom-action';
        const isSpeakingOrThinking =
          this.body?.status === 'speaking' || this.body?.status === 'thinking';
        const userIsActive =
          Boolean(this.body?.isUserSpeaking) ||
          now - (this.body?.lastUserVoiceAt ?? 0) < 1500;

        const syncedMachine = this.syncWorkflowMachineWithNavigation(payload.url, {
          markNavigateDone: true,
        });

        if (shouldInfer && userIsActive) {
          console.log(
            '[OffscreenAssistant] 🎙️ Usuario hablando: priorizando al usuario e inyectando nuevos datos en contexto:',
            payload.url,
          );
          const compactContext = (payload.context || payload.title || payload.url).slice(0, 800);
          patch = {
            workflowStateMachine: syncedMachine,
            assistantSession: this.resolveUpdatedAssistantSession({ status: syncedMachine.current }),
            lastDomChanged: payload,
            lastDomChangedSignature: signature,
            lastDomChangedContentKey: contentKey,
            lastDomChangedAt: now,
            awaitingNavigationResult: false,
            pendingDomRequestPayload: null,
            pendingDomFeedback: null,
            pendingAppendPayload: {
              content: `[NUEVOS DATOS EN PÁGINA (${payload.url})]: ${compactContext}`,
              role: 'user' as const,
            },
            appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
          };
        } else if (shouldInfer && isSpeakingOrThinking) {
          console.log(
            '[OffscreenAssistant] ⏳ DOMChanged encolado hasta que finalice el habla actual:',
            payload.url,
          );
          patch = {
            workflowStateMachine: syncedMachine,
            assistantSession: this.resolveUpdatedAssistantSession({ status: syncedMachine.current }),
            lastDomChanged: payload,
            lastDomChangedSignature: signature,
            lastDomChangedContentKey: contentKey,
            lastDomChangedAt: now,
            awaitingNavigationResult: false,
            pendingDomRequestPayload: null,
            pendingDomFeedback: payload,
          };
        } else if (shouldInfer) {
          console.log(
            '[OffscreenAssistant] 📣 DOMChanged recibido con asistente libre. Iniciando inferencia descriptiva:',
            payload.url,
          );
          const feedbackPrompt = this.buildDomFeedbackPrompt(payload, syncedMachine.current);
          patch = {
            status: 'thinking',
            isFeedbackTurn: true,
            workflowStateMachine: syncedMachine,
            assistantSession: this.resolveUpdatedAssistantSession({ status: syncedMachine.current }),
            lastDomChanged: payload,
            lastDomChangedSignature: signature,
            lastDomChangedContentKey: contentKey,
            lastDomChangedAt: now,
            awaitingNavigationResult: false,
            pendingDomRequestPayload: null,
            pendingDomFeedback: null,
            thoughtPrompt: feedbackPrompt,
            thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
          };
        } else {
          patch = {
            workflowStateMachine: syncedMachine,
            assistantSession: this.resolveUpdatedAssistantSession({ status: syncedMachine.current }),
            lastDomChanged: payload,
            lastDomChangedSignature: signature,
            lastDomChangedContentKey: contentKey,
            lastDomChangedAt: now,
          };
        }
      }
    }

    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private buildActionResultFeedbackPrompt(result: ActionExecutionResult): string {
    return [
      `[RESULTADO DE CONSULTA / INFORME DE DATOS DEL USUARIO (${result.operation})]:`,
      result.summaryText,
      'INSTRUCCIÓN: Comunica al usuario con tono directo, cercano y de tú a tú los datos exactos recuperados arriba sin inventar cifras ni elementos que no aparezcan en el bloque superior. En "speech" usa 2-3 cláusulas con comas (14-26 palabras), pronuncia todas las cifras, porcentajes y unidades en palabras (euros, euríbor, metro cuadrado, por ciento) y sin markdown ni siglas crudas; en "chat" escribe todas las cantidades, precios y porcentajes en dígitos en 1-2 líneas claras sin viñetas. Responde únicamente con "speech" y "chat".',
    ].join('\n\n');
  }

  @onStorageChanged<ActionExecutionResult>(ActionsSignalType.RESULT)
  private handleActionsResult(signal: Signal<ActionExecutionResult>): void {
    const payload = signal?.value;
    let patch: Partial<AssistantBody> | undefined;

    if (payload?.summaryText && payload.requiresFeedback) {
      const signature = `${payload.operation}|${payload.timestamp}`;
      if (signature !== this.body?.lastActionResultSignature) {
        const isSpeakingOrThinking =
          this.body?.status === 'speaking' || this.body?.status === 'thinking';

        if (isSpeakingOrThinking) {
          patch = {
            lastActionResultSignature: signature,
            pendingActionResultFeedback: payload,
          };
        } else {
          patch = {
            status: 'thinking',
            isFeedbackTurn: true,
            lastActionResultSignature: signature,
            pendingActionResultFeedback: null,
            thoughtPrompt: this.buildActionResultFeedbackPrompt(payload),
            thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
          };
        }
      }
    }

    if (patch) {
      this.updateDisposition(patch);
    }
  }

  @onStorageChanged<{ url?: string; summary?: string; timestamp?: number }>('actions.visual-context')
  private handleActionsVisualContext(
    signal: Signal<{ url?: string; summary?: string; timestamp?: number }>,
  ): void {
    const payload = signal?.value;
    const summary = payload?.summary?.trim();

    if (summary) {
      const urlLabel = payload?.url?.trim() || 'página activa';
      const signature = `${urlLabel}|${payload?.timestamp ?? ''}|${summary.length}`;
      if (signature !== this.body?.lastVisualContextSignature) {
        this.updateDisposition({
          lastVisualContextSignature: signature,
          pendingAppendPayload: {
            content: `[CONTEXTO VISUAL EXTRAÍDO DE CAPTURA (${urlLabel})]: ${summary}`,
            role: 'user' as const,
          },
          appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
        });
      }
    }
  }
}

export default OffscreenAssistantUca;
