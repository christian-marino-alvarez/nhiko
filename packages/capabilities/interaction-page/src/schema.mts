import { z } from 'zod';
import {
  INTERACTION_PAGE_DEFAULT_SCROLL_AMOUNT,
  INTERACTION_PAGE_EVENT_KINDS,
  INTERACTION_PAGE_EVENT_SOURCES,
  INTERACTION_PAGE_SCROLL_BEHAVIORS,
  INTERACTION_PAGE_SCROLL_DIRECTIONS,
  INTERACTION_PAGE_TOOL_NAMES,
} from './constants.mjs';

export const interactionPageToolNameSchema = z.enum(INTERACTION_PAGE_TOOL_NAMES);

const baseRequestFields = {
  callId: z.string().optional(),
  tabId: z.number().int().positive().optional(),
};

export const observePayloadSchema = z.object({
  ...baseRequestFields,
});

export const clickAtPayloadSchema = z.object({
  ...baseRequestFields,
  x: z
    .number()
    .min(0)
    .max(1000)
    .describe('Normalized horizontal coordinate (0..1000) of the visual element center.'),
  y: z
    .number()
    .min(0)
    .max(1000)
    .describe('Normalized vertical coordinate (0..1000) of the visual element center.'),
  label: z.string().optional().describe('Optional visual label of the target element for logs.'),
});

export const fillAtPayloadSchema = z.object({
  ...baseRequestFields,
  x: z
    .number()
    .min(0)
    .max(1000)
    .describe('Normalized horizontal coordinate (0..1000) of the input or field center.'),
  y: z
    .number()
    .min(0)
    .max(1000)
    .describe('Normalized vertical coordinate (0..1000) of the input or field center.'),
  value: z.string().describe('Text value to enter into the input or field.'),
  clearFirst: z.boolean().optional().default(true).describe('Clear existing field value before typing.'),
  submit: z.boolean().optional().default(false).describe('Submit the containing form after filling.'),
  confirmed: z.boolean().optional().default(false),
});

export const scrollPayloadSchema = z.object({
  ...baseRequestFields,
  direction: z
    .enum(INTERACTION_PAGE_SCROLL_DIRECTIONS)
    .optional()
    .default('down')
    .describe('Scroll direction: down, up, top, or bottom.'),
  amount: z
    .number()
    .nonnegative()
    .optional()
    .default(INTERACTION_PAGE_DEFAULT_SCROLL_AMOUNT)
    .describe('Optional vertical scroll distance in pixels.'),
  behavior: z
    .enum(INTERACTION_PAGE_SCROLL_BEHAVIORS)
    .optional()
    .default('smooth')
    .describe('Optional scroll animation behavior.'),
});

export const pressKeyPayloadSchema = z.object({
  ...baseRequestFields,
  key: z
    .string()
    .min(1)
    .describe('Keyboard key to dispatch, such as ArrowRight, ArrowLeft, Escape, or Enter.'),
  repeat: z
    .number()
    .int()
    .min(1)
    .max(10)
    .optional()
    .default(1)
    .describe('Optional repeat count.'),
});

export const interactionPageEventSchema = z.object({
  kind: z.enum(INTERACTION_PAGE_EVENT_KINDS),
  tabId: z.number().int().positive().optional(),
  url: z.string(),
  title: z.string().optional(),
  viewport: z.object({
    width: z.number().nonnegative(),
    height: z.number().nonnegative(),
  }),
  scrollX: z.number().nonnegative().optional(),
  scrollY: z.number().nonnegative(),
  maxScrollX: z.number().nonnegative().optional(),
  maxScrollY: z.number().nonnegative().optional(),
  direction: z.enum(['up', 'down']).optional(),
  message: z.string().optional(),
  source: z.enum(INTERACTION_PAGE_EVENT_SOURCES),
  timestamp: z.number(),
});

export const interactionPageResultSchema = z.object({
  callId: z.string().optional(),
  action: interactionPageToolNameSchema,
  ok: z.boolean(),
  data: z.record(z.string(), z.unknown()),
  summary: z.string(),
  url: z.string().optional(),
  title: z.string().optional(),
  tabId: z.number().optional(),
  timestamp: z.number(),
});

export const interactionPageErrorSchema = z.object({
  callId: z.string().optional(),
  action: z.string().optional(),
  operation: z.string(),
  message: z.string(),
  tabId: z.number().optional(),
  timestamp: z.number(),
});

export const interactionPageCallEnvelopeSchema = z.object({
  callId: z.string().optional(),
  name: z.string().optional(),
  tool: z.string().optional(),
  args: z.record(z.string(), z.unknown()).optional(),
  arguments: z.record(z.string(), z.unknown()).optional(),
});

export const interactionPagePendingDispatchSchema = z.object({
  signal: z.string(),
  payload: z.record(z.string(), z.unknown()),
});

export const interactionPageBodySchema = z.object({
  ready: z.boolean(),
  lastProcessedCallId: z.string().nullable(),
  pendingCallDispatch: interactionPagePendingDispatchSchema.nullable(),
  pendingResult: interactionPageResultSchema.nullable(),
  pendingError: interactionPageErrorSchema.nullable(),
  pendingPageEvent: interactionPageEventSchema.nullable(),
});
