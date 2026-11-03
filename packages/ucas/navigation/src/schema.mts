import { z } from 'zod';

export const navigationTypeSchema = z.enum([
  'open_url',
  'search_google',
  'go_back',
  'go_forward',
  'reload',
  'close_tab',
  'none',
]);

export const openUrlPayloadSchema = z.object({
  targetUrl: z.string().min(1),
  newTab: z.boolean().optional(),
});

export const searchGooglePayloadSchema = z.object({
  searchQuery: z.string().min(1),
  newTab: z.boolean().optional(),
});

export const reloadTabPayloadSchema = z.object({
  tabId: z.number().optional(),
  bypassCache: z.boolean().optional(),
});

export const historyNavigationPayloadSchema = z.object({
  tabId: z.number().optional(),
});

export const closeTabPayloadSchema = z.object({
  tabId: z.number().optional(),
});

export const executeCommandPayloadSchema = z.object({
  transcript: z.string().min(1),
  newTab: z.boolean().optional(),
});

export const navigatedResultPayloadSchema = z.object({
  operation: z.enum([
    'open',
    'search',
    'reload',
    'go-back',
    'go-forward',
    'close',
  ]),
  url: z.string().optional(),
  query: z.string().optional(),
  tabId: z.number().optional(),
  title: z.string().optional(),
});

export const errorPayloadSchema = z.object({
  source: z.string().min(1),
  error: z.string().min(1),
  context: z.record(z.string(), z.unknown()).optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  context: z.string().optional(),
  lastUrl: z.string().optional(),
  lastQuery: z.string().optional(),
});
