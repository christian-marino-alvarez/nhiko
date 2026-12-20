import type { z } from 'zod';
import type {
  clickAtPayloadSchema,
  dragDropPayloadSchema,
  fillAtPayloadSchema,
  inspectViewportPayloadSchema,
  interactionPageBodySchema,
  interactionPageCallEnvelopeSchema,
  interactionPageErrorSchema,
  interactionPagePendingDispatchSchema,
  interactionPageResultSchema,
  interactionPageToolNameSchema,
  pageControlCategorySchema,
  pageControlSchema,
  pageControlsSchema,
  pageEventGroupSchema,
  pageEventOriginSchema,
  pageEventRectSchema,
  pageEventSchema,
  pageEventTargetSchema,
  pageEventTypeSchema,
  pageEventViewportSchema,
  pageOutlineSchema,
  pageOutlineSectionSchema,
  pageViewportControlSchema,
  pageViewportMapSchema,
  pressKeyPayloadSchema,
  rawShardPageEventSchema,
  scrollPayloadSchema,
  viewportInspectedResultSchema,
} from './schema.mjs';

export type InteractionPageToolName = z.infer<typeof interactionPageToolNameSchema>;
export type PageControlCategory = z.infer<typeof pageControlCategorySchema>;
export type PageControl = z.infer<typeof pageControlSchema>;
export type PageControls = z.infer<typeof pageControlsSchema>;
export type ClickAtPayload = z.infer<typeof clickAtPayloadSchema>;
export type DragDropPayload = z.infer<typeof dragDropPayloadSchema>;
export type FillAtPayload = z.infer<typeof fillAtPayloadSchema>;
export type ScrollPayload = z.infer<typeof scrollPayloadSchema>;
export type PressKeyPayload = z.infer<typeof pressKeyPayloadSchema>;
export type InspectViewportPayload = z.infer<typeof inspectViewportPayloadSchema>;
export type ViewportInspectedResult = z.infer<typeof viewportInspectedResultSchema>;
export type PageEventType = z.infer<typeof pageEventTypeSchema>;
export type PageEventOrigin = z.infer<typeof pageEventOriginSchema>;
export type PageEventRect = z.infer<typeof pageEventRectSchema>;
export type PageEventGroup = z.infer<typeof pageEventGroupSchema>;
export type PageEventTarget = z.infer<typeof pageEventTargetSchema>;
export type PageEventViewport = z.infer<typeof pageEventViewportSchema>;
export type PageOutlineSection = z.infer<typeof pageOutlineSectionSchema>;
export type PageOutline = z.infer<typeof pageOutlineSchema>;
export type PageViewportControl = z.infer<typeof pageViewportControlSchema>;
export type PageViewportMap = z.infer<typeof pageViewportMapSchema>;
export type PageEvent = z.infer<typeof pageEventSchema>;
export type RawShardPageEvent = z.infer<typeof rawShardPageEventSchema>;
export type InteractionPageResult = z.infer<typeof interactionPageResultSchema>;
export type InteractionPageError = z.infer<typeof interactionPageErrorSchema>;
export type InteractionPageCallEnvelope = z.infer<typeof interactionPageCallEnvelopeSchema>;
export type InteractionPagePendingDispatch = z.infer<typeof interactionPagePendingDispatchSchema>;
export type InteractionPageBody = z.infer<typeof interactionPageBodySchema>;
