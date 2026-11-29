import type { z } from 'zod';
import type {
  errorPayloadSchema,
  removedResultSchema,
  removePayloadSchema,
  renderedResultSchema,
  renderPayloadSchema,
  stepDefinitionSchema,
  stepperBodySchema,
  stepStateSchema,
  updatedResultSchema,
  updatePayloadSchema,
} from './schema.mts';

export type StepState = z.infer<typeof stepStateSchema>;
export type StepDefinition = z.infer<typeof stepDefinitionSchema>;
export type StepperBody = z.infer<typeof stepperBodySchema>;
export type RenderPayload = z.infer<typeof renderPayloadSchema>;
export type UpdatePayload = z.infer<typeof updatePayloadSchema>;
export type RemovePayload = z.infer<typeof removePayloadSchema>;
export type RenderedResult = z.infer<typeof renderedResultSchema>;
export type UpdatedResult = z.infer<typeof updatedResultSchema>;
export type RemovedResult = z.infer<typeof removedResultSchema>;
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
