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
import { InteractionPage } from '../base.mjs';
import {
  DEFAULT_INTERACTION_PAGE_BODY,
  ENGINE_INTERACTION_PAGE_CAPABILITY_ID,
  INTERACTION_PAGE_MAP_COALESCE_MS,
  INTERACTION_PAGE_MAP_DEDUPE_WINDOW_MS,
  INTERACTION_PAGE_MAPS_STORAGE_KEY,
  INTERACTION_PAGE_POST_ACTION_REFRESH_MS,
  INTERACTION_PAGE_SCREENSHOT_DOWNSCALE_QUALITY,
  INTERACTION_PAGE_SCREENSHOT_MAX_DIMENSION,
  INTERACTION_PAGE_SCREENSHOT_MIN_INTERVAL_MS,
  INTERACTION_PAGE_SCREENSHOT_QUALITY,
  INTERACTION_PAGE_STORAGE_EVENTS,
  INTERACTION_PAGE_TAB_ACTIVATION_DEBOUNCE_MS,
  INTERACTION_PAGE_TOOL_TO_SIGNAL,
  MAX_STORED_PAGE_MAPS,
  SignalType,
} from '../constants.mjs';
import {
  extractPageMapScript,
  pageClickScript,
  pageFillFieldScript,
  pageFillFormScript,
  pageListFormItemsScript,
  pageListLinksScript,
  pageListMenuItemsScript,
  pageListenEventScript,
  pageReadTextScript,
  pageScrollScript,
  pageSelectDropdownScript,
} from '../page-scripts.mjs';
import {
  buildInteractionPageToolsCatalog,
  parseInteractionPageCall,
  summarizeInteractionPageResultPayload,
} from '../helpers.mjs';
import {
  clickPayloadSchema,
  fillFieldPayloadSchema,
  fillFormPayloadSchema,
  getMapPayloadSchema,
  listFormItemsPayloadSchema,
  listLinksPayloadSchema,
  listMenuItemsPayloadSchema,
  listenEventPayloadSchema,
  readTextPayloadSchema,
  scrollPayloadSchema,
  selectDropdownPayloadSchema,
} from '../schema.mjs';
import type {
  ClickedResult,
  DropdownSelectedResult,
  EventCapturedResult,
  FieldFilledResult,
  FormFilledResult,
  FormItemsListedResult,
  InteractionPageBody,
  InteractionPageError,
  InteractionPageResult,
  InteractionPageToolName,
  LinksListedResult,
  MenuItemsListedResult,
  PageMap,
  ScrolledResult,
  TextReadResult,
} from '../types.mjs';

interface InteractionPageTabListeners {
  onUpdated: (
    tabId: number,
    changeInfo: { status?: string; url?: string },
    tab: chrome.tabs.Tab,
  ) => void;
  onActivated: (activeInfo: { tabId: number }) => void;
  activationTimer: ReturnType<typeof setTimeout> | null;
  mapRefreshTimer: ReturnType<typeof setTimeout> | null;
  lastScreenshotAt: number;
  lastScreenshotViewportKey: string;
}

const interactionPageListeners = new WeakMap<
  EngineInteractionPage,
  InteractionPageTabListeners
>();

export class EngineInteractionPage extends InteractionPage {
  public static override readonly __ID__: string = ENGINE_INTERACTION_PAGE_CAPABILITY_ID;

  public static override disposition: Disposition<InteractionPageBody> = {
    ...InteractionPage.disposition,
    aim: {
      description:
        'Execute structured page interactions and DOM queries from Service Worker via chrome.scripting.executeScript and Communication Session Storage bridge',
      body: { ...DEFAULT_INTERACTION_PAGE_BODY },
    },
    reactTo: [
      ...(InteractionPage.disposition.reactTo ?? []),
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      ...(InteractionPage.disposition.inputs ?? []),
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Receive interaction.page.call commands from OffscreenDispatcherUca',
        handler: EngineInteractionPage.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      ...(InteractionPage.disposition.outputs ?? []),
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Publish interaction.page.result and interaction.page.error back via Session Storage',
      },
    ],
  };

  public constructor(id: string = EngineInteractionPage.__ID__) {
    super(id);
  }

  private detachTabListeners(): void {
    const existing = interactionPageListeners.get(this);
    if (existing) {
      this.clearListenerTimersAndCallbacks(existing);
      interactionPageListeners.delete(this);
    }
  }

  private clearListenerTimersAndCallbacks(
    existing: NonNullable<ReturnType<typeof interactionPageListeners.get>>,
  ): void {
    if (existing.activationTimer !== null) {
      clearTimeout(existing.activationTimer);
    }
    if (existing.mapRefreshTimer !== null) {
      clearTimeout(existing.mapRefreshTimer);
    }
    if (typeof chrome !== 'undefined') {
      chrome.tabs?.onUpdated?.removeListener(existing.onUpdated);
      chrome.tabs?.onActivated?.removeListener(existing.onActivated);
    }
  }

  private schedulePageMapRefresh(
    tabId: number,
    tabUrlKey?: string,
    delayMs: number = INTERACTION_PAGE_MAP_COALESCE_MS,
    forceScreenshot: boolean = false,
  ): void {
    const entry = interactionPageListeners.get(this);
    if (entry?.mapRefreshTimer !== null && entry?.mapRefreshTimer !== undefined) {
      clearTimeout(entry.mapRefreshTimer);
      entry.mapRefreshTimer = null;
    }
    const timer = setTimeout(() => {
      const currentEntry = interactionPageListeners.get(this);
      if (currentEntry) {
        currentEntry.mapRefreshTimer = null;
      }
      void this.refreshPageMapForTab(tabId, tabUrlKey, forceScreenshot);
    }, delayMs);
    if (entry) {
      entry.mapRefreshTimer = timer;
    }
  }

  protected override onInnervated(): void {
    this.detachTabListeners();
    if (typeof chrome !== 'undefined') {
      const onUpdated: InteractionPageTabListeners['onUpdated'] = (
        tabId,
        changeInfo,
        tab,
      ) => {
        const isSettled =
          changeInfo.status === 'complete' ||
          (Boolean(changeInfo.url) && tab?.status === 'complete');
        if (
          isSettled &&
          tab?.active &&
          tab.url &&
          /^https?:\/\//i.test(tab.url)
        ) {
          const key = `${tabId}|${tab.url}|${tab.title ?? ''}`;
          if (key !== this.body?.lastMappedTabUrlKey) {
            this.schedulePageMapRefresh(tabId, key, INTERACTION_PAGE_MAP_COALESCE_MS);
          }
        }
      };

      const onActivated: InteractionPageTabListeners['onActivated'] = (activeInfo) => {
        const entry = interactionPageListeners.get(this);
        if (entry?.activationTimer !== null && entry?.activationTimer !== undefined) {
          clearTimeout(entry.activationTimer);
          entry.activationTimer = null;
        }
        const timer = setTimeout(() => {
          const currentEntry = interactionPageListeners.get(this);
          if (currentEntry) {
            currentEntry.activationTimer = null;
          }
          void chrome.tabs
            .get(activeInfo.tabId)
            .then((tab) => {
              if (
                tab?.id &&
                tab.active &&
                tab.status === 'complete' &&
                tab.url &&
                /^https?:\/\//i.test(tab.url)
              ) {
                const key = `${tab.id}|${tab.url}|${tab.title ?? ''}`;
                if (key !== this.body?.lastMappedTabUrlKey) {
                  void this.refreshPageMapForTab(tab.id, key);
                }
              }
            })
            .catch(() => {});
        }, INTERACTION_PAGE_TAB_ACTIVATION_DEBOUNCE_MS);
        if (entry) {
          entry.activationTimer = timer;
        }
      };

      chrome.tabs?.onUpdated?.addListener(onUpdated);
      chrome.tabs?.onActivated?.addListener(onActivated);
      interactionPageListeners.set(this, {
        onUpdated,
        onActivated,
        activationTimer: null,
        mapRefreshTimer: null,
        lastScreenshotAt: 0,
        lastScreenshotViewportKey: '',
      });

      this.updateDisposition({
        toolsPublishEventId: (this.body?.toolsPublishEventId ?? 0) + 1,
      });

      queueMicrotask(() => {
        void this.resolveTargetTabId().then((tabId) => {
          if (tabId) {
            void chrome.tabs
              .get(tabId)
              .then((tab) => {
                if (
                  tab?.id &&
                  tab.status === 'complete' &&
                  tab.url &&
                  /^https?:\/\//i.test(tab.url)
                ) {
                  const key = `${tab.id}|${tab.url}|${tab.title ?? ''}`;
                  if (key !== this.body?.lastMappedTabUrlKey) {
                    void this.refreshPageMapForTab(tab.id, key);
                  }
                }
              })
              .catch(() => {});
          }
        });
      });
    }
  }

  protected override onDenervated(): void {
    this.detachTabListeners();
  }

  private async persistPageMapByUrl(mapPayload: PageMap): Promise<void> {
    if (typeof chrome !== 'undefined' && chrome.storage?.local && mapPayload.url) {
      try {
        const stored = await chrome.storage.local.get(INTERACTION_PAGE_MAPS_STORAGE_KEY);
        const existing =
          stored[INTERACTION_PAGE_MAPS_STORAGE_KEY] &&
          typeof stored[INTERACTION_PAGE_MAPS_STORAGE_KEY] === 'object' &&
          !Array.isArray(stored[INTERACTION_PAGE_MAPS_STORAGE_KEY])
            ? (stored[INTERACTION_PAGE_MAPS_STORAGE_KEY] as Record<string, unknown>)
            : {};
        const compactMap = {
          url: mapPayload.url,
          title: mapPayload.title,
          description: mapPayload.description ?? '',
          links: mapPayload.links.map((link) => link.text).filter(Boolean),
          menus: mapPayload.menu
            .filter((item) => item.visible)
            .map((item) => item.text)
            .filter(Boolean),
          images: mapPayload.images
            .filter((img) => img.visible)
            .map((img) => img.alt || img.src || '')
            .filter(Boolean),
          updatedAt: mapPayload.timestamp,
        };
        const updatedEntries = Object.entries({
          ...existing,
          [mapPayload.url]: compactMap,
        }).slice(-MAX_STORED_PAGE_MAPS);
        await chrome.storage.local.set({
          [INTERACTION_PAGE_MAPS_STORAGE_KEY]: Object.fromEntries(updatedEntries),
        });
      } catch {
        // Ignore storage errors on restricted contexts
      }
    }
  }

  private encodeBytesToBase64(bytes: Uint8Array): string {
    const chunkSize = 0x8000;
    const chunks: string[] = [];
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + chunkSize)));
    }
    return btoa(chunks.join(''));
  }

  private async resizeBitmapToJpeg(bitmap: ImageBitmap): Promise<string | null> {
    let resized: string | null = null;
    const maxSide = Math.max(bitmap.width, bitmap.height);
    const scale = maxSide > INTERACTION_PAGE_SCREENSHOT_MAX_DIMENSION
      ? INTERACTION_PAGE_SCREENSHOT_MAX_DIMENSION / maxSide
      : 0;
    const targetWidth = scale > 0 ? Math.max(1, Math.round(bitmap.width * scale)) : 0;
    const targetHeight = scale > 0 ? Math.max(1, Math.round(bitmap.height * scale)) : 0;
    const ctx = scale > 0
      ? new OffscreenCanvas(targetWidth, targetHeight).getContext('2d')
      : null;

    if (ctx && targetWidth > 0 && targetHeight > 0) {
      ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
      const resizedBlob = await ctx.canvas.convertToBlob({
        type: 'image/jpeg',
        quality: INTERACTION_PAGE_SCREENSHOT_DOWNSCALE_QUALITY,
      });
      const resizedBytes = new Uint8Array(await resizedBlob.arrayBuffer());
      resized = `data:image/jpeg;base64,${this.encodeBytesToBase64(resizedBytes)}`;
    }
    return resized;
  }

  private async downscaleScreenshotDataUrl(rawDataUrl: string): Promise<string> {
    let result = rawDataUrl;
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(rawDataUrl.trim());
    const canDownscale =
      Boolean(match?.[1] && match?.[2]) &&
      typeof createImageBitmap === 'function' &&
      typeof OffscreenCanvas !== 'undefined' &&
      typeof atob === 'function' &&
      typeof btoa === 'function';

    if (canDownscale && match?.[1] && match?.[2]) {
      result = await this.decodeAndResizeBase64Image(match[1], match[2], rawDataUrl);
    }

    return result;
  }

  private async decodeAndResizeBase64Image(
    mimeType: string,
    base64Body: string,
    fallbackDataUrl: string,
  ): Promise<string> {
    let result = fallbackDataUrl;
    try {
      const binary = atob(base64Body);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mimeType });
      const bitmap = await createImageBitmap(blob);
      try {
        result = (await this.resizeBitmapToJpeg(bitmap)) ?? fallbackDataUrl;
      } finally {
        bitmap.close();
      }
    } catch {
      result = fallbackDataUrl;
    }
    return result;
  }

  private async captureActiveTabDataUrl(
    tabId: number,
    viewportKey: string,
    url: string,
  ): Promise<string | undefined> {
    let dataUrl: string | undefined;
    try {
      const tab = await chrome.tabs.get(tabId);
      const canCapture = Boolean(tab?.active && typeof tab.windowId === 'number' && tab.windowId > 0);
      const captured = canCapture
        ? await chrome.tabs.captureVisibleTab(tab.windowId, {
            format: 'jpeg',
            quality: INTERACTION_PAGE_SCREENSHOT_QUALITY,
          })
        : '';
      if (typeof captured === 'string' && captured.startsWith('data:image/')) {
        dataUrl = await this.finalizeCapturedScreenshot(captured, viewportKey, url);
      }
    } catch {
      dataUrl = undefined;
    }
    return dataUrl;
  }

  private async finalizeCapturedScreenshot(
    captured: string,
    viewportKey: string,
    url: string,
  ): Promise<string> {
    const optimized = await this.downscaleScreenshotDataUrl(captured);
    const state = interactionPageListeners.get(this);
    if (state) {
      state.lastScreenshotAt = Date.now();
      state.lastScreenshotViewportKey = viewportKey;
    }
    console.info(
      `[EngineInteractionPage] 📸 Attached live tab screenshot (${Math.round(optimized.length / 1024)} KB, raw ${Math.round(captured.length / 1024)} KB) for ${url}`,
    );
    return optimized;
  }

  private async captureTabScreenshotIfEligible(
    tabId: number,
    url: string,
    scrollY: number,
    forceRefresh: boolean = false,
  ): Promise<string | undefined> {
    const canUseApi = Boolean(
      /^https?:\/\//i.test(url) &&
        typeof chrome !== 'undefined' &&
        typeof chrome.tabs?.captureVisibleTab === 'function' &&
        typeof chrome.tabs?.get === 'function',
    );
    const state = interactionPageListeners.get(this);
    const viewportKey = `${tabId}|${url}|${Math.round(scrollY / 150)}`;
    const now = Date.now();
    const withinThrottle =
      Boolean(state?.lastScreenshotAt) &&
      now - (state?.lastScreenshotAt ?? 0) < INTERACTION_PAGE_SCREENSHOT_MIN_INTERVAL_MS;
    const sameViewportState =
      Boolean(state?.lastScreenshotViewportKey) &&
      state?.lastScreenshotViewportKey === viewportKey;
    const shouldCapture = canUseApi && !withinThrottle && (forceRefresh || !sameViewportState);

    return shouldCapture
      ? await this.captureActiveTabDataUrl(tabId, viewportKey, url)
      : undefined;
  }

  private async refreshPageMapForTab(
    tabId: number,
    tabUrlKey?: string,
    forceScreenshot: boolean = false,
  ): Promise<void> {
    const nowBefore = Date.now();
    const isDuplicateBefore =
      !forceScreenshot &&
      Boolean(tabUrlKey) &&
      tabUrlKey === this.body?.lastMappedTabUrlKey &&
      nowBefore - (this.body?.lastMappedAt ?? 0) < INTERACTION_PAGE_MAP_DEDUPE_WINDOW_MS;

    if (!isDuplicateBefore) {
      await this.extractAndPublishPageMap(tabId, tabUrlKey, forceScreenshot);
    }
  }

  private async extractAndPublishPageMap(
    tabId: number,
    tabUrlKey: string | undefined,
    forceScreenshot: boolean,
  ): Promise<void> {
    try {
      const raw = await this.runPageScript(tabId, extractPageMapScript, undefined);
      const nowAfter = Date.now();
      const effectiveKey = tabUrlKey ?? `${tabId}|${raw.url}|${raw.title ?? ''}`;
      const isDuplicateAfter =
        !forceScreenshot &&
        effectiveKey === this.body?.lastMappedTabUrlKey &&
        nowAfter - (this.body?.lastMappedAt ?? 0) < INTERACTION_PAGE_MAP_DEDUPE_WINDOW_MS;

      if (!isDuplicateAfter) {
        const screenshotDataUrl = await this.captureTabScreenshotIfEligible(
          tabId,
          raw.url,
          raw.viewport.scrollY,
          forceScreenshot,
        );
        const mapPayload: PageMap = {
          ...raw,
          tabId,
          ...(screenshotDataUrl ? { screenshotDataUrl } : {}),
        };
        await this.persistPageMapByUrl(mapPayload);
        console.info('[EngineInteractionPage] 🗺️ Extracted PageMap:', mapPayload.url, mapPayload.title);
        this.updateDisposition({
          pendingPageMap: mapPayload,
          pageMapEventId: (this.body?.pageMapEventId ?? 0) + 1,
          lastMappedTabUrlKey: effectiveKey,
          lastMappedAt: Date.now(),
        });
      }
    } catch (error) {
      console.warn('[EngineInteractionPage] ⚠️ Failed to refresh PageMap for tab:', tabId, error);
    }
  }

  private async resolveTargetTabId(explicitTabId?: number): Promise<number | null> {
    const isHttpUrl = (url?: string): boolean => Boolean(url && /^https?:\/\//i.test(url));
    const explicitResolved =
      typeof explicitTabId === 'number' && explicitTabId > 0
        ? await this.resolveExplicitHttpTabId(explicitTabId, isHttpUrl)
        : null;
    const targetTabId = explicitResolved ?? (await this.resolveFallbackActiveHttpTabId(isHttpUrl));
    return targetTabId;
  }

  private async resolveExplicitHttpTabId(
    explicitTabId: number,
    isHttpUrl: (url?: string) => boolean,
  ): Promise<number | null> {
    let targetTabId: number | null = null;
    try {
      const tab = await chrome.tabs.get(explicitTabId);
      targetTabId = tab?.id && isHttpUrl(tab.url) ? tab.id : null;
    } catch {
      targetTabId = null;
    }
    return targetTabId;
  }

  private async resolveFallbackActiveHttpTabId(
    isHttpUrl: (url?: string) => boolean,
  ): Promise<number | null> {
    const activeTabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const activeHttp = activeTabs.find((tab) => tab.id && isHttpUrl(tab.url));
    let targetTabId: number | null = activeHttp?.id ?? null;

    if (!targetTabId) {
      const allActive = await chrome.tabs.query({ active: true });
      const anyActiveHttp = allActive.find((tab) => tab.id && isHttpUrl(tab.url));
      const allTabs = anyActiveHttp?.id ? [] : await chrome.tabs.query({});
      const fallbackHttp = allTabs.find((tab) => tab.id && isHttpUrl(tab.url));
      targetTabId = anyActiveHttp?.id ?? fallbackHttp?.id ?? null;
    }
    return targetTabId;
  }

  private async runPageScript<TResult, TArg>(
    tabId: number,
    func: (arg: TArg) => TResult | Promise<TResult>,
    arg: TArg,
  ): Promise<TResult> {
    const injections =
      arg === undefined
        ? await chrome.scripting.executeScript({
            target: { tabId },
            func: func as () => TResult | Promise<TResult>,
          })
        : await chrome.scripting.executeScript({
            target: { tabId },
            func,
            args: [arg],
          });
    const first = injections[0];
    if (!first || first.result === undefined) {
      throw new Error('Page script returned no result');
    }
    return first.result as TResult;
  }

  private buildErrorPatch(
    action: InteractionPageToolName,
    message: string,
    callId?: string,
    tabId?: number,
  ): Partial<InteractionPageBody> {
    const errorPayload: InteractionPageError = {
      ...(callId ? { callId } : {}),
      action,
      operation: action,
      message,
      ...(tabId ? { tabId } : {}),
      timestamp: Date.now(),
    };
    return {
      lastAction: action,
      ...(callId ? { lastCallId: callId } : {}),
      pendingError: errorPayload,
      errorEventId: (this.body?.errorEventId ?? 0) + 1,
      ...(callId
        ? {
            pendingStorePublish: {
              event: INTERACTION_PAGE_STORAGE_EVENTS.ERROR,
              value: errorPayload as unknown as Record<string, unknown>,
            },
            storePublishEventId: (this.body?.storePublishEventId ?? 0) + 1,
          }
        : {}),
    };
  }

  private buildUnifiedResultPatch(
    action: InteractionPageToolName,
    ok: boolean,
    data: Record<string, unknown>,
    callId?: string,
    tabId?: number,
  ): Partial<InteractionPageBody> {
    const summary = summarizeInteractionPageResultPayload(action, data);
    const resultPayload: InteractionPageResult = {
      ...(callId ? { callId } : {}),
      action,
      ok,
      data,
      summary,
      ...(typeof data.url === 'string' ? { url: data.url } : {}),
      ...(typeof data.title === 'string' ? { title: data.title } : {}),
      ...(tabId ? { tabId } : {}),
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
              event: INTERACTION_PAGE_STORAGE_EVENTS.RESULT,
              value: resultPayload as unknown as Record<string, unknown>,
            },
            storePublishEventId: (this.body?.storePublishEventId ?? 0) + 1,
          }
        : {}),
    };
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.onPageCallStored(signal);
  }

  @onStorageChanged(INTERACTION_PAGE_STORAGE_EVENTS.CALL)
  private onPageCallStored(signal: Signal): void {
    const parsedCall = parseInteractionPageCall(signal?.value);
    if (parsedCall && parsedCall.callId !== this.body?.lastProcessedCallId) {
      const targetSignal = INTERACTION_PAGE_TOOL_TO_SIGNAL[parsedCall.toolName];
      this.updateDisposition({
        lastProcessedCallId: parsedCall.callId,
        pendingCallDispatch: {
          signal: targetSignal,
          payload: parsedCall.args,
        },
        callDispatchEventId: (this.body?.callDispatchEventId ?? 0) + 1,
      });
    }
  }

  private async executePageActionSignal<
    TInput extends { tabId?: number; callId?: string },
    TRaw,
  >(
    action: InteractionPageToolName,
    signal: Signal,
    schema: {
      safeParse: (
        value: unknown,
      ) => { success: true; data: TInput } | { success: false; error: { message: string } };
    },
    run: (tabId: number, input: TInput) => Promise<TRaw>,
    buildSuccessPatch: (raw: TRaw, input: TInput, tabId: number) => Partial<InteractionPageBody>,
  ): Promise<void> {
    const parsed = schema.safeParse(signal?.value ?? {});
    const patch = parsed.success
      ? await this.runPageActionOnResolvedTab(action, parsed.data, run, buildSuccessPatch)
      : this.buildErrorPatch(action, parsed.error.message);

    this.updateDisposition(patch);
  }

  private async runPageActionOnResolvedTab<
    TInput extends { tabId?: number; callId?: string },
    TRaw,
  >(
    action: InteractionPageToolName,
    input: TInput,
    run: (tabId: number, input: TInput) => Promise<TRaw>,
    buildSuccessPatch: (raw: TRaw, input: TInput, tabId: number) => Partial<InteractionPageBody>,
  ): Promise<Partial<InteractionPageBody>> {
    let patch: Partial<InteractionPageBody>;
    try {
      const tabId = await this.resolveTargetTabId(input.tabId);
      patch = tabId
        ? buildSuccessPatch(await run(tabId, input), input, tabId)
        : this.buildErrorPatch(action, 'No active http(s) web tab found', input.callId);
    } catch (error) {
      patch = this.buildErrorPatch(
        action,
        error instanceof Error ? error.message : String(error),
        input.callId,
        input.tabId,
      );
    }
    return patch;
  }

  protected override async onClick(signal: Signal): Promise<void> {
    await this.executePageActionSignal(
      'page_click',
      signal,
      clickPayloadSchema,
      (tabId, input) =>
        this.runPageScript(tabId, pageClickScript, {
          selector: input.selector ?? '',
          text: input.text ?? '',
          role: input.role ?? '',
          index: input.index ?? 0,
        }),
      (raw, input, tabId) => {
        const outcome: ClickedResult = {
          ...raw,
          ...(input.callId ? { callId: input.callId } : {}),
          tabId,
        };
        const shouldRefreshPostClick = outcome.clicked && !outcome.triggersNavigation;
        return {
          ...this.buildUnifiedResultPatch(
            'page_click',
            outcome.clicked,
            outcome as unknown as Record<string, unknown>,
            input.callId,
            tabId,
          ),
          pendingClicked: outcome,
          clickedEventId: (this.body?.clickedEventId ?? 0) + 1,
          ...(shouldRefreshPostClick
            ? {
                pendingPostActionMapTabId: tabId,
                postActionMapEventId: (this.body?.postActionMapEventId ?? 0) + 1,
              }
            : {}),
        };
      },
    );
  }

  protected override async onScroll(signal: Signal): Promise<void> {
    await this.executePageActionSignal(
      'page_scroll',
      signal,
      scrollPayloadSchema,
      (tabId, input) =>
        this.runPageScript(tabId, pageScrollScript, {
          direction: input.direction,
          amount: input.amount,
          selector: input.selector ?? '',
          behavior: input.behavior,
        }),
      (raw, input, tabId) => {
        const outcome: ScrolledResult = {
          ...raw,
          ...(input.callId ? { callId: input.callId } : {}),
          tabId,
        };
        return {
          ...this.buildUnifiedResultPatch(
            'page_scroll',
            outcome.scrolled,
            outcome as unknown as Record<string, unknown>,
            input.callId,
            tabId,
          ),
          pendingScrolled: outcome,
          scrolledEventId: (this.body?.scrolledEventId ?? 0) + 1,
          pendingPostActionMapTabId: tabId,
          postActionMapEventId: (this.body?.postActionMapEventId ?? 0) + 1,
        };
      },
    );
  }

  protected override async onListenEvent(signal: Signal): Promise<void> {
    await this.executePageActionSignal(
      'page_listen_event',
      signal,
      listenEventPayloadSchema,
      (tabId, input) =>
        this.runPageScript(tabId, pageListenEventScript, {
          eventName: input.eventName,
          selector: input.selector ?? '',
          timeoutMs: input.timeoutMs,
        }),
      (raw, input, tabId) => {
        const outcome: EventCapturedResult = {
          ...raw,
          ...(input.callId ? { callId: input.callId } : {}),
          tabId,
        };
        return {
          ...this.buildUnifiedResultPatch(
            'page_listen_event',
            outcome.fired,
            outcome as unknown as Record<string, unknown>,
            input.callId,
            tabId,
          ),
          pendingEventCaptured: outcome,
          eventCapturedEventId: (this.body?.eventCapturedEventId ?? 0) + 1,
        };
      },
    );
  }

  protected override async onSelectDropdown(signal: Signal): Promise<void> {
    await this.executePageActionSignal(
      'page_select_dropdown',
      signal,
      selectDropdownPayloadSchema,
      (tabId, input) =>
        this.runPageScript(tabId, pageSelectDropdownScript, {
          selector: input.selector ?? '',
          label: input.label ?? '',
          value: input.value ?? '',
          optionText: input.optionText ?? '',
          optionIndex: input.optionIndex ?? -1,
        }),
      (raw, input, tabId) => {
        const outcome: DropdownSelectedResult = {
          ...raw,
          ...(input.callId ? { callId: input.callId } : {}),
          tabId,
        };
        return {
          ...this.buildUnifiedResultPatch(
            'page_select_dropdown',
            outcome.selected,
            outcome as unknown as Record<string, unknown>,
            input.callId,
            tabId,
          ),
          pendingDropdownSelected: outcome,
          dropdownSelectedEventId: (this.body?.dropdownSelectedEventId ?? 0) + 1,
          pendingPostActionMapTabId: tabId,
          postActionMapEventId: (this.body?.postActionMapEventId ?? 0) + 1,
        };
      },
    );
  }

  protected override async onReadText(signal: Signal): Promise<void> {
    await this.executePageActionSignal(
      'page_read_text',
      signal,
      readTextPayloadSchema,
      (tabId, input) =>
        this.runPageScript(tabId, pageReadTextScript, {
          selector: input.selector ?? '',
          maxLength: input.maxLength,
        }),
      (raw, input, tabId) => {
        const outcome: TextReadResult = {
          ...raw,
          ...(input.callId ? { callId: input.callId } : {}),
          tabId,
        };
        return {
          ...this.buildUnifiedResultPatch(
            'page_read_text',
            true,
            outcome as unknown as Record<string, unknown>,
            input.callId,
            tabId,
          ),
          pendingTextRead: outcome,
          textReadEventId: (this.body?.textReadEventId ?? 0) + 1,
        };
      },
    );
  }

  protected override async onListLinks(signal: Signal): Promise<void> {
    await this.executePageActionSignal(
      'page_list_links',
      signal,
      listLinksPayloadSchema,
      (tabId, input) =>
        this.runPageScript(tabId, pageListLinksScript, {
          selector: input.selector ?? '',
          filterText: input.filterText ?? '',
          limit: input.limit,
          includeHref: input.includeHref,
        }),
      (raw, input, tabId) => {
        const outcome: LinksListedResult = {
          ...raw,
          ...(input.callId ? { callId: input.callId } : {}),
          tabId,
        };
        return {
          ...this.buildUnifiedResultPatch(
            'page_list_links',
            true,
            outcome as unknown as Record<string, unknown>,
            input.callId,
            tabId,
          ),
          pendingLinksListed: outcome,
          linksListedEventId: (this.body?.linksListedEventId ?? 0) + 1,
        };
      },
    );
  }

  protected override async onListMenuItems(signal: Signal): Promise<void> {
    await this.executePageActionSignal(
      'page_list_menu_items',
      signal,
      listMenuItemsPayloadSchema,
      (tabId, input) =>
        this.runPageScript(tabId, pageListMenuItemsScript, {
          selector: input.selector ?? '',
          limit: input.limit,
        }),
      (raw, input, tabId) => {
        const outcome: MenuItemsListedResult = {
          ...raw,
          ...(input.callId ? { callId: input.callId } : {}),
          tabId,
        };
        return {
          ...this.buildUnifiedResultPatch(
            'page_list_menu_items',
            true,
            outcome as unknown as Record<string, unknown>,
            input.callId,
            tabId,
          ),
          pendingMenuItemsListed: outcome,
          menuItemsListedEventId: (this.body?.menuItemsListedEventId ?? 0) + 1,
        };
      },
    );
  }

  protected override async onListFormItems(signal: Signal): Promise<void> {
    await this.executePageActionSignal(
      'page_list_form_items',
      signal,
      listFormItemsPayloadSchema,
      (tabId, input) =>
        this.runPageScript(tabId, pageListFormItemsScript, {
          selector: input.selector ?? '',
          limit: input.limit,
        }),
      (raw, input, tabId) => {
        const outcome: FormItemsListedResult = {
          ...raw,
          ...(input.callId ? { callId: input.callId } : {}),
          tabId,
        };
        return {
          ...this.buildUnifiedResultPatch(
            'page_list_form_items',
            true,
            outcome as unknown as Record<string, unknown>,
            input.callId,
            tabId,
          ),
          pendingFormItemsListed: outcome,
          formItemsListedEventId: (this.body?.formItemsListedEventId ?? 0) + 1,
        };
      },
    );
  }

  protected override async onFillForm(signal: Signal): Promise<void> {
    await this.executePageActionSignal(
      'page_fill_form',
      signal,
      fillFormPayloadSchema,
      (tabId, input) =>
        this.runPageScript(tabId, pageFillFormScript, {
          formSelector: input.formSelector ?? '',
          fields: input.fields.map((field) => ({
            selector: field.selector ?? '',
            label: field.label ?? '',
            name: field.name ?? '',
            placeholder: field.placeholder ?? '',
            value: field.value ?? '',
            hasChecked: typeof field.checked === 'boolean',
            checked: Boolean(field.checked),
          })),
          submit: input.submit,
        }),
      (raw, input, tabId) => {
        const outcome: FormFilledResult = {
          ...raw,
          ...(input.callId ? { callId: input.callId } : {}),
          tabId,
        };
        return {
          ...this.buildUnifiedResultPatch(
            'page_fill_form',
            outcome.filledCount > 0,
            outcome as unknown as Record<string, unknown>,
            input.callId,
            tabId,
          ),
          pendingFormFilled: outcome,
          formFilledEventId: (this.body?.formFilledEventId ?? 0) + 1,
          pendingPostActionMapTabId: tabId,
          postActionMapEventId: (this.body?.postActionMapEventId ?? 0) + 1,
        };
      },
    );
  }

  protected override async onFillField(signal: Signal): Promise<void> {
    await this.executePageActionSignal(
      'page_fill_field',
      signal,
      fillFieldPayloadSchema,
      (tabId, input) =>
        this.runPageScript(tabId, pageFillFieldScript, {
          selector: input.selector ?? '',
          label: input.label ?? '',
          placeholder: input.placeholder ?? '',
          value: input.value,
          clearFirst: input.clearFirst,
          submit: input.submit,
        }),
      (raw, input, tabId) => {
        const outcome: FieldFilledResult = {
          ...raw,
          ...(input.callId ? { callId: input.callId } : {}),
          tabId,
        };
        return {
          ...this.buildUnifiedResultPatch(
            'page_fill_field',
            outcome.filled,
            outcome as unknown as Record<string, unknown>,
            input.callId,
            tabId,
          ),
          pendingFieldFilled: outcome,
          fieldFilledEventId: (this.body?.fieldFilledEventId ?? 0) + 1,
          pendingPostActionMapTabId: tabId,
          postActionMapEventId: (this.body?.postActionMapEventId ?? 0) + 1,
        };
      },
    );
  }


  protected override async onGetMap(signal: Signal): Promise<void> {
    const parsed = getMapPayloadSchema.safeParse(signal?.value ?? {});
    const patch = parsed.success
      ? await this.fetchAndPersistPageMapPatch(parsed.data.tabId)
      : this.buildGetMapErrorPatch(parsed.error.message);

    this.updateDisposition(patch);
  }

  private async fetchAndPersistPageMapPatch(
    explicitTabId?: number,
  ): Promise<Partial<InteractionPageBody>> {
    let patch: Partial<InteractionPageBody>;
    try {
      const tabId = await this.resolveTargetTabId(explicitTabId);
      patch = tabId
        ? await this.extractPageMapForResolvedTab(tabId)
        : this.buildGetMapErrorPatch('No active http(s) web tab found');
    } catch (error) {
      patch = this.buildGetMapErrorPatch(error instanceof Error ? error.message : String(error));
    }
    return patch;
  }

  private async extractPageMapForResolvedTab(
    tabId: number,
  ): Promise<Partial<InteractionPageBody>> {
    const raw = await this.runPageScript(tabId, extractPageMapScript, undefined);
    const mapPayload: PageMap = { ...raw, tabId };
    await this.persistPageMapByUrl(mapPayload);
    return {
      pendingPageMap: mapPayload,
      pageMapEventId: (this.body?.pageMapEventId ?? 0) + 1,
      lastMappedTabUrlKey: `${tabId}|${mapPayload.url}|${mapPayload.title ?? ''}`,
      lastMappedAt: Date.now(),
    };
  }

  private buildGetMapErrorPatch(message: string): Partial<InteractionPageBody> {
    return {
      pendingError: {
        action: 'page_get_map',
        operation: 'page_get_map',
        message,
        timestamp: Date.now(),
      },
      errorEventId: (this.body?.errorEventId ?? 0) + 1,
    };
  }

  @onDispositionChanged<number>('callDispatchEventId')
  private onCallDispatchEventIdChanged(eventId?: number): void {
    const pending = this.body?.pendingCallDispatch;
    if (eventId && pending) {
      this.pulse(pending.signal, pending.payload);
    }
  }

  @onDispositionChanged<number>('clickedEventId')
  private onClickedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingClicked) {
      this.pulse(SignalType.CLICKED, this.body.pendingClicked);
    }
  }

  @onDispositionChanged<number>('scrolledEventId')
  private onScrolledEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingScrolled) {
      this.pulse(SignalType.SCROLLED, this.body.pendingScrolled);
    }
  }

  @onDispositionChanged<number>('eventCapturedEventId')
  private onEventCapturedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingEventCaptured) {
      this.pulse(SignalType.EVENT_CAPTURED, this.body.pendingEventCaptured);
    }
  }

  @onDispositionChanged<number>('dropdownSelectedEventId')
  private onDropdownSelectedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingDropdownSelected) {
      this.pulse(SignalType.DROPDOWN_SELECTED, this.body.pendingDropdownSelected);
    }
  }

  @onDispositionChanged<number>('textReadEventId')
  private onTextReadEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingTextRead) {
      this.pulse(SignalType.TEXT_READ, this.body.pendingTextRead);
    }
  }

  @onDispositionChanged<number>('linksListedEventId')
  private onLinksListedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingLinksListed) {
      this.pulse(SignalType.LINKS_LISTED, this.body.pendingLinksListed);
    }
  }

  @onDispositionChanged<number>('menuItemsListedEventId')
  private onMenuItemsListedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingMenuItemsListed) {
      this.pulse(SignalType.MENU_ITEMS_LISTED, this.body.pendingMenuItemsListed);
    }
  }

  @onDispositionChanged<number>('formItemsListedEventId')
  private onFormItemsListedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingFormItemsListed) {
      this.pulse(SignalType.FORM_ITEMS_LISTED, this.body.pendingFormItemsListed);
    }
  }

  @onDispositionChanged<number>('formFilledEventId')
  private onFormFilledEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingFormFilled) {
      this.pulse(SignalType.FORM_FILLED, this.body.pendingFormFilled);
    }
  }

  @onDispositionChanged<number>('fieldFilledEventId')
  private onFieldFilledEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingFieldFilled) {
      this.pulse(SignalType.FIELD_FILLED, this.body.pendingFieldFilled);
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

  @onDispositionChanged<number>('pageMapEventId')
  private onPageMapEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingPageMap) {
      this.pulse(SignalType.MAP_EXTRACTED, this.body.pendingPageMap);
    }
  }

  @onDispositionChanged<number>('pageMapEventId')
  private onPageMapEventIdPublishToStore(eventId?: number): void {
    if (eventId && this.body?.pendingPageMap) {
      this.pulse(CommunicationSignalType.SET, {
        event: INTERACTION_PAGE_STORAGE_EVENTS.MAP,
        value: this.body.pendingPageMap,
      });
    }
  }

  @onDispositionChanged<number>('postActionMapEventId')
  private onPostActionMapEventIdChanged(eventId?: number): void {
    const tabId = this.body?.pendingPostActionMapTabId;
    if (eventId && tabId) {
      this.schedulePageMapRefresh(
        tabId,
        undefined,
        INTERACTION_PAGE_POST_ACTION_REFRESH_MS,
        true,
      );
    }
  }

  @onDispositionChanged<number>('toolsPublishEventId')
  private onToolsPublishEventIdChanged(eventId?: number): void {
    if (eventId) {
      this.pulse(CommunicationSignalType.SET, {
        event: INTERACTION_PAGE_STORAGE_EVENTS.TOOLS,
        value: buildInteractionPageToolsCatalog(),
      });
    }
  }
}

export default EngineInteractionPage;
