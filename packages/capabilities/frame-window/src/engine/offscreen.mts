import {
  Capability,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import type { PageEvent, PageEventOrigin } from '@nhiko/capability-interaction-page/types';
import {
  DEFAULT_FRAME_WINDOW_BODY,
  DataType,
  FRAME_WINDOW_AIM,
  FRAME_WINDOW_CAPABILITY_ID,
  FRAME_WINDOW_DEFAULT_PENDING_TTL_MS,
  FRAME_WINDOW_DEFAULT_USER_AIM,
  FRAME_WINDOW_MAX_CLOSED_HASHES,
  FRAME_WINDOW_MAX_EVENTS_PER_FRAME,
  FRAME_WINDOW_MAX_FRAMES,
  FRAME_WINDOW_MAX_PENDING_ACTIONS,
  FRAME_WINDOW_SLOT_MS,
  SignalType,
} from '../constants.mjs';
import {
  frameWindowCancelPayloadSchema,
  frameWindowIngestPayloadSchema,
  frameWindowMarkPendingPayloadSchema,
  frameWindowRegisterActionPayloadSchema,
} from '../schema.mjs';
import type {
  FrameWindowActionClosed,
  FrameWindowBody,
  FrameWindowFrameReady,
  FrameWindowMarkPendingPayload,
  FrameWindowRegisterActionPayload,
  FrameWindowSlotWaiting,
} from '../types.mjs';

interface ActiveActionState {
  actionHash: string;
  origin: PageEventOrigin;
  aim: string;
  tabId?: number;
  firstEventAt: number | null;
  slotsElapsed: number;
  framesEmitted: number;
  maxFrames: number;
  slotMs: number;
  pendingTtlMs: number;
  buffer: PageEvent[];
}

interface PendingActionEntry {
  actionHash: string;
  origin: PageEventOrigin;
  aim: string;
  tabId?: number;
  expiresAt: number;
}

interface FrameRuntimeState {
  activeAction: ActiveActionState | null;
  pendingActions: PendingActionEntry[];
  closedHashes: string[];
  slotTimer: ReturnType<typeof setTimeout> | null;
  frameSequence: number;
}

const RUNTIME_MAP = new WeakMap<OffscreenFrameWindow, FrameRuntimeState>();

export class OffscreenFrameWindow extends Capability<FrameWindowBody> {
  public static readonly __ID__: string = FRAME_WINDOW_CAPABILITY_ID;
  public static readonly AIM: string = FRAME_WINDOW_AIM;

  public static override disposition: Disposition<FrameWindowBody> = {
    aim: {
      description: FRAME_WINDOW_AIM,
      body: { ...DEFAULT_FRAME_WINDOW_BODY },
    },
    reactTo: [
      SignalType.REGISTER_ACTION,
      SignalType.MARK_PENDING,
      SignalType.INGEST,
      SignalType.CANCEL,
    ],
    inputs: [
      {
        signal: SignalType.REGISTER_ACTION,
        type: DataType.REGISTER_ACTION_PAYLOAD,
        schema: frameWindowRegisterActionPayloadSchema,
        description: 'Register an aim-bound actionHash 1-fps window (NO_ACTION_WITHOUT_AIM)',
        handler: OffscreenFrameWindow.prototype.handleRegisterAction,
      },
      {
        signal: SignalType.MARK_PENDING,
        type: DataType.MARK_PENDING_PAYLOAD,
        schema: frameWindowMarkPendingPayloadSchema,
        description: 'Register an unresolved actionHash/aim into bounded pending tracking',
        handler: OffscreenFrameWindow.prototype.handleMarkPending,
      },
      {
        signal: SignalType.INGEST,
        type: DataType.INGEST_PAYLOAD,
        schema: frameWindowIngestPayloadSchema,
        description: 'Ingest a unified page event into its causal actionHash or pending slot',
        handler: OffscreenFrameWindow.prototype.handleIngest,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        schema: frameWindowCancelPayloadSchema,
        description: 'Cancel active frame window timer and optionally clear pending actions',
        handler: OffscreenFrameWindow.prototype.handleCancel,
      },
    ],
    outputs: [
      {
        signal: SignalType.FRAME_READY,
        type: DataType.FRAME_READY_RESULT,
        description: 'Batched frame-ready pulse carrying up to 12 events per 1-fps slot or late pending resolution',
      },
      {
        signal: SignalType.SLOT_WAITING,
        type: DataType.SLOT_WAITING_RESULT,
        description: 'Window 1 elapsed with zero events; rolling into Window 2 (anti-silence pulse)',
      },
      {
        signal: SignalType.ACTION_CLOSED,
        type: DataType.ACTION_CLOSED_RESULT,
        description: 'Action window close notice (expired, max_frames, moved_to_pending, superseded, cancelled)',
      },
    ],
  };

  public constructor(id: string = OffscreenFrameWindow.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    this.getOrCreateRuntime();
    queueMicrotask(() => {
      this.updateDisposition({ ready: true });
    });
  }

  protected override onDenervated(): void {
    const state = RUNTIME_MAP.get(this);
    if (state) {
      this.clearSlotTimer(state);
      state.activeAction = null;
      state.pendingActions = [];
      RUNTIME_MAP.delete(this);
    }
  }

  private handleRegisterAction(signal: Signal): void {
    const parsed = frameWindowRegisterActionPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const patch = this.applyRegisterAction(parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleMarkPending(signal: Signal): void {
    const parsed = frameWindowMarkPendingPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const patch = this.applyMarkPending(parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleIngest(signal: Signal): void {
    const parsed = frameWindowIngestPayloadSchema.safeParse(signal?.value);
    const patch = parsed.success ? this.applyIngestEvent(parsed.data.event) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleCancel(signal: Signal): void {
    const parsed = frameWindowCancelPayloadSchema.safeParse(signal?.value);
    const cancel = parsed.success ? parsed.data : undefined;
    const patch = this.buildCancelPatch(cancel);
    this.updateDisposition(patch);
  }

  private getOrCreateRuntime(): FrameRuntimeState {
    let state = RUNTIME_MAP.get(this);
    if (!state) {
      state = {
        activeAction: null,
        pendingActions: [],
        closedHashes: [],
        slotTimer: null,
        frameSequence: 0,
      };
      RUNTIME_MAP.set(this, state);
    }
    return state;
  }

  private clearSlotTimer(state: FrameRuntimeState): void {
    if (state.slotTimer) {
      clearTimeout(state.slotTimer);
      state.slotTimer = null;
    }
  }

  private ensureSlotTimer(state: FrameRuntimeState, slotMs: number): void {
    if (!state.slotTimer) {
      state.slotTimer = setTimeout(() => {
        this.flushActiveSlot();
      }, slotMs);
    }
  }

  private pruneExpiredPendingActions(state: FrameRuntimeState, now: number): void {
    state.pendingActions = state.pendingActions.filter((entry) => entry.expiresAt > now);
  }

  private recordPendingAction(
    state: FrameRuntimeState,
    action: ActiveActionState | FrameWindowMarkPendingPayload,
    now: number,
  ): void {
    this.pruneExpiredPendingActions(state, now);
    const ttlMs =
      'pendingTtlMs' in action
        ? action.pendingTtlMs
        : (action.ttlMs ?? FRAME_WINDOW_DEFAULT_PENDING_TTL_MS);
    const filtered = state.pendingActions.filter(
      (entry) => entry.actionHash !== action.actionHash,
    );
    const entry: PendingActionEntry = {
      actionHash: action.actionHash,
      origin: action.origin,
      aim: action.aim,
      ...(typeof action.tabId === 'number' && action.tabId > 0 ? { tabId: action.tabId } : {}),
      expiresAt: now + ttlMs,
    };
    state.pendingActions = [...filtered, entry].slice(-FRAME_WINDOW_MAX_PENDING_ACTIONS);
  }

  private recordClosedHash(state: FrameRuntimeState, actionHash: string): void {
    if (!state.closedHashes.includes(actionHash)) {
      state.closedHashes = [...state.closedHashes, actionHash].slice(
        -FRAME_WINDOW_MAX_CLOSED_HASHES,
      );
    }
  }

  private recordClosedAction(
    state: FrameRuntimeState,
    action: ActiveActionState,
    reason: FrameWindowActionClosed['reason'],
    movedToPending = false,
  ): FrameWindowActionClosed {
    if (reason === 'max_frames') {
      this.recordClosedHash(state, action.actionHash);
    }
    return {
      actionHash: action.actionHash,
      origin: action.origin,
      aim: action.aim,
      framesEmitted: action.framesEmitted,
      reason,
      ...(movedToPending ? { movedToPending: true } : {}),
      timestamp: Date.now(),
    };
  }

  private buildCancelPatch(
    cancel: { actionHash?: string; reason?: string; clearPending?: boolean } | undefined,
  ): Partial<FrameWindowBody> {
    const state = this.getOrCreateRuntime();
    const targetHash = cancel?.actionHash?.trim();
    const matchesActive = Boolean(
      state.activeAction && (!targetHash || state.activeAction.actionHash === targetHash),
    );
    const shouldClearAllPending = Boolean(
      cancel?.clearPending === true ||
        cancel?.reason === 'pip-closed' ||
        cancel?.reason === 'assistant-muted',
    );
    let patch: Partial<FrameWindowBody>;
    if (shouldClearAllPending) {
      state.pendingActions = [];
    } else if (targetHash) {
      state.pendingActions = state.pendingActions.filter((entry) => entry.actionHash !== targetHash);
    }
    if (matchesActive && state.activeAction) {
      this.clearSlotTimer(state);
      const prev = state.activeAction;
      state.activeAction = null;
      const closed = this.recordClosedAction(state, prev, 'cancelled');
      patch = {
        activeActionHash: null,
        activeOrigin: null,
        activeAim: null,
        framesEmitted: 0,
        pendingFrame: null,
        pendingSlotWaiting: null,
        pendingActionClosed: closed,
      };
    } else {
      patch = {
        pendingFrame: null,
        pendingSlotWaiting: null,
        pendingActionClosed: null,
      };
    }
    return patch;
  }

  private applyMarkPending(payload: FrameWindowMarkPendingPayload): Partial<FrameWindowBody> {
    const state = this.getOrCreateRuntime();
    const now = Date.now();
    this.recordPendingAction(state, payload, now);
    state.closedHashes = state.closedHashes.filter((hash) => hash !== payload.actionHash);
    return {
      pendingFrame: null,
      pendingSlotWaiting: null,
      pendingActionClosed: null,
    };
  }

  private refreshSameActionWindow(
    state: FrameRuntimeState,
    prev: ActiveActionState,
    payload: FrameWindowRegisterActionPayload,
  ): Partial<FrameWindowBody> {
    const slotMs = payload.slotMs ?? prev.slotMs;
    const maxFrames = payload.maxFrames ?? prev.maxFrames;
    const pendingTtlMs = payload.pendingTtlMs ?? prev.pendingTtlMs;
    const tabId = payload.tabId ?? prev.tabId;
    state.activeAction = {
      ...prev,
      origin: payload.origin,
      aim: payload.aim,
      ...(tabId ? { tabId } : {}),
      maxFrames,
      slotMs,
      pendingTtlMs,
    };
    this.ensureSlotTimer(state, slotMs);
    return {
      activeActionHash: state.activeAction.actionHash,
      activeOrigin: state.activeAction.origin,
      activeAim: state.activeAction.aim,
      framesEmitted: state.activeAction.framesEmitted,
      pendingFrame: null,
      pendingSlotWaiting: null,
      pendingActionClosed: null,
    };
  }

  private openNewActionWindow(
    state: FrameRuntimeState,
    prev: ActiveActionState | null,
    payload: FrameWindowRegisterActionPayload,
  ): Partial<FrameWindowBody> {
    const closed = prev ? this.recordClosedAction(state, prev, 'superseded') : null;
    const slotMs = payload.slotMs ?? FRAME_WINDOW_SLOT_MS;
    const maxFrames = payload.maxFrames ?? FRAME_WINDOW_MAX_FRAMES;
    const pendingTtlMs = payload.pendingTtlMs ?? FRAME_WINDOW_DEFAULT_PENDING_TTL_MS;
    state.pendingActions = state.pendingActions.filter(
      (entry) => entry.actionHash !== payload.actionHash,
    );
    state.activeAction = {
      actionHash: payload.actionHash,
      origin: payload.origin,
      aim: payload.aim,
      ...(payload.tabId ? { tabId: payload.tabId } : {}),
      firstEventAt: null,
      slotsElapsed: 0,
      framesEmitted: 0,
      maxFrames,
      slotMs,
      pendingTtlMs,
      buffer: [],
    };
    this.ensureSlotTimer(state, slotMs);
    return {
      activeActionHash: payload.actionHash,
      activeOrigin: payload.origin,
      activeAim: payload.aim,
      framesEmitted: 0,
      pendingFrame: null,
      pendingSlotWaiting: null,
      pendingActionClosed: closed,
    };
  }

  private applyRegisterAction(payload: FrameWindowRegisterActionPayload): Partial<FrameWindowBody> {
    const state = this.getOrCreateRuntime();
    this.clearSlotTimer(state);
    state.closedHashes = state.closedHashes.filter((hash) => hash !== payload.actionHash);
    const prev = state.activeAction;
    const isSameAction = Boolean(prev && prev.actionHash === payload.actionHash);
    let patch: Partial<FrameWindowBody>;

    if (isSameAction && prev) {
      patch = this.refreshSameActionWindow(state, prev, payload);
    } else {
      patch = this.openNewActionWindow(state, prev, payload);
    }
    return patch;
  }

  private shouldBindAssistedEvent(active: ActiveActionState): boolean {
    return active.origin === 'assisted';
  }

  private bindAssistedEvent(active: ActiveActionState, event: PageEvent): PageEvent {
    return {
      ...event,
      actionHash: active.actionHash,
      origin: active.origin,
    };
  }

  private resolveBoundAction(
    state: FrameRuntimeState,
    event: PageEvent,
  ): {
    active: ActiveActionState;
    boundEvent: PageEvent;
    closed: FrameWindowActionClosed | null;
  } {
    const current = state.activeAction;
    const isExactMatch = Boolean(current && event.actionHash === current.actionHash);
    const isAssistedMatch = Boolean(current && this.shouldBindAssistedEvent(current));
    let active: ActiveActionState;
    let boundEvent = event;
    let closed: FrameWindowActionClosed | null = null;

    if (current && (isExactMatch || isAssistedMatch)) {
      active = current;
      boundEvent = isAssistedMatch ? this.bindAssistedEvent(active, event) : event;
    } else {
      this.clearSlotTimer(state);
      closed = current ? this.recordClosedAction(state, current, 'superseded') : null;
      active = {
        actionHash: event.actionHash,
        origin: event.origin,
        aim: FRAME_WINDOW_DEFAULT_USER_AIM,
        tabId: event.tabId,
        firstEventAt: null,
        slotsElapsed: 0,
        framesEmitted: 0,
        maxFrames: FRAME_WINDOW_MAX_FRAMES,
        slotMs: FRAME_WINDOW_SLOT_MS,
        pendingTtlMs: FRAME_WINDOW_DEFAULT_PENDING_TTL_MS,
        buffer: [],
      };
      state.activeAction = active;
    }

    return { active, boundEvent, closed };
  }

  private enqueueIntoBoundAction(
    state: FrameRuntimeState,
    bound: {
      active: ActiveActionState;
      boundEvent: PageEvent;
      closed: FrameWindowActionClosed | null;
    },
    now: number,
  ): Partial<FrameWindowBody> {
    const active = bound.active;
    active.firstEventAt = active.firstEventAt ?? now;
    const withinWindows =
      active.slotsElapsed < active.maxFrames && active.framesEmitted < active.maxFrames;
    let patch: Partial<FrameWindowBody>;

    if (withinWindows) {
      active.buffer = [...active.buffer, bound.boundEvent].slice(
        -FRAME_WINDOW_MAX_EVENTS_PER_FRAME,
      );
      this.ensureSlotTimer(state, active.slotMs);
      patch = {
        activeActionHash: active.actionHash,
        activeOrigin: active.origin,
        activeAim: active.aim,
        framesEmitted: active.framesEmitted,
        pendingFrame: null,
        pendingSlotWaiting: null,
        pendingActionClosed: bound.closed,
      };
    } else {
      this.clearSlotTimer(state);
      state.activeAction = null;
      const closed = this.recordClosedAction(state, active, 'max_frames');
      patch = {
        activeActionHash: null,
        activeOrigin: null,
        activeAim: null,
        framesEmitted: 0,
        pendingFrame: null,
        pendingSlotWaiting: null,
        pendingActionClosed: closed,
      };
    }

    return patch;
  }

  private resolvePendingActionMatch(
    state: FrameRuntimeState,
    event: PageEvent,
    now: number,
  ): PendingActionEntry | null {
    this.pruneExpiredPendingActions(state, now);
    const exactMatch = state.pendingActions.find(
      (entry) => entry.actionHash === event.actionHash,
    );
    const activeTabId = state.activeAction?.tabId;
    const isTabOwnedByActive = Boolean(
      state.activeAction && (!activeTabId || activeTabId === event.tabId),
    );
    const tabMatch =
      !exactMatch && !isTabOwnedByActive && event.tabId > 0
        ? state.pendingActions.find((entry) => entry.tabId === event.tabId)
        : undefined;
    const fallbackLoadMatch =
      !exactMatch &&
      !tabMatch &&
      !state.activeAction &&
      event.eventType === 'load' &&
      state.pendingActions.length > 0
        ? state.pendingActions[state.pendingActions.length - 1]
        : undefined;
    return exactMatch ?? tabMatch ?? fallbackLoadMatch ?? null;
  }

  private buildPendingResolutionPatch(
    state: FrameRuntimeState,
    pending: PendingActionEntry,
    event: PageEvent,
    now: number,
  ): Partial<FrameWindowBody> {
    state.pendingActions = state.pendingActions.filter(
      (entry) => entry.actionHash !== pending.actionHash,
    );
    this.recordClosedHash(state, pending.actionHash);
    state.frameSequence += 1;
    const resolvedEvent: PageEvent = {
      ...event,
      actionHash: pending.actionHash,
      origin: pending.origin,
    };
    const frame: FrameWindowFrameReady = {
      frameId: `frame_${now}_${state.frameSequence}`,
      actionHash: pending.actionHash,
      origin: pending.origin,
      aim: pending.aim,
      frameIndex: 1,
      maxFrames: 1,
      tabId: resolvedEvent.tabId,
      url: resolvedEvent.url,
      title: resolvedEvent.title,
      viewport: resolvedEvent.viewport,
      primaryEvent: resolvedEvent,
      events: [resolvedEvent],
      isPendingResolution: true,
      timestamp: now,
    };
    return {
      pendingFrame: frame,
      pendingSlotWaiting: null,
      pendingActionClosed: null,
    };
  }

  private applyIngestEvent(event: PageEvent): Partial<FrameWindowBody> | null {
    const state = this.getOrCreateRuntime();
    const now = Date.now();
    const isClosed = state.closedHashes.includes(event.actionHash);
    const pendingMatch = !isClosed ? this.resolvePendingActionMatch(state, event, now) : null;
    let patch: Partial<FrameWindowBody> | null = null;
    if (pendingMatch) {
      patch = this.buildPendingResolutionPatch(state, pendingMatch, event, now);
    } else if (!isClosed) {
      const bound = this.resolveBoundAction(state, event);
      patch = this.enqueueIntoBoundAction(state, bound, now);
    }
    return patch;
  }

  private pickPrimaryEvent(events: PageEvent[]): PageEvent {
    return events[events.length - 1];
  }

  private buildFrameReadyPayload(
    state: FrameRuntimeState,
    active: ActiveActionState,
    events: PageEvent[],
  ): FrameWindowFrameReady {
    state.frameSequence += 1;
    const primaryEvent = this.pickPrimaryEvent(events);
    return {
      frameId: `frame_${Date.now()}_${state.frameSequence}`,
      actionHash: active.actionHash,
      origin: active.origin,
      aim: active.aim,
      frameIndex: active.framesEmitted as 1 | 2,
      maxFrames: active.maxFrames as 1 | 2,
      tabId: primaryEvent.tabId,
      url: primaryEvent.url,
      title: primaryEvent.title,
      viewport: primaryEvent.viewport,
      primaryEvent,
      events,
      timestamp: Date.now(),
    };
  }

  private flushActiveSlot(): void {
    const state = this.getOrCreateRuntime();
    state.slotTimer = null;
    const active = state.activeAction;
    if (active) {
      const patch = this.buildSlotFlushPatch(state, active);
      this.updateDisposition(patch);
    }
  }

  private buildNonEmptySlotFlushPatch(
    state: FrameRuntimeState,
    active: ActiveActionState,
    events: PageEvent[],
  ): Partial<FrameWindowBody> {
    active.framesEmitted += 1;
    const frame = this.buildFrameReadyPayload(state, active, events);
    const windowDone = active.slotsElapsed >= active.maxFrames || active.framesEmitted >= active.maxFrames;
    let patch: Partial<FrameWindowBody>;

    if (windowDone) {
      this.clearSlotTimer(state);
      state.activeAction = null;
      const closed = this.recordClosedAction(state, active, 'max_frames');
      patch = {
        activeActionHash: null,
        activeOrigin: null,
        activeAim: null,
        framesEmitted: active.framesEmitted,
        pendingFrame: frame,
        pendingSlotWaiting: null,
        pendingActionClosed: closed,
      };
    } else {
      this.ensureSlotTimer(state, active.slotMs);
      patch = {
        activeActionHash: active.actionHash,
        activeOrigin: active.origin,
        activeAim: active.aim,
        framesEmitted: active.framesEmitted,
        pendingFrame: frame,
        pendingSlotWaiting: null,
        pendingActionClosed: null,
      };
    }

    return patch;
  }

  private buildEmptyFinalSlotClosePatch(
    state: FrameRuntimeState,
    active: ActiveActionState,
    now: number,
  ): Partial<FrameWindowBody> {
    this.clearSlotTimer(state);
    state.activeAction = null;
    const movePending = active.origin === 'assisted' && active.framesEmitted === 0;
    if (movePending) {
      this.recordPendingAction(state, active, now);
    }
    const closeReason = movePending ? 'moved_to_pending' : 'expired';
    const closed = this.recordClosedAction(state, active, closeReason, movePending);
    return {
      activeActionHash: null,
      activeOrigin: null,
      activeAim: null,
      framesEmitted: active.framesEmitted,
      pendingFrame: null,
      pendingSlotWaiting: null,
      pendingActionClosed: closed,
    };
  }

  private buildEmptySlotFlushPatch(
    state: FrameRuntimeState,
    active: ActiveActionState,
  ): Partial<FrameWindowBody> {
    const hasNextWindow = active.slotsElapsed < active.maxFrames;
    const now = Date.now();
    let patch: Partial<FrameWindowBody>;

    if (hasNextWindow) {
      this.ensureSlotTimer(state, active.slotMs);
      patch = {
        activeActionHash: active.actionHash,
        activeOrigin: active.origin,
        activeAim: active.aim,
        framesEmitted: active.framesEmitted,
        pendingFrame: null,
        pendingSlotWaiting: {
          actionHash: active.actionHash,
          origin: active.origin,
          aim: active.aim,
          windowIndex: active.slotsElapsed + 1,
          ...(typeof active.tabId === 'number' && active.tabId > 0 ? { tabId: active.tabId } : {}),
          timestamp: now,
        },
        pendingActionClosed: null,
      };
    } else {
      patch = this.buildEmptyFinalSlotClosePatch(state, active, now);
    }

    return patch;
  }

  private buildSlotFlushPatch(
    state: FrameRuntimeState,
    active: ActiveActionState,
  ): Partial<FrameWindowBody> {
    const events = [...active.buffer];
    active.buffer = [];
    active.slotsElapsed += 1;
    let patch: Partial<FrameWindowBody>;

    if (events.length === 0) {
      patch = this.buildEmptySlotFlushPatch(state, active);
    } else {
      patch = this.buildNonEmptySlotFlushPatch(state, active, events);
    }

    return patch;
  }

  @onDispositionPresent<FrameWindowFrameReady>('pendingFrame')
  private onFrameReadyPresent(frame: FrameWindowFrameReady): void {
    this.pulse(SignalType.FRAME_READY, frame);
  }

  @onDispositionPresent<FrameWindowSlotWaiting>('pendingSlotWaiting')
  private onSlotWaitingPresent(waiting: FrameWindowSlotWaiting): void {
    this.pulse(SignalType.SLOT_WAITING, waiting);
  }

  @onDispositionPresent<FrameWindowActionClosed>('pendingActionClosed')
  private onActionClosedPresent(closed: FrameWindowActionClosed): void {
    this.pulse(SignalType.ACTION_CLOSED, closed);
  }
}

export default OffscreenFrameWindow;
