import { z } from 'zod';

export const mountPayloadSchema = z.object({
  attribute: z.string().optional(),
  status: z.string().optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  namespace: z.string().optional(),
  attribute: z.string().optional(),
  status: z.string().optional(),
});

export type MountPayload = z.infer<typeof mountPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;

