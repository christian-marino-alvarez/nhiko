import { z } from 'zod';
import {
  INTERACTION_PAGE_DRAG_DEFAULT_STEPS,
  INTERACTION_PAGE_EVENT_ORIGINS,
  INTERACTION_PAGE_EVENT_TYPES,
  INTERACTION_PAGE_GROUP_KINDS,
  INTERACTION_PAGE_SCROLL_BEHAVIORS,
  INTERACTION_PAGE_SCROLL_DIRECTIONS,
  INTERACTION_PAGE_TOOL_NAMES,
} from './constants.mjs';

export const interactionPageToolNameSchema = z.enum(INTERACTION_PAGE_TOOL_NAMES);

const baseRequestFields = {
  callId: z.string().optional(),
  tabId: z.number().int().positive().optional(),
  actionHash: z.string().min(1).optional(),
};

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

export const dragDropPayloadSchema = z.object({
  ...baseRequestFields,
  fromX: z
    .number()
    .min(0)
    .max(1000)
    .describe('Normalized horizontal coordinate (0..1000) where drag starts.'),
  fromY: z
    .number()
    .min(0)
    .max(1000)
    .describe('Normalized vertical coordinate (0..1000) where drag starts.'),
  toX: z
    .number()
    .min(0)
    .max(1000)
    .describe('Normalized horizontal coordinate (0..1000) where drop ends.'),
  toY: z
    .number()
    .min(0)
    .max(1000)
    .describe('Normalized vertical coordinate (0..1000) where drop ends.'),
  label: z.string().optional().describe('Optional visual label of the dragged element for logs.'),
  steps: z
    .number()
    .int()
    .min(2)
    .max(20)
    .optional()
    .default(INTERACTION_PAGE_DRAG_DEFAULT_STEPS)
    .describe('Number of intermediate pointer move steps between source and destination.'),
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
    .describe(
      'Scroll direction: down, up, top, bottom, or to (jumps directly to targetY, centers eid, or centers the visible element, listing card, or image at normalized viewport coordinates (x, y)).',
    ),
  targetY: z
    .number()
    .int()
    .min(0)
    .max(500000)
    .optional()
    .describe(
      'Target vertical document offset in pixels when direction is "to". Serves as a fallback when eid is provided, and MUST be omitted when using normalized (x, y) to center a visible element, listing card, or image (passing targetY together with (x, y) jumps the scrollable container at (x, y) to targetY instead of centering).',
    ),
  eid: z
    .string()
    .min(1)
    .max(64)
    .optional()
    .describe('Optional section/element eid from pageMemory.outline to center in the viewport when direction is "to" (resilient to lazy layout shifts).'),
  amount: z
    .number()
    .int()
    .min(50)
    .max(5000)
    .optional()
    .describe('Optional vertical scroll distance in pixels (defaults to 85% of viewport height).'),
  behavior: z
    .enum(INTERACTION_PAGE_SCROLL_BEHAVIORS)
    .optional()
    .default('smooth')
    .describe('Optional scroll animation behavior.'),
  x: z
    .number()
    .min(0)
    .max(1000)
    .optional()
    .describe(
      'Optional normalized horizontal coordinate (0..1000) to resolve a scrollable panel, modal, or drawer, or when direction is "to" (with y and targetY omitted) to center the visible element, listing card, or image at that point in the viewport.',
    ),
  y: z
    .number()
    .min(0)
    .max(1000)
    .optional()
    .describe(
      'Optional normalized vertical coordinate (0..1000) to resolve a scrollable panel, modal, or drawer, or when direction is "to" (with x and targetY omitted) to center the visible element, listing card, or image at that point in the viewport.',
    ),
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

export const pageEventTypeSchema = z.enum(INTERACTION_PAGE_EVENT_TYPES);
export const pageEventOriginSchema = z.enum(INTERACTION_PAGE_EVENT_ORIGINS);

export const pageEventRectSchema = z.object({
  x: z.number(),
  y: z.number(),
  left: z.number(),
  top: z.number(),
  width: z.number(),
  height: z.number(),
});

export const pageEventGroupSchema = z.object({
  kind: z.enum(INTERACTION_PAGE_GROUP_KINDS),
  eid: z.string(),
  tag: z.string(),
  id: z.string().optional(),
  name: z.string().optional(),
  role: z.string().optional(),
  label: z.string().optional(),
  itemIndex: z.number().int().nonnegative().optional(),
  itemCount: z.number().int().nonnegative().optional(),
});

export const pageEventTargetSchema = z.object({
  eid: z.string(),
  tag: z.string(),
  elementType: z.string(),
  id: z.string().optional(),
  name: z.string().optional(),
  role: z.string().optional(),
  text: z.string().optional(),
  rect: pageEventRectSchema,
  group: pageEventGroupSchema.optional(),
});

export const pageEventViewportSchema = z.object({
  width: z.number(),
  height: z.number(),
  scrollX: z.number(),
  scrollY: z.number(),
});

export const pageOutlineSectionSchema = z.object({
  eid: z.string().optional(),
  heading: z.string(),
  docY: z.number().int().nonnegative(),
  yPct: z.number().int().min(0).max(100),
  height: z.number().int().nonnegative().optional(),
  scrollTargetY: z.number().int().nonnegative().optional(),
  snippet: z.string().optional(),
});

export const pageOutlineSchema = z.object({
  scrollHeight: z.number().int().nonnegative(),
  viewportHeight: z.number().int().nonnegative(),
  sections: z.array(pageOutlineSectionSchema),
});

export const pageViewportControlSchema = z.object({
  tag: z.string(),
  role: z.string().optional(),
  type: z.string().optional(),
  text: z.string().optional(),
  value: z.string().optional(),
  state: z.string().optional(),
  x: z.number().int().min(0).max(1000),
  y: z.number().int().min(0).max(1000),
});

export const pageViewportMapSchema = z.object({
  controls: z.array(pageViewportControlSchema),
  textExcerpt: z.string(),
  hasMedia: z.boolean(),
  inOverlay: z.boolean().optional(),
});

export const pageEventSchema = z.object({
  eventId: z.string(),
  eventType: pageEventTypeSchema,
  actionHash: z.string(),
  origin: pageEventOriginSchema,
  tabId: z.number().int().nonnegative(),
  url: z.string(),
  title: z.string(),
  viewport: pageEventViewportSchema,
  target: pageEventTargetSchema,
  detail: z.record(z.string(), z.unknown()).optional(),
  outline: pageOutlineSchema.optional(),
  viewportMap: pageViewportMapSchema.optional(),
  timestamp: z.number(),
});

export const rawShardPageEventSchema = pageEventSchema.omit({ tabId: true });

export const interactionPageBodySchema = z.object({
  ready: z.boolean(),
  lastProcessedCallId: z.string().nullable(),
  recentCallIds: z.array(z.string()),
  pendingCallDispatch: interactionPagePendingDispatchSchema.nullable(),
  pendingResult: interactionPageResultSchema.nullable(),
  pendingEvent: pageEventSchema.nullable(),
  pendingError: interactionPageErrorSchema.nullable(),
});
