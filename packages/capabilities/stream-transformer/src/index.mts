import {
  Capability,
  type Disposition,
  type Signal,
} from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  VALIDATION_ERROR_MESSAGE,
} from './constants.mts';
import { createParser } from './parser.mts';
import {
  closeSession,
  createSession,
  expirePending,
  rejectPending,
  settlePending,
} from './resource.mts';
import {
  cancelPayloadSchema,
  chunkResultSchema,
  completeResultSchema,
  errorResultSchema,
  recoveryRequestSchema,
  repairPayloadSchema,
  transformPayloadSchema,
  transformResultSchema,
} from './schema.mts';
import { createPipeline } from './stream.mts';
import {
  DataType,
  Mode,
  SignalType,
  type Body,
  type CancelPayload,
  type Pending,
  type RepairPayload,
  type RequestFields,
  type Resolution,
  type Response,
  type Session,
  type TransformPayload,
} from './types.mts';

export class StreamTransformer extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: StreamTransformer.AIM,
      body: {},
    },
    reactTo: [
      SignalType.TRANSFORM,
      SignalType.REPAIR,
      SignalType.CANCEL,
    ],
    inputs: [
      {
        signal: SignalType.TRANSFORM,
        type: DataType.TRANSFORM_PAYLOAD,
        schema: transformPayloadSchema,
        description:
          'Transformar un ReadableStream<string> JSON en objetos validados progresivamente chunk a chunk según el schema definido por la UCA que la inerva',
        handler: StreamTransformer.prototype.handleTransformSignal,
      },
      {
        signal: SignalType.REPAIR,
        type: DataType.RESPONSE,
        schema: repairPayloadSchema,
        description:
          'Aplicar un stream de reparación a una entrada pendiente de validación',
        handler: StreamTransformer.prototype.handleRepairSignal,
      },
      {
        signal: SignalType.CANCEL,
        type: DataType.CANCELLATION,
        schema: cancelPayloadSchema,
        description: 'Cancelar la sesión activa de transformación de stream',
        handler: StreamTransformer.prototype.handleCancelSignal,
      },
    ],
    outputs: [
      {
        signal: SignalType.TRANSFORMED,
        type: DataType.TRANSFORM_RESULT,
        schema: transformResultSchema,
        description:
          'ReadableStream de chunks ya formateados y validados según el schema de la UCA',
      },
      {
        signal: SignalType.CHUNK,
        type: DataType.CHUNK_RESULT,
        schema: chunkResultSchema,
        description: 'Chunk individual validado emitido durante la transformación',
      },
      {
        signal: SignalType.COMPLETE,
        type: DataType.COMPLETE_RESULT,
        schema: completeResultSchema,
        description: 'Resultado completo al finalizar el stream transformado',
      },
      {
        signal: SignalType.RECOVER,
        type: DataType.RECOVERY_REQUEST,
        schema: recoveryRequestSchema,
        description:
          'Solicitud de autorreparación cuando un fragmento falla la validación del schema',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.UNKNOWN,
        schema: errorResultSchema,
        description: 'Error emitido durante el parseo o validación del stream',
      },
    ],
  };

  private readonly sessions = new Map<string, Session>();
  private readonly pending = new Map<string, Pending>();

  public constructor(id: string = __ID__) {
    super(id);
  }

  public override denervate(): void {
    this.sessions.forEach(({ controller, release }) => {
      controller.abort();
      release();
    });
    this.sessions.clear();
    super.denervate();
  }

  protected override resolveTargetId(_property: string): string | undefined {
    const { id } = this;
    const boundary = id.lastIndexOf(':');
    return boundary < 0 ? undefined : id.slice(0, boundary);
  }

  private handleTransformSignal(signal: Signal): void {
    const { value } = signal;
    const payload = this.extractPayload<TransformPayload>(value);
    if (payload) {
      this.handleTransform(payload);
    }
  }

  private async handleRepairSignal(signal: Signal): Promise<void> {
    const { value } = signal;
    const payload = this.extractPayload<RepairPayload>(value);
    if (payload) {
      await this.handleRepair(payload);
    }
  }

  private handleCancelSignal(signal: Signal): void {
    const { value } = signal;
    const payload = this.extractPayload<CancelPayload>(value);
    if (payload) {
      this.handleCancel(payload);
    }
  }

  private handleTransform(payload: TransformPayload): void {
    const {
      streamId,
      stream: repairStream,
    } = payload;
    if (streamId && this.pending.has(streamId)) {
      void this.handleRepair({
        requestId: streamId,
        stream: repairStream,
      });
    } else {
      this.processTransformPipeline(payload);
    }
  }

  private processTransformPipeline(payload: TransformPayload): void {
    const {
      schema: defaultSchema,
    } = this.body ?? {};
    const {
      schema = defaultSchema,
    } = payload;
    const session = createSession(payload, (sid, error) =>
      this.cancelSession(sid, error),
    );
    const { sessionId: activeSessionId } = session;
    this.sessions.set(activeSessionId, session);
    const stream = createPipeline(
      { ...payload, schema },
      session,
      (fields, resolution) => this.request(fields, resolution),
      (error) => this.finishSession(activeSessionId, error),
    );
    this.pulseTransformed(payload, activeSessionId, stream);
  }

  private pulseTransformed(
    payload: TransformPayload,
    activeSessionId: string,
    stream: unknown,
  ): void {
    const {
      sessionId,
      correlationId,
      streamId,
      context,
    } = payload;
    this.pulse(SignalType.TRANSFORMED, {
      sessionId: sessionId ?? activeSessionId,
      correlationId,
      streamId,
      context,
      stream,
    });
  }

  private async handleRepair(payload: RepairPayload): Promise<void> {
    const { requestId, stream, error } = payload;
    const pending = this.pending.get(requestId);
    if (pending) {
      if (error !== undefined || !stream) {
        settlePending(this.pending, requestId, {
          accepted: false,
          error:
            error ?? new Error('The repair response did not include a stream'),
        });
      } else {
        try {
          const value = await this.readRepairStream(stream, pending);
          settlePending(this.pending, requestId, { accepted: false, value });
        } catch (repairError) {
          settlePending(this.pending, requestId, {
            accepted: false,
            error: repairError,
          });
        }
      }
    }
  }

  private handleCancel(payload: CancelPayload): void {
    const { correlationId, streamId } = payload;
    this.sessions.forEach(
      ({
        correlationId: activeCorrelation,
        streamId: activeStream,
        controller,
      }) => {
        if (
          (!correlationId || correlationId === activeCorrelation) &&
          (!streamId || streamId === activeStream)
        ) {
          controller.abort();
        }
      },
    );
  }

  private request(
    fields: RequestFields,
    resolution: Resolution,
  ): Promise<Response> {
    const {
      sessionId,
      correlationId,
      streamId,
      context,
      timeoutMs,
      signal,
      acceptedKeys,
      mode,
      maxBufferSize,
    } = resolution;
    const { error } = fields;
    const { issues } = (error ?? {}) as { issues?: unknown };
    signal.throwIfAborted();
    const requestId = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => expirePending(this.pending, requestId),
        timeoutMs,
      );
      this.pending.set(requestId, {
        sessionId,
        resolve,
        reject,
        timer,
        mode,
        maxBufferSize,
      });
      this.pulse(SignalType.RECOVER, {
        message: VALIDATION_ERROR_MESSAGE,
        requestId,
        correlationId,
        streamId,
        context,
        acceptedKeys: [...acceptedKeys],
        issues,
        ...fields,
      });
    });
  }

  private async readRepairStream(
    stream: ReadableStream<string>,
    pending: Pending,
  ): Promise<Record<string, unknown>> {
    const { mode = Mode.ENTRIES, maxBufferSize } = pending;
    const reader = stream
      .pipeThrough(createParser(mode, maxBufferSize))
      .getReader();
    const first = await reader.read();
    if (first.done || !first.value) {
      reader.releaseLock();
      throw new Error('The repair stream did not return a corrected value');
    }
    const second = await reader.read();
    reader.releaseLock();
    if (!second.done) {
      throw new Error(
        'The repair stream returned more than one corrected value',
      );
    }
    return first.value;
  }

  private finishSession(sessionId: string, error?: unknown): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      this.sessions.delete(sessionId);
      closeSession(session, error, (result) =>
        this.pulse(SignalType.ERROR, result),
      );
    }
  }

  private cancelSession(sessionId: string, error: unknown): void {
    rejectPending(this.pending, sessionId, error);
    const { release } = this.sessions.get(sessionId) ?? {};
    release?.();
    this.sessions.delete(sessionId);
  }
}

