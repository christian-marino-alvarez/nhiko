import { z } from 'zod';
import { DISPATCHER_TOOL_NAMES } from './constants.mjs';

export const dispatcherToolNameSchema = z.enum(DISPATCHER_TOOL_NAMES);

export const dispatcherToolDescriptorSchema = z.object({
  name: z.string(),
  description: z.string(),
  inputSchema: z.record(z.string(), z.unknown()),
  annotations: z.record(z.string(), z.unknown()).optional(),
});

export const dispatcherExecutePayloadSchema = z.object({
  callId: z.string().optional(),
  requestId: z.string().optional(),
  purpose: z.string().optional(),
  language: z.string().optional(),
  tool: dispatcherToolNameSchema,
  args: z.record(z.string(), z.unknown()).default({}),
  groundingText: z.string().optional(),
  state: z.record(z.string(), z.unknown()).optional(),
});

export const dispatcherCancelPayloadSchema = z
  .object({
    reason: z.string().optional(),
    preservePersistence: z.boolean().optional(),
  })
  .optional();

export const dispatcherActiveCallSchema = z.object({
  callId: z.string(),
  requestId: z.string().optional(),
  purpose: z.string().optional(),
  language: z.string().optional(),
  tool: dispatcherToolNameSchema,
  targetEvent: z.string(),
  args: z.record(z.string(), z.unknown()),
  state: z.record(z.string(), z.unknown()).optional(),
  startedAt: z.number(),
});

export const dispatcherCompletedResultSchema = z.object({
  callId: z.string(),
  requestId: z.string().optional(),
  purpose: z.string().optional(),
  tool: z.string(),
  targetEvent: z.string(),
  args: z.record(z.string(), z.unknown()),
  state: z.record(z.string(), z.unknown()).optional(),
  result: z.record(z.string(), z.unknown()),
  summary: z.string(),
  timestamp: z.number(),
});

export const dispatcherFailedResultSchema = z.object({
  callId: z.string().optional(),
  requestId: z.string().optional(),
  purpose: z.string().optional(),
  tool: z.string().optional(),
  state: z.record(z.string(), z.unknown()).optional(),
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const dispatcherBodySchema = z.object({
  activeToolCall: dispatcherActiveCallSchema.nullable().default(null),
  pendingQueue: z.array(dispatcherExecutePayloadSchema).default([]),
  pendingStoreDispatch: z
    .object({
      event: z.string(),
      value: z.record(z.string(), z.unknown()),
    })
    .nullable()
    .default(null),
  storeDispatchEventId: z.number().default(0),
  pendingCompletedResult: dispatcherCompletedResultSchema.nullable().default(null),
  completedEventId: z.number().default(0),
  pendingUserDataCompletedResult: dispatcherCompletedResultSchema.nullable().default(null),
  userDataCompletedEventId: z.number().default(0),
  pendingFailedResult: dispatcherFailedResultSchema.nullable().default(null),
  failedEventId: z.number().default(0),
});
