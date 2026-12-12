import {
  type Disposition,
  type Signal,
  onDispositionPresent,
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
  SIDE_PANEL_CALL_TO_SIGNAL,
  SIDE_PANEL_DEFAULT_LANGUAGE,
  SIDE_PANEL_HOST_ELEMENT_ID,
  SIDE_PANEL_HTML_PATH,
  SIDE_PANEL_INTERNAL_CALL_NAMES,
  SIDE_PANEL_OPEN_DEDUPE_MS,
  SIDE_PANEL_OPEN_NATIVE_MESSAGE_TYPE,
  SIDE_PANEL_POST_OPEN_SYNC_COOLDOWN_MS,
  SIDE_PANEL_RUNTIME_MESSAGE_TYPE,
  SIDE_PANEL_SNAPSHOT_DEDUPE_MS,
  SIDE_PANEL_STATE_STORAGE_KEY,
  SIDE_PANEL_STORAGE_EVENTS,
  SIDE_PANEL_USER_PROPERTIES_INDEX_KEY,
  SIDE_PANEL_USER_PROPERTIES_KEY,
  SIDE_PANEL_USER_PROPERTY_DETAIL_PREFIX,
  SIDE_PANEL_USER_REQUIREMENTS_KEY,
  SIDE_PANEL_WORKSPACE_OPEN_EVENT,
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
  sidePanelOpenWorkspacePayloadSchema,
  sidePanelRatePayloadSchema,
  sidePanelRemovePayloadSchema,
  sidePanelSyncPayloadSchema,
} from '../schema.mts';
import {
  buildSidePanelPropertyItems,
  normalizeStoredProperties,
  resolveSidePanelLabels,
  type RawStoredPropertyRecord,
  type RawStoredRequirements,
} from '../scoring.mts';
import type {
  SidePanelBody,
  SidePanelCallDispatch,
  SidePanelCallName,
  SidePanelClosedResult,
  SidePanelError,
  SidePanelOpenedResult,
  SidePanelOpenWorkspacePayload,
  SidePanelPropertyItem,
  SidePanelRatedResult,
  SidePanelRemovedResult,
  SidePanelResult,
  SidePanelState,
  SidePanelStorePublish,
  SidePanelSyncPayload,
  SidePanelSyncedResult,
  SidePanelToolsPublish,
  SidePanelWorkspaceOpen,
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
          'React to side-panel.call commands from OffscreenBrainUca and canonical user-data events',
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
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingToolsPublish: { timestamp: Date.now() },
      });
    }
  }

  protected override onDenervated(): void {
    this.detachListeners();
  }

  protected override async onOpen(signal: Signal): Promise<void> {
    const parsed = sidePanelOpenPayloadSchema.safeParse(signal?.value ?? {});
    let errorPatch: Partial<SidePanelBody> | null = null;
    if (!parsed.success) {
      errorPatch = this.buildErrorPatch('open_saved_properties', parsed.error.message);
    } else {
      try {
        await this.executeOpen(parsed.data);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errorPatch = this.buildErrorPatch('open_saved_properties', message, parsed.data.callId);
      }
    }
    if (errorPatch) {
      this.updateDisposition(errorPatch);
    }
  }

  protected override async onClose(signal: Signal): Promise<void> {
    const parsed = sidePanelClosePayloadSchema.safeParse(signal?.value ?? {});
    let errorPatch: Partial<SidePanelBody> | null = null;
    if (!parsed.success) {
      errorPatch = this.buildErrorPatch('close_saved_properties', parsed.error.message);
    } else {
      try {
        await this.executeClose(parsed.data);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errorPatch = this.buildErrorPatch('close_saved_properties', message, parsed.data.callId);
      }
    }
    if (errorPatch) {
      this.updateDisposition(errorPatch);
    }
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
      const errorPatch = this.buildErrorPatch('side-panel.rate', parsed.error.message);
      this.updateDisposition(errorPatch);
    } else {
      await this.executeRate(parsed.data);
    }
  }

  protected override async onRemove(signal: Signal): Promise<void> {
    const parsed = sidePanelRemovePayloadSchema.safeParse(signal?.value ?? {});
    if (!parsed.success) {
      const errorPatch = this.buildErrorPatch('side-panel.remove', parsed.error.message);
      this.updateDisposition(errorPatch);
    } else {
      await this.executeRemove(parsed.data);
    }
  }

  protected override onOpenWorkspace(signal: Signal): void {
    const parsed = sidePanelOpenWorkspacePayloadSchema.safeParse(signal?.value ?? {});
    let patch: Partial<SidePanelBody>;
    if (!parsed.success) {
      const rawValue = signal?.value as { callId?: unknown } | undefined;
      const rawCallId = typeof rawValue?.callId === 'string' ? rawValue.callId : undefined;
      patch = this.buildErrorPatch('open_workspace', parsed.error.message, rawCallId);
    } else {
      patch = this.buildOpenWorkspacePatch(parsed.data);
    }
    this.updateDisposition(patch);
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.onSidePanelCall(signal);
    this.onUserDataResult(signal);
    this.onUserDataSnapshot(signal);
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
      case 'open-workspace': {
        const now = Date.now();
        const cleared = this.buildClearedPendingSlotsPatch();
        const workspacePatch: Partial<SidePanelBody> = {
          ...cleared,
          pendingWorkspaceOpen: {
            tab: 'properties',
            ...(propertyId ? { propertyId } : {}),
            timestamp: now,
          },
        };
        this.updateDisposition(workspacePatch);
        ok = true;
        break;
      }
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
        SIDE_PANEL_USER_PROPERTIES_KEY,
        SIDE_PANEL_USER_PROPERTIES_INDEX_KEY,
        SIDE_PANEL_USER_REQUIREMENTS_KEY,
      ]);
      const hasCanonicalProperties = stored[SIDE_PANEL_USER_PROPERTIES_KEY] !== undefined;
      if (hasCanonicalProperties) {
        rawProperties = normalizeStoredProperties(stored[SIDE_PANEL_USER_PROPERTIES_KEY]);
      } else if (stored[SIDE_PANEL_USER_PROPERTIES_INDEX_KEY] !== undefined) {
        rawProperties = normalizeStoredProperties(stored[SIDE_PANEL_USER_PROPERTIES_INDEX_KEY]);
        detailsById = await this.readStoredPropertyDetailsMap(rawProperties);
      }
      if (
        stored[SIDE_PANEL_USER_REQUIREMENTS_KEY] &&
        typeof stored[SIDE_PANEL_USER_REQUIREMENTS_KEY] === 'object'
      ) {
        requirements = stored[SIDE_PANEL_USER_REQUIREMENTS_KEY] as RawStoredRequirements;
      }
    } catch (err) {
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

  private buildClearedPendingSlotsPatch(): Partial<SidePanelBody> {
    return {
      pendingOpened: null,
      pendingClosed: null,
      pendingSynced: null,
      pendingRated: null,
      pendingRemoved: null,
      pendingResult: null,
      pendingError: null,
      pendingStorePublish: null,
      pendingCallDispatch: null,
      pendingToolsPublish: null,
      pendingWorkspaceOpen: null,
    };
  }

  private buildOpenWorkspacePatch(data: SidePanelOpenWorkspacePayload): Partial<SidePanelBody> {
    const tab = data.tab ?? 'properties';
    const propertyId = data.propertyId?.trim() || undefined;
    const now = Date.now();
    const resultData = {
      opened: true,
      tab,
      ...(propertyId ? { propertyId } : {}),
    };
    const resultPatch = this.buildUnifiedResultPatch(
      'open_workspace',
      true,
      resultData,
      data.callId,
    );
    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      ...resultPatch,
      lastAction: 'open_workspace',
      lastCallId: data.callId ?? null,
      pendingWorkspaceOpen: {
        tab,
        ...(propertyId ? { propertyId } : {}),
        timestamp: now,
      },
    };
  }

  private buildUnifiedResultPatch(
    action: SidePanelCallName,
    ok: boolean,
    data: Record<string, unknown>,
    callId?: string,
  ): Partial<SidePanelBody> {
    const now = Date.now();
    const summary = summarizeSidePanelResultPayload(action, data);
    const resultPayload: SidePanelResult = {
      ...(callId ? { callId } : {}),
      action,
      ok,
      data,
      summary,
      timestamp: now,
    };
    return {
      lastAction: action,
      ...(callId ? { lastCallId: callId } : {}),
      pendingResult: resultPayload,
      ...(callId
        ? {
            pendingStorePublish: {
              event: SIDE_PANEL_STORAGE_EVENTS.RESULT,
              value: resultPayload as unknown as Record<string, unknown>,
              timestamp: now,
            },
          }
        : {}),
    };
  }

  private buildErrorPatch(
    action: string,
    message: string,
    callId?: string,
  ): Partial<SidePanelBody> {
    const now = Date.now();
    const errPayload: SidePanelError = {
      ...(callId ? { callId } : {}),
      action,
      operation: action,
      message,
      timestamp: now,
    };
    const cleared = this.buildClearedPendingSlotsPatch();
    return {
      ...cleared,
      lastAction: action,
      ...(callId ? { lastCallId: callId } : {}),
      pendingError: errPayload,
      ...(callId
        ? {
            pendingStorePublish: {
              event: SIDE_PANEL_STORAGE_EVENTS.ERROR,
              value: errPayload as unknown as Record<string, unknown>,
              timestamp: now,
            },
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

    const cleared = this.buildClearedPendingSlotsPatch();
    const openResultData = this.buildOpenResultData(items, highlighted, mode);
    const resultPatch = this.buildUnifiedResultPatch(
      'open_saved_properties',
      true,
      openResultData,
      input.callId,
    );
    this.updateDisposition({
      ...cleared,
      isOpen: true,
      language: lang,
      highlightedPropertyId: highlighted,
      items,
      requirements,
      pendingOpened: openedResult,
      ...resultPatch,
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

    const cleared = this.buildClearedPendingSlotsPatch();
    const resultPatch = this.buildUnifiedResultPatch(
      'close_saved_properties',
      true,
      { isOpen: false, reason: input.reason ?? 'closed' },
      input.callId,
    );
    this.updateDisposition({
      ...cleared,
      isOpen: false,
      highlightedPropertyId: null,
      pendingClosed: closedResult,
      ...resultPatch,
    });
  }

  private async executeRate(input: {
    callId?: string;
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

    const cleared = this.buildClearedPendingSlotsPatch();
    const resultPatch = input.callId
      ? this.buildUnifiedResultPatch(
          SIDE_PANEL_INTERNAL_CALL_NAMES.RATE,
          true,
          {
            propertyId: input.propertyId,
            rating: input.rating,
            ...(updatedItem ? { effectiveRating: updatedItem.effectiveRating } : {}),
            count: items.length,
          },
          input.callId,
        )
      : {};
    this.updateDisposition({
      ...cleared,
      items,
      requirements,
      pendingRated: {
        propertyId: input.propertyId,
        rating: input.rating,
        ...(updatedItem ? { effectiveRating: updatedItem.effectiveRating } : {}),
        timestamp: Date.now(),
      },
      ...resultPatch,
    });
  }

  private applyRatingToPropertyRecord(
    record: RawStoredPropertyRecord,
    rating: number | null,
  ): RawStoredPropertyRecord {
    const updated = { ...record, updatedAt: Date.now() };
    if (rating === null) {
      delete updated.rating;
    } else {
      updated.rating = rating;
    }
    return updated;
  }

  private updatePropertyListRating(
    list: RawStoredPropertyRecord[],
    propertyId: string,
    rating: number | null,
  ): RawStoredPropertyRecord[] {
    return list.map((prop) =>
      prop.id === propertyId ? this.applyRatingToPropertyRecord(prop, rating) : prop,
    );
  }

  private applyRatingToPropertyMap(
    obj: Record<string, unknown>,
    propertyId: string,
    rating: number | null,
  ): Record<string, unknown> {
    const existing = obj[propertyId] as RawStoredPropertyRecord | undefined;
    const nextMap: Record<string, unknown> = { ...obj };
    if (existing && typeof existing === 'object') {
      nextMap[propertyId] = this.applyRatingToPropertyRecord(existing, rating);
    }
    return nextMap;
  }

  private applyRatingToObjectContainer(
    obj: Record<string, unknown>,
    propertyId: string,
    rating: number | null,
  ): Record<string, unknown> {
    let result: Record<string, unknown>;
    if (Array.isArray(obj.items)) {
      const updatedItems = this.updatePropertyListRating(
        obj.items as RawStoredPropertyRecord[],
        propertyId,
        rating,
      );
      result = { ...obj, items: updatedItems };
    } else {
      result = this.applyRatingToPropertyMap(obj, propertyId, rating);
    }
    return result;
  }

  private applyRatingToPropertiesContainer(
    canonicalRaw: unknown,
    legacyRaw: unknown,
    propertyId: string,
    rating: number | null,
  ): unknown {
    let nextValue: unknown;
    if (Array.isArray(canonicalRaw)) {
      nextValue = this.updatePropertyListRating(
        canonicalRaw as RawStoredPropertyRecord[],
        propertyId,
        rating,
      );
    } else if (canonicalRaw && typeof canonicalRaw === 'object') {
      nextValue = this.applyRatingToObjectContainer(
        canonicalRaw as Record<string, unknown>,
        propertyId,
        rating,
      );
    } else {
      const migratedList = normalizeStoredProperties(legacyRaw);
      nextValue = this.updatePropertyListRating(migratedList, propertyId, rating);
    }
    return nextValue;
  }

  private async persistPropertyRating(propertyId: string, rating: number | null): Promise<void> {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      try {
        const stored = await chrome.storage.local.get([
          SIDE_PANEL_USER_PROPERTIES_KEY,
          SIDE_PANEL_USER_PROPERTIES_INDEX_KEY,
        ]);
        const updated = this.applyRatingToPropertiesContainer(
          stored[SIDE_PANEL_USER_PROPERTIES_KEY],
          stored[SIDE_PANEL_USER_PROPERTIES_INDEX_KEY],
          propertyId,
          rating,
        );
        await chrome.storage.local.set({ [SIDE_PANEL_USER_PROPERTIES_KEY]: updated });
      } catch (err) {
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

  private async executeRemove(input: { callId?: string; propertyId: string }): Promise<void> {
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

    const cleared = this.buildClearedPendingSlotsPatch();
    const resultPatch = input.callId
      ? this.buildUnifiedResultPatch(
          SIDE_PANEL_INTERNAL_CALL_NAMES.REMOVE,
          true,
          { propertyId: input.propertyId, remainingCount: items.length },
          input.callId,
        )
      : {};
    this.updateDisposition({
      ...cleared,
      items,
      requirements,
      highlightedPropertyId: highlighted,
      pendingRemoved: {
        propertyId: input.propertyId,
        remainingCount: items.length,
        timestamp: Date.now(),
      },
      ...resultPatch,
    });
  }

  private removePropertyFromObjectContainer(
    obj: Record<string, unknown>,
    propertyId: string,
  ): Record<string, unknown> {
    let result: Record<string, unknown>;
    if (Array.isArray(obj.items)) {
      const filteredItems = (obj.items as RawStoredPropertyRecord[]).filter(
        (prop) => prop.id !== propertyId,
      );
      result = { ...obj, items: filteredItems };
    } else {
      const nextMap: Record<string, unknown> = { ...obj };
      delete nextMap[propertyId];
      result = nextMap;
    }
    return result;
  }

  private removePropertyFromContainer(
    canonicalRaw: unknown,
    legacyRaw: unknown,
    propertyId: string,
  ): unknown {
    let nextValue: unknown;
    if (Array.isArray(canonicalRaw)) {
      nextValue = (canonicalRaw as RawStoredPropertyRecord[]).filter((prop) => prop.id !== propertyId);
    } else if (canonicalRaw && typeof canonicalRaw === 'object') {
      nextValue = this.removePropertyFromObjectContainer(
        canonicalRaw as Record<string, unknown>,
        propertyId,
      );
    } else {
      const migratedList = normalizeStoredProperties(legacyRaw);
      nextValue = migratedList.filter((prop) => prop.id !== propertyId);
    }
    return nextValue;
  }

  private async deletePropertyFromStorage(propertyId: string): Promise<void> {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      try {
        const stored = await chrome.storage.local.get([
          SIDE_PANEL_USER_PROPERTIES_KEY,
          SIDE_PANEL_USER_PROPERTIES_INDEX_KEY,
        ]);
        const updated = this.removePropertyFromContainer(
          stored[SIDE_PANEL_USER_PROPERTIES_KEY],
          stored[SIDE_PANEL_USER_PROPERTIES_INDEX_KEY],
          propertyId,
        );
        await chrome.storage.local.set({ [SIDE_PANEL_USER_PROPERTIES_KEY]: updated });
      } catch (err) {
      }
    }
  }

  private dispatchParsedSidePanelCall(parsed: NonNullable<ReturnType<typeof parseSidePanelCall>>): void {
    const mappedSignal = SIDE_PANEL_CALL_TO_SIGNAL[parsed.name];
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
    const cleared = this.buildClearedPendingSlotsPatch();
    let patch: Partial<SidePanelBody>;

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
      patch = {
        ...cleared,
        pendingCallDispatch: {
          signal: SignalType.SYNC,
          payload: {
            ...basePayload,
            ...(resolvedHighlight ? { highlightPropertyId: resolvedHighlight } : {}),
            openIfSaved: true,
          },
          timestamp: now,
        },
      };
    } else {
      this.recordOpenDispatchIfNeeded(mappedSignal, parsed.args, now, dedupe);
      patch = {
        ...cleared,
        pendingCallDispatch: {
          signal: mappedSignal,
          payload: basePayload,
          timestamp: now,
        },
      };
    }
    this.updateDisposition(patch);
  }

  private resolveMatchedUserDataPropertyEvent(
    op: string,
    propertyId: string,
    callId: string,
    timestamp: number | undefined,
  ): {
    kind: 'saved' | 'changed';
    callId: string;
    propertyId: string;
    timestamp?: number;
  } | null {
    let resolved: {
      kind: 'saved' | 'changed';
      callId: string;
      propertyId: string;
      timestamp?: number;
    } | null = null;
    if (op === 'save_user_data' && propertyId) {
      resolved = { kind: 'saved', callId, propertyId, timestamp };
    } else if ((op === 'save_user_data' || op === 'delete_user_data') && this.body?.isOpen) {
      resolved = { kind: 'changed', callId, propertyId, timestamp };
    }
    return resolved;
  }

  private resolveUserDataPropertyEvent(raw: unknown): {
    kind: 'saved' | 'changed';
    callId: string;
    propertyId: string;
    timestamp?: number;
  } | null {
    const value = raw as
      | {
          callId?: string;
          tool?: string;
          operation?: string;
          action?: string;
          collection?: string;
          id?: string;
          ok?: boolean;
          timestamp?: number;
          data?: {
            collection?: string;
            id?: string;
            item?: { id?: string };
            record?: { id?: string };
          };
        }
      | undefined;
    const op = value?.tool ?? value?.operation ?? value?.action ?? '';
    const collection = value?.collection ?? value?.data?.collection ?? '';
    const rawId =
      value?.id ??
      value?.data?.id ??
      value?.data?.item?.id ??
      value?.data?.record?.id ??
      '';
    const propertyId = typeof rawId === 'string' ? rawId : '';
    return value?.ok !== false && collection === 'properties'
      ? this.resolveMatchedUserDataPropertyEvent(op, propertyId, value?.callId ?? '', value?.timestamp)
      : null;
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
    const cleared = this.buildClearedPendingSlotsPatch();
    let patch: Partial<SidePanelBody>;

    if (action === 'open') {
      dedupe.lastOpenDispatchedAt = now;
      patch = {
        ...cleared,
        pendingCallDispatch: {
          signal: SignalType.OPEN,
          payload: {
            highlightPropertyId: savedPropertyId,
            reason: 'property-saved',
          },
          timestamp: now,
        },
      };
    } else {
      patch = {
        ...cleared,
        pendingCallDispatch: {
          signal: SignalType.SYNC,
          payload: {
            highlightPropertyId: savedPropertyId,
            openIfSaved: true,
          },
          timestamp: now,
        },
      };
    }
    this.updateDisposition(patch);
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

  private dispatchSyncOnPropertiesChange(callId: string, timestamp: number | undefined): void {
    const now = Date.now();
    const dedupe = getSidePanelDedupe(this);
    const resultKey = `${callId}:properties:${timestamp ?? ''}`;
    const isDuplicate =
      dedupe.lastResultKey === resultKey && now - dedupe.lastResultAt < SIDE_PANEL_CALL_DEDUPE_MS;
    const justDispatchedOpen =
      now - dedupe.lastOpenDispatchedAt < SIDE_PANEL_POST_OPEN_SYNC_COOLDOWN_MS;
    if (!isDuplicate && !justDispatchedOpen) {
      dedupe.lastResultKey = resultKey;
      dedupe.lastResultAt = now;
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingCallDispatch: {
          signal: SignalType.SYNC,
          payload: {},
          timestamp: now,
        },
      });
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
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingCallDispatch: {
          signal: SignalType.SYNC,
          payload: {},
          timestamp: now,
        },
      });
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

    const openResultData = this.buildOpenResultData(items, highlighted, 'docked');
    const resultPatch = input.callId
      ? this.buildUnifiedResultPatch('open_saved_properties', true, openResultData, input.callId)
      : {};

    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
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
      ...resultPatch,
    });
  }

  @onStorageChanged(SIDE_PANEL_STORAGE_EVENTS.CALL)
  private onSidePanelCall(signal: Signal): void {
    const parsed = parseSidePanelCall(signal?.value);
    if (parsed) {
      this.dispatchParsedSidePanelCall(parsed);
    }
  }

  @onStorageChanged(SIDE_PANEL_STORAGE_EVENTS.USER_DATA_RESULT)
  private onUserDataResult(signal: Signal): void {
    const event = this.resolveUserDataPropertyEvent(signal?.value);
    if (event?.kind === 'saved') {
      this.dispatchAutoOpenSavedProperty(event.callId, event.propertyId, event.timestamp);
    } else if (event?.kind === 'changed') {
      this.dispatchSyncOnPropertiesChange(event.callId, event.timestamp);
    }
  }

  @onStorageChanged(SIDE_PANEL_STORAGE_EVENTS.USER_DATA_SNAPSHOT)
  private onUserDataSnapshot(signal: Signal): void {
    if (this.body?.isOpen) {
      this.dispatchSyncOnSnapshot(signal);
    }
  }

  @onDispositionPresent<SidePanelCallDispatch>('pendingCallDispatch')
  private onPendingCallDispatchPresent(payload: SidePanelCallDispatch): void {
    this.pulse(payload.signal, payload.payload);
  }

  @onDispositionPresent<SidePanelOpenedResult>('pendingOpened')
  private onPendingOpenedPresent(payload: SidePanelOpenedResult): void {
    this.pulse(SignalType.OPENED, payload);
  }

  @onDispositionPresent<SidePanelClosedResult>('pendingClosed')
  private onPendingClosedPresent(payload: SidePanelClosedResult): void {
    this.pulse(SignalType.CLOSED, payload);
  }

  @onDispositionPresent<SidePanelSyncedResult>('pendingSynced')
  private onPendingSyncedPresent(payload: SidePanelSyncedResult): void {
    this.pulse(SignalType.SYNCED, payload);
  }

  @onDispositionPresent<SidePanelRatedResult>('pendingRated')
  private onPendingRatedPresent(payload: SidePanelRatedResult): void {
    this.pulse(SignalType.RATED, payload);
  }

  @onDispositionPresent<SidePanelRemovedResult>('pendingRemoved')
  private onPendingRemovedPresent(payload: SidePanelRemovedResult): void {
    this.pulse(SignalType.REMOVED, payload);
  }

  @onDispositionPresent<SidePanelResult>('pendingResult')
  private onPendingResultPresent(payload: SidePanelResult): void {
    this.pulse(SignalType.RESULT, payload);
  }

  @onDispositionPresent<SidePanelError>('pendingError')
  private onPendingErrorPresent(payload: SidePanelError): void {
    this.pulse(SignalType.ERROR, payload);
  }

  @onDispositionPresent<SidePanelWorkspaceOpen>('pendingWorkspaceOpen')
  private onPendingWorkspaceOpenPresent(payload: SidePanelWorkspaceOpen): void {
    this.pulse(CommunicationSignalType.SET, {
      event: SIDE_PANEL_WORKSPACE_OPEN_EVENT,
      value: payload,
    });
  }

  @onDispositionPresent<SidePanelStorePublish>('pendingStorePublish')
  private onPendingStorePublishPresent(payload: SidePanelStorePublish): void {
    this.pulse(CommunicationSignalType.SET, {
      event: payload.event,
      value: payload.value,
    });
  }

  @onDispositionPresent<SidePanelToolsPublish>('pendingToolsPublish')
  private onPendingToolsPublishPresent(_payload: SidePanelToolsPublish): void {
    const catalog = buildSidePanelToolsCatalog(this.body?.language);
    this.pulse(CommunicationSignalType.SET, {
      event: SIDE_PANEL_STORAGE_EVENTS.TOOLS,
      value: catalog,
    });
  }
}

export default EngineSidePanel;
