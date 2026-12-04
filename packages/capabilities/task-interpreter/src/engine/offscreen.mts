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
import { parseInterpretedOutput } from '../helpers.mjs';
import {
  taskInterpreterEvaluatePayloadSchema,
  taskInterpreterParsePayloadSchema,
} from '../schema.mjs';
import type {
  InterpreterStepResult,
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
        description: 'Parse raw structured interpretation output into spokenSummary and facts',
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
      const { spokenSummary, facts } = parseInterpretedOutput(parsed.data.rawOutput);
      this.updateDisposition({
        pendingInterpreted: {
          taskId: parsed.data.taskId,
          spokenSummary,
          facts,
          timestamp: Date.now(),
        },
      });
    }
  }

  private collectInterpretationSignals(results: InterpreterStepResult[]): {
    combinedSummary: string;
    latestMedia: string;
    hasPresentable: boolean;
  } {
    const combinedSummary = results
      .map((item) => item.summary.trim())
      .filter((line) => line.length > 0)
      .join('\n');

    const lastStep = results[results.length - 1];
    const supersededByShortCircuit = Boolean(lastStep && lastStep.ok && lastStep.shortCircuit === true);
    const activeResults = supersededByShortCircuit ? [] : results;

    let latestMedia = '';
    let hasPresentable = false;
    for (const item of activeResults) {
      if (item.hasPresentableOutput === true) {
        hasPresentable = true;
      }
      if (typeof item.mediaDataUrl === 'string' && item.mediaDataUrl.trim().length > 0) {
        latestMedia = item.mediaDataUrl.trim();
        hasPresentable = true;
      }
    }

    return { combinedSummary, latestMedia, hasPresentable };
  }

  private buildReadyInterpretationPatch(
    payload: TaskInterpreterEvaluatePayload,
    combinedSummary: string,
    latestMedia: string,
    now: number,
  ): Partial<TaskInterpreterBody> {
    return {
      activeTaskId: payload.taskId,
      activeGoal: payload.goal,
      pendingReady: {
        taskId: payload.taskId,
        goal: payload.goal,
        modality: latestMedia ? 'multimodal' : 'text',
        combinedSummary,
        ...(latestMedia ? { mediaDataUrl: latestMedia } : {}),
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
    const { combinedSummary, latestMedia, hasPresentable } = this.collectInterpretationSignals(
      payload.results,
    );
    return hasPresentable
      ? this.buildReadyInterpretationPatch(payload, combinedSummary, latestMedia, now)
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
