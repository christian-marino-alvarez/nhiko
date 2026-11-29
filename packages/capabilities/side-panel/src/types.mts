import type { z } from 'zod';
import type {
  sidePanelBodySchema,
  sidePanelCallPayloadSchema,
  sidePanelClosedResultSchema,
  sidePanelClosePayloadSchema,
  sidePanelCriterionSchema,
  sidePanelErrorSchema,
  sidePanelOpenedResultSchema,
  sidePanelOpenPayloadSchema,
  sidePanelPropertyItemSchema,
  sidePanelRatedResultSchema,
  sidePanelRatePayloadSchema,
  sidePanelRemovedResultSchema,
  sidePanelRemovePayloadSchema,
  sidePanelResultSchema,
  sidePanelStateSchema,
  sidePanelSyncedResultSchema,
  sidePanelSyncPayloadSchema,
  sidePanelToolNameSchema,
} from './schema.mts';

export type SidePanelToolName = z.infer<typeof sidePanelToolNameSchema>;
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
export type SidePanelBody = z.infer<typeof sidePanelBodySchema>;
