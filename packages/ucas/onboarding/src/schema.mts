import { z } from 'zod';
import {
  componentSchema,
  eventContextSchema,
  specificationSchema,
} from '@nhiko/uca-view/schema';

export const readyPayloadSchema = z
  .object({
    ready: z.boolean().optional(),
    language: z.string().optional(),
  })
  .optional();

export const presentPayloadSchema = z.object({
  heading: z.string().min(1),
  presentation: z.string().min(1),
  speakText: z.string().optional(),
  userText: z.string().optional(),
  language: z.string().optional(),
});

export const renderPayloadSchema = z.object({
  rootElementId: z.string().optional(),
  title: z.string().optional(),
  language: z.string().optional(),
  skeletonText: z.string().optional(),
  status: z.string().optional(),
  purpose: z.string().optional(),
  intention: z.string().optional(),
  limits: z.array(z.string()).readonly().optional(),
  specification: specificationSchema.optional(),
  components: z.array(componentSchema).readonly().optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  namespace: z.string().optional(),
  rootElementId: z.string().optional(),
  title: z.string().optional(),
  language: z.string().optional(),
  skeletonText: z.string().optional(),
  status: z.string().optional(),
  specification: specificationSchema.optional(),
  components: z.array(componentSchema).readonly().optional(),
});

export { eventContextSchema, specificationSchema };
export type ReadyPayload = z.infer<typeof readyPayloadSchema>;
export type PresentPayload = z.infer<typeof presentPayloadSchema>;
export type Specification = z.infer<typeof specificationSchema>;
export type RenderPayload = z.infer<typeof renderPayloadSchema>;
export type EventContext = z.infer<typeof eventContextSchema>;
export type Body = z.infer<typeof bodySchema>;
