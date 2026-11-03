import { z } from 'zod';

export const statusPayloadSchema = z.object({
  status: z.string(),
  context: z.string().optional(),
  language: z.string().optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  context: z.string().optional(),
  source: z.string().optional(),
  language: z.string().optional(),
  status: z.string().optional(),
});

export type StatusPayload = z.infer<typeof statusPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;
