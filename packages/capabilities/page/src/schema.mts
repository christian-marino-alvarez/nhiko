import { z } from 'zod';

export const renderPayloadSchema = z.object({
  rootElementId: z.string().optional(),
  title: z.string().optional(),
  status: z.string().optional(),
  path: z.string().optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  namespace: z.string().optional(),
  rootElementId: z.string().optional(),
  title: z.string().optional(),
  status: z.string().optional(),
});

export type RenderPayload = z.infer<typeof renderPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;
