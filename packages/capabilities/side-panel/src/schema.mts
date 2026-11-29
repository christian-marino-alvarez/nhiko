import { z } from 'zod';
import {
  SIDE_PANEL_DEFAULT_LANGUAGE,
  SIDE_PANEL_TOOL_NAMES,
} from './constants.mts';

export const sidePanelToolNameSchema = z.enum(SIDE_PANEL_TOOL_NAMES);

export const sidePanelCriterionStatusSchema = z.enum(['match', 'partial', 'miss']);

export const sidePanelCriterionSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  status: sidePanelCriterionStatusSchema,
  detail: z.string().optional(),
});

export const sidePanelPropertyItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  url: z.string().optional(),
  portal: z.string().optional(),
  zone: z.string().optional(),
  price: z.number().nonnegative().optional(),
  rawPriceText: z.string().optional(),
  rooms: z.number().int().nonnegative().optional(),
  bathrooms: z.number().int().nonnegative().optional(),
  areaM2: z.number().nonnegative().optional(),
  floor: z.string().optional(),
  hasElevator: z.boolean().optional(),
  hasTerrace: z.boolean().optional(),
  hasGarage: z.boolean().optional(),
  isExterior: z.boolean().optional(),
  status: z.enum(['seen', 'favorite', 'comparing', 'visited', 'discarded']).default('favorite'),
  notes: z.string().optional(),
  pros: z.array(z.string()).default([]),
  cons: z.array(z.string()).default([]),
  userRating: z.number().int().min(1).max(5).optional(),
  matchScore: z.number().min(0).max(100),
  matchStars: z.number().int().min(1).max(5),
  effectiveRating: z.number().int().min(1).max(5),
  isManualRating: z.boolean(),
  criteria: z.array(sidePanelCriterionSchema).default([]),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const sidePanelStateSchema = z.object({
  isOpen: z.boolean(),
  language: z.string().default(SIDE_PANEL_DEFAULT_LANGUAGE),
  highlightedPropertyId: z.string().nullable().default(null),
  items: z.array(sidePanelPropertyItemSchema).default([]),
  requirements: z.record(z.string(), z.unknown()).nullable().default(null),
  updatedAt: z.number(),
});

export const sidePanelOpenPayloadSchema = z.object({
  callId: z.string().optional(),
  tabId: z.number().int().positive().optional(),
  windowId: z.number().int().positive().optional(),
  highlightPropertyId: z.string().optional(),
  language: z.string().optional(),
  reason: z.string().optional(),
  openNative: z.boolean().optional(),
});

export const sidePanelClosePayloadSchema = z.object({
  callId: z.string().optional(),
  tabId: z.number().int().positive().optional(),
  reason: z.string().optional(),
});

export const sidePanelSyncPayloadSchema = z.object({
  callId: z.string().optional(),
  highlightPropertyId: z.string().optional(),
  language: z.string().optional(),
  openIfSaved: z.boolean().optional(),
});

export const sidePanelRatePayloadSchema = z.object({
  callId: z.string().optional(),
  propertyId: z.string().min(1),
  rating: z.number().int().min(1).max(5).nullable(),
});

export const sidePanelRemovePayloadSchema = z.object({
  callId: z.string().optional(),
  propertyId: z.string().min(1),
});

export const sidePanelCallPayloadSchema = z.object({
  callId: z.string().optional(),
  name: sidePanelToolNameSchema,
  args: z.record(z.string(), z.unknown()).optional().default({}),
  language: z.string().optional(),
  tabId: z.number().int().positive().optional(),
});

export const sidePanelOpenedResultSchema = z.object({
  callId: z.string().optional(),
  isOpen: z.boolean(),
  count: z.number().int().nonnegative(),
  highlightedPropertyId: z.string().nullable().optional(),
  tabId: z.number().int().positive().optional(),
  mode: z.enum(['docked', 'native', 'hybrid']).default('docked'),
  timestamp: z.number(),
});

export const sidePanelClosedResultSchema = z.object({
  callId: z.string().optional(),
  isOpen: z.boolean(),
  reason: z.string().optional(),
  timestamp: z.number(),
});

export const sidePanelSyncedResultSchema = z.object({
  count: z.number().int().nonnegative(),
  isOpen: z.boolean(),
  highlightedPropertyId: z.string().nullable().optional(),
  timestamp: z.number(),
});

export const sidePanelRatedResultSchema = z.object({
  propertyId: z.string(),
  rating: z.number().int().min(1).max(5).nullable(),
  effectiveRating: z.number().int().min(1).max(5).optional(),
  timestamp: z.number(),
});

export const sidePanelRemovedResultSchema = z.object({
  propertyId: z.string(),
  remainingCount: z.number().int().nonnegative(),
  timestamp: z.number(),
});

export const sidePanelResultSchema = z.object({
  callId: z.string().optional(),
  action: sidePanelToolNameSchema,
  ok: z.boolean(),
  data: z.record(z.string(), z.unknown()),
  summary: z.string(),
  timestamp: z.number(),
});

export const sidePanelErrorSchema = z.object({
  callId: z.string().optional(),
  action: z.string().optional(),
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const sidePanelBodySchema = z.object({
  isOpen: z.boolean().default(false),
  language: z.string().default(SIDE_PANEL_DEFAULT_LANGUAGE),
  highlightedPropertyId: z.string().nullable().default(null),
  items: z.array(sidePanelPropertyItemSchema).default([]),
  requirements: z.record(z.string(), z.unknown()).nullable().default(null),
  lastAction: z.string().nullable().default(null),
  lastCallId: z.string().nullable().default(null),
  pendingOpened: sidePanelOpenedResultSchema.nullable().default(null),
  openedEventId: z.number().int().nonnegative().default(0),
  pendingClosed: sidePanelClosedResultSchema.nullable().default(null),
  closedEventId: z.number().int().nonnegative().default(0),
  pendingSynced: sidePanelSyncedResultSchema.nullable().default(null),
  syncedEventId: z.number().int().nonnegative().default(0),
  pendingRated: sidePanelRatedResultSchema.nullable().default(null),
  ratedEventId: z.number().int().nonnegative().default(0),
  pendingRemoved: sidePanelRemovedResultSchema.nullable().default(null),
  removedEventId: z.number().int().nonnegative().default(0),
  pendingResult: sidePanelResultSchema.nullable().default(null),
  resultEventId: z.number().int().nonnegative().default(0),
  pendingError: sidePanelErrorSchema.nullable().default(null),
  errorEventId: z.number().int().nonnegative().default(0),
  pendingStorePublish: z
    .object({
      event: z.string(),
      value: z.record(z.string(), z.unknown()),
    })
    .nullable()
    .default(null),
  storePublishEventId: z.number().int().nonnegative().default(0),
  pendingCallDispatch: z
    .object({
      signal: z.string(),
      payload: z.record(z.string(), z.unknown()),
    })
    .nullable()
    .default(null),
  callDispatchEventId: z.number().int().nonnegative().default(0),
});

export function parseSidePanelCall(
  raw: unknown,
): z.infer<typeof sidePanelCallPayloadSchema> | null {
  const parsed = sidePanelCallPayloadSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function summarizeSidePanelResultPayload(
  action: string,
  payload: Record<string, unknown>,
): string {
  let summary = `Side panel action "${action}" completed.`;
  if (typeof payload.summary === 'string' && payload.summary.trim().length > 0) {
    summary = payload.summary.trim();
  } else if (action === 'open_saved_properties') {
    const count = typeof payload.count === 'number' ? payload.count : 0;
    summary =
      count > 0
        ? `Opened saved properties side panel with ${count} saved listing(s).`
        : 'Opened saved properties side panel (no saved listings yet).';
  } else if (action === 'close_saved_properties') {
    summary = 'Closed saved properties side panel.';
  }
  return summary;
}
