import { z } from 'zod';
import { ALL_ASSISTANT_STATUSES } from './constants.mjs';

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

export const workflowStateNameDescriptionsSchema = z.object({
  analize: z
    .string()
    .describe(
      'Evaluar la petición, recoger o consultar requisitos y datos estructurados del usuario sin navegar ni interactuar con controles de página',
    ),
  speak: z
    .string()
    .describe(
      'Comunicar, explicar o responder al usuario con la información ya disponible en el contexto o página visible sin ejecutar herramientas',
    ),
  navigate: z
    .string()
    .describe(
      'Iniciar o refinar una búsqueda web, abrir un destino externo o gestionar pestañas del navegador usando los requisitos validados',
    ),
  interaction: z
    .string()
    .describe(
      'Interactuar con los elementos de la página activa actual o abrir y consultar el detalle de un resultado concreto ya visible en ella',
    ),
});

export const workflowStateNameSchema = z
  .enum(['analize', 'speak', 'navigate', 'interaction'])
  .describe('Nombre canónico de estado del workflow: analize | speak | navigate | interaction');

export const workflowStateStatusSchema = z
  .enum(['pending', 'ready', 'done', 'blocked'])
  .describe('Estado de validación de requirements y cumplimiento de goal: pending | ready | done | blocked');

export const workflowStateSchema = z
  .object({
    name: workflowStateNameSchema.describe(
      'Nombre del estado actual dentro de stateName (analize | speak | navigate | interaction)',
    ),
    status: workflowStateStatusSchema,
    transition: workflowStateNameSchema
      .nullable()
      .describe(
        'stateName destino diferente de name para el siguiente paso tras validar requirements y respetar limits; null si permanece en name',
      ),
    goal: z
      .string()
      .describe('Objetivo que debe cumplirse en el estado definido en name'),
    requirements: z
      .array(z.string())
      .describe(
        'Lista obligatoria de ítems que deben cumplirse para conseguir goal; no puede cumplirse goal sin validar que requirements se han cumplido',
      ),
    limits: z
      .array(z.string())
      .describe(
        'Límites de actuación en name; determina las restricciones del estado para cumplir goal',
      ),
    tools: z
      .array(z.string())
      .describe('Lista de herramientas autorizadas dentro de limits para cumplir goal'),
  })
  .refine((s) => s.transition === null || s.transition !== s.name, {
    message: 'transition no puede ser igual a name; usa null si permanece en el estado actual',
  });

export const workflowStateTurnSchema = z
  .object({
    name: workflowStateNameSchema.describe(
      'Nombre del estado actual dentro de stateName (analize | speak | navigate | interaction)',
    ),
    status: workflowStateStatusSchema,
    transitionAvailable: z
      .boolean()
      .describe(
        'true cuando ya exista intención accionable, criterios suficientes para operar o el usuario cierre la recogida de preferencias o pida avanzar; false solo si falta un dato imprescindible y debes permanecer en name',
      ),
    transition: workflowStateNameSchema
      .nullable()
      .describe(
        'stateName destino diferente de name cuando transitionAvailable es true; null cuando transitionAvailable es false',
      ),
  })
  .refine((s) => s.transition === null || s.transition !== s.name, {
    message: 'transition no puede ser igual a name; usa null si permanece en el estado actual',
  });

export const workflowStateMachineSchema = z.object({
  current: workflowStateNameSchema,
  states: z.object({
    analize: workflowStateSchema,
    speak: workflowStateSchema,
    navigate: workflowStateSchema,
    interaction: workflowStateSchema,
  }),
});

export type WorkflowStateName = z.infer<typeof workflowStateNameSchema>;
export type WorkflowStateStatus = z.infer<typeof workflowStateStatusSchema>;
export type WorkflowState = z.infer<typeof workflowStateSchema>;
export type WorkflowStateTurn = z.infer<typeof workflowStateTurnSchema>;
export type WorkflowStateMachine = z.infer<typeof workflowStateMachineSchema>;

/**
 * Compila la definición del schema y estados estáticos de la máquina de estados para SystemPrompt
 * leyendo exclusivamente los `.describe()` de Zod sin duplicar descripciones.
 */
export function formatWorkflowSchemaForSystemPrompt(
  states?: WorkflowStateMachine['states'],
): string {
  const nameShapes = workflowStateNameDescriptionsSchema.shape;
  const stateShapes = workflowStateSchema.shape;
  const stateNamesList = (Object.keys(nameShapes) as Array<keyof typeof nameShapes>)
    .map((key) => `  - ${key}: ${nameShapes[key].description ?? ''}`)
    .join('\n');
  const fieldsList = (Object.keys(stateShapes) as Array<keyof typeof stateShapes>)
    .map((key) => `  - ${key}: ${stateShapes[key].description ?? ''}`)
    .join('\n');

  const lines = [
    '[SCHEMA DE MÁQUINA DE ESTADOS DEL WORKFLOW]:',
    '- stateName (valores válidos):',
    stateNamesList,
    '- Campos obligatorios de cada estado:',
    fieldsList,
  ];

  if (states) {
    const stateDefs = (Object.keys(states) as WorkflowStateName[]).map((key) => {
      const def = states[key];
      return `  - ${def.name}: goal="${def.goal}" | requirements=${JSON.stringify(def.requirements)} | limits=${JSON.stringify(def.limits)}`;
    });
    lines.push('[DEFINICIÓN DE ESTADOS DEL WORKFLOW]:', ...stateDefs);
  }

  return lines.join('\n');
}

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
  id: z.string().optional(),
  goal: z.string().optional(),
  navigationSessionId: z.string().nullable().optional(),
  status: workflowStateNameSchema.optional(),
  workflow: workflowStateMachineSchema.optional(),
  timestamp: z.number().optional(),
  summary: z.string().optional(),
  dialogs: z.array(assistantTurnSchema).optional(),
  turns: z.array(assistantTurnSchema).optional(),
  updatedAt: z.number().optional(),
});

export const assistantIntentSchema = z.object({
  domain: z
    .enum(['navigation', 'page_interaction', 'user_data', 'report', 'mixed'])
    .optional(),
  purpose: z
    .string()
    .describe('Propósito operativo o comunicativo concreto del turno (siempre presente)'),
  context: z
    .string()
    .describe('Contexto completo y detalles concretos asociados a ese propósito'),
});

export const assistantActionItemSchema = z.object({
  name: z.string().describe('Nombre canónico de la herramienta operativa a invocar'),
  args: z.record(z.string(), z.unknown()).default({}).describe('Argumentos estructurados conforme al inputSchema de la herramienta'),
});

export const assistantResponseSchema = z.object({
  sessionId: z.string().describe('Identificador de la sesión activa del asistente'),
  // ⚠️ CRÍTICO: speech antes de chat para streaming instantáneo con Piper VITS
  speech: z
    .string()
    .describe(
      'Habla oral natural en una o dos oraciones con grupos fónicos separados por comas, cifras en letras y sin paréntesis ni sintaxis visual',
    ),
  chat: z
    .string()
    .describe(
      'Resumen visual cercano de una o dos frases claras con cifras normales, sin viñetas ni informes técnicos',
    ),
  state: workflowStateTurnSchema.describe(
    'Estado seleccionado tras evaluar [MAQUINA DE ESTADOS], validar requirements y respetar limits',
  ),
  timestamp: z.number().describe('Marca de tiempo Unix en milisegundos del turno'),
});

export interface AssistantToolConstraintDescriptor {
  name: string;
  inputSchema: Record<string, unknown>;
}

/**
 * Construye el JSON Schema estricto compatible con el compilador C++ GBNF de Chromium Prompt API
 * para la respuesta conversacional de Assistant (`sessionId`, `speech`, `chat`, `state`, `timestamp`).
 */
export function buildAssistantResponseJsonSchema(
  _tools: readonly AssistantToolConstraintDescriptor[] = [],
): Record<string, unknown> {
  const stateShapes = workflowStateSchema.shape;
  const turnShapes = workflowStateTurnSchema.shape;
  const stateObjectSchema: Record<string, unknown> = {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        enum: ['analize', 'speak', 'navigate', 'interaction'],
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
            enum: ['analize', 'speak', 'navigate', 'interaction'],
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
      speech: {
        type: 'string',
        description:
          'Locución oral directa y cercana en primera persona (14-26 palabras en 2-3 cláusulas con comas, sin saludos huecos ni markdown; cifras, plantas y porcentajes en palabras, siglas y unidades habladas)',
      },
      chat: {
        type: 'string',
        description:
          'Reflejo visual breve en 1-2 líneas del mismo mensaje de speech, sin viñetas ni claves JSON; escribe cifras en dígitos solo si ya aparecen en speech y nunca inventes precios ni números',
      },
      state: stateObjectSchema,
      timestamp: {
        type: 'number',
        description: 'Marca de tiempo numérica del turno',
      },
    },
    required: ['sessionId', 'speech', 'chat', 'state', 'timestamp'],
    additionalProperties: false,
  };
}

/**
 * Esquema JSON único de respuesta estructurada de Assistant (`responseConstraint`).
 */
export const ASSISTANT_RESPONSE_JSON_SCHEMA: Record<string, unknown> =
  buildAssistantResponseJsonSchema([]);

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



