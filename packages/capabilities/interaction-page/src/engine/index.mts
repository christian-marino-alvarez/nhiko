import {
  Capability,
  onDispositionEqual,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine';
import { z } from 'zod';
import {
  DEFAULT_INTERACTION_PAGE_BODY,
  DataType,
  ENGINE_INTERACTION_PAGE_CAPABILITY_ID,
  INTERACTION_PAGE_ACTION_SETTLE_MAX_MS,
  INTERACTION_PAGE_ACTION_SETTLE_QUIET_MS,
  INTERACTION_PAGE_AIM,
  INTERACTION_PAGE_ASSISTED_SCROLL_GUARD_MS,
  INTERACTION_PAGE_INTERNAL_SCHEMA_FIELDS,
  INTERACTION_PAGE_SCREENSHOT_MAX_DIMENSION,
  INTERACTION_PAGE_SCREENSHOT_QUALITY,
  INTERACTION_PAGE_SCROLL_SETTLE_MS,
  INTERACTION_PAGE_SIGNAL_TO_TOOL,
  INTERACTION_PAGE_STORAGE_EVENTS,
  INTERACTION_PAGE_TOOL_ANNOTATIONS,
  INTERACTION_PAGE_TOOL_PRIORITIES,
  INTERACTION_PAGE_TOOL_SCOPES,
  INTERACTION_PAGE_TOOL_TO_SIGNAL,
  INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS,
  INTERACTION_PAGE_USER_SCROLL_MIN_DELTA_PX,
  INTERACTION_PAGE_USER_SCROLL_STORAGE_KEY,
  INTERACTION_PAGE_VISUAL_ACTIONS,
  INTERACTION_PAGE_VISUAL_SETTLE_MS,
  SignalType,
} from '../constants.mjs';
import {
  pageClickScript,
  pageFillScript,
  pageListenEventsScript,
  pageObserveUserScrollScript,
  pagePressKeyScript,
  pageReadArticleScript,
  pageReadFormScript,
  pageReadItemScript,
  pageReadListScript,
  pageReadSectionScript,
  pageReadTextScript,
  pageReadTitleScript,
  pageReadTitlesScript,
  pageScrollScript,
  pageSelectScript,
  pageSummaryScript,
} from '../page-scripts.mjs';
import {
  clickPayloadSchema,
  fillPayloadSchema,
  interactionPageCallEnvelopeSchema,
  listenEventsPayloadSchema,
  pageSummaryPayloadSchema,
  pressKeyPayloadSchema,
  readArticlePayloadSchema,
  readFormPayloadSchema,
  readItemPayloadSchema,
  readListPayloadSchema,
  readSectionPayloadSchema,
  readTextPayloadSchema,
  readTitlePayloadSchema,
  readTitlesPayloadSchema,
  scrollPayloadSchema,
  selectPayloadSchema,
  userScrollEventSchema,
} from '../schema.mjs';
import type {
  InteractionPageBody,
  InteractionPageCallEnvelope,
  InteractionPageError,
  InteractionPagePendingDispatch,
  InteractionPageResult,
  InteractionPageToolName,
  UserScrollEvent,
} from '../types.mjs';

export class EngineInteractionPage extends Capability<InteractionPageBody> {
  public static readonly __ID__: string = ENGINE_INTERACTION_PAGE_CAPABILITY_ID;
  public static readonly AIM: string = INTERACTION_PAGE_AIM;

  public static override disposition: Disposition<InteractionPageBody> = {
    aim: {
      description: INTERACTION_PAGE_AIM,
      body: { ...DEFAULT_INTERACTION_PAGE_BODY },
    },
    reactTo: [
      SignalType.SUMMARY,
      SignalType.CLICK,
      SignalType.SCROLL,
      SignalType.PRESS_KEY,
      SignalType.FILL,
      SignalType.SELECT,
      SignalType.READ_FORM,
      SignalType.READ_TEXT,
      SignalType.READ_SECTION,
      SignalType.READ_LIST,
      SignalType.READ_ITEM,
      SignalType.READ_ARTICLE,
      SignalType.READ_TITLE,
      SignalType.READ_TITLES,
      SignalType.LISTEN_EVENTS,
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      {
        signal: SignalType.SUMMARY,
        type: DataType.SUMMARY_PAYLOAD,
        schema: pageSummaryPayloadSchema,
        description:
          'Extract a structured summary of the active page: title, description, and body sections (head, content, footer)',
        handler: EngineInteractionPage.prototype.handleSummary,
      },
      {
        signal: SignalType.CLICK,
        type: DataType.CLICK_PAYLOAD,
        schema: clickPayloadSchema,
        description:
          'Click an interactive element on the active page matched by CSS selector, visible text, optional nearby context, role, or index',
        handler: EngineInteractionPage.prototype.handleClick,
      },
      {
        signal: SignalType.SCROLL,
        type: DataType.SCROLL_PAYLOAD,
        schema: scrollPayloadSchema,
        description:
          'Scroll the active page or a scrollable container by direction, pixel amount, or behavior',
        handler: EngineInteractionPage.prototype.handleScroll,
      },
      {
        signal: SignalType.PRESS_KEY,
        type: DataType.PRESS_KEY_PAYLOAD,
        schema: pressKeyPayloadSchema,
        description:
          'Press a keyboard navigation or control key on the active page to step through media galleries or dismiss overlays',
        handler: EngineInteractionPage.prototype.handlePressKey,
      },
      {
        signal: SignalType.FILL,
        type: DataType.FILL_PAYLOAD,
        schema: fillPayloadSchema,
        description:
          'Fill one input/textarea or multiple form fields on the active page with optional submit',
        handler: EngineInteractionPage.prototype.handleFill,
      },
      {
        signal: SignalType.SELECT,
        type: DataType.SELECT_PAYLOAD,
        schema: selectPayloadSchema,
        description:
          'Select an option in a native <select> or ARIA dropdown by value, visible text, or optionIndex',
        handler: EngineInteractionPage.prototype.handleSelect,
      },
      {
        signal: SignalType.READ_FORM,
        type: DataType.READ_FORM_PAYLOAD,
        schema: readFormPayloadSchema,
        description:
          'Read visible forms and their controls (labels, names, values, options) from the active page',
        handler: EngineInteractionPage.prototype.handleReadForm,
      },
      {
        signal: SignalType.READ_TEXT,
        type: DataType.READ_TEXT_PAYLOAD,
        schema: readTextPayloadSchema,
        description:
          'Read visible text from the active page or a matching CSS selector',
        handler: EngineInteractionPage.prototype.handleReadText,
      },
      {
        signal: SignalType.READ_SECTION,
        type: DataType.READ_SECTION_PAYLOAD,
        schema: readSectionPayloadSchema,
        description:
          'Read <section>, [role="region"], or <main> blocks from the active page',
        handler: EngineInteractionPage.prototype.handleReadSection,
      },
      {
        signal: SignalType.READ_LIST,
        type: DataType.READ_LIST_PAYLOAD,
        schema: readListPayloadSchema,
        description:
          'Read <ul>, <ol>, or [role="list"] elements and their items from the active page',
        handler: EngineInteractionPage.prototype.handleReadList,
      },
      {
        signal: SignalType.READ_ITEM,
        type: DataType.READ_ITEM_PAYLOAD,
        schema: readItemPayloadSchema,
        description:
          'Read a single <li> or [role="listitem"] element (text and links) from the active page',
        handler: EngineInteractionPage.prototype.handleReadItem,
      },
      {
        signal: SignalType.READ_ARTICLE,
        type: DataType.READ_ARTICLE_PAYLOAD,
        schema: readArticlePayloadSchema,
        description:
          'Read <article> or [role="article"] blocks from the active page',
        handler: EngineInteractionPage.prototype.handleReadArticle,
      },
      {
        signal: SignalType.READ_TITLE,
        type: DataType.READ_TITLE_PAYLOAD,
        schema: readTitlePayloadSchema,
        description:
          'Read the document title and primary H1 heading from the active page',
        handler: EngineInteractionPage.prototype.handleReadTitle,
      },
      {
        signal: SignalType.READ_TITLES,
        type: DataType.READ_TITLES_PAYLOAD,
        schema: readTitlesPayloadSchema,
        description:
          'Read heading elements (h1, h2, h3 by default) from the active page or a selector scope',
        handler: EngineInteractionPage.prototype.handleReadTitles,
      },
      {
        signal: SignalType.LISTEN_EVENTS,
        type: DataType.LISTEN_EVENTS_PAYLOAD,
        schema: listenEventsPayloadSchema,
        description:
          'Wait for one or more DOM events on the active page or a matching CSS selector until fired or timeout',
        handler: EngineInteractionPage.prototype.handleListenEvents,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Receive interaction.page.call commands from OffscreenBrainUca',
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
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        description: 'Error payload emitted when a page tool execution fails',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Publish interaction.page.{result,error,tools} via Session Storage',
      },
    ],
  };

  public constructor(id: string = EngineInteractionPage.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    queueMicrotask(() => {
      this.updateDisposition({ ready: true });
    });
  }

  private handleSummary(signal: Signal): void {
    const parsed = pageSummaryPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const args = this.sanitizeScriptArgs({ maxLength: parsed.data.maxLength });
      void this.executePageTool('page', parsed.data.callId, parsed.data.tabId, pageSummaryScript, args);
    } else {
      const patch = this.buildValidationErrorPatch('page', signal?.value, parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private handleClick(signal: Signal): void {
    const parsed = clickPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const args = this.sanitizeScriptArgs({
        selector: parsed.data.selector,
        text: parsed.data.text,
        context: parsed.data.context,
        role: parsed.data.role,
        index: parsed.data.index,
        settleQuietMs: INTERACTION_PAGE_ACTION_SETTLE_QUIET_MS,
        settleMaxMs: INTERACTION_PAGE_ACTION_SETTLE_MAX_MS,
        assistedGuardMs: INTERACTION_PAGE_ASSISTED_SCROLL_GUARD_MS,
      });
      void this.executePageTool('page.click', parsed.data.callId, parsed.data.tabId, pageClickScript, args);
    } else {
      const patch = this.buildValidationErrorPatch('page.click', signal?.value, parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private handleScroll(signal: Signal): void {
    const parsed = scrollPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const args = this.sanitizeScriptArgs({
        direction: parsed.data.direction,
        amount: parsed.data.amount,
        selector: parsed.data.selector,
        behavior: parsed.data.behavior,
        settleMs: INTERACTION_PAGE_SCROLL_SETTLE_MS,
        assistedGuardMs: INTERACTION_PAGE_ASSISTED_SCROLL_GUARD_MS,
      });
      void this.executePageTool('page.scroll', parsed.data.callId, parsed.data.tabId, pageScrollScript, args);
    } else {
      const patch = this.buildValidationErrorPatch('page.scroll', signal?.value, parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private handlePressKey(signal: Signal): void {
    const parsed = pressKeyPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const args = this.sanitizeScriptArgs({
        key: parsed.data.key,
        repeat: parsed.data.repeat,
        settleMs: INTERACTION_PAGE_VISUAL_SETTLE_MS,
        assistedGuardMs: INTERACTION_PAGE_ASSISTED_SCROLL_GUARD_MS,
      });
      void this.executePageTool('page.press_key', parsed.data.callId, parsed.data.tabId, pagePressKeyScript, args);
    } else {
      const patch = this.buildValidationErrorPatch('page.press_key', signal?.value, parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private handleFill(signal: Signal): void {
    const parsed = fillPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const args = this.sanitizeScriptArgs({
        selector: parsed.data.selector,
        label: parsed.data.label,
        placeholder: parsed.data.placeholder,
        value: parsed.data.value,
        checked: parsed.data.checked,
        clearFirst: parsed.data.clearFirst,
        formSelector: parsed.data.formSelector,
        fields: parsed.data.fields,
        submit: parsed.data.submit,
        settleQuietMs: INTERACTION_PAGE_ACTION_SETTLE_QUIET_MS,
        settleMaxMs: INTERACTION_PAGE_ACTION_SETTLE_MAX_MS,
        assistedGuardMs: INTERACTION_PAGE_ASSISTED_SCROLL_GUARD_MS,
      });
      void this.executePageTool('page.fill', parsed.data.callId, parsed.data.tabId, pageFillScript, args);
    } else {
      const patch = this.buildValidationErrorPatch('page.fill', signal?.value, parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private handleSelect(signal: Signal): void {
    const parsed = selectPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const args = this.sanitizeScriptArgs({
        selector: parsed.data.selector,
        label: parsed.data.label,
        value: parsed.data.value,
        optionText: parsed.data.optionText,
        optionIndex: parsed.data.optionIndex,
        settleQuietMs: INTERACTION_PAGE_ACTION_SETTLE_QUIET_MS,
        settleMaxMs: INTERACTION_PAGE_ACTION_SETTLE_MAX_MS,
        assistedGuardMs: INTERACTION_PAGE_ASSISTED_SCROLL_GUARD_MS,
      });
      void this.executePageTool('page.select', parsed.data.callId, parsed.data.tabId, pageSelectScript, args);
    } else {
      const patch = this.buildValidationErrorPatch('page.select', signal?.value, parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private handleReadForm(signal: Signal): void {
    const parsed = readFormPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const args = this.sanitizeScriptArgs({
        selector: parsed.data.selector,
        limit: parsed.data.limit,
      });
      void this.executePageTool('page.read_form', parsed.data.callId, parsed.data.tabId, pageReadFormScript, args);
    } else {
      const patch = this.buildValidationErrorPatch('page.read_form', signal?.value, parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private handleReadText(signal: Signal): void {
    const parsed = readTextPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const args = this.sanitizeScriptArgs({
        selector: parsed.data.selector,
        maxLength: parsed.data.maxLength,
      });
      void this.executePageTool('page.read_text', parsed.data.callId, parsed.data.tabId, pageReadTextScript, args);
    } else {
      const patch = this.buildValidationErrorPatch('page.read_text', signal?.value, parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private handleReadSection(signal: Signal): void {
    const parsed = readSectionPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const args = this.sanitizeScriptArgs({
        selector: parsed.data.selector,
        index: parsed.data.index,
        maxLength: parsed.data.maxLength,
      });
      void this.executePageTool('page.read_section', parsed.data.callId, parsed.data.tabId, pageReadSectionScript, args);
    } else {
      const patch = this.buildValidationErrorPatch('page.read_section', signal?.value, parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private handleReadList(signal: Signal): void {
    const parsed = readListPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const args = this.sanitizeScriptArgs({
        selector: parsed.data.selector,
        index: parsed.data.index,
        limit: parsed.data.limit,
      });
      void this.executePageTool('page.read_list', parsed.data.callId, parsed.data.tabId, pageReadListScript, args);
    } else {
      const patch = this.buildValidationErrorPatch('page.read_list', signal?.value, parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private handleReadItem(signal: Signal): void {
    const parsed = readItemPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const args = this.sanitizeScriptArgs({
        selector: parsed.data.selector,
        listSelector: parsed.data.listSelector,
        index: parsed.data.index,
        maxLength: parsed.data.maxLength,
      });
      void this.executePageTool('page.read_item', parsed.data.callId, parsed.data.tabId, pageReadItemScript, args);
    } else {
      const patch = this.buildValidationErrorPatch('page.read_item', signal?.value, parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private handleReadArticle(signal: Signal): void {
    const parsed = readArticlePayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const args = this.sanitizeScriptArgs({
        selector: parsed.data.selector,
        index: parsed.data.index,
        maxLength: parsed.data.maxLength,
      });
      void this.executePageTool('page.read_article', parsed.data.callId, parsed.data.tabId, pageReadArticleScript, args);
    } else {
      const patch = this.buildValidationErrorPatch('page.read_article', signal?.value, parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private handleReadTitle(signal: Signal): void {
    const parsed = readTitlePayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      void this.executePageTool('page.read_title', parsed.data.callId, parsed.data.tabId, pageReadTitleScript);
    } else {
      const patch = this.buildValidationErrorPatch('page.read_title', signal?.value, parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private handleReadTitles(signal: Signal): void {
    const parsed = readTitlesPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const args = this.sanitizeScriptArgs({
        selector: parsed.data.selector,
        levels: parsed.data.levels,
        limit: parsed.data.limit,
      });
      void this.executePageTool('page.read_titles', parsed.data.callId, parsed.data.tabId, pageReadTitlesScript, args);
    } else {
      const patch = this.buildValidationErrorPatch('page.read_titles', signal?.value, parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private handleListenEvents(signal: Signal): void {
    const parsed = listenEventsPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const resolvedEvents = this.resolveListenEventNames(parsed.data.events, parsed.data.eventName);
      const args = this.sanitizeScriptArgs({
        events: resolvedEvents,
        selector: parsed.data.selector,
        timeoutMs: parsed.data.timeoutMs,
      });
      void this.executePageTool('page.listen_events', parsed.data.callId, parsed.data.tabId, pageListenEventsScript, args);
    } else {
      const patch = this.buildValidationErrorPatch('page.listen_events', signal?.value, parsed.error.message);
      this.updateDisposition(patch);
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleInteractionCallFromStorage(signal as Signal<InteractionPageCallEnvelope>);
    this.handleUserScrollFromStorage(signal as Signal<UserScrollEvent>);
  }

  private async blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const value = typeof reader.result === 'string' ? reader.result : '';
        resolve(value);
      };
      reader.onerror = () => {
        reject(new Error('Failed to convert screenshot blob to data URL.'));
      };
      reader.readAsDataURL(blob);
    });
  }

  private async resizeBitmapWithCanvas(
    bitmap: ImageBitmap,
    scale: number,
    fallbackDataUrl: string,
  ): Promise<string> {
    let result = fallbackDataUrl;
    const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
    const targetHeight = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(targetWidth, targetHeight);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
      const scaledBlob = await canvas.convertToBlob({
        type: 'image/jpeg',
        quality: INTERACTION_PAGE_SCREENSHOT_QUALITY / 100,
      });
      const encoded = await this.blobToDataUrl(scaledBlob);
      result = encoded || fallbackDataUrl;
    }
    return result;
  }

  private async downscaleScreenshot(rawDataUrl: string): Promise<string> {
    let result = rawDataUrl;
    try {
      const fetched = await fetch(rawDataUrl);
      const blob = await fetched.blob();
      const bitmap = await createImageBitmap(blob);
      const longestSide = Math.max(bitmap.width, bitmap.height);
      const scale =
        longestSide > INTERACTION_PAGE_SCREENSHOT_MAX_DIMENSION
          ? INTERACTION_PAGE_SCREENSHOT_MAX_DIMENSION / longestSide
          : 1;
      if (scale < 1 && typeof OffscreenCanvas !== 'undefined') {
        result = await this.resizeBitmapWithCanvas(bitmap, scale, rawDataUrl);
      }
      bitmap.close();
    } catch {
      result = rawDataUrl;
    }
    return result;
  }

  private async captureTabScreenshot(windowId?: number): Promise<string | undefined> {
    let imageDataUrl: string | undefined;
    try {
      const options = {
        format: 'jpeg' as const,
        quality: INTERACTION_PAGE_SCREENSHOT_QUALITY,
      };
      const rawDataUrl =
        typeof windowId === 'number' && windowId > 0
          ? await chrome.tabs.captureVisibleTab(windowId, options)
          : await chrome.tabs.captureVisibleTab(options);
      if (rawDataUrl) {
        imageDataUrl = await this.downscaleScreenshot(rawDataUrl);
      }
    } catch {
      imageDataUrl = undefined;
    }
    return imageDataUrl;
  }

  private async installUserScrollObserver(tabId: number): Promise<void> {
    try {
      const args = {
        eventName: INTERACTION_PAGE_STORAGE_EVENTS.USER_SCROLL,
        storageKey: INTERACTION_PAGE_USER_SCROLL_STORAGE_KEY,
        debounceMs: INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS,
        minDeltaPx: INTERACTION_PAGE_USER_SCROLL_MIN_DELTA_PX,
      };
      await chrome.scripting.executeScript({
        target: { tabId },
        func: pageObserveUserScrollScript,
        args: [args],
      });
    } catch {
      // Non-critical if page restricts injection after navigation
    }
  }

  private async readLiveTabState(tabId: number): Promise<chrome.tabs.Tab | undefined> {
    let tab: chrome.tabs.Tab | undefined;
    try {
      tab = await chrome.tabs.get(tabId);
    } catch {
      tab = undefined;
    }
    return tab;
  }

  private isTabNavigatingAfterAction(
    previousUrl: string | undefined,
    liveTab: chrome.tabs.Tab | undefined,
    data: Record<string, unknown>,
  ): boolean {
    const beforeCanonical = (previousUrl ?? '').split('#')[0] ?? '';
    const liveCanonical = (liveTab?.url ?? '').split('#')[0] ?? '';
    const tabUrlChanged = Boolean(beforeCanonical && liveCanonical && liveCanonical !== beforeCanonical);
    const tabLoading = liveTab?.status === 'loading';
    return Boolean(
      tabUrlChanged ||
        tabLoading ||
        data.urlChanged === true ||
        data.navigationTriggered === true ||
        data.opensNewTab === true,
    );
  }

  private async enrichInteractiveVisualData(
    tab: { id: number; windowId?: number; url?: string; title?: string; active?: boolean },
    data: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const liveTab = await this.readLiveTabState(tab.id);
    const navigated = this.isTabNavigatingAfterAction(tab.url, liveTab, data);
    let enriched: Record<string, unknown>;
    if (navigated) {
      enriched = {
        ...data,
        navigated: true,
        source: 'assisted',
      };
    } else {
      const isActive = (liveTab?.active ?? tab.active) === true;
      const windowId = liveTab?.windowId ?? tab.windowId;
      const imageDataUrl = isActive ? await this.captureTabScreenshot(windowId) : undefined;
      enriched = {
        ...data,
        navigated: false,
        source: 'assisted',
        ...(imageDataUrl ? { imageDataUrl } : {}),
      };
    }
    return enriched;
  }

  private async enrichExecutedActionData(
    action: InteractionPageToolName,
    tab: { id: number; windowId?: number; url?: string; title?: string; active?: boolean },
    data: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    let enriched = data;
    const isInteractiveVisual =
      (INTERACTION_PAGE_VISUAL_ACTIONS as readonly string[]).includes(action) &&
      this.resolveActionOk(action, data);
    if (action === 'page') {
      void this.installUserScrollObserver(tab.id);
      const imageDataUrl =
        tab.active === true ? await this.captureTabScreenshot(tab.windowId) : undefined;
      enriched = {
        ...data,
        ...(imageDataUrl ? { imageDataUrl } : {}),
      };
    } else if (isInteractiveVisual) {
      enriched = await this.enrichInteractiveVisualData(tab, data);
    }
    return enriched;
  }

  private async processUserScrollEvent(event: UserScrollEvent): Promise<void> {
    try {
      const tab = await this.resolveTargetTab();
      const tabUrl = (tab.url ?? '').split('#')[0] ?? '';
      const eventUrl = event.url.split('#')[0] ?? '';
      const urlMatches = Boolean(tabUrl && tabUrl === eventUrl);
      const imageDataUrl = urlMatches ? await this.captureTabScreenshot(tab.windowId) : undefined;
      if (urlMatches && imageDataUrl) {
        const callId = `user_scroll_${event.timestamp}`;
        const label = event.title || event.url;
        const patch: Partial<InteractionPageBody> = {
          lastAction: 'page.scroll',
          lastCallId: callId,
          pendingResult: {
            callId,
            action: 'page.scroll',
            ok: true,
            data: {
              ...event,
              source: 'user',
              scrolled: true,
              imageDataUrl,
            },
            summary: `User scrolled ${event.direction} on ${label}`,
            url: event.url,
            ...(event.title ? { title: event.title } : {}),
            tabId: tab.id,
            timestamp: Date.now(),
          },
        };
        this.updateDisposition(patch);
      }
    } catch {
      // Ignore if active tab changed before capture
    }
  }

  private resolveOkFieldForAction(action: InteractionPageToolName): string {
    let field = 'ok';
    switch (action) {
      case 'page.click':
        field = 'clicked';
        break;
      case 'page.scroll':
        field = 'scrolled';
        break;
      case 'page.press_key':
        field = 'pressed';
        break;
      case 'page.fill':
        field = 'filled';
        break;
      case 'page.select':
        field = 'selected';
        break;
      default:
        break;
    }
    return field;
  }

  private async resolveExecutionCatchPatch(
    action: InteractionPageToolName,
    callId: string | undefined,
    requestedTabId: number | undefined,
    previousTab: { id: number; windowId?: number; url?: string; title?: string; active?: boolean } | undefined,
    error: unknown,
  ): Promise<Partial<InteractionPageBody>> {
    const isInteractive = (INTERACTION_PAGE_VISUAL_ACTIONS as readonly string[]).includes(action);
    const liveTab =
      isInteractive && previousTab ? await this.readLiveTabState(previousTab.id) : undefined;
    const navigated = Boolean(
      isInteractive && previousTab && liveTab && this.isTabNavigatingAfterAction(previousTab.url, liveTab, {}),
    );
    let patch: Partial<InteractionPageBody>;
    if (navigated && previousTab && liveTab) {
      const okField = this.resolveOkFieldForAction(action);
      const navData: Record<string, unknown> = {
        [okField]: true,
        navigated: true,
        source: 'assisted',
        ...(liveTab.url ? { url: liveTab.url } : {}),
        ...(liveTab.title ? { title: liveTab.title } : {}),
        timestamp: Date.now(),
      };
      patch = this.buildResultPatch(action, callId, previousTab.id, liveTab.url, liveTab.title, navData);
    } else {
      const message = error instanceof Error ? error.message : String(error);
      patch = this.buildExecutionErrorPatch(action, callId, requestedTabId, message);
    }
    return patch;
  }

  private async executePageTool<TArgs>(
    action: InteractionPageToolName,
    callId: string | undefined,
    requestedTabId: number | undefined,
    scriptFn: ((args: TArgs) => unknown) | (() => unknown),
    scriptArgs?: TArgs,
  ): Promise<void> {
    let patch: Partial<InteractionPageBody>;
    let targetTab:
      | { id: number; windowId?: number; url?: string; title?: string; active: boolean }
      | undefined;
    try {
      targetTab = await this.resolveTargetTab(requestedTabId);
      const argsList = scriptArgs !== undefined ? [scriptArgs] : [];
      const injections = await chrome.scripting.executeScript({
        target: { tabId: targetTab.id },
        func: scriptFn as (...args: unknown[]) => unknown,
        args: argsList,
      });
      const rawData = (injections[0]?.result ?? {}) as Record<string, unknown>;
      const data = await this.enrichExecutedActionData(action, targetTab, rawData);
      patch = this.buildResultPatch(action, callId, targetTab.id, targetTab.url, targetTab.title, data);
    } catch (error) {
      patch = await this.resolveExecutionCatchPatch(action, callId, requestedTabId, targetTab, error);
    }
    this.updateDisposition(patch);
  }

  private async resolveTabById(requestedTabId?: number): Promise<chrome.tabs.Tab | undefined> {
    const candidate =
      typeof requestedTabId === 'number' && requestedTabId > 0
        ? await chrome.tabs.get(requestedTabId)
        : undefined;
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

  private resolveListenEventNames(events?: string[], eventName?: string): string[] {
    let list: string[] = [];
    if (events && events.length > 0) {
      list = events;
    } else if (eventName) {
      list = [eventName];
    }
    return list;
  }

  private sanitizeScriptArgs<T extends Record<string, unknown>>(raw: T): T {
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(raw)) {
      if (value !== undefined) {
        clean[key] = value;
      }
    }
    return clean as T;
  }

  private resolveActionOk(action: InteractionPageToolName, data: Record<string, unknown>): boolean {
    let ok = true;
    switch (action) {
      case 'page.click':
        ok = Boolean(data.clicked);
        break;
      case 'page.scroll':
        ok = Boolean(data.scrolled);
        break;
      case 'page.press_key':
        ok = Boolean(data.pressed);
        break;
      case 'page.fill':
        ok = Boolean(data.filled);
        break;
      case 'page.select':
        ok = Boolean(data.selected);
        break;
      case 'page.read_item':
        ok = Boolean(data.found);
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
    let summary = `${action} executed`;
    if (title || url) {
      summary = `${action} on ${title || url}`;
    }
    return summary;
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
    return {
      lastAction: action,
      lastCallId: callId ?? null,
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
    return {
      lastAction: action ?? null,
      lastCallId: callId ?? null,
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
    const isDuplicateCall = Boolean(callId && callId === this.body?.lastProcessedCallId);
    const signal = !isDuplicateCall
      ? INTERACTION_PAGE_TOOL_TO_SIGNAL[rawTool as keyof typeof INTERACTION_PAGE_TOOL_TO_SIGNAL]
      : undefined;
    let patch: Partial<InteractionPageBody> | null = null;
    if (!isDuplicateCall && signal) {
      const rawArgs = envelope.args ?? envelope.arguments ?? {};
      patch = {
        lastAction: rawTool,
        lastCallId: callId ?? null,
        lastProcessedCallId: callId ?? null,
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
      return {
        name,
        signal: port.signal,
        aim: description,
        description,
        inputSchema,
        annotations: { ...annotations },
        readOnly: annotations.readOnlyHint,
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

  @onStorageChanged<UserScrollEvent>(INTERACTION_PAGE_STORAGE_EVENTS.USER_SCROLL)
  private handleUserScrollFromStorage(signal: Signal<UserScrollEvent>): void {
    const parsed = userScrollEventSchema.safeParse(signal?.value);
    if (parsed.success) {
      void this.processUserScrollEvent(parsed.data);
    }
  }

  @onDispositionPresent<InteractionPagePendingDispatch>('pendingCallDispatch')
  private onPendingCallDispatchPresent(dispatch: InteractionPagePendingDispatch): void {
    this.pulse(dispatch.signal, dispatch.payload);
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
