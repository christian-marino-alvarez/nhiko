import { z } from 'zod';
import {
  componentSchema,
  specificationSchema,
} from '@nhiko/uca-view/schema';

export const renderPayloadSchema = z.object({
  rootElementId: z.string().optional(),
  title: z.string().optional(),
  language: z.string().optional(),
  skeletonText: z.string().optional(),
  status: z.string().optional(),
  progress: z.number().min(0).max(100).optional(),
  purpose: z.string().optional(),
  intention: z.string().optional(),
  limits: z.array(z.string()).readonly().optional(),
  specification: specificationSchema.optional(),
  components: z.array(componentSchema).readonly().optional(),
});

export const completedPayloadSchema = z.object({
  progress: z.number().min(0).max(100),
  status: z.string(),
  supported: z.boolean().optional(),
  availability: z.string().optional(),
  language: z.string().optional(),
  nextPagePath: z.string().optional(),
});

export const navigatePayloadSchema = z.object({
  path: z.string().min(1),
  status: z.string().optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  namespace: z.string().optional(),
  rootElementId: z.string().optional(),
  title: z.string().optional(),
  language: z.string().optional(),
  skeletonText: z.string().optional(),
  status: z.string().optional(),
  progress: z.number().min(0).max(100).optional(),
  specification: specificationSchema.optional(),
  components: z.array(componentSchema).readonly().optional(),
});

export { specificationSchema };
export type Specification = z.infer<typeof specificationSchema>;
export type RenderPayload = z.infer<typeof renderPayloadSchema>;
export type CompletedPayload = z.infer<typeof completedPayloadSchema>;
export type NavigatePayload = z.infer<typeof navigatePayloadSchema>;
export type Body = z.infer<typeof bodySchema>;

