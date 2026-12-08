import { z } from 'zod';
import {
  pageEventOriginSchema,
  pageEventSchema,
  pageEventViewportSchema,
} from '@nhiko/capability-interaction-page/schema';
import { FRAME_WINDOW_CLOSE_REASONS } from './constants.mjs';

export const frameWindowRegisterActionPayloadSchema = z.object({
  actionHash: z.string().min(1),
  origin: pageEventOriginSchema.default('assisted'),
  tabId: z.number().int().nonnegative().optional(),
  slotMs: z.number().int().min(50).max(2000).optional(),
  maxFrames: z.number().int().min(1).max(2).optional(),
  timestamp: z.number().optional(),
});

export const frameWindowIngestPayloadSchema = z.object({
  event: pageEventSchema,
});

export const frameWindowCancelPayloadSchema = z
  .object({
    reason: z.string().optional(),
  })
  .optional();

export const frameWindowFrameReadySchema = z.object({
  frameId: z.string().min(1),
  actionHash: z.string().min(1),
  origin: pageEventOriginSchema,
  frameIndex: z.number().int().min(1).max(2),
  maxFrames: z.number().int().min(1).max(2),
  tabId: z.number().int().nonnegative(),
  url: z.string(),
  title: z.string(),
  viewport: pageEventViewportSchema,
  primaryEvent: pageEventSchema,
  events: z.array(pageEventSchema),
  timestamp: z.number(),
});

export const frameWindowActionClosedSchema = z.object({
  actionHash: z.string().min(1),
  origin: pageEventOriginSchema.default('user'),
  framesEmitted: z.number().int().nonnegative(),
  reason: z.enum(FRAME_WINDOW_CLOSE_REASONS),
  timestamp: z.number(),
});

export const frameWindowBodySchema = z.object({
  ready: z.boolean().default(false),
  activeActionHash: z.string().nullable().default(null),
  activeOrigin: pageEventOriginSchema.nullable().default(null),
  framesEmitted: z.number().int().nonnegative().default(0),
  pendingFrame: frameWindowFrameReadySchema.nullable().default(null),
  pendingActionClosed: frameWindowActionClosedSchema.nullable().default(null),
});
