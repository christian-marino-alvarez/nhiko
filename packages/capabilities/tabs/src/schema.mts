import { z } from 'zod';

export const openPayloadSchema = z.object({
  url: z.string().min(1),
  newTab: z.boolean().optional(),
  tabId: z.number().optional(),
  active: z.boolean().optional(),
});

export const searchPayloadSchema = z.object({
  query: z.string().min(1),
  searchUrlPrefix: z.string().optional(),
  newTab: z.boolean().optional(),
  tabId: z.number().optional(),
});

export const reloadPayloadSchema = z.object({
  tabId: z.number().optional(),
  bypassCache: z.boolean().optional(),
});

export const historyStepPayloadSchema = z.object({
  tabId: z.number().optional(),
});

export const closePayloadSchema = z.object({
  tabId: z.number().optional(),
});

export const navigatedPayloadSchema = z.object({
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
  error: z.string().min(1),
  context: z.record(z.string(), z.unknown()).optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  lastUrl: z.string().optional(),
  lastTabId: z.number().optional(),
});

