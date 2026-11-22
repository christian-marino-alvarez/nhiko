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
  DEFAULT_WORKFLOW_STATES,
  DEFAULT_WORKFLOW_BODY,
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
        current: 'analize',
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

  private handleTransition(signal: Signal): void {
    const parsed = workflowTransitionPayloadSchema.safeParse(signal.value);
    if (parsed.success) {
      const prev = this.resolveCurrentMachine();
      const activeName: WorkflowStateName = parsed.data.activeName ?? prev.current;
      const effectiveNavStatus =
        parsed.data.navigationStatus ?? this.body?.lastNavigationStatus ?? 'idle';
      let effectiveNextState: WorkflowStateName = parsed.data.nextState;

      if (effectiveNextState === 'interaction' && effectiveNavStatus !== 'onpage') {
        effectiveNextState =
          activeName === 'navigate' || activeName === 'analize' ? 'navigate' : 'speak';
        console.warn(
          `[OffscreenWorkflow] 🛡️ Transición bloqueada hacia "interaction" con navigationStatus="${effectiveNavStatus}". Manteniendo "${effectiveNextState}".`,
        );
      }

      const effectiveTransition: WorkflowStateName | null =
        effectiveNextState !== activeName ? effectiveNextState : null;
      const updated: WorkflowStateMachine = {
        current: effectiveNextState,
        states: {
          ...prev.states,
          [activeName]: {
            ...prev.states[activeName],
            status: parsed.data.status ?? prev.states[activeName].status,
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
      const compactSession = {
        sessionId: data.sessionId,
        goal: data.userText,
        navigationStatus: data.navigationStatus,
        status: machine.current,
        timestamp: data.timestamp,
      };
      const compactState = formatCompactWorkflowState(machine);
      const prompt = [
        `[SESIÓN DE ASISTENTE]: ${JSON.stringify(compactSession)}`,
        `[MAQUINA DE ESTADOS]: ${JSON.stringify(compactState)}`,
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
