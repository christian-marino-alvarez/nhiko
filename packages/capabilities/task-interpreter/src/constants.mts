export const TASK_INTERPRETER_CAPABILITY_ID = 'task-interpreter';
export const OFFSCREEN_TASK_INTERPRETER_CAPABILITY_ID = 'offscreen-task-interpreter';

export const SignalType = {
  EVALUATE: 'task-interpreter.evaluate',
  PARSE: 'task-interpreter.parse',

  NOOP: 'task-interpreter.noop',
  READY: 'task-interpreter.ready',
  INTERPRETED: 'task-interpreter.interpreted',
} as const;

export const DataType = {
  EVALUATE_PAYLOAD: 'task-interpreter.evaluate.payload',
  PARSE_PAYLOAD: 'task-interpreter.parse.payload',
  NOOP_PAYLOAD: 'task-interpreter.noop.payload',
  READY_PAYLOAD: 'task-interpreter.ready.payload',
  INTERPRETED_PAYLOAD: 'task-interpreter.interpreted.payload',
} as const;

export const DEFAULT_TASK_INTERPRETER_BODY = {
  activeTaskId: null as string | null,
  activeGoal: null as string | null,
  pendingNoop: null as {
    taskId: string;
    goal: string;
    combinedSummary: string;
    timestamp: number;
  } | null,
  noopEventId: 0,
  pendingReady: null as {
    taskId: string;
    goal: string;
    modality: 'text' | 'multimodal';
    combinedSummary: string;
    mediaDataUrl?: string;
    results: Array<{
      stepId: string;
      action: string;
      ok: boolean;
      summary: string;
      data?: Record<string, unknown>;
      mediaDataUrl?: string;
      hasPresentableOutput?: boolean;
      shortCircuit?: boolean;
    }>;
    timestamp: number;
  } | null,
  readyEventId: 0,
  pendingInterpreted: null as {
    taskId: string;
    spokenSummary: string;
    facts: string;
    timestamp: number;
  } | null,
  interpretedEventId: 0,
} as const;
