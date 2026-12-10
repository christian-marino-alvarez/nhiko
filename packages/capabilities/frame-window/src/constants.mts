export const FRAME_WINDOW_CAPABILITY_ID = 'offscreen-frame-window';

export const FRAME_WINDOW_AIM =
  'Deterministic 0-LLM action-bound 1-fps frame windowing (1000 ms slot timer, max 2 frames per actionHash) that accumulates page events into frame-ready pulses.';

export const FRAME_WINDOW_SLOT_MS = 1000;
export const FRAME_WINDOW_MAX_FRAMES = 2;
export const FRAME_WINDOW_MAX_EVENTS_PER_FRAME = 12;
export const FRAME_WINDOW_MAX_CLOSED_HASHES = 24;
export const FRAME_WINDOW_MAX_PENDING_ACTIONS = 3;
export const FRAME_WINDOW_DEFAULT_PENDING_TTL_MS = 25_000;
export const FRAME_WINDOW_DEFAULT_USER_AIM = 'Observe active user page activity';

export const SignalType = {
  REGISTER_ACTION: 'frame-window.register-action',
  MARK_PENDING: 'frame-window.mark-pending',
  INGEST: 'frame-window.ingest',
  CANCEL: 'frame-window.cancel',

  FRAME_READY: 'frame-window.frame-ready',
  SLOT_WAITING: 'frame-window.slot-waiting',
  ACTION_CLOSED: 'frame-window.action-closed',
} as const;

export const DataType = {
  REGISTER_ACTION_PAYLOAD: 'frame-window.register-action.payload',
  MARK_PENDING_PAYLOAD: 'frame-window.mark-pending.payload',
  INGEST_PAYLOAD: 'frame-window.ingest.payload',
  CANCEL_PAYLOAD: 'frame-window.cancel.payload',

  FRAME_READY_RESULT: 'frame-window.frame-ready.result',
  SLOT_WAITING_RESULT: 'frame-window.slot-waiting.result',
  ACTION_CLOSED_RESULT: 'frame-window.action-closed.result',
} as const;

export const FRAME_WINDOW_CLOSE_REASONS = [
  'max_frames',
  'expired',
  'superseded',
  'cancelled',
  'moved_to_pending',
] as const;

export const DEFAULT_FRAME_WINDOW_BODY = {
  ready: false,
  activeActionHash: null,
  activeOrigin: null,
  activeAim: null,
  framesEmitted: 0,
  pendingFrame: null,
  pendingSlotWaiting: null,
  pendingActionClosed: null,
} as const;
