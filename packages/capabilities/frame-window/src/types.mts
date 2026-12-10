import type { z } from 'zod';
import type {
  frameWindowActionClosedSchema,
  frameWindowBodySchema,
  frameWindowCancelPayloadSchema,
  frameWindowFrameReadySchema,
  frameWindowIngestPayloadSchema,
  frameWindowMarkPendingPayloadSchema,
  frameWindowRegisterActionPayloadSchema,
  frameWindowSlotWaitingSchema,
} from './schema.mjs';

export type FrameWindowRegisterActionPayload = z.infer<typeof frameWindowRegisterActionPayloadSchema>;
export type FrameWindowMarkPendingPayload = z.infer<typeof frameWindowMarkPendingPayloadSchema>;
export type FrameWindowIngestPayload = z.infer<typeof frameWindowIngestPayloadSchema>;
export type FrameWindowCancelPayload = z.infer<typeof frameWindowCancelPayloadSchema>;
export type FrameWindowFrameReady = z.infer<typeof frameWindowFrameReadySchema>;
export type FrameWindowSlotWaiting = z.infer<typeof frameWindowSlotWaitingSchema>;
export type FrameWindowActionClosed = z.infer<typeof frameWindowActionClosedSchema>;
export type FrameWindowBody = z.infer<typeof frameWindowBodySchema>;
