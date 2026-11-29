import type { z } from 'zod';
import type {
  changePayloadSchema,
  deviceOptionSchema,
  deviceSelectorBodySchema,
  errorPayloadSchema,
  removedResultSchema,
  removePayloadSchema,
  renderedResultSchema,
  renderPayloadSchema,
  updatedResultSchema,
  updatePayloadSchema,
} from './schema.mts';

export type DeviceOption = z.infer<typeof deviceOptionSchema>;
export type DeviceSelectorBody = z.infer<typeof deviceSelectorBodySchema>;
export type RenderPayload = z.infer<typeof renderPayloadSchema>;
export type UpdatePayload = z.infer<typeof updatePayloadSchema>;
export type RemovePayload = z.infer<typeof removePayloadSchema>;
export type RenderedResult = z.infer<typeof renderedResultSchema>;
export type UpdatedResult = z.infer<typeof updatedResultSchema>;
export type RemovedResult = z.infer<typeof removedResultSchema>;
export type ChangePayload = z.infer<typeof changePayloadSchema>;
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
