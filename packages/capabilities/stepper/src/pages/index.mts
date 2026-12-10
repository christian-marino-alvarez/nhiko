import {
  Capability,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  DataType,
  DEFAULT_STEPS,
  MATERIAL_ICONS,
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
  RemovedResult,
  RenderPayload,
  RenderedResult,
  StepDefinition,
  StepState,
  StepperBody,
  UpdatePayload,
  UpdatedResult,
} from '../types.mts';

const SPINNER_SVG = `<svg style="animation: md3-step-spin 1s linear infinite; width: 14px; height: 14px;" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="rgba(200, 155, 94, 0.3)" stroke-width="3"></circle><path d="M12 2a10 10 0 0 1 10 10" stroke="#C89B5E" stroke-width="3" stroke-linecap="round"></path></svg>`;
const STEPPER_TIMESTAMPS = new WeakMap<Stepper, number>();

export class Stepper extends Capability<StepperBody> {
  public static readonly __ID__ = __ID__;

  public static override disposition: Disposition<StepperBody> = {
    reactTo: [
      SignalType.RENDER,
      SignalType.UPDATE,
      SignalType.REMOVE,
    ],
    aim: {
      description: AIM,
      body: {
        containerId: undefined,
        activeStep: 1,
        steps: [...DEFAULT_STEPS],
        isMounted: false,
        pendingRendered: null,
        pendingUpdated: null,
        pendingRemoved: null,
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

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onDenervated(): void {
    STEPPER_TIMESTAMPS.delete(this);
  }

  public handleRender(signal: Signal): void {
    const payload = signal.value as RenderPayload;
    const containerId = payload?.containerId;
    const afterElementId = payload?.afterElementId;
    const activeStep = payload?.activeStep ?? this.body?.activeStep ?? 1;
    const allCompleted = payload?.allCompleted ?? (activeStep > (payload?.steps?.length ?? DEFAULT_STEPS.length));
    const steps = payload?.steps ?? this.body?.steps ?? [...DEFAULT_STEPS];

    this.ensureStylesMounted();
    const resolvedSteps = steps.map((s) => ({
      ...s,
      state: this.resolveStepState(s, activeStep, allCompleted),
    }));
    this.mountDom(containerId, afterElementId, steps, activeStep, allCompleted);

    const cleared = this.buildClearedOutputSlotsPatch();
    const timestamp = this.nextUniqueTimestamp();
    this.updateDisposition({
      ...cleared,
      containerId,
      activeStep,
      steps: resolvedSteps,
      isMounted: true,
      pendingRendered: {
        containerId: containerId ?? '',
        activeStep,
        timestamp,
      },
    });
  }

  public handleUpdate(signal: Signal): void {
    const payload = signal.value as UpdatePayload;
    const currentSteps = this.body?.steps ?? [...DEFAULT_STEPS];
    let nextActive = payload?.activeStep ?? this.body?.activeStep ?? 1;

    let nextSteps = payload?.steps ? [...payload.steps] : [...currentSteps];

    if (payload?.activeStep !== undefined) {
      nextActive = payload.activeStep;
      nextSteps = nextSteps.map((step) => ({
        ...step,
        state: this.resolveStepState(step, nextActive, false),
      }));
    }

    if (payload?.stepId && payload?.state) {
      nextSteps = nextSteps.map((step) =>
        step.id === payload.stepId ? { ...step, state: payload.state } : step
      );
    }

    // Preservar de forma inviolable que cualquier paso previo al paso activo actual permanezca completed
    nextSteps = nextSteps.map((step) =>
      step.index < nextActive ? { ...step, state: 'completed' as StepState } : step
    );

    if (payload?.allCompleted) {
      nextSteps = nextSteps.map((step) => ({ ...step, state: 'completed' as StepState }));
    }

    this.renderStepStatesInDom(nextSteps);

    const cleared = this.buildClearedOutputSlotsPatch();
    const timestamp = this.nextUniqueTimestamp();
    this.updateDisposition({
      ...cleared,
      activeStep: nextActive,
      steps: nextSteps,
      pendingUpdated: {
        activeStep: nextActive,
        steps: nextSteps,
        timestamp,
      },
    });
  }

  public handleRemove(_signal: Signal): void {
    if (typeof document !== 'undefined') {
      const el = document.getElementById(STEPPER_CONTAINER_ID);
      el?.remove();
    }
    const cleared = this.buildClearedOutputSlotsPatch();
    const timestamp = this.nextUniqueTimestamp();
    const containerId = this.body?.containerId ?? '';
    this.updateDisposition({
      ...cleared,
      isMounted: false,
      pendingRemoved: { containerId, timestamp },
    });
  }

  private nextUniqueTimestamp(): number {
    const now = Date.now();
    const prev = STEPPER_TIMESTAMPS.get(this) ?? 0;
    const next = now > prev ? now : prev + 1;
    STEPPER_TIMESTAMPS.set(this, next);
    return next;
  }

  private buildClearedOutputSlotsPatch(): Partial<StepperBody> {
    return {
      pendingRendered: null,
      pendingUpdated: null,
      pendingRemoved: null,
    };
  }

  private resolveStepState(
    step: StepDefinition,
    activeStep: number,
    allCompleted: boolean,
  ): StepState {
    let result: StepState = 'pending';
    if (allCompleted || step.index < activeStep) {
      result = 'completed';
    } else if (step.index === activeStep) {
      result = step.state === 'loading' ? 'loading' : 'active';
    }
    return result;
  }

  private resolveCircleHtml(step: StepDefinition, state: StepState): string {
    let html = String(step.index);
    switch (state) {
      case 'completed':
        html = MATERIAL_ICONS.check;
        break;
      case 'loading':
        html = SPINNER_SVG;
        break;
      default:
        if (step.icon && MATERIAL_ICONS[step.icon]) {
          html = MATERIAL_ICONS[step.icon];
        }
        break;
    }
    return html;
  }

  private ensureStylesMounted(): void {
    if (typeof document !== 'undefined' && !document.getElementById(STEPPER_STYLE_ID)) {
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
        width: 32px;
        height: 32px;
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
      .md3-step-circle svg {
        width: 16px;
        height: 16px;
        display: block;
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
  }

  private createAndInsertStepperElement(
    parent: HTMLElement,
    steps: StepDefinition[],
    afterElementId?: string,
  ): void {
    const container = document.createElement('div');
    container.id = STEPPER_CONTAINER_ID;
    container.className = 'md3-stepper';
    const html = steps
      .map((step, idx) => {
        const item = `
          <div class="md3-step-item" id="md3-step-item-${step.index}">
            <div class="md3-step-circle" id="md3-step-circle-${step.index}">${step.index}</div>
            <span class="md3-step-label" id="md3-step-label-${step.index}">${step.label}</span>
          </div>
        `;
        const line =
          idx < steps.length - 1
            ? `<div class="md3-step-line" id="md3-step-line-${step.index}"></div>`
            : '';
        return `${item}${line}`;
      })
      .join('');
    container.innerHTML = html;

    const afterEl = afterElementId ? document.getElementById(afterElementId) : null;
    if (afterEl && afterEl.nextSibling) {
      parent.insertBefore(container, afterEl.nextSibling);
    } else {
      parent.appendChild(container);
    }
  }

  private mountDom(
    containerId?: string,
    afterElementId?: string,
    steps: StepDefinition[] = [...DEFAULT_STEPS],
    activeStep: number = 1,
    allCompleted: boolean = false
  ): void {
    const parent =
      typeof document !== 'undefined'
        ? containerId
          ? document.getElementById(containerId)
          : document.body
        : null;
    if (parent) {
      this.ensureStepperElementMounted(parent, steps, afterElementId);
      const resolvedSteps = steps.map((s) => ({
        ...s,
        state: (allCompleted || s.index < activeStep
          ? 'completed'
          : s.index === activeStep
            ? s.state === 'loading'
              ? 'loading'
              : 'active'
            : 'pending') as StepState,
      }));
      this.renderStepStatesInDom(resolvedSteps);
    }
  }

  private ensureStepperElementMounted(
    parent: HTMLElement,
    steps: StepDefinition[],
    afterElementId?: string,
  ): void {
    if (!document.getElementById(STEPPER_CONTAINER_ID)) {
      this.createAndInsertStepperElement(parent, steps, afterElementId);
    }
  }

  private renderStepStatesInDom(steps: StepDefinition[]): void {
    if (typeof document !== 'undefined') {
      steps.forEach((step) => {
        const state = step.state ?? 'pending';
        const circle = document.getElementById(`md3-step-circle-${step.index}`);
        const label = document.getElementById(`md3-step-label-${step.index}`);
        const line = document.getElementById(`md3-step-line-${step.index}`);

        if (circle) {
          circle.className = `md3-step-circle ${state}`;
          circle.innerHTML = this.resolveCircleHtml(step, state);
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

  @onDispositionPresent<RenderedResult>('pendingRendered')
  private onStepperMounted(result: RenderedResult): void {
    this.pulse(SignalType.RENDERED, result);
  }

  @onDispositionPresent<UpdatedResult>('pendingUpdated')
  private onStepperUpdated(result: UpdatedResult): void {
    this.pulse(SignalType.UPDATED, result);
  }

  @onDispositionPresent<RemovedResult>('pendingRemoved')
  private onStepperRemoved(result: RemovedResult): void {
    this.pulse(SignalType.REMOVED, result);
  }
}
