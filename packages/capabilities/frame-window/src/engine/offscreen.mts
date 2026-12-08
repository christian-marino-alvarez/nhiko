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
  FRAME_WINDOW_MAX_CLOSED_HASHES,
  FRAME_WINDOW_MAX_EVENTS_PER_FRAME,
  FRAME_WINDOW_MAX_FRAMES,
  FRAME_WINDOW_SLOT_MS,
  SignalType,
} from '../constants.mjs';
import {
  frameWindowCancelPayloadSchema,
  frameWindowIngestPayloadSchema,
  frameWindowRegisterActionPayloadSchema,
} from '../schema.mjs';
import type {
  FrameWindowActionClosed,
  FrameWindowBody,
  FrameWindowFrameReady,
  FrameWindowRegisterActionPayload,
} from '../types.mjs';

interface ActiveActionState {
  actionHash: string;
  origin: PageEventOrigin;
  tabId?: number;
  firstEventAt: number | null;
  framesEmitted: number;
  maxFrames: number;
  slotMs: number;
  buffer: PageEvent[];
}

interface FrameRuntimeState {
  activeAction: ActiveActionState | null;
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
      SignalType.INGEST,
      SignalType.CANCEL,
    ],
    inputs: [
      {
        signal: SignalType.REGISTER_ACTION,
        type: DataType.REGISTER_ACTION_PAYLOAD,
        schema: frameWindowRegisterActionPayloadSchema,
        description: 'Register an assisted or user causal actionHash 1-fps window',
        handler: OffscreenFrameWindow.prototype.handleRegisterAction,
      },
      {
        signal: SignalType.INGEST,
        type: DataType.INGEST_PAYLOAD,
        schema: frameWindowIngestPayloadSchema,
        description: 'Ingest a unified page event into its causal actionHash frame slot',
        handler: OffscreenFrameWindow.prototype.handleIngest,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        schema: frameWindowCancelPayloadSchema,
        description: 'Cancel active frame window timer and buffered events',
        handler: OffscreenFrameWindow.prototype.handleCancel,
      },
    ],
    outputs: [
      {
        signal: SignalType.FRAME_READY,
        type: DataType.FRAME_READY_RESULT,
        description: 'Batched frame-ready pulse carrying up to 12 events per 1-fps slot',
      },
      {
        signal: SignalType.ACTION_CLOSED,
        type: DataType.ACTION_CLOSED_RESULT,
        description: 'Action window close notice (expired, max_frames, superseded, cancelled)',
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

  private handleIngest(signal: Signal): void {
    const parsed = frameWindowIngestPayloadSchema.safeParse(signal?.value);
    const patch = parsed.success ? this.applyIngestEvent(parsed.data.event) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleCancel(_signal: Signal): void {
    const state = this.getOrCreateRuntime();
    this.clearSlotTimer(state);
    const prev = state.activeAction;
    state.activeAction = null;
    const closed = prev ? this.recordClosedAction(state, prev, 'cancelled') : null;
    this.updateDisposition({
      activeActionHash: null,
      activeOrigin: null,
      framesEmitted: 0,
      pendingFrame: null,
      pendingActionClosed: closed,
    });
  }

  private getOrCreateRuntime(): FrameRuntimeState {
    let state = RUNTIME_MAP.get(this);
    if (!state) {
      state = {
        activeAction: null,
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

  private recordClosedAction(
    state: FrameRuntimeState,
    action: ActiveActionState,
    reason: FrameWindowActionClosed['reason'],
  ): FrameWindowActionClosed {
    if (!state.closedHashes.includes(action.actionHash)) {
      state.closedHashes = [...state.closedHashes, action.actionHash].slice(-FRAME_WINDOW_MAX_CLOSED_HASHES);
    }
    return {
      actionHash: action.actionHash,
      origin: action.origin,
      framesEmitted: action.framesEmitted,
      reason,
      timestamp: Date.now(),
    };
  }

  private refreshSameActionWindow(
    state: FrameRuntimeState,
    prev: ActiveActionState,
    payload: FrameWindowRegisterActionPayload,
  ): Partial<FrameWindowBody> {
    const slotMs = payload.slotMs ?? prev.slotMs;
    const maxFrames = payload.maxFrames ?? prev.maxFrames;
    const tabId = payload.tabId ?? prev.tabId;
    state.activeAction = {
      ...prev,
      origin: payload.origin,
      ...(tabId ? { tabId } : {}),
      maxFrames,
      slotMs,
    };
    this.ensureSlotTimer(state, slotMs);
    return {
      activeActionHash: state.activeAction.actionHash,
      activeOrigin: state.activeAction.origin,
      framesEmitted: state.activeAction.framesEmitted,
      pendingFrame: null,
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
    state.activeAction = {
      actionHash: payload.actionHash,
      origin: payload.origin,
      ...(payload.tabId ? { tabId: payload.tabId } : {}),
      firstEventAt: null,
      framesEmitted: 0,
      maxFrames,
      slotMs,
      buffer: [],
    };
    this.ensureSlotTimer(state, slotMs);
    return {
      activeActionHash: payload.actionHash,
      activeOrigin: payload.origin,
      framesEmitted: 0,
      pendingFrame: null,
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

  private shouldBindAssistedEvent(active: ActiveActionState, event: PageEvent): boolean {
    const isAssisted = active.origin === 'assisted';
    const matchesTab =
      active.firstEventAt === null || !active.tabId || active.tabId === event.tabId;
    return isAssisted && matchesTab;
  }

  private bindAssistedEvent(active: ActiveActionState, event: PageEvent): PageEvent {
    active.tabId = active.firstEventAt === null ? event.tabId : (active.tabId ?? event.tabId);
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
    const isAssistedMatch = Boolean(current && this.shouldBindAssistedEvent(current, event));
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
        tabId: event.tabId,
        firstEventAt: null,
        framesEmitted: 0,
        maxFrames: FRAME_WINDOW_MAX_FRAMES,
        slotMs: FRAME_WINDOW_SLOT_MS,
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
    const withinFrames = active.framesEmitted < active.maxFrames;
    let patch: Partial<FrameWindowBody>;

    if (withinFrames) {
      active.buffer = [...active.buffer, bound.boundEvent].slice(-FRAME_WINDOW_MAX_EVENTS_PER_FRAME);
      this.ensureSlotTimer(state, active.slotMs);
      patch = {
        activeActionHash: active.actionHash,
        activeOrigin: active.origin,
        framesEmitted: active.framesEmitted,
        pendingFrame: null,
        pendingActionClosed: bound.closed,
      };
    } else {
      this.clearSlotTimer(state);
      state.activeAction = null;
      const closed = this.recordClosedAction(state, active, 'max_frames');
      patch = {
        activeActionHash: null,
        activeOrigin: null,
        framesEmitted: 0,
        pendingFrame: null,
        pendingActionClosed: closed,
      };
    }

    return patch;
  }

  private applyIngestEvent(event: PageEvent): Partial<FrameWindowBody> | null {
    const state = this.getOrCreateRuntime();
    const isClosed = state.closedHashes.includes(event.actionHash);
    let patch: Partial<FrameWindowBody> | null = null;
    if (!isClosed) {
      const bound = this.resolveBoundAction(state, event);
      patch = this.enqueueIntoBoundAction(state, bound, Date.now());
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
    const reachedMax = active.framesEmitted >= active.maxFrames;
    let patch: Partial<FrameWindowBody>;

    if (reachedMax) {
      this.clearSlotTimer(state);
      state.activeAction = null;
      const closed = this.recordClosedAction(state, active, 'max_frames');
      patch = {
        activeActionHash: null,
        activeOrigin: null,
        framesEmitted: active.framesEmitted,
        pendingFrame: frame,
        pendingActionClosed: closed,
      };
    } else {
      this.ensureSlotTimer(state, active.slotMs);
      patch = {
        activeActionHash: active.actionHash,
        activeOrigin: active.origin,
        framesEmitted: active.framesEmitted,
        pendingFrame: frame,
        pendingActionClosed: null,
      };
    }

    return patch;
  }

  private buildSlotFlushPatch(
    state: FrameRuntimeState,
    active: ActiveActionState,
  ): Partial<FrameWindowBody> {
    const events = [...active.buffer];
    active.buffer = [];
    let patch: Partial<FrameWindowBody>;

    if (events.length === 0) {
      this.clearSlotTimer(state);
      state.activeAction = null;
      const closed = this.recordClosedAction(state, active, 'expired');
      patch = {
        activeActionHash: null,
        activeOrigin: null,
        framesEmitted: 0,
        pendingFrame: null,
        pendingActionClosed: closed,
      };
    } else {
      patch = this.buildNonEmptySlotFlushPatch(state, active, events);
    }

    return patch;
  }

  @onDispositionPresent<FrameWindowFrameReady>('pendingFrame')
  private onFrameReadyPresent(frame: FrameWindowFrameReady): void {
    this.pulse(SignalType.FRAME_READY, frame);
  }

  @onDispositionPresent<FrameWindowActionClosed>('pendingActionClosed')
  private onActionClosedPresent(closed: FrameWindowActionClosed): void {
    this.pulse(SignalType.ACTION_CLOSED, closed);
  }
}

export default OffscreenFrameWindow;
