import {
  Capability,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  AssistantSignalType,
  DataType,
  DEFAULT_STEPS,
  SetupSignalType,
  SignalType,
  STEPPER_CONTAINER_ID,
  STEPPER_STYLE_ID,
} from '../constants.mts';
import {
  renderPayloadSchema,
  renderedResultSchema,
  updatePayloadSchema,
  updatedResultSchema,
  removePayloadSchema,
  removedResultSchema,
  stepperBodySchema,
} from '../schema.mts';
import type {
  RenderPayload,
  RenderedResult,
  StepDefinition,
  StepState,
  StepperBody,
  UpdatePayload,
  UpdatedResult,
} from '../types.mts';

const SPINNER_SVG = `<svg style="animation: md3-step-spin 1s linear infinite; width: 14px; height: 14px;" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="rgba(200, 155, 94, 0.3)" stroke-width="3"></circle><path d="M12 2a10 10 0 0 1 10 10" stroke="#C89B5E" stroke-width="3" stroke-linecap="round"></path></svg>`;

export class Stepper extends Capability<StepperBody> {
  public static readonly __ID__ = __ID__;

  public static override disposition: Disposition<StepperBody> = {
    reactTo: [
      SignalType.RENDER,
      SignalType.UPDATE,
      SignalType.REMOVE,
      AssistantSignalType.DOWNLOAD,
      AssistantSignalType.READY,
      SetupSignalType.REQUEST_MIC,
      SetupSignalType.MIC_GRANTED,
    ],
    aim: {
      description: AIM,
      body: {
        containerId: undefined,
        activeStep: 1,
        steps: [...DEFAULT_STEPS],
        isMounted: false,
      },
    },
    inputs: [
      {
        signal: SignalType.RENDER,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description: 'Renderizar el componente Stepper conforme a Material Design 3',
        handler: Stepper.prototype.handleRender,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description: 'Actualizar el estado o paso activo del Stepper',
        handler: Stepper.prototype.handleUpdate,
      },
      {
        signal: SignalType.REMOVE,
        type: DataType.REMOVE_PAYLOAD,
        schema: removePayloadSchema,
        description: 'Eliminar el Stepper del DOM',
        handler: Stepper.prototype.handleRemove,
      },
      {
        signal: AssistantSignalType.DOWNLOAD,
        type: DataType.BODY,
        description: 'Reaccionar al inicio de descarga del modelo para activar spinner en paso 1',
        handler: Stepper.prototype.handleAssistantDownload,
      },
      {
        signal: AssistantSignalType.READY,
        type: DataType.BODY,
        description: 'Reaccionar a modelo listo para completar paso 1 y activar paso 2',
        handler: Stepper.prototype.handleAssistantReady,
      },
      {
        signal: SetupSignalType.REQUEST_MIC,
        type: DataType.BODY,
        description: 'Reaccionar a solicitud de micrófono para activar spinner en paso 2',
        handler: Stepper.prototype.handleRequestMic,
      },
      {
        signal: SetupSignalType.MIC_GRANTED,
        type: DataType.BODY,
        description: 'Reaccionar a concesión de micrófono para completar paso 2 y activar paso 3',
        handler: Stepper.prototype.handleMicGranted,
      },
    ],
    outputs: [
      {
        signal: SignalType.RENDERED,
        type: DataType.RENDERED_RESULT,
        schema: renderedResultSchema,
        description: 'Confirmación de Stepper renderizado en el DOM',
      },
      {
        signal: SignalType.UPDATED,
        type: DataType.UPDATED_RESULT,
        schema: updatedResultSchema,
        description: 'Confirmación de Stepper actualizado en el DOM',
      },
      {
        signal: SignalType.REMOVED,
        type: DataType.REMOVED_RESULT,
        schema: removedResultSchema,
        description: 'Confirmación de Stepper eliminado del DOM',
      },
    ],
  };

  public constructor() {
    super(__ID__);
  }

  public handleRender(signal: Signal): void {
    const payload = signal.value as RenderPayload;
    const containerId = payload?.containerId;
    const afterElementId = payload?.afterElementId;
    const activeStep = payload?.activeStep ?? this.body?.activeStep ?? 1;
    const steps = payload?.steps ?? this.body?.steps ?? [...DEFAULT_STEPS];

    this.ensureStylesMounted();
    this.mountDom(containerId, afterElementId, steps, activeStep);

    this.updateDisposition({
      containerId,
      activeStep,
      steps,
      isMounted: true,
    });

    const result: RenderedResult = {
      containerId,
      activeStep,
    };
    this.pulse(SignalType.RENDERED, result);
  }

  public handleUpdate(signal: Signal): void {
    const payload = signal.value as UpdatePayload;
    const currentSteps = this.body?.steps ?? [...DEFAULT_STEPS];
    let nextActive = payload?.activeStep ?? this.body?.activeStep ?? 1;

    let nextSteps = payload?.steps ? [...payload.steps] : [...currentSteps];

    if (payload?.stepId && payload?.state) {
      nextSteps = nextSteps.map((step) =>
        step.id === payload.stepId ? { ...step, state: payload.state } : step
      );
    } else if (payload?.activeStep !== undefined) {
      nextActive = payload.activeStep;
      nextSteps = nextSteps.map((step) => {
        if (step.index < nextActive) {
          return { ...step, state: 'completed' as StepState };
        }
        if (step.index === nextActive) {
          return { ...step, state: (payload?.state ?? 'active') as StepState };
        }
        return { ...step, state: 'pending' as StepState };
      });
    }

    this.renderStepStatesInDom(nextSteps);

    this.updateDisposition({
      activeStep: nextActive,
      steps: nextSteps,
    });

    const result: UpdatedResult = {
      activeStep: nextActive,
      steps: nextSteps,
    };
    this.pulse(SignalType.UPDATED, result);
  }

  public handleRemove(_signal: Signal): void {
    const containerId = this.body?.containerId ?? '';
    if (typeof document !== 'undefined') {
      const el = document.getElementById(STEPPER_CONTAINER_ID);
      el?.remove();
    }
    this.updateDisposition({
      isMounted: false,
    });
    this.pulse(SignalType.REMOVED, { containerId });
  }

  public handleAssistantDownload(_signal: Signal): void {
    this.setStepState(1, 'loading');
    this.pulse(SignalType.UPDATED, {
      activeStep: 1,
      steps: this.body?.steps ?? [],
    });
  }

  public handleAssistantReady(_signal: Signal): void {
    this.setStepTransition(1, 'completed', 2, 'active');
    this.pulse(SignalType.UPDATED, {
      activeStep: 2,
      steps: this.body?.steps ?? [],
    });
  }

  public handleRequestMic(_signal: Signal): void {
    this.setStepState(2, 'loading');
    this.pulse(SignalType.UPDATED, {
      activeStep: 2,
      steps: this.body?.steps ?? [],
    });
  }

  public handleMicGranted(_signal: Signal): void {
    this.setStepTransition(2, 'completed', 3, 'active');
    this.pulse(SignalType.UPDATED, {
      activeStep: 3,
      steps: this.body?.steps ?? [],
    });
  }

  private setStepState(stepIndex: number, state: StepState): void {
    const currentSteps = this.body?.steps ?? [...DEFAULT_STEPS];
    const nextSteps = currentSteps.map((s) => (s.index === stepIndex ? { ...s, state } : s));
    this.renderStepStatesInDom(nextSteps);
    this.updateDisposition({
      steps: nextSteps,
      activeStep: stepIndex,
    });
  }

  private setStepTransition(
    completedIndex: number,
    completedState: StepState,
    activeIndex: number,
    activeState: StepState
  ): void {
    const currentSteps = this.body?.steps ?? [...DEFAULT_STEPS];
    const nextSteps = currentSteps.map((s) => {
      if (s.index === completedIndex) {
        return { ...s, state: completedState };
      }
      if (s.index === activeIndex) {
        return { ...s, state: activeState };
      }
      return s;
    });
    this.renderStepStatesInDom(nextSteps);
    this.updateDisposition({
      steps: nextSteps,
      activeStep: activeIndex,
    });
  }

  private ensureStylesMounted(): void {
    if (typeof document === 'undefined') return;
    if (document.getElementById(STEPPER_STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = STEPPER_STYLE_ID;
    style.textContent = `
      @keyframes md3-step-spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
      .md3-stepper {
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin: 14px 0 18px 0;
        padding: 0 8px;
        box-sizing: border-box;
        user-select: none;
      }
      .md3-step-item {
        display: flex;
        flex-direction: column;
        align-items: center;
        position: relative;
        z-index: 2;
        min-width: 60px;
      }
      .md3-step-circle {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        font-weight: 700;
        font-family: inherit;
        transition: all 0.3s cubic-bezier(0.2, 0, 0, 1);
        box-sizing: border-box;
      }
      .md3-step-label {
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.1px;
        margin-top: 6px;
        transition: color 0.3s cubic-bezier(0.2, 0, 0, 1);
        text-align: center;
      }
      .md3-step-line {
        flex: 1;
        height: 2px;
        margin: 0 4px 18px 4px;
        border-radius: 1px;
        transition: background 0.3s cubic-bezier(0.2, 0, 0, 1);
      }
      .md3-step-circle.active {
        background: #14213D;
        color: #FAF8F5;
        border: 2px solid #C89B5E;
        box-shadow: 0 0 0 3px rgba(200, 155, 94, 0.25), 0 2px 6px rgba(20, 33, 61, 0.25);
      }
      .md3-step-label.active {
        color: #14213D;
        font-weight: 700;
      }
      .md3-step-circle.loading {
        background: #14213D;
        color: #C89B5E;
        border: 2px solid #C89B5E;
        box-shadow: 0 0 0 3px rgba(200, 155, 94, 0.2);
      }
      .md3-step-label.loading {
        color: #14213D;
        font-weight: 700;
      }
      .md3-step-circle.completed {
        background: #14213D;
        color: #C89B5E;
        border: 2px solid #14213D;
        box-shadow: 0 1px 3px rgba(20, 33, 61, 0.15);
      }
      .md3-step-label.completed {
        color: #14213D;
        font-weight: 600;
      }
      .md3-step-circle.pending {
        background: rgba(20, 33, 61, 0.04);
        color: rgba(20, 33, 61, 0.4);
        border: 1px solid rgba(20, 33, 61, 0.15);
        box-shadow: none;
      }
      .md3-step-label.pending {
        color: rgba(20, 33, 61, 0.4);
      }
      .md3-step-line.completed {
        background: #C89B5E;
      }
      .md3-step-line.pending {
        background: rgba(20, 33, 61, 0.12);
      }
    `;
    document.head.appendChild(style);
  }

  private mountDom(
    containerId?: string,
    afterElementId?: string,
    steps: StepDefinition[] = [...DEFAULT_STEPS],
    activeStep: number = 1
  ): void {
    if (typeof document === 'undefined') return;
    const parent = containerId ? document.getElementById(containerId) : document.body;
    if (!parent) return;

    let container = document.getElementById(STEPPER_CONTAINER_ID);
    if (!container) {
      container = document.createElement('div');
      container.id = STEPPER_CONTAINER_ID;
      container.className = 'md3-stepper';

      let html = '';
      steps.forEach((step, idx) => {
        html += `
          <div class="md3-step-item" id="md3-step-item-${step.index}">
            <div class="md3-step-circle" id="md3-step-circle-${step.index}">${step.index}</div>
            <span class="md3-step-label" id="md3-step-label-${step.index}">${step.label}</span>
          </div>
        `;
        if (idx < steps.length - 1) {
          html += `<div class="md3-step-line" id="md3-step-line-${step.index}"></div>`;
        }
      });
      container.innerHTML = html;

      const afterEl = afterElementId ? document.getElementById(afterElementId) : null;
      if (afterEl && afterEl.nextSibling) {
        parent.insertBefore(container, afterEl.nextSibling);
      } else {
        parent.appendChild(container);
      }
    }

    const resolvedSteps = steps.map((s) => {
      if (s.state) return s;
      if (s.index < activeStep) return { ...s, state: 'completed' as StepState };
      if (s.index === activeStep) return { ...s, state: 'active' as StepState };
      return { ...s, state: 'pending' as StepState };
    });

    this.renderStepStatesInDom(resolvedSteps);
  }

  private renderStepStatesInDom(steps: StepDefinition[]): void {
    if (typeof document === 'undefined') return;

    steps.forEach((step) => {
      const state = step.state ?? 'pending';
      const circle = document.getElementById(`md3-step-circle-${step.index}`);
      const label = document.getElementById(`md3-step-label-${step.index}`);
      const line = document.getElementById(`md3-step-line-${step.index}`);

      if (circle) {
        circle.className = `md3-step-circle ${state}`;
        if (state === 'completed') {
          circle.textContent = '✓';
        } else if (state === 'loading') {
          circle.innerHTML = SPINNER_SVG;
        } else {
          circle.textContent = String(step.index);
        }
      }

      if (label) {
        label.className = `md3-step-label ${state}`;
      }

      if (line) {
        line.className = `md3-step-line ${state === 'completed' ? 'completed' : 'pending'}`;
      }
    });
  }
}
