import { z } from 'zod';
import {
  actionIntentDomainSchema,
  actionIntentPayloadSchema,
  dispatchedActionSchema,
  sessionActionSchema,
  actionExecutionResultSchema,
  actionsErrorSchema,
  actionsBodySchema,
} from './schema.mts';

export const SignalType = {
  INTENT: 'actions.intent',
  ABORT: 'actions.abort',
  GET_DOM: 'actions.get-dom',

  CALL: 'actions.call',
  RESULT: 'actions.result',
  ERROR: 'actions.error',
} as const;

export type ActionsSignalType = (typeof SignalType)[keyof typeof SignalType];

export const DataType = {
  BODY: 'actions.body',
  INTENT_PAYLOAD: 'actions.intent.payload',
  ABORT_PAYLOAD: 'actions.abort.payload',
  GET_DOM_PAYLOAD: 'actions.get-dom.payload',
  CALL_PAYLOAD: 'actions.call.payload',
  RESULT_PAYLOAD: 'actions.result.payload',
  ERROR_PAYLOAD: 'actions.error.payload',
} as const;

export type ActionsDataType = (typeof DataType)[keyof typeof DataType];

export type ActionIntentDomain = z.infer<typeof actionIntentDomainSchema>;
export type ActionIntentPayload = z.infer<typeof actionIntentPayloadSchema>;
export type DispatchedAction = z.infer<typeof dispatchedActionSchema>;
export type SessionAction = z.infer<typeof sessionActionSchema>;
export type ActionExecutionResult = z.infer<typeof actionExecutionResultSchema>;
export type ActionsError = z.infer<typeof actionsErrorSchema>;
export type ActionsBody = z.infer<typeof actionsBodySchema>;
