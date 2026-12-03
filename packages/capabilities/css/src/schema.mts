import { z } from 'zod';
import { cssTokenSchemas } from './helpers.mts';

export const dimensionSchema = cssTokenSchemas.dimension;

export const heightDimensionSchema = cssTokenSchemas.heightDimension;

const maximumDimensionSchema = cssTokenSchemas.maximumDimension;

export const qualitiesSchema = z.object({
  width: dimensionSchema.optional().describe('Ancho preferido de este elemento; no selecciona un layout para los hijos'),
  height: heightDimensionSchema.optional().describe('Alto preferido de este elemento'),
  maxWidth: maximumDimensionSchema.optional().describe('Límite superior explícito de ancho; si se omite no se añade máximo'),
  minWidth: dimensionSchema.optional().describe('Límite inferior explícito de ancho'),
  minHeight: heightDimensionSchema.optional().describe('Límite inferior explícito de alto'),
  spacing: cssTokenSchemas.spacingPadding.optional(),
  spacingInline: cssTokenSchemas.spacingInline.optional(),
  spacingBlock: cssTokenSchemas.spacingBlock.optional(),
  marginInline: cssTokenSchemas.marginInline.optional(),
  marginBlock: cssTokenSchemas.marginBlock.optional(),
  order: z.number().int().describe('Secuencia visual explícita entre hermanos flex o grid; omitir cuando el orden semántico del DOM ya sea el orden visual').optional(),
  gap: cssTokenSchemas.gap.optional(),
  surface: cssTokenSchemas.surface.optional(),
  variant: cssTokenSchemas.variant.optional(),
  textColor: cssTokenSchemas.textColor.optional(),
  typeface: cssTokenSchemas.typeface.optional(),
  textSize: cssTokenSchemas.textSize.optional(),
  fontWeight: cssTokenSchemas.fontWeight.optional(),
  lineHeight: cssTokenSchemas.lineHeight.optional(),
  textAlign: cssTokenSchemas.textAlign.optional(),
  elevation: cssTokenSchemas.elevation.optional(),
  shape: cssTokenSchemas.shape.optional(),
  outline: cssTokenSchemas.outline.optional(),
  outlineBottom: cssTokenSchemas.outlineBottom.optional(),
  outlineTop: cssTokenSchemas.outlineTop.optional(),
  outlineRight: cssTokenSchemas.outlineRight.optional(),
  outlineLeft: cssTokenSchemas.outlineLeft.optional(),
  direction: cssTokenSchemas.direction.optional(),
  alignment: cssTokenSchemas.alignment.optional(),
  distribution: cssTokenSchemas.distribution.optional(),
  wrap: cssTokenSchemas.wrap.optional(),
  division: cssTokenSchemas.division.optional(),
  span: cssTokenSchemas.span.optional(),
  flex: cssTokenSchemas.flex.optional(),
  overflow: cssTokenSchemas.overflow.optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  qualities: qualitiesSchema.optional(),
});

export const mountPayloadSchema = z.object({}).passthrough().optional();

export const mountedResultSchema = z.object({
  mounted: z.boolean(),
});

export const resolvePayloadSchema = z.object({
  elementId: z.string().min(1),
  qualities: qualitiesSchema,
});

export const resolvedResultSchema = z.object({
  elementId: z.string().min(1),
  declarations: z.record(
    z.string(),
    z.string(),
  ),
  cssText: z.string().min(1),
});

export const applyPayloadSchema = z.object({
  elementId: z.string().min(1),
  cssText: z.string().min(1),
  declarations: z.record(
    z.string(),
    z.string(),
  ).optional(),
  control: z.string().optional(),
});

export const removePayloadSchema = z.object({
  elementId: z.string().min(1),
});

export const appliedResultSchema = z.object({
  elementId: z.string().min(1),
  declarations: z.record(
    z.string(),
    z.string(),
  ),
});

export const removedResultSchema = z.object({
  elementId: z.string().min(1),
  removed: z.boolean(),
});

export const errorSchema = z.object({
  error: z.string(),
}).passthrough();

export type Qualities = z.infer<typeof qualitiesSchema>;
export type Body = z.infer<typeof bodySchema>;
export type MountPayload = z.infer<typeof mountPayloadSchema>;
export type MountedResult = z.infer<typeof mountedResultSchema>;
export type ResolvePayload = z.infer<typeof resolvePayloadSchema>;
export type ResolvedResult = z.infer<typeof resolvedResultSchema>;
export type ApplyPayload = z.infer<typeof applyPayloadSchema>;
export type RemovePayload = z.infer<typeof removePayloadSchema>;
export type AppliedResult = z.infer<typeof appliedResultSchema>;
export type RemovedResult = z.infer<typeof removedResultSchema>;
export type ErrorResult = z.infer<typeof errorSchema>;

