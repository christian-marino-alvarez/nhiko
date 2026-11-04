import { z } from 'zod';

export const actionClickedPayloadSchema = z.object({
  path: z.string().optional(),
  status: z.string().optional(),
  tabId: z.number().int().optional(),
  url: z.string().optional(),
});

export const installedPayloadSchema = z.object({
  reason: z.string().min(1),
});

export const openPayloadSchema = z.object({
  path: z.string().optional(),
  status: z.string().optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  namespace: z.string().optional(),
  status: z.string().optional(),
});

export type ActionClickedPayload = z.infer<typeof actionClickedPayloadSchema>;
export type InstalledPayload = z.infer<typeof installedPayloadSchema>;
export type OpenPayload = z.infer<typeof openPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;
