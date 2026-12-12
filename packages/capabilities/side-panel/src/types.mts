import type { z } from 'zod';
import type {
  propertyNoteItemSchema,
  propertyNoteOriginSchema,
  propertyNoteTagSchema,
  sidePanelBodySchema,
  sidePanelCallDispatchSchema,
  sidePanelCallNameSchema,
  sidePanelCallPayloadSchema,
  sidePanelClosedResultSchema,
  sidePanelClosePayloadSchema,
  sidePanelCriterionSchema,
  sidePanelErrorSchema,
  sidePanelOpenedResultSchema,
  sidePanelOpenPayloadSchema,
  sidePanelOpenWorkspacePayloadSchema,
  sidePanelPropertyItemSchema,
  sidePanelRatedResultSchema,
  sidePanelRatePayloadSchema,
  sidePanelRemovedResultSchema,
  sidePanelRemovePayloadSchema,
  sidePanelResultSchema,
  sidePanelStateSchema,
  sidePanelStorePublishSchema,
  sidePanelSyncedResultSchema,
  sidePanelSyncPayloadSchema,
  sidePanelToolNameSchema,
  sidePanelToolsPublishSchema,
  sidePanelViewActionSchema,
  sidePanelViewBodySchema,
  sidePanelViewRenderPayloadSchema,
  sidePanelWorkspaceOpenSchema,
  sidePanelWorkspaceTabSchema,
} from './schema.mts';

export type PropertyNoteTag = z.infer<typeof propertyNoteTagSchema>;
export type PropertyNoteOrigin = z.infer<typeof propertyNoteOriginSchema>;
export type PropertyNoteItem = z.infer<typeof propertyNoteItemSchema>;
export type SidePanelToolName = z.infer<typeof sidePanelToolNameSchema>;
export type SidePanelCallName = z.infer<typeof sidePanelCallNameSchema>;
export type SidePanelCriterion = z.infer<typeof sidePanelCriterionSchema>;
export type SidePanelPropertyItem = z.infer<typeof sidePanelPropertyItemSchema>;
export type SidePanelState = z.infer<typeof sidePanelStateSchema>;
export type SidePanelOpenPayload = z.infer<typeof sidePanelOpenPayloadSchema>;
export type SidePanelClosePayload = z.infer<typeof sidePanelClosePayloadSchema>;
export type SidePanelSyncPayload = z.infer<typeof sidePanelSyncPayloadSchema>;
export type SidePanelRatePayload = z.infer<typeof sidePanelRatePayloadSchema>;
export type SidePanelRemovePayload = z.infer<typeof sidePanelRemovePayloadSchema>;
export type SidePanelCallPayload = z.infer<typeof sidePanelCallPayloadSchema>;
export type SidePanelOpenedResult = z.infer<typeof sidePanelOpenedResultSchema>;
export type SidePanelClosedResult = z.infer<typeof sidePanelClosedResultSchema>;
export type SidePanelSyncedResult = z.infer<typeof sidePanelSyncedResultSchema>;
export type SidePanelRatedResult = z.infer<typeof sidePanelRatedResultSchema>;
export type SidePanelRemovedResult = z.infer<typeof sidePanelRemovedResultSchema>;
export type SidePanelResult = z.infer<typeof sidePanelResultSchema>;
export type SidePanelError = z.infer<typeof sidePanelErrorSchema>;
export type SidePanelStorePublish = z.infer<typeof sidePanelStorePublishSchema>;
export type SidePanelCallDispatch = z.infer<typeof sidePanelCallDispatchSchema>;
export type SidePanelToolsPublish = z.infer<typeof sidePanelToolsPublishSchema>;
export type SidePanelBody = z.infer<typeof sidePanelBodySchema>;
export type SidePanelViewRenderPayload = z.infer<typeof sidePanelViewRenderPayloadSchema>;
export type SidePanelViewAction = z.infer<typeof sidePanelViewActionSchema>;
export type SidePanelViewBody = z.infer<typeof sidePanelViewBodySchema>;
export type SidePanelWorkspaceTab = z.infer<typeof sidePanelWorkspaceTabSchema>;
export type SidePanelOpenWorkspacePayload = z.infer<typeof sidePanelOpenWorkspacePayloadSchema>;
export type SidePanelWorkspaceOpen = z.infer<typeof sidePanelWorkspaceOpenSchema>;
