import { z } from 'zod';

export const installedPayloadSchema = z.object({
  reason: z.string().min(1),
});

export const actionClickedPayloadSchema = z.object({
  status: z.string().optional(),
  tabId: z.number().optional(),
  url: z.string().optional(),
});

export const openPagePayloadSchema = z.object({
  path: z.string().optional(),
});

export const updatePayloadSchema = z.object({
  disposition: z.record(z.string(), z.unknown()).optional(),
  status: z.string().optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  namespace: z.string().optional(),
  status: z.string().optional(),
  disposition: z.record(z.string(), z.unknown()).optional(),
});

export type InstalledPayload = z.infer<typeof installedPayloadSchema>;
export type ActionClickedPayload = z.infer<typeof actionClickedPayloadSchema>;
export type OpenPagePayload = z.infer<typeof openPagePayloadSchema>;
export type UpdatePayload = z.infer<typeof updatePayloadSchema>;
export type Body = z.infer<typeof bodySchema>;
