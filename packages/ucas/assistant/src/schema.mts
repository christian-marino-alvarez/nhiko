import { z } from 'zod';
import {
  sessionTurnSchema as assistantTurnSchema,
  sessionWorkflowStateNameSchema,
} from '@nhiko/capability-session-memory/schema';
import { ALL_ASSISTANT_STATUSES } from './constants.mjs';

export { assistantTurnSchema, sessionWorkflowStateNameSchema };

export const assistantStatusSchema = z.enum(
  ALL_ASSISTANT_STATUSES as [string, ...string[]],
);

export const assistantDownloadPayloadSchema = z.object({
  model: z.string().optional(),
});

export const assistantPreparePayloadSchema = z.object({
  language: z.string().optional(),
  systemInstruction: z.string().optional(),
});

export const assistantSpeakPayloadSchema = z.object({
  text: z.string().min(1),
  voice: z.string().optional(),
  rate: z.number().positive().optional(),
});

export const assistantThinkPayloadSchema = z.object({
  prompt: z.string().min(1),
  context: z.record(z.string(), z.unknown()).optional(),
});

export const assistantWaitPayloadSchema = z.object({
  reason: z.string().optional(),
});

export const assistantTypePayloadSchema = z.object({
  text: z.string(),
});

export const assistantListenPayloadSchema = z.object({
  language: z.string().optional(),
  continuous: z.boolean().optional(),
  deviceId: z.string().optional(),
});

export const assistantStatusResultSchema = z.object({
  status: assistantStatusSchema,
  timestamp: z.number(),
});

export const assistantSpeakResultSchema = z.object({
  text: z.string(),
  status: z.enum(['speaking', 'spoken']),
});

export const assistantThinkResultSchema = z.object({
  prompt: z.string(),
  result: z.string().optional(),
  status: z.enum(['thinking', 'thought']),
});

export const assistantTypeResultSchema = z.object({
  text: z.string(),
  status: z.enum(['typing', 'typed']),
});

export const assistantListenResultSchema = z.object({
  status: z.enum(['listening', 'listened']),
  language: z.string().optional(),
  transcript: z.string().optional(),
});

export const assistantConfigurePayloadSchema = z.object({
  intent: z.enum(['auto', 'fast', 'conversational', 'reasoning', 'tooling', 'private']).optional(),
  policy: z.enum(['auto', 'local-only', 'local-first', 'remote-only']).optional(),
  systemInstruction: z.string().optional(),
  language: z.string().optional(),
});

export const assistantCheckSuitabilityPayloadSchema = z.object({}).optional();

export const assistantSuitabilityResultSchema = z.object({
  score: z.string(),
  isLocalFeasible: z.boolean(),
  promptApiStatus: z.string(),
  hasWebGpu: z.boolean(),
  ramGb: z.number(),
  freeStorageMb: z.number(),
  recommendation: z.string(),
});

export const assistantAppendPayloadSchema = z.object({
  content: z.string().min(1),
  role: z.enum(['system', 'user', 'assistant']).optional(),
});

export const assistantProgressResultSchema = z.object({
  percentage: z.number().min(0).max(100),
  loaded: z.number().optional(),
  total: z.number().optional(),
});

export const assistantAvailableResultSchema = z.object({
  available: z.boolean(),
  status: z.string(),
  isLocalFeasible: z.boolean().optional(),
});

export const assistantStreamResultSchema = z.union([
  z.object({
    stream: z.instanceof(ReadableStream),
  }),
  z.object({
    chunk: z.string(),
    accumulated: z.string(),
    done: z.boolean(),
  }),
]);

export const assistantCallResultSchema = z.object({
  callId: z.string(),
  name: z.string().optional(),
  args: z.record(z.string(), z.unknown()).optional(),
  tool: z.string(),
  arguments: z.record(z.string(), z.unknown()),
  supported: z.boolean().default(true),
  rawCallText: z.string().optional(),
});

export const assistantResponseResultSchema = z.object({
  speakText: z.string(),
  status: assistantStatusSchema,
  call: assistantCallResultSchema.optional(),
});

export const assistantErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

export const rulesSchema = z.object({
  assistantName: z
    .string()
    .default('Nhiko')
    .describe('Nombre propio con el que se reconoce la presencia conversacional'),
  role: z
    .string()
    .describe('Identidad y cometido ontológico fundamental del agente'),
  attitude: z
    .string()
    .optional()
    .describe('Actitud práctica, franqueza y criterio protector hacia el comprador'),
  tone: z
    .string()
    .describe('Postura vivencial, tesitura afectiva y grado de proximidad humana'),
  style: z
    .string()
    .optional()
    .describe('Estilo comunicativo y forma directa de analizar viviendas y ofertas'),
  rules: z
    .array(z.string())
    .describe('Principios cognitivos invariantes que rigen el discernimiento y la elocución'),
  limits: z
    .array(z.string())
    .describe('Fronteras y restricciones ontológicas infranqueables'),
  tools: z
    .array(
      z.object({
        name: z.string().describe('Identificador de la capacidad operativa'),
        description: z.string().describe('Propósito pragmático de la herramienta'),
        parameters: z.record(z.string(), z.unknown()).describe('Parámetros constitutivos'),
      }),
    )
    .default([])
    .describe('Capacidades operativas WebMCP disponibles'),
});

export const sessionSchema = z.object({
  id: z.string(),
  goal: z.string(),
  navigationSessionId: z.string().nullable().optional(),
  status: sessionWorkflowStateNameSchema,
  workflow: z.record(z.string(), z.unknown()).optional(),
  timestamp: z.number(),
  summary: z.string().optional(),
  dialogs: z.array(assistantTurnSchema).default([]),
});

export const conversationalStateSchema = z
  .object({
    hasIntroduced: z
      .boolean()
      .describe(
        'Ya te has presentado al usuario previamente en este diálogo (hasIntroduced = true). Tienes TERMINANTEMENTE PROHIBIDO volver a decir "Hola", "Soy Niko" o presentarte de nuevo en cualquier turno posterior. Responde directamente in medias res o ejecuta la acción requerida.',
      ),
  })
  .describe('Directivas ontológicas de progresión y estado conversacional.');

export type ConversationalState = z.infer<typeof conversationalStateSchema>;

export const contextualRulesSchema = z
  .object({
    hasIntroduced: z
      .string()
      .describe(
        'Ya te has presentado al usuario previamente en este diálogo (hasIntroduced = true). Tienes TERMINANTEMENTE PROHIBIDO volver a saludar o presentarte de nuevo en cualquier turno posterior. Responde directamente in medias res o ejecuta la acción requerida.',
      ),
    domainBoundary: z
      .string()
      .describe(
        'Directiva estricta de límites temáticos: Tu único cometido es asesorar y hablar sobre la compra y venta de viviendas. Si el usuario te pregunta por cualquier tema ajeno al sector inmobiliario, declina con calidez y cercanía reconduciendo siempre la conversación hacia la búsqueda o consulta de viviendas.',
      ),
  })
  .describe('Reglas y directivas contextuales dinámicas gobernadas mediante esquemas ontológicos.');

export type ContextualRules = z.infer<typeof contextualRulesSchema>;

export function getContextualRule(rule: keyof typeof contextualRulesSchema.shape): string {
  return contextualRulesSchema.shape[rule].description ?? '';
}

export const ASSISTANT_FEEDBACK_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    speech: {
      type: 'string',
      description:
        'Locución oral breve y natural (1-2 frases, máximo 220 caracteres), sin markdown, repeticiones ni etiquetas técnicas',
    },
  },
  required: ['speech'],
  additionalProperties: false,
};

export interface ResolveContextualSystemInstructionOptions {
  baseInstruction?: string;
  hasIntroduced?: boolean;
}

export function resolveContextualSystemInstruction(
  options: ResolveContextualSystemInstructionOptions,
): string {
  let contextual = options.baseInstruction ?? '';

  if (options.hasIntroduced) {
    const rule =
      conversationalStateSchema.shape.hasIntroduced.description ??
      getContextualRule('hasIntroduced');
    contextual += `\n\n[ESTADO CONVERSACIONAL CRÍTICO]:\n${rule}`;
  }

  return contextual;
}
