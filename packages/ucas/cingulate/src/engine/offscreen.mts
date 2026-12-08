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
  LlmIntent,
  LlmRoutingPolicy,
  SignalType as LlmSignalType,
} from '@nhiko/uca-llm/constants';
import type {
  LlmErrorDetail,
  LlmResponseResult,
  LlmStatusResult,
} from '@nhiko/uca-llm/types';
import {
  CINGULATE_AIM,
  CINGULATE_COOLDOWN_MS,
  CINGULATE_DEFAULT_TOPIC_BY_EVENT,
  CINGULATE_EVAL_STALE_MS,
  CINGULATE_EVALUATOR_JSON_SCHEMA,
  CINGULATE_EVALUATOR_SYSTEM_PROMPT,
  CINGULATE_MAX_ITEMS_PER_EVAL,
  CINGULATE_UCA_ID,
  DEFAULT_CINGULATE_BODY,
  DataType,
  SignalType,
} from '../constants.mjs';
import {
  cingulateCancelPayloadSchema,
  cingulateConfigurePayloadSchema,
  cingulateEvaluatePayloadSchema,
  cingulateNanoItemSchema,
} from '../schema.mjs';
import type {
  CingulateBody,
  CingulateConfigurePayload,
  CingulateError,
  CingulateEvaluatePayload,
  CingulateFeedbackResult,
  CingulateReadyResult,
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
        description: 'Configure dedicated local-only Gemini Nano evaluator',
        handler: OffscreenCingulateUca.prototype.handleConfigure,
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
        description: 'Track dedicated local-only Gemini Nano evaluator readiness',
        handler: OffscreenCingulateUca.prototype.handleLlmStatus,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Mark dedicated local-only Gemini Nano evaluator ready once session is created',
        handler: OffscreenCingulateUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: LlmSignalType.RESPONSE,
        type: LlmDataType.RESPONSE_RESULT,
        description: 'Validate Nano evaluation JSON, filter low confidence, and emit feedback actions',
        handler: OffscreenCingulateUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'Fall back deterministically on trusted tool failures if local Nano fails',
        handler: OffscreenCingulateUca.prototype.handleLlmError,
      },
    ],
    outputs: [
      {
        signal: SignalType.READY,
        type: DataType.READY_RESULT,
        description: 'Cingulate readiness snapshot reflecting local Gemini Nano availability',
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
        description: 'Configure and create dedicated local-only PromptApi evaluator base session',
      },
      {
        signal: LlmSignalType.INFER,
        type: LlmDataType.INFER_PAYLOAD,
        description: 'Run structured local-only Gemini Nano metacognitive evaluation',
      },
      {
        signal: LlmSignalType.CANCEL,
        type: LlmDataType.CANCEL_PAYLOAD,
        description: 'Abort active local-only evaluation cleanly',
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
    const data: CingulateConfigurePayload = parsed.success ? parsed.data : { minConfidence: 0.65 };
    const current = this.readBody();
    const language = data.language ?? current.language;
    this.updateDisposition({
      ...current,
      sessionId: data.sessionId ?? current.sessionId,
      language,
      minConfidence: data.minConfidence ?? current.minConfidence,
      lastFeedback: null,
      pendingLlmCreateSessionPayload: {
        policy: LlmRoutingPolicy.LOCAL_ONLY,
        systemInstruction: CINGULATE_EVALUATOR_SYSTEM_PROMPT,
        language,
        isolatedBridge: true,
      },
    });
  }

  private handleEvaluate(signal: Signal): void {
    const parsed = cingulateEvaluatePayloadSchema.safeParse(signal?.value ?? {});
    const current = this.readBody();
    const patch = parsed.success
      ? this.buildEvaluateDispatchPatch(current, parsed.data)
      : { lastError: this.buildError('evaluate', parsed.error.message) };
    if (patch) {
      this.updateDisposition({
        lastFeedback: null,
        ...patch,
      });
    }
  }

  private handleCancel(signal: Signal): void {
    const parsed = cingulateCancelPayloadSchema.safeParse(signal?.value ?? {});
    const reason = parsed.success ? (parsed.data.reason ?? 'cancelled') : 'cancelled';
    this.updateDisposition({
      isEvaluating: false,
      activeEvalEvent: null,
      pendingEvalPayload: null,
      pendingInferPayload: null,
      lastFeedback: null,
      pendingCancelPayload: { reason: `${reason}:${Date.now()}` },
    });
  }

  private handleLlmStatus(signal: Signal): void {
    const statusPayload = this.extractPayload<LlmStatusResult>(signal?.value);
    const current = this.readBody();
    const patch = statusPayload
      ? this.buildLlmAvailabilityPatch(current, statusPayload)
      : {};
    if (Object.keys(patch).length > 0) {
      this.updateDisposition(patch);
    }
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    const current = this.readBody();
    if (!current.llmAvailable) {
      const readyResult: CingulateReadyResult = {
        llmAvailable: true,
        timestamp: Date.now(),
      };
      this.updateDisposition({
        llmAvailable: true,
        lastReady: readyResult,
      });
    }
  }

  private handleLlmResponse(signal: Signal): void {
    const response = this.extractPayload<LlmResponseResult>(signal?.value);
    const current = this.readBody();
    if (response && current.isEvaluating && current.activeEvalEvent) {
      const items = this.parseNanoFeedbackItems(
        response.text,
        current.minConfidence,
        current.activeEvalEvent,
      );
      const feedbackPatch = this.buildFeedbackOutputPatch(
        current,
        current.activeEvalEvent,
        items,
        'nano',
      );
      const nextQueuePatch = this.buildNextPendingEvalPatch(current);
      this.updateDisposition({
        isEvaluating: Boolean(nextQueuePatch.isEvaluating),
        activeEvalEvent: nextQueuePatch.activeEvalEvent ?? null,
        pendingEvalPayload: null,
        pendingInferPayload: null,
        ...nextQueuePatch,
        ...feedbackPatch,
      });
    }
  }

  private handleLlmError(signal: Signal): void {
    const err = this.extractPayload<LlmErrorDetail>(signal?.value);
    const current = this.readBody();
    if (err && current.isEvaluating && current.activeEvalEvent) {
      const fallbackItems = this.buildDeterministicFallbackItems(current.activeEvalEvent);
      const feedbackPatch = this.buildFeedbackOutputPatch(
        current,
        current.activeEvalEvent,
        fallbackItems,
        'deterministic',
      );
      const nextQueuePatch = this.buildNextPendingEvalPatch(current);
      this.updateDisposition({
        isEvaluating: Boolean(nextQueuePatch.isEvaluating),
        activeEvalEvent: nextQueuePatch.activeEvalEvent ?? null,
        pendingEvalPayload: null,
        pendingInferPayload: null,
        ...nextQueuePatch,
        ...feedbackPatch,
      });
    }
  }

  private readBody(): CingulateBody {
    return {
      ...DEFAULT_CINGULATE_BODY,
      ...(this.body ?? {}),
    };
  }

  private buildLlmAvailabilityPatch(
    current: CingulateBody,
    statusPayload: LlmStatusResult,
  ): Partial<CingulateBody> {
    const promptApiStatus = statusPayload.suitability?.promptApiStatus;
    const isUsable =
      statusPayload.status === 'ready' ||
      promptApiStatus === 'readily';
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

  private buildEvaluateDispatchPatch(
    current: CingulateBody,
    payload: CingulateEvaluatePayload,
  ): Partial<CingulateBody> | null {
    const now = Date.now();
    const isPriority = payload.event === 'brain_failed' || payload.event === 'user_preference';
    const inCooldown = now - current.lastEvaluateAt < CINGULATE_COOLDOWN_MS && !isPriority;
    let patch: Partial<CingulateBody> | null = null;
    if (!inCooldown) {
      patch = this.routeAllowedEvaluation(current, payload, isPriority, now);
    }
    return patch;
  }

  private routeIdleEvaluation(
    current: CingulateBody,
    payload: CingulateEvaluatePayload,
    now: number,
  ): Partial<CingulateBody> | null {
    let patch: Partial<CingulateBody> | null = null;
    if (current.llmAvailable) {
      patch = this.buildNanoInferPatch(current, payload, now);
    } else {
      const items = this.buildDeterministicFallbackItems(payload);
      const feedbackPatch =
        items.length > 0 ? this.buildFeedbackOutputPatch(current, payload, items, 'deterministic') : null;
      patch = feedbackPatch ? { lastEvaluateAt: now, ...feedbackPatch } : null;
    }
    return patch;
  }

  private routeAllowedEvaluation(
    current: CingulateBody,
    payload: CingulateEvaluatePayload,
    isPriority: boolean,
    now: number,
  ): Partial<CingulateBody> | null {
    const isStaleEval = Boolean(
      current.isEvaluating && now - current.lastEvaluateAt >= CINGULATE_EVAL_STALE_MS,
    );
    let patch: Partial<CingulateBody> | null = null;
    if (current.isEvaluating && !isStaleEval) {
      patch = isPriority ? { pendingEvalPayload: payload } : null;
    } else {
      patch = this.routeIdleEvaluation(current, payload, now);
    }
    return patch;
  }

  private buildNanoInferPatch(
    current: CingulateBody,
    payload: CingulateEvaluatePayload,
    now: number,
  ): Partial<CingulateBody> {
    const language = payload.language ?? current.language;
    const prompt = this.formatTrustedEvaluationPrompt(payload, language, now);
    return {
      isEvaluating: true,
      lastEvaluateAt: now,
      activeEvalEvent: payload,
      pendingInferPayload: {
        prompt,
        intent: LlmIntent.FAST,
        language,
        responseConstraint: CINGULATE_EVALUATOR_JSON_SCHEMA,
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
        ? this.buildNanoInferPatch(current, nextPayload, now)
        : { isEvaluating: false, activeEvalEvent: null };
    return patch;
  }

  private formatTrustedEvaluationPrompt(
    payload: CingulateEvaluatePayload,
    language: string,
    timestamp: number,
  ): string {
    const lines: string[] = [
      `Event: ${payload.event}`,
      `EventTimestamp: ${timestamp}`,
      `SessionLanguage: ${language}`,
    ];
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

  private buildDeterministicFallbackItems(
    payload: CingulateEvaluatePayload,
  ): MemoryFeedbackItem[] {
    const items: MemoryFeedbackItem[] = [];
    if (payload.event === 'brain_failed' && payload.errorMessage) {
      const toolLabel = payload.toolName ?? 'tool';
      const hostLabel = payload.hostname ? ` @ ${payload.hostname}` : '';
      const cleanError = payload.errorMessage.trim().slice(0, 220);
      items.push({
        action: 'CREATE_MEMORY',
        content: `[${toolLabel}${hostLabel}] Error: ${cleanError}`,
        topic: 'error',
        importance: 0.85,
        confidence: 0.85,
        tags: [toolLabel, ...(payload.hostname ? [payload.hostname] : []), 'tool-error'],
        isNorm: false,
      });
    }
    return items;
  }

  private isValidFeedbackCandidate(item: MemoryFeedbackItem, minConfidence: number): boolean {
    const confidenceOk = (item.confidence ?? 0) >= minConfidence;
    const isCreate = item.action === 'CREATE_MEMORY';
    const hasCreateFields = Boolean(item.content && item.topic);
    const hasTarget = Boolean(item.targetId);
    const structureOk = isCreate ? hasCreateFields : hasTarget;
    return confidenceOk && structureOk;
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
    event: CingulateEvaluatePayload['event'],
  ): string | undefined {
    const topicCheck = memoryDomainSchema.safeParse(rawTopic);
    let resolved: string | undefined;
    if (topicCheck.success) {
      resolved = topicCheck.data;
    }
    if (!resolved && action === 'CREATE_MEMORY') {
      resolved = CINGULATE_DEFAULT_TOPIC_BY_EVENT[event];
    }
    return resolved;
  }

  private buildNormalizedNanoCandidate(
    cleaned: Record<string, unknown>,
    event: CingulateEvaluatePayload['event'],
    activeIds: ReadonlySet<string>,
  ): Record<string, unknown> {
    const rawAction = cleaned.action;
    const rawTargetId = typeof cleaned.targetId === 'string' ? cleaned.targetId.trim() : '';
    const rawContent = typeof cleaned.content === 'string' ? cleaned.content.trim() : '';
    const hasValidTarget = Boolean(rawTargetId && activeIds.has(rawTargetId));
    const shouldCoerceCreate =
      rawAction === 'UPDATE_MEMORY' && !hasValidTarget && rawContent.length > 0;
    const action = shouldCoerceCreate ? 'CREATE_MEMORY' : rawAction;
    const resolvedTopic = this.resolveNormalizedTopic(action, cleaned.topic, event);
    const base = { ...cleaned };
    if (action === 'CREATE_MEMORY') {
      delete base.targetId;
      delete base.mergeWithId;
    }
    return {
      ...base,
      action,
      ...(rawContent ? { content: rawContent } : {}),
      ...(resolvedTopic ? { topic: resolvedTopic } : {}),
    };
  }

  private normalizeNanoItem(
    rawItem: unknown,
    event: CingulateEvaluatePayload['event'],
    activeIds: ReadonlySet<string>,
  ): MemoryFeedbackItem | null {
    const isObj = Boolean(rawItem && typeof rawItem === 'object' && !Array.isArray(rawItem));
    let result: MemoryFeedbackItem | null = null;
    if (isObj) {
      const cleaned = this.stripNullFields(rawItem as Record<string, unknown>);
      const candidate = this.buildNormalizedNanoCandidate(cleaned, event, activeIds);
      const parsed = cingulateNanoItemSchema.safeParse(candidate);
      result = parsed.success ? parsed.data : null;
    }
    return result;
  }

  private validateNanoJsonItems(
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
    const accepted: MemoryFeedbackItem[] = [];
    for (const rawItem of rawItems) {
      const normalized = this.normalizeNanoItem(rawItem, payload.event, activeIds);
      if (normalized && this.isValidFeedbackCandidate(normalized, minConfidence)) {
        accepted.push(normalized);
      }
    }
    return accepted.slice(0, CINGULATE_MAX_ITEMS_PER_EVAL);
  }

  private parseNanoFeedbackItems(
    rawText: string,
    minConfidence: number,
    fallbackPayload: CingulateEvaluatePayload,
  ): MemoryFeedbackItem[] {
    let items: MemoryFeedbackItem[] | null = null;
    try {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      items = jsonMatch
        ? this.validateNanoJsonItems(jsonMatch[0], minConfidence, fallbackPayload)
        : null;
    } catch {
      items = null;
    }
    const resolved =
      items && items.length > 0 ? items : this.buildDeterministicFallbackItems(fallbackPayload);
    return resolved;
  }

  private buildFeedbackOutputPatch(
    current: CingulateBody,
    payload: CingulateEvaluatePayload,
    items: MemoryFeedbackItem[],
    source: 'nano' | 'deterministic',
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

  @onDispositionPresent<CingulateBody['pendingInferPayload']>('pendingInferPayload')
  private onInferPresent(payload: NonNullable<CingulateBody['pendingInferPayload']>): void {
    this.pulse(LlmSignalType.INFER, payload);
  }

  @onDispositionPresent<CingulateBody['pendingCancelPayload']>('pendingCancelPayload')
  private onCancelLlmPresent(payload: NonNullable<CingulateBody['pendingCancelPayload']>): void {
    this.pulse(LlmSignalType.CANCEL, payload);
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
