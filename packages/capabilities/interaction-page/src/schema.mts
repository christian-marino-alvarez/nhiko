import { z } from 'zod';
import {
  INTERACTION_PAGE_CONTROL_CATEGORIES,
  INTERACTION_PAGE_DRAG_DEFAULT_STEPS,
  INTERACTION_PAGE_EVENT_ORIGINS,
  INTERACTION_PAGE_EVENT_TYPES,
  INTERACTION_PAGE_GROUP_KINDS,
  INTERACTION_PAGE_SCROLL_BEHAVIORS,
  INTERACTION_PAGE_SCROLL_DIRECTIONS,
  INTERACTION_PAGE_TOOL_NAMES,
} from './constants.mjs';

export const interactionPageToolNameSchema = z.enum(INTERACTION_PAGE_TOOL_NAMES);
export const pageControlCategorySchema = z.enum(INTERACTION_PAGE_CONTROL_CATEGORIES);

const baseRequestFields = {
  callId: z.string().optional(),
  tabId: z.number().int().positive().optional(),
  actionHash: z.string().min(1).optional(),
};

export const clickAtPayloadSchema = z.object({
  ...baseRequestFields,
  eid: z
    .string()
    .min(1)
    .max(64)
    .optional()
    .describe('Target element eid from pageControls or outline.'),
  x: z
    .number()
    .min(0)
    .max(1000)
    .optional()
    .describe('Normalized viewport X (0..1000) of target center.'),
  y: z
    .number()
    .min(0)
    .max(1000)
    .optional()
    .describe('Normalized viewport Y (0..1000) of target center.'),
  label: z
    .string()
    .optional()
    .describe('Visible label to verify eid or match control.'),
  group: z
    .string()
    .max(64)
    .optional()
    .describe('Section or fieldset label to disambiguate controls.'),
  actionCategory: pageControlCategorySchema
    .optional()
    .describe('Semantic category of target control.'),
  confirmed: z.boolean().optional().default(false),
});

export const dragDropPayloadSchema = z.object({
  ...baseRequestFields,
  fromX: z
    .number()
    .min(0)
    .max(1000)
    .describe('Normalized drag start X (0..1000).'),
  fromY: z
    .number()
    .min(0)
    .max(1000)
    .describe('Normalized drag start Y (0..1000).'),
  toX: z
    .number()
    .min(0)
    .max(1000)
    .describe('Normalized drop end X (0..1000).'),
  toY: z
    .number()
    .min(0)
    .max(1000)
    .describe('Normalized drop end Y (0..1000).'),
  label: z.string().optional().describe('Visual label of dragged element.'),
  steps: z
    .number()
    .int()
    .min(2)
    .max(20)
    .optional()
    .default(INTERACTION_PAGE_DRAG_DEFAULT_STEPS)
    .describe('Intermediate pointer move steps.'),
});

export const fillAtPayloadSchema = z.object({
  ...baseRequestFields,
  eid: z
    .string()
    .min(1)
    .max(64)
    .optional()
    .describe('Target field eid from pageControls.'),
  x: z
    .number()
    .min(0)
    .max(1000)
    .optional()
    .describe('Normalized viewport X (0..1000) of field center.'),
  y: z
    .number()
    .min(0)
    .max(1000)
    .optional()
    .describe('Normalized viewport Y (0..1000) of field center.'),
  label: z
    .string()
    .max(120)
    .optional()
    .describe('Visible label to verify eid or match field.'),
  group: z
    .string()
    .max(64)
    .optional()
    .describe('Section or fieldset label to disambiguate fields.'),
  actionCategory: pageControlCategorySchema
    .optional()
    .describe('Semantic category of target field.'),
  value: z.string().describe('Text value to enter into field.'),
  clearFirst: z.boolean().optional().default(true).describe('Clear existing value before typing.'),
  submit: z.boolean().optional().default(false).describe('Submit containing form after filling.'),
  sensitive: z
    .boolean()
    .optional()
    .describe('True when filling a sensitive personal-data form field.'),
  confirmed: z.boolean().optional().default(false),
});

export const scrollPayloadSchema = z.object({
  ...baseRequestFields,
  direction: z
    .enum(INTERACTION_PAGE_SCROLL_DIRECTIONS)
    .optional()
    .default('down')
    .describe('Scroll direction; "to" jumps to targetY, centers eid, or centers target at (x, y).'),
  targetY: z
    .number()
    .int()
    .min(0)
    .max(500000)
    .optional()
    .describe(
      'Document Y offset in px for direction "to" (omit when centering via (x, y); with (x, y) scrolls container at point).',
    ),
  eid: z
    .string()
    .min(1)
    .max(64)
    .optional()
    .describe('Target section or element eid from outline to center when direction is "to".'),
  amount: z
    .number()
    .int()
    .min(50)
    .max(5000)
    .optional()
    .describe('Vertical scroll distance in px (defaults to 85% of viewport height).'),
  behavior: z
    .enum(INTERACTION_PAGE_SCROLL_BEHAVIORS)
    .optional()
    .default('smooth')
    .describe('Scroll animation behavior.'),
  x: z
    .number()
    .min(0)
    .max(1000)
    .optional()
    .describe(
      'Normalized viewport X (0..1000) for scrollable container or point centering when direction is "to".',
    ),
  y: z
    .number()
    .min(0)
    .max(1000)
    .optional()
    .describe(
      'Normalized viewport Y (0..1000) for scrollable container or point centering when direction is "to".',
    ),
});

export const pressKeyPayloadSchema = z.object({
  ...baseRequestFields,
  key: z
    .string()
    .min(1)
    .describe('DOM KeyboardEvent key name to dispatch.'),
  repeat: z
    .number()
    .int()
    .min(1)
    .max(10)
    .optional()
    .default(1)
    .describe('Key repeat count.'),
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

export const pageControlSchema = z.object({
  eid: z.string(),
  kind: z.string(),
  label: z.string(),
  group: z.string().optional(),
  state: z.string().optional(),
  value: z.string().optional(),
  options: z.array(z.string()).optional(),
  docY: z.number().int().nonnegative(),
  inViewport: z.boolean(),
  actionCategory: pageControlCategorySchema,
  sensitive: z.boolean().optional(),
});

export const pageControlsSchema = z.object({
  controls: z.array(pageControlSchema),
});

export const inspectViewportPayloadSchema = z.object({
  requestId: z.string().min(1),
  tabId: z.number().int().positive().optional(),
  timestamp: z.number().optional(),
});

export const viewportInspectedResultSchema = z.object({
  requestId: z.string().min(1),
  ok: z.boolean(),
  url: z.string().optional(),
  title: z.string().optional(),
  tabId: z.number().int().optional(),
  viewportMap: pageViewportMapSchema.optional(),
  pageControls: pageControlsSchema.optional(),
  outline: pageOutlineSchema.optional(),
  timestamp: z.number(),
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
  pageControls: pageControlsSchema.optional(),
  timestamp: z.number(),
});

export const rawShardPageEventSchema = pageEventSchema.omit({ tabId: true });

export const interactionPageBodySchema = z.object({
  ready: z.boolean(),
  lastProcessedCallId: z.string().nullable(),
  recentCallIds: z.array(z.string()),
  pendingCallDispatch: interactionPagePendingDispatchSchema.nullable(),
  pendingInspectViewport: inspectViewportPayloadSchema.nullable().optional(),
  pendingViewportInspected: viewportInspectedResultSchema.nullable().optional(),
  pendingResult: interactionPageResultSchema.nullable(),
  pendingEvent: pageEventSchema.nullable(),
  pendingError: interactionPageErrorSchema.nullable(),
});
