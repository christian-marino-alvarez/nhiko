import type { z } from 'zod';
import type {
  clickPayloadSchema,
  fillFieldItemSchema,
  fillPayloadSchema,
  interactionPageBodySchema,
  interactionPageCallEnvelopeSchema,
  interactionPageErrorSchema,
  interactionPagePendingDispatchSchema,
  interactionPageResultSchema,
  interactionPageToolNameSchema,
  listenEventsPayloadSchema,
  pageSummaryContentSchema,
  pageSummaryPayloadSchema,
  pageSummaryResultSchema,
  pageSummarySectionSchema,
  pressKeyPayloadSchema,
  readArticlePayloadSchema,
  readFormPayloadSchema,
  readItemPayloadSchema,
  readListPayloadSchema,
  readSectionPayloadSchema,
  readTextPayloadSchema,
  readTitlePayloadSchema,
  readTitlesPayloadSchema,
  scrollPayloadSchema,
  selectPayloadSchema,
  userScrollEventSchema,
} from './schema.mjs';

export type InteractionPageToolName = z.infer<typeof interactionPageToolNameSchema>;
export type PageSummaryPayload = z.infer<typeof pageSummaryPayloadSchema>;
export type ClickPayload = z.infer<typeof clickPayloadSchema>;
export type ScrollPayload = z.infer<typeof scrollPayloadSchema>;
export type PressKeyPayload = z.infer<typeof pressKeyPayloadSchema>;
export type FillFieldItem = z.infer<typeof fillFieldItemSchema>;
export type FillPayload = z.infer<typeof fillPayloadSchema>;
export type SelectPayload = z.infer<typeof selectPayloadSchema>;
export type ReadFormPayload = z.infer<typeof readFormPayloadSchema>;
export type ReadTextPayload = z.infer<typeof readTextPayloadSchema>;
export type ReadSectionPayload = z.infer<typeof readSectionPayloadSchema>;
export type ReadListPayload = z.infer<typeof readListPayloadSchema>;
export type ReadItemPayload = z.infer<typeof readItemPayloadSchema>;
export type ReadArticlePayload = z.infer<typeof readArticlePayloadSchema>;
export type ReadTitlePayload = z.infer<typeof readTitlePayloadSchema>;
export type ReadTitlesPayload = z.infer<typeof readTitlesPayloadSchema>;
export type ListenEventsPayload = z.infer<typeof listenEventsPayloadSchema>;
export type PageSummarySection = z.infer<typeof pageSummarySectionSchema>;
export type PageSummaryContent = z.infer<typeof pageSummaryContentSchema>;
export type PageSummaryResult = z.infer<typeof pageSummaryResultSchema>;
export type InteractionPageResult = z.infer<typeof interactionPageResultSchema>;
export type InteractionPageError = z.infer<typeof interactionPageErrorSchema>;
export type InteractionPageCallEnvelope = z.infer<typeof interactionPageCallEnvelopeSchema>;
export type InteractionPagePendingDispatch = z.infer<typeof interactionPagePendingDispatchSchema>;
export type UserScrollEvent = z.infer<typeof userScrollEventSchema>;
export type InteractionPageBody = z.infer<typeof interactionPageBodySchema>;
