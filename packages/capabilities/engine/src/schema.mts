import { z } from 'zod';

export const assistantStateSchema = z.object({
  mode: z.enum(['idle', 'listening', 'thinking', 'speaking']),
  caption: z.string().optional(),
});

export const installedPayloadSchema = z.object({
  reason: z.string().min(1),
});

export const actionClickedPayloadSchema = z.object({
  tabId: z.number().optional(),
  url: z.string().optional(),
});

export const openPagePayloadSchema = z.object({
  path: z.string().optional(),
});

export const streamReadyPayloadSchema = z.object({
  stream: z.custom<ReadableStream<unknown>>(
    (val) => typeof ReadableStream !== 'undefined' && val instanceof ReadableStream,
  ),
});

export const navigationCommandSchema = z.object({
  transcript: z.string().min(1),
  action: z.string().optional(),
  navigationType: z
    .enum([
      'open_url',
      'search_google',
      'go_back',
      'go_forward',
      'reload',
      'close_tab',
      'none',
    ])
    .optional(),
  targetUrl: z.string().optional(),
  searchQuery: z.string().optional(),
  requestedAt: z.number().optional(),
});

export const shardCommandSchema = z.object({
  operation: z.enum([
    'apply_filters',
    'sort_listings',
    'open_listing',
    'click_element',
    'scroll',
  ]),
  transcript: z.string().optional(),
  listingIndex: z.number().int().min(1).max(50).optional(),
  targetLabel: z.string().optional(),
  sortBy: z.enum(['price_asc', 'price_desc', 'recent', 'size_desc']).optional(),
  scrollDirection: z.enum(['down', 'up', 'top', 'bottom']).optional(),
  filters: z
    .object({
      maxPrice: z.number().positive().optional(),
      minPrice: z.number().nonnegative().optional(),
      minRooms: z.number().int().min(1).max(10).optional(),
      minSqm: z.number().positive().optional(),
      extras: z
        .array(
          z.enum([
            'terrace',
            'elevator',
            'garage',
            'pool',
            'exterior',
            'air_conditioning',
          ]),
        )
        .optional(),
    })
    .optional(),
  requestedAt: z.number().optional(),
});

export const pageSnapshotPayloadSchema = z.record(z.string(), z.unknown());

export const updatePayloadSchema = z.object({
  disposition: z.record(z.string(), z.unknown()).optional(),
  status: z.string().optional(),
  assistantState: assistantStateSchema.optional(),
  navigationCommand: navigationCommandSchema.optional(),
  shardCommand: shardCommandSchema.optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  namespace: z.string().optional(),
  status: z.string().optional(),
  disposition: z.record(z.string(), z.unknown()).optional(),
  assistantState: assistantStateSchema.optional(),
  navigationCommand: navigationCommandSchema.optional(),
  shardCommand: shardCommandSchema.optional(),
});

export type AssistantState = z.infer<typeof assistantStateSchema>;
export type NavigationCommand = z.infer<typeof navigationCommandSchema>;
export type ShardCommand = z.infer<typeof shardCommandSchema>;
export type PageSnapshotPayload = z.infer<typeof pageSnapshotPayloadSchema>;
export type InstalledPayload = z.infer<typeof installedPayloadSchema>;
export type ActionClickedPayload = z.infer<typeof actionClickedPayloadSchema>;
export type OpenPagePayload = z.infer<typeof openPagePayloadSchema>;
export type StreamReadyPayload = z.infer<typeof streamReadyPayloadSchema>;
export type UpdatePayload = z.infer<typeof updatePayloadSchema>;
export type Body = z.infer<typeof bodySchema>;
