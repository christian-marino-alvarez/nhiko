import { z } from 'zod';

export const commandActionSchema = z.enum([
  'chat',
  'save',
  'sort',
  'compare',
  'filter',
  'evaluate',
  'navigate',
]);

export const assistantModeSchema = z.enum([
  'idle',
  'listening',
  'thinking',
  'speaking',
]);

export const readableStreamSchema = z.custom<ReadableStream<unknown>>(
  (val) => typeof ReadableStream !== 'undefined' && val instanceof ReadableStream,
);

export const domOperationSchema = z.enum([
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

export const domFilterCriteriaSchema = z.object({
  maxPrice: z.number().positive().optional(),
  minPrice: z.number().nonnegative().optional(),
  minRooms: z.number().int().min(1).max(10).optional(),
  minSqm: z.number().positive().optional(),
  extras: z.array(extraFeatureSchema).optional(),
});

export const domActionSchema = z.object({
  operation: domOperationSchema,
  listingIndex: z.number().int().min(1).max(50).optional(),
  targetLabel: z.string().optional(),
  sortBy: sortCriteriaSchema.optional(),
  scrollDirection: z.enum(['down', 'up', 'top', 'bottom']).optional(),
  filters: domFilterCriteriaSchema.optional(),
});

export const pageSnapshotPayloadSchema = z.record(z.string(), z.unknown());

export const commandPayloadSchema = z.object({
  transcript: z.string().min(1),
  propertyData: z.record(z.string(), z.unknown()).optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
});

export const streamPayloadSchema = z.object({
  stream: readableStreamSchema,
  propertyData: z.record(z.string(), z.unknown()).optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
});

export const startListeningPayloadSchema = z.object({
  lang: z.string().optional(),
});

export const requestDownloadPayloadSchema = z.object({
  requestedAt: z.number().optional(),
});

export const downloadProgressPayloadSchema = z.object({
  loaded: z.number().min(0).max(1),
  percent: z.number().min(0).max(100),
});

export const assistantStatePayloadSchema = z.object({
  mode: assistantModeSchema,
  caption: z.string().optional(),
});

export const navigationTypeSchema = z.enum([
  'open_url',
  'search_google',
  'go_back',
  'go_forward',
  'reload',
  'close_tab',
  'none',
]);

export const assistantInferenceSchema = z.object({
  spokenResponse: z.string().min(1),
  action: commandActionSchema,
  score: z.number().min(0).max(100).optional(),
  navigationType: navigationTypeSchema.optional(),
  targetUrl: z.string().optional(),
  searchQuery: z.string().optional(),
  domAction: domActionSchema.optional(),
  memorySummary: z.string().optional(),
  updatedRequirements: z.record(z.string(), z.unknown()).optional(),
});

export const resolvedPayloadSchema = z.object({
  spokenResponse: z.string().min(1),
  transcript: z.string().min(1),
  action: commandActionSchema,
  score: z.number().min(0).max(100).optional(),
  navigationType: navigationTypeSchema.optional(),
  targetUrl: z.string().optional(),
  searchQuery: z.string().optional(),
  domAction: domActionSchema.optional(),
  memorySummary: z.string().optional(),
  updatedRequirements: z.record(z.string(), z.unknown()).optional(),
});

export const errorPayloadSchema = z.object({
  source: z.string().min(1),
  error: z.string().min(1),
  context: z.record(z.string(), z.unknown()).optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  context: z.string().optional(),
  imagination: z.number().optional(),
  lastAction: commandActionSchema.optional(),
  lastSpokenResponse: z.string().optional(),
});

export type CommandAction = z.infer<typeof commandActionSchema>;
export type AssistantMode = z.infer<typeof assistantModeSchema>;
export type DomOperation = z.infer<typeof domOperationSchema>;
export type SortCriteria = z.infer<typeof sortCriteriaSchema>;
export type ExtraFeature = z.infer<typeof extraFeatureSchema>;
export type DomFilterCriteria = z.infer<typeof domFilterCriteriaSchema>;
export type DomAction = z.infer<typeof domActionSchema>;
export type PageSnapshotPayload = z.infer<typeof pageSnapshotPayloadSchema>;
export type CommandPayload = z.infer<typeof commandPayloadSchema>;
export type StreamPayload = z.infer<typeof streamPayloadSchema>;
export type StartListeningPayload = z.infer<typeof startListeningPayloadSchema>;
export type RequestDownloadPayload = z.infer<typeof requestDownloadPayloadSchema>;
export type DownloadProgressPayload = z.infer<typeof downloadProgressPayloadSchema>;
export type AssistantStatePayload = z.infer<typeof assistantStatePayloadSchema>;
export type AssistantInference = z.infer<typeof assistantInferenceSchema>;
export type ResolvedPayload = z.infer<typeof resolvedPayloadSchema>;
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;
