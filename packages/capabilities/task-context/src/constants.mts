export const TASK_CONTEXT_CAPABILITY_ID = 'task-context';
export const OFFSCREEN_TASK_CONTEXT_CAPABILITY_ID = 'offscreen-task-context';

export const SignalType = {
  ANALYZE: 'task-context.analyze',
  PROVIDE: 'task-context.provide',
  RESET: 'task-context.reset',

  REFRESH_NEEDED: 'task-context.refresh-needed',
  READY: 'task-context.ready',
} as const;

export const DataType = {
  ANALYZE_PAYLOAD: 'task-context.analyze.payload',
  PROVIDE_PAYLOAD: 'task-context.provide.payload',
  REFRESH_NEEDED_PAYLOAD: 'task-context.refresh-needed.payload',
  READY_PAYLOAD: 'task-context.ready.payload',
} as const;

export const DEFAULT_TASK_CONTEXT_BODY = {
  activeTaskId: null as string | null,
  activeGoal: null as string | null,
  hydratedTaskId: null as string | null,
  slots: {} as Record<
    string,
    {
      key: string;
      value: unknown;
      updatedAt?: number;
      maxAgeMs?: number;
      required?: boolean;
    }
  >,
  pendingRefreshNeeded: null as {
    taskId: string;
    goal: string;
    missingKeys: string[];
    timestamp: number;
  } | null,
  refreshNeededEventId: 0,
  pendingReady: null as {
    taskId: string;
    goal: string;
    context: Record<string, unknown>;
    timestamp: number;
  } | null,
  readyEventId: 0,
} as const;
