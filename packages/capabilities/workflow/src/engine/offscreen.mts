import {
  Capability,
  type Signal,
  type Disposition,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  SignalType,
  DataType,
  WORKFLOW_STATE_NAMES,
  WORKFLOW_STATE_STATUSES,
  DEFAULT_WORKFLOW_STATES,
  DEFAULT_WORKFLOW_BODY,
  EXPLICIT_EXTERNAL_NAVIGATE_KEYWORDS,
  EXPLICIT_ANALIZE_INTENT_KEYWORDS,
  ACTIONABLE_HOUSING_TURN_KEYWORDS,
  WORKFLOW_KNOWN_PORTAL_BRANDS,
  WORKFLOW_CONVERSATIONAL_QUESTION_PREFIXES,
  WORKFLOW_ACTION_CONFIRMATION_WORDS,
  WORKFLOW_PLANNED_ACTION_DIRECTIVE_TEMPLATE,
  WORKFLOW_ONPAGE_SEARCH_CHOICE_DIRECTIVE,
} from '../constants.mjs';
import {
  workflowConfigurePayloadSchema,
  workflowTransitionPayloadSchema,
  workflowSyncNavigationPayloadSchema,
  workflowPrepareTurnPayloadSchema,
  workflowBodySchema,
  formatCompactWorkflowState,
} from '../schema.mjs';
import type {
  WorkflowBody,
  WorkflowConfigurePayload,
  WorkflowTransitionPayload,
  WorkflowSyncNavigationPayload,
  WorkflowPrepareTurnPayload,
  WorkflowStateMachine,
  WorkflowStateName,
  WorkflowStateStatus,
} from '../types.mjs';

/**
 * Capability OffscreenWorkflow (`@nhiko/capability-workflow/engine/offscreen`).
 * Custodia la máquina de estados del workflow (`analize | speak | navigate | interaction`),
 * valida transiciones y sincroniza el estado operativo con la navegación activa.
 */
export class OffscreenWorkflow extends Capability<WorkflowBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM = AIM;

  static override disposition: Disposition<WorkflowBody> = {
    aim: {
      description: AIM,
      body: { ...DEFAULT_WORKFLOW_BODY },
    },
    reactTo: [
      SignalType.CONFIGURE,
      SignalType.TRANSITION,
      SignalType.SYNC_NAVIGATION,
      SignalType.PREPARE_TURN,
      SignalType.RESET,
    ],
    inputs: [
      {
        signal: SignalType.CONFIGURE,
        type: DataType.CONFIGURE_PAYLOAD,
        schema: workflowConfigurePayloadSchema,
        description: 'Hidratar o reconfigurar el estado completo de la máquina de estados',
        handler: OffscreenWorkflow.prototype.handleConfigure,
      },
      {
        signal: SignalType.TRANSITION,
        type: DataType.TRANSITION_PAYLOAD,
        schema: workflowTransitionPayloadSchema,
        description: 'Aplicar transición validada de un turno sobre la máquina de estados',
        handler: OffscreenWorkflow.prototype.handleTransition,
      },
      {
        signal: SignalType.SYNC_NAVIGATION,
        type: DataType.SYNC_NAVIGATION_PAYLOAD,
        schema: workflowSyncNavigationPayloadSchema,
        description: 'Sincronizar el estado de workflow con la URL y carga de navegación activa',
        handler: OffscreenWorkflow.prototype.handleSyncNavigation,
      },
      {
        signal: SignalType.PREPARE_TURN,
        type: DataType.PREPARE_TURN_PAYLOAD,
        schema: workflowPrepareTurnPayloadSchema,
        description: 'Evaluar el estado actual y construir el prompt completo de inferencia para el turno',
        handler: OffscreenWorkflow.prototype.handlePrepareTurn,
      },
      {
        signal: SignalType.RESET,
        type: DataType.BODY,
        description: 'Reiniciar la máquina de estados a sus valores por defecto',
        handler: OffscreenWorkflow.prototype.handleReset,
      },
    ],
    outputs: [
      {
        signal: SignalType.STATE,
        type: DataType.STATE_RESULT,
        description: 'Emite el snapshot actualizado de la máquina de estados',
      },
      {
        signal: SignalType.TRANSITIONED,
        type: DataType.STATE_RESULT,
        description: 'Confirma una transición explícita completada en la máquina de estados',
      },
      {
        signal: SignalType.TURN_READY,
        type: DataType.TURN_READY_RESULT,
        description: 'Devuelve el prompt de inferencia enriquecido con [SESIÓN DE ASISTENTE] y [MAQUINA DE ESTADOS]',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        description: 'Notifica errores de validación o transición de la máquina de estados',
      },
    ],
  };

  public constructor(id: string = OffscreenWorkflow.__ID__) {
    super(id);
  }

  private resolveCurrentMachine(): WorkflowStateMachine {
    return (
      this.body?.machine ?? {
        current: 'speak',
        states: DEFAULT_WORKFLOW_STATES,
      }
    );
  }

  private handleConfigure(signal: Signal): void {
    const parsed = workflowConfigurePayloadSchema.safeParse(signal.value);
    if (parsed.success) {
      this.updateDisposition({
        machine: parsed.data.machine,
        stateEventId: (this.body?.stateEventId ?? 0) + 1,
      });
    } else {
      this.updateDisposition({
        lastError: {
          operation: 'configure',
          message: parsed.error.message,
        },
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    }
  }

  private normalizeText(raw: string): string {
    return raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  private matchesNormalizedKeyword(utterance: string, keywords: readonly string[]): boolean {
    const normalizedText = this.normalizeText(utterance);
    return (
      normalizedText.length > 0 &&
      keywords.some((kw) => normalizedText.includes(this.normalizeText(kw)))
    );
  }

  private hasExplicitAnalyzeIntent(utterance: string): boolean {
    return this.matchesNormalizedKeyword(utterance, EXPLICIT_ANALIZE_INTENT_KEYWORDS);
  }

  private hasActionableHousingIntent(utterance: string): boolean {
    return this.matchesNormalizedKeyword(utterance, ACTIONABLE_HOUSING_TURN_KEYWORDS);
  }

  private hasExplicitExternalNavigationIntent(utterance: string, currentUrl: string): boolean {
    const normalizedText = utterance.toLowerCase();
    let currentHost = '';
    try {
      currentHost = currentUrl
        ? new URL(currentUrl).hostname.replace(/^www\./i, '').toLowerCase()
        : '';
    } catch {
      currentHost = '';
    }
    const matchesKeyword = this.matchesNormalizedKeyword(
      utterance,
      EXPLICIT_EXTERNAL_NAVIGATE_KEYWORDS,
    );
    const matchesOtherPortal = WORKFLOW_KNOWN_PORTAL_BRANDS.some((brand) => {
      const cleanBrand = brand.replace(/\.(?:com|es)$/i, '');
      return (
        normalizedText.includes(brand) && (!currentHost || !currentHost.includes(cleanBrand))
      );
    });
    return matchesKeyword || matchesOtherPortal || /https?:\/\//i.test(utterance);
  }

  private isPureConversationalQuestion(utterance: string): boolean {
    const norm = this.normalizeText(utterance);
    const startsWithQuestionPrefix =
      WORKFLOW_CONVERSATIONAL_QUESTION_PREFIXES.some((prefix) =>
        norm.startsWith(this.normalizeText(prefix)),
      ) ||
      /^(?:que|como|cuando|cuanto|cuantos|cuantas|cual|cuales|es mejor|merece la pena|tiene sentido|conviene)\b/.test(
        norm,
      );
    const hasQuestionMark = utterance.includes('?');
    const hasExplicitExecutionVerb =
      /\b(busca\w*|busco|quiero|queremos|necesito|mira\w*|abre\w*|entra\w*|filtra\w*|muestra\w*|ensena\w*|baja|sube|scroll|ordena\w*|centra\w*)\b/.test(
        norm,
      );
    return (startsWithQuestionPrefix || hasQuestionMark) && !hasExplicitExecutionVerb;
  }

  private isShortActionConfirmation(
    utterance: string,
    hasAssistantOffer?: boolean,
    navigationStatus?: 'idle' | 'onsearch' | 'onpage',
  ): boolean {
    const norm = this.normalizeText(utterance);
    const words = norm.split(/\s+/).filter(Boolean);
    const firstWord = (words[0] ?? '').replace(/[^\p{L}\p{N}]/gu, '');
    return Boolean(
      words.length >= 1 &&
        words.length <= 4 &&
        (hasAssistantOffer || navigationStatus === 'onsearch' || navigationStatus === 'onpage') &&
        WORKFLOW_ACTION_CONFIRMATION_WORDS.some((w) => this.normalizeText(w) === firstWord),
    );
  }

  private resolveDeterministicTurnTarget(params: {
    navigationStatus: 'idle' | 'onsearch' | 'onpage';
    userText: string;
    currentUrl?: string;
    hasAssistantOffer?: boolean;
    needsFreshSearch?: boolean;
    pendingOnpageSearchDecision?: boolean;
    onpageSearchChoice?: 'new_tab' | 'replace' | 'filter' | null;
  }): WorkflowStateName | undefined {
    const {
      navigationStatus,
      userText,
      currentUrl,
      hasAssistantOffer,
      needsFreshSearch,
      pendingOnpageSearchDecision,
      onpageSearchChoice,
    } = params;
    let resolved: WorkflowStateName | undefined;

    if (pendingOnpageSearchDecision && onpageSearchChoice) {
      resolved = onpageSearchChoice === 'filter' ? 'interaction' : 'navigate';
    } else if (needsFreshSearch) {
      resolved = navigationStatus === 'onpage' ? 'speak' : 'navigate';
    } else if (userText.trim()) {
      if (this.hasExplicitAnalyzeIntent(userText)) {
        resolved = 'analize';
      } else if (this.hasExplicitExternalNavigationIntent(userText, currentUrl ?? '')) {
        resolved = 'navigate';
      } else if (
        !this.isPureConversationalQuestion(userText) &&
        (this.hasActionableHousingIntent(userText) ||
          this.isShortActionConfirmation(userText, hasAssistantOffer, navigationStatus))
      ) {
        resolved = navigationStatus === 'onpage' ? 'interaction' : 'navigate';
      }
    }

    return resolved;
  }

  private resolveValidatedTransition(
    prev: WorkflowStateMachine,
    data: WorkflowTransitionPayload,
    effectiveNavStatus: 'idle' | 'onsearch' | 'onpage',
  ): {
    activeName: WorkflowStateName;
    effectiveNextState: WorkflowStateName;
    effectiveStatus: WorkflowStateStatus;
  } {
    const validStates = new Set<string>(WORKFLOW_STATE_NAMES);
    const validStatuses = new Set<string>(WORKFLOW_STATE_STATUSES);
    const operationalStates = new Set<WorkflowStateName>(['analize', 'navigate', 'interaction']);
    const activeName: WorkflowStateName = data.activeName ?? prev.current;
    const requestedStatus: WorkflowStateStatus =
      data.status && validStatuses.has(data.status)
        ? data.status
        : data.incomingState?.status && validStatuses.has(data.incomingState.status)
          ? (data.incomingState.status as WorkflowStateStatus)
          : prev.states[activeName].status;

    let effectiveNextState: WorkflowStateName = data.nextState ?? activeName;
    let effectiveStatus: WorkflowStateStatus = requestedStatus;

    if (data.toolOutcome) {
      effectiveStatus = data.toolOutcome.success ? 'done' : 'ready';
      if (data.toolOutcome.domain === 'analyze') {
        effectiveNextState = 'speak';
      } else if (data.toolOutcome.domain === 'navigate') {
        effectiveNextState = effectiveNavStatus === 'onpage' ? 'interaction' : 'speak';
      } else {
        effectiveNextState = effectiveNavStatus === 'onpage' ? 'interaction' : 'speak';
      }
    } else if (data.incomingState || data.userText !== undefined || data.fallbackWorkflowState) {
      const originState: WorkflowStateName = data.originState ?? activeName;
      const utterance = data.userText ?? '';
      const currentUrl = data.currentUrl ?? '';
      const deterministicTarget = this.resolveDeterministicTurnTarget({
        navigationStatus: effectiveNavStatus,
        userText: utterance,
        currentUrl,
        hasAssistantOffer: data.hasAssistantOffer,
        needsFreshSearch: data.needsFreshSearch,
        pendingOnpageSearchDecision: data.pendingOnpageSearchDecision,
        onpageSearchChoice: data.onpageSearchChoice,
      });

      const rawName =
        data.incomingState?.name && validStates.has(data.incomingState.name)
          ? (data.incomingState.name as WorkflowStateName)
          : undefined;
      const rawTransition =
        data.incomingState?.transition && validStates.has(data.incomingState.transition)
          ? (data.incomingState.transition as WorkflowStateName)
          : null;
      const isInvertedOperationalReturn =
        Boolean(rawName) &&
        operationalStates.has(rawName as WorkflowStateName) &&
        rawName !== originState &&
        (!rawTransition || (rawTransition === 'speak' && originState === 'speak'));

      let candidate: WorkflowStateName = activeName;
      if (isInvertedOperationalReturn && rawName) {
        candidate = rawName;
      } else if (data.incomingState) {
        const hasAvail =
          typeof data.incomingState.transitionAvailable === 'boolean'
            ? data.incomingState.transitionAvailable
            : Boolean(rawTransition && rawTransition !== (rawName ?? activeName));
        candidate =
          hasAvail && rawTransition && rawTransition !== (rawName ?? activeName)
            ? rawTransition
            : (rawName ?? activeName);
      } else if (data.fallbackWorkflowState) {
        candidate = data.fallbackWorkflowState;
      } else if (data.nextState) {
        candidate = data.nextState;
      }

      const hasExplicitCancel = /\b(cancel\w*|anul\w*|par\w*|deten\w*|dej\w*)\b/i.test(utterance);
      const isExplicitlyBlocked = data.incomingState?.status === 'blocked' && hasExplicitCancel;

      if (isExplicitlyBlocked) {
        effectiveNextState = 'speak';
        effectiveStatus = 'blocked';
      } else if (data.pendingOnpageSearchDecision && data.onpageSearchChoice) {
        effectiveNextState = data.onpageSearchChoice === 'filter' ? 'interaction' : 'navigate';
      } else if (data.needsFreshSearch) {
        effectiveNextState = effectiveNavStatus === 'onpage' ? 'speak' : 'navigate';
      } else if (deterministicTarget === 'analize') {
        effectiveNextState = 'analize';
      } else if (candidate === 'analize' && !this.hasExplicitAnalyzeIntent(utterance)) {
        effectiveNextState =
          deterministicTarget ?? (effectiveNavStatus === 'onpage' ? 'interaction' : 'speak');
        console.log(
          `[OffscreenWorkflow] 🛡️ Bloqueado salto falso a "analize" (${originState} -> analize) con navigationStatus="${effectiveNavStatus}". Redirigiendo deterministamente a "${effectiveNextState}".`,
        );
      } else if (deterministicTarget === 'interaction' || deterministicTarget === 'navigate') {
        effectiveNextState = deterministicTarget;
      } else if (
        effectiveNavStatus === 'onpage' &&
        candidate === 'navigate' &&
        !this.hasExplicitExternalNavigationIntent(utterance, currentUrl)
      ) {
        effectiveNextState = 'interaction';
      } else if (candidate === 'interaction' && effectiveNavStatus !== 'onpage') {
        effectiveNextState =
          activeName === 'navigate' || activeName === 'analize' ? 'navigate' : 'speak';
        console.warn(
          `[OffscreenWorkflow] 🛡️ Transición bloqueada hacia "interaction" con navigationStatus="${effectiveNavStatus}". Manteniendo "${effectiveNextState}".`,
        );
      } else {
        effectiveNextState = candidate;
      }
    } else if (effectiveNextState === 'interaction' && effectiveNavStatus !== 'onpage') {
      effectiveNextState =
        activeName === 'navigate' || activeName === 'analize' ? 'navigate' : 'speak';
      console.warn(
        `[OffscreenWorkflow] 🛡️ Transición bloqueada hacia "interaction" con navigationStatus="${effectiveNavStatus}". Manteniendo "${effectiveNextState}".`,
      );
    }

    return { activeName, effectiveNextState, effectiveStatus };
  }

  private handleTransition(signal: Signal): void {
    const parsed = workflowTransitionPayloadSchema.safeParse(signal.value);
    if (parsed.success) {
      const prev = this.resolveCurrentMachine();
      const effectiveNavStatus =
        parsed.data.navigationStatus ?? this.body?.lastNavigationStatus ?? 'idle';
      const { activeName, effectiveNextState, effectiveStatus } = this.resolveValidatedTransition(
        prev,
        parsed.data,
        effectiveNavStatus,
      );

      const effectiveTransition: WorkflowStateName | null =
        effectiveNextState !== activeName ? effectiveNextState : null;
      const updated: WorkflowStateMachine = {
        current: effectiveNextState,
        states: {
          ...prev.states,
          [activeName]: {
            ...prev.states[activeName],
            status: effectiveStatus,
            transition: effectiveTransition,
          },
        },
      };
      this.updateDisposition({
        machine: updated,
        ...(parsed.data.navigationStatus ? { lastNavigationStatus: parsed.data.navigationStatus } : {}),
        stateEventId: (this.body?.stateEventId ?? 0) + 1,
        transitionEventId: (this.body?.transitionEventId ?? 0) + 1,
      });
    } else {
      this.updateDisposition({
        lastError: {
          operation: 'transition',
          message: parsed.error.message,
        },
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    }
  }

  private handleSyncNavigation(signal: Signal): void {
    const payload = (signal.value ?? {}) as WorkflowSyncNavigationPayload;
    const prev = this.resolveCurrentMachine();
    const url = payload.url ?? '';
    const isWeb = Boolean(url && (url.startsWith('http://') || url.startsWith('https://')));
    const isSerp =
      isWeb &&
      (Boolean(payload.isSearchEngine) ||
        /https?:\/\/(?:www\.)?(?:google\.|bing\.|duckduckgo\.|search\.yahoo\.)/i.test(url));
    const isPortal = isWeb && !isSerp;
    const markDone = Boolean(payload.markNavigateDone);

    const nextCurrent: WorkflowStateName =
      markDone && isPortal && (prev.current === 'navigate' || prev.current === 'analize')
        ? 'interaction'
        : markDone && isSerp && prev.current === 'analize'
          ? 'navigate'
          : !isWeb && prev.current === 'interaction'
            ? 'speak'
            : prev.current;

    const updated: WorkflowStateMachine = {
      current: nextCurrent,
      states: {
        ...prev.states,
        analize: { ...prev.states.analize, status: 'ready' },
        speak: { ...prev.states.speak, status: 'ready' },
        navigate: {
          ...prev.states.navigate,
          status: markDone && isPortal ? 'done' : 'ready',
        },
        interaction: {
          ...prev.states.interaction,
          status: isPortal ? 'ready' : 'pending',
        },
      },
    };

    const lastNavigationStatus: 'idle' | 'onsearch' | 'onpage' = !isWeb
      ? 'idle'
      : isSerp
        ? 'onsearch'
        : 'onpage';

    this.updateDisposition({
      machine: updated,
      lastNavigationStatus,
      stateEventId: (this.body?.stateEventId ?? 0) + 1,
    });
  }

  private handlePrepareTurn(signal: Signal): void {
    const parsed = workflowPrepareTurnPayloadSchema.safeParse(signal.value);
    if (parsed.success) {
      const data = parsed.data;
      const prev = this.resolveCurrentMachine();
      const machine: WorkflowStateMachine = data.statusOverride
        ? { ...prev, current: data.statusOverride }
        : prev;
      const plannedState = this.resolveDeterministicTurnTarget({
        navigationStatus: data.navigationStatus,
        userText: data.userText,
        currentUrl: data.currentUrl,
        hasAssistantOffer: data.hasAssistantOffer,
        needsFreshSearch: data.needsFreshSearch,
        pendingOnpageSearchDecision: data.pendingOnpageSearchDecision,
        onpageSearchChoice: data.onpageSearchChoice,
      });
      const isActionTurn = Boolean(plannedState && plannedState !== 'speak');
      const compactSession = {
        sessionId: data.sessionId,
        goal: data.goal?.trim() || data.userText,
        ...(data.requirements && Object.keys(data.requirements).length > 0
          ? { requirements: data.requirements }
          : {}),
        navigationStatus: data.navigationStatus,
        status: machine.current,
        ...(plannedState ? { plannedState } : {}),
        timestamp: data.timestamp,
      };
      const compactState = formatCompactWorkflowState(machine);
      const isOnpageSearchPrompt = Boolean(
        data.needsFreshSearch && data.navigationStatus === 'onpage' && !data.pendingOnpageSearchDecision,
      );
      const plannedDirective = isOnpageSearchPrompt
        ? WORKFLOW_ONPAGE_SEARCH_CHOICE_DIRECTIVE
        : isActionTurn && plannedState
          ? WORKFLOW_PLANNED_ACTION_DIRECTIVE_TEMPLATE.replaceAll(
              '{targetState}',
              plannedState,
            ).replaceAll('{currentState}', machine.current)
          : '';
      const prompt = [
        `[SESIÓN DE ASISTENTE]: ${JSON.stringify(compactSession)}`,
        `[MAQUINA DE ESTADOS]: ${JSON.stringify(compactState)}`,
        ...(plannedDirective ? [plannedDirective] : []),
        ...(data.tabsSummary ? [data.tabsSummary] : []),
        ...(data.activePageSummary ? [data.activePageSummary] : []),
        '',
        data.userText,
      ].join('\n');

      this.updateDisposition({
        machine,
        lastNavigationStatus: data.navigationStatus,
        pendingTurnPrompt: prompt,
        pendingTurnUserText: data.userText,
        pendingTurnPlannedState: plannedState,
        pendingTurnIsAction: isActionTurn,
        turnEventId: (this.body?.turnEventId ?? 0) + 1,
      });
    } else {
      this.updateDisposition({
        lastError: {
          operation: 'prepare-turn',
          message: parsed.error.message,
        },
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    }
  }

  private handleReset(_signal: Signal): void {
    this.updateDisposition({
      ...DEFAULT_WORKFLOW_BODY,
      stateEventId: (this.body?.stateEventId ?? 0) + 1,
    });
  }

  @onDispositionChanged<number>('stateEventId')
  private onStateEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.machine) {
      this.pulse(SignalType.STATE, { machine: this.body.machine });
    }
  }

  @onDispositionChanged<number>('transitionEventId')
  private onTransitionEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.machine) {
      this.pulse(SignalType.TRANSITIONED, { machine: this.body.machine });
    }
  }

  @onDispositionChanged<number>('turnEventId')
  private onTurnEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingTurnPrompt && this.body?.machine) {
      this.pulse(SignalType.TURN_READY, {
        prompt: this.body.pendingTurnPrompt,
        userText: this.body.pendingTurnUserText ?? '',
        machine: this.body.machine,
        ...(this.body.pendingTurnPlannedState
          ? { plannedState: this.body.pendingTurnPlannedState }
          : {}),
        ...(typeof this.body.pendingTurnIsAction === 'boolean'
          ? { isActionTurn: this.body.pendingTurnIsAction }
          : {}),
      });
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastError) {
      this.pulse(SignalType.ERROR, this.body.lastError);
    }
  }
}

export default OffscreenWorkflow;
