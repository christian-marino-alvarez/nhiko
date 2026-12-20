import {
  Capability,
  onDispositionEqual,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { dispatchStorageChanged, onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine';
import { z } from 'zod';
import {
  DEFAULT_INTERACTION_PAGE_BODY,
  DataType,
  ENGINE_INTERACTION_PAGE_CAPABILITY_ID,
  INTERACTION_PAGE_AIM,
  INTERACTION_PAGE_ASSISTED_ACTION_TTL_MS,
  INTERACTION_PAGE_CLICK_SNAP_RADIUS_PX,
  INTERACTION_PAGE_CONFIRMATION_ARG_BY_TOOL,
  INTERACTION_PAGE_DEFAULT_SCROLL_AMOUNT,
  INTERACTION_PAGE_INTERNAL_SCHEMA_FIELDS,
  INTERACTION_PAGE_POST_ACTION_NAV_POLL_MS,
  INTERACTION_PAGE_POST_ACTION_NAV_PROBE_MS,
  INTERACTION_PAGE_POST_ACTION_NAV_TIMEOUT_MS,
  INTERACTION_PAGE_RUNTIME_EVENT_CHANNEL,
  INTERACTION_PAGE_RUNTIME_INSPECT_VIEWPORT_CHANNEL,
  INTERACTION_PAGE_SCROLL_RECENTER_THRESHOLD_PX,
  INTERACTION_PAGE_SCROLL_SETTLE_MS,
  INTERACTION_PAGE_SHARD_SCRIPT_PATH,
  INTERACTION_PAGE_SIGNAL_TO_TOOL,
  INTERACTION_PAGE_STORAGE_EVENTS,
  INTERACTION_PAGE_TOOL_ANNOTATIONS,
  INTERACTION_PAGE_TOOL_PRIORITIES,
  INTERACTION_PAGE_TOOL_SCOPES,
  INTERACTION_PAGE_TOOL_TO_SIGNAL,
  INTERACTION_PAGE_VIEWPORT_SCROLL_RATIO,
  InteractionPageTool,
  SignalType,
} from '../constants.mjs';
import {
  pageClickAtScript,
  pageDragDropScript,
  pageFillAtScript,
  pagePressKeyScript,
  pageScrollScript,
} from '../page-scripts.mjs';
import {
  clickAtPayloadSchema,
  dragDropPayloadSchema,
  fillAtPayloadSchema,
  inspectViewportPayloadSchema,
  interactionPageCallEnvelopeSchema,
  pressKeyPayloadSchema,
  rawShardPageEventSchema,
  scrollPayloadSchema,
  viewportInspectedResultSchema,
} from '../schema.mjs';
import type {
  InspectViewportPayload,
  InteractionPageBody,
  InteractionPageCallEnvelope,
  InteractionPageError,
  InteractionPagePendingDispatch,
  InteractionPageResult,
  InteractionPageToolName,
  PageEvent,
  ViewportInspectedResult,
} from '../types.mjs';

interface RuntimeBridgeState {
  messageListener: (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void,
  ) => void;
}

const RUNTIME_BRIDGE_MAP = new WeakMap<EngineInteractionPage, RuntimeBridgeState>();

export class EngineInteractionPage extends Capability<InteractionPageBody> {
  public static readonly __ID__: string = ENGINE_INTERACTION_PAGE_CAPABILITY_ID;
  public static readonly AIM: string = INTERACTION_PAGE_AIM;

  public static override disposition: Disposition<InteractionPageBody> = {
    aim: {
      description: INTERACTION_PAGE_AIM,
      body: { ...DEFAULT_INTERACTION_PAGE_BODY },
    },
    reactTo: [
      SignalType.CLICK_AT,
      SignalType.DRAG_DROP,
      SignalType.FILL_AT,
      SignalType.SCROLL,
      SignalType.PRESS_KEY,
      SignalType.INSPECT_VIEWPORT,
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      {
        signal: SignalType.CLICK_AT,
        type: DataType.CLICK_AT_PAYLOAD,
        schema: clickAtPayloadSchema,
        description:
          'Click the interactive element by eid, visible label (auto-scrolling into view with optional group fallback), or at normalized viewport coordinates (x, y in 0..1000)',
        handler: EngineInteractionPage.prototype.handleClickAt,
      },
      {
        signal: SignalType.DRAG_DROP,
        type: DataType.DRAG_DROP_PAYLOAD,
        schema: dragDropPayloadSchema,
        description:
          'Drag from normalized viewport coordinates (fromX, fromY in 0..1000) and drop at (toX, toY in 0..1000)',
        handler: EngineInteractionPage.prototype.handleDragDrop,
      },
      {
        signal: SignalType.FILL_AT,
        type: DataType.FILL_AT_PAYLOAD,
        schema: fillAtPayloadSchema,
        description:
          'Fill an input, editable field, or select dropdown by eid, visible label (auto-scrolling into view with optional group fallback), or at normalized viewport coordinates (x, y in 0..1000) with optional form submit',
        handler: EngineInteractionPage.prototype.handleFillAt,
      },
      {
        signal: SignalType.SCROLL,
        type: DataType.SCROLL_PAYLOAD,
        schema: scrollPayloadSchema,
        description:
          'Scroll the active page or a scrollable modal/drawer container (using optional x, y in 0..1000) by direction (down, up, top, bottom, or to with targetY, eid, or normalized (x, y) to center a visible element, card, or image) and optional pixel amount',
        handler: EngineInteractionPage.prototype.handleScroll,
      },
      {
        signal: SignalType.PRESS_KEY,
        type: DataType.PRESS_KEY_PAYLOAD,
        schema: pressKeyPayloadSchema,
        description:
          'Press a keyboard key (such as ArrowRight, ArrowLeft, Escape, or Enter) on the active page',
        handler: EngineInteractionPage.prototype.handlePressKey,
      },
      {
        signal: SignalType.INSPECT_VIEWPORT,
        type: DataType.INSPECT_VIEWPORT_PAYLOAD,
        schema: inspectViewportPayloadSchema,
        description: 'Inspect live viewportMap, pageControls, and outline for a http(s) tab',
        handler: EngineInteractionPage.prototype.handleInspectViewport,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Receive interaction.page.call commands from OffscreenToolDispatcherUca',
        handler: EngineInteractionPage.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      {
        signal: SignalType.RESULT,
        type: DataType.RESULT_PAYLOAD,
        description: 'Structured result envelope emitted after any page tool execution',
      },
      {
        signal: SignalType.EVENT,
        type: DataType.EVENT_PAYLOAD,
        description: 'Unified DOM page event envelope emitted by active tab observer shard',
      },
      {
        signal: SignalType.VIEWPORT_INSPECTED,
        type: DataType.VIEWPORT_INSPECTED_RESULT,
        description: 'Live viewport inspection result emitted after inspect-viewport',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        description: 'Error payload emitted when a page tool execution fails',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Publish interaction.page.{result,event,error,tools} via Session Storage',
      },
    ],
  };

  public constructor(id: string = EngineInteractionPage.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    this.registerRuntimeEventBridge();
    void this.injectOpenHttpTabsObserver();
    queueMicrotask(() => {
      this.updateDisposition({ ready: true });
    });
  }

  protected override onDenervated(): void {
    const existing = RUNTIME_BRIDGE_MAP.get(this);
    if (existing && typeof chrome !== 'undefined' && chrome.runtime?.onMessage?.removeListener) {
      chrome.runtime.onMessage.removeListener(existing.messageListener);
    }
    RUNTIME_BRIDGE_MAP.delete(this);
  }

  private handleClickAt(signal: Signal): void {
    const sanitized = this.stripNullEntries(signal?.value);
    const parsed = clickAtPayloadSchema.safeParse(sanitized);
    const trimmedEid = parsed.success ? (parsed.data.eid?.trim() ?? '') : '';
    const trimmedLabel = parsed.success ? (parsed.data.label?.trim() ?? '') : '';
    const hasPoint = Boolean(
      parsed.success && typeof parsed.data.x === 'number' && typeof parsed.data.y === 'number',
    );
    const hasTarget = Boolean(
      parsed.success && (trimmedEid.length > 0 || hasPoint || trimmedLabel.length > 0),
    );
    if (parsed.success && hasTarget) {
      const args = {
        ...(typeof parsed.data.x === 'number' ? { x: parsed.data.x } : {}),
        ...(typeof parsed.data.y === 'number' ? { y: parsed.data.y } : {}),
        ...(trimmedEid ? { eid: trimmedEid } : {}),
        ...(trimmedLabel ? { label: trimmedLabel } : {}),
        ...(parsed.data.group ? { group: parsed.data.group } : {}),
        ...(parsed.data.actionCategory ? { actionCategory: parsed.data.actionCategory } : {}),
        ...(parsed.data.confirmed ? { confirmed: true } : {}),
        snapRadiusPx: INTERACTION_PAGE_CLICK_SNAP_RADIUS_PX,
        ...(parsed.data.actionHash ? { actionHash: parsed.data.actionHash } : {}),
        assistedTtlMs: INTERACTION_PAGE_ASSISTED_ACTION_TTL_MS,
      };
      void this.executePageTool(
        InteractionPageTool.CLICK_AT,
        parsed.data.callId,
        parsed.data.tabId,
        pageClickAtScript,
        args,
      );
    } else {
      const errorMessage = !parsed.success
        ? parsed.error.message
        : 'eid, label, or both normalized (x, y) coordinates are required.';
      const patch = this.buildValidationErrorPatch(
        InteractionPageTool.CLICK_AT,
        signal?.value,
        errorMessage,
      );
      this.updateDisposition(patch);
    }
  }

  private handleDragDrop(signal: Signal): void {
    const sanitized = this.stripNullEntries(signal?.value);
    const parsed = dragDropPayloadSchema.safeParse(sanitized);
    if (parsed.success) {
      const args = {
        fromX: parsed.data.fromX,
        fromY: parsed.data.fromY,
        toX: parsed.data.toX,
        toY: parsed.data.toY,
        ...(parsed.data.label ? { label: parsed.data.label } : {}),
        steps: parsed.data.steps,
        snapRadiusPx: INTERACTION_PAGE_CLICK_SNAP_RADIUS_PX,
        ...(parsed.data.actionHash ? { actionHash: parsed.data.actionHash } : {}),
        assistedTtlMs: INTERACTION_PAGE_ASSISTED_ACTION_TTL_MS,
      };
      void this.executePageTool(
        InteractionPageTool.DRAG_DROP,
        parsed.data.callId,
        parsed.data.tabId,
        pageDragDropScript,
        args,
      );
    } else {
      const patch = this.buildValidationErrorPatch(
        InteractionPageTool.DRAG_DROP,
        signal?.value,
        parsed.error.message,
      );
      this.updateDisposition(patch);
    }
  }

  private handleFillAt(signal: Signal): void {
    const sanitized = this.stripNullEntries(signal?.value);
    const parsed = fillAtPayloadSchema.safeParse(sanitized);
    const trimmedEid = parsed.success ? (parsed.data.eid?.trim() ?? '') : '';
    const trimmedLabel = parsed.success ? (parsed.data.label?.trim() ?? '') : '';
    const hasPoint = Boolean(
      parsed.success && typeof parsed.data.x === 'number' && typeof parsed.data.y === 'number',
    );
    const hasTarget = Boolean(
      parsed.success && (trimmedEid.length > 0 || hasPoint || trimmedLabel.length > 0),
    );
    const validationError = !parsed.success
      ? parsed.error.message
      : !hasTarget
        ? 'eid, label, or both normalized (x, y) coordinates are required.'
        : parsed.data.submit && !parsed.data.confirmed
          ? 'Form submission requires explicit user confirmation (confirmed: true).'
          : '';
    if (validationError || !parsed.success) {
      const patch = this.buildValidationErrorPatch(
        InteractionPageTool.FILL_AT,
        signal?.value,
        validationError,
      );
      this.updateDisposition(patch);
    } else {
      const args = {
        ...(typeof parsed.data.x === 'number' ? { x: parsed.data.x } : {}),
        ...(typeof parsed.data.y === 'number' ? { y: parsed.data.y } : {}),
        ...(trimmedEid ? { eid: trimmedEid } : {}),
        ...(trimmedLabel ? { label: trimmedLabel } : {}),
        ...(parsed.data.group ? { group: parsed.data.group } : {}),
        ...(parsed.data.actionCategory ? { actionCategory: parsed.data.actionCategory } : {}),
        value: parsed.data.value,
        clearFirst: parsed.data.clearFirst,
        submit: parsed.data.submit,
        snapRadiusPx: INTERACTION_PAGE_CLICK_SNAP_RADIUS_PX,
        ...(parsed.data.actionHash ? { actionHash: parsed.data.actionHash } : {}),
        assistedTtlMs: INTERACTION_PAGE_ASSISTED_ACTION_TTL_MS,
      };
      void this.executePageTool(
        InteractionPageTool.FILL_AT,
        parsed.data.callId,
        parsed.data.tabId,
        pageFillAtScript,
        args,
      );
    }
  }

  private handleScroll(signal: Signal): void {
    const sanitized = this.stripNullEntries(signal?.value);
    const parsed = scrollPayloadSchema.safeParse(sanitized);
    const trimmedEid = parsed.success ? (parsed.data.eid?.trim() ?? '') : '';
    const hasPointTarget = Boolean(
      parsed.success && typeof parsed.data.x === 'number' && typeof parsed.data.y === 'number',
    );
    const hasToTarget = Boolean(
      parsed.success &&
        (typeof parsed.data.targetY === 'number' || trimmedEid.length > 0 || hasPointTarget),
    );
    const missingToTarget = Boolean(
      parsed.success && parsed.data.direction === 'to' && !hasToTarget,
    );
    if (parsed.success && !missingToTarget) {
      const args = {
        direction: parsed.data.direction,
        ...(typeof parsed.data.targetY === 'number' ? { targetY: parsed.data.targetY } : {}),
        ...(trimmedEid ? { eid: trimmedEid } : {}),
        recenterThresholdPx: INTERACTION_PAGE_SCROLL_RECENTER_THRESHOLD_PX,
        ...(typeof parsed.data.amount === 'number' ? { amount: parsed.data.amount } : {}),
        defaultAmount: INTERACTION_PAGE_DEFAULT_SCROLL_AMOUNT,
        viewportRatio: INTERACTION_PAGE_VIEWPORT_SCROLL_RATIO,
        behavior: parsed.data.behavior,
        settleMs: INTERACTION_PAGE_SCROLL_SETTLE_MS,
        ...(typeof parsed.data.x === 'number' ? { x: parsed.data.x } : {}),
        ...(typeof parsed.data.y === 'number' ? { y: parsed.data.y } : {}),
        ...(parsed.data.actionHash ? { actionHash: parsed.data.actionHash } : {}),
        assistedTtlMs: INTERACTION_PAGE_ASSISTED_ACTION_TTL_MS,
      };
      void this.executePageTool(
        InteractionPageTool.SCROLL,
        parsed.data.callId,
        parsed.data.tabId,
        pageScrollScript,
        args,
      );
    } else {
      const errorMessage = !parsed.success
        ? parsed.error.message
        : 'targetY, eid, or normalized (x, y) is required when direction is "to".';
      const patch = this.buildValidationErrorPatch(
        InteractionPageTool.SCROLL,
        signal?.value,
        errorMessage,
      );
      this.updateDisposition(patch);
    }
  }

  private handlePressKey(signal: Signal): void {
    const sanitized = this.stripNullEntries(signal?.value);
    const parsed = pressKeyPayloadSchema.safeParse(sanitized);
    if (parsed.success) {
      const args = {
        key: parsed.data.key,
        repeat: parsed.data.repeat,
        ...(parsed.data.actionHash ? { actionHash: parsed.data.actionHash } : {}),
        assistedTtlMs: INTERACTION_PAGE_ASSISTED_ACTION_TTL_MS,
      };
      void this.executePageTool(
        InteractionPageTool.PRESS_KEY,
        parsed.data.callId,
        parsed.data.tabId,
        pagePressKeyScript,
        args,
      );
    } else {
      const patch = this.buildValidationErrorPatch(
        InteractionPageTool.PRESS_KEY,
        signal?.value,
        parsed.error.message,
      );
      this.updateDisposition(patch);
    }
  }

  private handleInspectViewport(signal: Signal): void {
    const sanitized = this.stripNullEntries(signal?.value);
    const parsed = inspectViewportPayloadSchema.safeParse(sanitized);
    const rawRequestId =
      typeof sanitized.requestId === 'string' && sanitized.requestId.trim()
        ? sanitized.requestId.trim()
        : '';
    if (parsed.success) {
      void this.runInspectViewport(parsed.data);
    } else if (rawRequestId) {
      const basePatch = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...basePatch,
        pendingViewportInspected: {
          requestId: rawRequestId,
          ok: false,
          timestamp: Date.now(),
        },
      });
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    dispatchStorageChanged(this, signal);
  }

  private registerRuntimeEventBridge(): void {
    const existing = RUNTIME_BRIDGE_MAP.get(this);
    const hasRuntime = typeof chrome !== 'undefined' && Boolean(chrome.runtime?.onMessage);
    if (!existing && hasRuntime) {
      const messageListener = (
        message: unknown,
        sender: chrome.runtime.MessageSender,
        _sendResponse: (response?: unknown) => void,
      ): void => {
        const patch = this.buildIncomingRuntimeEventPatch(message, sender);
        if (patch) {
          this.updateDisposition(patch);
        }
      };
      RUNTIME_BRIDGE_MAP.set(this, { messageListener });
      chrome.runtime.onMessage.addListener(messageListener);
    }
  }

  private buildIncomingRuntimeEventPatch(
    message: unknown,
    sender: chrome.runtime.MessageSender,
  ): Partial<InteractionPageBody> | null {
    const envelope =
      message && typeof message === 'object' ? (message as Record<string, unknown>) : null;
    const isValidSender = Boolean(
      envelope &&
        envelope.channel === INTERACTION_PAGE_RUNTIME_EVENT_CHANNEL &&
        sender.id === chrome.runtime.id &&
        typeof sender.tab?.id === 'number' &&
        sender.tab.id > 0,
    );
    const parsed = isValidSender
      ? rawShardPageEventSchema.safeParse(envelope?.payload)
      : null;
    const isAssistedActionEvent = Boolean(
      parsed?.success &&
        parsed.data.origin === 'assisted' &&
        parsed.data.actionHash.trim().length > 0,
    );
    const isAcceptedTab = Boolean(sender.tab?.active === true || isAssistedActionEvent);
    let patch: Partial<InteractionPageBody> | null = null;
    if (parsed && parsed.success && sender.tab?.id && isAcceptedTab) {
      const basePatch = this.buildClearedPendingSlotsPatch();
      patch = {
        ...basePatch,
        pendingEvent: {
          ...parsed.data,
          tabId: sender.tab.id,
          url: parsed.data.url || sender.tab.url || '',
          title: parsed.data.title || sender.tab.title || '',
        },
      };
    }
    return patch;
  }

  private async ensureTabObserver(tabId: number): Promise<void> {
    const hasScripting =
      typeof chrome !== 'undefined' && typeof chrome.scripting?.executeScript === 'function';
    if (hasScripting) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          files: [INTERACTION_PAGE_SHARD_SCRIPT_PATH],
        });
      } catch {
        // Ignore restricted/closed tabs
      }
    }
  }

  private async injectOpenHttpTabsObserver(): Promise<void> {
    const hasTabsQuery =
      typeof chrome !== 'undefined' && typeof chrome.tabs?.query === 'function';
    if (hasTabsQuery) {
      try {
        const tabs = await chrome.tabs.query({});
        const httpTabIds = tabs
          .filter((tab) => Boolean(tab.id && tab.url && /^https?:\/\//i.test(tab.url)))
          .map((tab) => tab.id as number);
        for (const tabId of httpTabIds) {
          await this.ensureTabObserver(tabId);
        }
      } catch {
        // Ignore restricted/closed tabs on startup
      }
    }
  }

  private async activateTargetTab(targetTab: {
    id: number;
    windowId?: number;
    active: boolean;
  }): Promise<void> {
    if (!targetTab.active && typeof chrome !== 'undefined' && chrome.tabs?.update) {
      await chrome.tabs.update(targetTab.id, { active: true });
    }
    if (
      !targetTab.active &&
      typeof targetTab.windowId === 'number' &&
      targetTab.windowId > 0 &&
      typeof chrome !== 'undefined' &&
      chrome.windows?.update
    ) {
      await chrome.windows.update(targetTab.windowId, { focused: true });
    }
  }

  private async waitMs(ms: number): Promise<void> {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  private async readTabRawSafe(tabId: number): Promise<chrome.tabs.Tab | undefined> {
    let tab: chrome.tabs.Tab | undefined;
    if (typeof chrome !== 'undefined' && typeof chrome.tabs?.get === 'function') {
      try {
        tab = await chrome.tabs.get(tabId);
      } catch {
        tab = undefined;
      }
    }
    return tab;
  }

  private async settlePostActionNavigation(
    tabId: number,
    preActionUrl: string,
  ): Promise<chrome.tabs.Tab | undefined> {
    await this.waitMs(INTERACTION_PAGE_POST_ACTION_NAV_PROBE_MS);
    let currentTab = await this.readTabRawSafe(tabId);
    const urlChanged = Boolean(preActionUrl && currentTab?.url && currentTab.url !== preActionUrl);
    const isLoading = currentTab?.status === 'loading';
    if (isLoading || urlChanged) {
      const deadline = Date.now() + INTERACTION_PAGE_POST_ACTION_NAV_TIMEOUT_MS;
      while (currentTab && currentTab.status === 'loading' && Date.now() < deadline) {
        await this.waitMs(INTERACTION_PAGE_POST_ACTION_NAV_POLL_MS);
        currentTab = await this.readTabRawSafe(tabId);
      }
      await this.ensureTabObserver(tabId);
    }
    return isLoading || urlChanged ? currentTab : undefined;
  }

  private async executePageTool<TArgs>(
    action: InteractionPageToolName,
    callId: string | undefined,
    requestedTabId: number | undefined,
    scriptFn: (args: TArgs) => unknown,
    scriptArgs: TArgs,
  ): Promise<void> {
    let patch: Partial<InteractionPageBody>;
    try {
      const targetTab = await this.resolveTargetTab(requestedTabId);
      await this.activateTargetTab(targetTab);
      await this.ensureTabObserver(targetTab.id);
      const injections = await chrome.scripting.executeScript({
        target: { tabId: targetTab.id },
        func: scriptFn as (...args: unknown[]) => unknown,
        args: [scriptArgs],
      });
      const data = (injections[0]?.result ?? {}) as Record<string, unknown>;
      const actionOk = this.resolveActionOk(action, data);
      const isClickOrFill =
        action === InteractionPageTool.CLICK_AT || action === InteractionPageTool.FILL_AT;
      const settledTab =
        actionOk && isClickOrFill
          ? await this.settlePostActionNavigation(targetTab.id, targetTab.url ?? '')
          : undefined;
      const finalData = settledTab
        ? {
            ...data,
            ...(settledTab.url ? { url: settledTab.url } : {}),
            ...(settledTab.title ? { title: settledTab.title } : {}),
          }
        : data;
      const finalUrl = settledTab?.url ?? targetTab.url;
      const finalTitle = settledTab?.title ?? targetTab.title;
      patch = this.buildResultPatch(action, callId, targetTab.id, finalUrl, finalTitle, finalData);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      patch = this.buildExecutionErrorPatch(action, callId, requestedTabId, message);
    }
    this.updateDisposition(patch);
  }

  private async resolveTabById(requestedTabId?: number): Promise<chrome.tabs.Tab | undefined> {
    let candidate: chrome.tabs.Tab | undefined;
    if (typeof requestedTabId === 'number' && requestedTabId > 0) {
      try {
        candidate = await chrome.tabs.get(requestedTabId);
      } catch {
        candidate = undefined;
      }
    }
    const isHttp = Boolean(candidate?.url && /^https?:\/\//i.test(candidate.url));
    return isHttp ? candidate : undefined;
  }

  private async resolveTargetTab(
    requestedTabId?: number,
  ): Promise<{ id: number; windowId?: number; url?: string; title?: string; active: boolean }> {
    let resolved = await this.resolveTabById(requestedTabId);
    if (!resolved) {
      const activeTabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      resolved = activeTabs.find((tab) => Boolean(tab.id && tab.url && /^https?:\/\//i.test(tab.url)));
    }
    if (!resolved) {
      const allActiveTabs = await chrome.tabs.query({ active: true });
      resolved = allActiveTabs.find((tab) => Boolean(tab.id && tab.url && /^https?:\/\//i.test(tab.url)));
    }
    if (!resolved?.id) {
      throw new Error('No active http(s) tab available for page interaction.');
    }
    return {
      id: resolved.id,
      ...(typeof resolved.windowId === 'number' ? { windowId: resolved.windowId } : {}),
      ...(resolved.url ? { url: resolved.url } : {}),
      ...(resolved.title ? { title: resolved.title } : {}),
      active: Boolean(resolved.active),
    };
  }

  private resolveActionOk(action: InteractionPageToolName, data: Record<string, unknown>): boolean {
    let ok = true;
    switch (action) {
      case InteractionPageTool.CLICK_AT:
        ok = Boolean(data.clicked);
        break;
      case InteractionPageTool.DRAG_DROP:
        ok = Boolean(data.dragged);
        break;
      case InteractionPageTool.FILL_AT:
        ok = Boolean(data.filled);
        break;
      case InteractionPageTool.SCROLL:
        ok = Boolean(data.scrolled);
        break;
      case InteractionPageTool.PRESS_KEY:
        ok = Boolean(data.pressed);
        break;
      default:
        ok = true;
        break;
    }
    return ok;
  }

  private summarizeActionResult(
    action: InteractionPageToolName,
    data: Record<string, unknown>,
  ): string {
    const title = typeof data.title === 'string' ? data.title : '';
    const url = typeof data.url === 'string' ? data.url : '';
    const ok = this.resolveActionOk(action, data);
    const reason = typeof data.reason === 'string' ? data.reason.trim() : '';
    const reasonSuffix = !ok && reason ? ` (${reason})` : '';
    let baseSummary = `${action} executed`;
    if (title || url) {
      baseSummary = `${action} on ${title || url}`;
    }
    return `${baseSummary}${reasonSuffix}`;
  }

  private isNavigableHttpUrl(url?: string): boolean {
    const valid = Boolean(url && /^https?:\/\//i.test(url));
    return valid;
  }

  private async findActiveHttpTab(): Promise<chrome.tabs.Tab | undefined> {
    const canQuery = typeof chrome !== 'undefined' && typeof chrome.tabs?.query === 'function';
    const primaryTabs = canQuery
      ? await chrome.tabs.query({ active: true, lastFocusedWindow: true })
      : [];
    let resolved = primaryTabs.find((item) => Boolean(item.id && this.isNavigableHttpUrl(item.url)));
    if (!resolved && canQuery) {
      const fallbackTabs = await chrome.tabs.query({ active: true });
      resolved = fallbackTabs.find((item) => Boolean(item.id && this.isNavigableHttpUrl(item.url)));
    }
    return resolved;
  }

  private async resolveInspectTargetTab(
    requestedTabId?: number,
  ): Promise<chrome.tabs.Tab | undefined> {
    let tab: chrome.tabs.Tab | undefined;
    if (typeof requestedTabId === 'number' && requestedTabId > 0) {
      tab = await this.resolveTabById(requestedTabId);
    } else {
      tab = await this.findActiveHttpTab();
    }
    return tab;
  }

  private async sendInspectViewportMessageOnce(tabId: number): Promise<unknown> {
    let response: unknown = null;
    if (typeof chrome !== 'undefined' && typeof chrome.tabs?.sendMessage === 'function') {
      response = await chrome.tabs.sendMessage(tabId, {
        channel: INTERACTION_PAGE_RUNTIME_INSPECT_VIEWPORT_CHANNEL,
      });
    }
    return response;
  }

  private async requestShardViewportSnapshot(
    tabId: number,
  ): Promise<Record<string, unknown> | null> {
    let response: unknown = null;
    try {
      response = await this.sendInspectViewportMessageOnce(tabId);
    } catch {
      try {
        await this.ensureTabObserver(tabId);
        response = await this.sendInspectViewportMessageOnce(tabId);
      } catch {
        response = null;
      }
    }
    const normalized =
      response && typeof response === 'object' ? (response as Record<string, unknown>) : null;
    return normalized;
  }

  private buildViewportInspectedResult(
    requestId: string,
    targetTab: chrome.tabs.Tab | undefined,
    rawResponse: Record<string, unknown> | null,
  ): ViewportInspectedResult {
    const url =
      typeof rawResponse?.url === 'string' && rawResponse.url ? rawResponse.url : targetTab?.url;
    const title =
      typeof rawResponse?.title === 'string' && rawResponse.title
        ? rawResponse.title
        : targetTab?.title;
    const candidate: Record<string, unknown> = {
      requestId,
      ok: Boolean(rawResponse?.ok),
      ...(url ? { url } : {}),
      ...(title ? { title } : {}),
      ...(typeof targetTab?.id === 'number' ? { tabId: targetTab.id } : {}),
      ...(rawResponse?.viewportMap ? { viewportMap: rawResponse.viewportMap } : {}),
      ...(rawResponse?.pageControls ? { pageControls: rawResponse.pageControls } : {}),
      ...(rawResponse?.outline ? { outline: rawResponse.outline } : {}),
      timestamp: Date.now(),
    };
    const parsed = viewportInspectedResultSchema.safeParse(candidate);
    const result: ViewportInspectedResult = parsed.success
      ? parsed.data
      : {
          requestId,
          ok: false,
          ...(url ? { url } : {}),
          ...(title ? { title } : {}),
          ...(typeof targetTab?.id === 'number' ? { tabId: targetTab.id } : {}),
          timestamp: Date.now(),
        };
    return result;
  }

  private async runInspectViewport(payload: InspectViewportPayload): Promise<void> {
    let result: ViewportInspectedResult;
    try {
      const targetTab = await this.resolveInspectTargetTab(payload.tabId);
      const canInspect = Boolean(targetTab?.id && this.isNavigableHttpUrl(targetTab.url));
      const rawResponse =
        canInspect && targetTab?.id
          ? await this.requestShardViewportSnapshot(targetTab.id)
          : null;
      result = this.buildViewportInspectedResult(payload.requestId, targetTab, rawResponse);
    } catch {
      result = {
        requestId: payload.requestId,
        ok: false,
        timestamp: Date.now(),
      };
    }
    const basePatch = this.buildClearedPendingSlotsPatch();
    const patch: Partial<InteractionPageBody> = {
      ...basePatch,
      pendingViewportInspected: result,
    };
    this.updateDisposition(patch);
  }

  private buildClearedPendingSlotsPatch(): Partial<InteractionPageBody> {
    return {
      pendingCallDispatch: null,
      pendingInspectViewport: null,
      pendingViewportInspected: null,
      pendingResult: null,
      pendingEvent: null,
      pendingError: null,
    };
  }

  private buildResultPatch(
    action: InteractionPageToolName,
    callId: string | undefined,
    tabId: number,
    tabUrl: string | undefined,
    tabTitle: string | undefined,
    data: Record<string, unknown>,
  ): Partial<InteractionPageBody> {
    const ok = this.resolveActionOk(action, data);
    const summary = this.summarizeActionResult(action, data);
    const url = typeof data.url === 'string' ? data.url : tabUrl;
    const title = typeof data.title === 'string' ? data.title : tabTitle;
    const basePatch = this.buildClearedPendingSlotsPatch();
    return {
      ...basePatch,
      pendingResult: {
        ...(callId ? { callId } : {}),
        action,
        ok,
        data,
        summary,
        ...(url ? { url } : {}),
        ...(title ? { title } : {}),
        tabId,
        timestamp: Date.now(),
      },
    };
  }

  private buildValidationErrorPatch(
    action: InteractionPageToolName,
    rawPayload: unknown,
    message: string,
  ): Partial<InteractionPageBody> {
    const rawObj =
      rawPayload && typeof rawPayload === 'object' ? (rawPayload as Record<string, unknown>) : {};
    const callId = typeof rawObj.callId === 'string' ? rawObj.callId : undefined;
    const tabId = typeof rawObj.tabId === 'number' ? rawObj.tabId : undefined;
    return this.buildExecutionErrorPatch(action, callId, tabId, `Invalid payload: ${message}`);
  }

  private buildExecutionErrorPatch(
    action: string | undefined,
    callId: string | undefined,
    tabId: number | undefined,
    message: string,
  ): Partial<InteractionPageBody> {
    const basePatch = this.buildClearedPendingSlotsPatch();
    return {
      ...basePatch,
      pendingError: {
        ...(callId ? { callId } : {}),
        ...(action ? { action } : {}),
        operation: action ?? 'interaction.page.call',
        message,
        ...(tabId !== undefined ? { tabId } : {}),
        timestamp: Date.now(),
      },
    };
  }

  private buildCallDispatchPatch(
    envelope: InteractionPageCallEnvelope,
  ): Partial<InteractionPageBody> | null {
    const rawTool = (envelope.name ?? envelope.tool ?? '').trim();
    const callId = envelope.callId;
    const recent = this.body?.recentCallIds ?? [];
    const isDuplicateCall = Boolean(
      callId && (callId === this.body?.lastProcessedCallId || recent.includes(callId)),
    );
    const nextRecent = callId ? [...recent, callId].slice(-16) : recent;
    const signal = !isDuplicateCall
      ? INTERACTION_PAGE_TOOL_TO_SIGNAL[rawTool as keyof typeof INTERACTION_PAGE_TOOL_TO_SIGNAL]
      : undefined;
    let patch: Partial<InteractionPageBody> | null = null;
    if (!isDuplicateCall && signal) {
      const basePatch = this.buildClearedPendingSlotsPatch();
      const rawArgs = envelope.args ?? envelope.arguments ?? {};
      patch = {
        ...basePatch,
        lastProcessedCallId: callId ?? null,
        ...(callId ? { recentCallIds: nextRecent } : {}),
        pendingCallDispatch: {
          signal,
          payload: {
            ...rawArgs,
            ...(callId ? { callId } : {}),
          },
        },
      };
    } else if (!isDuplicateCall) {
      patch = this.buildExecutionErrorPatch(
        rawTool || undefined,
        callId,
        undefined,
        `Unsupported interaction-page tool: ${rawTool || '(empty)'}`,
      );
    }
    return patch;
  }

  private buildInspectViewportDispatchPatch(
    rawPayload: unknown,
  ): Partial<InteractionPageBody> | null {
    const sanitized = this.stripNullEntries(rawPayload);
    const parsed = inspectViewportPayloadSchema.safeParse(sanitized);
    const rawRequestId =
      typeof sanitized.requestId === 'string' && sanitized.requestId.trim()
        ? sanitized.requestId.trim()
        : '';
    let patch: Partial<InteractionPageBody> | null = null;
    if (parsed.success) {
      const basePatch = this.buildClearedPendingSlotsPatch();
      patch = {
        ...basePatch,
        pendingInspectViewport: parsed.data,
      };
    } else if (rawRequestId) {
      const basePatch = this.buildClearedPendingSlotsPatch();
      patch = {
        ...basePatch,
        pendingViewportInspected: {
          requestId: rawRequestId,
          ok: false,
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  private stripNullEntries(raw: unknown): Record<string, unknown> {
    const isPlainObject = Boolean(raw && typeof raw === 'object' && !Array.isArray(raw));
    const rawEntries = isPlainObject ? Object.entries(raw as Record<string, unknown>) : [];
    const nonNullEntries = rawEntries.filter(([, value]) => value !== null && value !== undefined);
    const cleaned = Object.fromEntries(nonNullEntries);
    return cleaned;
  }

  private filterPublicSchemaProperties(
    rawProps: Record<string, unknown>,
    hiddenSet: ReadonlySet<string>,
  ): Record<string, unknown> {
    const filtered: Record<string, unknown> = {};
    const entries = Object.entries(rawProps);
    for (const [key, propValue] of entries) {
      if (!hiddenSet.has(key)) {
        filtered[key] = propValue;
      }
    }
    return filtered;
  }

  private buildPublicToolInputSchema(schema: z.ZodType): Record<string, unknown> {
    const rawJsonSchema = z.toJSONSchema(schema, { io: 'input' }) as Record<string, unknown>;
    const {
      $schema: _ignored,
      properties: rawPropsValue,
      required: rawRequiredValue,
      ...rest
    } = rawJsonSchema;
    const hiddenSet = new Set<string>(INTERACTION_PAGE_INTERNAL_SCHEMA_FIELDS);
    const rawProps =
      rawPropsValue && typeof rawPropsValue === 'object' && !Array.isArray(rawPropsValue)
        ? (rawPropsValue as Record<string, unknown>)
        : null;
    const filteredProps = rawProps ? this.filterPublicSchemaProperties(rawProps, hiddenSet) : null;
    const rawRequired = Array.isArray(rawRequiredValue) ? rawRequiredValue : [];
    const filteredRequired = rawRequired.filter(
      (field): field is string => typeof field === 'string' && !hiddenSet.has(field),
    );
    const sanitized: Record<string, unknown> = {
      ...rest,
      ...(filteredProps ? { properties: filteredProps } : {}),
      ...(filteredRequired.length > 0 ? { required: filteredRequired } : {}),
    };
    return sanitized;
  }

  private buildToolsCatalog(): Record<string, unknown> {
    const inputs = EngineInteractionPage.disposition.inputs ?? [];
    const pagePorts = inputs.filter((port) =>
      Object.prototype.hasOwnProperty.call(INTERACTION_PAGE_SIGNAL_TO_TOOL, port.signal),
    );
    const tools = pagePorts.map((port) => {
      const name = INTERACTION_PAGE_SIGNAL_TO_TOOL[
        port.signal as keyof typeof INTERACTION_PAGE_SIGNAL_TO_TOOL
      ] as InteractionPageToolName;
      const inputSchema = this.buildPublicToolInputSchema(port.schema as z.ZodType);
      const description = port.description ?? '';
      const annotations = INTERACTION_PAGE_TOOL_ANNOTATIONS[name];
      const priority = INTERACTION_PAGE_TOOL_PRIORITIES[name];
      const confirmArg = Object.prototype.hasOwnProperty.call(
        INTERACTION_PAGE_CONFIRMATION_ARG_BY_TOOL,
        name,
      )
        ? INTERACTION_PAGE_CONFIRMATION_ARG_BY_TOOL[
            name as keyof typeof INTERACTION_PAGE_CONFIRMATION_ARG_BY_TOOL
          ]
        : undefined;
      return {
        name,
        signal: port.signal,
        aim: description,
        description,
        inputSchema,
        annotations: { ...annotations },
        readOnly: annotations.readOnlyHint,
        ...(confirmArg ? { requiresConfirmationArg: confirmArg } : {}),
        scopes: [...INTERACTION_PAGE_TOOL_SCOPES],
        priority,
      };
    });
    return {
      id: ENGINE_INTERACTION_PAGE_CAPABILITY_ID,
      aim: INTERACTION_PAGE_AIM,
      domain: 'interaction-page',
      executor: 'dispatcher',
      resource: 'page',
      tools,
    };
  }

  @onStorageChanged<InteractionPageCallEnvelope>(INTERACTION_PAGE_STORAGE_EVENTS.CALL)
  private handleInteractionCallFromStorage(signal: Signal<InteractionPageCallEnvelope>): void {
    const parsed = interactionPageCallEnvelopeSchema.safeParse(signal?.value);
    const patch = parsed.success ? this.buildCallDispatchPatch(parsed.data) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  @onStorageChanged<InspectViewportPayload>(INTERACTION_PAGE_STORAGE_EVENTS.INSPECT_VIEWPORT)
  private handleInspectViewportFromStorage(signal: Signal<InspectViewportPayload>): void {
    const patch = this.buildInspectViewportDispatchPatch(signal?.value);
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  @onDispositionPresent<InteractionPagePendingDispatch>('pendingCallDispatch')
  private onPendingCallDispatchPresent(dispatch: InteractionPagePendingDispatch): void {
    this.pulse(dispatch.signal, dispatch.payload);
  }

  @onDispositionPresent<InspectViewportPayload>('pendingInspectViewport')
  private onInspectViewportPresent(payload: InspectViewportPayload): void {
    queueMicrotask(() => {
      void this.runInspectViewport(payload);
    });
  }

  @onDispositionPresent<ViewportInspectedResult>('pendingViewportInspected')
  private onViewportInspectedPresent(result: ViewportInspectedResult): void {
    this.pulse(SignalType.VIEWPORT_INSPECTED, result);
  }

  @onDispositionPresent<ViewportInspectedResult>('pendingViewportInspected')
  private onViewportInspectedPublishToStore(result: ViewportInspectedResult): void {
    this.pulse(CommunicationSignalType.SET, {
      event: INTERACTION_PAGE_STORAGE_EVENTS.VIEWPORT_INSPECTED,
      value: result,
    });
  }

  @onDispositionPresent<InteractionPageResult>('pendingResult')
  private onResultPresent(result: InteractionPageResult): void {
    this.pulse(SignalType.RESULT, result);
  }

  @onDispositionPresent<InteractionPageResult>('pendingResult')
  private onResultPublishToStore(result: InteractionPageResult): void {
    this.pulse(CommunicationSignalType.SET, {
      event: INTERACTION_PAGE_STORAGE_EVENTS.RESULT,
      value: result,
    });
  }

  @onDispositionPresent<PageEvent>('pendingEvent')
  private onEventPresent(event: PageEvent): void {
    this.pulse(SignalType.EVENT, event);
  }

  @onDispositionPresent<PageEvent>('pendingEvent')
  private onEventPublishToStore(event: PageEvent): void {
    this.pulse(CommunicationSignalType.SET, {
      event: INTERACTION_PAGE_STORAGE_EVENTS.EVENT,
      value: event,
    });
  }

  @onDispositionPresent<InteractionPageError>('pendingError')
  private onErrorPresent(error: InteractionPageError): void {
    this.pulse(SignalType.ERROR, error);
  }

  @onDispositionPresent<InteractionPageError>('pendingError')
  private onErrorPublishToStore(error: InteractionPageError): void {
    this.pulse(CommunicationSignalType.SET, {
      event: INTERACTION_PAGE_STORAGE_EVENTS.ERROR,
      value: error,
    });
  }

  @onDispositionEqual<boolean>('ready', true)
  private onReadyPublishTools(): void {
    const toolsCatalog = this.buildToolsCatalog();
    this.pulse(CommunicationSignalType.SET, {
      event: INTERACTION_PAGE_STORAGE_EVENTS.TOOLS,
      value: toolsCatalog,
    });
  }
}

export default EngineInteractionPage;
