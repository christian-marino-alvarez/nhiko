export const BRAIN_UCA_ID = 'offscreen-brain';

export const BRAIN_DEFAULT_LANGUAGE = 'es';

export const MAX_BRAIN_TURN_QUEUE = 4;

export const MAX_BRAIN_RECENT_DIALOGS = 16;

export const BRAIN_MAX_FLOW_STEPS = 12;

export const BRAIN_MAX_GOAL_ATTEMPTS = 10;

export const BRAIN_VISUAL_CAPTURE_RETRY_ATTEMPT = 2;

export const BRAIN_REASONING_MIN_ATTEMPT = 3;

export const BRAIN_REASONING_MAX_ATTEMPT = 4;

export const BRAIN_MAX_PLAN_NAV_HISTORY = 12;

export const BRAIN_MAX_PLAN_OPEN_TABS = 12;

export const BRAIN_GOAL_TTL_MS = 60_000;

export const BRAIN_MAX_PENDING_GOALS = 3;

export const BRAIN_PENDING_GOAL_TTL_MS = 25_000;

export const BRAIN_FOCUS_DEDUPE_MS = 30_000;

export const BRAIN_MAX_GOAL_FINDING_CHARS = 340;

export const BRAIN_MAX_COMBINED_VISUAL_SUMMARY_CHARS = 1400;

export const BRAIN_MAX_TRACE_SUMMARY_CHARS = 220;

export const BRAIN_MAX_PROGRESS_SUMMARY_CHARS = 240;

export const BRAIN_MAX_PAGE_MEMORY_URLS = 6;

export const BRAIN_MAX_ASSISTED_TABS = 8;

export const BRAIN_MAX_ASSISTED_HOSTNAMES = 8;

export const BRAIN_MAX_PAGE_MEMORY_BANDS = 8;

export const BRAIN_PAGE_MEMORY_BAND_PX = 400;

export const BRAIN_MAX_PAGE_MEMORY_CONTROLS = 32;

export const BRAIN_MAX_PAGE_MEMORY_ABSENT = 12;

export const BRAIN_MAX_PAGE_MEMORY_FILTERS = 12;

export const BRAIN_MAX_PAGE_MEMORY_BAND_CHARS = 220;

export const BRAIN_MAX_PAGE_KNOWLEDGE_SUMMARY_CHARS = 640;

export const BRAIN_MAX_VISUAL_LEARNED_MEMORIES_CHARS = 600;

export const BRAIN_AIM_TRACE_STAGES = [
  'started',
  'step_result',
  'frame_evaluated',
  'waiting',
  'pending',
  'preempted',
] as const;

export const BRAIN_NOOP_TOOL_NAME = 'none';

export const BRAIN_EVALUATE_TURN_PURPOSE = 'evaluate_user_turn';

export const BRAIN_VISUAL_EVENT_PURPOSE = 'visual_event_analysis';

export const BRAIN_REASONING_PURPOSE = 'reasoning_analysis';

export const SignalType = {
  TURN: 'brain.turn',
  CANCEL: 'brain.cancel',
  RESUME: 'brain.resume',
  MEMORY_SYNCED: 'brain.memory-synced',
  CONFIRMATION_RESPONSE: 'brain.confirmation-response',

  COMPLETED: 'brain.completed',
  CONFIRMATION_REQUIRED: 'brain.confirmation-required',
  CONFIRMATION_RESOLVED: 'brain.confirmation-resolved',
  ACTION_WAITING: 'brain.action-waiting',
  ACTION_PROGRESS: 'brain.action-progress',
  ACTION_PENDING: 'brain.action-pending',
  AIM_TRACE: 'brain.aim-trace',
  PAGE_KNOWLEDGE: 'brain.page-knowledge',
  PAGE_CHANGED: 'brain.page-changed',
  SESSION_UPDATED: 'brain.session-updated',
  CANCELLED: 'brain.cancelled',
  FAILED: 'brain.failed',
} as const;

export const DataType = {
  TURN_PAYLOAD: 'brain.turn.payload',
  CANCEL_PAYLOAD: 'brain.cancel.payload',
  RESUME_PAYLOAD: 'brain.resume.payload',
  MEMORY_SYNCED_PAYLOAD: 'brain.memory-synced.payload',
  CONFIRMATION_RESPONSE_PAYLOAD: 'brain.confirmation-response.payload',

  COMPLETED_RESULT: 'brain.completed.result',
  CONFIRMATION_REQUIRED_RESULT: 'brain.confirmation-required.result',
  CONFIRMATION_RESOLVED_RESULT: 'brain.confirmation-resolved.result',
  ACTION_WAITING_RESULT: 'brain.action-waiting.result',
  ACTION_PROGRESS_RESULT: 'brain.action-progress.result',
  ACTION_PENDING_RESULT: 'brain.action-pending.result',
  AIM_TRACE_EVENT: 'brain.aim-trace.event',
  PAGE_KNOWLEDGE_EVENT: 'brain.page-knowledge.event',
  PAGE_CHANGED_RESULT: 'brain.page-changed.result',
  SESSION_UPDATED_RESULT: 'brain.session-updated.result',
  CANCELLED_RESULT: 'brain.cancelled.result',
  FAILED_RESULT: 'brain.failed.result',
} as const;

export const DEFAULT_BRAIN_BODY = {
  ready: false,
  isSuspended: true,
  language: BRAIN_DEFAULT_LANGUAGE,
  llmMode: 'idle',
  toolsByName: {},
  navigationSession: null,
  recentDialogs: [],
  activeTurn: null,
  pendingTurnQueue: [],
  taskPhase: 'idle',
  taskAim: null,
  taskLimits: null,
  activeGoal: null,
  pausedGoal: null,
  pendingGoals: [],
  streamedToolCount: 0,
  streamedActionsSummary: '',
  streamedIdempotentKeys: [],
  turnSecurityDroppedCount: 0,
  activeTaskHasPersistentTool: false,
  lastStepResult: null,
  learnedMemories: '',
  activeVisualFrame: null,
  queuedVisualFrame: null,
  lastVisualContext: null,
  pageMemoryByUrl: {},
  assistedTabIds: [],
  assistedHostnames: [],
  activePrePlanCaptureCallId: null,
  pendingPrePlanCapture: null,
  activeConfirmation: null,
  pendingConfirmationRequired: null,
  pendingConfirmationResolved: null,
  pendingLlmCommand: null,
  pendingToolCommand: null,
  pendingFrameWindowCommand: null,
  pendingCompletedResult: null,
  pendingActionWaitingResult: null,
  pendingActionProgressResult: null,
  pendingActionPendingResult: null,
  pendingAimTraceEvent: null,
  pendingPageKnowledgeEvent: null,
  pendingPageChangedResult: null,
  pendingSessionUpdatedResult: null,
  pendingCancelledResult: null,
  pendingFailedResult: null,
  activeActionHash: null,
  activeActionHashExpiresAt: null,
  securityDroppedCalls: 0,
} as const;
