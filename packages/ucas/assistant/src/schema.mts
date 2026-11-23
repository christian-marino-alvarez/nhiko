import { z } from 'zod';
import { ALL_ASSISTANT_STATUSES } from './constants.mjs';
import {
  workflowStateNameDescriptionsSchema,
  workflowStateNameSchema,
  workflowStateStatusSchema,
  workflowStateSchema,
  workflowStateTurnSchema,
  workflowStateMachineSchema,
  formatWorkflowSchemaForSystemPrompt,
} from '@nhiko/capability-workflow/schema';
import type {
  WorkflowStateName,
  WorkflowStateStatus,
  WorkflowState,
  WorkflowStateTurn,
  WorkflowStateMachine,
} from '@nhiko/capability-workflow/types';

export {
  workflowStateNameDescriptionsSchema,
  workflowStateNameSchema,
  workflowStateStatusSchema,
  workflowStateSchema,
  workflowStateTurnSchema,
  workflowStateMachineSchema,
  formatWorkflowSchemaForSystemPrompt,
};
export type {
  WorkflowStateName,
  WorkflowStateStatus,
  WorkflowState,
  WorkflowStateTurn,
  WorkflowStateMachine,
};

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

// ============================================================================
// Cognitive Session & Structured Output Schemas (Gemini Nano GBNF & WebMCP)
// ============================================================================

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

export const assistantTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string(),
  timestamp: z.number(),
});

export const sessionSchema = z.object({
  id: z.string(),
  goal: z.string(),
  navigationSessionId: z.string().nullable().optional(),
  status: workflowStateNameSchema,
  workflow: workflowStateMachineSchema.optional(),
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

/**
 * Esquema ontológico para directivas y reglas contextuales dinámicas gobernadas mediante `.describe()`.
 * Centraliza las directivas cognitivas inyectadas en tiempo real según el estado de la sesión.
 */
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

export const persistedAssistantMemorySchema = z.object({
  id: z.string(),
  goal: z.string(),
  navigationSessionId: z.string().nullable(),
  status: workflowStateNameSchema,
  workflow: workflowStateMachineSchema.nullable().default(null),
  timestamp: z.number(),
  summary: z.string().nullable().default(null),
  dialogs: z.array(assistantTurnSchema),
});

export const assistantResponseSchema = z.object({
  sessionId: z.string().describe('Identificador de la sesión activa del asistente'),
  // ⚠️ CRÍTICO: state antes de speech para decidir transición antes de hablar y emitir confirmación breve sin preguntas en turnos de acción; speech sigue antes de chat para streaming instantáneo con Piper VITS
  state: workflowStateTurnSchema.describe(
    'Estado seleccionado tras evaluar [MAQUINA DE ESTADOS], validar requirements y respetar limits',
  ),
  speech: z
    .string()
    .describe(
      'Habla oral natural sin sintaxis visual ni paréntesis: si state.transitionAvailable es true hacia navigate o interaction, responde SOLO con 1 frase breve declarativa (5-10 palabras) confirmando la acción sin preguntas y sin mencionar Google; si no, 1-2 oraciones con grupos fónicos separados por comas',
    ),
  chat: z
    .string()
    .describe(
      'Resumen visual cercano alineado con speech y cifras normales, sin viñetas ni informes técnicos; sin preguntas si state.transitionAvailable es true hacia navigate o interaction',
    ),
  requirements: z
    .object({
      operation: z.enum(['buy', 'rent', 'new_build', 'investment']).nullable(),
      buildingType: z.enum(['new_build', 'resale', 'indifferent']).nullable(),
      propertyTypes: z.array(z.string()),
      zones: z.array(z.string()),
      minPrice: z.number().nullable(),
      maxPrice: z.number().nullable(),
      minRooms: z.number().nullable(),
      minBathrooms: z.number().nullable(),
      minAreaM2: z.number().nullable(),
      minFloor: z.number().nullable(),
      mustHave: z.array(z.string()),
      dealBreakers: z.array(z.string()),
      lifestyleNotes: z.string().nullable(),
      newBuild: z
        .object({
          constructionPhase: z
            .enum(['off_plan', 'under_construction', 'key_ready'])
            .nullable(),
          maxDeliveryYear: z.number().nullable(),
          energyRating: z.string().nullable(),
          includesGarageAndStorage: z.boolean().nullable(),
          commonAmenities: z.array(z.string()),
        })
        .nullable(),
      resale: z
        .object({
          condition: z.enum(['renovated', 'good', 'needs_renovation']).nullable(),
          maxRenovationBudget: z.number().nullable(),
          minYearBuilt: z.number().nullable(),
          requiresElevator: z.boolean().nullable(),
          iteAndDerramasClean: z.boolean().nullable(),
          orientation: z.string().nullable(),
        })
        .nullable(),
    })
    .describe(
      'Requisitos inmobiliarios inferidos desde la petición del usuario (todos los campos obligatorios; null en escalares y [] en listas si no se mencionan; newBuild o resale en null si no aplican)',
    ),
  timestamp: z.number().describe('Marca de tiempo Unix en milisegundos del turno'),
});

export interface AssistantToolConstraintDescriptor {
  name: string;
  inputSchema: Record<string, unknown>;
}

export interface BuildAssistantResponseSchemaOptions {
  allowedStates?: readonly WorkflowStateName[];
}

/**
 * Construye el JSON Schema estricto compatible con el compilador C++ GBNF de Chromium Prompt API
 * para la respuesta conversacional de Assistant (`sessionId`, `speech`, `chat`, `state`, `timestamp`).
 */
export function buildAssistantResponseJsonSchema(
  _tools: readonly AssistantToolConstraintDescriptor[] = [],
  options: BuildAssistantResponseSchemaOptions = {},
): Record<string, unknown> {
  const allowedStateNames: string[] =
    options.allowedStates && options.allowedStates.length > 0
      ? [...options.allowedStates]
      : ['analize', 'speak', 'navigate', 'interaction'];
  const stateShapes = workflowStateSchema.shape;
  const turnShapes = workflowStateTurnSchema.shape;
  const stateObjectSchema: Record<string, unknown> = {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        enum: allowedStateNames,
        description: stateShapes.name.description,
      },
      status: {
        type: 'string',
        enum: ['pending', 'ready', 'done', 'blocked'],
        description: stateShapes.status.description,
      },
      transitionAvailable: {
        type: 'boolean',
        description: turnShapes.transitionAvailable.description,
      },
      transition: {
        anyOf: [
          {
            type: 'string',
            enum: allowedStateNames,
          },
          { type: 'null' },
        ],
        description: turnShapes.transition.description,
      },
    },
    required: ['name', 'status', 'transitionAvailable', 'transition'],
    additionalProperties: false,
  };

  return {
    type: 'object',
    properties: {
      sessionId: {
        type: 'string',
        description: 'El mismo sessionId recibido en [SESIÓN DE ASISTENTE]',
      },
      state: stateObjectSchema,
      speech: {
        type: 'string',
        description:
          'Locución oral directa en español sin markdown ni símbolos (€, m², %; escribe dígitos + unidad hablada como "450.000 euros"). Si state.transitionAvailable es true hacia "navigate" o "interaction", usa SOLO 1 frase breve declarativa (5-10 palabras) confirmando la acción actual, SIN preguntas ni mencionar Google; si no, 14-22 palabras en 2 cláusulas con comas',
      },
      chat: {
        type: 'string',
        description:
          'Texto visual breve en español alineado con speech para mostrar en pantalla (siempre palabras reales, nunca "0" ni números sueltos; sin preguntas si state.transitionAvailable es true hacia navigate o interaction)',
      },
      requirements: {
        type: 'object',
        description:
          'Requisitos inmobiliarios inferidos de la petición del usuario (todos los campos obligatorios; usa null en escalares, [] en listas, y deja newBuild o resale en null si no aplica)',
        properties: {
          operation: {
            anyOf: [
              { type: 'null' },
              { type: 'string', enum: ['buy', 'rent', 'new_build', 'investment'] },
            ],
            description:
              'Use null unless explicitly stated. ONLY use "rent" if the user explicitly mentions renting (alquiler/alquilar); NEVER default to "rent" on purchases or new_build. Use "buy" for purchasing (compra/comprar or purchase budget), "new_build" only for explicit new-build operation, "investment" for investing.',
          },
          buildingType: {
            anyOf: [
              { type: 'null' },
              { type: 'string', enum: ['new_build', 'resale', 'indifferent'] },
            ],
            description:
              'Canonical code ONLY: "new_build" if user asks for obra nueva / promoción / a estrenar, "resale" ONLY if segunda mano / a reformar, "indifferent" if explicit, otherwise null. NEVER emit "resale" when operation is "new_build".',
          },
          propertyTypes: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Tipos de inmueble explícitos en el idioma de la sesión ("piso", "ático", "dúplex", "casa", "chalet"); NUNCA pongas "parcela" o "parcel" por "parcela de garaje" (eso es "garaje" en mustHave), NUNCA lo dejes [] si mencionó piso/vivienda/casa y NUNCA uses inglés ("apartment", "house", "parcel") si la sesión es español',
          },
          zones: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Ciudades, barrios o zonas concretas sin duplicados ni términos genéricos vacíos como "Alrededores", en el idioma de la sesión, o [] si no se mencionan',
          },
          minPrice: {
            anyOf: [{ type: 'null' }, { type: 'number' }],
            description:
              'Presupuesto mínimo estricto (> 0) en euros solo si indica mínimo explícito; NUNCA pongas 0 y usa null si solo indica máximo o no menciona mínimo',
          },
          maxPrice: {
            anyOf: [{ type: 'null' }, { type: 'number' }],
            description:
              'Presupuesto máximo en euros elegido por el usuario (> 0), o null si no lo menciona; NUNCA pongas importes negados o descartados (p. ej. "no de un millón")',
          },
          minRooms: {
            anyOf: [{ type: 'null' }, { type: 'number' }],
            description: 'Número mínimo de habitaciones (> 0), o null si no se menciona',
          },
          minBathrooms: {
            anyOf: [{ type: 'null' }, { type: 'number' }],
            description: 'Número mínimo de baños (> 0), o null si no se menciona',
          },
          minAreaM2: {
            anyOf: [{ type: 'null' }, { type: 'number' }],
            description: 'Superficie mínima en metros cuadrados (> 0), o null si no se menciona',
          },
          minFloor: {
            anyOf: [{ type: 'null' }, { type: 'number' }],
            description:
              'Altura mínima de planta entera (>= 1) SOLO si el usuario pide altura de planta; si no pide altura usa null sin inventar número',
          },
          mustHave: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Requisitos imprescindibles en el idioma de la sesión ("garaje", "terraza", "ascensor", "luminoso"; nunca uses inglés como "garage", "terrace" o "parcel"), o [] si no se mencionan',
          },
          dealBreakers: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Elementos descartados o prohibidos en el idioma de la sesión (p. ej. sin ascensor, bajo), o [] si no se mencionan',
          },
          lifestyleNotes: {
            anyOf: [{ type: 'string' }, { type: 'null' }],
            description:
              'Notas sobre estilo de vida o contexto familiar en el idioma de la sesión, o null si no se mencionan',
          },
          newBuild: {
            anyOf: [
              {
                type: 'object',
                properties: {
                  constructionPhase: {
                    anyOf: [
                      { type: 'null' },
                      {
                        type: 'string',
                        enum: ['off_plan', 'under_construction', 'key_ready'],
                      },
                    ],
                    description:
                      'ONLY use "off_plan", "under_construction", or "key_ready" when the phase is explicitly mentioned by the user; otherwise null (never guess "under_construction" just from "obra nueva")',
                  },
                  maxDeliveryYear: {
                    anyOf: [{ type: 'number' }, { type: 'null' }],
                    description: 'Año máximo de entrega o null si no se menciona',
                  },
                  energyRating: {
                    anyOf: [{ type: 'string' }, { type: 'null' }],
                    description: 'Calificación energética o aerotermia, o null si no se menciona',
                  },
                  includesGarageAndStorage: {
                    anyOf: [{ type: 'boolean' }, { type: 'null' }],
                    description: 'Si exige garaje/trastero incluidos, o null si no se menciona',
                  },
                  commonAmenities: {
                    type: 'array',
                    items: { type: 'string' },
                    description:
                      'Zonas comunes en el idioma de la sesión (p. ej. piscina, gimnasio), o [] si no se mencionan',
                  },
                },
                required: [
                  'constructionPhase',
                  'maxDeliveryYear',
                  'energyRating',
                  'includesGarageAndStorage',
                  'commonAmenities',
                ],
                additionalProperties: false,
              },
              { type: 'null' },
            ],
            description:
              'Requisitos específicos de obra nueva; null si busca segunda mano o no hay criterios específicos',
          },
          resale: {
            anyOf: [
              {
                type: 'object',
                properties: {
                  condition: {
                    anyOf: [
                      {
                        type: 'string',
                        enum: ['renovated', 'good', 'needs_renovation'],
                      },
                      { type: 'null' },
                    ],
                    description:
                      'Canonical condition code: "renovated", "good", "needs_renovation", or null if unspecified',
                  },
                  maxRenovationBudget: {
                    anyOf: [{ type: 'number' }, { type: 'null' }],
                    description: 'Presupuesto máximo de reforma en euros o null',
                  },
                  minYearBuilt: {
                    anyOf: [{ type: 'number' }, { type: 'null' }],
                    description: 'Año mínimo de construcción de la finca o null',
                  },
                  requiresElevator: {
                    anyOf: [{ type: 'boolean' }, { type: 'null' }],
                    description: 'Si exige ascensor o null si no se menciona',
                  },
                  iteAndDerramasClean: {
                    anyOf: [{ type: 'boolean' }, { type: 'null' }],
                    description: 'Si exige ITE al día y sin derramas, o null si no se menciona',
                  },
                  orientation: {
                    anyOf: [{ type: 'string' }, { type: 'null' }],
                    description:
                      'Orientación o luminosidad preferida en el idioma de la sesión, o null si no se menciona',
                  },
                },
                required: [
                  'condition',
                  'maxRenovationBudget',
                  'minYearBuilt',
                  'requiresElevator',
                  'iteAndDerramasClean',
                  'orientation',
                ],
                additionalProperties: false,
              },
              { type: 'null' },
            ],
            description:
              'Requisitos específicos de segunda mano; null si busca obra nueva o no hay criterios específicos',
          },
        },
        required: [
          'operation',
          'buildingType',
          'propertyTypes',
          'zones',
          'minPrice',
          'maxPrice',
          'minRooms',
          'minBathrooms',
          'minAreaM2',
          'minFloor',
          'mustHave',
          'dealBreakers',
          'lifestyleNotes',
          'newBuild',
          'resale',
        ],
        additionalProperties: false,
      },
      timestamp: {
        type: 'number',
        description: 'Marca de tiempo numérica del turno',
      },
    },
    required: ['sessionId', 'state', 'speech', 'chat', 'requirements', 'timestamp'],
    additionalProperties: false,
  };
}

/**
 * Esquema JSON único de respuesta estructurada de Assistant (`responseConstraint`).
 */
export const ASSISTANT_RESPONSE_JSON_SCHEMA: Record<string, unknown> =
  buildAssistantResponseJsonSchema([]);

/**
 * Compact structured response schema for setup and UI/navigation feedback turns without state/requirements GBNF overhead.
 */
export const ASSISTANT_FEEDBACK_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    sessionId: {
      type: 'string',
      description: 'Identificador activo de la sesión',
    },
    speech: {
      type: 'string',
      description:
        'Texto oral limpio para el sintetizador de voz (TTS), sin markdown ni etiquetas técnicas',
    },
    chat: {
      type: 'string',
      description:
        'Reflejo breve para mostrar en pantalla alineado con speech',
    },
    timestamp: {
      type: 'number',
      description: 'Marca de tiempo numérica del turno',
    },
  },
  required: ['sessionId', 'speech', 'chat', 'timestamp'],
  additionalProperties: false,
};

/**
 * Compact structured response schema when user speaks while Navigation has a page load pending.
 * Keeps `state` minimal (`pending` to keep waiting vs `blocked` + `transition: 'speak'` to cancel wait).
 */
export const ASSISTANT_PENDING_NAVIGATION_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    sessionId: {
      type: 'string',
      description: 'El mismo sessionId recibido en [ESPERA ACTIVA]',
    },
    speech: {
      type: 'string',
      description:
        'Locución breve pidiendo esperar un momento mientras carga la página, o confirmando cancelación si la pidió el usuario',
    },
    chat: {
      type: 'string',
      description:
        'Texto breve en español alineado con speech para mostrar en pantalla (siempre palabras reales, nunca "0")',
    },
    state: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          enum: ['navigate'],
          description: 'Estado actual durante la espera de navegación',
        },
        status: {
          type: 'string',
          enum: ['pending', 'blocked'],
          description: '"pending" para seguir esperando carga; "blocked" ÚNICAMENTE si el usuario pide cancelar o anular la búsqueda/carga',
        },
        transitionAvailable: {
          type: 'boolean',
          description: 'false mientras seguimos esperando carga; true ÚNICAMENTE si el usuario pide cancelar o anular',
        },
        transition: {
          anyOf: [{ type: 'string', enum: ['speak'] }, { type: 'null' }],
          description: 'null para seguir esperando; "speak" ÚNICAMENTE si el usuario pide cancelar o anular la búsqueda/carga',
        },
      },
      required: ['name', 'status', 'transitionAvailable', 'transition'],
      additionalProperties: false,
    },
    timestamp: {
      type: 'number',
      description: 'Marca de tiempo numérica del turno',
    },
  },
  required: ['sessionId', 'speech', 'chat', 'state', 'timestamp'],
  additionalProperties: false,
};

export interface ResolveContextualSystemInstructionOptions {
  baseInstruction?: string;
  hasIntroduced?: boolean;
}

/**
 * Resuelve las instrucciones del sistema contextuales inyectando dinámicamente las directivas
 * ontológicas gobernadas y extraídas directamente de los esquemas mediante `.describe()`.
 */
export function resolveContextualSystemInstruction(
  options: ResolveContextualSystemInstructionOptions,
): string {
  let contextual = options.baseInstruction ?? '';

  if (options.hasIntroduced) {
    const rule =
      conversationalStateSchema.shape.hasIntroduced.description ??
      getContextualRule('hasIntroduced');
    contextual +=
      `\n\n[ESTADO CONVERSACIONAL CRÍTICO]:\n` +
      `${rule}`;
  }

  return contextual;
}



