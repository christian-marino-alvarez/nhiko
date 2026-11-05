import { z } from 'zod';

export const housingOperationTypeSchema = z.enum(['compra', 'alquiler']);

export const housingTypeSchema = z.enum([
  'piso',
  'atico',
  'duplex',
  'estudio',
  'chalet',
  'adosado',
  'bajo',
  'loft',
]);

export const housingConditionSchema = z.enum([
  'obra_nueva',
  'buen_estado',
  'a_reformar',
]);

export const housingExtraFeatureSchema = z.enum([
  'garaje',
  'terraza',
  'ascensor',
  'piscina',
  'trastero',
  'exterior',
  'amueblado',
  'aire_acondicionado',
  'calefaccion',
  'jardin',
  'balcon',
]);

export const housingRequirementSchema = z.object({
  operacion: housingOperationTypeSchema
    .optional()
    .describe('Tipo de operación: "compra" o "alquiler"'),
  zona: z
    .string()
    .optional()
    .describe('Ciudad, municipio o zona buscada (ej. Madrid, Bilbao, Portugalete)'),
  provincia: z.string().optional().describe('Provincia si se menciona'),
  barrio: z.string().optional().describe('Barrio o distrito específico'),
  tiposVivienda: z
    .array(housingTypeSchema)
    .optional()
    .describe('Tipos de inmueble: piso, atico, duplex, estudio, chalet, adosado, bajo, loft'),
  metros: z.number().optional().describe('Superficie mínima aproximada en m2'),
  numeroHabitaciones: z
    .number()
    .optional()
    .describe('Número de habitaciones o dormitorios'),
  numeroBanos: z.number().optional().describe('Número de baños'),
  presupuestoMax: z
    .number()
    .optional()
    .describe('Presupuesto o precio máximo en euros'),
  presupuestoMin: z
    .number()
    .optional()
    .describe('Presupuesto o precio mínimo en euros'),
  estado: housingConditionSchema
    .optional()
    .describe('Estado: obra_nueva, buen_estado o a_reformar'),
  extras: z
    .array(housingExtraFeatureSchema)
    .optional()
    .describe('Extras solicitados: garaje, terraza, ascensor, piscina, trastero, exterior, amueblado, aire_acondicionado, calefaccion, jardin, balcon'),
});

export const favoritePageSchema = z.object({
  url: z.string(),
  name: z.string(),
  description: z.string().optional(),
});

export const saludoStateSchema = z.object({
  value: z.boolean(),
  time: z.number().optional(),
});

export const lastIterationSchema = z.object({
  userText: z.string().optional(),
  speakText: z.string(),
  timestamp: z.number().optional(),
});

export const sessionSnapshotSchema = z.object({
  language: z.string().optional(),
  userName: z.string().optional(),
  presentacion: z.boolean(),
  saludo: saludoStateSchema,
  requisitos: z.array(housingRequirementSchema),
  lastIteration: lastIterationSchema.optional(),
  paginasFavoritas: z.array(favoritePageSchema),
  resumen: z.string().optional(),
});

export const snapshotUpdatedSchema = z
  .object({
    language: z
      .string()
      .optional()
      .describe('Código de idioma si el participante cambia de idioma'),
    userName: z
      .string()
      .optional()
      .describe(
        'Nombre propio del participante si dice cómo se llama en userText (nunca Nhiko)',
      ),
    presentacion: z
      .boolean()
      .optional()
      .describe('true cuando el asesor se presenta por primera vez'),
    saludo: z
      .boolean()
      .optional()
      .describe('true cuando se saluda al participante en este turno'),
    requisitos: z
      .array(housingRequirementSchema)
      .optional()
      .describe('Criterios de vivienda indicados en userText'),
    paginasFavoritas: z
      .array(favoritePageSchema)
      .optional()
      .describe('Páginas guardadas en userText'),
  })
  .describe(
    'Datos del snapshot que cambian o se descubren en esta iteración a partir de userText',
  );

export const getPayloadSchema = z
  .object({
    language: z.string().optional(),
  })
  .optional();

export const updatePayloadSchema = z.object({
  language: z.string().optional(),
  userText: z.string().optional(),
  speakText: z.string().optional(),
  isPresentation: z.boolean().optional(),
  snapshotUpdated: snapshotUpdatedSchema.optional(),
});

export const statePayloadSchema = z.object({
  snapshot: sessionSnapshotSchema,
});

export const errorPayloadSchema = z.object({
  error: z.string().min(1),
  context: z.unknown().optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  language: z.string().optional(),
  storageKey: z.string().optional(),
  inactivityTimeoutMs: z.number().optional(),
});

export type HousingRequirement = z.infer<typeof housingRequirementSchema>;
export type FavoritePage = z.infer<typeof favoritePageSchema>;
export type SaludoState = z.infer<typeof saludoStateSchema>;
export type LastIteration = z.infer<typeof lastIterationSchema>;
export type SessionSnapshot = z.infer<typeof sessionSnapshotSchema>;
export type SnapshotUpdated = z.infer<typeof snapshotUpdatedSchema>;
export type GetPayload = z.infer<typeof getPayloadSchema>;
export type UpdatePayload = z.infer<typeof updatePayloadSchema>;
export type StatePayload = z.infer<typeof statePayloadSchema>;
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;

