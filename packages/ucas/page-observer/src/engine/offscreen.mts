import {
  type Cooky,
  type Disposition,
  type Signal,
  Uca,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import {
  DataType as EmbeddingSearchDataType,
  SignalType as EmbeddingSearchSignalType,
} from '@nhiko/capability-embedding-search/constants';
import { OffscreenEmbeddingSearch } from '@nhiko/capability-embedding-search/engine/offscreen';
import type {
  EmbeddingSearchError,
  EmbeddingSearchQueryPayload,
  EmbeddingSearchResults,
} from '@nhiko/capability-embedding-search/types';
import {
  DataType as EmbeddingsDataType,
  SignalType as EmbeddingsSignalType,
} from '@nhiko/capability-embeddings/constants';
import { OffscreenEmbeddings } from '@nhiko/capability-embeddings/engine/offscreen';
import type {
  EmbeddingsEmbedPayload,
  EmbeddingsEmbeddedResult,
  EmbeddingsError,
  EmbeddingsIndexPayload,
} from '@nhiko/capability-embeddings/types';
import type {
  NavigationPageChangedResult,
  NavigationSessionData,
  NavigationViewportState,
} from '@nhiko/uca-navigation/types';
import {
  DataType,
  PAGE_OBSERVER_AIM,
  PAGE_OBSERVER_ASSISTED_ACTION_SUMMARY_GOAL,
  PAGE_OBSERVER_ASSISTED_VISUAL_CAPTURE_COOLDOWN_MS,
  PAGE_OBSERVER_DEFAULT_LANGUAGE,
  PAGE_OBSERVER_MAX_PAGE_CONTEXT_CHARS,
  PAGE_OBSERVER_PAGE_SUMMARY_GOAL,
  PAGE_OBSERVER_PAGE_TEXT_SUMMARY_GOAL,
  PAGE_OBSERVER_SYNTHESIS_RULES,
  PAGE_OBSERVER_UCA_ID,
  PAGE_OBSERVER_USER_SCROLL_SUMMARY_GOAL,
  PAGE_OBSERVER_VISUAL_CAPTURE_COOLDOWN_MS,
  SignalType,
} from '../constants.mjs';
import {
  pageObserverAnalysisParsedPayloadSchema,
  pageObserverCancelPayloadSchema,
  pageObserverCaptureAfterActionPayloadSchema,
  pageObserverInferFailedPayloadSchema,
  pageObserverPageChangedPayloadSchema,
  pageObserverPageEventPayloadSchema,
  pageObserverPageTextReadPayloadSchema,
  pageObserverRecallPagesPayloadSchema,
  pageObserverSyncPayloadSchema,
  pageObserverVisualCaptureFailedPayloadSchema,
  pageObserverVisualCapturedPayloadSchema,
} from '../schema.mjs';
import type {
  PageObserverAnalysisParsedPayload,
  PageObserverBody,
  PageObserverCaptureNeeded,
  PageObserverContext,
  PageObserverIdle,
  PageObserverInferCancel,
  PageObserverInferNeeded,
  PageObserverObserveNeeded,
  PageObserverPageEventPayload,
  PageObserverPageTextReadPayload,
  PageObserverPagesRecalled,
  PageObserverReadTextNeeded,
  PageObserverSettled,
  PageObserverSyncPayload,
  PageObserverVisualCapturedPayload,
} from '../types.mjs';

export class OffscreenPageObserverUca extends Uca<PageObserverBody> {
  static readonly __ID__ = PAGE_OBSERVER_UCA_ID;
  static readonly AIM = PAGE_OBSERVER_AIM;

  static override disposition: Disposition<PageObserverBody> = {
    aim: {
      description: OffscreenPageObserverUca.AIM,
      body: {} as PageObserverBody,
    },
    reactTo: [
      SignalType.SYNC,
      SignalType.CANCEL,
      SignalType.PAGE_CHANGED,
      SignalType.PAGE_EVENT,
      SignalType.CAPTURE_AFTER_ACTION,
      SignalType.VISUAL_CAPTURED,
      SignalType.VISUAL_CAPTURE_FAILED,
      SignalType.PAGE_TEXT_READ,
      SignalType.ANALYSIS_PARSED,
      SignalType.INFER_FAILED,
      SignalType.RECALL_PAGES,
      EmbeddingsSignalType.EMBEDDED,
      EmbeddingsSignalType.ERROR,
      EmbeddingSearchSignalType.RESULTS,
      EmbeddingSearchSignalType.ERROR,
    ],
    inputs: [
      {
        signal: SignalType.SYNC,
        type: DataType.SYNC_PAYLOAD,
        schema: pageObserverSyncPayloadSchema,
        description: 'Synchronize suspension, language, requirements, and NavigationSession',
        handler: OffscreenPageObserverUca.prototype.handleSync,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        schema: pageObserverCancelPayloadSchema,
        description: 'Cancel active capture, summary, text read, or recall state',
        handler: OffscreenPageObserverUca.prototype.handleCancel,
      },
      {
        signal: SignalType.PAGE_CHANGED,
        type: DataType.PAGE_CHANGED_PAYLOAD,
        schema: pageObserverPageChangedPayloadSchema,
        description: 'Evaluate page-changed event for page.observe and visual auto-summary',
        handler: OffscreenPageObserverUca.prototype.handlePageChanged,
      },
      {
        signal: SignalType.PAGE_EVENT,
        type: DataType.PAGE_EVENT_PAYLOAD,
        schema: pageObserverPageEventPayloadSchema,
        description: 'Evaluate interaction.page.event with assisted/user cooldowns',
        handler: OffscreenPageObserverUca.prototype.handlePageEvent,
      },
      {
        signal: SignalType.CAPTURE_AFTER_ACTION,
        type: DataType.CAPTURE_AFTER_ACTION_PAYLOAD,
        schema: pageObserverCaptureAfterActionPayloadSchema,
        description: 'Trigger assisted post-action visual capture',
        handler: OffscreenPageObserverUca.prototype.handleCaptureAfterAction,
      },
      {
        signal: SignalType.VISUAL_CAPTURED,
        type: DataType.VISUAL_CAPTURED_PAYLOAD,
        schema: pageObserverVisualCapturedPayloadSchema,
        description: 'Build page-scoped multimodal analysis prompt from captured screenshot',
        handler: OffscreenPageObserverUca.prototype.handleVisualCaptured,
      },
      {
        signal: SignalType.VISUAL_CAPTURE_FAILED,
        type: DataType.VISUAL_CAPTURE_FAILED_PAYLOAD,
        schema: pageObserverVisualCaptureFailedPayloadSchema,
        description: 'Rollback failed page_load dedupe and notify idle state',
        handler: OffscreenPageObserverUca.prototype.handleVisualCaptureFailed,
      },
      {
        signal: SignalType.PAGE_TEXT_READ,
        type: DataType.PAGE_TEXT_READ_PAYLOAD,
        schema: pageObserverPageTextReadPayloadSchema,
        description: 'Consume page.read_text outcome for full-text requirement resolution',
        handler: OffscreenPageObserverUca.prototype.handlePageTextRead,
      },
      {
        signal: SignalType.ANALYSIS_PARSED,
        type: DataType.ANALYSIS_PARSED_PAYLOAD,
        schema: pageObserverAnalysisParsedPayloadSchema,
        description: 'Finalize visual/text analysis, index page memory, or trigger page.read_text',
        handler: OffscreenPageObserverUca.prototype.handleAnalysisParsed,
      },
      {
        signal: SignalType.INFER_FAILED,
        type: DataType.INFER_FAILED_PAYLOAD,
        schema: pageObserverInferFailedPayloadSchema,
        description: 'Clear active summary/text-read state when visual inference fails',
        handler: OffscreenPageObserverUca.prototype.handleInferFailed,
      },
      {
        signal: SignalType.RECALL_PAGES,
        type: DataType.RECALL_PAGES_PAYLOAD,
        schema: pageObserverRecallPagesPayloadSchema,
        description: 'Query local IndexedDB semantic visited-page memory',
        handler: OffscreenPageObserverUca.prototype.handleRecallPages,
      },
      {
        signal: EmbeddingsSignalType.EMBEDDED,
        type: EmbeddingsDataType.EMBEDDED_RESULT,
        description: 'Receive query embedding vector and query EmbeddingSearch',
        handler: OffscreenPageObserverUca.prototype.handleEmbeddingsEmbedded,
      },
      {
        signal: EmbeddingsSignalType.ERROR,
        type: EmbeddingsDataType.ERROR_RESULT,
        description: 'Fallback to lexical EmbeddingSearch query on embedding error',
        handler: OffscreenPageObserverUca.prototype.handleEmbeddingsError,
      },
      {
        signal: EmbeddingSearchSignalType.RESULTS,
        type: EmbeddingSearchDataType.RESULTS_PAYLOAD,
        description: 'Forward recalled visited-page hits to Brain',
        handler: OffscreenPageObserverUca.prototype.handleEmbeddingSearchResults,
      },
      {
        signal: EmbeddingSearchSignalType.ERROR,
        type: EmbeddingSearchDataType.ERROR_RESULT,
        description: 'Emit empty recalled hits on EmbeddingSearch failure',
        handler: OffscreenPageObserverUca.prototype.handleEmbeddingSearchError,
      },
    ],
    outputs: [
      {
        signal: SignalType.OBSERVE_NEEDED,
        type: DataType.OBSERVE_NEEDED_RESULT,
        description: 'Request ToolDispatcher to inject page.observe on active http(s) tab',
      },
      {
        signal: SignalType.CAPTURE_NEEDED,
        type: DataType.CAPTURE_NEEDED_RESULT,
        description: 'Request ToolDispatcher to execute capture_visible',
      },
      {
        signal: SignalType.READ_TEXT_NEEDED,
        type: DataType.READ_TEXT_NEEDED_RESULT,
        description: 'Request ToolDispatcher to execute page.read_text fallback',
      },
      {
        signal: SignalType.INFER_NEEDED,
        type: DataType.INFER_NEEDED_RESULT,
        description: 'Request Brain to execute 0-tool visual or full-text LLM synthesis',
      },
      {
        signal: SignalType.INFER_CANCEL,
        type: DataType.INFER_CANCEL_RESULT,
        description: 'Request Brain to abort stale in-flight page_summary LLM inference',
      },
      {
        signal: SignalType.SETTLED,
        type: DataType.SETTLED_RESULT,
        description: 'Emit finalized page analysis and bounded pageContext',
      },
      {
        signal: SignalType.IDLE,
        type: DataType.IDLE_RESULT,
        description: 'Signal observer pipeline returned to idle after stale/failed/empty pass',
      },
      {
        signal: SignalType.PAGES_RECALLED,
        type: DataType.PAGES_RECALLED_RESULT,
        description: 'Emit recalled visited pages for turn planning',
      },
      {
        signal: EmbeddingsSignalType.EMBED,
        type: EmbeddingsDataType.EMBED_PAYLOAD,
        description: 'Embed user query for visited-page search',
      },
      {
        signal: EmbeddingsSignalType.INDEX,
        type: EmbeddingsDataType.INDEX_PAYLOAD,
        description: 'Index settled page facts into local IndexedDB',
      },
      {
        signal: EmbeddingSearchSignalType.QUERY,
        type: EmbeddingSearchDataType.QUERY_PAYLOAD,
        description: 'Query local IndexedDB page embeddings',
      },
    ],
  };

  public constructor(id: string = OffscreenPageObserverUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(OffscreenEmbeddings, {
        source: `${this.id}:${OffscreenEmbeddings.__ID__}`,
      }),
      this.addToCatalog(OffscreenEmbeddingSearch, {
        source: `${this.id}:${OffscreenEmbeddingSearch.__ID__}`,
      }),
    ];
  }

  protected override onReady(): void {
    this.updateDisposition({ ready: true });
  }

  private handleSync(signal: Signal): void {
    const parsed = pageObserverSyncPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const patch = this.buildSyncPatch(parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleCancel(signal: Signal): void {
    const parsed = pageObserverCancelPayloadSchema.safeParse(signal?.value);
    const isSuspended = parsed.success ? parsed.data?.isSuspended : undefined;
    this.updateDisposition({
      ...(isSuspended !== undefined ? { isSuspended } : {}),
      awaitingSearchPageLoad: false,
      activeVisualCapture: null,
      pendingPageSummaryMeta: null,
      pendingPageTextRead: null,
      activeRecallRequestId: null,
      activeRecallQuery: '',
    });
  }

  private handlePageChanged(signal: Signal): void {
    const parsed = pageObserverPageChangedPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const patch = this.buildPageChangedPatch(parsed.data.event, parsed.data.isTurnBusy);
      this.updateDisposition(patch);
    }
  }

  private handlePageEvent(signal: Signal): void {
    const parsed = pageObserverPageEventPayloadSchema.safeParse(signal?.value);
    const patch = parsed.success
      ? this.buildPageEventPatch(parsed.data.event, parsed.data.isTurnBusy)
      : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleCaptureAfterAction(signal: Signal): void {
    const parsed = pageObserverCaptureAfterActionPayloadSchema.safeParse(signal?.value);
    const canCapture = Boolean(
      parsed.success && !this.body?.isSuspended && !this.body?.activeVisualCapture,
    );
    if (canCapture && parsed.success) {
      const url = this.body?.navigationSession?.currentUrl ?? '';
      const title = this.body?.navigationSession?.currentTitle ?? '';
      const tabId = this.body?.navigationSession?.currentTabId ?? null;
      const patch = this.buildStartVisualCapturePatch(
        url,
        title,
        tabId,
        'assisted_visual',
        parsed.data.tool,
      );
      this.updateDisposition(patch);
    }
  }

  private handleVisualCaptured(signal: Signal): void {
    const parsed = pageObserverVisualCapturedPayloadSchema.safeParse(signal?.value);
    const activeCapture = this.body?.activeVisualCapture ?? null;
    if (parsed.success && activeCapture && parsed.data.callId === activeCapture.callId) {
      const patch = this.buildVisualCapturedPatch(parsed.data, activeCapture);
      this.updateDisposition(patch);
    }
  }

  private handleVisualCaptureFailed(signal: Signal): void {
    const parsed = pageObserverVisualCaptureFailedPayloadSchema.safeParse(signal?.value);
    const activeCapture = this.body?.activeVisualCapture ?? null;
    if (parsed.success && activeCapture && parsed.data.callId === activeCapture.callId) {
      const patch = this.buildVisualCaptureFailedPatch(activeCapture, parsed.data.message);
      this.updateDisposition(patch);
    }
  }

  private handlePageTextRead(signal: Signal): void {
    const parsed = pageObserverPageTextReadPayloadSchema.safeParse(signal?.value);
    const activeTextRead = this.body?.pendingPageTextRead ?? null;
    if (parsed.success && activeTextRead && parsed.data.callId === activeTextRead.callId) {
      const patch = this.buildPageTextReadOutcomePatch(activeTextRead, parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleAnalysisParsed(signal: Signal): void {
    const parsed = pageObserverAnalysisParsedPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const patch = this.buildAnalysisParsedPatch(parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleInferFailed(signal: Signal): void {
    const parsed = pageObserverInferFailedPayloadSchema.safeParse(signal?.value ?? {});
    const meta = this.body?.pendingPageSummaryMeta ?? null;
    const matchesMeta = Boolean(
      meta && (!parsed.success || !parsed.data.callId || parsed.data.callId === meta.callId),
    );
    if (matchesMeta) {
      this.updateDisposition({
        activeVisualCapture: null,
        pendingPageSummaryMeta: null,
        pendingPageTextRead: null,
        pendingIdle: {
          ...(meta ? { callId: meta.callId } : {}),
          reason: 'infer_failed',
          timestamp: Date.now(),
        },
      });
    }
  }

  private handleRecallPages(signal: Signal): void {
    const parsed = pageObserverRecallPagesPayloadSchema.safeParse(signal?.value);
    if (parsed.success) {
      const cleanQuery = parsed.data.query.trim();
      const patch: Partial<PageObserverBody> = cleanQuery
        ? {
            activeRecallRequestId: parsed.data.requestId,
            activeRecallQuery: cleanQuery,
            pendingEmbeddingsEmbed: {
              requestId: parsed.data.requestId,
              text: cleanQuery,
              role: 'query' as const,
            },
          }
        : {
            activeRecallRequestId: null,
            activeRecallQuery: '',
            pendingPagesRecalled: {
              requestId: parsed.data.requestId,
              hits: [],
              timestamp: Date.now(),
            },
          };
      this.updateDisposition(patch);
    }
  }

  private handleEmbeddingsEmbedded(signal: Signal): void {
    const payload = signal?.value as EmbeddingsEmbeddedResult | undefined;
    const activeReqId = this.body?.activeRecallRequestId ?? null;
    if (payload && activeReqId && payload.requestId === activeReqId) {
      this.updateDisposition({
        pendingEmbeddingSearchQuery: {
          requestId: activeReqId,
          query: this.body?.activeRecallQuery ?? '',
          queryVector: payload.vector,
          strategy: payload.strategy,
          topK: 5,
          minScore: 0.15,
        },
      });
    }
  }

  private handleEmbeddingsError(signal: Signal): void {
    const payload = signal?.value as EmbeddingsError | undefined;
    const activeReqId = this.body?.activeRecallRequestId ?? null;
    if (payload && activeReqId && payload.requestId === activeReqId) {
      this.updateDisposition({
        pendingEmbeddingSearchQuery: {
          requestId: activeReqId,
          query: this.body?.activeRecallQuery ?? '',
          topK: 5,
          minScore: 0.15,
        },
      });
    }
  }

  private handleEmbeddingSearchResults(signal: Signal): void {
    const payload = signal?.value as EmbeddingSearchResults | undefined;
    const activeReqId = this.body?.activeRecallRequestId ?? null;
    if (payload && activeReqId && payload.requestId === activeReqId) {
      this.updateDisposition({
        activeRecallRequestId: null,
        activeRecallQuery: '',
        pendingPagesRecalled: {
          requestId: activeReqId,
          hits: payload.hits,
          timestamp: Date.now(),
        },
      });
    }
  }

  private handleEmbeddingSearchError(signal: Signal): void {
    const payload = signal?.value as EmbeddingSearchError | undefined;
    const activeReqId = this.body?.activeRecallRequestId ?? null;
    if (payload && activeReqId && payload.requestId === activeReqId) {
      this.updateDisposition({
        activeRecallRequestId: null,
        activeRecallQuery: '',
        pendingPagesRecalled: {
          requestId: activeReqId,
          hits: [],
          timestamp: Date.now(),
        },
      });
    }
  }

  private buildSyncPatch(data: PageObserverSyncPayload): Partial<PageObserverBody> {
    const nextSession =
      data.navigationSession !== undefined
        ? data.navigationSession
        : (this.body?.navigationSession ?? null);
    const currentUrl = (nextSession?.currentUrl ?? '').trim();
    const currentTabId = nextSession?.currentTabId ?? null;
    const shouldObserve = Boolean(
      data.observeOpenTab &&
        currentTabId !== null &&
        (currentUrl.startsWith('http://') || currentUrl.startsWith('https://')),
    );
    const resetCaptureState = data.isSuspended === false;
    return {
      ...(data.isSuspended !== undefined ? { isSuspended: data.isSuspended } : {}),
      ...(data.language ? { language: data.language } : {}),
      ...(data.requirements !== undefined ? { lastRequirements: data.requirements } : {}),
      ...(data.navigationSession !== undefined ? { navigationSession: data.navigationSession } : {}),
      ...(data.awaitingSearchPageLoad !== undefined
        ? { awaitingSearchPageLoad: data.awaitingSearchPageLoad }
        : {}),
      ...(resetCaptureState
        ? {
            lastVisualCaptureTimestamp: 0,
            activeVisualCapture: null,
            pendingPageSummaryMeta: null,
          }
        : {}),
      ...(shouldObserve
        ? { pendingObserveNeeded: { tabId: currentTabId, timestamp: Date.now() } }
        : {}),
    };
  }

  private buildStartVisualCapturePatch(
    url: string,
    title: string,
    tabId: number | null,
    source: 'page_load' | 'assisted_visual' | 'user_scroll',
    triggerKind?: string,
  ): Partial<PageObserverBody> {
    const now = Date.now();
    const callId = `visual_capture_${now}`;
    return {
      activeVisualCapture: {
        callId,
        url,
        title: title || url,
        tabId,
        source,
        ...(triggerKind ? { triggerKind } : {}),
        timestamp: now,
      },
      pendingCaptureNeeded: { callId, timestamp: now },
    };
  }

  private buildPageChangedPatch(
    event: NavigationPageChangedResult,
    isTurnBusy: boolean,
  ): Partial<PageObserverBody> {
    const url = (event.url ?? '').trim();
    const canonicalUrl = url.split('#')[0] ?? url;
    const isHttp = url.startsWith('http://') || url.startsWith('https://');
    const isAssisted = event.source === 'assisted' || Boolean(this.body?.awaitingSearchPageLoad);
    const existingKeys = this.body?.recentAutoSummarizedPageKeys ?? [];
    const filteredKeys = isAssisted ? existingKeys.filter((k) => k !== canonicalUrl) : existingKeys;
    const existingTextKeys = this.body?.recentFullTextReadPageKeys ?? [];
    const filteredTextKeys = isAssisted
      ? existingTextKeys.filter((k) => k !== canonicalUrl)
      : existingTextKeys;
    const rawLastKey = this.body?.lastAutoSummarizedPageKey ?? null;
    const lastKey = isAssisted && rawLastKey === canonicalUrl ? null : rawLastKey;
    const alreadySummarized = filteredKeys.includes(canonicalUrl) || lastKey === canonicalUrl;
    const resolvedTabId =
      typeof event.tabId === 'number' ? event.tabId : (event.session?.currentTabId ?? null);
    const resolvedTitle = (event.title ?? event.session?.currentTitle ?? url).trim();
    const now = Date.now();
    const isSuspended = Boolean(this.body?.isSuspended);
    const observePatch =
      isHttp && !isSuspended
        ? { pendingObserveNeeded: { tabId: resolvedTabId, timestamp: now } }
        : {};
    const staleInferCancelPatch =
      !isSuspended && (Boolean(this.body?.pendingPageSummaryMeta) || Boolean(this.body?.activeVisualCapture))
        ? {
            pendingPageSummaryMeta: null,
            activeVisualCapture: null,
            pendingInferCancel: { reason: 'superseded_by_page_changed', timestamp: now },
          }
        : {};
    const canCapture = !isSuspended && isHttp && !isTurnBusy && !alreadySummarized;
    let patch: Partial<PageObserverBody> = {
      ...(event.session ? { navigationSession: event.session } : {}),
      ...observePatch,
      ...staleInferCancelPatch,
      pendingPageTextRead: null,
    };
    if (canCapture) {
      const nextKeys = [...filteredKeys, canonicalUrl].slice(-12);
      const capturePatch = this.buildStartVisualCapturePatch(
        url,
        resolvedTitle,
        resolvedTabId,
        'page_load',
        'load',
      );
      patch = {
        ...patch,
        ...capturePatch,
        awaitingSearchPageLoad: false,
        lastAutoSummarizedPageKey: canonicalUrl,
        recentAutoSummarizedPageKeys: nextKeys,
        recentFullTextReadPageKeys: filteredTextKeys,
      };
    } else if (isAssisted && !isSuspended) {
      patch = {
        ...patch,
        awaitingSearchPageLoad: false,
        lastAutoSummarizedPageKey: lastKey,
        recentAutoSummarizedPageKeys: filteredKeys,
        recentFullTextReadPageKeys: filteredTextKeys,
      };
    }
    return patch;
  }

  private buildPageEventPatch(
    event: PageObserverPageEventPayload['event'],
    isTurnBusy: boolean,
  ): Partial<PageObserverBody> | null {
    const lastTs = this.body?.lastVisualCaptureTimestamp ?? 0;
    const cooldownMs =
      event.source === 'assisted'
        ? PAGE_OBSERVER_ASSISTED_VISUAL_CAPTURE_COOLDOWN_MS
        : PAGE_OBSERVER_VISUAL_CAPTURE_COOLDOWN_MS;
    const cooldownElapsed = event.timestamp - lastTs >= cooldownMs;
    const isIdle =
      !isTurnBusy && !this.body?.activeVisualCapture && !this.body?.pendingPageSummaryMeta;
    let patch: Partial<PageObserverBody> | null = null;
    if (!this.body?.isSuspended && isIdle && cooldownElapsed) {
      const visualSource =
        event.source === 'assisted'
          ? 'assisted_visual'
          : event.kind === 'scroll'
            ? 'user_scroll'
            : 'page_load';
      const resolvedTitle =
        event.title || this.body?.navigationSession?.currentTitle || event.url;
      patch = this.buildStartVisualCapturePatch(
        event.url,
        resolvedTitle,
        this.body?.navigationSession?.currentTabId ?? null,
        visualSource,
        event.kind,
      );
    }
    return patch;
  }

  private resolveVisualSummaryGoal(
    source: 'page_load' | 'assisted_visual' | 'user_scroll',
  ): string {
    let goal = PAGE_OBSERVER_PAGE_SUMMARY_GOAL;
    switch (source) {
      case 'assisted_visual':
        goal = PAGE_OBSERVER_ASSISTED_ACTION_SUMMARY_GOAL;
        break;
      case 'user_scroll':
        goal = PAGE_OBSERVER_USER_SCROLL_SUMMARY_GOAL;
        break;
      default:
        goal = PAGE_OBSERVER_PAGE_SUMMARY_GOAL;
        break;
    }
    return goal;
  }

  private buildSynthesisSystemInstruction(language?: string): string {
    const lang = language?.trim() || PAGE_OBSERVER_DEFAULT_LANGUAGE;
    const rulesText = JSON.stringify(PAGE_OBSERVER_SYNTHESIS_RULES, null, 2);
    return [`sessionLanguage: ${lang}`, rulesText].join('\n\n');
  }

  private buildSynthesisPrompt(params: {
    goal: string;
    combinedSummary: string;
    results: Array<Record<string, unknown>>;
    viewportState?: NavigationViewportState | null;
    requirements?: Record<string, unknown> | null;
    priorPageContext?: PageObserverContext | null;
  }): string {
    const body = JSON.stringify(
      {
        goal: params.goal,
        ...(params.viewportState ? { viewportState: params.viewportState } : {}),
        ...(params.requirements ? { requirements: params.requirements } : {}),
        ...(params.priorPageContext ? { priorPageContext: params.priorPageContext } : {}),
        combinedSummary: params.combinedSummary,
        results: params.results,
      },
      null,
      2,
    );
    return `[TOOL_EXECUTION_RESULTS]\n${body}`;
  }

  private buildVisualCapturedPatch(
    captured: PageObserverVisualCapturedPayload,
    activeCapture: NonNullable<PageObserverBody['activeVisualCapture']>,
  ): Partial<PageObserverBody> {
    let patch: Partial<PageObserverBody>;
    if (captured.imageDataUrl) {
      const lang = this.body?.language || PAGE_OBSERVER_DEFAULT_LANGUAGE;
      const now = Date.now();
      const resolvedUrl =
        captured.url?.trim() || activeCapture.url || this.body?.navigationSession?.currentUrl || '';
      const resolvedTitle =
        captured.title?.trim() ||
        activeCapture.title ||
        this.body?.navigationSession?.currentTitle ||
        resolvedUrl;
      const priorPageContext = this.resolveMatchingPageContext(resolvedUrl);
      const goal = this.resolveVisualSummaryGoal(activeCapture.source);
      const summaryLine = `Captured active viewport (${activeCapture.triggerKind ?? activeCapture.source}) on ${resolvedTitle}`;
      const prompt = this.buildSynthesisPrompt({
        goal,
        combinedSummary: summaryLine,
        viewportState: this.body?.navigationSession?.viewportState ?? null,
        results: [
          {
            stepId: activeCapture.callId,
            action: 'capture_visible',
            ok: true,
            summary: summaryLine,
            data: {
              url: resolvedUrl,
              title: resolvedTitle,
              source: activeCapture.source,
              ...(activeCapture.triggerKind ? { triggerKind: activeCapture.triggerKind } : {}),
            },
            hasPresentableOutput: true,
          },
        ],
        requirements: this.body?.lastRequirements ?? null,
        priorPageContext,
      });
      const systemInstruction = this.buildSynthesisSystemInstruction(lang);
      patch = {
        activeVisualCapture: null,
        lastVisualCaptureTimestamp: now,
        pendingPageSummaryMeta: {
          callId: activeCapture.callId,
          url: resolvedUrl,
          title: resolvedTitle,
          tool: 'capture_visible',
          source: activeCapture.source,
          timestamp: now,
        },
        pendingInferNeeded: {
          callId: activeCapture.callId,
          prompt,
          systemInstruction,
          language: lang,
          imageDataUrl: captured.imageDataUrl,
          timestamp: now,
        },
      };
    } else {
      patch = this.buildVisualCaptureFailedPatch(activeCapture, 'Empty visual capture image.');
    }
    return patch;
  }

  private buildVisualCaptureFailedPatch(
    activeCapture: NonNullable<PageObserverBody['activeVisualCapture']>,
    message: string,
  ): Partial<PageObserverBody> {
    const canonicalUrl = activeCapture.url.trim().split('#')[0] ?? activeCapture.url.trim();
    const shouldRollback = activeCapture.source === 'page_load' && Boolean(canonicalUrl);
    const filteredRecent = shouldRollback
      ? (this.body?.recentAutoSummarizedPageKeys ?? []).filter((key) => key !== canonicalUrl)
      : (this.body?.recentAutoSummarizedPageKeys ?? []);
    const lastKey =
      shouldRollback && this.body?.lastAutoSummarizedPageKey === canonicalUrl
        ? null
        : (this.body?.lastAutoSummarizedPageKey ?? null);
    return {
      activeVisualCapture: null,
      recentAutoSummarizedPageKeys: filteredRecent,
      lastAutoSummarizedPageKey: lastKey,
      pendingIdle: {
        callId: activeCapture.callId,
        reason: message,
        timestamp: Date.now(),
      },
    };
  }

  private resolveMatchingPageContext(url?: string | null): PageObserverContext | null {
    const ctx = this.body?.lastPageContext ?? null;
    const targetCanonical = (url ?? '').trim().split('#')[0] ?? '';
    const storedCanonical = (ctx?.url ?? '').trim().split('#')[0] ?? '';
    const matches = Boolean(ctx && targetCanonical && storedCanonical === targetCanonical);
    return matches ? ctx : null;
  }

  private mergePageContext(url: string, title: string, newFacts: string): PageObserverContext {
    const cleanFacts = newFacts.trim();
    const existing = this.resolveMatchingPageContext(url);
    let mergedFacts = cleanFacts;
    if (existing?.facts && cleanFacts && !existing.facts.includes(cleanFacts)) {
      mergedFacts = `${existing.facts}\n${cleanFacts}`;
    }
    const boundedFacts =
      mergedFacts.length > PAGE_OBSERVER_MAX_PAGE_CONTEXT_CHARS
        ? mergedFacts.slice(-PAGE_OBSERVER_MAX_PAGE_CONTEXT_CHARS)
        : mergedFacts;
    return {
      url,
      title: title || existing?.title || url,
      facts: boundedFacts,
      updatedAt: Date.now(),
    };
  }

  private hasActiveRequirements(): boolean {
    const reqs = this.body?.lastRequirements ?? null;
    return Boolean(
      reqs &&
        Object.keys(reqs).some((key) => {
          const val = reqs[key];
          return Array.isArray(val) ? val.length > 0 : Boolean(val);
        }),
    );
  }

  private buildAnalysisParsedPatch(
    parsed: PageObserverAnalysisParsedPayload,
  ): Partial<PageObserverBody> {
    const meta = this.body?.pendingPageSummaryMeta ?? null;
    const activeUrl = (this.body?.navigationSession?.currentUrl ?? '').trim().split('#')[0] ?? '';
    const metaUrl = (meta?.url ?? '').trim().split('#')[0] ?? '';
    const isStale = Boolean(activeUrl && metaUrl && activeUrl !== metaUrl);
    const summaryText = parsed.facts.trim();
    let patch: Partial<PageObserverBody>;
    if (meta && meta.callId === parsed.callId && summaryText && !isStale) {
      patch = this.buildSettledSummaryPatch(meta, parsed, summaryText);
    } else {
      patch = {
        pendingPageSummaryMeta: null,
        pendingIdle: {
          callId: parsed.callId,
          reason: isStale ? 'stale_url' : 'empty_summary',
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  private buildSettledSummaryPatch(
    meta: NonNullable<PageObserverBody['pendingPageSummaryMeta']>,
    parsed: PageObserverAnalysisParsedPayload,
    summaryText: string,
  ): Partial<PageObserverBody> {
    const now = Date.now();
    const updatedContext = this.mergePageContext(meta.url, meta.title, summaryText);
    const metaCanonical = meta.url.trim().split('#')[0] ?? meta.url.trim();
    const hasMoreScroll = (this.body?.navigationSession?.viewportState?.maxScrollY ?? 0) > 0;
    const alreadyReadText = (this.body?.recentFullTextReadPageKeys ?? []).includes(metaCanonical);
    const isHttpUrl = /^https?:\/\//i.test(meta.url);
    const shouldRequestFullText = Boolean(
      !meta.isFullTextPass &&
        parsed.needsFullText &&
        this.hasActiveRequirements() &&
        isHttpUrl &&
        hasMoreScroll &&
        !alreadyReadText &&
        !parsed.willTriggerAutoFilter &&
        !parsed.hasQueuedTurn,
    );
    const visualSource = meta.source ?? 'page_load';
    const basePatch: Partial<PageObserverBody> = {
      pendingPageSummaryMeta: null,
      lastPageContext: updatedContext,
      pendingEmbeddingsIndex: {
        url: meta.url,
        title: meta.title,
        facts: updatedContext.facts,
        tabId: this.body?.navigationSession?.currentTabId ?? null,
        timestamp: now,
      },
    };
    let tailPatch: Partial<PageObserverBody>;
    if (shouldRequestFullText) {
      const prevKeys = (this.body?.recentFullTextReadPageKeys ?? []).filter(
        (k) => k !== metaCanonical,
      );
      const nextTextKeys = [...prevKeys, metaCanonical].slice(-12);
      const callId = `readtext_${now}`;
      tailPatch = {
        recentFullTextReadPageKeys: nextTextKeys,
        pendingPageTextRead: {
          callId,
          url: meta.url,
          title: meta.title,
          source: visualSource,
          fallbackFacts: summaryText,
          elements: parsed.elements,
          timestamp: now,
        },
        pendingReadTextNeeded: {
          callId,
          tabId: this.body?.navigationSession?.currentTabId ?? null,
          timestamp: now,
        },
      };
    } else {
      const settledElements =
        parsed.elements.length > 0 ? parsed.elements : (meta.preservedElements ?? []);
      tailPatch = {
        pendingSettled: {
          callId: meta.callId,
          url: meta.url,
          title: meta.title,
          tool: meta.tool ?? 'capture_visible',
          visualSource,
          facts: summaryText,
          elements: settledElements,
          isFullTextPass: Boolean(meta.isFullTextPass),
          pageContext: updatedContext,
          timestamp: now,
        },
      };
    }
    return { ...basePatch, ...tailPatch };
  }

  private buildPageTextReadOutcomePatch(
    activeTextRead: NonNullable<PageObserverBody['pendingPageTextRead']>,
    outcome: PageObserverPageTextReadPayload,
  ): Partial<PageObserverBody> {
    const rawText = outcome.text.trim();
    const activeUrl = (this.body?.navigationSession?.currentUrl ?? '').trim().split('#')[0] ?? '';
    const targetUrl = activeTextRead.url.trim().split('#')[0] ?? '';
    const isStaleUrl = Boolean(activeUrl && targetUrl && activeUrl !== targetUrl);
    let patch: Partial<PageObserverBody>;
    if (outcome.ok && rawText && !isStaleUrl) {
      const lang = this.body?.language || PAGE_OBSERVER_DEFAULT_LANGUAGE;
      const now = Date.now();
      const priorPageContext = this.resolveMatchingPageContext(activeTextRead.url);
      const summaryLine = `Read full page text (${rawText.length} chars) for ${activeTextRead.title}`;
      const prompt = this.buildSynthesisPrompt({
        goal: PAGE_OBSERVER_PAGE_TEXT_SUMMARY_GOAL,
        combinedSummary: summaryLine,
        viewportState: this.body?.navigationSession?.viewportState ?? null,
        results: [
          {
            stepId: activeTextRead.callId,
            action: 'page.read_text',
            ok: true,
            summary: summaryLine,
            data: { url: activeTextRead.url, title: activeTextRead.title, text: rawText },
            hasPresentableOutput: true,
          },
        ],
        requirements: this.body?.lastRequirements ?? null,
        priorPageContext,
      });
      const systemInstruction = this.buildSynthesisSystemInstruction(lang);
      patch = {
        pendingPageTextRead: null,
        pendingPageSummaryMeta: {
          callId: activeTextRead.callId,
          url: activeTextRead.url,
          title: activeTextRead.title,
          tool: 'page.read_text',
          source: activeTextRead.source,
          isFullTextPass: true,
          preservedElements: activeTextRead.elements,
          timestamp: now,
        },
        pendingInferNeeded: {
          callId: activeTextRead.callId,
          prompt,
          systemInstruction,
          language: lang,
          timestamp: now,
        },
      };
    } else if (!isStaleUrl) {
      const now = Date.now();
      const pageContext = this.resolveMatchingPageContext(activeTextRead.url) ?? {
        url: activeTextRead.url,
        title: activeTextRead.title,
        facts: activeTextRead.fallbackFacts,
        updatedAt: now,
      };
      patch = {
        pendingPageTextRead: null,
        pendingSettled: {
          callId: activeTextRead.callId,
          url: activeTextRead.url,
          title: activeTextRead.title,
          tool: 'capture_visible',
          visualSource: activeTextRead.source,
          facts: activeTextRead.fallbackFacts,
          elements: activeTextRead.elements,
          isFullTextPass: false,
          pageContext,
          timestamp: now,
        },
      };
    } else {
      patch = {
        pendingPageTextRead: null,
        pendingIdle: {
          callId: activeTextRead.callId,
          reason: 'stale_url',
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  @onDispositionPresent<EmbeddingsEmbedPayload>('pendingEmbeddingsEmbed')
  private onPendingEmbeddingsEmbedPresent(payload: EmbeddingsEmbedPayload): void {
    this.pulse(EmbeddingsSignalType.EMBED, payload);
  }

  @onDispositionPresent<EmbeddingsIndexPayload>('pendingEmbeddingsIndex')
  private onPendingEmbeddingsIndexPresent(payload: EmbeddingsIndexPayload): void {
    this.pulse(EmbeddingsSignalType.INDEX, payload);
  }

  @onDispositionPresent<EmbeddingSearchQueryPayload>('pendingEmbeddingSearchQuery')
  private onPendingEmbeddingSearchQueryPresent(payload: EmbeddingSearchQueryPayload): void {
    this.pulse(EmbeddingSearchSignalType.QUERY, payload);
  }

  @onDispositionPresent<PageObserverObserveNeeded>('pendingObserveNeeded')
  private onPendingObserveNeededPresent(payload: PageObserverObserveNeeded): void {
    this.pulse(SignalType.OBSERVE_NEEDED, payload);
  }

  @onDispositionPresent<PageObserverCaptureNeeded>('pendingCaptureNeeded')
  private onPendingCaptureNeededPresent(payload: PageObserverCaptureNeeded): void {
    this.pulse(SignalType.CAPTURE_NEEDED, payload);
  }

  @onDispositionPresent<PageObserverReadTextNeeded>('pendingReadTextNeeded')
  private onPendingReadTextNeededPresent(payload: PageObserverReadTextNeeded): void {
    this.pulse(SignalType.READ_TEXT_NEEDED, payload);
  }

  @onDispositionPresent<PageObserverInferNeeded>('pendingInferNeeded')
  private onPendingInferNeededPresent(payload: PageObserverInferNeeded): void {
    this.pulse(SignalType.INFER_NEEDED, payload);
  }

  @onDispositionPresent<PageObserverInferCancel>('pendingInferCancel')
  private onPendingInferCancelPresent(payload: PageObserverInferCancel): void {
    this.pulse(SignalType.INFER_CANCEL, payload);
  }

  @onDispositionPresent<PageObserverSettled>('pendingSettled')
  private onPendingSettledPresent(payload: PageObserverSettled): void {
    this.pulse(SignalType.SETTLED, payload);
  }

  @onDispositionPresent<PageObserverIdle>('pendingIdle')
  private onPendingIdlePresent(payload: PageObserverIdle): void {
    this.pulse(SignalType.IDLE, payload);
  }

  @onDispositionPresent<PageObserverPagesRecalled>('pendingPagesRecalled')
  private onPendingPagesRecalledPresent(payload: PageObserverPagesRecalled): void {
    this.pulse(SignalType.PAGES_RECALLED, payload);
  }
}

export default OffscreenPageObserverUca;
