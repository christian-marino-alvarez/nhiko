import {
  type Cooky,
  type Disposition,
  type Signal,
  Uca,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import { memoryDomainSchema } from '@nhiko/capability-embedding-search/schema';
import type { MemoryFeedbackItem } from '@nhiko/capability-embedding-search/types';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  DataType as LlmDataType,
  LlmDriver,
  LlmIntent,
  LlmProvider,
  LlmRoutingPolicy,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import type {
  LlmErrorDetail,
  LlmResponseResult,
  LlmSessionCreatedResult,
  LlmStatusResult,
} from '@nhiko/uca-llm/types';
import {
  CINGULATE_AIM,
  CINGULATE_ALLOWED_TOPICS_BY_EVENT,
  CINGULATE_ANALYST_SYSTEM_PROMPT,
  CINGULATE_ANALYST_TEMPERATURE,
  CINGULATE_ANALYST_TOP_K,
  CINGULATE_AUDIT_JSON_SCHEMA,
  CINGULATE_COOLDOWN_MS,
  CINGULATE_DEFAULT_TOPIC_BY_EVENT,
  CINGULATE_EVAL_STALE_MS,
  CINGULATE_EVALUATOR_JSON_SCHEMA,
  CINGULATE_IMPROVE_ALLOWED_TOPICS,
  CINGULATE_IMPROVER_SYSTEM_PROMPT,
  CINGULATE_IMPROVER_TEMPERATURE,
  CINGULATE_IMPROVER_TOP_K,
  CINGULATE_MAX_ITEMS_PER_EVAL,
  CINGULATE_MAX_TRACE_ENTRIES,
  CINGULATE_MAX_TRACE_LINE_CHARS,
  CINGULATE_MIN_CONFIDENCE,
  CINGULATE_UCA_ID,
  DEFAULT_CINGULATE_BODY,
  DataType,
  SignalType,
} from '../constants.mjs';
import {
  cingulateAuditOutputSchema,
  cingulateCancelPayloadSchema,
  cingulateConfigurePayloadSchema,
  cingulateEvaluatePayloadSchema,
  cingulateNanoItemSchema,
  cingulateTraceAppendPayloadSchema,
} from '../schema.mjs';
import type {
  CingulateAuditOutput,
  CingulateBody,
  CingulateConfigurePayload,
  CingulateError,
  CingulateEvaluatePayload,
  CingulateFeedbackResult,
  CingulateNanoItem,
  CingulateReadyResult,
  CingulateTraceAppendPayload,
} from '../types.mjs';

export class OffscreenCingulateUca extends Uca<CingulateBody> {
  public static readonly __ID__: string = CINGULATE_UCA_ID;
  public static readonly AIM: string = CINGULATE_AIM;

  public static override disposition: Disposition<CingulateBody> = {
    aim: {
      description: CINGULATE_AIM,
      body: {} as CingulateBody,
    },
    reactTo: [
      SignalType.CONFIGURE,
      SignalType.TRACE_APPEND,
      SignalType.EVALUATE,
      SignalType.CANCEL,
      LlmSignalType.STATUS,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.RESPONSE,
      LlmSignalType.ERROR,
    ],
    inputs: [
      {
        signal: SignalType.CONFIGURE,
        type: DataType.CONFIGURE_PAYLOAD,
        schema: cingulateConfigurePayloadSchema,
        description: 'Configure dedicated REMOTE_FIRST metacognitive evaluator with automatic Nano fallback',
        handler: OffscreenCingulateUca.prototype.handleConfigure,
      },
      {
        signal: SignalType.TRACE_APPEND,
        type: DataType.TRACE_APPEND_PAYLOAD,
        schema: cingulateTraceAppendPayloadSchema,
        description: 'Accumulate bounded brain aim-trace steps in disposition before evaluation',
        handler: OffscreenCingulateUca.prototype.handleTraceAppend,
      },
      {
        signal: SignalType.EVALUATE,
        type: DataType.EVALUATE_PAYLOAD,
        schema: cingulateEvaluatePayloadSchema,
        description: 'Evaluate trusted episode metadata in background for errors, learnings, and preferences',
        handler: OffscreenCingulateUca.prototype.handleEvaluate,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCEL_PAYLOAD,
        schema: cingulateCancelPayloadSchema,
        description: 'Cancel any in-flight local metacognitive evaluation cleanly',
        handler: OffscreenCingulateUca.prototype.handleCancel,
      },
      {
        signal: LlmSignalType.STATUS,
        type: LlmDataType.STATUS_RESULT,
        description: 'Track dedicated REMOTE_FIRST evaluator readiness across cloud and local Nano drivers',
        handler: OffscreenCingulateUca.prototype.handleLlmStatus,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Mark dedicated REMOTE_FIRST evaluator ready once session is created',
        handler: OffscreenCingulateUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: LlmSignalType.RESPONSE,
        type: LlmDataType.RESPONSE_RESULT,
        description: 'Route Phase 1 factual audit and Phase 2 Tier-2 improvement synthesis responses',
        handler: OffscreenCingulateUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'Advance evaluation queue and report error if metacognitive evaluation fails',
        handler: OffscreenCingulateUca.prototype.handleLlmError,
      },
    ],
    outputs: [
      {
        signal: SignalType.READY,
        type: DataType.READY_RESULT,
        description: 'Cingulate readiness snapshot reflecting evaluator LLM availability',
      },
      {
        signal: SignalType.FEEDBACK,
        type: DataType.FEEDBACK_RESULT,
        description: 'Filtered high-confidence memory consolidation items for Hippocampus',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        description: 'Validation or evaluation error from Cingulate',
      },
      {
        signal: LlmSignalType.CREATE_SESSION,
        type: LlmDataType.CREATE_SESSION_PAYLOAD,
        description: 'Configure and create dedicated REMOTE_FIRST analyst base session',
      },
      {
        signal: LlmSignalType.INFER,
        type: LlmDataType.INFER_PAYLOAD,
        description: 'Run structured tiered cloud-first metacognitive evaluation with local Nano fallback',
      },
      {
        signal: LlmSignalType.CANCEL,
        type: LlmDataType.CANCEL_PAYLOAD,
        description: 'Abort active metacognitive evaluation cleanly',
      },
    ],
  };

  public constructor(id: string = OffscreenCingulateUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(OffscreenLlmUca, {
        source: `${this.id}:${OffscreenLlmUca.__ID__}`,
      }),
    ];
  }

  private handleConfigure(signal: Signal): void {
    const parsed = cingulateConfigurePayloadSchema.safeParse(signal?.value ?? {});
    const data: CingulateConfigurePayload = parsed.success
      ? parsed.data
      : { minConfidence: CINGULATE_MIN_CONFIDENCE };
    const current = this.readBody();
    const language = data.language ?? current.language;
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...current,
      ...cleared,
      sessionId: data.sessionId ?? current.sessionId,
      language,
      minConfidence: data.minConfidence ?? current.minConfidence,
      pendingLlmCreateSessionPayload: {
        policy: LlmRoutingPolicy.REMOTE_FIRST,
        temperature: CINGULATE_ANALYST_TEMPERATURE,
        topK: CINGULATE_ANALYST_TOP_K,
        systemInstruction: CINGULATE_ANALYST_SYSTEM_PROMPT,
        language,
        isolatedBridge: true,
      },
    });
  }

  private handleTraceAppend(signal: Signal): void {
    const parsed = cingulateTraceAppendPayloadSchema.safeParse(signal?.value ?? {});
    const current = this.readBody();
    const patch = parsed.success ? this.buildTraceAppendPatch(current, parsed.data) : null;
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        ...patch,
      });
    }
  }

  private handleEvaluate(signal: Signal): void {
    const parsed = cingulateEvaluatePayloadSchema.safeParse(signal?.value ?? {});
    const current = this.readBody();
    let patch: Partial<CingulateBody> | null = null;
    if (parsed.success) {
      patch = this.buildEvaluateDispatchPatch(current, parsed.data);
    } else {
      const errorPayload = this.buildError('evaluate', parsed.error.message);
      patch = { lastError: errorPayload };
    }
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        ...patch,
      });
    }
  }

  private handleCancel(signal: Signal): void {
    const parsed = cingulateCancelPayloadSchema.safeParse(signal?.value ?? {});
    const reason = parsed.success ? (parsed.data.reason ?? 'cancelled') : 'cancelled';
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isEvaluating: false,
      evalPhase: 'idle',
      activeEvalEvent: null,
      activeAuditDiagnosis: null,
      activeTraceRootHash: null,
      activeTraceAim: null,
      traceDigestLines: [],
      pendingEvalPayload: null,
      pendingCancelPayload: { reason: `${reason}:${Date.now()}` },
    });
  }

  private handleLlmStatus(signal: Signal): void {
    const statusPayload = this.extractPayload<LlmStatusResult>(signal?.value);
    const current = this.readBody();
    const patch = statusPayload
      ? this.buildLlmAvailabilityPatch(current, statusPayload)
      : {};
    const hasPatch = Object.keys(patch).length > 0;
    const hasTransient = this.hasPendingTransientSlots(current);
    if (hasPatch || hasTransient) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        ...patch,
      });
    }
  }

  private handleLlmSessionCreated(signal: Signal): void {
    const sessionCreated = this.extractPayload<LlmSessionCreatedResult>(signal?.value);
    const current = this.readBody();
    const isCreated = sessionCreated ? sessionCreated.created !== false : true;
    const shouldEmitReady = Boolean(isCreated && !current.llmAvailable);
    const hasTransient = this.hasPendingTransientSlots(current);
    if (isCreated && (shouldEmitReady || hasTransient)) {
      const readyPatch: Partial<CingulateBody> = shouldEmitReady
        ? {
            llmAvailable: true,
            lastReady: {
              llmAvailable: true,
              timestamp: Date.now(),
            },
          }
        : {};
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        ...readyPatch,
      });
    }
  }

  private handleLlmResponse(signal: Signal): void {
    const response = this.extractPayload<LlmResponseResult>(signal?.value);
    const current = this.readBody();
    if (response && current.isEvaluating && current.activeEvalEvent) {
      const feedbackSource: CingulateFeedbackResult['source'] =
        response.inferenceSource === 'in_cloud' ? 'cloud' : 'nano';
      const patch = this.buildLlmResponsePatch(
        current,
        current.activeEvalEvent,
        response.text,
        feedbackSource,
      );
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        ...patch,
      });
    }
  }

  private handleLlmError(signal: Signal): void {
    const err = this.extractPayload<LlmErrorDetail>(signal?.value);
    const current = this.readBody();
    if (err && current.isEvaluating && current.activeEvalEvent) {
      const nextQueuePatch = this.buildNextPendingEvalPatch(current);
      const errorPayload = this.buildError('evaluate', err.message || 'Cingulate evaluation failed');
      const traceResetPatch = this.buildCompletedEvalTraceResetPatch(current);
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        ...traceResetPatch,
        isEvaluating: Boolean(nextQueuePatch.isEvaluating),
        activeEvalEvent: nextQueuePatch.activeEvalEvent ?? null,
        pendingEvalPayload: null,
        lastError: errorPayload,
        ...nextQueuePatch,
      });
    }
  }

  private readBody(): CingulateBody {
    return {
      ...DEFAULT_CINGULATE_BODY,
      ...(this.body ?? {}),
    };
  }

  private buildClearedPendingSlotsPatch(): Partial<CingulateBody> {
    return {
      pendingLlmCreateSessionPayload: null,
      pendingInferPayload: null,
      pendingCancelPayload: null,
      lastReady: null,
      lastFeedback: null,
      lastError: null,
    };
  }

  private hasPendingTransientSlots(current: CingulateBody): boolean {
    return Boolean(
      current.pendingLlmCreateSessionPayload ||
        current.pendingInferPayload ||
        current.pendingCancelPayload ||
        current.lastReady ||
        current.lastFeedback ||
        current.lastError,
    );
  }

  private isBrainEvalEvent(event: CingulateEvaluatePayload['event']): boolean {
    return (
      event === 'brain_completed' ||
      event === 'brain_failed' ||
      event === 'brain_preempted'
    );
  }

  private resolveLlmUsable(
    current: CingulateBody,
    statusPayload: LlmStatusResult,
  ): boolean {
    const status = statusPayload.status;
    const isRemoteDriver = Boolean(
      statusPayload.driver === LlmDriver.GEMINI ||
        statusPayload.resolvedDriver === LlmDriver.GEMINI ||
        statusPayload.provider === LlmProvider.REMOTE,
    );
    const promptApiStatus = isRemoteDriver ? undefined : statusPayload.suitability?.promptApiStatus;
    let usable = current.llmAvailable;
    if (status === 'ready' || promptApiStatus === 'readily') {
      usable = true;
    } else if (status === 'not-available' || promptApiStatus === 'no') {
      usable = false;
    }
    return usable;
  }

  private buildLlmAvailabilityPatch(
    current: CingulateBody,
    statusPayload: LlmStatusResult,
  ): Partial<CingulateBody> {
    const isUsable = this.resolveLlmUsable(current, statusPayload);
    let patch: Partial<CingulateBody> = {};
    if (isUsable !== current.llmAvailable) {
      const readyResult: CingulateReadyResult = {
        llmAvailable: isUsable,
        timestamp: Date.now(),
      };
      patch = {
        llmAvailable: isUsable,
        lastReady: readyResult,
      };
    }
    return patch;
  }

  private formatTraceAppendLine(payload: CingulateTraceAppendPayload): string {
    const header = `[TRACE #${payload.attempt}/${payload.maxAttempts} ${payload.stage}]`;
    const parts: string[] = [`aim=${payload.aim}`];
    if (payload.hostname) {
      parts.push(`host=${payload.hostname}`);
    }
    if (payload.stepAim) {
      parts.push(`stepAim=${payload.stepAim}`);
    }
    if (payload.actionsSummary) {
      parts.push(`actions=${payload.actionsSummary}`);
    }
    if (payload.stepSummary) {
      parts.push(`step=${payload.stepSummary}`);
    }
    if (payload.goalStatus) {
      parts.push(`status=${payload.goalStatus}`);
    }
    if (payload.visualSummary) {
      parts.push(`visual=${payload.visualSummary}`);
    }
    if (payload.nextActionsSummary) {
      parts.push(`next=${payload.nextActionsSummary}`);
    }
    const rawLine = `${header} ${parts.join(' | ')}`;
    return rawLine.replace(/\s+/g, ' ').trim().slice(0, CINGULATE_MAX_TRACE_LINE_CHARS);
  }

  private buildTraceAppendPatch(
    current: CingulateBody,
    payload: CingulateTraceAppendPayload,
  ): Partial<CingulateBody> | null {
    const line = this.formatTraceAppendLine(payload);
    const isNewTrace = Boolean(
      payload.reset || payload.rootActionHash !== current.activeTraceRootHash,
    );
    const canAppendLine =
      isNewTrace || current.traceDigestLines.length < CINGULATE_MAX_TRACE_ENTRIES;
    let patch: Partial<CingulateBody> | null = null;
    if (canAppendLine) {
      const nextLines = isNewTrace ? [line] : [...current.traceDigestLines, line];
      patch = {
        activeTraceRootHash: payload.rootActionHash,
        activeTraceAim: payload.aim,
        traceDigestLines: nextLines,
      };
    }
    return patch;
  }

  private buildEvaluateDispatchPatch(
    current: CingulateBody,
    payload: CingulateEvaluatePayload,
  ): Partial<CingulateBody> | null {
    const now = Date.now();
    const skipMidFlowTurn =
      payload.event === 'turn_completed' && Boolean(current.activeTraceRootHash);
    const isStaleEval = Boolean(
      current.isEvaluating && now - current.lastEvaluateAt >= CINGULATE_EVAL_STALE_MS,
    );
    const bypassCooldown = this.isBrainEvalEvent(payload.event);
    const inCooldown = !bypassCooldown && now - current.lastEvaluateAt < CINGULATE_COOLDOWN_MS;
    const shouldQueueWhileBusy = !skipMidFlowTurn && current.isEvaluating && !isStaleEval;
    const shouldDispatchIdle = !skipMidFlowTurn && !shouldQueueWhileBusy && !inCooldown;
    let patch: Partial<CingulateBody> | null = null;
    if (shouldQueueWhileBusy) {
      patch = current.llmAvailable ? { pendingEvalPayload: payload } : null;
    } else if (shouldDispatchIdle) {
      patch = this.routeIdleEvaluation(current, payload, now, isStaleEval);
    }
    return patch;
  }

  private routeIdleEvaluation(
    current: CingulateBody,
    payload: CingulateEvaluatePayload,
    now: number,
    isStaleEval: boolean,
  ): Partial<CingulateBody> | null {
    let patch: Partial<CingulateBody> | null = null;
    if (current.llmAvailable) {
      patch = this.buildAuditInferPatch(current, payload, now, isStaleEval);
    }
    return patch;
  }

  private buildAuditInferPatch(
    current: CingulateBody,
    payload: CingulateEvaluatePayload,
    now: number,
    cancelStale: boolean = false,
  ): Partial<CingulateBody> {
    const language = payload.language ?? current.language;
    const hasMismatchedTrace = Boolean(
      payload.rootActionHash &&
        current.activeTraceRootHash &&
        current.activeTraceRootHash !== payload.rootActionHash,
    );
    const hasMatchingTrace = Boolean(
      payload.rootActionHash &&
        current.activeTraceRootHash === payload.rootActionHash &&
        current.traceDigestLines.length > 0,
    );
    const isBrainEvent = this.isBrainEvalEvent(payload.event);
    const shouldConsumeTrace = hasMatchingTrace || (isBrainEvent && !hasMismatchedTrace);
    const inlineTraceLines = shouldConsumeTrace ? current.traceDigestLines : [];
    const prompt = this.formatTrustedEvaluationPrompt(payload, language, now, inlineTraceLines);
    const traceStatePatch: Partial<CingulateBody> = shouldConsumeTrace
      ? {
          activeTraceRootHash: null,
          activeTraceAim: null,
          traceDigestLines: hasMatchingTrace ? current.traceDigestLines : [],
        }
      : {};
    const cancelPatch: Partial<CingulateBody> = cancelStale
      ? { pendingCancelPayload: { reason: `stale_eval:${now}` } }
      : {};
    return {
      ...traceStatePatch,
      ...cancelPatch,
      isEvaluating: true,
      evalPhase: 'audit',
      activeAuditDiagnosis: null,
      lastEvaluateAt: now,
      activeEvalEvent: payload,
      pendingInferPayload: {
        prompt,
        intent: LlmIntent.FAST,
        temperature: CINGULATE_ANALYST_TEMPERATURE,
        topK: CINGULATE_ANALYST_TOP_K,
        systemInstruction: CINGULATE_ANALYST_SYSTEM_PROMPT,
        language,
        responseConstraint: CINGULATE_AUDIT_JSON_SCHEMA,
        omitResponseConstraintInput: true,
        useFreshClone: true,
        isolatedBridge: true,
      },
    };
  }

  private buildImproverInferPatch(
    current: CingulateBody,
    payload: CingulateEvaluatePayload,
    audit: CingulateAuditOutput,
  ): Partial<CingulateBody> {
    const language = payload.language ?? current.language;
    const prompt = this.formatImproverPrompt(current, payload, audit, language);
    const now = Date.now();
    return {
      isEvaluating: true,
      evalPhase: 'improve',
      lastEvaluateAt: now,
      activeEvalEvent: payload,
      activeAuditDiagnosis: audit,
      traceDigestLines: current.traceDigestLines,
      pendingInferPayload: {
        prompt,
        intent: LlmIntent.REASONING,
        temperature: CINGULATE_IMPROVER_TEMPERATURE,
        topK: CINGULATE_IMPROVER_TOP_K,
        systemInstruction: CINGULATE_IMPROVER_SYSTEM_PROMPT,
        language,
        responseConstraint: CINGULATE_EVALUATOR_JSON_SCHEMA,
        omitResponseConstraintInput: true,
        useFreshClone: true,
        isolatedBridge: true,
      },
    };
  }

  private buildNextPendingEvalPatch(current: CingulateBody): Partial<CingulateBody> {
    const nextPayload = current.pendingEvalPayload;
    const now = Date.now();
    const patch =
      nextPayload && current.llmAvailable
        ? this.buildAuditInferPatch(current, nextPayload, now)
        : { isEvaluating: false, activeEvalEvent: null };
    return patch;
  }

  private buildCompletedEvalTraceResetPatch(current: CingulateBody): Partial<CingulateBody> {
    const shouldClearTrace = !current.activeTraceRootHash;
    return {
      evalPhase: 'idle',
      activeAuditDiagnosis: null,
      traceDigestLines: shouldClearTrace ? [] : current.traceDigestLines,
    };
  }

  private buildLlmResponsePatch(
    current: CingulateBody,
    activeEvent: CingulateEvaluatePayload,
    rawText: string,
    feedbackSource: CingulateFeedbackResult['source'],
  ): Partial<CingulateBody> {
    let patch: Partial<CingulateBody> = {};
    switch (current.evalPhase) {
      case 'audit':
        patch = this.buildAuditResponsePatch(current, activeEvent, rawText, feedbackSource);
        break;
      case 'improve':
        patch = this.buildImproveResponsePatch(current, activeEvent, rawText, feedbackSource);
        break;
      default:
        patch = this.buildIdleResponseFallbackPatch(current);
        break;
    }
    return patch;
  }

  private buildAuditResponsePatch(
    current: CingulateBody,
    activeEvent: CingulateEvaluatePayload,
    rawText: string,
    feedbackSource: CingulateFeedbackResult['source'],
  ): Partial<CingulateBody> {
    const activeIds = new Set(activeEvent.recalledMemoryIds ?? []);
    const audit = this.parseAuditOutput(rawText, activeEvent.event, activeIds);
    const shouldImprove = Boolean(audit && audit.hadError && audit.shouldProposeImprovement);
    let patch: Partial<CingulateBody> = {};
    if (shouldImprove && audit) {
      patch = this.buildImproverInferPatch(current, activeEvent, audit);
    } else {
      patch = this.buildAuditShortCircuitPatch(current, activeEvent, audit, feedbackSource);
    }
    return patch;
  }

  private buildAuditShortCircuitPatch(
    current: CingulateBody,
    activeEvent: CingulateEvaluatePayload,
    audit: CingulateAuditOutput | null,
    feedbackSource: CingulateFeedbackResult['source'],
  ): Partial<CingulateBody> {
    const rawDirectItems = audit?.directItems ?? [];
    const items = this.filterAuditDirectItems(
      rawDirectItems,
      current.minConfidence,
      activeEvent.event,
    );
    const feedbackPatch = this.buildFeedbackOutputPatch(
      current,
      activeEvent,
      items,
      feedbackSource,
    );
    const traceResetPatch = this.buildCompletedEvalTraceResetPatch(current);
    const nextQueuePatch = this.buildNextPendingEvalPatch(current);
    return {
      ...traceResetPatch,
      isEvaluating: Boolean(nextQueuePatch.isEvaluating),
      activeEvalEvent: nextQueuePatch.activeEvalEvent ?? null,
      pendingEvalPayload: null,
      ...nextQueuePatch,
      ...feedbackPatch,
    };
  }

  private buildImproveResponsePatch(
    current: CingulateBody,
    activeEvent: CingulateEvaluatePayload,
    rawText: string,
    feedbackSource: CingulateFeedbackResult['source'],
  ): Partial<CingulateBody> {
    const items = this.parseImproveFeedbackItems(rawText, current.minConfidence, activeEvent);
    const feedbackPatch = this.buildFeedbackOutputPatch(
      current,
      activeEvent,
      items,
      feedbackSource,
    );
    const traceResetPatch = this.buildCompletedEvalTraceResetPatch(current);
    const nextQueuePatch = this.buildNextPendingEvalPatch(current);
    return {
      ...traceResetPatch,
      isEvaluating: Boolean(nextQueuePatch.isEvaluating),
      activeEvalEvent: nextQueuePatch.activeEvalEvent ?? null,
      pendingEvalPayload: null,
      ...nextQueuePatch,
      ...feedbackPatch,
    };
  }

  private buildIdleResponseFallbackPatch(current: CingulateBody): Partial<CingulateBody> {
    const traceResetPatch = this.buildCompletedEvalTraceResetPatch(current);
    const nextQueuePatch = this.buildNextPendingEvalPatch(current);
    return {
      ...traceResetPatch,
      isEvaluating: Boolean(nextQueuePatch.isEvaluating),
      activeEvalEvent: nextQueuePatch.activeEvalEvent ?? null,
      pendingEvalPayload: null,
      ...nextQueuePatch,
    };
  }

  private formatTrustedEvaluationPrompt(
    payload: CingulateEvaluatePayload,
    language: string,
    timestamp: number,
    inlineTraceLines: string[],
  ): string {
    const lines: string[] = [
      `Event: ${payload.event}`,
      `EventTimestamp: ${timestamp}`,
      `SessionLanguage: ${language}`,
    ];
    if (inlineTraceLines.length > 0) {
      lines.push(`TraceDigest:\n${inlineTraceLines.join('\n')}`);
    }
    if (payload.aim) {
      lines.push(`Aim: ${payload.aim.slice(0, 220)}`);
    }
    if (payload.goalStatus) {
      lines.push(`GoalStatus: ${payload.goalStatus}`);
    }
    if (payload.attempts !== undefined) {
      const maxAttempts = payload.maxAttempts ?? payload.attempts;
      lines.push(`Attempts: ${payload.attempts}/${maxAttempts}`);
    }
    if (payload.hostname) {
      lines.push(`Hostname: ${payload.hostname.slice(0, 120)}`);
    }
    if (payload.toolName) {
      lines.push(`Tool: ${payload.toolName} | Ok: ${String(payload.toolOk ?? true)}`);
    }
    if (payload.errorMessage) {
      lines.push(`Error: ${payload.errorMessage.slice(0, 350)}`);
    }
    if (payload.toolSummary) {
      lines.push(`ToolOutcomeSummary: ${payload.toolSummary.slice(0, 350)}`);
    }
    if (payload.userMessage) {
      lines.push(`UserMessage: ${payload.userMessage.slice(0, 500)}`);
    }
    if (payload.assistantSpeech) {
      lines.push(`AssistantSpeech: ${payload.assistantSpeech.slice(0, 500)}`);
    }
    if (payload.recalledMemoryIds && payload.recalledMemoryIds.length > 0) {
      lines.push(`ActiveMemoryIds: ${payload.recalledMemoryIds.join(', ')}`);
    } else {
      lines.push('ActiveMemoryIds: none (use CREATE_MEMORY only)');
    }
    return lines.join('\n');
  }

  private formatImproverPrompt(
    current: CingulateBody,
    payload: CingulateEvaluatePayload,
    audit: CingulateAuditOutput,
    language: string,
  ): string {
    const resolvedAim = payload.aim ?? current.activeTraceAim ?? '';
    const lines: string[] = [
      `SessionLanguage: ${language}`,
      `Event: ${payload.event}`,
    ];
    if (resolvedAim) {
      lines.push(`Aim: ${resolvedAim.slice(0, 220)}`);
    }
    if (payload.hostname) {
      lines.push(`Hostname: ${payload.hostname.slice(0, 120)}`);
    }
    if (current.traceDigestLines.length > 0) {
      lines.push(`TraceDigest:\n${current.traceDigestLines.join('\n')}`);
    }
    lines.push(
      `FactualDiagnosis: severity=${audit.severity} | rootCause=${audit.rootCause} | evidenceFromTrace=${audit.evidenceFromTrace}`,
    );
    if (payload.recalledMemoryIds && payload.recalledMemoryIds.length > 0) {
      lines.push(`ActiveMemoryIds: ${payload.recalledMemoryIds.join(', ')}`);
    } else {
      lines.push('ActiveMemoryIds: none (use CREATE_MEMORY only)');
    }
    return lines.join('\n');
  }

  private isTopicAllowedForEvent(
    topic: string | undefined,
    event: CingulateEvaluatePayload['event'],
  ): boolean {
    return Boolean(topic && CINGULATE_ALLOWED_TOPICS_BY_EVENT[event].includes(topic));
  }

  private isTopicAllowedForImprove(topic: string | undefined): boolean {
    const allowed: readonly string[] = CINGULATE_IMPROVE_ALLOWED_TOPICS;
    return Boolean(topic && allowed.includes(topic));
  }

  private isValidFeedbackCandidate(
    item: MemoryFeedbackItem,
    minConfidence: number,
    event: CingulateEvaluatePayload['event'],
  ): boolean {
    const confidenceOk = (item.confidence ?? 0) >= minConfidence;
    const isCreate = item.action === 'CREATE_MEMORY';
    const hasCreateFields = Boolean(item.content && item.topic);
    const hasTarget = Boolean(item.targetId);
    const structureOk = isCreate ? hasCreateFields : hasTarget;
    const topicAllowed = isCreate ? this.isTopicAllowedForEvent(item.topic, event) : true;
    return confidenceOk && structureOk && topicAllowed;
  }

  private isValidImproveCandidate(
    item: MemoryFeedbackItem,
    minConfidence: number,
  ): boolean {
    const confidenceOk = (item.confidence ?? 0) >= minConfidence;
    const isCreate = item.action === 'CREATE_MEMORY';
    const hasCreateFields = Boolean(item.content && item.topic);
    const hasTarget = Boolean(item.targetId);
    const structureOk = isCreate ? hasCreateFields : hasTarget;
    const topicAllowed = isCreate ? this.isTopicAllowedForImprove(item.topic) : true;
    return confidenceOk && structureOk && topicAllowed;
  }

  private stripNullFields(raw: Record<string, unknown>): Record<string, unknown> {
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(raw)) {
      if (value !== null && value !== undefined) {
        clean[key] = value;
      }
    }
    return clean;
  }

  private resolveNormalizedTopic(
    action: unknown,
    rawTopic: unknown,
    defaultTopic: string,
  ): string | undefined {
    const topicCheck = memoryDomainSchema.safeParse(rawTopic);
    let resolved: string | undefined;
    if (topicCheck.success) {
      resolved = topicCheck.data;
    }
    if (!resolved && action === 'CREATE_MEMORY') {
      resolved = defaultTopic;
    }
    return resolved;
  }

  private buildNormalizedNanoCandidate(
    cleaned: Record<string, unknown>,
    defaultTopic: string,
    activeIds: ReadonlySet<string>,
    stripNorm: boolean,
  ): Record<string, unknown> {
    const rawAction = cleaned.action;
    const rawTargetId = typeof cleaned.targetId === 'string' ? cleaned.targetId.trim() : '';
    const rawContent = typeof cleaned.content === 'string' ? cleaned.content.trim() : '';
    const rawReason = typeof cleaned.reason === 'string' ? cleaned.reason.trim() : '';
    const hasValidTarget = Boolean(rawTargetId && activeIds.has(rawTargetId));
    const shouldCoerceCreate =
      rawAction === 'UPDATE_MEMORY' && !hasValidTarget && rawContent.length > 0;
    const action = shouldCoerceCreate ? 'CREATE_MEMORY' : rawAction;
    const resolvedContent = rawContent || (action === 'CREATE_MEMORY' ? rawReason : '');
    const resolvedTopic = this.resolveNormalizedTopic(action, cleaned.topic, defaultTopic);
    const base = { ...cleaned };
    if (action === 'CREATE_MEMORY') {
      delete base.targetId;
      delete base.mergeWithId;
    }
    if (stripNorm) {
      delete base.isNorm;
    }
    return {
      ...base,
      action,
      ...(resolvedContent ? { content: resolvedContent } : {}),
      ...(resolvedTopic ? { topic: resolvedTopic } : {}),
    };
  }

  private normalizeNanoItem(
    rawItem: unknown,
    defaultTopic: string,
    activeIds: ReadonlySet<string>,
    stripNorm: boolean,
  ): CingulateNanoItem | null {
    const isObj = Boolean(rawItem && typeof rawItem === 'object' && !Array.isArray(rawItem));
    let result: CingulateNanoItem | null = null;
    if (isObj) {
      const cleaned = this.stripNullFields(rawItem as Record<string, unknown>);
      const candidate = this.buildNormalizedNanoCandidate(cleaned, defaultTopic, activeIds, stripNorm);
      const parsed = cingulateNanoItemSchema.safeParse(candidate);
      result = parsed.success ? parsed.data : null;
    }
    return result;
  }

  private normalizeDirectItemsArray(
    rawItems: unknown[],
    event: CingulateEvaluatePayload['event'],
    activeIds: ReadonlySet<string>,
  ): CingulateNanoItem[] {
    const defaultTopic = CINGULATE_DEFAULT_TOPIC_BY_EVENT[event];
    const stripNorm = event !== 'user_preference';
    const normalizedList: CingulateNanoItem[] = [];
    for (const rawItem of rawItems) {
      const normalized = this.normalizeNanoItem(rawItem, defaultTopic, activeIds, stripNorm);
      if (normalized) {
        normalizedList.push(normalized);
      }
    }
    return normalizedList;
  }

  private filterAuditDirectItems(
    rawDirectItems: CingulateNanoItem[],
    minConfidence: number,
    event: CingulateEvaluatePayload['event'],
  ): MemoryFeedbackItem[] {
    const accepted: MemoryFeedbackItem[] = [];
    for (const item of rawDirectItems) {
      const valid = this.isValidFeedbackCandidate(item, minConfidence, event);
      if (valid) {
        accepted.push(item);
      }
    }
    return accepted.slice(0, CINGULATE_MAX_ITEMS_PER_EVAL);
  }

  private parseAuditOutput(
    rawText: string,
    event: CingulateEvaluatePayload['event'],
    activeIds: ReadonlySet<string>,
  ): CingulateAuditOutput | null {
    let audit: CingulateAuditOutput | null = null;
    try {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      audit = jsonMatch
        ? this.validateAuditJson(jsonMatch[0], event, activeIds)
        : null;
    } catch {
      audit = null;
    }
    return audit;
  }

  private validateAuditJson(
    rawJsonText: string,
    event: CingulateEvaluatePayload['event'],
    activeIds: ReadonlySet<string>,
  ): CingulateAuditOutput | null {
    const parsedJson: unknown = JSON.parse(rawJsonText);
    const isObj = Boolean(
      parsedJson && typeof parsedJson === 'object' && !Array.isArray(parsedJson),
    );
    let result: CingulateAuditOutput | null = null;
    if (isObj) {
      const cleaned = this.stripNullFields(parsedJson as Record<string, unknown>);
      const rawDirect = Array.isArray(cleaned.directItems) ? cleaned.directItems : null;
      const directItems = rawDirect
        ? this.normalizeDirectItemsArray(rawDirect, event, activeIds)
        : undefined;
      const candidate = {
        ...cleaned,
        ...(directItems ? { directItems } : {}),
      };
      const parsed = cingulateAuditOutputSchema.safeParse(candidate);
      result = parsed.success ? parsed.data : null;
    }
    return result;
  }

  private validateImproveJsonItems(
    rawJsonText: string,
    minConfidence: number,
    payload: CingulateEvaluatePayload,
  ): MemoryFeedbackItem[] {
    const parsedJson: unknown = JSON.parse(rawJsonText);
    const isObj = Boolean(
      parsedJson && typeof parsedJson === 'object' && !Array.isArray(parsedJson),
    );
    const rawItems =
      isObj && Array.isArray((parsedJson as { items?: unknown }).items)
        ? (parsedJson as { items: unknown[] }).items
        : [];
    const activeIds = new Set(payload.recalledMemoryIds ?? []);
    const defaultTopic = payload.event === 'brain_failed' ? 'error' : 'learning';
    const accepted: MemoryFeedbackItem[] = [];
    for (const rawItem of rawItems) {
      const normalized = this.normalizeNanoItem(rawItem, defaultTopic, activeIds, true);
      const isValid = normalized
        ? this.isValidImproveCandidate(normalized, minConfidence)
        : false;
      if (normalized && isValid) {
        accepted.push(normalized);
      }
    }
    return accepted.slice(0, CINGULATE_MAX_ITEMS_PER_EVAL);
  }

  private parseImproveFeedbackItems(
    rawText: string,
    minConfidence: number,
    fallbackPayload: CingulateEvaluatePayload,
  ): MemoryFeedbackItem[] {
    let items: MemoryFeedbackItem[] | null = null;
    try {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      items = jsonMatch
        ? this.validateImproveJsonItems(jsonMatch[0], minConfidence, fallbackPayload)
        : null;
    } catch {
      items = null;
    }
    return items ?? [];
  }

  private buildFeedbackOutputPatch(
    current: CingulateBody,
    payload: CingulateEvaluatePayload,
    items: MemoryFeedbackItem[],
    source: CingulateFeedbackResult['source'],
  ): Partial<CingulateBody> {
    let patch: Partial<CingulateBody> = {};
    if (items.length > 0) {
      const feedback: CingulateFeedbackResult = {
        sessionId: payload.sessionId ?? (current.sessionId || undefined),
        event: payload.event,
        source,
        items,
        timestamp: Date.now(),
      };
      patch = {
        lastFeedback: feedback,
      };
    }
    return patch;
  }

  private buildError(operation: string, message: string): CingulateError {
    return {
      operation,
      message,
      timestamp: Date.now(),
    };
  }

  @onDispositionPresent<CingulateBody['pendingLlmCreateSessionPayload']>(
    'pendingLlmCreateSessionPayload',
  )
  private onCreateSessionLlmPresent(
    payload: NonNullable<CingulateBody['pendingLlmCreateSessionPayload']>,
  ): void {
    this.pulse(LlmSignalType.CREATE_SESSION, payload);
  }

  @onDispositionPresent<CingulateBody['pendingCancelPayload']>('pendingCancelPayload')
  private onCancelLlmPresent(payload: NonNullable<CingulateBody['pendingCancelPayload']>): void {
    this.pulse(LlmSignalType.CANCEL, payload);
  }

  @onDispositionPresent<CingulateBody['pendingInferPayload']>('pendingInferPayload')
  private onInferPresent(payload: NonNullable<CingulateBody['pendingInferPayload']>): void {
    this.pulse(LlmSignalType.INFER, payload);
  }

  @onDispositionPresent<CingulateReadyResult>('lastReady')
  private onReadyPresent(payload: CingulateReadyResult): void {
    this.pulse(SignalType.READY, payload);
  }

  @onDispositionPresent<CingulateFeedbackResult>('lastFeedback')
  private onFeedbackPresent(payload: CingulateFeedbackResult): void {
    this.pulse(SignalType.FEEDBACK, payload);
  }

  @onDispositionPresent<CingulateError>('lastError')
  private onErrorPresent(payload: CingulateError): void {
    this.pulse(SignalType.ERROR, payload);
  }
}

export default OffscreenCingulateUca;
