import {
  Capability,
  type Disposition,
  type Signal,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import {
  DEFAULT_TASK_CONTEXT_BODY,
  DataType,
  OFFSCREEN_TASK_CONTEXT_CAPABILITY_ID,
  SignalType,
} from '../constants.mjs';
import { evaluateContextSlots } from '../helpers.mjs';
import {
  taskContextAnalyzePayloadSchema,
  taskContextProvidePayloadSchema,
} from '../schema.mjs';
import type {
  ContextSlot,
  TaskContextAnalyzePayload,
  TaskContextBody,
  TaskContextProvidePayload,
} from '../types.mjs';

export class OffscreenTaskContext extends Capability<TaskContextBody> {
  public static readonly __ID__: string = OFFSCREEN_TASK_CONTEXT_CAPABILITY_ID;

  public static override disposition: Disposition<TaskContextBody> = {
    aim: {
      description:
        'Domain-agnostic context validation and hydration gate before task planning',
      body: {
        ...DEFAULT_TASK_CONTEXT_BODY,
        slots: {},
      },
    },
    reactTo: [SignalType.ANALYZE, SignalType.PROVIDE, SignalType.RESET],
    inputs: [
      {
        signal: SignalType.ANALYZE,
        type: DataType.ANALYZE_PAYLOAD,
        description: 'Validate required context slots for a task goal before planning',
        handler: OffscreenTaskContext.prototype.handleAnalyze,
      },
      {
        signal: SignalType.PROVIDE,
        type: DataType.PROVIDE_PAYLOAD,
        description: 'Supply freshly hydrated context slots and unblock task readiness',
        handler: OffscreenTaskContext.prototype.handleProvide,
      },
      {
        signal: SignalType.RESET,
        type: 'task-context.reset.payload',
        description: 'Reset active context hydration state',
        handler: OffscreenTaskContext.prototype.handleReset,
      },
    ],
    outputs: [
      {
        signal: SignalType.REFRESH_NEEDED,
        type: DataType.REFRESH_NEEDED_PAYLOAD,
        description: 'Emit missing or stale required slot keys so the caller refreshes them once',
      },
      {
        signal: SignalType.READY,
        type: DataType.READY_PAYLOAD,
        description: 'Emit consolidated context snapshot when ready for task planning',
      },
    ],
  };

  public constructor(id: string = OffscreenTaskContext.__ID__) {
    super(id);
  }

  private buildRefreshNeededPatch(
    taskId: string,
    goal: string,
    slotMap: Record<string, ContextSlot>,
    missingKeys: string[],
    now: number,
  ): Partial<TaskContextBody> {
    return {
      activeTaskId: taskId,
      activeGoal: goal,
      hydratedTaskId: taskId,
      slots: slotMap,
      pendingRefreshNeeded: {
        taskId,
        goal,
        missingKeys,
        timestamp: now,
      },
      refreshNeededEventId: (this.body?.refreshNeededEventId ?? 0) + 1,
    };
  }

  private buildContextReadyPatch(
    taskId: string,
    goal: string,
    slotMap: Record<string, ContextSlot>,
    context: Record<string, unknown>,
    now: number,
  ): Partial<TaskContextBody> {
    return {
      activeTaskId: taskId,
      activeGoal: goal,
      slots: slotMap,
      pendingReady: {
        taskId,
        goal,
        context,
        timestamp: now,
      },
      readyEventId: (this.body?.readyEventId ?? 0) + 1,
    };
  }

  private resolveAnalyzePatch(payload: TaskContextAnalyzePayload): Partial<TaskContextBody> {
    const { taskId, goal, slots } = payload;
    const now = Date.now();
    const slotMap: Record<string, ContextSlot> = {};
    for (const slot of slots) {
      slotMap[slot.key] = slot;
    }

    const { missingKeys, context } = evaluateContextSlots(slots, now);
    const needsRefresh = missingKeys.length > 0 && this.body?.hydratedTaskId !== taskId;

    return needsRefresh
      ? this.buildRefreshNeededPatch(taskId, goal, slotMap, missingKeys, now)
      : this.buildContextReadyPatch(taskId, goal, slotMap, context, now);
  }

  private buildProvidedReadyPatch(payload: TaskContextProvidePayload): Partial<TaskContextBody> {
    const mergedSlots: Record<string, ContextSlot> = { ...(this.body?.slots ?? {}) };
    for (const slot of payload.slots) {
      mergedSlots[slot.key] = slot;
    }
    const now = Date.now();
    const { context } = evaluateContextSlots(Object.values(mergedSlots), now);

    return {
      hydratedTaskId: payload.taskId,
      slots: mergedSlots,
      pendingReady: {
        taskId: payload.taskId,
        goal: this.body?.activeGoal ?? '',
        context,
        timestamp: now,
      },
      readyEventId: (this.body?.readyEventId ?? 0) + 1,
    };
  }

  private handleAnalyze(signal: Signal): void {
    const parsed = taskContextAnalyzePayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      this.updateDisposition(this.resolveAnalyzePatch(parsed.data));
    }
  }

  private handleProvide(signal: Signal): void {
    const parsed = taskContextProvidePayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success && this.body?.activeTaskId === parsed.data.taskId) {
      this.updateDisposition(this.buildProvidedReadyPatch(parsed.data));
    }
  }

  private handleReset(_signal: Signal): void {
    this.updateDisposition({
      activeTaskId: null,
      activeGoal: null,
      hydratedTaskId: null,
      slots: {},
      pendingRefreshNeeded: null,
      pendingReady: null,
    });
  }

  @onDispositionChanged<number>('refreshNeededEventId')
  private onRefreshNeededEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingRefreshNeeded) {
      this.pulse(SignalType.REFRESH_NEEDED, this.body.pendingRefreshNeeded);
    }
  }

  @onDispositionChanged<number>('readyEventId')
  private onReadyEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingReady) {
      this.pulse(SignalType.READY, this.body.pendingReady);
    }
  }
}

export default OffscreenTaskContext;
