import type { z } from 'zod';
import type {
  interpreterStepResultSchema,
  taskInterpreterBodySchema,
  taskInterpreterEvaluatePayloadSchema,
  taskInterpreterInterpretedSchema,
  taskInterpreterNoopSchema,
  taskInterpreterParsePayloadSchema,
  taskInterpreterReadySchema,
} from './schema.mjs';

export type InterpreterStepResult = z.infer<typeof interpreterStepResultSchema>;
export type TaskInterpreterEvaluatePayload = z.infer<typeof taskInterpreterEvaluatePayloadSchema>;
export type TaskInterpreterParsePayload = z.infer<typeof taskInterpreterParsePayloadSchema>;
export type TaskInterpreterNoop = z.infer<typeof taskInterpreterNoopSchema>;
export type TaskInterpreterReady = z.infer<typeof taskInterpreterReadySchema>;
export type TaskInterpreterInterpreted = z.infer<typeof taskInterpreterInterpretedSchema>;
export type TaskInterpreterBody = z.infer<typeof taskInterpreterBodySchema>;
