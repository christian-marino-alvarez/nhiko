import { type Cooky, type Signal, onDispositionEqual, onDispositionChanged } from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/engine/offscreen';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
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
import { OffscreenStorage } from '@nhiko/capability-storage/engine/offscreen';
import {
  SignalType as StorageSignalType,
  DataType as StorageDataType,
} from '@nhiko/capability-storage/constants';
import { OffscreenWorkflow } from '@nhiko/capability-workflow/engine/offscreen';
import {
  SignalType as WorkflowSignalType,
  DataType as WorkflowDataType,
  DEFAULT_WORKFLOW_DISPATCH_INSTRUCTIONS,
} from '@nhiko/capability-workflow/constants';
import { OffscreenDispatcherUca } from '@nhiko/uca-dispatcher/engine/offscreen';
import {
  SignalType as DispatcherSignalType,
  DataType as DispatcherDataType,
} from '@nhiko/uca-dispatcher/constants';
import type {
  DispatcherDispatchedResult,
  DispatcherToolDescriptor,
} from '@nhiko/uca-dispatcher/types';
import { formatCompactWorkflowState } from '@nhiko/capability-workflow/schema';
import type {
  WorkflowPrepareTurnPayload,
  WorkflowTurnReadyResult,
} from '@nhiko/capability-workflow/types';
import { OffscreenSummarizer } from '@nhiko/capability-summarizer/engine/offscreen';
import {
  SignalType as SummarizerSignalType,
  DataType as SummarizerDataType,
} from '@nhiko/capability-summarizer/constants';
import type { SummarizerSummarizedResult } from '@nhiko/capability-summarizer/types';
import type {
  DomChangedPayload,
  PageActionCatalog,
} from '@nhiko/capability-dom/schema';
import { formatPageCatalogForPrompt } from '@nhiko/capability-dom/schema';
import { DEFAULT_NAVIGATION_TOOLS } from '@nhiko/uca-navigation/constants';
import {
  type NavigationChangedPayload,
  type NavigationSession,
} from '@nhiko/uca-navigation/types';
import { isConversationalNonNavigationIntent } from '@nhiko/uca-navigation/schema';
import { DEFAULT_PAGE_INTERACTION_TOOLS } from '@nhiko/uca-page-interaction/constants';
import { DEFAULT_USER_DATA_TOOLS } from '@nhiko/uca-user-data/constants';
import { AssistantUca as BaseAssistantUca } from './index.mjs';
import {
  createBargeInInspectorTransform,
  createHearingLlmPromptTransform,
  createSpeechTurnRecorderTransform,
} from './transforms/index.mjs';
import {
  SignalType,
  DataType,
  DEFAULT_ASSISTANT_TEMPERATURE,
  DEFAULT_ASSISTANT_TOP_K,
  ASSISTANT_SESSION_STORAGE_KEY,
  DEFAULT_MAX_PERSISTED_TURNS,
  DEFAULT_WORKFLOW_STATES,
  ASSISTANT_SERP_FEEDBACK_INSTRUCTION,
  ASSISTANT_DOM_ACTION_FEEDBACK_INSTRUCTION,
  ASSISTANT_DOM_ORIENT_FEEDBACK_INSTRUCTION,
  ASSISTANT_TAB_EVENT_FEEDBACK_INSTRUCTION,
  ASSISTANT_PIP_SELECTED_FEEDBACK_INSTRUCTION,
  ASSISTANT_ACTION_RESULT_FEEDBACK_INSTRUCTION,
  ASSISTANT_TOOL_FAILURE_FEEDBACK_INSTRUCTION,
  ASSISTANT_PENDING_NAVIGATION_WAIT_INSTRUCTION,
  ASSISTANT_REQUIREMENT_TERM_NORMALIZATION_ES,
  DEFAULT_EXPLORE_RETAINED_TURNS,
  ASSISTANT_SETUP_COMPLETION_SUMMARY,
  ASSISTANT_EXPLORE_SEED_ACK,
} from '../constants.mjs';
import {
  ASSISTANT_RESPONSE_JSON_SCHEMA,
  ASSISTANT_FEEDBACK_JSON_SCHEMA,
  ASSISTANT_PENDING_NAVIGATION_JSON_SCHEMA,
  assistantResponseSchema,
  assistantSpeakPayloadSchema,
  buildAssistantResponseJsonSchema,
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
      WorkflowSignalType.STATE,
      WorkflowSignalType.TRANSITIONED,
      WorkflowSignalType.TURN_READY,
      WorkflowSignalType.ERROR,
      DispatcherSignalType.DISPATCHED,
      DispatcherSignalType.ERROR,
    ],
    inputs: [
      ...((BaseAssistantUca.disposition.inputs as any[]).filter(
        (input) =>
          input.signal !== LlmSignalType.STATUS &&
          input.signal !== LlmSignalType.SESSION_CREATED &&
          input.signal !== LlmSignalType.STREAMED &&
          input.signal !== LlmSignalType.RESPONSE &&
          input.signal !== SignalType.RESPONSE &&
          input.signal !== SignalType.SPEAK,
      ) ?? []),
      {
        signal: LlmSignalType.STATUS,
        type: LlmDataType.STATUS_RESULT,
        description: 'Sincronizar disponibilidad del LLM y precalentar sesión en background',
        handler: OffscreenAssistantUca.prototype.handleLlmStatus,
      },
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
      {
        signal: WorkflowSignalType.STATE,
        type: WorkflowDataType.STATE_RESULT,
        description: 'Recibir snapshot actualizado de la máquina de estados desde Workflow',
        handler: OffscreenAssistantUca.prototype.handleWorkflowState,
      },
      {
        signal: WorkflowSignalType.TRANSITIONED,
        type: WorkflowDataType.STATE_RESULT,
        description: 'Despachar acción operativa cuando Workflow valida y confirma una transición',
        handler: OffscreenAssistantUca.prototype.handleWorkflowTransitioned,
      },
      {
        signal: WorkflowSignalType.TURN_READY,
        type: WorkflowDataType.TURN_READY_RESULT,
        description: 'Recibir prompt de inferencia preparado por Workflow y enviarlo a LlmUca',
        handler: OffscreenAssistantUca.prototype.handleWorkflowTurnReady,
      },
      {
        signal: WorkflowSignalType.ERROR,
        type: WorkflowDataType.ERROR_RESULT,
        description: 'Registrar errores de validación o transición de Workflow',
        handler: OffscreenAssistantUca.prototype.handleWorkflowError,
      },
      {
        signal: DispatcherSignalType.DISPATCHED,
        type: DispatcherDataType.DISPATCHED_RESULT,
        description: 'Puentea la llamada *.call resuelta por OffscreenDispatcher hacia Communication',
        handler: OffscreenAssistantUca.prototype.handleDispatcherDispatched,
      },
      {
        signal: DispatcherSignalType.ERROR,
        type: DispatcherDataType.ERROR_RESULT,
        description: 'Registrar errores de despacho en OffscreenDispatcher',
        handler: OffscreenAssistantUca.prototype.handleDispatcherError,
      },
    ],
    outputs: [
      ...((BaseAssistantUca.disposition.outputs as any[]) ?? []),
      {
        signal: DispatcherSignalType.DISPATCH,
        description: 'Delegar selección técnica de herramienta WebMCP a OffscreenDispatcher tras confirmar estado operativo',
      },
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
        signal: LlmSignalType.AVAILABLE,
        description: 'Consultar disponibilidad del modelo LLM al arrancar Offscreen',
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
      {
        signal: WorkflowSignalType.CONFIGURE,
        type: WorkflowDataType.CONFIGURE_PAYLOAD,
        description: 'Hidratar máquina de estados en OffscreenWorkflow',
      },
      {
        signal: WorkflowSignalType.TRANSITION,
        type: WorkflowDataType.TRANSITION_PAYLOAD,
        description: 'Solicitar transición de estado a OffscreenWorkflow',
      },
      {
        signal: WorkflowSignalType.SYNC_NAVIGATION,
        type: WorkflowDataType.SYNC_NAVIGATION_PAYLOAD,
        description: 'Sincronizar estado de navegación en OffscreenWorkflow',
      },
      {
        signal: WorkflowSignalType.PREPARE_TURN,
        type: WorkflowDataType.PREPARE_TURN_PAYLOAD,
        description: 'Enviar turno de usuario a OffscreenWorkflow para construir prompt de inferencia',
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
      this.addToCatalog(OffscreenHearingUca, { source: `${this.id}:${OffscreenHearingUca.__ID__}` }),
      this.addToCatalog(OffscreenVoiceUca, { source: `${this.id}:${OffscreenVoiceUca.__ID__}` }),
      this.addToCatalog(OffscreenSummarizer, { source: `${this.id}:${OffscreenSummarizer.__ID__}` }),
      this.addToCatalog(OffscreenWorkflow, { source: `${this.id}:${OffscreenWorkflow.__ID__}` }),
      this.addToCatalog(OffscreenDispatcherUca, { source: `${this.id}:${OffscreenDispatcherUca.__ID__}` }),
      this.addToCatalog(OffscreenStorage),
    ];
  }

  constructor(id: string = OffscreenAssistantUca.__ID__) {
    super(id);
  }

  protected override onReady(): void {
    super.onReady?.();
    this.updateDisposition({
      startupSyncId: (this.body?.startupSyncId ?? 0) + 1,
    });
  }

  @onDispositionChanged<number>('startupSyncId')
  private onStartupFetchStorage(value: number): void {
    if (value > 0) {
      this.pulse(StorageSignalType.GET, { key: ASSISTANT_SESSION_STORAGE_KEY });
    }
  }

  @onDispositionChanged<number>('startupSyncId')
  private onStartupCheckLlmAvailability(value: number): void {
    if (value > 0) {
      this.pulse(LlmSignalType.AVAILABLE, {
        language: this.body?.listenLanguage ?? 'es',
      });
    }
  }

  protected override handleLlmStatus(signal: Signal): void {
    super.handleLlmStatus(signal);
    const payload = signal.value as { status?: string } | undefined;
    const isAvailable = payload?.status === 'available' || payload?.status === 'readily';
    if (
      isAvailable &&
      !this.body?.sessionRequested &&
      this.body?.status !== 'preparing' &&
      this.body?.status !== 'ready'
    ) {
      const lang = this.body?.listenLanguage ?? 'es';
      console.log('[OffscreenAssistant] ⚡ Precalentando LanguageModel en background vía LLM UCA...');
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

  private isSearchEngineUrl(url?: string): boolean {
    return /https?:\/\/(?:www\.)?(?:google\.|bing\.|duckduckgo\.|search\.yahoo\.)/i.test(
      url ?? '',
    );
  }

  private formatActivePageSummary(navUrl: string): string {
    let summary = '';
    const lastDom = this.body?.lastDomChanged;
    if (lastDom?.url && navUrl && lastDom.url === navUrl) {
      const activePageLinks = (lastDom.links ?? [])
        .map((link) => (link.text ?? '').replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .slice(0, 6);
      const cleanTitle = (lastDom.title || navUrl).replace(/\s+/g, ' ').trim().slice(0, 64);
      if (cleanTitle || activePageLinks.length > 0) {
        const linksPart =
          activePageLinks.length > 0 ? ` | Enlaces visibles: ${activePageLinks.join(' | ')}` : '';
        summary = `[PÁGINA ACTIVA]: "${cleanTitle}"${linksPart}`;
      }
    }
    return summary;
  }

  private isWaitingForNavigationLoad(): {
    waiting: boolean;
    targetLabel: string;
    url?: string;
  } {
    const now = Date.now();
    const pendingNav = this.body?.navigationSession?.pendingNavigation;
    const navPendingActive = Boolean(
      pendingNav?.active && now - (pendingNav.startedAt ?? 0) < 25000,
    );
    const assistantAwaiting = Boolean(
      this.body?.awaitingNavigationResult &&
        now - (this.body?.awaitingNavigationSince ?? 0) < 25000,
    );
    const rawUrl = pendingNav?.url ?? this.body?.navigationUrl ?? '';
    let targetLabel = 'la página';
    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        targetLabel = this.isSearchEngineUrl(rawUrl)
          ? 'los resultados de búsqueda'
          : parsed.hostname.replace(/^www\./i, '') || 'la página';
      } catch {
        targetLabel = 'la página';
      }
    }
    return {
      waiting: navPendingActive || assistantAwaiting,
      targetLabel,
      ...(rawUrl ? { url: rawUrl } : {}),
    };
  }

  private buildPendingNavigationWaitPrompt(
    userText: string,
    waitInfo: { targetLabel: string; url?: string },
  ): string {
    const sessionId = this.body?.assistantSession?.id ?? `assistant_${Date.now()}`;
    const trimmed = userText.trim();
    const instruction = ASSISTANT_PENDING_NAVIGATION_WAIT_INSTRUCTION
      .replace('{target}', waitInfo.targetLabel)
      .replace('{userText}', trimmed || 'intervención breve');
    return [
      `[ESPERA ACTIVA]: ${JSON.stringify({
        sessionId,
        waitingFor: waitInfo.targetLabel,
        ...(waitInfo.url ? { targetUrl: waitInfo.url } : {}),
        timestamp: Date.now(),
      })}`,
      `[ENTRADA DEL USUARIO DURANTE ESPERA DE CARGA]: ${trimmed}`,
      instruction,
    ].join('\n\n');
  }

  private resolveSessionGoalCandidate(
    prevGoal: string | undefined,
    latestUserText: string,
  ): string | undefined {
    const trimmedLatest = latestUserText.trim();
    const trimmedPrev = prevGoal?.trim() ?? '';
    let resolvedGoal: string | undefined;

    if (trimmedLatest) {
      const explicitGoalReset =
        /\b(empezar\s+de\s+cero|nueva\s+b[uú]squeda|cambi\w+\s+de\s+b[uú]squeda|olvida\s+lo\s+anterior|busca\w*\s+otra\s+cosa)\b/i.test(
          trimmedLatest,
        );
      resolvedGoal = !trimmedPrev || explicitGoalReset ? trimmedLatest : trimmedPrev;
    } else if (trimmedPrev) {
      resolvedGoal = trimmedPrev;
    }

    return resolvedGoal;
  }

  private computeRequirementsSearchSignature(
    req?: Record<string, unknown> | null,
  ): string | null {
    if (!req) {
      return null;
    }
    const keys = [
      'operation',
      'buildingType',
      'propertyTypes',
      'zones',
      'minRooms',
      'minBathrooms',
      'minPrice',
      'maxPrice',
      'minAreaM2',
      'mustHave',
      'dealBreakers',
    ] as const;
    const normalized: Record<string, unknown> = {};
    for (const key of keys) {
      const val = req[key];
      if (Array.isArray(val) && val.length > 0) {
        normalized[key] = [...val]
          .map((item) => String(item).trim().toLowerCase())
          .filter(Boolean)
          .sort();
      } else if (val !== undefined && val !== null && val !== '') {
        normalized[key] = typeof val === 'string' ? val.trim().toLowerCase() : val;
      }
    }
    return Object.keys(normalized).length > 0 ? JSON.stringify(normalized) : null;
  }

  private isFreshSearchRequired(req?: Record<string, unknown> | null): boolean {
    const currentSig = this.computeRequirementsSearchSignature(req);
    return Boolean(currentSig && currentSig !== this.body?.lastExecutedSearchSignature);
  }

  private resolveOnpageSearchChoice(userText: string): 'new_tab' | 'replace' | 'filter' | null {
    const text = userText.trim();
    let choice: 'new_tab' | 'replace' | 'filter' | null = null;
    if (text) {
      if (
        /\b(nueva\s+pesta[ñn]a|otro\s+tab|nuevo\s+tab|manteniendo|mantener|sin\s+cerrar|en\s+otra)\b/i.test(
          text,
        )
      ) {
        choice = 'new_tab';
      } else if (
        /\b(filtr\w*|aqu[ií]\s+en\s+la\s+p[aá]gina|en\s+esta\s+p[aá]gina|aplicar\s+filtros?)\b/i.test(
          text,
        )
      ) {
        choice = 'filter';
      } else if (
        /\b(no\s+mantener|reemplaz\w*|misma\s+pesta[ñn]a|aqu[ií]\s+mismo|nueva\s+(?:query|b[uú]squeda)|busca\w*\s+de\s+nuevo)\b/i.test(
          text,
        )
      ) {
        choice = 'replace';
      }
    }
    return choice;
  }

  private buildWorkflowTurnPayload(
    userText: string,
    statusOverride?: WorkflowStateName,
  ): WorkflowPrepareTurnPayload {
    const nextGoal = this.resolveSessionGoalCandidate(this.body?.assistantSession?.goal, userText);
    const session = this.resolveUpdatedAssistantSession({
      ...(nextGoal ? { goal: nextGoal } : {}),
      ...(statusOverride ? { status: statusOverride } : {}),
    });
    const navUrl = this.body?.navigationUrl ?? this.body?.lastNavigationChanged?.url ?? '';
    const navigationStatus: 'idle' | 'onsearch' | 'onpage' = !navUrl
      ? 'idle'
      : this.isSearchEngineUrl(navUrl)
        ? 'onsearch'
        : 'onpage';
    const tabsSummary = this.formatOpenTabsSummary();
    const activePageSummary = this.formatActivePageSummary(navUrl);
    const latestRequirements = this.body?.latestRequirements;
    const hasAssistantOffer = Boolean(this.resolvePreviousAssistantOffer());
    const needsFreshSearch = this.isFreshSearchRequired(latestRequirements);
    const pendingOnpageSearchDecision = Boolean(
      this.body?.pendingOnpageSearchDecision && navigationStatus === 'onpage',
    );
    const onpageSearchChoice = pendingOnpageSearchDecision
      ? this.resolveOnpageSearchChoice(userText)
      : null;

    return {
      sessionId: session.id,
      userText,
      ...(session.goal ? { goal: session.goal } : {}),
      ...(latestRequirements && Object.keys(latestRequirements).length > 0
        ? { requirements: latestRequirements }
        : {}),
      navigationStatus,
      ...(navUrl ? { currentUrl: navUrl } : {}),
      ...(hasAssistantOffer ? { hasAssistantOffer: true } : {}),
      ...(needsFreshSearch ? { needsFreshSearch: true } : {}),
      ...(pendingOnpageSearchDecision ? { pendingOnpageSearchDecision: true } : {}),
      ...(onpageSearchChoice ? { onpageSearchChoice } : {}),
      timestamp: session.timestamp,
      ...(tabsSummary ? { tabsSummary } : {}),
      ...(activePageSummary ? { activePageSummary } : {}),
      ...(statusOverride ? { statusOverride } : {}),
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

  private handleStorageGot(signal: Signal<{ key?: string; value?: unknown }>): void {
    const payload = this.extractPayload<{ key?: string; value?: unknown }>(signal?.value);
    if (payload?.key === ASSISTANT_SESSION_STORAGE_KEY && payload.value !== undefined) {
      const parsed = persistedAssistantMemorySchema.safeParse(payload.value);
      if (parsed.success) {
        const data = parsed.data;
        const dialogs = data.dialogs.slice(-DEFAULT_MAX_PERSISTED_TURNS);
        const summary = data.summary ?? undefined;
        const recoveredWorkflow = data.workflow ?? undefined;
        if (summary || dialogs.length > 0 || recoveredWorkflow) {
          const recoveredSession: ConversationSession = {
            id: data.id,
            goal: data.goal,
            navigationSessionId: data.navigationSessionId,
            status: recoveredWorkflow?.current ?? data.status,
            ...(recoveredWorkflow ? { workflow: recoveredWorkflow } : {}),
            timestamp: data.timestamp,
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
            ...(recoveredWorkflow
              ? {
                workflowStateMachine: recoveredWorkflow,
                pendingWorkflowConfigurePayload: { machine: recoveredWorkflow },
                workflowConfigureEventId: (this.body?.workflowConfigureEventId ?? 0) + 1,
              }
              : {}),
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
    const waitInfo = this.isWaitingForNavigationLoad();
    const isWaitAppendTurn = Boolean(this.body?.isExploring && trimmed && waitInfo.waiting);
    const isSupersedingInFlight = Boolean(
      this.body?.isExploring &&
        trimmed &&
        !isWaitAppendTurn &&
        !this.body?.isFeedbackTurn &&
        (this.body?.status === 'thinking' || this.body?.isTurnIntentPending),
    );
    const resolvedGoal = this.resolveSessionGoalCandidate(this.body?.assistantSession?.goal, trimmed);
    const turnPatch =
      this.body?.isExploring && trimmed
        ? this.buildRecordedTurnPatch('user', trimmed, {
          ...(resolvedGoal ? { goal: resolvedGoal } : {}),
        })
        : {};
    const needsFeedbackReset = Boolean(this.body?.isFeedbackTurn);
    const nextNotes = isWaitAppendTurn
      ? [...(this.body?.pendingNavigationNotes ?? []), trimmed].slice(-4)
      : undefined;

    if (
      needsFeedbackReset ||
      isWaitAppendTurn ||
      turnPatch.conversationTurns ||
      trimmed ||
      this.body?.pendingAbortedUserText ||
      this.body?.isPendingNavigationTurn
    ) {
      this.updateDisposition({
        ...(needsFeedbackReset ? { isFeedbackTurn: false } : {}),
        ...(isSupersedingInFlight ? { interrupted: true, isTurnIntentPending: false } : {}),
        isPendingNavigationTurn: isWaitAppendTurn,
        ...(isWaitAppendTurn
          ? {
            pendingNavigationNotes: nextNotes,
            pendingAppendPayload: {
              content: `[CONTEXTO SECUNDARIO DEL USUARIO MIENTRAS CARGA (${waitInfo.targetLabel})]: "${trimmed}". Contexto principal activo: seguimos esperando la carga de ${waitInfo.targetLabel}.`,
              role: 'user' as const,
            },
            appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
          }
          : {}),
        ...(trimmed
          ? {
            lastFinalizedUserText: trimmed,
            pendingAbortedUserText: null,
            pendingDomFeedback: null,
            pendingToolFeedbackPrompt: null,
            pendingTabEventPrompt: null,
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
    this.handleNavigationTabsResult(signal as any);
    this.handleNavigationHistoryResult(signal as any);
    this.handleNavigationError(signal as any);
    this.handleDomChanged(signal as any);
    this.handlePageInteractionCatalog(signal as any);
    this.handlePageInteractionResult(signal as any);
    this.handlePageInteractionError(signal as any);
    this.handleUserDataResult(signal as any);
    this.handleUserDataError(signal as any);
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

  private createBargeInInspector(): TransformStream<TranscriptDelta, TranscriptDelta> {
    return createBargeInInspectorTransform({
      isUserSpeaking: () => Boolean(this.body?.isUserSpeaking),
      onBargeIn: (chunk) => {
        this.interruptAssistantSpeech(chunk);
      },
      onUserSpeechStart: () => {
        this.updateDisposition({
          isUserSpeaking: true,
          lastUserVoiceAt: Date.now(),
          pendingDomFeedback: null,
          pendingToolFeedbackPrompt: null,
          pendingTabEventPrompt: null,
        });
      },
      onUserSpeechEnd: () => {
        this.updateDisposition({ isUserSpeaking: false });
      },
    });
  }

  private createHearingLlmPrompt() {
    return createHearingLlmPromptTransform({
      isExploring: () => Boolean(this.body?.isExploring),
      getAbortedPrefix: () =>
        this.body?.pendingAbortedUserText ||
        (this.body?.isTurnIntentPending &&
        !this.body?.isFeedbackTurn &&
        !this.body?.isPendingNavigationTurn
          ? this.body?.lastFinalizedUserText
          : null),
      getListenLanguage: () => this.body?.listenLanguage,
      onFinalizeUserTurn: (text) => {
        this.commitFinalizedUserTurn(text);
      },
      onPrepareWorkflowTurn: (mergedUserText) => {
        this.updateDisposition({
          pendingWorkflowPrepareTurnPayload: this.buildWorkflowTurnPayload(mergedUserText),
          workflowPrepareTurnEventId: (this.body?.workflowPrepareTurnEventId ?? 0) + 1,
        });
      },
      resolveResponseConstraint: (lang) => this.resolveResponseConstraint(lang, false),
      resolveContextualSystemInstruction: () => this.resolveContextualSystemInstruction(),
    });
  }

  private handleHearingStream(signal: Signal): void {
    const payload = signal.value as HearingStreamResult | undefined;
    const stream = payload?.stream as ReadableStream<TranscriptDelta> | undefined;
    if (stream) {
      console.log('[OffscreenAssistant] 🎙️ ReadableStream recibido de Hearing UCA. Ramificando mediante tee()...');

      // Inspector de barge-in acústico/léxico en el stream de escucha:
      // detecta interrupciones vocales inmediatas (bargeIn: true) y activa la detención física del TTS
      const inspectedStream = stream.pipeThrough(this.createBargeInInspector());

      // Ramificar el stream: una rama hacia LLM y otra hacia la UI (Session Storage / PiP)
      const [llmRawStream, uiStream] = inspectedStream.tee();

      // Transformador para el LLM: registra el turno del usuario e inyecta responseConstraint vivo por turno
      const llmStream = llmRawStream.pipeThrough(this.createHearingLlmPrompt());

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
        (this.body?.status === 'thinking' || this.body?.isTurnIntentPending) &&
        !this.body?.isFeedbackTurn &&
        !this.body?.isPendingNavigationTurn
          ? this.body?.lastFinalizedUserText?.trim() || null
          : null;

      this.updateDisposition({
        status: 'listening',
        interrupted: true,
        isFeedbackTurn: false,
        isPendingNavigationTurn: false,
        isTurnIntentPending: false,
        turnOriginWorkflowState: null,
        pendingPlannedState: null,
        activeStreamAbortController: null,
        pendingNavigationFeedback: null,
        pendingDomFeedback: null,
        pendingToolFeedbackPrompt: null,
        pendingTabEventPrompt: null,
        lastFinalizedUserText: null,
        ...(preservedUserText ? { pendingAbortedUserText: preservedUserText } : {}),
      });
    }
  }

  private handleOffscreenLlmStreamed(signal: Signal): void {
    const payload = this.extractPayload<LlmStreamedResult>(signal.value);
    if (payload?.stream) {
      console.log('[OffscreenAssistant] 🌊 handleOffscreenLlmStreamed despachando streams:', {
        hasSpeechStream: Boolean(payload.speechStream),
        hasChatStream: Boolean(payload.chatStream),
        hasIntroduced: this.body?.hasIntroduced,
      });

      // Si StreamTransformer ya demultiplexó speech y chat, se usan directamente;
      // de lo contrario (texto plano / passthrough), se utiliza un tee() limpio.
      const [rawSpeech, chatStream] =
        payload.speechStream && payload.chatStream
          ? [payload.speechStream, payload.chatStream]
          : payload.stream.tee();

      const speechStream = rawSpeech.pipeThrough(
        createSpeechTurnRecorderTransform({
          shouldRecord: () => Boolean(this.body?.isExploring),
          onRecordAssistantTurn: (text) => {
            this.recordConversationTurn('assistant', text);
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
      ...(this.body?.isTurnIntentPending ? {} : { lastFinalizedUserText: null }),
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
    const incomingState = payload?.state ?? payload?.stateTurn;
    const currentMachineState: WorkflowStateName =
      this.body?.workflowStateMachine?.current ?? 'speak';
    const userUtterance = this.resolveLatestUserUtterance();
    const navUrl = this.body?.navigationUrl ?? this.body?.lastNavigationChanged?.url ?? '';
    const navigationStatus = this.resolveNavigationStatus(navUrl);
    const resolvedPurpose =
      userUtterance || (payload?.purpose ?? '').trim() || currentMachineState;
    const previousOffer = this.resolvePreviousAssistantOffer();
    const resolvedContext = previousOffer
      ? `Decisión del usuario: ${resolvedPurpose} | Oferta previa del asistente: ${previousOffer}`
      : resolvedPurpose || (payload?.context ?? '').trim();

    if (!this.body?.interrupted && resolvedPurpose) {
      const prevRequirements = this.body?.latestRequirements;
      const compactRequirements = payload?.requirements
        ? this.compactRequirementsRecord(payload.requirements)
        : {};
      const reconciledIncoming = this.reconcileRequirementsCoherence(
        compactRequirements,
        prevRequirements,
      );
      const hasNewRequirements = Object.keys(reconciledIncoming).length > 0;
      const shouldReconcilePrev = Boolean(
        prevRequirements &&
          prevRequirements.operation === 'rent' &&
          !this.hasExplicitRentIntentInSession(),
      );
      const mergedRequirements =
        hasNewRequirements || shouldReconcilePrev
          ? this.reconcileRequirementsCoherence(
              { ...(prevRequirements ?? {}), ...reconciledIncoming },
              prevRequirements,
            )
          : prevRequirements;
      const requirementsUpdated = Boolean(
        mergedRequirements &&
          (hasNewRequirements ||
            (shouldReconcilePrev && mergedRequirements.operation !== prevRequirements?.operation)),
      );
      const normalizedPayload: AssistantNavigationIntent = {
        ...payload,
        purpose: resolvedPurpose,
        context: resolvedContext,
        ...(incomingState ? { state: incomingState, stateTurn: incomingState } : {}),
        ...(previousOffer ? { assistantOffer: previousOffer } : {}),
        ...(mergedRequirements && Object.keys(mergedRequirements).length > 0
          ? { requirements: mergedRequirements }
          : {}),
      };
      if (this.body?.isExploring && !this.body?.isFeedbackTurn) {
        const wasPendingNavTurn = Boolean(this.body?.isPendingNavigationTurn);
        const isCancellationSignal =
          wasPendingNavTurn &&
          (incomingState?.status === 'blocked' ||
            incomingState?.transition === 'speak' ||
            (incomingState?.transitionAvailable === true &&
              incomingState?.transition !== 'navigate'));

        if (wasPendingNavTurn && isCancellationSignal) {
          const now = Date.now();
          console.log(
            '[OffscreenAssistant] 🛑 Cancelación detectada durante espera de carga. Abortando navegación en curso...',
          );
          this.updateDisposition({
            isPendingNavigationTurn: false,
            isTurnIntentPending: false,
            turnOriginWorkflowState: null,
            pendingPlannedState: null,
            lastFinalizedUserText: null,
            awaitingNavigationResult: false,
            awaitingNavigationSince: undefined,
            awaitingNavigationStartedUrl: undefined,
            pendingDomRequestPayload: null,
            pendingDomFeedback: null,
            pendingToolFeedbackPrompt: null,
            pendingTransitionIntent: null,
            pendingActionDispatch: null,
            pendingNavigationNotes: [],
            lastCancelledNavigationAt: now,
            pendingWorkflowTransitionPayload: {
              activeName: currentMachineState,
              nextState: 'speak',
              status: 'ready',
              transition: currentMachineState === 'speak' ? null : 'speak',
              navigationStatus,
            },
            workflowTransitionEventId: (this.body?.workflowTransitionEventId ?? 0) + 1,
            pendingNavigationCancelPayload: {
              callId: `cancel_nav_${now}`,
              name: 'cancel_navigation',
              tool: 'cancel_navigation',
              args: {},
              arguments: {},
              supported: true,
            },
            navigationCancelEventId: (this.body?.navigationCancelEventId ?? 0) + 1,
          });
        } else if (wasPendingNavTurn) {
          this.updateDisposition({
            isPendingNavigationTurn: false,
            isTurnIntentPending: false,
            turnOriginWorkflowState: null,
            pendingPlannedState: null,
            lastFinalizedUserText: null,
            pendingTransitionIntent: null,
            ...(requirementsUpdated && mergedRequirements
              ? {
                latestRequirements: mergedRequirements,
                pendingStoreDispatch: {
                  event: 'user-data.call',
                  value: {
                    callId: `req_${Date.now()}`,
                    name: 'save_requirements',
                    tool: 'save_requirements',
                    args: mergedRequirements,
                    arguments: mergedRequirements,
                    supported: true,
                  },
                },
                storeDispatchEventId: (this.body?.storeDispatchEventId ?? 0) + 1,
              }
              : {}),
          });
        } else {
          const effectiveRequirements = mergedRequirements ?? prevRequirements;
          const needsFreshSearch = this.isFreshSearchRequired(effectiveRequirements);
          const wasAwaitingChoice = Boolean(
            this.body?.pendingOnpageSearchDecision && navigationStatus === 'onpage',
          );
          const onpageChoice = wasAwaitingChoice
            ? this.resolveOnpageSearchChoice(resolvedPurpose)
            : null;
          const nextPendingDecision =
            needsFreshSearch && navigationStatus === 'onpage' && !wasAwaitingChoice
              ? true
              : wasAwaitingChoice && !onpageChoice;
          this.updateDisposition({
            isPendingNavigationTurn: false,
            isTurnIntentPending: false,
            turnOriginWorkflowState: null,
            pendingPlannedState: null,
            lastFinalizedUserText: null,
            pendingOnpageSearchDecision: nextPendingDecision,
            ...(onpageChoice ? { pendingOnpageSearchChoice: onpageChoice } : {}),
            ...(requirementsUpdated && mergedRequirements
              ? {
                latestRequirements: mergedRequirements,
                pendingStoreDispatch: {
                  event: 'user-data.call',
                  value: {
                    callId: `req_${Date.now()}`,
                    name: 'save_requirements',
                    tool: 'save_requirements',
                    args: mergedRequirements,
                    arguments: mergedRequirements,
                    supported: true,
                  },
                },
                storeDispatchEventId: (this.body?.storeDispatchEventId ?? 0) + 1,
              }
              : {}),
            pendingTransitionIntent: normalizedPayload,
            pendingWorkflowTransitionPayload: {
              activeName: currentMachineState,
              ...(incomingState ? { incomingState } : {}),
              ...(payload?.workflowState || this.body?.pendingPlannedState
                ? { fallbackWorkflowState: payload?.workflowState ?? this.body?.pendingPlannedState ?? undefined }
                : {}),
              originState: this.body?.turnOriginWorkflowState ?? currentMachineState,
              navigationStatus,
              userText: resolvedPurpose,
              ...(navUrl ? { currentUrl: navUrl } : {}),
              hasAssistantOffer: Boolean(previousOffer),
              ...(needsFreshSearch ? { needsFreshSearch: true } : {}),
              ...(wasAwaitingChoice ? { pendingOnpageSearchDecision: true } : {}),
              ...(onpageChoice ? { onpageSearchChoice: onpageChoice } : {}),
            },
            workflowTransitionEventId: (this.body?.workflowTransitionEventId ?? 0) + 1,
          });
        }
      }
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
    const pendingDom = this.body?.pendingDomFeedback;
    const pendingToolPrompt = !this.body?.isPipClosed ? this.body?.pendingToolFeedbackPrompt : null;
    const pendingTabPrompt = !this.body?.isPipClosed ? this.body?.pendingTabEventPrompt : null;
    const userIsActive =
      Boolean(this.body?.isUserSpeaking) ||
      Date.now() - (this.body?.lastUserVoiceAt ?? 0) < 1500;
    let patch: Partial<AssistantBody>;

    if (pendingDom && !this.body?.interrupted && !userIsActive) {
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
        pendingToolFeedbackPrompt: null,
        pendingTabEventPrompt: null,
        pendingNavigationFeedback: null,
        pendingNavigationNotes: [],
        thoughtPrompt: feedbackPrompt,
        thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
        spokenTimestamp: Date.now(),
      };
    } else if (pendingToolPrompt && !this.body?.interrupted && !userIsActive) {
      console.log(
        '[OffscreenAssistant] 🗣️ Locución finalizada con respuesta de herramienta pendiente. Comunicado resultado...',
      );
      patch = {
        ...spokenTurnPatch,
        status: 'thinking',
        hasIntroduced: true,
        interrupted: false,
        isFeedbackTurn: true,
        speechText: undefined,
        pendingToolFeedbackPrompt: null,
        pendingTabEventPrompt: null,
        pendingNavigationFeedback: null,
        thoughtPrompt: pendingToolPrompt,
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
        pendingToolFeedbackPrompt: null,
        pendingTabEventPrompt: null,
        pendingNavigationFeedback: null,
        thoughtPrompt: pendingTabPrompt,
        thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
        spokenTimestamp: Date.now(),
      };
    } else {
      console.log('[OffscreenAssistant] 🗣️ Locución completada por Voice UCA. Sincronizando disposition...');
      const currentWorkflowState = this.body?.workflowStateMachine?.current;
      const shouldReturnToSpeak =
        Boolean(this.body?.isExploring) &&
        Boolean(currentWorkflowState && currentWorkflowState !== 'speak') &&
        !this.isWaitingForNavigationLoad().waiting &&
        !this.body?.isTurnIntentPending;
      const navUrl = this.body?.navigationUrl ?? this.body?.lastNavigationChanged?.url ?? '';
      patch = {
        ...spokenTurnPatch,
        status: 'listening',
        hasIntroduced: true,
        interrupted: false,
        isFeedbackTurn: false,
        speechText: undefined,
        spokenTimestamp: Date.now(),
        ...(shouldReturnToSpeak && currentWorkflowState
          ? {
            pendingWorkflowTransitionPayload: {
              activeName: currentWorkflowState,
              nextState: 'speak',
              status: 'ready',
              transition: 'speak',
              navigationStatus: this.resolveNavigationStatus(navUrl),
            },
            workflowTransitionEventId: (this.body?.workflowTransitionEventId ?? 0) + 1,
          }
          : {}),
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

  protected override resolveResponseConstraint(
    _lang?: string,
    suppressNavigationIntent?: boolean,
  ): Record<string, unknown> {
    let constraint: Record<string, unknown> = ASSISTANT_RESPONSE_JSON_SCHEMA;
    const isFeedbackOnly =
      suppressNavigationIntent !== undefined
        ? suppressNavigationIntent
        : Boolean(this.body?.isFeedbackTurn);
    const machine = this.body?.workflowStateMachine;

    if (isFeedbackOnly) {
      constraint = ASSISTANT_FEEDBACK_JSON_SCHEMA;
    } else if (this.body?.isPendingNavigationTurn) {
      constraint = ASSISTANT_PENDING_NAVIGATION_JSON_SCHEMA;
    } else if (this.body?.isExploring && machine) {
      const allowedStates = (
        Object.entries(machine.states) as Array<[WorkflowStateName, { status: string }]>
      )
        .filter(([, def]) => def.status !== 'pending' && def.status !== 'blocked')
        .map(([name]) => name);
      constraint = buildAssistantResponseJsonSchema(
        [],
        allowedStates.length > 0 ? { allowedStates } : {},
      );
    }
    return constraint;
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
        responseConstraint: this.resolveResponseConstraint(this.body?.listenLanguage, false),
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

  private resolveSetupCompletionSummary(lang?: string): string {
    const langKey =
      (lang ?? this.body?.listenLanguage ?? 'es').split('-')[0].toLowerCase() === 'en'
        ? 'en'
        : 'es';
    return ASSISTANT_SETUP_COMPLETION_SUMMARY[langKey] ?? ASSISTANT_SETUP_COMPLETION_SUMMARY.es;
  }

  private buildSetupCompletionSeedPrompts(
    lang?: string,
  ): Array<{ role: 'user' | 'assistant'; content: string }> {
    const langKey =
      (lang ?? this.body?.listenLanguage ?? 'es').split('-')[0].toLowerCase() === 'en'
        ? 'en'
        : 'es';
    const summary = this.resolveSetupCompletionSummary(langKey);
    const ack = ASSISTANT_EXPLORE_SEED_ACK[langKey] ?? ASSISTANT_EXPLORE_SEED_ACK.es;
    return [
      { role: 'user', content: summary },
      { role: 'assistant', content: ack },
    ];
  }

  private buildExtractiveFallbackSummary(
    turns: Array<{ role: 'user' | 'assistant'; text: string }>,
    priorSummary?: string,
  ): string {
    const parts: string[] = [];
    if (priorSummary?.trim()) {
      parts.push(priorSummary.trim());
    }
    const recent = turns.slice(-DEFAULT_EXPLORE_RETAINED_TURNS);
    for (const turn of recent) {
      const clean = turn.text.replace(/\s+/g, ' ').trim().slice(0, 140);
      if (clean) {
        parts.push(`${turn.role === 'user' ? 'Usuario' : 'Nhiko'}: ${clean}`);
      }
    }
    return parts.join(' | ').slice(0, 480);
  }

  private buildExploreRotationSeedPrompts(
    summary: string,
    turns: Array<{ role: 'user' | 'assistant'; text: string }>,
  ): Array<{ role: 'user' | 'assistant'; content: string }> {
    const langKey =
      (this.body?.listenLanguage ?? 'es').split('-')[0].toLowerCase() === 'en' ? 'en' : 'es';
    const seeds: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    const trimmedSummary = summary.trim();
    if (trimmedSummary) {
      const prefixed = trimmedSummary.startsWith('[')
        ? trimmedSummary
        : `[RESUMEN DE SESIÓN PREVIA]: ${trimmedSummary}`;
      const ack = ASSISTANT_EXPLORE_SEED_ACK[langKey] ?? ASSISTANT_EXPLORE_SEED_ACK.es;
      seeds.push({ role: 'user', content: prefixed });
      seeds.push({ role: 'assistant', content: ack });
    }

    for (const turn of turns.slice(-DEFAULT_EXPLORE_RETAINED_TURNS)) {
      const clean = turn.text.trim();
      if (clean) {
        const last = seeds[seeds.length - 1];
        if (last && last.role === turn.role) {
          last.content = `${last.content}\n${clean}`;
        } else {
          seeds.push({ role: turn.role, content: clean });
        }
      }
    }

    return seeds;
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
      pendingQuotaRotate: false,
      lastQuotaRotateAt: undefined,
      pendingSeedPrompts: undefined,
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
    const now = Date.now();
    const isRotationInFlight =
      Boolean(this.body?.pendingQuotaRotate) ||
      Boolean(this.body?.pendingSummarizeText) ||
      Boolean(this.body?.lastQuotaRotateAt && now - this.body.lastQuotaRotateAt < 15000);
    let patch: Partial<AssistantBody> | undefined;

    if (payload && !isRotationInFlight && (payload.overflow || payload.ratio >= 0.8)) {
      const turns = this.body?.conversationTurns ?? this.body?.assistantSession?.dialogs ?? [];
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
          lastQuotaRotateAt: now,
          pendingSummarizeText: transcriptToSummarize,
          summarizeRequestId: (this.body?.summarizeRequestId ?? 0) + 1,
        };
      } else {
        const fallbackSummary =
          priorSummary?.trim() || this.resolveSetupCompletionSummary(this.body?.listenLanguage);
        console.warn(
          `[OffscreenAssistant] ⚠️ Cuota de Prompt API al ${Math.round(payload.ratio * 100)}% (overflow: ${payload.overflow}). Rotando sesión limpia vía clone() con resumen...`,
        );
        patch = {
          lastQuotaRotateAt: now,
          sessionSummary: fallbackSummary,
          pendingSummaryInject: false,
          pendingSeedPrompts: this.buildExploreRotationSeedPrompts(fallbackSummary, []),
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
      const existingTurns =
        this.body?.conversationTurns ?? this.body?.assistantSession?.dialogs ?? [];
      const retainedTurns = existingTurns.slice(-DEFAULT_EXPLORE_RETAINED_TURNS);
      const rawSummary = payload?.summary?.trim();
      const effectiveSummary =
        rawSummary ||
        this.body?.sessionSummary ||
        this.buildExtractiveFallbackSummary(existingTurns);
      if (rawSummary) {
        console.log(
          `[OffscreenAssistant] 📝 Resumen de sesión generado (${payload?.sourceLength ?? 0} -> ${rawSummary.length} chars, fallback: ${Boolean(payload?.usedFallback)}).`,
        );
      }
      const shouldRotate = Boolean(this.body?.pendingQuotaRotate);
      this.updateDisposition({
        ...(effectiveSummary
          ? {
            sessionSummary: effectiveSummary,
            conversationTurns: retainedTurns,
            assistantSession: this.resolveUpdatedAssistantSession({
              summary: effectiveSummary,
              dialogs: retainedTurns,
            }),
            pendingSummaryInject: false,
            pendingSeedPrompts: this.buildExploreRotationSeedPrompts(
              effectiveSummary,
              retainedTurns,
            ),
          }
          : {}),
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
      const existingTurns =
        this.body?.conversationTurns ?? this.body?.assistantSession?.dialogs ?? [];
      const retainedTurns = existingTurns.slice(-DEFAULT_EXPLORE_RETAINED_TURNS);
      const fallbackSummary = this.buildExtractiveFallbackSummary(
        existingTurns,
        this.body?.sessionSummary || this.resolveSetupCompletionSummary(this.body?.listenLanguage),
      );
      this.updateDisposition({
        sessionSummary: fallbackSummary,
        conversationTurns: retainedTurns,
        assistantSession: this.resolveUpdatedAssistantSession({
          summary: fallbackSummary,
          dialogs: retainedTurns,
        }),
        pendingSummarizeText: undefined,
        pendingQuotaRotate: false,
        ...(shouldRotate
          ? {
            pendingSummaryInject: false,
            pendingSeedPrompts: this.buildExploreRotationSeedPrompts(
              fallbackSummary,
              retainedTurns,
            ),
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
        const allExploreTurns =
          this.body?.conversationTurns ?? this.body?.assistantSession?.dialogs ?? [];
        const retainedTurns = allExploreTurns.slice(-DEFAULT_EXPLORE_RETAINED_TURNS);
        const existingSummary = this.body?.sessionSummary?.trim() ?? '';
        const hasExistingExploreSession = Boolean(
          this.body?.hasInitializedExploreSession || retainedTurns.length > 0 || existingSummary,
        );
        const exploreSummary =
          existingSummary || this.resolveSetupCompletionSummary(this.body?.listenLanguage);
        const seedPrompts = hasExistingExploreSession
          ? this.buildExploreRotationSeedPrompts(exploreSummary, retainedTurns)
          : this.buildSetupCompletionSeedPrompts(this.body?.listenLanguage);
        const recreateMode: 'clone' | 'reset' = this.body?.hasInitializedExploreSession
          ? 'clone'
          : 'reset';
        console.log(
          `[OffscreenAssistant] 🔄 Transición a Exploración (modo=${recreateMode}, existing=${hasExistingExploreSession}, seedTurns=${seedPrompts.length})...`,
        );
        patch = {
          isExploring,
          isPipClosed: false,
          hasIntroduced: true,
          hasInitializedExploreSession: true,
          systemInstruction: this.resolveSystemInstruction(this.body?.listenLanguage, { includeTools: true }),
          initialPrompts: [],
          sessionSummary: exploreSummary,
          pendingSummaryInject: false,
          pendingSeedPrompts: seedPrompts,
          assistantSession: this.resolveUpdatedAssistantSession({
            status: 'speak',
            summary: exploreSummary,
            ...(hasExistingExploreSession ? { dialogs: retainedTurns } : { dialogs: [] }),
          }),
          ...(hasExistingExploreSession ? {} : { conversationTurns: [] }),
          sessionRecreateMode: recreateMode,
          sessionRotateRequestId: (this.body?.sessionRotateRequestId ?? 0) + 1,
        };
      } else {
        patch = {
          isExploring: false,
          isPipClosed: true,
          awaitingNavigationResult: false,
          isPendingNavigationTurn: false,
          isTurnIntentPending: false,
          turnOriginWorkflowState: null,
          pendingPlannedState: null,
          pendingTransitionIntent: null,
          pendingDispatchTurnContext: null,
          pendingDomFeedback: null,
          pendingToolFeedbackPrompt: null,
          pendingTabEventPrompt: null,
          pendingNavigationFeedback: null,
          pendingDomRequestPayload: null,
          pendingNavigationNotes: [],
          pendingNavigationCancelPayload: null,
          pendingQuotaRotate: false,
          lastQuotaRotateAt: undefined,
        };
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
    const turnPayload = this.buildWorkflowTurnPayload('', currentState);
    const machine = this.body?.workflowStateMachine;
    const contextHeader = [
      `[SESIÓN DE ASISTENTE]: ${JSON.stringify({
        sessionId: turnPayload.sessionId,
        goal: this.body?.assistantSession?.goal ?? '',
        ...(this.body?.latestRequirements && Object.keys(this.body.latestRequirements).length > 0
          ? { requirements: this.body.latestRequirements }
          : {}),
        navigationStatus: turnPayload.navigationStatus,
        status: currentState,
        timestamp: turnPayload.timestamp,
      })}`,
      ...(machine ? [`[MAQUINA DE ESTADOS]: ${JSON.stringify(formatCompactWorkflowState(machine))}`] : []),
      ...(turnPayload.tabsSummary ? [turnPayload.tabsSummary] : []),
      ...(turnPayload.activePageSummary ? [turnPayload.activePageSummary] : []),
    ].join('\n');
    const recentDomTool = this.body?.lastDomToolResult;
    const hasRecentDomToolSuccess = Boolean(
      recentDomTool &&
        recentDomTool.success &&
        Date.now() - recentDomTool.timestamp < 8000,
    );
    const sections: string[] = [
      contextHeader,
      `[RESULTADO DE NAVEGACIÓN COMPLETADO]: Se ha cargado la página "${payload.title || 'Sin título'}" (${payload.url}).`,
      ...(hasRecentDomToolSuccess && recentDomTool
        ? [
            `[RESULTADO DE HERRAMIENTA EJECUTADA]: "${recentDomTool.verb}" completada con éxito (${JSON.stringify(recentDomTool.detail ?? {})}).`,
          ]
        : []),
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

    const waitNotes = this.body?.pendingNavigationNotes ?? [];
    if (waitNotes.length > 0) {
      sections.push(
        `[NOTAS DEL USUARIO ANOTADAS DURANTE LA CARGA]: ${waitNotes.join(' | ')}`,
      );
    }

    const multiTabHint =
      openTabsCount > 1
        ? ` Tienes ${openTabsCount} pestañas abiertas en [PESTAÑAS ABIERTAS]; si aporta valor comparar, recuérdalo brevemente o propón cambiar de pestaña.`
        : '';

    const isActionResultDom = payload.source === 'dom-action';
    const pageInstruction = isSearchEngine
      ? ASSISTANT_SERP_FEEDBACK_INSTRUCTION
      : isActionResultDom
        ? ASSISTANT_DOM_ACTION_FEEDBACK_INSTRUCTION.replace('{multiTabHint}', multiTabHint)
        : ASSISTANT_DOM_ORIENT_FEEDBACK_INSTRUCTION.replace('{multiTabHint}', multiTabHint);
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
      this.updateDisposition({
        navigationSession: session,
        pendingWorkflowSyncPayload: {
          url: hasWebPage ? session.currentUrl : undefined,
          isSearchEngine: hasWebPage ? this.isSearchEngineUrl(session.currentUrl) : false,
        },
        workflowSyncEventId: (this.body?.workflowSyncEventId ?? 0) + 1,
        assistantSession: this.resolveUpdatedAssistantSession({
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
    let instruction = ASSISTANT_TAB_EVENT_FEEDBACK_INSTRUCTION;

    if (payload.eventType === 'pip-selected') {
      situation = payload.previousUrl
        ? `El usuario ha seleccionado y enfocado la ventana flotante PiP de Nhiko mientras tenía abierta la página (${payload.previousUrl}).`
        : 'El usuario ha seleccionado y enfocado la ventana flotante PiP de Nhiko.';
      instruction = ASSISTANT_PIP_SELECTED_FEEDBACK_INSTRUCTION;
    } else if (payload.status === 'closed') {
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
      instruction,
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
      const signature = `${payload.tabId}|${payload.eventType ?? payload.status}|${payload.timestamp}`;
      if (signature !== this.body?.lastNavigationChangedSignature) {
        const isPipSelected = payload.eventType === 'pip-selected';
        const shouldNotifyTabEvent = Boolean(this.body?.isExploring) && !payload.programmatic;
        const exitDesc = isPipSelected
          ? `[EVENTO DE INTERFAZ: El usuario acaba de seleccionar y enfocar la ventana flotante PiP de Nhiko${payload.previousUrl ? ` mientras veía ${payload.previousUrl}` : ''}.]`
          : payload.status === 'closed'
            ? `[EVENTO DE NAVEGADOR: El usuario ha cerrado la pestaña web activa (${payload.previousUrl ?? 'sin URL'}) y no queda ninguna pestaña web activa.]`
            : `[EVENTO DE NAVEGADOR: El usuario ha salido de la pestaña activa (${payload.previousUrl ?? 'web anterior'}) hacia otra pestaña del navegador (${payload.url || 'pestaña interna/nueva'}).]`;
        const tabPrompt =
          shouldNotifyTabEvent && !userIsActive && !this.body?.isPipClosed
            ? this.buildTabFocusOrClosePrompt(payload)
            : null;
        console.log(
          isPipSelected
            ? `[OffscreenAssistant] 🪟 Selección de PiP detectada: ${exitDesc}`
            : `[OffscreenAssistant] 🚪 Cambio/salida de tab activo detectado: ${exitDesc}`,
        );
        this.updateDisposition({
          ...(payload.status === 'closed' ? { navigationUrl: undefined } : {}),
          lastNavigationChanged: payload,
          lastNavigationChangedSignature: signature,
          ...(!isPipSelected
            ? {
              pageActionCatalog: undefined,
              lastPageCatalogSignature: undefined,
            }
            : {}),
          ...(shouldNotifyTabEvent && !tabPrompt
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
        const isManualFocusOrClose =
          Boolean(this.body?.isExploring) &&
          !shouldRequestDom &&
          !payload.programmatic &&
          (payload.eventType === 'tab-switched' || payload.eventType === 'tab-closed');
        const tabPrompt =
          isManualFocusOrClose && !userIsActive && !this.body?.isPipClosed
            ? this.buildTabFocusOrClosePrompt(payload)
            : null;
        const shouldAppend =
          Boolean(this.body?.isExploring) && urlOrTabChanged && !shouldRequestDom && !tabPrompt;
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
              domInspectEventId: (this.body?.domInspectEventId ?? 0) + 1,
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

  private buildDomUpdatePatch(
    payload: DomChangedPayload,
    catalog?: PageActionCatalog,
  ): Partial<AssistantBody> | undefined {
    let patch: Partial<AssistantBody> | undefined;

    if (payload?.url && this.isHttpUrl(payload.url)) {
      const signature = `${payload.url}|${payload.timestamp}|${payload.context?.length ?? 0}`;
      const contentKey = `${payload.url}|${payload.context ?? ''}`;
      const now = Date.now();
      const isRecentDuplicateContent =
        contentKey === this.body?.lastDomChangedContentKey &&
        now - (this.body?.lastDomChangedAt ?? 0) < 3500;

      if (signature !== this.body?.lastDomChangedSignature && !isRecentDuplicateContent) {
        const recentFailedDomTool = Boolean(
          payload.source === 'dom-action' &&
            this.body?.lastDomToolResult &&
            !this.body.lastDomToolResult.success &&
            now - this.body.lastDomToolResult.timestamp < 3500,
        );
        const shouldInfer =
          !recentFailedDomTool &&
          (Boolean(this.body?.awaitingNavigationResult) ||
            payload.source === 'assistant-request' ||
            payload.source === 'dom-action');
        const isSpeakingOrThinking =
          this.body?.status === 'speaking' || this.body?.status === 'thinking';
        const recentVoice = now - (this.body?.lastUserVoiceAt ?? 0) < 5000;
        const userIsActive =
          (Boolean(this.body?.isUserSpeaking) && recentVoice) ||
          now - (this.body?.lastUserVoiceAt ?? 0) < 1500;

        const currentStateName = this.body?.workflowStateMachine?.current ?? 'analize';
        const syncPayload = {
          url: payload.url,
          markNavigateDone: true,
          isSearchEngine: this.isSearchEngineUrl(payload.url),
        };
        const nextSyncId = (this.body?.workflowSyncEventId ?? 0) + 1;
        const baseFields: Partial<AssistantBody> = {
          pendingWorkflowSyncPayload: syncPayload,
          workflowSyncEventId: nextSyncId,
          lastDomChanged: payload,
          lastDomChangedSignature: signature,
          lastDomChangedContentKey: contentKey,
          lastDomChangedAt: now,
          ...(catalog ? { pageActionCatalog: catalog } : {}),
        };

        if (shouldInfer && userIsActive) {
          console.log(
            '[OffscreenAssistant] 🎙️ Usuario hablando: priorizando al usuario e inyectando nuevos datos en contexto:',
            payload.url,
          );
          const compactContext = (payload.context || payload.title || payload.url).slice(0, 1000);
          patch = {
            ...baseFields,
            awaitingNavigationResult: false,
            pendingDomRequestPayload: null,
            pendingDomFeedback: null,
            pendingNavigationNotes: [],
            pendingAppendPayload: {
              content: `[NUEVOS DATOS EN PÁGINA (${payload.url})]: ${compactContext}`,
              role: 'user' as const,
            },
            appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
          };
        } else if (shouldInfer && isSpeakingOrThinking) {
          const isObsoletePendingWait =
            this.body?.status === 'thinking' && Boolean(this.body?.isPendingNavigationTurn);
          if (isObsoletePendingWait) {
            const controller = this.body?.activeStreamAbortController;
            if (controller) {
              try {
                controller.abort('DOM cargado antes de locutar espera activa');
              } catch {
                // Ignorar
              }
            }
            console.log(
              '[OffscreenAssistant] ⚡ DOM cargado antes de locutar espera activa. Abortando espera obsoleta y describiendo:',
              payload.url,
            );
            const feedbackPrompt = this.buildDomFeedbackPrompt(payload, currentStateName);
            patch = {
              ...baseFields,
              status: 'thinking',
              isFeedbackTurn: true,
              isPendingNavigationTurn: false,
              activeStreamAbortController: null,
              awaitingNavigationResult: false,
              pendingDomRequestPayload: null,
              pendingDomFeedback: null,
              pendingNavigationNotes: [],
              thoughtPrompt: feedbackPrompt,
              thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
            };
          } else {
            console.log(
              '[OffscreenAssistant] ⏳ DOM actualizado encolado hasta que finalice el habla actual:',
              payload.url,
            );
            patch = {
              ...baseFields,
              awaitingNavigationResult: false,
              pendingDomRequestPayload: null,
              pendingDomFeedback: payload,
            };
          }
        } else if (shouldInfer) {
          console.log(
            '[OffscreenAssistant] 📣 DOM actualizado con asistente libre. Iniciando inferencia descriptiva:',
            payload.url,
          );
          const feedbackPrompt = this.buildDomFeedbackPrompt(payload, currentStateName);
          patch = {
            ...baseFields,
            status: 'thinking',
            isFeedbackTurn: true,
            awaitingNavigationResult: false,
            pendingDomRequestPayload: null,
            pendingDomFeedback: null,
            pendingNavigationNotes: [],
            thoughtPrompt: feedbackPrompt,
            thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
          };
        } else {
          patch = baseFields;
        }
      }
    }

    return patch;
  }

  @onStorageChanged<DomChangedPayload>('dom.changed')
  private handleDomChanged(signal: Signal<DomChangedPayload>): void {
    const payload = signal?.value;
    const patch = payload ? this.buildDomUpdatePatch(payload) : undefined;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  @onStorageChanged<PageActionCatalog>('page-interaction.catalog')
  private handlePageInteractionCatalog(signal: Signal<PageActionCatalog>): void {
    const catalog = signal?.value;
    let patch: Partial<AssistantBody> | undefined;

    if (catalog?.url && this.isHttpUrl(catalog.url)) {
      const signature = `${catalog.url}|${catalog.timestamp ?? 0}|${catalog.listings?.length ?? 0}|${catalog.links?.length ?? 0}`;
      if (signature !== this.body?.lastPageInteractionCatalogSignature) {
        const domPayload: DomChangedPayload = {
          url: catalog.url,
          title: catalog.title ?? '',
          tabId: catalog.tabId,
          timestamp: catalog.timestamp ?? Date.now(),
          forms: (catalog.forms ?? []).flatMap((form) =>
            (form.fields ?? []).map((f) => ({
              id: form.id,
              name: f.name,
              type: f.type,
              label: f.label,
              placeholder: f.placeholder,
              value: f.value,
              options: f.options,
            })),
          ),
          links: (catalog.links ?? []).map((l) => ({
            text: l.text,
            href: l.href,
          })),
          images: (catalog.images ?? []).map((img) => ({
            alt: img.alt,
            src: img.src,
          })),
          context: formatPageCatalogForPrompt(catalog),
          source: catalog.trigger === 'dom-action' ? 'dom-action' : 'assistant-request',
        };
        const domPatch = this.buildDomUpdatePatch(domPayload, catalog);
        patch = {
          lastPageInteractionCatalogSignature: signature,
          ...(domPatch ?? { pageActionCatalog: catalog }),
        };
      }
    }

    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private buildToolOutcomeFeedbackPrompt(
    headerLabel: string,
    summaryText: string,
    isFailure: boolean,
  ): string {
    const currentState = this.body?.workflowStateMachine?.current ?? 'speak';
    const turnPayload = this.buildWorkflowTurnPayload('', currentState);
    const machine = this.body?.workflowStateMachine;
    const contextHeader = [
      `[SESIÓN DE ASISTENTE]: ${JSON.stringify({
        sessionId: turnPayload.sessionId,
        goal: this.body?.assistantSession?.goal ?? '',
        ...(this.body?.latestRequirements && Object.keys(this.body.latestRequirements).length > 0
          ? { requirements: this.body.latestRequirements }
          : {}),
        navigationStatus: turnPayload.navigationStatus,
        status: currentState,
        timestamp: turnPayload.timestamp,
      })}`,
      ...(machine ? [`[MAQUINA DE ESTADOS]: ${JSON.stringify(formatCompactWorkflowState(machine))}`] : []),
      ...(turnPayload.tabsSummary ? [turnPayload.tabsSummary] : []),
      ...(turnPayload.activePageSummary ? [turnPayload.activePageSummary] : []),
    ].join('\n');

    return [
      contextHeader,
      `[${headerLabel}]: ${summaryText}`,
      isFailure
        ? ASSISTANT_TOOL_FAILURE_FEEDBACK_INSTRUCTION
        : ASSISTANT_ACTION_RESULT_FEEDBACK_INSTRUCTION,
    ].join('\n\n');
  }

  private buildToolOutcomeDispositionPatch(params: {
    signature: string;
    isUserDataSignature?: boolean;
    domain: 'navigate' | 'interact' | 'analyze';
    tool: string;
    success: boolean;
    headerLabel: string;
    summaryText: string;
    appendContent?: string;
    clearAwaitingNav?: boolean;
  }): Partial<AssistantBody> {
    const now = Date.now();
    const isSpeakingOrThinking =
      this.body?.status === 'speaking' || this.body?.status === 'thinking';
    const recentVoice = now - (this.body?.lastUserVoiceAt ?? 0) < 5000;
    const userIsActive =
      (Boolean(this.body?.isUserSpeaking) && recentVoice) ||
      now - (this.body?.lastUserVoiceAt ?? 0) < 1500;
    const currentWorkflowState = this.body?.workflowStateMachine?.current ?? 'speak';
    const navUrl = this.body?.navigationUrl ?? this.body?.lastNavigationChanged?.url ?? '';
    const navigationStatus = this.resolveNavigationStatus(navUrl);
    const canSpeakResult = Boolean(this.body?.isExploring) && !this.body?.isPipClosed && !userIsActive;
    const feedbackPrompt = canSpeakResult
      ? this.buildToolOutcomeFeedbackPrompt(params.headerLabel, params.summaryText, !params.success)
      : null;
    const shouldAppendOnly =
      Boolean(params.appendContent) && !feedbackPrompt && Boolean(this.body?.isExploring);

    return {
      ...(params.isUserDataSignature
        ? { lastUserDataResultSignature: params.signature }
        : { lastToolResultSignature: params.signature }),
      ...(params.clearAwaitingNav
        ? {
            awaitingNavigationResult: false,
            isPendingNavigationTurn: false,
            awaitingNavigationStartedUrl: undefined,
            pendingDomRequestPayload: null,
          }
        : {}),
      ...(shouldAppendOnly && params.appendContent
        ? {
            pendingAppendPayload: {
              content: params.appendContent,
              role: 'user' as const,
            },
            appendRequestId: (this.body?.appendRequestId ?? 0) + 1,
          }
        : {}),
      pendingWorkflowTransitionPayload: {
        activeName: currentWorkflowState,
        navigationStatus,
        toolOutcome: {
          domain: params.domain,
          tool: params.tool,
          success: params.success,
        },
      },
      workflowTransitionEventId: (this.body?.workflowTransitionEventId ?? 0) + 1,
      ...(feedbackPrompt
        ? isSpeakingOrThinking
          ? { pendingToolFeedbackPrompt: feedbackPrompt }
          : {
              status: 'thinking',
              isFeedbackTurn: true,
              pendingToolFeedbackPrompt: null,
              thoughtPrompt: feedbackPrompt,
              thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
            }
        : {}),
    };
  }

  @onStorageChanged<{
    verb?: string;
    success?: boolean;
    detail?: Record<string, unknown>;
    timestamp?: number;
  }>('page-interaction.result')
  private handlePageInteractionResult(
    signal: Signal<{
      verb?: string;
      success?: boolean;
      detail?: Record<string, unknown>;
      timestamp?: number;
    }>,
  ): void {
    const payload = signal?.value;
    const verb = String(payload?.verb ?? '').trim();
    const ts = payload?.timestamp ?? 0;
    const success = Boolean(payload?.success);
    const signature = `pi:${verb}|${ts}|${String(success)}`;

    if (
      payload &&
      verb &&
      verb !== 'inspect' &&
      signature !== this.body?.lastToolResultSignature
    ) {
      const domToolSnapshot = {
        verb,
        success,
        detail: payload.detail,
        timestamp: ts || Date.now(),
      };
      if (success) {
        console.log(`[OffscreenAssistant] ✅ Respuesta tool DOM (${verb}) recibida con éxito.`);
        this.updateDisposition({
          lastToolResultSignature: signature,
          lastDomToolResult: domToolSnapshot,
        });
      } else {
        const navUrl = this.body?.navigationUrl ?? this.body?.lastNavigationChanged?.url ?? '';
        const summaryText = `La herramienta "${verb}" en la página activa (${navUrl || 'portal'}) devolvió success=false sin encontrar controles compatibles para esos criterios (${JSON.stringify(payload.detail ?? {})}).`;
        console.warn(`[OffscreenAssistant] ⚠️ Tool DOM "${verb}" sin coincidencia en página. Evaluando alternativa...`);
        this.updateDisposition({
          lastDomToolResult: domToolSnapshot,
          ...this.buildToolOutcomeDispositionPatch({
            signature,
            domain: 'interact',
            tool: verb,
            success: false,
            headerLabel: `RESULTADO DE HERRAMIENTA (${verb})`,
            summaryText,
            appendContent: `[RESULTADO DE HERRAMIENTA FALLIDO (${verb})]: ${summaryText}`,
            clearAwaitingNav: true,
          }),
        });
      }
    }
  }

  @onStorageChanged<{ operation?: string; message?: string }>('page-interaction.error')
  private handlePageInteractionError(
    signal: Signal<{ operation?: string; message?: string }>,
  ): void {
    const err = signal?.value;
    const op = String(err?.operation ?? 'page-interaction').trim();
    const msg = String(err?.message ?? '').trim();
    const signature = `pi_err:${op}|${msg}`;

    if (msg && signature !== this.body?.lastToolResultSignature) {
      console.warn(`[OffscreenAssistant] ⚠️ Error en PageInteraction (${op}): ${msg}`);
      this.updateDisposition(
        this.buildToolOutcomeDispositionPatch({
          signature,
          domain: 'interact',
          tool: op,
          success: false,
          headerLabel: `ERROR DE INTERACCIÓN EN PÁGINA (${op})`,
          summaryText: msg,
          appendContent: `[ERROR DE HERRAMIENTA EN PÁGINA (${op})]: ${msg}`,
          clearAwaitingNav: true,
        }),
      );
    }
  }

  @onStorageChanged<{ operation?: string; message?: string }>('navigation.error')
  private handleNavigationError(
    signal: Signal<{ operation?: string; message?: string }>,
  ): void {
    const err = signal?.value;
    const op = String(err?.operation ?? 'navigation').trim();
    const msg = String(err?.message ?? '').trim();
    const signature = `nav_err:${op}|${msg}`;

    if (msg && signature !== this.body?.lastToolResultSignature) {
      console.warn(`[OffscreenAssistant] ⚠️ Error en Navigation (${op}): ${msg}`);
      this.updateDisposition(
        this.buildToolOutcomeDispositionPatch({
          signature,
          domain: 'navigate',
          tool: op,
          success: false,
          headerLabel: `INCIDENCIA DE NAVEGACIÓN (${op})`,
          summaryText: msg,
          appendContent: `[INCIDENCIA DE NAVEGACIÓN (${op})]: ${msg}`,
          clearAwaitingNav: true,
        }),
      );
    }
  }

  @onStorageChanged<unknown>('navigation.tabs')
  private handleNavigationTabsResult(signal: Signal<unknown>): void {
    const activeTool = this.body?.pendingDispatcherCall?.tool;
    const rawTabs = signal?.value;
    if (activeTool === 'get_tabs' && rawTabs) {
      const compact = JSON.stringify(rawTabs).slice(0, 900);
      const signature = `nav_tabs:${this.body?.pendingDispatcherCall?.callId ?? compact.length}`;
      if (signature !== this.body?.lastToolResultSignature) {
        this.updateDisposition({
          pendingDispatcherCall: null,
          ...this.buildToolOutcomeDispositionPatch({
            signature,
            domain: 'navigate',
            tool: 'get_tabs',
            success: true,
            headerLabel: 'PESTAÑAS CONSULTADAS (get_tabs)',
            summaryText: compact,
            appendContent: `[RESULTADO DE PESTAÑAS (get_tabs)]: ${compact}`,
            clearAwaitingNav: true,
          }),
        });
      }
    }
  }

  @onStorageChanged<unknown>('navigation.history')
  private handleNavigationHistoryResult(signal: Signal<unknown>): void {
    const activeTool = this.body?.pendingDispatcherCall?.tool;
    const rawHistory = signal?.value;
    if (activeTool === 'get_history' && rawHistory) {
      const compact = JSON.stringify(rawHistory).slice(0, 900);
      const signature = `nav_hist:${this.body?.pendingDispatcherCall?.callId ?? compact.length}`;
      if (signature !== this.body?.lastToolResultSignature) {
        this.updateDisposition({
          pendingDispatcherCall: null,
          ...this.buildToolOutcomeDispositionPatch({
            signature,
            domain: 'navigate',
            tool: 'get_history',
            success: true,
            headerLabel: 'HISTORIAL CONSULTADO (get_history)',
            summaryText: compact,
            appendContent: `[RESULTADO DE HISTORIAL (get_history)]: ${compact}`,
            clearAwaitingNav: true,
          }),
        });
      }
    }
  }

  @onStorageChanged<Record<string, unknown>>('user-data.result')
  private handleUserDataResult(signal: Signal<Record<string, unknown>>): void {
    const payload = signal?.value;
    if (payload && typeof payload === 'object') {
      const operation = String(
        payload.operation ?? payload.tool ?? payload.action ?? 'user_data',
      ).trim();
      const signature = `${operation}|${String(payload.callId ?? payload.timestamp ?? '')}`;
      const currentWorkflowState = this.body?.workflowStateMachine?.current ?? 'speak';
      const isBackgroundStoreTool =
        (operation === 'save_requirements' || operation === 'save_user_data') &&
        currentWorkflowState !== 'analize';

      if (
        !isBackgroundStoreTool &&
        signature !== this.body?.lastUserDataResultSignature
      ) {
        const rawSummary =
          payload.summaryText ??
          payload.summary ??
          payload.result ??
          payload.data ??
          payload;
        const formatted =
          typeof rawSummary === 'string'
            ? rawSummary
            : JSON.stringify(rawSummary);
        const compact = formatted.slice(0, 1200);
        const domain = currentWorkflowState === 'analize' ? 'analyze' : 'interact';

        console.log(`[OffscreenAssistant] 📊 Resultado UserData (${operation}) evaluado por Assistant.`);
        this.updateDisposition(
          this.buildToolOutcomeDispositionPatch({
            signature,
            isUserDataSignature: true,
            domain,
            tool: operation,
            success: true,
            headerLabel: `RESULTADO DE DATOS / RAG (${operation})`,
            summaryText: compact,
            appendContent: `[RESULTADO DE DATOS / RAG (${operation})]: ${compact}`,
          }),
        );
      }
    }
  }

  @onStorageChanged<{ operation?: string; message?: string }>('user-data.error')
  private handleUserDataError(
    signal: Signal<{ operation?: string; message?: string }>,
  ): void {
    const err = signal?.value;
    const op = String(err?.operation ?? 'user-data').trim();
    const msg = String(err?.message ?? '').trim();
    const signature = `ud_err:${op}|${msg}`;

    if (msg && signature !== this.body?.lastToolResultSignature) {
      console.warn(`[OffscreenAssistant] ⚠️ Error en UserData (${op}): ${msg}`);
      this.updateDisposition(
        this.buildToolOutcomeDispositionPatch({
          signature,
          domain: 'analyze',
          tool: op,
          success: false,
          headerLabel: `ERROR DE DATOS (${op})`,
          summaryText: msg,
          appendContent: `[ERROR DE DATOS (${op})]: ${msg}`,
        }),
      );
    }
  }

  private collectSessionUserText(): string {
    const dialogs =
      this.body?.assistantSession?.dialogs ?? this.body?.conversationTurns ?? [];
    const parts: string[] = [];
    for (const entry of dialogs) {
      if (entry?.role === 'user' && entry.text?.trim()) {
        parts.push(entry.text.trim());
      }
    }
    const latest = this.resolveLatestUserUtterance();
    if (latest) {
      parts.push(latest);
    }
    return parts.join(' ').toLowerCase();
  }

  private hasExplicitRentIntentInSession(sessionUserText?: string): boolean {
    const text = sessionUserText ?? this.collectSessionUserText();
    return /\b(alquil\w*|arrend\w*|rentar?|renting|rent|lease|mensual(?:es)?|al\s+mes)\b/i.test(
      text,
    );
  }

  private hasExplicitFloorIntentInSession(sessionUserText?: string): boolean {
    const text = sessionUserText ?? this.collectSessionUserText();
    return /\b(planta|altura|entresuelo|floor|piso\s+alto)\b|\b(?:primer[oa]?|segund[oa]|tercer[oa]|cuart[oa]|quint[oa]|sext[oa]|s[ée]ptim[oa]|octav[oa])\s+piso\b|\b(?:en\s+(?:un|una|el|la)\s+|a\s+partir\s+de\s+(?:un\s+)?|desde\s+(?:un\s+)?)(?:primer[oa]?|segund[oa]|tercer[oa]|cuart[oa]|quint[oa]|sext[oa]|s[ée]ptim[oa]|octav[oa]|noven[oa]|d[ée]cim[oa])\b|\d+\s*[ºª]\b/i.test(
      text,
    );
  }

  private resolveNonNegatedMaxPrice(
    rawMaxPrice: number,
    latestUtteranceLower: string,
    prevMaxPrice?: unknown,
  ): number | undefined {
    let resolved: number | undefined = rawMaxPrice;
    const isNegatedMillion =
      rawMaxPrice >= 1000000 &&
      (/\b(?:no|ni|tampoco|nunca)\b[^.?!]{0,25}\b(?:un|1)\s*mill[oó]n\b/i.test(
        latestUtteranceLower,
      ) ||
        /\b(?:no|ni)\b[^.?!]{0,20}\b1[.,]?000[.,]?000\b/i.test(latestUtteranceLower));

    if (isNegatedMillion) {
      const thousandMatch = latestUtteranceLower.match(
        /(?:^|[^a-záéíóúñ])(\d{2,3})\s*mil\b/i,
      );
      const parsedAlt = thousandMatch ? Number(thousandMatch[1]) * 1000 : 0;
      if (parsedAlt > 0 && parsedAlt < rawMaxPrice) {
        resolved = parsedAlt;
      } else if (
        typeof prevMaxPrice === 'number' &&
        prevMaxPrice > 0 &&
        prevMaxPrice < rawMaxPrice
      ) {
        resolved = prevMaxPrice;
      } else {
        resolved = undefined;
      }
    }

    return resolved;
  }

  private extractDealBreakersFromText(text: string): string[] {
    const extracted: string[] = [];
    const seenNormalized = new Set<string>();
    const exclusionRegex =
      /\b(?:evitar|evitando|descartar|descartando|excluyendo|excluir|no\s+quiero|nada\s+de)\s+([^,.;!?]+?)(?=\s*(?:,|\.|;|\bpero\b|\baunque\b|\bporque\b|\bsino\b|\bsalvo\b|\by\s+(?:busca\w*|centr\w*|abre\w*|mira\w*|quiero|prefiero)\b|$))/gi;

    for (const match of text.matchAll(exclusionRegex)) {
      const rawClause = (match[1] ?? '').trim();
      const stripped = rawClause
        .replace(/^(?:(?:eh+|em+|este+|bueno|pues|en|a|de|del|la|el|los|las|unas?|unos?)\s+)+/gi, '')
        .replace(
          /^(?:(?:la\s+)?zona\s+de(?:l)?|(?:el\s+)?barrio\s+de(?:l)?|zonas?\s+de(?:l)?|barrios?\s+de(?:l)?|pisos?\s+|viviendas?\s+)/i,
          '',
        )
        .replace(/^(?:(?:eh+|em+|este+|bueno|pues|la|el|los|las)\s+)+/gi, '')
        .trim();
      const normalized = stripped.toLowerCase();
      const isActionOrVague =
        !normalized ||
        normalized.length < 2 ||
        stripped.length > 60 ||
        /^(?:eso|esto|aquello|nada|algo|zonas?|barrios?)$/i.test(normalized) ||
        /^(?:buscar|abrir|entrar|ver|ir|hacer|decir|saber)\b/i.test(normalized);
      if (!isActionOrVague && !seenNormalized.has(normalized)) {
        seenNormalized.add(normalized);
        extracted.push(`evitar ${stripped}`);
      }
    }

    return extracted;
  }

  private reconcileRequirementsCoherence(
    record: Record<string, unknown>,
    prevRecord?: Record<string, unknown>,
  ): Record<string, unknown> {
    const reconciled: Record<string, unknown> = { ...record };
    const sessionUserText = this.collectSessionUserText();
    const latestUtteranceLower = this.resolveLatestUserUtterance().toLowerCase();

    if (typeof reconciled.maxPrice === 'number') {
      const resolvedMax = this.resolveNonNegatedMaxPrice(
        reconciled.maxPrice,
        latestUtteranceLower,
        prevRecord?.maxPrice,
      );
      if (resolvedMax === undefined) {
        delete reconciled.maxPrice;
      } else {
        reconciled.maxPrice = resolvedMax;
      }
    }

    const explicitResale = /\b(segunda\s+mano|reventa|a\s+reformar|para\s+reformar)\b/i.test(
      sessionUserText,
    );
    const explicitNewBuild =
      /\b(obra\s+nueva|a\s+estrenar|promoci[oó]n(?:\s+nueva)?|sobre\s+plano|en\s+construcci[oó]n)\b/i.test(
        sessionUserText,
      );
    if (
      reconciled.operation === 'new_build' ||
      (explicitNewBuild && !explicitResale && (Object.keys(reconciled).length > 0 || !prevRecord?.buildingType))
    ) {
      reconciled.buildingType = 'new_build';
    }

    const explicitRent = this.hasExplicitRentIntentInSession(sessionUserText);
    const maxP = typeof reconciled.maxPrice === 'number' ? reconciled.maxPrice : 0;
    const minP = typeof reconciled.minPrice === 'number' ? reconciled.minPrice : 0;
    const explicitBuy = /\b(compr\w*|venta|hipotec\w*|adquir\w*)\b/i.test(sessionUserText);
    if (reconciled.operation === 'rent' && !explicitRent) {
      if (maxP >= 50000 || minP >= 50000 || explicitBuy || reconciled.buildingType === 'new_build') {
        reconciled.operation = 'buy';
      } else if (!prevRecord?.operation) {
        delete reconciled.operation;
      }
    } else if (
      !reconciled.operation &&
      !explicitRent &&
      reconciled.buildingType === 'new_build' &&
      !prevRecord?.operation
    ) {
      reconciled.operation = 'buy';
    }

    const normalizeDealCore = (item: string): string =>
      item
        .trim()
        .toLowerCase()
        .replace(/^(?:evitar|evitando|descartar|sin|no|menos)\s+/i, '');
    const prevDealBreakers = Array.isArray(prevRecord?.dealBreakers)
      ? prevRecord.dealBreakers.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      : [];
    const incomingDealBreakers = Array.isArray(reconciled.dealBreakers)
      ? reconciled.dealBreakers.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      : [];
    const extractedDealBreakers = this.extractDealBreakersFromText(sessionUserText);
    const hasNewExtracted = extractedDealBreakers.some((candidate) => {
      const core = normalizeDealCore(candidate);
      return !prevDealBreakers.some((existing) => {
        const existingCore = normalizeDealCore(existing);
        return existingCore.includes(core) || core.includes(existingCore);
      });
    });

    if (Array.isArray(reconciled.dealBreakers) || hasNewExtracted) {
      const mergedDeals: string[] = [];
      for (const candidate of [...prevDealBreakers, ...incomingDealBreakers, ...extractedDealBreakers]) {
        const trimmed = candidate.trim();
        const core = normalizeDealCore(trimmed);
        if (!trimmed || !core) continue;
        const alreadyCovered = mergedDeals.some((existing) => {
          const existingCore = normalizeDealCore(existing);
          return existingCore.includes(core) || core.includes(existingCore);
        });
        if (!alreadyCovered) {
          mergedDeals.push(trimmed);
        }
      }
      if (mergedDeals.length > 0) {
        reconciled.dealBreakers = mergedDeals;
      }
    }

    if (typeof reconciled.minPrice === 'number' && typeof reconciled.maxPrice === 'number') {
      if (reconciled.minPrice > reconciled.maxPrice) {
        delete reconciled.minPrice;
      } else if (reconciled.minPrice === reconciled.maxPrice) {
        const hasExplicitExactOrRange = /\b(m[ií]nim[oa]|desde|al\s+menos|entre|exact\w*)\b/i.test(
          sessionUserText,
        );
        if (!hasExplicitExactOrRange) {
          delete reconciled.minPrice;
        }
      }
    }

    if (
      typeof reconciled.minFloor === 'number' &&
      reconciled.minFloor > 0 &&
      !this.hasExplicitFloorIntentInSession(sessionUserText)
    ) {
      delete reconciled.minFloor;
    }

    if (Array.isArray(reconciled.zones)) {
      const normalizeZoneText = (value: string): string =>
        value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      const normalizedSession = normalizeZoneText(sessionUserText);
      const prevZones = Array.isArray(prevRecord?.zones)
        ? prevRecord.zones
            .filter((z): z is string => typeof z === 'string' && z.trim().length > 0)
            .map((z) => normalizeZoneText(z))
        : [];
      const groundedZones = reconciled.zones.filter((zone): zone is string => {
        if (typeof zone !== 'string' || !zone.trim()) return false;
        const normZone = normalizeZoneText(zone);
        if (prevZones.includes(normZone)) return true;
        return (
          normalizedSession.includes(normZone) ||
          normZone
            .split(/\s+/)
            .some((token) => token.length >= 4 && normalizedSession.includes(token))
        );
      });
      if (groundedZones.length > 0) {
        reconciled.zones = groundedZones;
      } else {
        delete reconciled.zones;
      }
    }

    return reconciled;
  }

  private normalizeRequirementTerm(key: string, term: string): string {
    const trimmed = term.trim();
    const lower = trimmed.toLowerCase();
    const langPrefix = (this.body?.listenLanguage ?? 'es').split('-')[0].toLowerCase();
    const utteranceLower = this.resolveLatestUserUtterance().toLowerCase();
    let normalized = trimmed;
    if (langPrefix === 'es') {
      if (
        lower === 'parcel' ||
        (lower === 'parcela' &&
          (key === 'propertyTypes' || key === 'mustHave') &&
          utteranceLower.includes('garaje'))
      ) {
        normalized = '';
      } else {
        normalized = ASSISTANT_REQUIREMENT_TERM_NORMALIZATION_ES[lower] ?? trimmed;
      }
    }
    return normalized;
  }

  private compactRequirementsRecord(record: Record<string, unknown>): Record<string, unknown> {
    const compacted: Record<string, unknown> = {};
    const positiveOnlyNumericKeys = new Set([
      'minPrice',
      'maxPrice',
      'minRooms',
      'minBathrooms',
      'minAreaM2',
      'minFloor',
      'maxRenovationBudget',
    ]);
    const localizedListKeys = new Set([
      'propertyTypes',
      'mustHave',
      'dealBreakers',
      'commonAmenities',
    ]);

    for (const [key, value] of Object.entries(record)) {
      if (value !== null && value !== undefined) {
        if (Array.isArray(value)) {
          const seen = new Set<string>();
          const cleaned: unknown[] = [];
          for (const item of value) {
            if (item !== null && item !== undefined) {
              if (typeof item === 'string') {
                const candidate = localizedListKeys.has(key)
                  ? this.normalizeRequirementTerm(key, item)
                  : item.trim();
                const normalized = candidate.toLowerCase();
                if (
                  candidate.length > 0 &&
                  !(key === 'zones' && normalized === 'alrededores') &&
                  !seen.has(normalized)
                ) {
                  seen.add(normalized);
                  cleaned.push(candidate);
                }
              } else {
                cleaned.push(item);
              }
            }
          }
          if (cleaned.length > 0) {
            compacted[key] = cleaned;
          }
        } else if (typeof value === 'string') {
          const trimmedVal =
            key === 'orientation' ? this.normalizeRequirementTerm(key, value) : value.trim();
          if (trimmedVal.length > 0) {
            compacted[key] = trimmedVal;
          }
        } else if (typeof value === 'number') {
          if (!positiveOnlyNumericKeys.has(key) || value > 0) {
            compacted[key] = value;
          }
        } else if (typeof value === 'object') {
          const nested = this.compactRequirementsRecord(value as Record<string, unknown>);
          if (Object.keys(nested).length > 0) {
            compacted[key] = nested;
          }
        } else {
          compacted[key] = value;
        }
      }
    }
    if (compacted.operation === 'new_build' && compacted.buildingType === 'resale') {
      compacted.buildingType = 'new_build';
    }
    return compacted;
  }

  private resolveNavigationStatus(url: string): 'idle' | 'onsearch' | 'onpage' {
    let status: 'idle' | 'onsearch' | 'onpage' = 'idle';
    if (url) {
      status = this.isSearchEngineUrl(url) ? 'onsearch' : 'onpage';
    }
    return status;
  }

  private resolveWorkflowWebMcpTools(
    stateName: WorkflowStateName,
    machine?: WorkflowStateMachine,
  ): DispatcherToolDescriptor[] {
    const lang =
      (this.body?.listenLanguage ?? 'es').split('-')[0].toLowerCase() === 'en'
        ? 'en'
        : 'es';
    const activeStates =
      machine?.states ?? this.body?.workflowStateMachine?.states ?? DEFAULT_WORKFLOW_STATES;
    const allowedToolNames =
      activeStates[stateName]?.tools ?? DEFAULT_WORKFLOW_STATES[stateName]?.tools ?? [];

    const registry = new Map<string, DispatcherToolDescriptor>();
    const sources: Array<{
      targetEvent: string;
      tools: ReadonlyArray<{
        readonly name: string;
        readonly description: string;
        readonly inputSchema: Readonly<Record<string, unknown>>;
        readonly annotations?: DispatcherToolDescriptor['annotations'];
      }>;
    }> = [
      { targetEvent: 'navigation.call', tools: DEFAULT_NAVIGATION_TOOLS[lang] },
      { targetEvent: 'page-interaction.call', tools: DEFAULT_PAGE_INTERACTION_TOOLS[lang] },
      { targetEvent: 'user-data.call', tools: DEFAULT_USER_DATA_TOOLS[lang] },
    ];

    for (const source of sources) {
      for (const tool of source.tools) {
        if (!registry.has(tool.name)) {
          const rawProperties =
            tool.inputSchema.properties && typeof tool.inputSchema.properties === 'object'
              ? (tool.inputSchema.properties as Record<string, unknown>)
              : {};
          const mutableProperties: Record<string, Record<string, unknown>> = {};
          for (const [propKey, propSchema] of Object.entries(rawProperties)) {
            if (propSchema && typeof propSchema === 'object') {
              mutableProperties[propKey] = {
                ...(propSchema as Record<string, unknown>),
              };
            }
          }
          const rawRequired = tool.inputSchema.required;
          registry.set(tool.name, {
            name: tool.name,
            description: tool.description,
            inputSchema: {
              type: 'object',
              properties: mutableProperties,
              ...(Array.isArray(rawRequired)
                ? { required: rawRequired.filter((item): item is string => typeof item === 'string') }
                : {}),
            },
            ...(tool.annotations ? { annotations: { ...tool.annotations } } : {}),
            targetEvent: source.targetEvent,
          });
        }
      }
    }

    const resolved: DispatcherToolDescriptor[] = [];
    const seen = new Set<string>();
    for (const toolName of allowedToolNames) {
      const descriptor = registry.get(toolName);
      if (descriptor && !seen.has(toolName)) {
        seen.add(toolName);
        resolved.push(descriptor);
      }
    }

    return resolved;
  }

  private resolveVisibleNavigationLinks(): Array<{ text?: string; url: string }> {
    const rawLinks =
      this.body?.pageActionCatalog?.links ?? this.body?.lastDomChanged?.links ?? [];
    const seen = new Set<string>();
    const portalLinks: Array<{ text?: string; url: string }> = [];
    const generalLinks: Array<{ text?: string; url: string }> = [];
    const socialLinks: Array<{ text?: string; url: string }> = [];
    const portalHostRegex =
      /(?:^|\.)(?:idealista|fotocasa|pisos|yaencontre|habitaclia|tucasa|indomio|kyero|milanuncios)\./i;
    const socialHostRegex =
      /(?:^|\.)(?:youtube|youtu\.be|instagram|tiktok|facebook|fb|twitter|x)\./i;
    const blockedGoogleRegex =
      /https?:\/\/(?:www\.)?(?:accounts|support|policies|maps)\.google\.|google\.[^/]+\/search/i;

    for (const link of rawLinks) {
      const href = typeof link?.href === 'string' ? link.href.trim() : '';
      if (!href || !/^https?:\/\//i.test(href) || blockedGoogleRegex.test(href) || seen.has(href)) {
        continue;
      }
      seen.add(href);
      const text = typeof link.text === 'string' ? link.text.trim().slice(0, 80) : '';
      const entry = { ...(text ? { text } : {}), url: href };
      let host = '';
      try {
        host = new URL(href).hostname.toLowerCase();
      } catch {
        host = '';
      }
      if (portalHostRegex.test(host)) {
        portalLinks.push(entry);
      } else if (socialHostRegex.test(host)) {
        socialLinks.push(entry);
      } else {
        generalLinks.push(entry);
      }
      if (portalLinks.length + generalLinks.length >= 16) {
        break;
      }
    }
    return [...portalLinks, ...generalLinks, ...socialLinks].slice(0, 8);
  }

  private buildActionsDispatchPayload(
    stateName: WorkflowStateName,
    intent: AssistantNavigationIntent,
    machine?: WorkflowStateMachine,
  ): {
    dispatch: { signal: string; payload: Record<string, unknown> };
    turnContext: NonNullable<AssistantBody['pendingDispatchTurnContext']>;
  } | null {
    let result: {
      dispatch: { signal: string; payload: Record<string, unknown> };
      turnContext: NonNullable<AssistantBody['pendingDispatchTurnContext']>;
    } | null = null;
    const navUrl = this.body?.navigationUrl ?? this.body?.lastNavigationChanged?.url ?? '';
    const navigationStatus = this.resolveNavigationStatus(navUrl);
    const userText = intent.purpose;
    const trimmedUser = userText.trim();
    const isShortAffirmation =
      Boolean(intent.assistantOffer) &&
      trimmedUser.split(/\s+/).length <= 3 &&
      /^(s[ií]|vale|ok|perfecto|adelante|dale|hazlo|venga|claro|bueno)\b/i.test(trimmedUser);
    const goal = isShortAffirmation
      ? (intent.assistantOffer ?? intent.purpose)
      : this.body?.assistantSession?.goal?.trim() || intent.purpose;
    const intentContext = intent.context;
    const requirements = intent.requirements ?? this.body?.latestRequirements;
    const tools = this.resolveWorkflowWebMcpTools(stateName, machine);
    const instruction = DEFAULT_WORKFLOW_DISPATCH_INSTRUCTIONS[stateName] ?? '';

    const needsFreshSearch = this.isFreshSearchRequired(requirements);
    const onpageChoice = this.body?.pendingOnpageSearchChoice;

    if (stateName !== 'speak' && tools.length > 0) {
      const visibleLinks =
        stateName === 'navigate' && !needsFreshSearch
          ? this.resolveVisibleNavigationLinks()
          : undefined;
      const openTabs =
        stateName === 'navigate'
          ? (this.body?.navigationSession?.openTabs ?? []).map((tab) => ({
              id: tab.tabId,
              title: tab.title,
              url: tab.url,
            }))
          : undefined;
      const dom = stateName === 'interaction' ? this.body?.lastDomChanged : undefined;
      const catalog = stateName === 'interaction' ? this.body?.pageActionCatalog : undefined;

      const contextSnapshot: Record<string, unknown> = {
        ...(intentContext ? { intentContext } : {}),
        ...(requirements && Object.keys(requirements).length > 0 ? { requirements } : {}),
        ...(stateName === 'navigate'
          ? {
              navigationStatus,
              ...(needsFreshSearch ? { needsFreshSearch: true } : {}),
              ...(onpageChoice === 'new_tab' || onpageChoice === 'replace'
                ? { searchTabMode: onpageChoice }
                : {}),
              ...(navUrl ? { currentUrl: navUrl } : {}),
              ...(openTabs && openTabs.length > 0 ? { openTabs } : {}),
              ...(visibleLinks && visibleLinks.length > 0 ? { visibleLinks } : {}),
            }
          : {}),
        ...(stateName === 'interaction'
          ? {
              url: navUrl || dom?.url || '',
              ...(dom?.title ? { title: dom.title } : {}),
              ...(catalog?.clickable?.length ? { clickable: catalog.clickable.slice(0, 12) } : {}),
              ...(catalog?.fillable?.length ? { fillable: catalog.fillable.slice(0, 8) } : {}),
              ...(catalog?.filters?.length ? { filters: catalog.filters.slice(0, 8) } : {}),
            }
          : {}),
      };

      result = {
        dispatch: {
          signal: DispatcherSignalType.DISPATCH,
          payload: {
            language: this.body?.listenLanguage ?? 'es',
            workflowState: stateName,
            ...(instruction ? { instruction } : {}),
            userText,
            goal,
            context: contextSnapshot,
            tools,
          },
        },
        turnContext: {
          userText,
          goal,
          ...(intentContext ? { context: intentContext } : {}),
          ...(requirements && Object.keys(requirements).length > 0 ? { requirements } : {}),
          navigationStatus,
          ...(needsFreshSearch ? { needsFreshSearch: true } : {}),
          ...(visibleLinks && visibleLinks.length > 0 ? { visibleLinks } : {}),
        },
      };
    }

    return result;
  }

  private handleWorkflowState(signal: Signal<{ machine?: WorkflowStateMachine }>): void {
    const machine = signal?.value?.machine;
    if (machine) {
      this.updateDisposition({
        workflowStateMachine: machine,
        assistantSession: this.resolveUpdatedAssistantSession({
          status: machine.current,
          workflow: machine,
        }),
      });
    }
  }

  private handleWorkflowTransitioned(signal: Signal<{ machine?: WorkflowStateMachine }>): void {
    const machine = signal?.value?.machine;
    const pendingIntent = this.body?.pendingTransitionIntent;
    if (machine) {
      const actionBundle = pendingIntent
        ? this.buildActionsDispatchPayload(machine.current, pendingIntent, machine)
        : null;
      const isNavOrInteract =
        machine.current === 'navigate' || machine.current === 'interaction';
      if (actionBundle) {
        console.log(
          `[OffscreenAssistant] ⚡ Transición a "${machine.current}" confirmada. Delegando a ${actionBundle.dispatch.signal}.`,
        );
      }
      this.updateDisposition({
        workflowStateMachine: machine,
        assistantSession: this.resolveUpdatedAssistantSession({
          status: machine.current,
          workflow: machine,
        }),
        pendingTransitionIntent: null,
        ...(actionBundle
          ? {
            pendingActionDispatch: actionBundle.dispatch,
            pendingDispatchTurnContext: actionBundle.turnContext,
            actionDispatchEventId: (this.body?.actionDispatchEventId ?? 0) + 1,
            ...(isNavOrInteract
              ? {
                awaitingNavigationResult: true,
                awaitingNavigationSince: Date.now(),
              }
              : {}),
          }
          : {}),
      });
    }
  }

  @onDispositionChanged<number>('actionDispatchEventId')
  private onActionDispatchEventIdChanged(eventId?: number): void {
    const dispatch = this.body?.pendingActionDispatch;
    if (eventId && dispatch) {
      this.pulse(dispatch.signal, dispatch.payload);
    }
  }

  @onDispositionChanged<number>('storeDispatchEventId')
  private onStoreDispatchEventIdChanged(eventId?: number): void {
    const storeDispatch = this.body?.pendingStoreDispatch;
    if (eventId && storeDispatch) {
      this.pulse(CommunicationSignalType.SET, {
        event: storeDispatch.event,
        value: storeDispatch.value,
      });
    }
  }

  private handleDispatcherDispatched(signal: Signal<DispatcherDispatchedResult>): void {
    const dispatched = signal?.value;
    if (dispatched?.targetEvent && dispatched?.tool) {
      const recentlyCancelled = Boolean(
        this.body?.lastCancelledNavigationAt &&
          Date.now() - this.body.lastCancelledNavigationAt < 10000,
      );
      if (recentlyCancelled && dispatched.targetEvent === 'navigation.call') {
        console.log(
          `[OffscreenAssistant] 🛑 Despacho "${dispatched.tool}" descartado tras cancelación reciente del usuario.`,
        );
        this.updateDisposition({
          pendingDispatchTurnContext: null,
          awaitingNavigationResult: false,
          awaitingNavigationStartedUrl: undefined,
        });
      } else {
        const pageLoadingTools = new Set([
          'search',
          'navigate',
          'open_tab',
          'back',
          'forward',
          'reload',
          'click_element',
        ]);
        const startsPageLoad = pageLoadingTools.has(dispatched.tool);
        const turnContext = this.body?.pendingDispatchTurnContext ?? undefined;
        const onpageChoice = this.body?.pendingOnpageSearchChoice;
        const effectiveArgs =
          dispatched.tool === 'search' && onpageChoice === 'new_tab'
            ? { ...dispatched.args, newTab: true }
            : dispatched.tool === 'search' && onpageChoice === 'replace'
              ? { ...dispatched.args, newTab: false }
              : dispatched.args;
        const shouldRecordSearchSignature =
          dispatched.tool === 'search' ||
          (onpageChoice === 'filter' && dispatched.targetEvent === 'page-interaction.call');
        const nextSearchSignature = shouldRecordSearchSignature
          ? this.computeRequirementsSearchSignature(this.body?.latestRequirements)
          : undefined;
        this.updateDisposition({
          pendingDispatchTurnContext: null,
          ...(shouldRecordSearchSignature
            ? {
                lastExecutedSearchSignature:
                  nextSearchSignature ?? this.body?.lastExecutedSearchSignature ?? null,
                pendingOnpageSearchChoice: null,
                pendingOnpageSearchDecision: false,
              }
            : {}),
          pendingDispatcherCall: {
            targetEvent: dispatched.targetEvent,
            name: dispatched.name,
            tool: dispatched.tool,
            args: effectiveArgs,
            arguments: effectiveArgs,
            supported: dispatched.supported,
            callId: dispatched.callId,
            ...(turnContext ? { turnContext } : {}),
          },
          dispatcherCallEventId: (this.body?.dispatcherCallEventId ?? 0) + 1,
          ...(startsPageLoad
            ? {
                awaitingNavigationResult: true,
                awaitingNavigationSince: Date.now(),
                awaitingNavigationStartedUrl:
                  this.body?.navigationUrl ?? this.body?.lastNavigationChanged?.url,
              }
            : {
                awaitingNavigationResult: false,
                awaitingNavigationStartedUrl: undefined,
              }),
        });
      }
    }
  }

  private handleDispatcherError(signal: Signal<{ operation?: string; message?: string }>): void {
    const err = signal?.value;
    if (err?.message) {
      console.warn(
        `[OffscreenAssistant] ⚠️ Error en Dispatcher (${err.operation ?? 'unknown'}):`,
        err.message,
      );
      this.updateDisposition({
        pendingDispatchTurnContext: null,
        awaitingNavigationResult: false,
        awaitingNavigationStartedUrl: undefined,
      });
    }
  }

  @onDispositionChanged<number>('navigationCancelEventId')
  private onNavigationCancelEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingNavigationCancelPayload;
    if (eventId && payload) {
      console.log('[OffscreenAssistant] 🛑 Enviando cancel_navigation hacia Navigation UCA...');
      this.pulse(CommunicationSignalType.SET, {
        event: 'navigation.call',
        value: payload,
      });
    }
  }

  @onDispositionChanged<number>('dispatcherCallEventId')
  private onDispatcherCallEventIdChanged(eventId?: number): void {
    const call = this.body?.pendingDispatcherCall;
    if (eventId && call) {
      this.pulse(CommunicationSignalType.SET, {
        event: call.targetEvent,
        value: {
          name: call.name,
          tool: call.tool,
          args: call.args,
          arguments: call.arguments,
          supported: call.supported,
          callId: call.callId,
          ...(call.turnContext ? { turnContext: call.turnContext } : {}),
        },
      });
    }
  }

  private handleWorkflowTurnReady(signal: Signal<WorkflowTurnReadyResult>): void {
    const result = signal?.value;
    if (result?.prompt) {
      const waitInfo = this.isWaitingForNavigationLoad();
      const useWaitPrompt = Boolean(this.body?.isPendingNavigationTurn && waitInfo.waiting);
      const resolvedPrompt = useWaitPrompt
        ? this.buildPendingNavigationWaitPrompt(result.userText ?? '', waitInfo)
        : result.prompt;
      const preservedGoal = this.resolveSessionGoalCandidate(
        this.body?.assistantSession?.goal,
        result.userText ?? '',
      );
      this.updateDisposition({
        workflowStateMachine: result.machine,
        assistantSession: this.resolveUpdatedAssistantSession({
          status: result.machine.current,
          workflow: result.machine,
          ...(preservedGoal ? { goal: preservedGoal } : {}),
        }),
        status: 'thinking',
        interrupted: false,
        isFeedbackTurn: false,
        isTurnIntentPending: true,
        turnOriginWorkflowState: result.machine.current,
        pendingPlannedState: result.plannedState ?? null,
        thoughtPrompt: resolvedPrompt,
        thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
      });
    }
  }

  private handleWorkflowError(signal: Signal<{ operation?: string; message?: string }>): void {
    const err = signal?.value;
    if (err?.message) {
      console.warn(`[OffscreenAssistant] ⚠️ Error en Workflow (${err.operation ?? 'unknown'}):`, err.message);
    }
  }

  @onDispositionChanged<number>('domInspectEventId')
  private onDomInspectEventIdChanged(eventId?: number): void {
    const req = this.body?.pendingDomRequestPayload;
    if (eventId && req) {
      console.log(`[OffscreenAssistant] 🔍 Solicitando inspección DOM bajo demanda (tab=${req.tabId ?? 'active'}, url=${req.url})...`);
      this.pulse(CommunicationSignalType.SET, {
        event: 'page-interaction.call',
        value: {
          callId: req.requestId,
          name: 'inspect_page',
          tool: 'inspect_page',
          args: { ...(typeof req.tabId === 'number' ? { tabId: req.tabId } : {}) },
          arguments: { ...(typeof req.tabId === 'number' ? { tabId: req.tabId } : {}) },
          supported: true,
        },
      });
    }
  }

  @onDispositionChanged<number>('workflowConfigureEventId')
  private onWorkflowConfigureEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingWorkflowConfigurePayload;
    if (eventId && payload) {
      this.pulse(WorkflowSignalType.CONFIGURE, payload);
    }
  }

  @onDispositionChanged<number>('workflowTransitionEventId')
  private onWorkflowTransitionEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingWorkflowTransitionPayload;
    if (eventId && payload) {
      this.pulse(WorkflowSignalType.TRANSITION, payload);
    }
  }

  @onDispositionChanged<number>('workflowSyncEventId')
  private onWorkflowSyncEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingWorkflowSyncPayload;
    if (eventId && payload) {
      this.pulse(WorkflowSignalType.SYNC_NAVIGATION, payload);
    }
  }

  @onDispositionChanged<number>('workflowPrepareTurnEventId')
  private onWorkflowPrepareTurnEventIdChanged(eventId?: number): void {
    const payload = this.body?.pendingWorkflowPrepareTurnPayload;
    if (eventId && payload) {
      this.pulse(WorkflowSignalType.PREPARE_TURN, payload);
    }
  }
}

export default OffscreenAssistantUca;
