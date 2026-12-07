import {
  Capability,
  type Disposition,
  type Signal,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import {
  DEFAULT_TASK_INTERPRETER_BODY,
  DataType,
  OFFSCREEN_TASK_INTERPRETER_CAPABILITY_ID,
  SignalType,
} from '../constants.mjs';
import {
  interpreterVisualElementSchema,
  taskInterpreterEvaluatePayloadSchema,
  taskInterpreterParsePayloadSchema,
} from '../schema.mjs';
import type {
  InterpreterStepResult,
  InterpreterVisualElement,
  TaskInterpreterBody,
  TaskInterpreterEvaluatePayload,
  TaskInterpreterInterpreted,
  TaskInterpreterNoop,
  TaskInterpreterReady,
} from '../types.mjs';

export class OffscreenTaskInterpreter extends Capability<TaskInterpreterBody> {
  public static readonly __ID__: string = OFFSCREEN_TASK_INTERPRETER_CAPABILITY_ID;

  public static override disposition: Disposition<TaskInterpreterBody> = {
    aim: {
      description:
        'Deterministic, domain-agnostic task result aggregator and interpretation payload builder',
      body: {
        ...DEFAULT_TASK_INTERPRETER_BODY,
      },
    },
    reactTo: [SignalType.EVALUATE, SignalType.PARSE],
    inputs: [
      {
        signal: SignalType.EVALUATE,
        type: DataType.EVALUATE_PAYLOAD,
        description: 'Determine whether collected task step results require synthesis and assemble payload',
        handler: OffscreenTaskInterpreter.prototype.handleEvaluate,
      },
      {
        signal: SignalType.PARSE,
        type: DataType.PARSE_PAYLOAD,
        description: 'Parse raw structured interpretation output into factual analysis',
        handler: OffscreenTaskInterpreter.prototype.handleParse,
      },
    ],
    outputs: [
      {
        signal: SignalType.NOOP,
        type: DataType.NOOP_PAYLOAD,
        description: 'Emit when task steps already resolved without needing post-execution synthesis',
      },
      {
        signal: SignalType.READY,
        type: DataType.READY_PAYLOAD,
        description: 'Emit consolidated text/multimodal synthesis payload when results need interpretation',
      },
      {
        signal: SignalType.INTERPRETED,
        type: DataType.INTERPRETED_PAYLOAD,
        description: 'Emit parsed interpretation response',
      },
    ],
  };

  public constructor(id: string = OffscreenTaskInterpreter.__ID__) {
    super(id);
  }

  private handleEvaluate(signal: Signal): void {
    const parsed = taskInterpreterEvaluatePayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const patch = this.resolveEvaluatePatch(parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleParse(signal: Signal): void {
    const parsed = taskInterpreterParsePayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const output = this.parseInterpretedOutput(parsed.data.rawOutput);
      this.updateDisposition({
        pendingInterpreted: {
          taskId: parsed.data.taskId,
          facts: output.facts,
          elements: output.elements,
          needsFullText: output.needsFullText,
          timestamp: Date.now(),
        },
      });
    }
  }

  private tryParseJsonObject(rawOutput: string): Record<string, unknown> | null {
    let parsed: unknown = null;
    if (rawOutput) {
      try {
        parsed = JSON.parse(rawOutput);
      } catch {
        parsed = null;
      }
    }
    const start = parsed === null ? rawOutput.indexOf('{') : -1;
    const end = parsed === null ? rawOutput.lastIndexOf('}') : -1;
    if (parsed === null && start >= 0 && end > start) {
      try {
        const jsonSlice = rawOutput.slice(start, end + 1);
        parsed = JSON.parse(jsonSlice);
      } catch {
        parsed = null;
      }
    }
    const isPlainObject = Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed));
    return isPlainObject ? (parsed as Record<string, unknown>) : null;
  }

  private parseInterpretedOutput(rawOutput: string): {
    facts: string;
    elements: InterpreterVisualElement[];
    needsFullText: boolean;
  } {
    const trimmed = rawOutput.trim();
    const obj = this.tryParseJsonObject(trimmed);
    const rawFacts = typeof obj?.facts === 'string' ? obj.facts.trim() : '';
    const rawElements = Array.isArray(obj?.elements) ? obj.elements : [];
    const elements: InterpreterVisualElement[] = [];
    for (const item of rawElements) {
      const valid = interpreterVisualElementSchema.safeParse(item);
      if (valid.success && elements.length < 24) {
        elements.push(valid.data);
      }
    }
    const facts = rawFacts || trimmed.slice(0, 1500);
    const needsFullText = obj?.needsFullText === true;
    return { facts, elements, needsFullText };
  }

  private collectInterpretationSignals(results: InterpreterStepResult[]): {
    combinedSummary: string;
    hasPresentable: boolean;
  } {
    const combinedSummary = results
      .map((item) => item.summary.trim())
      .filter((line) => line.length > 0)
      .join('\n');

    let hasPresentable = false;
    for (const item of results) {
      if (item.hasPresentableOutput === true) {
        hasPresentable = true;
      }
    }

    return { combinedSummary, hasPresentable };
  }

  private buildReadyInterpretationPatch(
    payload: TaskInterpreterEvaluatePayload,
    combinedSummary: string,
    now: number,
  ): Partial<TaskInterpreterBody> {
    return {
      activeTaskId: payload.taskId,
      activeGoal: payload.goal,
      pendingReady: {
        taskId: payload.taskId,
        goal: payload.goal,
        modality: 'text',
        combinedSummary,
        results: payload.results,
        timestamp: now,
      },
    };
  }

  private buildNoopInterpretationPatch(
    payload: TaskInterpreterEvaluatePayload,
    combinedSummary: string,
    now: number,
  ): Partial<TaskInterpreterBody> {
    return {
      activeTaskId: payload.taskId,
      activeGoal: payload.goal,
      pendingNoop: {
        taskId: payload.taskId,
        goal: payload.goal,
        combinedSummary,
        timestamp: now,
      },
    };
  }

  private resolveEvaluatePatch(
    payload: TaskInterpreterEvaluatePayload,
  ): Partial<TaskInterpreterBody> {
    const now = Date.now();
    const { combinedSummary, hasPresentable } = this.collectInterpretationSignals(payload.results);
    return hasPresentable
      ? this.buildReadyInterpretationPatch(payload, combinedSummary, now)
      : this.buildNoopInterpretationPatch(payload, combinedSummary, now);
  }

  @onDispositionPresent<TaskInterpreterNoop>('pendingNoop')
  private onPendingNoopPresent(payload: TaskInterpreterNoop): void {
    this.pulse(SignalType.NOOP, payload);
  }

  @onDispositionPresent<TaskInterpreterReady>('pendingReady')
  private onPendingReadyPresent(payload: TaskInterpreterReady): void {
    this.pulse(SignalType.READY, payload);
  }

  @onDispositionPresent<TaskInterpreterInterpreted>('pendingInterpreted')
  private onPendingInterpretedPresent(payload: TaskInterpreterInterpreted): void {
    this.pulse(SignalType.INTERPRETED, payload);
  }
}

export default OffscreenTaskInterpreter;
