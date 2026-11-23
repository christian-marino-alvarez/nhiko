import {
  Uca,
  onDispositionChanged,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  LlmIntent,
  SignalType as LlmSignalType,
  DataType as LlmDataType,
} from '@nhiko/uca-llm/constants';
import {
  DISPATCHER_DIRECTIVE_PREFIX,
  DISPATCHER_PROMPT_CONTEXT_PREFIX,
  DISPATCHER_PROMPT_OUTPUT_RULE,
  DISPATCHER_REPORT_MISSING_FILTERS_TOOL,
  DISPATCHER_SYSTEM_INSTRUCTION,
  DISPATCHER_WEBMCP_TOOLS_PREFIX,
  DataType,
  SignalType,
} from '../constants.mts';
import {
  buildDynamicDispatcherToolJsonSchema,
  dispatcherDecisionSchema,
  dispatcherDispatchPayloadSchema,
  formatDispatcherToolsForPrompt,
} from '../schema.mts';
import type {
  DispatcherBody,
  DispatcherDispatchPayload,
  DispatcherToolDescriptor,
  PendingDispatcherInference,
} from '../types.mts';

declare const __NHIKO_FIREBASE_ENABLED__: boolean | undefined;

function isFirebaseDispatcherEnabled(): boolean {
  return typeof __NHIKO_FIREBASE_ENABLED__ !== 'undefined' && Boolean(__NHIKO_FIREBASE_ENABLED__);
}

export class OffscreenDispatcherUca extends Uca<DispatcherBody> {
  static readonly __ID__ = 'offscreen-dispatcher';

  static override disposition = {
    aim: {
      name: 'Domain-agnostic stateless WebMCP tool dispatcher',
      description:
        'Stateless technical UCA innervated by OffscreenAssistantUca that delegates tool selection to an isolated OffscreenLlmUca session (isolatedBridge: true, useFreshClone: true) over caller-supplied WebMCP tool descriptors.',
      body: {
        hasLlmSession: false,
        isCreatingSession: false,
        sessionLanguage: 'es',
        sessionCreationId: 0,
        inferenceRequestId: 0,
        pendingInference: null,
        dispatchedEventId: 0,
        lastDispatched: null,
        errorEventId: 0,
        lastError: null,
        currentGoal: null,
      },
    },
    reactTo: [
      SignalType.DISPATCH,
      LlmSignalType.SESSION_CREATED,
      LlmSignalType.RESPONSE,
      LlmSignalType.ERROR,
    ],
    inputs: [
      {
        signal: SignalType.DISPATCH,
        type: DataType.DISPATCH_PAYLOAD,
        schema: dispatcherDispatchPayloadSchema,
        description: 'Select and route one WebMCP tool from the active descriptor catalog',
        handler: OffscreenDispatcherUca.prototype.handleDispatch,
      },
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Confirm isolated stateless LLM session readiness',
        handler: OffscreenDispatcherUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: LlmSignalType.RESPONSE,
        type: LlmDataType.RESPONSE_RESULT,
        description: 'Receive JSON decision { tool, args } from OffscreenLlmUca',
        handler: OffscreenDispatcherUca.prototype.handleLlmResponse,
      },
      {
        signal: LlmSignalType.ERROR,
        type: LlmDataType.ERROR_RESULT,
        description: 'Capture inference errors from OffscreenLlmUca',
        handler: OffscreenDispatcherUca.prototype.handleLlmError,
      },
    ],
    outputs: [
      {
        signal: SignalType.DISPATCHED,
        type: DataType.DISPATCHED_RESULT,
        description: 'Emit resolved WebMCP tool call and targetEvent back to caller',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        description: 'Emit validation or tool-selection error',
      },
      {
        signal: LlmSignalType.CREATE_SESSION,
        type: LlmDataType.CREATE_SESSION_PAYLOAD,
        description: 'Create isolated LLM session (isolatedBridge: true)',
      },
      {
        signal: LlmSignalType.INFER,
        type: LlmDataType.INFER_PAYLOAD,
        description: 'Execute stateless tool-selection inference (useFreshClone: true)',
      },
    ],
  };

  override catalog() {
    return [
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
    ];
  }

  constructor(id: string = OffscreenDispatcherUca.__ID__) {
    super(id);
  }

  protected override onReady(): void {
    super.onReady?.();
    if (isFirebaseDispatcherEnabled()) {
      this.updateDisposition({
        hasLlmSession: true,
        isCreatingSession: false,
      });
    } else {
      this.updateDisposition({
        isCreatingSession: true,
        sessionCreationId: (this.body?.sessionCreationId ?? 0) + 1,
      });
    }
  }

  private buildDispatchPrompt(payload: DispatcherDispatchPayload): string {
    const sections: string[] = [];
    if (payload.instruction?.trim()) {
      sections.push(`${DISPATCHER_DIRECTIVE_PREFIX}\n${payload.instruction.trim()}`);
    }
    sections.push(
      `${DISPATCHER_WEBMCP_TOOLS_PREFIX}\n${formatDispatcherToolsForPrompt(payload.tools)}`,
    );
    const contextSnapshot = {
      userText: payload.userText,
      ...(payload.goal ? { goal: payload.goal } : {}),
      ...(payload.workflowState ? { workflowState: payload.workflowState } : {}),
      ...(payload.context ?? {}),
    };
    sections.push(`${DISPATCHER_PROMPT_CONTEXT_PREFIX}\n${JSON.stringify(contextSnapshot)}`);
    sections.push(DISPATCHER_PROMPT_OUTPUT_RULE);
    return sections.join('\n\n');
  }

  private extractFilterLabels(rawFilters: unknown): string[] | undefined {
    let labels: string[] | undefined;
    if (Array.isArray(rawFilters) && rawFilters.length > 0) {
      const parsed = rawFilters
        .map((item) => {
          let label = '';
          if (typeof item === 'string') {
            label = item.trim();
          } else if (item && typeof item === 'object') {
            const rec = item as { label?: unknown; name?: unknown };
            label = String(rec.label ?? rec.name ?? '').trim();
          }
          return label;
        })
        .filter(Boolean);
      if (parsed.length > 0) {
        labels = Array.from(new Set(parsed));
      }
    }
    return labels;
  }

  private handleDispatch(signal: Signal): void {
    const parsed = dispatcherDispatchPayloadSchema.safeParse(this.extractPayload(signal?.value));
    if (!parsed.success) {
      this.updateDisposition({
        lastError: { operation: SignalType.DISPATCH, message: parsed.error.message },
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    } else {
      const data = parsed.data;
      const availableFilters = this.extractFilterLabels(data.context?.filters);
      const nextInference: PendingDispatcherInference = {
        requestId: data.requestId,
        language: data.language,
        workflowState: data.workflowState,
        prompt: this.buildDispatchPrompt(data),
        responseConstraint: buildDynamicDispatcherToolJsonSchema(data.tools, data.workflowState),
        tools: data.tools,
        ...(availableFilters ? { availableFilters } : {}),
      };
      const needsSession = !this.body?.hasLlmSession && !this.body?.isCreatingSession;
      console.log(
        `[OffscreenDispatcher] 🎯 dispatcher.dispatch (${data.workflowState ?? 'generic'}, tools=${data.tools.length})`,
      );
      this.updateDisposition({
        ...(data.language ? { sessionLanguage: data.language } : {}),
        currentGoal: data.goal ?? data.userText ?? this.body?.currentGoal ?? null,
        pendingInference: nextInference,
        ...(needsSession
          ? {
              isCreatingSession: true,
              sessionCreationId: (this.body?.sessionCreationId ?? 0) + 1,
            }
          : {
              inferenceRequestId: (this.body?.inferenceRequestId ?? 0) + 1,
            }),
      });
    }
  }

  private handleLlmSessionCreated(_signal: Signal): void {
    const hasPending = Boolean(this.body?.pendingInference);
    console.log('[OffscreenDispatcher] ✅ Stateless LLM session ready.');
    this.updateDisposition({
      hasLlmSession: true,
      isCreatingSession: false,
      ...(hasPending ? { inferenceRequestId: (this.body?.inferenceRequestId ?? 0) + 1 } : {}),
    });
  }

  private pruneToolArgs(
    args: Record<string, unknown>,
    selectedTool: DispatcherToolDescriptor,
  ): Record<string, unknown> {
    const allowedKeys = new Set(Object.keys(selectedTool.inputSchema?.properties ?? {}));
    const filtered: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(args)) {
      if (allowedKeys.has(key) && value !== undefined) {
        filtered[key] = value;
      }
    }
    return filtered;
  }

  private handleLlmResponse(signal: Signal): void {
    const payload = this.extractPayload<{ text?: string }>(signal?.value);
    const rawText = (payload?.text ?? '').trim();
    const pendingInference = this.body?.pendingInference;

    if (rawText && pendingInference) {
      let parsedDecision: {
        tool: string;
        args: Record<string, unknown>;
        missingFilters?: string[];
      } | null = null;
      try {
        const jsonObj = JSON.parse(rawText);
        const validated = dispatcherDecisionSchema.safeParse(jsonObj);
        if (validated.success) {
          parsedDecision = validated.data;
        }
      } catch {
        parsedDecision = null;
      }

      const missingFilters = (parsedDecision?.missingFilters ?? [])
        .map((item) => item.trim())
        .filter(Boolean);
      const isMissingFiltersReport =
        parsedDecision?.tool === DISPATCHER_REPORT_MISSING_FILTERS_TOOL;
      const selectedTool =
        parsedDecision && !isMissingFiltersReport
          ? pendingInference.tools.find((tool) => tool.name === parsedDecision.tool)
          : undefined;

      if (parsedDecision && (selectedTool || isMissingFiltersReport)) {
        const prunedArgs = selectedTool ? this.pruneToolArgs(parsedDecision.args, selectedTool) : {};
        const targetEvent = selectedTool
          ? selectedTool.targetEvent
          : 'turn-coordinator.unsupported';
        const toolName = selectedTool ? selectedTool.name : DISPATCHER_REPORT_MISSING_FILTERS_TOOL;
        const callId = `dispatch_${Date.now()}`;
        console.log(
          `[OffscreenDispatcher] ⚡ Decision (${pendingInference.workflowState ?? 'dispatch'}) -> ${targetEvent}:`,
          toolName,
          prunedArgs,
          ...(missingFilters.length > 0 ? [`missingFilters=${JSON.stringify(missingFilters)}`] : []),
        );
        this.updateDisposition({
          pendingInference: null,
          lastDispatched: {
            ...(pendingInference.requestId ? { requestId: pendingInference.requestId } : {}),
            ...(pendingInference.workflowState
              ? { workflowState: pendingInference.workflowState }
              : {}),
            targetEvent,
            name: toolName,
            tool: toolName,
            args: prunedArgs,
            arguments: prunedArgs,
            supported: Boolean(selectedTool),
            ...(missingFilters.length > 0 ? { missingFilters } : {}),
            ...(pendingInference.availableFilters
              ? { availableFilters: pendingInference.availableFilters }
              : {}),
            callId,
            timestamp: Date.now(),
          },
          dispatchedEventId: (this.body?.dispatchedEventId ?? 0) + 1,
        });
      } else {
        this.updateDisposition({
          pendingInference: null,
          lastError: {
            operation: SignalType.DISPATCH,
            message: `Invalid or unauthorized tool decision: ${rawText}`,
          },
          errorEventId: (this.body?.errorEventId ?? 0) + 1,
        });
      }
    }
  }

  private handleLlmError(signal: Signal): void {
    const payload = this.extractPayload<{ message?: string }>(signal?.value);
    const message = payload?.message ?? 'Dispatcher LLM inference error';
    console.warn('[OffscreenDispatcher] ⚠️ LLM error:', message);
    this.updateDisposition({
      isCreatingSession: false,
      pendingInference: null,
      lastError: { operation: 'dispatcher.llm', message },
      errorEventId: (this.body?.errorEventId ?? 0) + 1,
    });
  }

  @onDispositionChanged<number>('sessionCreationId')
  private onSessionCreationIdChanged(creationId?: number): void {
    if (creationId) {
      this.pulse(LlmSignalType.CREATE_SESSION, {
        language: this.body?.sessionLanguage ?? 'es',
        systemInstruction: DISPATCHER_SYSTEM_INSTRUCTION,
        isolatedBridge: true,
      });
    }
  }

  @onDispositionChanged<number>('inferenceRequestId')
  private onInferenceRequestIdChanged(requestId?: number): void {
    const pending = this.body?.pendingInference;
    if (requestId && pending && this.body?.hasLlmSession) {
      const tools = pending.tools.map(({ name, description, inputSchema }) => ({
        name,
        description,
        inputSchema,
      }));
      this.pulse(LlmSignalType.INFER, {
        prompt: pending.prompt,
        intent: LlmIntent.TOOLING,
        systemInstruction: DISPATCHER_SYSTEM_INSTRUCTION,
        tools,
        temperature: 0,
        topK: 1,
        useFreshClone: true,
        omitResponseConstraintInput: true,
        responseConstraint: pending.responseConstraint,
      });
    }
  }

  @onDispositionChanged<number>('dispatchedEventId')
  private onDispatchedEventIdChanged(eventId?: number): void {
    const dispatched = this.body?.lastDispatched;
    if (eventId && dispatched) {
      this.pulse(SignalType.DISPATCHED, dispatched);
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(eventId?: number): void {
    const err = this.body?.lastError;
    if (eventId && err) {
      this.pulse(SignalType.ERROR, err);
    }
  }
}
