import { z } from 'zod';
import { qualitiesSchema as visualQualitiesSchema } from '@nhiko/capability-css/schema';

export const qualitiesSchema = visualQualitiesSchema.optional();

export const cardVariantSchema = z.enum([
  'elevated',
  'filled',
  'outlined',
]);

export const bodySchema = z.object({
  purpose: z.string().optional(),
  intention: z.string().optional(),
  id: z.string().optional(),
  context: z.string().optional(),
  elementId: z.string().optional(),
  parentTo: z.string().optional(),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  content: z.string().optional(),
  media: z.string().optional(),
  variant: cardVariantSchema.optional(),
  interactive: z.boolean().optional(),
  disabled: z.boolean().optional(),
  qualities: qualitiesSchema,
  events: z.array(z.string()).optional(),
  source: z.string().optional(),
  isUpdating: z.boolean().optional(),
  isMounting: z.boolean().optional(),
  pendingCssMount: z.object({ timestamp: z.number() }).nullable().optional(),
  pendingMaterialResolve: z.object({ elementId: z.string(), timestamp: z.number() }).nullable().optional(),
  pendingCssApplied: z.object({ signalType: z.string(), timestamp: z.number() }).nullable().optional(),
});

export const eventContextSchema = z.object({
  elementId: z.string(),
  event: z.string(),
  action: z.string().optional(),
  value: z.unknown().optional(),
  checked: z.boolean().optional(),
  detail: z.unknown().optional(),
  context: z.unknown().optional(),
});

export const errorSchema = z.unknown();

export type Qualities = z.infer<typeof qualitiesSchema>;
export type CardVariant = z.infer<typeof cardVariantSchema>;
export type Body = z.infer<typeof bodySchema>;
export type EventContext = z.infer<typeof eventContextSchema>;
