import type { z } from 'zod';
import type {
  clickAtPayloadSchema,
  fillAtPayloadSchema,
  interactionPageBodySchema,
  interactionPageCallEnvelopeSchema,
  interactionPageElementSchema,
  interactionPageErrorSchema,
  interactionPageEventSchema,
  interactionPagePendingDispatchSchema,
  interactionPageResultSchema,
  interactionPageToolNameSchema,
  observePayloadSchema,
  pressKeyPayloadSchema,
  readTextPayloadSchema,
  scrollPayloadSchema,
} from './schema.mjs';

export type InteractionPageToolName = z.infer<typeof interactionPageToolNameSchema>;
export type ObservePayload = z.infer<typeof observePayloadSchema>;
export type ClickAtPayload = z.infer<typeof clickAtPayloadSchema>;
export type FillAtPayload = z.infer<typeof fillAtPayloadSchema>;
export type ScrollPayload = z.infer<typeof scrollPayloadSchema>;
export type PressKeyPayload = z.infer<typeof pressKeyPayloadSchema>;
export type ReadTextPayload = z.infer<typeof readTextPayloadSchema>;
export type InteractionPageEvent = z.infer<typeof interactionPageEventSchema>;
export type InteractionPageElement = z.infer<typeof interactionPageElementSchema>;
export type InteractionPageResult = z.infer<typeof interactionPageResultSchema>;
export type InteractionPageError = z.infer<typeof interactionPageErrorSchema>;
export type InteractionPageCallEnvelope = z.infer<typeof interactionPageCallEnvelopeSchema>;
export type InteractionPagePendingDispatch = z.infer<typeof interactionPagePendingDispatchSchema>;
export type InteractionPageBody = z.infer<typeof interactionPageBodySchema>;
