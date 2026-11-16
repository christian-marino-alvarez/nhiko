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
  tone: z
    .string()
    .describe('Postura vivencial, tesitura afectiva y grado de proximidad humana'),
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
  time: z
    .string()
    .describe('Momento cronológico de la interacción para anclaje situacional'),
  lastDialog: z
    .object({
      user: z.string().describe('Manifestación receptada del interlocutor'),
      assistant: z.string().describe('Respuesta expresada por el asistente'),
    })
    .nullable(),
  summary: z
    .string()
    .describe('Comprensión acumulada de la realidad vital, anhelos y situación del interlocutor'),
  goal: z
    .string()
    .describe('Propósito vivo orientativo de la interacción compartida'),
  actionsDone: z
    .array(
      z.object({
        action: z.string().describe('Determinación ejecutada'),
        timestamp: z.string().describe('Instante de ocurrencia'),
        result: z.string().optional().describe('Desenlace observado'),
      }),
    )
    .default([])
    .describe('Registro histórico de intervenciones para continuidad causal sin reiteraciones'),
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

export const assistantTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string(),
  timestamp: z.number(),
});

export const persistedAssistantMemorySchema = z.object({
  summary: z.string().optional(),
  turns: z.array(assistantTurnSchema),
  updatedAt: z.number(),
});

export const assistantIntentSchema = z.object({
  proposito: z
    .string()
    .describe('Objetivo general que persigue el usuario al navegar o interactuar con la página'),
  intencion: z
    .string()
    .describe('Acción operativa concreta deseada (abrir web, buscar, pulsar elemento, rellenar formulario, etc.)'),
  context: z
    .string()
    .describe('Detalles, URL o sitio, consulta de búsqueda, elemento objetivo o valores indicados'),
});

export const assistantActionItemSchema = z.object({
  name: z.string().describe('Nombre canónico de la herramienta operativa a invocar'),
  args: z.record(z.string(), z.unknown()).default({}).describe('Argumentos estructurados conforme al inputSchema de la herramienta'),
});

export const assistantResponseSchema = z.object({
  // ⚠️ CRÍTICO: speech en primer lugar para streaming instantáneo con Piper VITS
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
  navigation_intent: assistantIntentSchema
    .nullable()
    .default(null)
    .describe('Intención explícita de navegación web, búsqueda online o interacción con la página para Navigation UCA, o null si no hay navegación'),
});

/**
 * Esquema JSON canónico para fases previas al modo exploración (onboarding / setup).
 * Restringe la salida exclusivamente a `speech` y `chat` sin habilitar `actions` / tools.
 */
export const ASSISTANT_ONBOARDING_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    speech: {
      type: 'string',
      description: 'Habla oral limpia sin markdown ni cifras',
    },
    chat: {
      type: 'string',
      description: 'Resumen visual conciso en Markdown',
    },
  },
  required: ['speech', 'chat'],
  additionalProperties: false,
};

export interface AssistantToolConstraintDescriptor {
  name: string;
  inputSchema: Record<string, unknown>;
}

/**
 * Construye el JSON Schema estricto compatible con el compilador C++ GBNF de Chromium Prompt API
 * para la respuesta conversacional de Assistant (`speech`, `chat`, `navigation_intent`).
 */
export function buildAssistantResponseJsonSchema(
  _tools: readonly AssistantToolConstraintDescriptor[] = [],
): Record<string, unknown> {
  const intentObjectSchema: Record<string, unknown> = {
    type: 'object',
    properties: {
      proposito: {
        type: 'string',
        description: 'Meta de navegación web o interacción en el navegador solicitada por el usuario',
      },
      intencion: {
        type: 'string',
        description: 'Acción operativa de navegación web concreta (ej: abrir web, buscar viviendas online, hacer clic, rellenar formulario)',
      },
      context: {
        type: 'string',
        description:
          'Todos los datos concretos conocidos de la petición y charla previa: nombres de portales o URLs mencionados (ej. Fotocasa, pisos.com, idealista), localidad, habitaciones, baños, superficie, presupuesto o texto de botón/campo, sin resumirlos en términos vagos',
      },
    },
    required: ['proposito', 'intencion', 'context'],
    additionalProperties: false,
  };

  return {
    type: 'object',
    properties: {
      speech: {
        type: 'string',
        description:
          'Locución oral fluida en primera persona con duración mínima de tres segundos al hablar (dos frases, doce a veinticuatro palabras) sin markdown ni cifras',
      },
      chat: {
        type: 'string',
        description:
          'Reflejo visual breve en Markdown del mismo mensaje, intención y datos de speech, escribiendo todas las cantidades y precios en dígitos (ej. 4 habitaciones, 2 baños, 350.000 €) y nunca con letra, sin añadir criterios ni cambiar de persona',
      },
      navigation_intent: {
        anyOf: [{ type: 'null' }, intentObjectSchema],
      },
    },
    required: ['speech', 'chat', 'navigation_intent'],
    additionalProperties: false,
  };
}

/**
 * Esquema JSON base de respaldo para `responseConstraint` en modo exploración.
 */
export const ASSISTANT_RESPONSE_JSON_SCHEMA: Record<string, unknown> =
  buildAssistantResponseJsonSchema([]);

/**
 * Esquema JSON estricto para turnos de resumen tras `navigation.page-ready`.
 * Mantiene la forma tripartita en caché KV pero fuerza físicamente `navigation_intent: null`
 * mediante la gramática GBNF para impedir bucles de re-búsqueda automática.
 */
export const ASSISTANT_FEEDBACK_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    ...(ASSISTANT_RESPONSE_JSON_SCHEMA.properties as Record<string, unknown>),
    navigation_intent: {
      type: 'null',
    },
  },
  required: ['speech', 'chat', 'navigation_intent'],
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



