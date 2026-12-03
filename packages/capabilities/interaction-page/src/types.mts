import type { z } from 'zod';
import type {
  clickPayloadSchema,
  clickedResultSchema,
  dropdownSelectedResultSchema,
  eventCapturedResultSchema,
  fieldFilledResultSchema,
  fillFieldPayloadSchema,
  fillFormFieldOutcomeSchema,
  fillFormPayloadSchema,
  formFieldInputSchema,
  formFilledResultSchema,
  formItemsListedResultSchema,
  getMapPayloadSchema,
  interactionPageBodySchema,
  interactionPageCallEnvelopeSchema,
  interactionPageErrorSchema,
  interactionPageResultSchema,
  interactionPageToolNameSchema,
  linksListedResultSchema,
  listFormItemsPayloadSchema,
  listLinksPayloadSchema,
  listMenuItemsPayloadSchema,
  listenEventPayloadSchema,
  menuItemsListedResultSchema,
  pageFormDescriptorSchema,
  pageFormFieldItemSchema,
  pageLinkItemSchema,
  pageMapHeadingItemSchema,
  pageMapSchema,
  pageMapTextBlockItemSchema,
  pageMenuItemSchema,
  readTextPayloadSchema,
  scrollPayloadSchema,
  scrolledResultSchema,
  selectDropdownPayloadSchema,
  textReadResultSchema,
} from './schema.mjs';

export type InteractionPageToolName = z.infer<typeof interactionPageToolNameSchema>;
export type ClickPayload = z.infer<typeof clickPayloadSchema>;
export type ScrollPayload = z.infer<typeof scrollPayloadSchema>;
export type ListenEventPayload = z.infer<typeof listenEventPayloadSchema>;
export type SelectDropdownPayload = z.infer<typeof selectDropdownPayloadSchema>;
export type ReadTextPayload = z.infer<typeof readTextPayloadSchema>;
export type ListLinksPayload = z.infer<typeof listLinksPayloadSchema>;
export type ListMenuItemsPayload = z.infer<typeof listMenuItemsPayloadSchema>;
export type ListFormItemsPayload = z.infer<typeof listFormItemsPayloadSchema>;
export type FormFieldInput = z.infer<typeof formFieldInputSchema>;
export type FillFormPayload = z.infer<typeof fillFormPayloadSchema>;
export type FillFieldPayload = z.infer<typeof fillFieldPayloadSchema>;
export type GetMapPayload = z.infer<typeof getMapPayloadSchema>;
export type PageMap = z.infer<typeof pageMapSchema>;
export type PageMapHeadingItem = z.infer<typeof pageMapHeadingItemSchema>;
export type PageMapTextBlockItem = z.infer<typeof pageMapTextBlockItemSchema>;

export type PageLinkItem = z.infer<typeof pageLinkItemSchema>;
export type PageMenuItem = z.infer<typeof pageMenuItemSchema>;
export type PageFormFieldItem = z.infer<typeof pageFormFieldItemSchema>;
export type PageFormDescriptor = z.infer<typeof pageFormDescriptorSchema>;

export type ClickedResult = z.infer<typeof clickedResultSchema>;
export type ScrolledResult = z.infer<typeof scrolledResultSchema>;
export type EventCapturedResult = z.infer<typeof eventCapturedResultSchema>;
export type DropdownSelectedResult = z.infer<typeof dropdownSelectedResultSchema>;
export type TextReadResult = z.infer<typeof textReadResultSchema>;
export type LinksListedResult = z.infer<typeof linksListedResultSchema>;
export type MenuItemsListedResult = z.infer<typeof menuItemsListedResultSchema>;
export type FormItemsListedResult = z.infer<typeof formItemsListedResultSchema>;
export type FillFormFieldOutcome = z.infer<typeof fillFormFieldOutcomeSchema>;
export type FormFilledResult = z.infer<typeof formFilledResultSchema>;
export type FieldFilledResult = z.infer<typeof fieldFilledResultSchema>;
export type InteractionPageResult = z.infer<typeof interactionPageResultSchema>;
export type InteractionPageError = z.infer<typeof interactionPageErrorSchema>;
export type InteractionPageCallEnvelope = z.infer<typeof interactionPageCallEnvelopeSchema>;
export type InteractionPageBody = z.infer<typeof interactionPageBodySchema>;
