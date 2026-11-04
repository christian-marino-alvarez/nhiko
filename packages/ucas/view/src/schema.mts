import { z } from 'zod';
import { qualitiesSchema as visualQualitiesSchema } from '@nhiko/capability-css/schema';
import { eventContextSchema } from '@nhiko/capability-web-component/schema';

export const componentTypeSchema = z.enum([
  'box',
  'card',
  'list',
  'heading',
  'paragraph',
  'separator',
  'symbol',
  'status',
  'progress',
  'picture',
  'chip',
  'action',
  'access',
  'input',
  'toggle',
  'choice',
  'slider',
  'range',
  'quantity',
  'moment',
  'dialog',
  'toast',
]);

export const componentQualitiesSchema = visualQualitiesSchema.pick({
  alignment: true,
  direction: true,
  distribution: true,
  division: true,
  elevation: true,
  flex: true,
  fontWeight: true,
  gap: true,
  height: true,
  lineHeight: true,
  marginBlock: true,
  marginInline: true,
  maxWidth: true,
  minHeight: true,
  minWidth: true,
  outline: true,
  outlineBottom: true,
  outlineLeft: true,
  outlineRight: true,
  outlineTop: true,
  overflow: true,
  shape: true,
  spacing: true,
  spacingBlock: true,
  spacingInline: true,
  span: true,
  surface: true,
  textAlign: true,
  textColor: true,
  textSize: true,
  typeface: true,
  variant: true,
  width: true,
  wrap: true,
});

export const webUcaSummarySchema = z.object({
  component: componentTypeSchema,
  purpose: z.string(),
  intention: z.string(),
});

const VALID_QUALITY_TOKENS: Readonly<Record<string, ReadonlySet<string>>> = {
  alignment: new Set(['start', 'center', 'end', 'stretch', 'baseline']),
  direction: new Set(['row', 'column']),
  distribution: new Set(['start', 'center', 'end', 'between', 'around', 'evenly']),
  division: new Set([
    'none',
    'single',
    'halves',
    'thirds',
    'quarters',
    'compact-fill',
    'fill-compact',
    'compact-fill-compact',
    'auto',
    'autoFit',
  ]),
  elevation: new Set([
    'none',
    'level0',
    'level1',
    'level2',
    'level3',
    'level4',
    'level5',
    'low',
    'card',
    'medium',
    'modal',
    'high',
  ]),
  flex: new Set(['none', 'initial', 'auto', 'fill', 'grow', 'shrink']),
  fontWeight: new Set(['normal', 'regular', 'medium', 'semibold', 'bold']),
  gap: new Set(['none', 'extraSmall', 'small', 'medium', 'large', 'xlarge', 'extraLarge']),
  height: new Set([
    'auto',
    'small',
    'medium',
    'large',
    'xlarge',
    'compact',
    'narrow',
    'regular',
    'wide',
    'full',
    'half',
    'third',
    'two-thirds',
    'quarter',
    'three-quarters',
    'screen',
    'content',
  ]),
  lineHeight: new Set(['tight', 'normal', 'relaxed']),
  marginBlock: new Set(['none', 'small', 'medium', 'large', 'xlarge']),
  marginInline: new Set(['none', 'small', 'medium', 'large', 'xlarge']),
  maxWidth: new Set([
    'full',
    'half',
    'third',
    'two-thirds',
    'quarter',
    'three-quarters',
    'narrow',
    'compact',
    'regular',
    'wide',
    'content',
  ]),
  minHeight: new Set([
    'auto',
    'small',
    'medium',
    'large',
    'xlarge',
    'full',
    'half',
    'third',
    'two-thirds',
    'quarter',
    'three-quarters',
    'screen',
    'content',
  ]),
  minWidth: new Set([
    'auto',
    'full',
    'half',
    'third',
    'two-thirds',
    'quarter',
    'three-quarters',
    'narrow',
    'compact',
    'regular',
    'wide',
    'content',
  ]),
  outline: new Set(['none', 'subtle', 'strong', 'dashed']),
  outlineBottom: new Set(['none', 'subtle', 'strong', 'dashed']),
  outlineLeft: new Set(['none', 'subtle', 'strong', 'dashed']),
  outlineRight: new Set(['none', 'subtle', 'strong', 'dashed']),
  outlineTop: new Set(['none', 'subtle', 'strong', 'dashed']),
  overflow: new Set(['visible', 'hidden', 'auto', 'scroll']),
  shape: new Set(['none', 'extraSmall', 'small', 'medium', 'large', 'extraLarge', 'full']),
  spacing: new Set(['none', 'extraSmall', 'small', 'medium', 'large', 'xlarge', 'extraLarge']),
  spacingBlock: new Set(['none', 'small', 'medium', 'large', 'xlarge']),
  spacingInline: new Set(['none', 'small', 'medium', 'large', 'xlarge']),
  span: new Set(['single', 'double', 'triple', 'full']),
  surface: new Set([
    'transparent',
    'default',
    'surface',
    'subtle',
    'muted',
    'elevated',
    'card',
    'dark',
    'surfaceContainerLowest',
    'surfaceContainerLow',
    'surfaceContainer',
    'surfaceContainerHigh',
    'surfaceContainerHighest',
    'surfaceVariant',
    'primary',
    'secondary',
    'tertiary',
    'brand',
    'accent',
    'positive',
    'warning',
    'critical',
    'danger',
  ]),
  textAlign: new Set(['start', 'center', 'end', 'justify']),
  textColor: new Set([
    'default',
    'muted',
    'light',
    'dark',
    'brand',
    'accent',
    'positive',
    'warning',
    'critical',
    'danger',
  ]),
  textSize: new Set(['extraSmall', 'small', 'medium', 'large', 'title', 'extraLarge', 'display']),
  typeface: new Set(['sans', 'serif', 'mono']),
  variant: new Set(['elevated', 'filled', 'tonal', 'outlined', 'text']),
  width: new Set([
    'auto',
    'compact',
    'narrow',
    'regular',
    'wide',
    'full',
    'half',
    'third',
    'two-thirds',
    'quarter',
    'three-quarters',
    'content',
  ]),
  wrap: new Set(['nowrap', 'wrap', 'reverse']),
};

const sanitizeQualities = (raw: Record<string, unknown>): Record<string, unknown> => {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value !== 'string' || value === '') {
      continue;
    }
    const allowed = VALID_QUALITY_TOKENS[key];
    if (allowed?.has(value)) {
      result[key] = value;
    }
  }
  return result;
};

const stripEmptyValues = (input: unknown): unknown => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return input;
  }
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (value === null || value === '') {
      continue;
    }
    if (key === 'qualities' && typeof value === 'object' && !Array.isArray(value)) {
      const cleanedQualities = sanitizeQualities(value as Record<string, unknown>);
      if (Object.keys(cleanedQualities).length > 0) {
        result[key] = cleanedQualities;
      }
      continue;
    }
    if (key === 'importance' && typeof value === 'number') {
      if (value >= 1 && value <= 6) {
        result[key] = Math.round(value);
      }
      continue;
    }
    if (typeof value === 'object' && !Array.isArray(value)) {
      const cleaned = stripEmptyValues(value) as Record<string, unknown>;
      if (Object.keys(cleaned).length > 0) {
        result[key] = cleaned;
      }
      continue;
    }
    result[key] = value;
  }
  return result;
};

export const componentSchema = z.object({
  id: z
    .string()
    .min(1)
    .describe(
      'Identificador kebab-case único del componente (onboarding-root para el primer elemento contenedor)',
    ),
  parentId: z
    .string()
    .min(1)
    .describe(
      'Identificador del contenedor padre (body para el contenedor raíz o id de un box/card previo)',
    ),
  component: componentTypeSchema.describe('UCA Web especializada del catálogo'),
  purpose: z
    .string()
    .optional()
    .describe('Propósito conciso del elemento en la vista'),
  intention: z
    .string()
    .optional()
    .describe('Intención funcional y visual del elemento'),
  content: z
    .string()
    .optional()
    .describe(
      'Texto visible o nombre de icono Material Symbols para el componente',
    ),
  src: z
    .string()
    .optional()
    .describe('Ruta o URL de la imagen o logotipo cuando el componente es picture'),
  alt: z
    .string()
    .optional()
    .describe('Texto alternativo accesible cuando el componente es picture'),
  label: z
    .string()
    .optional()
    .describe('Etiqueta accesible o descriptiva del control'),
  action: z
    .string()
    .optional()
    .describe('Identificador de acción de dominio cuando el componente es action'),
  icon: z
    .string()
    .optional()
    .describe('Identificador snake_case de icono Material Design para symbol o action'),
  importance: z
    .number()
    .int()
    .min(1)
    .max(6)
    .optional()
    .describe('Nivel jerárquico 1..6 cuando el componente es heading'),
  tone: z
    .string()
    .optional()
    .describe('Matiz semántico cuando el componente es status o chip'),
  value: z
    .number()
    .optional()
    .describe(
      'Valor numérico actual cuando el componente es progress, slider, range o quantity',
    ),
  total: z
    .number()
    .optional()
    .describe('Valor máximo total cuando el componente es progress'),
  indeterminate: z
    .boolean()
    .optional()
    .describe(
      'Activar el modo de carga indeterminado (loading continuo) cuando el componente es progress',
    ),
  skeleton: z
    .boolean()
    .optional()
    .describe(
      'Activar o retirar el marcador visual de carga (skeleton) cuando el componente es box',
    ),
  language: z
    .string()
    .optional()
    .describe('Código de idioma activo del navegador (ej. es-ES, en-US)'),
  skeletonText: z
    .string()
    .optional()
    .describe('Texto explícito bajo el icono del skeleton de carga'),
  qualities: componentQualitiesSchema
    .optional()
    .describe('Cualidades visuales, tipográficas y espaciales de Material Design 3'),
});

export const streamComponentSchema = z.preprocess(
  stripEmptyValues,
  componentSchema,
);

export const compositionSchema = z.object({
  components: z
    .array(componentSchema)
    .min(1)
    .describe(
      'Secuencia ordenada en preorden padre-hijo que comienza con el contenedor raíz de la vista (component: box) seguido de sus componentes Web UCA hijos',
    ),
});

export const specificationSchema = z.object({
  id: z.string().optional(),
  title: z.string().optional(),
  purpose: z.string().optional(),
  intention: z.string().optional(),
  tone: z.string().optional(),
  language: z.string().optional(),
  logoSrc: z.string().optional(),
  limits: z.array(z.string()).readonly().optional(),
});

export const renderPayloadSchema = z.object({
  rootElementId: z.string().optional(),
  title: z.string().optional(),
  language: z.string().optional(),
  skeletonText: z.string().optional(),
  purpose: z.string().optional(),
  intention: z.string().optional(),
  limits: z.array(z.string()).readonly().optional(),
  specification: specificationSchema.optional(),
  components: z.array(componentSchema).readonly().optional(),
});

export const updateComponentPayloadSchema = z.object({
  id: z.string().min(1),
  component: componentTypeSchema,
  content: z.string().optional(),
  src: z.string().optional(),
  alt: z.string().optional(),
  label: z.string().optional(),
  action: z.string().optional(),
  icon: z.string().optional(),
  disabled: z.boolean().optional(),
  tone: z.string().optional(),
  value: z.number().optional(),
  total: z.number().optional(),
  indeterminate: z.boolean().optional(),
  skeleton: z.boolean().optional(),
  language: z.string().optional(),
  skeletonText: z.string().optional(),
  qualities: componentQualitiesSchema.optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  source: z.string().optional(),
  rootElementId: z.string().optional(),
  title: z.string().optional(),
  language: z.string().optional(),
  skeletonText: z.string().optional(),
  purpose: z.string().optional(),
  intention: z.string().optional(),
  limits: z.array(z.string()).readonly().optional(),
  specification: specificationSchema.optional(),
  design: z.record(z.string(), z.unknown()).optional(),
  webUcas: z.array(webUcaSummarySchema).readonly().optional(),
  components: z.array(componentSchema).readonly().optional(),
});

export const errorPayloadSchema = z.object({
  error: z.string(),
  context: z.unknown().optional(),
});

export { eventContextSchema };
export type ComponentType = z.infer<typeof componentTypeSchema>;
export type Qualities = z.infer<typeof componentQualitiesSchema>;
export type WebUcaSummary = z.infer<typeof webUcaSummarySchema>;
export type ViewComponent = z.infer<typeof componentSchema>;
export type Composition = z.infer<typeof compositionSchema>;
export type Specification = z.infer<typeof specificationSchema>;
export type RenderPayload = z.infer<typeof renderPayloadSchema>;
export type UpdateComponentPayload = z.infer<typeof updateComponentPayloadSchema>;
export type EventContext = z.infer<typeof eventContextSchema>;
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;
