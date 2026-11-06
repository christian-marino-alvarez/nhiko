import {
  favoritePageSchema,
  housingConditionSchema,
  housingExtraFeatureSchema,
  housingOperationTypeSchema,
  housingRequirementSchema,
  housingTypeSchema,
  lastIterationSchema,
  saludoStateSchema,
  sessionSnapshotSchema,
  snapshotUpdatedSchema,
  type FavoritePage,
  type HousingRequirement,
  type LastIteration,
  type SaludoState,
  type SessionSnapshot,
  type SnapshotUpdated,
} from '@nhiko/capability-session/schema';
import { z } from 'zod';

export {
  favoritePageSchema,
  housingConditionSchema,
  housingExtraFeatureSchema,
  housingOperationTypeSchema,
  housingRequirementSchema,
  housingTypeSchema,
  lastIterationSchema,
  saludoStateSchema,
  sessionSnapshotSchema,
  snapshotUpdatedSchema,
};

export const assistantActionTypeSchema = z.enum([
  'present',
  'listen',
  'analyze_listing',
  'compare_listings',
  'filter_search',
  'navigate',
]);

export const assistantActionSchema = z.object({
  type: assistantActionTypeSchema,
  target: z.string().optional(),
});

export const assistantSnapshotDeltaSchema = z
  .object({
    userName: z
      .string()
      .describe(
        'Nombre propio del participante dicho en userText o conservado de sessionSnapshot.userName ("" si aún no se conoce; nunca Nhiko)',
      ),
    requisitos: z
      .array(housingRequirementSchema)
      .describe(
        'Requisitos de vivienda indicados por el participante en userText ([] si no menciona ninguno en este turno)',
      ),
    language: z
      .string()
      .optional()
      .describe('Código de idioma si el participante cambia de idioma'),
    paginasFavoritas: z
      .array(favoritePageSchema)
      .optional()
      .describe('Páginas guardadas en userText'),
  })
  .describe(
    'Datos del participante y criterios inmobiliarios actualizados a partir de userText',
  );

export const assistantPersonalitySchema = z
  .object({
    tono: z
      .string()
      .describe('Tono y cadencia vocal del asesor Nhiko'),
    actitud: z
      .string()
      .describe('Actitud y postura relacional de tú a tú con el participante'),
    contencionExpresiva: z
      .string()
      .describe(
        'Criterio de sobriedad expresiva sin signos de exclamación ni reacciones de júbilo o satisfacción sin sentido',
      ),
    coherenciaConversacional: z
      .string()
      .describe(
        'Continuidad orgánica entre turnos apoyada en sessionSnapshot',
      ),
  })
  .describe('Nodo ontológico de personalidad, tono y coherencia conversacional de Nhiko');

export const assistantResponseSchema = z.object({
  speakText: z
    .string()
    .min(1)
    .describe(
      'Respuesta oral breve, serena y coherente de Nhiko en primera persona, sin signos de exclamación ni expresiones de júbilo o satisfacción gratuita',
    ),
  snapshotUpdated: assistantSnapshotDeltaSchema,
});

export const preparePayloadSchema = z
  .object({
    language: z.string().optional(),
  })
  .optional();

export const readyPayloadSchema = z.object({
  ready: z.boolean(),
  language: z.string().optional(),
  speakText: z.string().optional(),
  presentation: z.string().optional(),
  heading: z.string().optional(),
  actions: z.array(assistantActionSchema).optional(),
});

export const introducePayloadSchema = z
  .object({
    language: z.string().optional(),
    userText: z.string().optional(),
    context: z.string().optional(),
  })
  .optional();

export const interactPayloadSchema = z.object({
  userText: z.string().min(1),
  language: z.string().optional(),
  context: z.string().optional(),
});

export const listenPayloadSchema = z
  .object({
    language: z.string().optional(),
    continuous: z.boolean().optional(),
    interimResults: z.boolean().optional(),
  })
  .optional();

export const stopListeningPayloadSchema = z
  .object({
    abort: z.boolean().optional(),
  })
  .optional();

export const listeningPayloadSchema = z.object({
  listening: z.boolean(),
  language: z.string().optional(),
  userText: z.string().optional(),
});

export const presentedPayloadSchema = z.object({
  speakText: z.string().min(1),
  actions: z.array(assistantActionSchema),
  userText: z.string().optional(),
  userName: z.string().optional(),
  heading: z.string().min(1),
  presentation: z.string().min(1),
  language: z.string().optional(),
});

export const respondedPayloadSchema = z.object({
  speakText: z.string().min(1),
  actions: z.array(assistantActionSchema),
  userText: z.string().optional(),
  userName: z.string().optional(),
  language: z.string().optional(),
});

export const errorPayloadSchema = z.object({
  error: z.string().min(1),
  context: z.unknown().optional(),
});

export const promptDeltaChunkSchema = z.object({
  accumulated: z.string(),
  delta: z.string(),
  isLast: z.boolean(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  source: z.string().optional(),
  status: z.string().optional(),
  context: z.string().optional(),
  language: z.string().optional(),
  imagination: z.number().optional(),
  personality: assistantPersonalitySchema.optional(),
  userName: z.string().optional(),
  snapshot: sessionSnapshotSchema.optional(),
  snapshotUpdated: snapshotUpdatedSchema.optional(),
  transcriptStream: z.instanceof(ReadableStream).optional(),
  userText: z.string().optional(),
  speakText: z.string().optional(),
  actions: z.array(assistantActionSchema).optional(),
  heading: z.string().optional(),
  presentation: z.string().optional(),
  promptReady: z.boolean().optional(),
  speechReady: z.boolean().optional(),
  preparing: z.boolean().optional(),
  listening: z.boolean().optional(),
  speaking: z.boolean().optional(),
  autoListen: z.boolean().optional(),
  openingSpoken: z.boolean().optional(),
  greetingSyncPending: z.boolean().optional(),
  turnPrefilled: z.boolean().optional(),
  processingTurn: z.boolean().optional(),
});

export type AssistantAction = z.infer<typeof assistantActionSchema>;
export type AssistantPersonality = z.infer<typeof assistantPersonalitySchema>;
export type PromptDeltaChunk = z.infer<typeof promptDeltaChunkSchema>;
export type {
  FavoritePage,
  HousingRequirement,
  LastIteration,
  SaludoState,
  SessionSnapshot,
  SnapshotUpdated,
};
export type AssistantResponse = z.infer<typeof assistantResponseSchema>;
export type PreparePayload = z.infer<typeof preparePayloadSchema>;
export type ReadyPayload = z.infer<typeof readyPayloadSchema>;
export type IntroducePayload = z.infer<typeof introducePayloadSchema>;
export type InteractPayload = z.infer<typeof interactPayloadSchema>;
export type ListenPayload = z.infer<typeof listenPayloadSchema>;
export type StopListeningPayload = z.infer<typeof stopListeningPayloadSchema>;
export type ListeningPayload = z.infer<typeof listeningPayloadSchema>;
export type PresentedPayload = z.infer<typeof presentedPayloadSchema>;
export type RespondedPayload = z.infer<typeof respondedPayloadSchema>;
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;
