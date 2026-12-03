import {
  type Disposition,
  type Signal,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine';
import { SidePanel } from '../base.mts';
import {
  DEFAULT_SIDE_PANEL_BODY,
  ENGINE_SIDE_PANEL_CAPABILITY_ID,
  SIDE_PANEL_CALL_DEDUPE_MS,
  SIDE_PANEL_DEFAULT_LANGUAGE,
  SIDE_PANEL_HOST_ELEMENT_ID,
  SIDE_PANEL_HTML_PATH,
  SIDE_PANEL_OPEN_DEDUPE_MS,
  SIDE_PANEL_OPEN_NATIVE_MESSAGE_TYPE,
  SIDE_PANEL_POST_OPEN_SYNC_COOLDOWN_MS,
  SIDE_PANEL_RUNTIME_MESSAGE_TYPE,
  SIDE_PANEL_SNAPSHOT_DEDUPE_MS,
  SIDE_PANEL_STATE_STORAGE_KEY,
  SIDE_PANEL_STORAGE_EVENTS,
  SIDE_PANEL_TOOL_TO_SIGNAL,
  SIDE_PANEL_USER_PROPERTIES_INDEX_KEY,
  SIDE_PANEL_USER_PROPERTY_DETAIL_PREFIX,
  SIDE_PANEL_USER_REQUIREMENTS_KEY,
  SignalType,
} from '../constants.mts';
import {
  closeDockedSidePanelScript,
  renderDockedSidePanelScript,
} from '../drawer-script.mts';
import { buildRequirementChips } from '../renderer.mts';
import {
  buildSidePanelToolsCatalog,
  parseSidePanelCall,
  summarizeSidePanelResultPayload,
} from '../helpers.mjs';
import {
  sidePanelClosePayloadSchema,
  sidePanelOpenPayloadSchema,
  sidePanelRatePayloadSchema,
  sidePanelRemovePayloadSchema,
  sidePanelSyncPayloadSchema,
} from '../schema.mts';
import {
  buildSidePanelPropertyItems,
  resolveSidePanelLabels,
  type RawStoredPropertyRecord,
  type RawStoredRequirements,
} from '../scoring.mts';
import type {
  SidePanelBody,
  SidePanelError,
  SidePanelPropertyItem,
  SidePanelResult,
  SidePanelState,
  SidePanelSyncPayload,
  SidePanelToolName,
} from '../types.mts';

interface SidePanelListeners {
  onUpdated: (tabId: number, changeInfo: { status?: string }, tab: chrome.tabs.Tab) => void;
  onActivated: (activeInfo: { tabId: number }) => void;
  onMessage: (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void,
  ) => boolean | void;
}

const sidePanelListeners = new WeakMap<EngineSidePanel, SidePanelListeners>();

interface SidePanelDedupeState {
  lastCallKey: string;
  lastCallAt: number;
  lastResultKey: string;
  lastResultAt: number;
  lastSnapshotKey: string;
  lastSnapshotAt: number;
  lastOpenedPropertyId: string;
  lastOpenedAt: number;
  lastOpenDispatchedAt: number;
}

const sidePanelDedupe = new WeakMap<EngineSidePanel, SidePanelDedupeState>();

function getSidePanelDedupe(host: EngineSidePanel): SidePanelDedupeState {
  let state = sidePanelDedupe.get(host);
  if (!state) {
    state = {
      lastCallKey: '',
      lastCallAt: 0,
      lastResultKey: '',
      lastResultAt: 0,
      lastSnapshotKey: '',
      lastSnapshotAt: 0,
      lastOpenedPropertyId: '',
      lastOpenedAt: 0,
      lastOpenDispatchedAt: 0,
    };
    sidePanelDedupe.set(host, state);
  }
  return state;
}

export class EngineSidePanel extends SidePanel {
  public static override readonly __ID__: string = ENGINE_SIDE_PANEL_CAPABILITY_ID;

  public static override disposition: Disposition<SidePanelBody> = {
    ...SidePanel.disposition,
    aim: {
      description:
        'Manage hybrid lateral saved-properties side panel (auto-opening Shadow DOM docked drawer + native Chrome Side Panel sync) from Service Worker',
      body: { ...DEFAULT_SIDE_PANEL_BODY } as unknown as SidePanelBody,
    },
    reactTo: [
      ...(SidePanel.disposition.reactTo ?? []),
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      ...(SidePanel.disposition.inputs ?? []),
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description:
          'React to side-panel.call commands from OffscreenDispatcherUca and user-data save_property events',
        handler: EngineSidePanel.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      ...(SidePanel.disposition.outputs ?? []),
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Publish side-panel.result, side-panel.error, and side-panel.state over Session Storage',
      },
    ],
  };

  public constructor(id: string = EngineSidePanel.__ID__) {
    super(id);
  }

  private detachListeners(): void {
    const existing = sidePanelListeners.get(this);
    if (existing && typeof chrome !== 'undefined') {
      chrome.tabs?.onUpdated?.removeListener(existing.onUpdated);
      chrome.tabs?.onActivated?.removeListener(existing.onActivated);
      chrome.runtime?.onMessage?.removeListener(existing.onMessage);
      sidePanelListeners.delete(this);
    }
  }

  protected override onInnervated(): void {
    this.detachListeners();
    if (typeof chrome !== 'undefined') {
      try {
        void chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: false }).catch(() => {});
        void chrome.sidePanel
          ?.setOptions?.({ path: SIDE_PANEL_HTML_PATH, enabled: true })
          .catch(() => {});
      } catch {
        // Ignore if sidePanel API is unavailable
      }

      const onUpdated: SidePanelListeners['onUpdated'] = (tabId, changeInfo, tab) => {
        if (
          this.body?.isOpen &&
          changeInfo.status === 'complete' &&
          tab?.active &&
          tab.url &&
          /^https?:\/\//i.test(tab.url)
        ) {
          void this.reinjectIfOpenOnTab(tabId);
        }
      };

      const onActivated: SidePanelListeners['onActivated'] = (activeInfo) => {
        if (this.body?.isOpen) {
          void chrome.tabs
            .get(activeInfo.tabId)
            .then((tab) => {
              if (tab?.id && tab.url && /^https?:\/\//i.test(tab.url)) {
                void this.reinjectIfOpenOnTab(tab.id);
              }
            })
            .catch(() => {});
        }
      };

      const onMessage: SidePanelListeners['onMessage'] = (message, sender, sendResponse) => {
        const msg = (message ?? {}) as {
          type?: string;
          action?: string;
          propertyId?: string;
          rating?: number | null;
          windowId?: number;
        };
        let handledAsync = false;

        const reply = (payload: Record<string, unknown>): void => {
          if (typeof sendResponse === 'function') {
            sendResponse(payload);
          }
        };

        if (msg.type === SIDE_PANEL_OPEN_NATIVE_MESSAGE_TYPE) {
          handledAsync = true;
          void this.openNativeSidePanel(msg.windowId ?? sender?.tab?.windowId)
            .then((opened) => reply({ ok: opened }))
            .catch((err) => reply({ ok: false, error: String(err) }));
        } else if (msg.type === SIDE_PANEL_RUNTIME_MESSAGE_TYPE) {
          handledAsync = true;
          void this.handleUiMessageAction(msg)
            .then((ok) => reply({ ok }))
            .catch((err) => reply({ ok: false, error: String(err) }));
        }

        return handledAsync;
      };

      chrome.tabs?.onUpdated?.addListener(onUpdated);
      chrome.tabs?.onActivated?.addListener(onActivated);
      chrome.runtime?.onMessage?.addListener(onMessage);
      sidePanelListeners.set(this, { onUpdated, onActivated, onMessage });
      this.updateDisposition({
        toolsPublishEventId: (this.body?.toolsPublishEventId ?? 0) + 1,
      });
    }
  }

  protected override onDenervated(): void {
    this.detachListeners();
  }

  private async openNativeSidePanel(explicitWindowId?: number): Promise<boolean> {
    let opened = false;
    if (typeof chrome !== 'undefined' && typeof chrome.sidePanel?.open === 'function') {
      opened = await this.tryOpenNativePanelOnWindow(explicitWindowId);
    }
    if (!opened) {
      await this.executeOpen({});
      opened = true;
    }
    return opened;
  }

  private async tryOpenNativePanelOnWindow(explicitWindowId?: number): Promise<boolean> {
    let opened = false;
    try {
      const targetWindowId = await this.resolveNativePanelWindowId(explicitWindowId);
      if (targetWindowId) {
        await chrome.sidePanel.open({ windowId: targetWindowId });
        opened = true;
      }
    } catch (err) {
      console.warn('[EngineSidePanel] ⚠️ chrome.sidePanel.open failed, falling back to docked drawer:', err);
    }
    return opened;
  }

  private async resolveNativePanelWindowId(explicitWindowId?: number): Promise<number | undefined> {
    let targetWindowId = explicitWindowId;
    if (!targetWindowId && chrome.windows?.getLastFocused) {
      const win = await chrome.windows.getLastFocused({ windowTypes: ['normal'] });
      targetWindowId = win?.id;
    }
    return targetWindowId;
  }

  private async handleUiMessageAction(msg: {
    action?: string;
    propertyId?: string;
    rating?: number | null;
  }): Promise<boolean> {
    let ok = false;
    const propertyId = typeof msg.propertyId === 'string' ? msg.propertyId.trim() : '';

    switch (msg.action) {
      case 'close':
        await this.executeClose({ reason: 'user-closed-drawer' });
        ok = true;
        break;
      case 'rate':
        if (propertyId) {
          await this.executeRate({
            propertyId,
            rating: msg.rating === null ? null : Number(msg.rating),
          });
          ok = true;
        }
        break;
      case 'remove':
        if (propertyId) {
          await this.executeRemove({ propertyId });
          ok = true;
        }
        break;
      default:
        break;
    }
    return ok;
  }

  private async loadStoredDataset(language?: string): Promise<{
    items: SidePanelPropertyItem[];
    requirements: RawStoredRequirements | null;
  }> {
    const stored =
      typeof chrome !== 'undefined' && chrome.storage?.local
        ? await this.readStoredIndexAndDetails()
        : { rawProperties: [] as RawStoredPropertyRecord[], requirements: null, detailsById: {} };

    const items = buildSidePanelPropertyItems(
      stored.rawProperties,
      stored.requirements,
      language ?? this.body?.language ?? SIDE_PANEL_DEFAULT_LANGUAGE,
      stored.detailsById,
    );

    return { items, requirements: stored.requirements };
  }

  private async readStoredIndexAndDetails(): Promise<{
    rawProperties: RawStoredPropertyRecord[];
    requirements: RawStoredRequirements | null;
    detailsById: Record<string, { notes?: string; description?: string; pros?: string[]; cons?: string[] }>;
  }> {
    let rawProperties: RawStoredPropertyRecord[] = [];
    let requirements: RawStoredRequirements | null = null;
    let detailsById: Record<
      string,
      { notes?: string; description?: string; pros?: string[]; cons?: string[] }
    > = {};

    try {
      const stored = await chrome.storage.local.get([
        SIDE_PANEL_USER_PROPERTIES_INDEX_KEY,
        SIDE_PANEL_USER_REQUIREMENTS_KEY,
      ]);
      if (Array.isArray(stored[SIDE_PANEL_USER_PROPERTIES_INDEX_KEY])) {
        rawProperties = stored[SIDE_PANEL_USER_PROPERTIES_INDEX_KEY] as RawStoredPropertyRecord[];
      }
      if (
        stored[SIDE_PANEL_USER_REQUIREMENTS_KEY] &&
        typeof stored[SIDE_PANEL_USER_REQUIREMENTS_KEY] === 'object'
      ) {
        requirements = stored[SIDE_PANEL_USER_REQUIREMENTS_KEY] as RawStoredRequirements;
      }
      detailsById = await this.readStoredPropertyDetailsMap(rawProperties);
    } catch (err) {
      console.warn('[EngineSidePanel] ⚠️ Failed to load properties from storage.local:', err);
    }

    return { rawProperties, requirements, detailsById };
  }

  private async readStoredPropertyDetailsMap(
    rawProperties: RawStoredPropertyRecord[],
  ): Promise<
    Record<string, { notes?: string; description?: string; pros?: string[]; cons?: string[] }>
  > {
    const detailsById: Record<
      string,
      { notes?: string; description?: string; pros?: string[]; cons?: string[] }
    > = {};
    const sliced = rawProperties.slice(0, 30);
    const detailKeys = sliced.map((prop) => `${SIDE_PANEL_USER_PROPERTY_DETAIL_PREFIX}${prop.id}`);

    const detailMap = detailKeys.length > 0 ? await chrome.storage.local.get(detailKeys) : {};
    for (const prop of sliced) {
      const detail = detailMap[`${SIDE_PANEL_USER_PROPERTY_DETAIL_PREFIX}${prop.id}`] as
        | { notes?: string; description?: string; pros?: string[]; cons?: string[] }
        | undefined;
      if (detail && typeof detail === 'object') {
        detailsById[prop.id] = detail;
      }
    }
    return detailsById;
  }

  private async persistState(state: SidePanelState): Promise<void> {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      try {
        await chrome.storage.local.set({ [SIDE_PANEL_STATE_STORAGE_KEY]: state });
      } catch {
        // Ignore storage errors
      }
    }
  }

  private async resolveTargetHttpTabId(explicitTabId?: number): Promise<number | null> {
    let targetTabId: number | null = null;
    if (typeof chrome !== 'undefined' && chrome.tabs) {
      const explicitResolved = await this.queryExplicitHttpTabId(explicitTabId);
      targetTabId = explicitResolved ?? (await this.queryFallbackHttpTabId());
    }
    return targetTabId;
  }

  private async queryExplicitHttpTabId(explicitTabId?: number): Promise<number | null> {
    let targetTabId: number | null = null;
    if (typeof explicitTabId === 'number' && explicitTabId > 0) {
      try {
        const tab = await chrome.tabs.get(explicitTabId);
        targetTabId = tab?.id && tab.url && /^https?:\/\//i.test(tab.url) ? tab.id : null;
      } catch {
        targetTabId = null;
      }
    }
    return targetTabId;
  }

  private async queryFallbackHttpTabId(): Promise<number | null> {
    const isHttp = (url?: string): boolean => Boolean(url && /^https?:\/\//i.test(url));
    let targetTabId: number | null = null;
    try {
      const focusedActive = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      const matchFocused = focusedActive.find((tab) => tab.id && isHttp(tab.url));
      const allActive = matchFocused?.id ? [] : await chrome.tabs.query({ active: true });
      const matchAny = allActive.find((tab) => tab.id && isHttp(tab.url));
      targetTabId = matchFocused?.id ?? matchAny?.id ?? null;
    } catch {
      targetTabId = null;
    }
    return targetTabId;
  }

  private async renderDockedDrawerOnTab(
    tabId: number,
    items: SidePanelPropertyItem[],
    requirements: RawStoredRequirements | null,
    highlightedPropertyId: string | null,
    language: string,
  ): Promise<boolean> {
    let rendered = false;
    if (typeof chrome !== 'undefined' && chrome.scripting?.executeScript) {
      try {
        const labels = resolveSidePanelLabels(language);
        const requirementChips = buildRequirementChips(requirements, language);
        const injections = await chrome.scripting.executeScript({
          target: { tabId },
          func: renderDockedSidePanelScript,
          args: [
            {
              hostElementId: SIDE_PANEL_HOST_ELEMENT_ID,
              runtimeMessageType: SIDE_PANEL_RUNTIME_MESSAGE_TYPE,
              highlightedPropertyId,
              labels,
              items,
              requirementChips,
            },
          ],
        });
        rendered = Boolean(injections[0]?.result?.rendered);
      } catch (err) {
        console.warn('[EngineSidePanel] ⚠️ Could not inject docked drawer on tab:', tabId, err);
      }
    }
    return rendered;
  }

  private async closeDockedDrawerOnAllHttpTabs(): Promise<void> {
    if (typeof chrome !== 'undefined' && chrome.tabs?.query && chrome.scripting?.executeScript) {
      try {
        const tabs = await chrome.tabs.query({});
        const httpTabs = tabs.filter((t) => t.id && t.url && /^https?:\/\//i.test(t.url));
        await Promise.all(
          httpTabs.map((t) =>
            chrome.scripting
              .executeScript({
                target: { tabId: t.id as number },
                func: closeDockedSidePanelScript,
                args: [{ hostElementId: SIDE_PANEL_HOST_ELEMENT_ID }],
              })
              .catch(() => {}),
          ),
        );
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  private async reinjectIfOpenOnTab(tabId: number): Promise<void> {
    if (this.body?.isOpen) {
      const lang = this.body.language || SIDE_PANEL_DEFAULT_LANGUAGE;
      const { items, requirements } = await this.loadStoredDataset(lang);
      await this.renderDockedDrawerOnTab(
        tabId,
        items,
        requirements,
        this.body.highlightedPropertyId ?? null,
        lang,
      );
    }
  }

  private buildUnifiedResultPatch(
    action: SidePanelToolName,
    ok: boolean,
    data: Record<string, unknown>,
    callId?: string,
  ): Partial<SidePanelBody> {
    const summary = summarizeSidePanelResultPayload(action, data);
    const resultPayload: SidePanelResult = {
      ...(callId ? { callId } : {}),
      action,
      ok,
      data,
      summary,
      timestamp: Date.now(),
    };
    return {
      lastAction: action,
      ...(callId ? { lastCallId: callId } : {}),
      pendingResult: resultPayload,
      resultEventId: (this.body?.resultEventId ?? 0) + 1,
      ...(callId
        ? {
            pendingStorePublish: {
              event: SIDE_PANEL_STORAGE_EVENTS.RESULT,
              value: resultPayload as unknown as Record<string, unknown>,
            },
            storePublishEventId: (this.body?.storePublishEventId ?? 0) + 1,
          }
        : {}),
    };
  }

  private buildErrorPatch(
    action: string,
    message: string,
    callId?: string,
  ): Partial<SidePanelBody> {
    const errPayload: SidePanelError = {
      ...(callId ? { callId } : {}),
      action,
      operation: action,
      message,
      timestamp: Date.now(),
    };
    return {
      lastAction: action,
      ...(callId ? { lastCallId: callId } : {}),
      pendingError: errPayload,
      errorEventId: (this.body?.errorEventId ?? 0) + 1,
      ...(callId
        ? {
            pendingStorePublish: {
              event: SIDE_PANEL_STORAGE_EVENTS.ERROR,
              value: errPayload as unknown as Record<string, unknown>,
            },
            storePublishEventId: (this.body?.storePublishEventId ?? 0) + 1,
          }
        : {}),
    };
  }

  private buildOpenResultData(
    items: SidePanelPropertyItem[],
    highlightedPropertyId: string | null,
    mode: 'docked' | 'native' | 'hybrid',
  ): Record<string, unknown> {
    return {
      isOpen: true,
      count: items.length,
      highlightedPropertyId,
      mode,
      properties: items.slice(0, 10).map((item) => ({
        id: item.id,
        title: item.title,
        price: item.price,
        zone: item.zone,
        effectiveRating: item.effectiveRating,
        matchScore: item.matchScore,
      })),
    };
  }

  private async executeOpen(input: {
    callId?: string;
    tabId?: number;
    windowId?: number;
    highlightPropertyId?: string;
    language?: string;
    openNative?: boolean;
  }): Promise<void> {
    const lang = input.language?.trim() || this.body?.language || SIDE_PANEL_DEFAULT_LANGUAGE;
    const { items, requirements } = await this.loadStoredDataset(lang);
    const highlighted =
      input.highlightPropertyId?.trim() ||
      (this.body?.isOpen ? (this.body.highlightedPropertyId ?? null) : null);
    const targetTabId = await this.resolveTargetHttpTabId(input.tabId);
    const dockedRendered =
      targetTabId !== null
        ? await this.renderDockedDrawerOnTab(targetTabId, items, requirements, highlighted, lang)
        : false;
    const nativeOpened = input.openNative
      ? await this.openNativeSidePanel(input.windowId)
      : false;
    const mode: 'docked' | 'native' | 'hybrid' =
      dockedRendered && nativeOpened ? 'hybrid' : nativeOpened ? 'native' : 'docked';

    const now = Date.now();
    const state: SidePanelState = {
      isOpen: true,
      language: lang,
      highlightedPropertyId: highlighted,
      items,
      requirements,
      updatedAt: now,
    };
    await this.persistState(state);

    const dedupe = getSidePanelDedupe(this);
    dedupe.lastOpenedPropertyId = highlighted ?? '';
    dedupe.lastOpenedAt = now;

    const openedResult = {
      ...(input.callId ? { callId: input.callId } : {}),
      isOpen: true,
      count: items.length,
      highlightedPropertyId: highlighted,
      ...(targetTabId !== null ? { tabId: targetTabId } : {}),
      mode,
      timestamp: now,
    };

    this.updateDisposition({
      isOpen: true,
      language: lang,
      highlightedPropertyId: highlighted,
      items,
      requirements,
      pendingOpened: openedResult,
      openedEventId: (this.body?.openedEventId ?? 0) + 1,
      ...this.buildUnifiedResultPatch(
        'open_saved_properties',
        true,
        this.buildOpenResultData(items, highlighted, mode),
        input.callId,
      ),
    });
  }

  private async executeClose(input: { callId?: string; reason?: string }): Promise<void> {
    await this.closeDockedDrawerOnAllHttpTabs();
    const dedupe = getSidePanelDedupe(this);
    dedupe.lastOpenedPropertyId = '';
    dedupe.lastOpenedAt = 0;
    dedupe.lastOpenDispatchedAt = 0;

    const lang = this.body?.language || SIDE_PANEL_DEFAULT_LANGUAGE;
    const items = this.body?.items ?? [];
    const requirements = this.body?.requirements ?? null;
    const state: SidePanelState = {
      isOpen: false,
      language: lang,
      highlightedPropertyId: null,
      items,
      requirements,
      updatedAt: Date.now(),
    };
    await this.persistState(state);

    const closedResult = {
      ...(input.callId ? { callId: input.callId } : {}),
      isOpen: false,
      ...(input.reason ? { reason: input.reason } : {}),
      timestamp: Date.now(),
    };

    this.updateDisposition({
      isOpen: false,
      highlightedPropertyId: null,
      pendingClosed: closedResult,
      closedEventId: (this.body?.closedEventId ?? 0) + 1,
      ...this.buildUnifiedResultPatch(
        'close_saved_properties',
        true,
        { isOpen: false, reason: input.reason ?? 'closed' },
        input.callId,
      ),
    });
  }

  private async executeRate(input: {
    propertyId: string;
    rating: number | null;
  }): Promise<void> {
    const lang = this.body?.language || SIDE_PANEL_DEFAULT_LANGUAGE;
    await this.persistPropertyRating(input.propertyId, input.rating);

    const { items, requirements } = await this.loadStoredDataset(lang);
    const updatedItem = items.find((item) => item.id === input.propertyId);
    const highlighted = this.body?.highlightedPropertyId ?? null;
    const state: SidePanelState = {
      isOpen: Boolean(this.body?.isOpen),
      language: lang,
      highlightedPropertyId: highlighted,
      items,
      requirements,
      updatedAt: Date.now(),
    };
    await this.persistState(state);
    await this.refreshOpenDrawerIfNeeded(Boolean(this.body?.isOpen), items, requirements, highlighted, lang);

    this.updateDisposition({
      items,
      requirements,
      pendingRated: {
        propertyId: input.propertyId,
        rating: input.rating,
        ...(updatedItem ? { effectiveRating: updatedItem.effectiveRating } : {}),
        timestamp: Date.now(),
      },
      ratedEventId: (this.body?.ratedEventId ?? 0) + 1,
    });
  }

  private async persistPropertyRating(propertyId: string, rating: number | null): Promise<void> {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      try {
        const stored = await chrome.storage.local.get(SIDE_PANEL_USER_PROPERTIES_INDEX_KEY);
        const list = Array.isArray(stored[SIDE_PANEL_USER_PROPERTIES_INDEX_KEY])
          ? (stored[SIDE_PANEL_USER_PROPERTIES_INDEX_KEY] as RawStoredPropertyRecord[])
          : [];
        const updatedList = list.map((prop) => {
          if (prop.id !== propertyId) return prop;
          const next = { ...prop, updatedAt: Date.now() };
          if (rating === null) {
            delete next.rating;
          } else {
            next.rating = rating;
          }
          return next;
        });
        await chrome.storage.local.set({ [SIDE_PANEL_USER_PROPERTIES_INDEX_KEY]: updatedList });
      } catch (err) {
        console.warn('[EngineSidePanel] ⚠️ Failed to persist property rating:', err);
      }
    }
  }

  private async refreshOpenDrawerIfNeeded(
    shouldRender: boolean,
    items: SidePanelPropertyItem[],
    requirements: RawStoredRequirements | null,
    highlighted: string | null,
    lang: string,
    explicitTabId?: number,
  ): Promise<void> {
    const targetTabId = shouldRender ? await this.resolveTargetHttpTabId(explicitTabId) : null;
    if (targetTabId !== null) {
      await this.renderDockedDrawerOnTab(targetTabId, items, requirements, highlighted, lang);
    }
  }

  private async executeRemove(input: { propertyId: string }): Promise<void> {
    const lang = this.body?.language || SIDE_PANEL_DEFAULT_LANGUAGE;
    await this.deletePropertyFromStorage(input.propertyId);

    const { items, requirements } = await this.loadStoredDataset(lang);
    const highlighted =
      this.body?.highlightedPropertyId === input.propertyId
        ? null
        : (this.body?.highlightedPropertyId ?? null);
    const state: SidePanelState = {
      isOpen: Boolean(this.body?.isOpen),
      language: lang,
      highlightedPropertyId: highlighted,
      items,
      requirements,
      updatedAt: Date.now(),
    };
    await this.persistState(state);
    await this.refreshOpenDrawerIfNeeded(Boolean(this.body?.isOpen), items, requirements, highlighted, lang);

    this.updateDisposition({
      items,
      requirements,
      highlightedPropertyId: highlighted,
      pendingRemoved: {
        propertyId: input.propertyId,
        remainingCount: items.length,
        timestamp: Date.now(),
      },
      removedEventId: (this.body?.removedEventId ?? 0) + 1,
    });
  }

  private async deletePropertyFromStorage(propertyId: string): Promise<void> {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      try {
        const stored = await chrome.storage.local.get(SIDE_PANEL_USER_PROPERTIES_INDEX_KEY);
        const list = Array.isArray(stored[SIDE_PANEL_USER_PROPERTIES_INDEX_KEY])
          ? (stored[SIDE_PANEL_USER_PROPERTIES_INDEX_KEY] as RawStoredPropertyRecord[])
          : [];
        const filtered = list.filter((prop) => prop.id !== propertyId);
        await chrome.storage.local.set({ [SIDE_PANEL_USER_PROPERTIES_INDEX_KEY]: filtered });
        await chrome.storage.local.remove(`${SIDE_PANEL_USER_PROPERTY_DETAIL_PREFIX}${propertyId}`);
      } catch (err) {
        console.warn('[EngineSidePanel] ⚠️ Failed to remove property:', err);
      }
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.onSidePanelCall(signal);
    this.onUserDataResult(signal);
    this.onUserDataSnapshot(signal);
  }

  @onStorageChanged(SIDE_PANEL_STORAGE_EVENTS.CALL)
  private onSidePanelCall(signal: Signal): void {
    const parsed = parseSidePanelCall(signal?.value);
    if (parsed) {
      this.dispatchParsedSidePanelCall(parsed);
    }
  }

  private dispatchParsedSidePanelCall(parsed: NonNullable<ReturnType<typeof parseSidePanelCall>>): void {
    const mappedSignal = SIDE_PANEL_TOOL_TO_SIGNAL[parsed.name];
    const now = Date.now();
    const dedupe = getSidePanelDedupe(this);
    const callKey = parsed.callId || `${parsed.name}:${JSON.stringify(parsed.args ?? {})}`;
    const isDuplicate =
      dedupe.lastCallKey === callKey && now - dedupe.lastCallAt < SIDE_PANEL_CALL_DEDUPE_MS;
    if (mappedSignal && !isDuplicate) {
      dedupe.lastCallKey = callKey;
      dedupe.lastCallAt = now;
      this.applySidePanelCallDispatch(mappedSignal, parsed, now, dedupe);
    }
  }

  private shouldConvertOpenCallToSync(
    parsed: NonNullable<ReturnType<typeof parseSidePanelCall>>,
    now: number,
    dedupe: SidePanelDedupeState,
  ): boolean {
    const requestedHighlight =
      typeof parsed.args?.highlightPropertyId === 'string'
        ? parsed.args.highlightPropertyId.trim()
        : '';
    const isRecentOpenInFlight = now - dedupe.lastOpenDispatchedAt < SIDE_PANEL_OPEN_DEDUPE_MS;
    const isAlreadyOpenSameTarget =
      Boolean(this.body?.isOpen) &&
      (!requestedHighlight || requestedHighlight === (this.body?.highlightedPropertyId ?? ''));
    return isRecentOpenInFlight || isAlreadyOpenSameTarget;
  }

  private recordOpenDispatchIfNeeded(
    mappedSignal: string,
    args: Record<string, unknown> | undefined,
    now: number,
    dedupe: SidePanelDedupeState,
  ): void {
    if (mappedSignal === SignalType.OPEN) {
      const requestedHighlight =
        typeof args?.highlightPropertyId === 'string' ? args.highlightPropertyId.trim() : '';
      dedupe.lastOpenDispatchedAt = now;
      dedupe.lastOpenedAt = now;
      dedupe.lastOpenedPropertyId = requestedHighlight || dedupe.lastOpenedPropertyId;
    }
  }

  private applySidePanelCallDispatch(
    mappedSignal: string,
    parsed: NonNullable<ReturnType<typeof parseSidePanelCall>>,
    now: number,
    dedupe: SidePanelDedupeState,
  ): void {
    const basePayload = {
      ...(parsed.callId ? { callId: parsed.callId } : {}),
      ...(parsed.language ? { language: parsed.language } : {}),
      ...(parsed.tabId ? { tabId: parsed.tabId } : {}),
      ...parsed.args,
    };

    if (mappedSignal === SignalType.OPEN && this.shouldConvertOpenCallToSync(parsed, now, dedupe)) {
      const requestedHighlight =
        typeof parsed.args?.highlightPropertyId === 'string'
          ? parsed.args.highlightPropertyId.trim()
          : '';
      const resolvedHighlight =
        requestedHighlight ||
        this.body?.highlightedPropertyId ||
        dedupe.lastOpenedPropertyId ||
        undefined;
      this.updateDisposition({
        pendingCallDispatch: {
          signal: SignalType.SYNC,
          payload: {
            ...basePayload,
            ...(resolvedHighlight ? { highlightPropertyId: resolvedHighlight } : {}),
            openIfSaved: true,
          },
        },
        callDispatchEventId: (this.body?.callDispatchEventId ?? 0) + 1,
      });
    } else {
      this.recordOpenDispatchIfNeeded(mappedSignal, parsed.args, now, dedupe);
      this.updateDisposition({
        pendingCallDispatch: {
          signal: mappedSignal,
          payload: basePayload,
        },
        callDispatchEventId: (this.body?.callDispatchEventId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged(SIDE_PANEL_STORAGE_EVENTS.USER_DATA_RESULT)
  private onUserDataResult(signal: Signal): void {
    const value = signal?.value as
      | {
          callId?: string;
          operation?: string;
          timestamp?: number;
          data?: { property?: { id?: string } };
        }
      | undefined;
    const savedPropertyId = value?.data?.property?.id;
    if (value?.operation === 'save_property' && typeof savedPropertyId === 'string' && savedPropertyId) {
      this.dispatchAutoOpenSavedProperty(value.callId ?? '', savedPropertyId, value.timestamp);
    }
  }

  private resolveAutoOpenAction(
    callId: string,
    savedPropertyId: string,
    timestamp: number | undefined,
    now: number,
    dedupe: SidePanelDedupeState,
  ): 'open' | 'sync' | 'skip' {
    const resultKey = `${callId}:${savedPropertyId}:${timestamp ?? ''}`;
    const isDuplicateEvent =
      dedupe.lastResultKey === resultKey && now - dedupe.lastResultAt < SIDE_PANEL_CALL_DEDUPE_MS;
    const isAlreadyHighlighted =
      Boolean(this.body?.isOpen) && this.body?.highlightedPropertyId === savedPropertyId;
    const isSameRecentProperty =
      dedupe.lastOpenedPropertyId === savedPropertyId &&
      (Boolean(this.body?.isOpen) || now - dedupe.lastOpenedAt < SIDE_PANEL_OPEN_DEDUPE_MS);
    const isRecentOpenInFlight = now - dedupe.lastOpenDispatchedAt < SIDE_PANEL_OPEN_DEDUPE_MS;

    let action: 'open' | 'sync' | 'skip' = 'open';
    if (isDuplicateEvent || isAlreadyHighlighted || isSameRecentProperty) {
      action = 'skip';
    } else if (isRecentOpenInFlight) {
      action = 'sync';
    }
    return action;
  }

  private applyAutoOpenDispatch(
    action: 'open' | 'sync',
    savedPropertyId: string,
    now: number,
    dedupe: SidePanelDedupeState,
  ): void {
    dedupe.lastOpenedPropertyId = savedPropertyId;
    dedupe.lastOpenedAt = now;

    if (action === 'open') {
      dedupe.lastOpenDispatchedAt = now;
      console.info('[EngineSidePanel] ⭐ Auto-opening saved properties side panel for:', savedPropertyId);
      this.updateDisposition({
        pendingCallDispatch: {
          signal: SignalType.OPEN,
          payload: {
            highlightPropertyId: savedPropertyId,
            reason: 'property-saved',
          },
        },
        callDispatchEventId: (this.body?.callDispatchEventId ?? 0) + 1,
      });
    } else {
      this.updateDisposition({
        pendingCallDispatch: {
          signal: SignalType.SYNC,
          payload: {
            highlightPropertyId: savedPropertyId,
            openIfSaved: true,
          },
        },
        callDispatchEventId: (this.body?.callDispatchEventId ?? 0) + 1,
      });
    }
  }

  private dispatchAutoOpenSavedProperty(
    callId: string,
    savedPropertyId: string,
    timestamp: number | undefined,
  ): void {
    const now = Date.now();
    const dedupe = getSidePanelDedupe(this);
    const action = this.resolveAutoOpenAction(callId, savedPropertyId, timestamp, now, dedupe);
    const resultKey = `${callId}:${savedPropertyId}:${timestamp ?? ''}`;

    if (action !== 'skip') {
      dedupe.lastResultKey = resultKey;
      dedupe.lastResultAt = now;
      this.applyAutoOpenDispatch(action, savedPropertyId, now, dedupe);
    }
  }

  @onStorageChanged(SIDE_PANEL_STORAGE_EVENTS.USER_DATA_SNAPSHOT)
  private onUserDataSnapshot(signal: Signal): void {
    if (this.body?.isOpen) {
      this.dispatchSyncOnSnapshot(signal);
    }
  }

  private dispatchSyncOnSnapshot(signal: Signal): void {
    const value = signal?.value as { updatedAt?: number } | undefined;
    const now = Date.now();
    const dedupe = getSidePanelDedupe(this);
    const snapKey = String(value?.updatedAt ?? '');
    const isDuplicate =
      Boolean(snapKey) &&
      dedupe.lastSnapshotKey === snapKey &&
      now - dedupe.lastSnapshotAt < SIDE_PANEL_SNAPSHOT_DEDUPE_MS;
    const justDispatchedOpen =
      now - dedupe.lastOpenDispatchedAt < SIDE_PANEL_POST_OPEN_SYNC_COOLDOWN_MS;
    if (!isDuplicate && !justDispatchedOpen) {
      dedupe.lastSnapshotKey = snapKey;
      dedupe.lastSnapshotAt = now;
      this.updateDisposition({
        pendingCallDispatch: {
          signal: SignalType.SYNC,
          payload: {},
        },
        callDispatchEventId: (this.body?.callDispatchEventId ?? 0) + 1,
      });
    }
  }

  protected override async onOpen(signal: Signal): Promise<void> {
    const parsed = sidePanelOpenPayloadSchema.safeParse(signal?.value ?? {});
    if (!parsed.success) {
      this.updateDisposition(this.buildErrorPatch('open_saved_properties', parsed.error.message));
    } else {
      try {
        await this.executeOpen(parsed.data);
      } catch (err) {
        this.updateDisposition(
          this.buildErrorPatch(
            'open_saved_properties',
            err instanceof Error ? err.message : String(err),
            parsed.data.callId,
          ),
        );
      }
    }
  }

  protected override async onClose(signal: Signal): Promise<void> {
    const parsed = sidePanelClosePayloadSchema.safeParse(signal?.value ?? {});
    if (!parsed.success) {
      this.updateDisposition(this.buildErrorPatch('close_saved_properties', parsed.error.message));
    } else {
      try {
        await this.executeClose(parsed.data);
      } catch (err) {
        this.updateDisposition(
          this.buildErrorPatch(
            'close_saved_properties',
            err instanceof Error ? err.message : String(err),
            parsed.data.callId,
          ),
        );
      }
    }
  }

  private async executeSync(input: SidePanelSyncPayload): Promise<void> {
    const lang = input.language?.trim() || this.body?.language || SIDE_PANEL_DEFAULT_LANGUAGE;
    const { items, requirements } = await this.loadStoredDataset(lang);
    const shouldOpen = Boolean(input.openIfSaved || this.body?.isOpen);
    const highlighted = input.highlightPropertyId ?? this.body?.highlightedPropertyId ?? null;
    const now = Date.now();
    const state: SidePanelState = {
      isOpen: shouldOpen,
      language: lang,
      highlightedPropertyId: highlighted,
      items,
      requirements,
      updatedAt: now,
    };
    await this.persistState(state);

    await this.refreshOpenDrawerIfNeeded(
      shouldOpen,
      items,
      requirements,
      highlighted,
      lang,
      input.tabId,
    );

    if (shouldOpen) {
      const dedupe = getSidePanelDedupe(this);
      dedupe.lastOpenedPropertyId = highlighted ?? '';
      dedupe.lastOpenedAt = now;
    }

    const resultPatch = input.callId
      ? this.buildUnifiedResultPatch(
          'open_saved_properties',
          true,
          this.buildOpenResultData(items, highlighted, 'docked'),
          input.callId,
        )
      : {};

    this.updateDisposition({
      isOpen: shouldOpen,
      language: lang,
      highlightedPropertyId: highlighted,
      items,
      requirements,
      pendingSynced: {
        count: items.length,
        isOpen: shouldOpen,
        highlightedPropertyId: highlighted,
        timestamp: now,
      },
      syncedEventId: (this.body?.syncedEventId ?? 0) + 1,
      ...resultPatch,
    });
  }

  protected override async onSync(signal: Signal): Promise<void> {
    const parsed = sidePanelSyncPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      await this.executeSync(parsed.data);
    }
  }

  protected override async onRate(signal: Signal): Promise<void> {
    const parsed = sidePanelRatePayloadSchema.safeParse(signal?.value ?? {});
    if (!parsed.success) {
      this.updateDisposition(this.buildErrorPatch('side-panel.rate', parsed.error.message));
    } else {
      await this.executeRate(parsed.data);
    }
  }

  protected override async onRemove(signal: Signal): Promise<void> {
    const parsed = sidePanelRemovePayloadSchema.safeParse(signal?.value ?? {});
    if (!parsed.success) {
      this.updateDisposition(this.buildErrorPatch('side-panel.remove', parsed.error.message));
    } else {
      await this.executeRemove(parsed.data);
    }
  }

  @onDispositionChanged<number>('callDispatchEventId')
  private onCallDispatchEventIdChanged(eventId?: number): void {
    const pending = this.body?.pendingCallDispatch;
    if (eventId && pending) {
      this.pulse(pending.signal, pending.payload);
    }
  }

  @onDispositionChanged<number>('openedEventId')
  private onOpenedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingOpened) {
      this.pulse(SignalType.OPENED, this.body.pendingOpened);
    }
  }

  @onDispositionChanged<number>('closedEventId')
  private onClosedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingClosed) {
      this.pulse(SignalType.CLOSED, this.body.pendingClosed);
    }
  }

  @onDispositionChanged<number>('syncedEventId')
  private onSyncedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingSynced) {
      this.pulse(SignalType.SYNCED, this.body.pendingSynced);
    }
  }

  @onDispositionChanged<number>('ratedEventId')
  private onRatedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingRated) {
      this.pulse(SignalType.RATED, this.body.pendingRated);
    }
  }

  @onDispositionChanged<number>('removedEventId')
  private onRemovedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingRemoved) {
      this.pulse(SignalType.REMOVED, this.body.pendingRemoved);
    }
  }

  @onDispositionChanged<number>('resultEventId')
  private onResultEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingResult) {
      this.pulse(SignalType.RESULT, this.body.pendingResult);
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingError) {
      this.pulse(SignalType.ERROR, this.body.pendingError);
    }
  }

  @onDispositionChanged<number>('storePublishEventId')
  private onStorePublishEventIdChanged(eventId?: number): void {
    const cmd = this.body?.pendingStorePublish;
    if (eventId && cmd) {
      this.pulse(CommunicationSignalType.SET, cmd);
    }
  }

  @onDispositionChanged<number>('toolsPublishEventId')
  private onToolsPublishEventIdChanged(eventId?: number): void {
    if (eventId) {
      this.pulse(CommunicationSignalType.SET, {
        event: SIDE_PANEL_STORAGE_EVENTS.TOOLS,
        value: buildSidePanelToolsCatalog(),
      });
    }
  }
}

export default EngineSidePanel;
