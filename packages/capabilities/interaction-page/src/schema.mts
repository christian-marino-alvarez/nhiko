import { z } from 'zod';
import {
  INTERACTION_PAGE_DEFAULT_LIST_LIMIT,
  INTERACTION_PAGE_DEFAULT_SCROLL_AMOUNT,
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

export const clickPayloadSchema = z.object({
  ...baseRequestFields,
  selector: z.string().optional(),
  text: z.string().optional(),
  role: z.string().optional(),
  index: z.number().int().nonnegative().optional(),
});

export const scrollPayloadSchema = z.object({
  ...baseRequestFields,
  direction: z.enum(INTERACTION_PAGE_SCROLL_DIRECTIONS).optional().default('down'),
  amount: z.number().nonnegative().optional().default(INTERACTION_PAGE_DEFAULT_SCROLL_AMOUNT),
  selector: z.string().optional(),
  behavior: z.enum(INTERACTION_PAGE_SCROLL_BEHAVIORS).optional().default('smooth'),
});

export const listenEventPayloadSchema = z.object({
  ...baseRequestFields,
  eventName: z.string().min(1),
  selector: z.string().optional(),
  timeoutMs: z
    .number()
    .int()
    .positive()
    .max(INTERACTION_PAGE_MAX_TIMEOUT_MS)
    .optional()
    .default(INTERACTION_PAGE_DEFAULT_TIMEOUT_MS),
});

export const selectDropdownPayloadSchema = z.object({
  ...baseRequestFields,
  selector: z.string().optional(),
  label: z.string().optional(),
  value: z.string().optional(),
  optionText: z.string().optional(),
  optionIndex: z.number().int().nonnegative().optional(),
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

export const listLinksPayloadSchema = z.object({
  ...baseRequestFields,
  selector: z.string().optional(),
  filterText: z.string().optional(),
  limit: z.number().int().positive().optional().default(INTERACTION_PAGE_DEFAULT_LIST_LIMIT),
  includeHref: z.boolean().optional().default(true),
});

export const listMenuItemsPayloadSchema = z.object({
  ...baseRequestFields,
  selector: z.string().optional(),
  limit: z.number().int().positive().optional().default(INTERACTION_PAGE_DEFAULT_LIST_LIMIT),
});

export const listFormItemsPayloadSchema = z.object({
  ...baseRequestFields,
  selector: z.string().optional(),
  limit: z.number().int().positive().optional().default(INTERACTION_PAGE_DEFAULT_LIST_LIMIT),
});

export const formFieldInputSchema = z.object({
  selector: z.string().optional(),
  label: z.string().optional(),
  name: z.string().optional(),
  placeholder: z.string().optional(),
  value: z.string().optional(),
  checked: z.boolean().optional(),
});

export const fillFormPayloadSchema = z.object({
  ...baseRequestFields,
  formSelector: z.string().optional(),
  fields: z.array(formFieldInputSchema).min(1),
  submit: z.boolean().optional().default(false),
});

export const fillFieldPayloadSchema = z.object({
  ...baseRequestFields,
  selector: z.string().optional(),
  label: z.string().optional(),
  placeholder: z.string().optional(),
  value: z.string(),
  clearFirst: z.boolean().optional().default(true),
  submit: z.boolean().optional().default(false),
});

export const getMapPayloadSchema = z.object({
  ...baseRequestFields,
});

export const pageRectSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
});

export const pageMapInputItemSchema = z.object({
  selector: z.string(),
  tag: z.string(),
  type: z.string(),
  name: z.string().optional(),
  id: z.string().optional(),
  label: z.string().optional(),
  placeholder: z.string().optional(),
  visible: z.boolean(),
  required: z.boolean().optional(),
  disabled: z.boolean().optional(),
  value: z.string().optional(),
  options: z.array(z.object({ value: z.string(), text: z.string() })).optional(),
});

export const pageMapFormItemSchema = z.object({
  selector: z.string(),
  id: z.string().optional(),
  name: z.string().optional(),
  visible: z.boolean(),
  fields: z.array(pageMapInputItemSchema),
});

export const pageMapMenuItemSchema = z.object({
  text: z.string(),
  selector: z.string(),
  role: z.string().optional(),
  visible: z.boolean(),
  rect: pageRectSchema,
});

export const pageMapButtonItemSchema = z.object({
  text: z.string(),
  selector: z.string(),
  role: z.string().optional(),
  visible: z.boolean(),
  rect: pageRectSchema,
});

export const pageMapImageItemSchema = z.object({
  alt: z.string(),
  selector: z.string(),
  visible: z.boolean(),
  rect: pageRectSchema,
  src: z.string().optional(),
});

export const pageMapLinkItemSchema = z.object({
  text: z.string(),
  selector: z.string(),
  href: z.string().optional(),
});

export const pageMapSchema = z.object({
  tabId: z.number().optional(),
  url: z.string(),
  title: z.string(),
  description: z.string().optional(),
  textExcerpt: z.string().optional(),
  viewport: z.object({
    scrollY: z.number(),
    maxScrollY: z.number(),
    viewportHeight: z.number(),
  }),
  forms: z.array(pageMapFormItemSchema),
  inputs: z.array(pageMapInputItemSchema),
  menu: z.array(pageMapMenuItemSchema),
  buttons: z.array(pageMapButtonItemSchema),
  links: z.array(pageMapLinkItemSchema),
  images: z.array(pageMapImageItemSchema),
  screenshotDataUrl: z.string().optional(),
  timestamp: z.number(),
});

export const pageLinkItemSchema = z.object({
  text: z.string(),
  href: z.string().optional(),
  selector: z.string(),
});

export const pageMenuItemSchema = z.object({
  text: z.string(),
  selector: z.string(),
  role: z.string().optional(),
  menuLabel: z.string().optional(),
  expanded: z.boolean().optional(),
  active: z.boolean().optional(),
});

export const pageFormFieldItemSchema = z.object({
  selector: z.string(),
  tag: z.string(),
  type: z.string(),
  name: z.string().optional(),
  id: z.string().optional(),
  label: z.string().optional(),
  placeholder: z.string().optional(),
  value: z.string().optional(),
  required: z.boolean().optional(),
  disabled: z.boolean().optional(),
  checked: z.boolean().optional(),
  options: z.array(z.object({ value: z.string(), text: z.string() })).optional(),
});

export const pageFormDescriptorSchema = z.object({
  selector: z.string(),
  id: z.string().optional(),
  name: z.string().optional(),
  action: z.string().optional(),
  method: z.string().optional(),
  fields: z.array(pageFormFieldItemSchema),
});

export const clickedResultSchema = z.object({
  callId: z.string().optional(),
  tabId: z.number().optional(),
  clicked: z.boolean(),
  matchedText: z.string().optional(),
  matchedSelector: z.string().optional(),
  tagName: z.string().optional(),
  url: z.string().optional(),
  title: z.string().optional(),
  timestamp: z.number(),
});

export const scrolledResultSchema = z.object({
  callId: z.string().optional(),
  tabId: z.number().optional(),
  scrolled: z.boolean(),
  direction: z.enum(INTERACTION_PAGE_SCROLL_DIRECTIONS),
  scrollX: z.number(),
  scrollY: z.number(),
  maxScrollY: z.number(),
  url: z.string().optional(),
  timestamp: z.number(),
});

export const eventCapturedResultSchema = z.object({
  callId: z.string().optional(),
  tabId: z.number().optional(),
  eventName: z.string(),
  fired: z.boolean(),
  timedOut: z.boolean(),
  targetTag: z.string().optional(),
  targetId: z.string().optional(),
  targetSelector: z.string().optional(),
  targetText: z.string().optional(),
  targetValue: z.string().optional(),
  url: z.string().optional(),
  timestamp: z.number(),
});

export const dropdownSelectedResultSchema = z.object({
  callId: z.string().optional(),
  tabId: z.number().optional(),
  selected: z.boolean(),
  selectedValue: z.string().optional(),
  selectedText: z.string().optional(),
  selector: z.string().optional(),
  url: z.string().optional(),
  timestamp: z.number(),
});

export const textReadResultSchema = z.object({
  callId: z.string().optional(),
  tabId: z.number().optional(),
  text: z.string(),
  truncated: z.boolean(),
  totalLength: z.number(),
  selector: z.string().optional(),
  url: z.string().optional(),
  title: z.string().optional(),
  timestamp: z.number(),
});

export const linksListedResultSchema = z.object({
  callId: z.string().optional(),
  tabId: z.number().optional(),
  links: z.array(pageLinkItemSchema),
  totalFound: z.number(),
  url: z.string().optional(),
  title: z.string().optional(),
  timestamp: z.number(),
});

export const menuItemsListedResultSchema = z.object({
  callId: z.string().optional(),
  tabId: z.number().optional(),
  items: z.array(pageMenuItemSchema),
  totalFound: z.number(),
  url: z.string().optional(),
  title: z.string().optional(),
  timestamp: z.number(),
});

export const formItemsListedResultSchema = z.object({
  callId: z.string().optional(),
  tabId: z.number().optional(),
  forms: z.array(pageFormDescriptorSchema),
  totalFields: z.number(),
  url: z.string().optional(),
  title: z.string().optional(),
  timestamp: z.number(),
});

export const fillFormFieldOutcomeSchema = z.object({
  selector: z.string().optional(),
  label: z.string().optional(),
  name: z.string().optional(),
  filled: z.boolean(),
  value: z.string().optional(),
  reason: z.string().optional(),
});

export const formFilledResultSchema = z.object({
  callId: z.string().optional(),
  tabId: z.number().optional(),
  filledCount: z.number(),
  totalRequested: z.number(),
  submitted: z.boolean(),
  outcomes: z.array(fillFormFieldOutcomeSchema),
  url: z.string().optional(),
  timestamp: z.number(),
});

export const fieldFilledResultSchema = z.object({
  callId: z.string().optional(),
  tabId: z.number().optional(),
  filled: z.boolean(),
  selector: z.string().optional(),
  tagName: z.string().optional(),
  value: z.string(),
  submitted: z.boolean(),
  url: z.string().optional(),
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

export const interactionPageBodySchema = z.object({
  lastAction: z.string().nullable(),
  lastCallId: z.string().nullable(),
  lastProcessedCallId: z.string().nullable(),
  pendingCallDispatch: z
    .object({
      signal: z.string(),
      payload: z.record(z.string(), z.unknown()),
    })
    .nullable(),
  callDispatchEventId: z.number(),
  pendingClicked: clickedResultSchema.nullable(),
  clickedEventId: z.number(),
  pendingScrolled: scrolledResultSchema.nullable(),
  scrolledEventId: z.number(),
  pendingEventCaptured: eventCapturedResultSchema.nullable(),
  eventCapturedEventId: z.number(),
  pendingDropdownSelected: dropdownSelectedResultSchema.nullable(),
  dropdownSelectedEventId: z.number(),
  pendingTextRead: textReadResultSchema.nullable(),
  textReadEventId: z.number(),
  pendingLinksListed: linksListedResultSchema.nullable(),
  linksListedEventId: z.number(),
  pendingMenuItemsListed: menuItemsListedResultSchema.nullable(),
  menuItemsListedEventId: z.number(),
  pendingFormItemsListed: formItemsListedResultSchema.nullable(),
  formItemsListedEventId: z.number(),
  pendingFormFilled: formFilledResultSchema.nullable(),
  formFilledEventId: z.number(),
  pendingFieldFilled: fieldFilledResultSchema.nullable(),
  fieldFilledEventId: z.number(),
  pendingPageMap: pageMapSchema.nullable(),
  pageMapEventId: z.number(),
  pendingPostActionMapTabId: z.number().nullable(),
  postActionMapEventId: z.number(),
  lastMappedTabUrlKey: z.string().nullable(),
  pendingResult: interactionPageResultSchema.nullable(),
  resultEventId: z.number(),
  pendingError: interactionPageErrorSchema.nullable(),
  errorEventId: z.number(),
  pendingStorePublish: z
    .object({
      event: z.string(),
      value: z.record(z.string(), z.unknown()),
    })
    .nullable(),
  storePublishEventId: z.number(),
});

export function parseInteractionPageCall(
  raw: unknown,
): {
  callId: string;
  toolName: z.infer<typeof interactionPageToolNameSchema>;
  args: Record<string, unknown>;
} | null {
  let result: {
    callId: string;
    toolName: z.infer<typeof interactionPageToolNameSchema>;
    args: Record<string, unknown>;
  } | null = null;

  const parsed = interactionPageCallEnvelopeSchema.safeParse(raw);
  if (parsed.success) {
    const candidateName = (parsed.data.name ?? parsed.data.tool ?? '').trim();
    const validatedTool = interactionPageToolNameSchema.safeParse(candidateName);
    if (validatedTool.success) {
      const rawArgs = (parsed.data.args ?? parsed.data.arguments ?? {}) as Record<string, unknown>;
      const callId = parsed.data.callId?.trim() || `ip_${Date.now()}`;
      result = {
        callId,
        toolName: validatedTool.data,
        args: { ...rawArgs, callId },
      };
    }
  }

  return result;
}

export function summarizeInteractionPageResultPayload(
  tool: string,
  rawPayload: Record<string, unknown>,
): string {
  const data =
    rawPayload.data && typeof rawPayload.data === 'object'
      ? (rawPayload.data as Record<string, unknown>)
      : rawPayload;
  let summary = typeof rawPayload.summary === 'string' && rawPayload.summary.trim().length > 0
    ? rawPayload.summary.trim()
    : `Completed ${tool}.`;

  if (!rawPayload.summary) {
    if (tool === 'page_click') {
      const target = String(data.matchedText ?? data.matchedSelector ?? 'element');
      summary = data.clicked ? `Clicked "${target}".` : `Could not click "${target}".`;
    } else if (tool === 'page_scroll') {
      summary = `Scrolled ${String(data.direction ?? 'down')} to y=${String(data.scrollY ?? 0)}.`;
    } else if (tool === 'page_listen_event') {
      const eventName = String(data.eventName ?? 'event');
      summary = data.fired
        ? `Captured "${eventName}" event on ${String(data.targetTag ?? 'target')}.`
        : `Timed out waiting for "${eventName}" event.`;
    } else if (tool === 'page_select_dropdown') {
      const choice = String(data.selectedText ?? data.selectedValue ?? 'option');
      summary = data.selected ? `Selected "${choice}".` : `Could not select "${choice}".`;
    } else if (tool === 'page_read_text') {
      const text = String(data.text ?? '').replace(/\s+/g, ' ').trim();
      summary = text.length > 0 ? text.slice(0, 1500) : 'No visible text found on page.';
    } else if (tool === 'page_list_links') {
      const links = Array.isArray(data.links) ? data.links : [];
      const labels = links
        .slice(0, 15)
        .map((item) =>
          item && typeof item === 'object' ? String((item as { text?: unknown }).text ?? '').trim() : '',
        )
        .filter(Boolean);
      summary =
        labels.length > 0
          ? `Visible links (${links.length}): ${labels.join(' | ')}`
          : `Found ${links.length} visible links.`;
    } else if (tool === 'page_list_menu_items') {
      const items = Array.isArray(data.items) ? data.items : [];
      const labels = items
        .slice(0, 15)
        .map((item) =>
          item && typeof item === 'object' ? String((item as { text?: unknown }).text ?? '').trim() : '',
        )
        .filter(Boolean);
      summary =
        labels.length > 0
          ? `Visible menu items (${items.length}): ${labels.join(' | ')}`
          : `Found ${items.length} menu items.`;
    } else if (tool === 'page_list_form_items') {
      const forms = Array.isArray(data.forms) ? data.forms : [];
      summary = `Found ${forms.length} forms with ${String(data.totalFields ?? 0)} fields.`;
    } else if (tool === 'page_fill_form') {
      summary = `Filled ${String(data.filledCount ?? 0)}/${String(data.totalRequested ?? 0)} form fields${data.submitted ? ' and submitted' : ''}.`;
    } else if (tool === 'page_fill_field') {
      summary = data.filled
        ? `Filled field "${String(data.selector ?? data.tagName ?? 'input')}".`
        : 'Could not find target field to fill.';
    }
  }

  return summary;
}
