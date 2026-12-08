import type { z } from 'zod';
import type {
  frameWindowActionClosedSchema,
  frameWindowBodySchema,
  frameWindowCancelPayloadSchema,
  frameWindowFrameReadySchema,
  frameWindowIngestPayloadSchema,
  frameWindowRegisterActionPayloadSchema,
} from './schema.mjs';

export type FrameWindowRegisterActionPayload = z.infer<typeof frameWindowRegisterActionPayloadSchema>;
export type FrameWindowIngestPayload = z.infer<typeof frameWindowIngestPayloadSchema>;
export type FrameWindowCancelPayload = z.infer<typeof frameWindowCancelPayloadSchema>;
export type FrameWindowFrameReady = z.infer<typeof frameWindowFrameReadySchema>;
export type FrameWindowActionClosed = z.infer<typeof frameWindowActionClosedSchema>;
export type FrameWindowBody = z.infer<typeof frameWindowBodySchema>;
