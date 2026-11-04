import { z } from 'zod';

export const installedPayloadSchema = z.object({
  reason: z.string().min(1),
});

export const updatePayloadSchema = z.object({
  disposition: z.record(z.string(), z.unknown()).optional(),
  path: z.string().optional(),
  status: z.string().optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  namespace: z.string().optional(),
  status: z.string().optional(),
  disposition: z.record(z.string(), z.unknown()).optional(),
});

export type InstalledPayload = z.infer<typeof installedPayloadSchema>;
export type UpdatePayload = z.infer<typeof updatePayloadSchema>;
export type Body = z.infer<typeof bodySchema>;

