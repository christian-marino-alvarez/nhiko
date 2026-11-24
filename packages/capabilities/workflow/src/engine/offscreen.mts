import {
  Capability,
  type Disposition,
  type Signal,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  DataType,
  DEFAULT_WORKFLOW_LANGUAGE,
  SignalType,
} from '../constants.mjs';
import {
  createInitialWorkflowState,
  transitionWorkflowState,
  workflowErrorSchema,
  workflowResetPayloadSchema,
  workflowStateSchema,
} from '../schema.mjs';
import type { WorkflowBody } from '../types.mjs';

export class OffscreenWorkflow extends Capability<WorkflowBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM = AIM;

  static override disposition: Disposition<WorkflowBody> = {
    aim: {
      description: AIM,
      body: {
        state: createInitialWorkflowState({}, DEFAULT_WORKFLOW_LANGUAGE),
        language: DEFAULT_WORKFLOW_LANGUAGE,
        stateEventId: 0,
        lastError: null,
        errorEventId: 0,
      },
    },
    reactTo: [SignalType.CONFIGURE, SignalType.TRANSITION, SignalType.RESET],
    inputs: [
      {
        signal: SignalType.CONFIGURE,
        type: DataType.STATE,
        schema: workflowStateSchema,
        description: 'Configure workflow with a validated WorkflowState snapshot',
        handler: OffscreenWorkflow.prototype.handleConfigure,
      },
      {
        signal: SignalType.TRANSITION,
        type: DataType.STATE,
        schema: workflowStateSchema,
        description: 'Evaluate gates and transition WorkflowState -> WorkflowState',
        handler: OffscreenWorkflow.prototype.handleTransition,
      },
      {
        signal: SignalType.RESET,
        type: DataType.RESET_PAYLOAD,
        schema: workflowResetPayloadSchema,
        description: 'Reset workflow back to initial speech state',
        handler: OffscreenWorkflow.prototype.handleReset,
      },
    ],
    outputs: [
      {
        signal: SignalType.STATE,
        type: DataType.STATE,
        schema: workflowStateSchema,
        description: 'Emits updated WorkflowState after configuration, transition, or reset',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: workflowErrorSchema,
        description: 'Emits workflow schema validation errors',
      },
    ],
  };

  public constructor(id: string = OffscreenWorkflow.__ID__) {
    super(id);
  }

  private handleConfigure(signal: Signal): void {
    const parsed = workflowStateSchema.safeParse(signal?.value);
    if (parsed.success) {
      const normalized = transitionWorkflowState(parsed.data, this.body?.language);
      this.updateDisposition({
        state: normalized,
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
    const parsed = workflowStateSchema.safeParse(signal?.value);
    if (parsed.success) {
      const nextState = transitionWorkflowState(parsed.data, this.body?.language);
      this.updateDisposition({
        state: nextState,
        stateEventId: (this.body?.stateEventId ?? 0) + 1,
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

  private handleReset(signal: Signal): void {
    const parsed = workflowResetPayloadSchema.safeParse(signal?.value);
    const language =
      (parsed.success ? parsed.data?.language : undefined) ??
      this.body?.language ??
      DEFAULT_WORKFLOW_LANGUAGE;
    const input = (parsed.success ? parsed.data?.input : undefined) ?? {};
    this.updateDisposition({
      language,
      state: createInitialWorkflowState(input, language),
      stateEventId: (this.body?.stateEventId ?? 0) + 1,
    });
  }

  @onDispositionChanged<number>('stateEventId')
  private onStateEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.state) {
      this.pulse(SignalType.STATE, this.body.state);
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
