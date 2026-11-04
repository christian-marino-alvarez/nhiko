import { z } from 'zod';

export const assistantActionTypeSchema = z.enum([
  'present',
  'listen',
  'analyze_listing',
  'compare_listings',
  'filter_search',
  'navigate',
]);

export const assistantActionSchema = z.object({
  type: assistantActionTypeSchema.describe(
    'Identificador semántico de la acción que el asistente Nhiko debe realizar',
  ),
  target: z
    .string()
    .optional()
    .describe('Elemento, recurso o destino sobre el que recae la acción'),
});

export const assistantResponseSchema = z.object({
  speakText: z
    .string()
    .min(1)
    .describe(
      'Texto que Nhiko pronunciará a través de speechSynth y mostrará en la ventana Picture-in-Picture, redactado en primera persona en el idioma del usuario con tono sereno, cauto, minucioso y empático',
    ),
  actions: z
    .array(assistantActionSchema)
    .describe(
      'Lista ordenada de acciones que el asistente Nhiko debe ejecutar junto con su respuesta hablada',
    ),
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
    deviceId: z.string().optional(),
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
  deviceId: z.string().optional(),
});

export const presentedPayloadSchema = z.object({
  speakText: z.string().min(1),
  actions: z.array(assistantActionSchema),
  userText: z.string().optional(),
  heading: z.string().min(1),
  presentation: z.string().min(1),
  language: z.string().optional(),
});

export const respondedPayloadSchema = z.object({
  speakText: z.string().min(1),
  actions: z.array(assistantActionSchema),
  userText: z.string().optional(),
  language: z.string().optional(),
});

export const errorPayloadSchema = z.object({
  error: z.string().min(1),
  context: z.unknown().optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  source: z.string().optional(),
  status: z.string().optional(),
  context: z.string().optional(),
  language: z.string().optional(),
  deviceId: z.string().optional(),
  imagination: z.number().optional(),
  userText: z.string().optional(),
  speakText: z.string().optional(),
  actions: z.array(assistantActionSchema).optional(),
  heading: z.string().optional(),
  presentation: z.string().optional(),
});

export type AssistantAction = z.infer<typeof assistantActionSchema>;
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
