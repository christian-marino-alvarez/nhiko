import type { Signal } from '@christian-marino-alvarez/uca-core';
import { WindowsCapability } from '../base.mts';
import { ENGINE_CAPABILITY_ID, SignalType } from '../constants.mts';
import {
  createWindowSchema,
  getAllWindowsSchema,
  getCurrentWindowSchema,
  getWindowSchema,
  removeWindowSchema,
  updateWindowSchema,
} from '../schema.mts';
import type {
  BrowserWindow,
  CreateWindowPayload,
  GetAllWindowsPayload,
  GetCurrentWindowPayload,
  GetWindowPayload,
  RemoveWindowPayload,
  UpdateWindowPayload,
  WindowsError,
} from '../types.mts';

interface EngineWindowsRuntime {
  isListening: boolean;
  lastFocusWindowId: number | undefined;
  lastFocusTimestamp: number;
  onWindowCreatedListener: (win: chrome.windows.Window) => void;
  onWindowRemovedListener: (windowId: number) => void;
  onWindowFocusChangedListener: (windowId: number) => void;
}

const WINDOWS_RUNTIME = new WeakMap<EngineWindows, EngineWindowsRuntime>();

export class EngineWindows extends WindowsCapability {
  public static readonly __ID__: string = ENGINE_CAPABILITY_ID;
  private static activeOwner: EngineWindows | null = null;

  public constructor(id: string = ENGINE_CAPABILITY_ID) {
    super(id);
  }

  private getRuntime(): EngineWindowsRuntime {
    let rt = WINDOWS_RUNTIME.get(this);
    if (!rt) {
      rt = {
        isListening: false,
        lastFocusWindowId: undefined,
        lastFocusTimestamp: 0,
        onWindowCreatedListener: (win: chrome.windows.Window) => {
          const mapped = this.mapWindow(win);
          this.pulse(SignalType.ON_CREATED, mapped);
        },
        onWindowRemovedListener: (windowId: number) => {
          this.pulse(SignalType.ON_REMOVED, { windowId });
        },
        onWindowFocusChangedListener: (windowId: number) => {
          const state = WINDOWS_RUNTIME.get(this);
          const now = Date.now();
          const isDuplicateBurst =
            state !== undefined &&
            state.lastFocusWindowId === windowId &&
            now - state.lastFocusTimestamp < 50;
          if (!isDuplicateBurst && state) {
            state.lastFocusWindowId = windowId;
            state.lastFocusTimestamp = now;
            this.pulse(SignalType.ON_FOCUS_CHANGED, { windowId });
          }
        },
      };
      WINDOWS_RUNTIME.set(this, rt);
    }
    return rt;
  }

  protected override onInnervated(): void {
    this.start();
  }

  public override denervate(): void {
    this.stop();
    super.denervate();
  }

  private stopPreviousActiveOwner(): void {
    if (EngineWindows.activeOwner && EngineWindows.activeOwner !== this) {
      EngineWindows.activeOwner.stop();
    }
  }

  private clearActiveOwnerIfSelf(): void {
    if (EngineWindows.activeOwner === this) {
      EngineWindows.activeOwner = null;
    }
  }

  private start(): void {
    const rt = this.getRuntime();
    if (!rt.isListening && typeof chrome !== 'undefined' && chrome.windows) {
      this.stopPreviousActiveOwner();
      chrome.windows.onCreated.addListener(rt.onWindowCreatedListener);
      chrome.windows.onRemoved.addListener(rt.onWindowRemovedListener);
      chrome.windows.onFocusChanged.addListener(rt.onWindowFocusChangedListener);
      rt.isListening = true;
      EngineWindows.activeOwner = this;
    }
  }

  private stop(): void {
    const rt = WINDOWS_RUNTIME.get(this);
    if (rt?.isListening && typeof chrome !== 'undefined' && chrome.windows) {
      chrome.windows.onCreated.removeListener(rt.onWindowCreatedListener);
      chrome.windows.onRemoved.removeListener(rt.onWindowRemovedListener);
      chrome.windows.onFocusChanged.removeListener(rt.onWindowFocusChangedListener);
      rt.isListening = false;
      this.clearActiveOwnerIfSelf();
    }
  }

  private mapWindow(win: chrome.windows.Window): BrowserWindow {
    const mapped: BrowserWindow = {
      id: win.id,
      focused: Boolean(win.focused),
      top: win.top,
      left: win.left,
      width: win.width,
      height: win.height,
      tabs: win.tabs?.map((t) => ({
        id: t.id,
        windowId: t.windowId,
        index: t.index,
        url: t.url,
        title: t.title,
        active: t.active,
        pinned: t.pinned,
        status: t.status,
        favIconUrl: t.favIconUrl,
      })),
      incognito: Boolean(win.incognito),
      type: win.type as BrowserWindow['type'],
      state: win.state as BrowserWindow['state'],
      alwaysOnTop: Boolean(win.alwaysOnTop),
      sessionId: win.sessionId,
    };
    return mapped;
  }

  private emitError(operation: string, err: unknown): void {
    const message = err instanceof Error ? err.message : String(err);
    const payload: WindowsError = { operation, message };
    this.pulse(SignalType.ERROR, payload);
  }

  protected override async handleGet(signal: Signal<GetWindowPayload>): Promise<void> {
    const rawPayload = this.extractPayload(signal?.value);
    const parsed = getWindowSchema.safeParse(rawPayload);
    if (parsed.success && typeof chrome !== 'undefined' && chrome.windows) {
      try {
        const win = await chrome.windows.get(parsed.data.windowId, {
          populate: parsed.data.populate,
          windowTypes: parsed.data.windowTypes,
        });
        const mapped = this.mapWindow(win);
        this.pulse(SignalType.GOT, mapped);
      } catch (err) {
        this.emitError('get', err);
      }
    } else {
      const errorMsg = parsed.success ? 'chrome.windows unavailable' : parsed.error.message;
      this.emitError('get', errorMsg);
    }
    return;
  }

  protected override async handleGetCurrent(signal: Signal<GetCurrentWindowPayload>): Promise<void> {
    const rawPayload = this.extractPayload(signal?.value) ?? {};
    const parsed = getCurrentWindowSchema.safeParse(rawPayload);
    if (parsed.success && typeof chrome !== 'undefined' && chrome.windows) {
      try {
        const win = await chrome.windows.getCurrent({
          populate: parsed.data.populate,
          windowTypes: parsed.data.windowTypes,
        });
        const mapped = this.mapWindow(win);
        this.pulse(SignalType.CURRENT, mapped);
      } catch (err) {
        this.emitError('get-current', err);
      }
    } else {
      const errorMsg = parsed.success ? 'chrome.windows unavailable' : parsed.error.message;
      this.emitError('get-current', errorMsg);
    }
    return;
  }

  protected override async handleGetAll(signal: Signal<GetAllWindowsPayload>): Promise<void> {
    const rawPayload = this.extractPayload(signal?.value) ?? {};
    const parsed = getAllWindowsSchema.safeParse(rawPayload);
    if (parsed.success && typeof chrome !== 'undefined' && chrome.windows) {
      try {
        const wins = await chrome.windows.getAll({
          populate: parsed.data.populate ?? true,
          windowTypes: parsed.data.windowTypes,
        });
        const mapped = wins.map((w) => this.mapWindow(w));
        this.pulse(SignalType.ALL, mapped);
      } catch (err) {
        this.emitError('get-all', err);
      }
    } else {
      const errorMsg = parsed.success ? 'chrome.windows unavailable' : parsed.error.message;
      this.emitError('get-all', errorMsg);
    }
    return;
  }

  protected override async handleCreate(signal: Signal<CreateWindowPayload>): Promise<void> {
    const rawPayload = this.extractPayload(signal?.value) ?? {};
    const parsed = createWindowSchema.safeParse(rawPayload);
    if (parsed.success && typeof chrome !== 'undefined' && chrome.windows) {
      try {
        const win = await chrome.windows.create(parsed.data);
        const mapped = win ? this.mapWindow(win) : null;
        this.pulse(SignalType.CREATED, mapped);
      } catch (err) {
        this.emitError('create', err);
      }
    } else {
      const errorMsg = parsed.success ? 'chrome.windows unavailable' : parsed.error.message;
      this.emitError('create', errorMsg);
    }
    return;
  }

  protected override async handleUpdate(signal: Signal<UpdateWindowPayload>): Promise<void> {
    const rawPayload = this.extractPayload(signal?.value);
    const parsed = updateWindowSchema.safeParse(rawPayload);
    if (parsed.success && typeof chrome !== 'undefined' && chrome.windows) {
      try {
        const { windowId, ...updateInfo } = parsed.data;
        const win = await chrome.windows.update(windowId, updateInfo);
        const mapped = this.mapWindow(win);
        this.pulse(SignalType.UPDATED, mapped);
      } catch (err) {
        this.emitError('update', err);
      }
    } else {
      const errorMsg = parsed.success ? 'chrome.windows unavailable' : parsed.error.message;
      this.emitError('update', errorMsg);
    }
    return;
  }

  protected override async handleRemove(signal: Signal<RemoveWindowPayload>): Promise<void> {
    const rawPayload = this.extractPayload(signal?.value);
    const parsed = removeWindowSchema.safeParse(rawPayload);
    if (parsed.success && typeof chrome !== 'undefined' && chrome.windows) {
      try {
        await chrome.windows.remove(parsed.data.windowId);
        this.pulse(SignalType.REMOVED, { windowId: parsed.data.windowId });
      } catch (err) {
        this.emitError('remove', err);
      }
    } else {
      const errorMsg = parsed.success ? 'chrome.windows unavailable' : parsed.error.message;
      this.emitError('remove', errorMsg);
    }
    return;
  }
}

export default EngineWindows;
