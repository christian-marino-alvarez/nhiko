import { Uca, type Disposition, type Signal } from '@christian-marino-alvarez/uca-core';
import {
  ACTIONS_UCA_ID,
  DEFAULT_ACTIONS_BODY,
} from './constants.mts';
import {
  actionIntentPayloadSchema,
  actionExecutionResultSchema,
  actionsErrorSchema,
} from './schema.mts';
import {
  SignalType,
  DataType,
  type ActionsBody,
  type ActionIntentPayload,
} from './types.mts';

export abstract class BaseActionsUca extends Uca<ActionsBody> {
  public static readonly __ID__: string = ACTIONS_UCA_ID;
  public static override purpose: string =
    'Recibir las intenciones de Assistant y orquestar mediante un LLM técnico sin estado las herramientas de navigation, pageInteraction y userData';

  public static override disposition: Disposition<ActionsBody> = {
    aim: {
      description: BaseActionsUca.purpose,
      body: DEFAULT_ACTIONS_BODY,
    },
    reactTo: [
      SignalType.INTENT,
      SignalType.ABORT,
      SignalType.GET_DOM,
    ],
    inputs: [
      {
        signal: SignalType.INTENT,
        type: DataType.INTENT_PAYLOAD,
        schema: actionIntentPayloadSchema,
        handler: BaseActionsUca.prototype.handleIntent as any,
        description: 'Recibir intención emitida por Assistant para planificar y ejecutar acciones técnicas',
      },
      {
        signal: SignalType.ABORT,
        type: DataType.ABORT_PAYLOAD,
        handler: BaseActionsUca.prototype.handleAbort as any,
        description: 'Cancelar inferencia o cola de acciones activa ante barge-in',
      },
      {
        signal: SignalType.GET_DOM,
        type: DataType.GET_DOM_PAYLOAD,
        handler: BaseActionsUca.prototype.handleGetDom as any,
        description: 'Solicitar inspección y resumen del DOM activo bajo demanda',
      },
    ],
    outputs: [
      {
        signal: SignalType.CALL,
        type: DataType.CALL_PAYLOAD,
        description: 'Despachar llamada a herramienta hacia navigation, pageInteraction o userData',
      },
      {
        signal: SignalType.RESULT,
        type: DataType.RESULT_PAYLOAD,
        schema: actionExecutionResultSchema,
        description: 'Notificar resultado de consulta RAG, informe o acción ejecutada hacia Assistant',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_PAYLOAD,
        schema: actionsErrorSchema,
        description: 'Notificar error técnico en planificación o ejecución de acciones',
      },
    ],
  };

  public constructor(id: string = ACTIONS_UCA_ID) {
    super(id);
  }

  public handleIntent(_signal: Signal<ActionIntentPayload>): void {}
  public handleAbort(_signal: Signal): void {}
  public handleGetDom(_signal: Signal): void {}
}
