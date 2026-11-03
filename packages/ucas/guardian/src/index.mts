import { Prompt } from '@nhiko/capability-prompt';
import {
  inferPayloadSchema,
  inferResultSchema,
} from '@nhiko/capability-prompt/schema';
import {
  DataType as PromptDataType,
  SignalType as PromptSignalType,
  type InferResult,
} from '@nhiko/capability-prompt/types';
import {
  Uca,
  type CapabilityConstructor,
  type Cooky,
  type Disposition,
  type Signal,
} from '@extensio/uca/core';
import {
  __ID__,
  DEFAULT_AIM_DESCRIPTION,
  DEFAULT_CONTEXT,
  DEFAULT_IMAGINATION,
  DEFAULT_PURPOSE,
  GUARDIAN_LIMITS,
  PROMPT_CAPABILITY_ID,
} from './constants.mts';
import {
  auditDispositionPayloadSchema,
  auditResultSchema,
  errorReportPayloadSchema,
  errorResolutionSchema,
  optimizedPayloadSchema,
  recoveredPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type AuditDispositionPayload,
  type AuditResult,
  type Body,
  type ErrorReportPayload,
  type ErrorResolution,
} from './types.mts';

export class GuardianUca extends Uca<Body> {
  public static readonly __ID__: string = __ID__;
  public static override purpose: string = DEFAULT_PURPOSE;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: DEFAULT_AIM_DESCRIPTION,
      body: {
        context: DEFAULT_CONTEXT,
        imagination: DEFAULT_IMAGINATION,
      },
    },
    reactTo: GuardianUca.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.AUDIT_DISPOSITION,
        type: DataType.AUDIT_DISPOSITION_PAYLOAD,
        schema: auditDispositionPayloadSchema,
        description: 'Medir y evaluar una disposición activa para optimizarla si es posible',
        handler: GuardianUca.prototype.handleAuditDisposition,
      },
      {
        signal: SignalType.HANDLE_ERROR,
        type: DataType.ERROR_REPORT_PAYLOAD,
        schema: errorReportPayloadSchema,
        description: 'Diagnosticar un error del sistema y generar un estado de recuperación',
        handler: GuardianUca.prototype.handleErrorReport,
      },
      {
        signal: PromptSignalType.INFERRED,
        type: PromptDataType.INFER_RESULT,
        schema: inferResultSchema,
        description: 'Recibir la evaluación del Guardián desde la Prompt API',
        handler: GuardianUca.prototype.handlePromptInferred,
      },
    ],
    outputs: [
      {
        signal: PromptSignalType.INFER,
        type: PromptDataType.INFER_PAYLOAD,
        schema: inferPayloadSchema,
        description: 'Solicitar auditoría de disposición o diagnóstico de error a la Prompt API',
      },
      {
        signal: SignalType.OPTIMIZED,
        type: DataType.OPTIMIZED_PAYLOAD,
        schema: optimizedPayloadSchema,
        description: 'Emitir el resultado de la medición y optimización de una disposición',
      },
      {
        signal: SignalType.RECOVERED,
        type: DataType.RECOVERED_PAYLOAD,
        schema: recoveredPayloadSchema,
        description: 'Emitir el diagnóstico y estado de recuperación ante un error',
      },
    ],
  };

  private lastAuditedHash?: string;

  private static isOffscreenContext(): boolean {
    return (
      typeof document !== 'undefined' &&
      Boolean(globalThis.location?.pathname?.endsWith('/engine/offscreen.html'))
    );
  }

  private static resolveReactTo(): string[] {
    if (!GuardianUca.isOffscreenContext()) {
      return [];
    }
    const promptReactTo = GuardianUca.reactToPrompt();
    if (promptReactTo.length === 0) {
      return [];
    }
    return [
      SignalType.AUDIT_DISPOSITION,
      SignalType.HANDLE_ERROR,
      ...promptReactTo,
    ];
  }

  private static reactToPrompt(): string[] {
    const {
      reactTo = [],
    } = Prompt.disposition;
    if (reactTo.length === 0) {
      return [];
    }
    return [
      ...reactTo,
      PromptSignalType.INFERRED,
      PromptSignalType.ERROR,
    ];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    const prompt = this.catalogPrompt();
    return [
      prompt,
    ];
  }

  private catalogPrompt(): Cooky[number] {
    const disposition = this.createDisposition(
      Prompt.disposition,
      Prompt.AIM,
      PROMPT_CAPABILITY_ID,
      {
        imagination: DEFAULT_IMAGINATION,
      },
    );
    return [
      Prompt as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private handleAuditDisposition(signal: Signal): void {
    const {
      value,
    } = signal;
    const rawPayload = this.extractPayload<AuditDispositionPayload>(value);
    const parsed = auditDispositionPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return;
    }
    const payload = parsed.data;
    const serialized = JSON.stringify(payload.disposition);
    if (this.lastAuditedHash === serialized) {
      return;
    }
    this.lastAuditedHash = serialized;

    this.pulse(PromptSignalType.INFER, {
      id: `audit:${payload.targetId}`,
      purpose: GuardianUca.purpose,
      intention: DEFAULT_AIM_DESCRIPTION,
      limits: [...GUARDIAN_LIMITS],
      imagination: DEFAULT_IMAGINATION,
      context: {
        mode: 'audit-disposition',
        targetId: payload.targetId,
        disposition: payload.disposition,
      },
      outputSchema: auditResultSchema,
    });
  }

  private handleErrorReport(signal: Signal): void {
    const {
      value,
    } = signal;
    const rawPayload = this.extractPayload<ErrorReportPayload>(value);
    const parsed = errorReportPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return;
    }
    const payload = parsed.data;
    console.info(
      `[Nhiko:GuardianUca] Diagnosticando error reportado por "${payload.source}": ${payload.error}`,
    );
    this.pulse(PromptSignalType.INFER, {
      id: `error:${payload.source}`,
      purpose: GuardianUca.purpose,
      intention: DEFAULT_AIM_DESCRIPTION,
      limits: [...GUARDIAN_LIMITS],
      imagination: DEFAULT_IMAGINATION,
      context: {
        mode: 'handle-error',
        source: payload.source,
        error: payload.error,
        ...(payload.context && { details: payload.context }),
      },
      outputSchema: errorResolutionSchema,
    });
  }

  private handlePromptInferred(signal: Signal): void {
    const {
      value,
    } = signal;
    const result = this.extractPayload<InferResult>(value);
    if (!result?.data) {
      return;
    }
    const mode = result.context?.mode;
    if (mode === 'audit-disposition') {
      const parsed = auditResultSchema.safeParse(result.data);
      if (parsed.success && parsed.data.shouldOptimize) {
        const audit: AuditResult = parsed.data;
        this.pulse(SignalType.OPTIMIZED, {
          targetId: String(result.context?.targetId ?? ''),
          score: audit.score,
          diagnosis: audit.diagnosis,
          optimizedStatus: audit.optimizedStatus,
        });
      }
      return;
    }
    if (mode === 'handle-error') {
      const parsed = errorResolutionSchema.safeParse(result.data);
      if (parsed.success) {
        const resolution: ErrorResolution = parsed.data;
        this.pulse(SignalType.RECOVERED, {
          source: String(result.context?.source ?? ''),
          severity: resolution.severity,
          diagnosis: resolution.diagnosis,
          recoveryStatus: resolution.recoveryStatus,
        });
      }
    }
  }
}
