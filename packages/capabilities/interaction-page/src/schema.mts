import { z } from 'zod';
import {
  INTERACTION_PAGE_DEFAULT_HEADING_LEVELS,
  INTERACTION_PAGE_DEFAULT_LIST_LIMIT,
  INTERACTION_PAGE_DEFAULT_SCROLL_AMOUNT,
  INTERACTION_PAGE_DEFAULT_SUMMARY_MAX_LENGTH,
  INTERACTION_PAGE_DEFAULT_TEXT_MAX_LENGTH,
  INTERACTION_PAGE_DEFAULT_TIMEOUT_MS,
  INTERACTION_PAGE_MAX_TIMEOUT_MS,
  INTERACTION_PAGE_SCROLL_BEHAVIORS,
  INTERACTION_PAGE_SCROLL_DIRECTIONS,
  INTERACTION_PAGE_TOOL_NAMES,
} from './constants.mjs';

export const interactionPageToolNameSchema = z.enum(INTERACTION_PAGE_TOOL_NAMES);

const baseRequestFields = {
  callId: z.string().optional(),
  tabId: z.number().int().positive().optional(),
};

export const pageSummaryPayloadSchema = z.object({
  ...baseRequestFields,
  maxLength: z
    .number()
    .int()
    .positive()
    .optional()
    .default(INTERACTION_PAGE_DEFAULT_SUMMARY_MAX_LENGTH),
});

export const clickPayloadSchema = z.object({
  ...baseRequestFields,
  selector: z.string().optional().describe('Optional CSS selector of the target element.'),
  text: z.string().optional().describe('Optional visible text of the element to click.'),
  context: z
    .string()
    .optional()
    .describe(
      'Optional nearby visible text (such as a modal title, card heading, or item name) to disambiguate repeated buttons with the same label.',
    ),
  role: z.string().optional().describe('Optional ARIA role of the element to click.'),
  index: z.number().int().nonnegative().optional().describe('Optional zero-based match index.'),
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
  selector: z.string().optional().describe('Optional CSS selector of a scrollable container.'),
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

export const fillFieldItemSchema = z.object({
  selector: z.string().optional(),
  name: z.string().optional(),
  label: z.string().optional(),
  placeholder: z.string().optional(),
  value: z.string().optional(),
  checked: z.boolean().optional(),
  clearFirst: z.boolean().optional().default(true),
});

export const fillPayloadSchema = z.object({
  ...baseRequestFields,
  selector: z.string().optional(),
  label: z.string().optional(),
  placeholder: z.string().optional(),
  value: z.string().optional(),
  checked: z.boolean().optional(),
  clearFirst: z.boolean().optional().default(true),
  formSelector: z.string().optional(),
  fields: z.array(fillFieldItemSchema).optional(),
  submit: z.boolean().optional().default(false),
});

export const selectPayloadSchema = z.object({
  ...baseRequestFields,
  selector: z.string().optional(),
  label: z.string().optional(),
  value: z.string().optional(),
  optionText: z.string().optional(),
  optionIndex: z.number().int().nonnegative().optional(),
});

export const readFormPayloadSchema = z.object({
  ...baseRequestFields,
  selector: z.string().optional(),
  limit: z.number().int().positive().optional().default(INTERACTION_PAGE_DEFAULT_LIST_LIMIT),
});

export const readTextPayloadSchema = z.object({
  ...baseRequestFields,
  selector: z.string().optional(),
  maxLength: z
    .number()
    .int()
    .positive()
    .optional()
    .default(INTERACTION_PAGE_DEFAULT_TEXT_MAX_LENGTH),
});

export const readSectionPayloadSchema = z.object({
  ...baseRequestFields,
  selector: z.string().optional(),
  index: z.number().int().nonnegative().optional(),
  maxLength: z
    .number()
    .int()
    .positive()
    .optional()
    .default(INTERACTION_PAGE_DEFAULT_TEXT_MAX_LENGTH),
});

export const readListPayloadSchema = z.object({
  ...baseRequestFields,
  selector: z.string().optional(),
  index: z.number().int().nonnegative().optional(),
  limit: z.number().int().positive().optional().default(INTERACTION_PAGE_DEFAULT_LIST_LIMIT),
});

export const readItemPayloadSchema = z.object({
  ...baseRequestFields,
  selector: z.string().optional(),
  listSelector: z.string().optional(),
  index: z.number().int().nonnegative().optional(),
  maxLength: z
    .number()
    .int()
    .positive()
    .optional()
    .default(INTERACTION_PAGE_DEFAULT_TEXT_MAX_LENGTH),
});

export const readArticlePayloadSchema = z.object({
  ...baseRequestFields,
  selector: z.string().optional(),
  index: z.number().int().nonnegative().optional(),
  maxLength: z
    .number()
    .int()
    .positive()
    .optional()
    .default(INTERACTION_PAGE_DEFAULT_TEXT_MAX_LENGTH),
});

export const readTitlePayloadSchema = z.object({
  ...baseRequestFields,
});

export const readTitlesPayloadSchema = z.object({
  ...baseRequestFields,
  selector: z.string().optional(),
  levels: z
    .array(z.number().int().min(1).max(6))
    .optional()
    .default([...INTERACTION_PAGE_DEFAULT_HEADING_LEVELS]),
  limit: z.number().int().positive().optional().default(INTERACTION_PAGE_DEFAULT_LIST_LIMIT),
});

export const listenEventsPayloadSchema = z.object({
  ...baseRequestFields,
  events: z.array(z.string().min(1)).optional(),
  eventName: z.string().min(1).optional(),
  selector: z.string().optional(),
  timeoutMs: z
    .number()
    .int()
    .positive()
    .max(INTERACTION_PAGE_MAX_TIMEOUT_MS)
    .optional()
    .default(INTERACTION_PAGE_DEFAULT_TIMEOUT_MS),
});

export const pageSummarySectionSchema = z.object({
  text: z.string(),
  headings: z.array(z.string()),
  linksCount: z.number().int().nonnegative(),
  selector: z.string().optional(),
});

export const pageSummaryContentSchema = z.object({
  text: z.string(),
  headings: z.array(z.string()),
  sectionsCount: z.number().int().nonnegative(),
  articlesCount: z.number().int().nonnegative(),
  listsCount: z.number().int().nonnegative(),
  formsCount: z.number().int().nonnegative(),
  selector: z.string().optional(),
});

export const pageSummaryResultSchema = z.object({
  url: z.string(),
  title: z.string(),
  description: z.string(),
  body: z.object({
    head: pageSummarySectionSchema,
    content: pageSummaryContentSchema,
    footer: pageSummarySectionSchema,
  }),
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

export const userScrollEventSchema = z.object({
  url: z.string(),
  title: z.string().optional(),
  direction: z.enum(['up', 'down']),
  scrollY: z.number().nonnegative(),
  maxScrollY: z.number().nonnegative(),
  deltaY: z.number(),
  timestamp: z.number(),
});

export const interactionPageBodySchema = z.object({
  ready: z.boolean(),
  lastAction: z.string().nullable(),
  lastCallId: z.string().nullable(),
  lastProcessedCallId: z.string().nullable(),
  pendingCallDispatch: interactionPagePendingDispatchSchema.nullable(),
  pendingResult: interactionPageResultSchema.nullable(),
  pendingError: interactionPageErrorSchema.nullable(),
});
