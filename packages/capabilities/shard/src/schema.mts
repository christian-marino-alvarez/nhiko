import { z } from 'zod';

export const shardOperationSchema = z.enum([
  'apply_filters',
  'sort_listings',
  'open_listing',
  'click_element',
  'scroll',
]);

export const sortCriteriaSchema = z.enum([
  'price_asc',
  'price_desc',
  'recent',
  'size_desc',
]);

export const extraFeatureSchema = z.enum([
  'terrace',
  'elevator',
  'garage',
  'pool',
  'exterior',
  'air_conditioning',
]);

export const scrollDirectionSchema = z.enum([
  'down',
  'up',
  'top',
  'bottom',
]);

export const filterCriteriaSchema = z.object({
  maxPrice: z.number().positive().optional(),
  minPrice: z.number().nonnegative().optional(),
  minRooms: z.number().int().min(1).max(10).optional(),
  minSqm: z.number().positive().optional(),
  extras: z.array(extraFeatureSchema).optional(),
});

export const executePayloadSchema = z.object({
  operation: shardOperationSchema,
  transcript: z.string().optional(),
  listingIndex: z.number().int().min(1).max(50).optional(),
  targetLabel: z.string().optional(),
  sortBy: sortCriteriaSchema.optional(),
  scrollDirection: scrollDirectionSchema.optional(),
  filters: filterCriteriaSchema.optional(),
  requestedAt: z.number().optional(),
});

export const listingSummarySchema = z.object({
  index: z.number().int().min(1),
  title: z.string(),
  price: z.string().optional(),
  rooms: z.string().optional(),
  sqm: z.string().optional(),
  url: z.string().optional(),
});

export const propertyDetailSnapshotSchema = z.object({
  title: z.string(),
  price: z.string().optional(),
  sqm: z.string().optional(),
  rooms: z.string().optional(),
  floor: z.string().optional(),
  features: z.array(z.string()).optional(),
  summary: z.string().optional(),
});

export const pageSnapshotSchema = z.object({
  url: z.string(),
  portal: z.string(),
  pageType: z.enum(['listing_search', 'property_detail', 'other']),
  listingsCount: z.number().int().nonnegative(),
  topListings: z.array(listingSummarySchema),
  propertyDetail: propertyDetailSnapshotSchema.optional(),
  topControls: z.array(z.string()),
  updatedAt: z.number(),
});

export const actionExecutedPayloadSchema = z.object({
  operation: shardOperationSchema,
  success: z.boolean(),
  detail: z.string(),
  targetUrl: z.string().optional(),
});

export const errorPayloadSchema = z.object({
  error: z.string().min(1),
  context: z.record(z.string(), z.unknown()).optional(),
});

export const mountPayloadSchema = z.object({
  attribute: z.string().optional(),
  status: z.string().optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  namespace: z.string().optional(),
  attribute: z.string().optional(),
  status: z.string().optional(),
  lastOperation: shardOperationSchema.optional(),
});

export type ShardOperation = z.infer<typeof shardOperationSchema>;
export type SortCriteria = z.infer<typeof sortCriteriaSchema>;
export type ExtraFeature = z.infer<typeof extraFeatureSchema>;
export type ScrollDirection = z.infer<typeof scrollDirectionSchema>;
export type FilterCriteria = z.infer<typeof filterCriteriaSchema>;
export type ExecutePayload = z.infer<typeof executePayloadSchema>;
export type ListingSummary = z.infer<typeof listingSummarySchema>;
export type PropertyDetailSnapshot = z.infer<typeof propertyDetailSnapshotSchema>;
export type PageSnapshot = z.infer<typeof pageSnapshotSchema>;
export type ActionExecutedPayload = z.infer<typeof actionExecutedPayloadSchema>;
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
export type MountPayload = z.infer<typeof mountPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;
