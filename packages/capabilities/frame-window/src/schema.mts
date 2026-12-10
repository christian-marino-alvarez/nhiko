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
  aim: z.string().trim().min(1),
  tabId: z.number().int().nonnegative().optional(),
  slotMs: z.number().int().min(40).max(2000).optional(),
  maxFrames: z.number().int().min(1).max(2).optional(),
  pendingTtlMs: z.number().int().min(100).max(120_000).optional(),
  timestamp: z.number().optional(),
});

export const frameWindowMarkPendingPayloadSchema = z.object({
  actionHash: z.string().min(1),
  aim: z.string().trim().min(1),
  origin: pageEventOriginSchema.default('assisted'),
  tabId: z.number().int().nonnegative().optional(),
  ttlMs: z.number().int().min(100).max(120_000).optional(),
  timestamp: z.number().optional(),
});

export const frameWindowIngestPayloadSchema = z.object({
  event: pageEventSchema,
});

export const frameWindowCancelPayloadSchema = z
  .object({
    actionHash: z.string().optional(),
    reason: z.string().optional(),
    clearPending: z.boolean().optional(),
  })
  .optional();

export const frameWindowFrameReadySchema = z.object({
  frameId: z.string().min(1),
  actionHash: z.string().min(1),
  origin: pageEventOriginSchema,
  aim: z.string().optional(),
  frameIndex: z.number().int().min(1).max(2),
  maxFrames: z.number().int().min(1).max(2),
  tabId: z.number().int().nonnegative(),
  url: z.string(),
  title: z.string(),
  viewport: pageEventViewportSchema,
  primaryEvent: pageEventSchema,
  events: z.array(pageEventSchema),
  isPendingResolution: z.boolean().optional(),
  timestamp: z.number(),
});

export const frameWindowSlotWaitingSchema = z.object({
  actionHash: z.string().min(1),
  origin: pageEventOriginSchema,
  aim: z.string().min(1),
  windowIndex: z.number().int().min(2),
  tabId: z.number().int().positive().optional(),
  timestamp: z.number(),
});

export const frameWindowActionClosedSchema = z.object({
  actionHash: z.string().min(1),
  origin: pageEventOriginSchema.default('user'),
  aim: z.string().optional(),
  framesEmitted: z.number().int().nonnegative(),
  reason: z.enum(FRAME_WINDOW_CLOSE_REASONS),
  movedToPending: z.boolean().optional(),
  timestamp: z.number(),
});

export const frameWindowBodySchema = z.object({
  ready: z.boolean().default(false),
  activeActionHash: z.string().nullable().default(null),
  activeOrigin: pageEventOriginSchema.nullable().default(null),
  activeAim: z.string().nullable().default(null),
  framesEmitted: z.number().int().nonnegative().default(0),
  pendingFrame: frameWindowFrameReadySchema.nullable().default(null),
  pendingSlotWaiting: frameWindowSlotWaitingSchema.nullable().default(null),
  pendingActionClosed: frameWindowActionClosedSchema.nullable().default(null),
});
