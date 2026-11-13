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

export const assistantNavigatePayloadSchema = z.object({
  url: z.string().url(),
  target: z.string().optional(),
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

export const assistantNavigateResultSchema = z.object({
  url: z.string(),
  target: z.string().optional(),
  status: z.enum(['navigating', 'navigated']),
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

export const navigationGeolocationSchema = z
  .object({
    city: z.string().optional().describe('Ciudad detectada del usuario'),
    region: z.string().optional().describe('Región o provincia detectada'),
    country: z.string().optional().describe('País detectado'),
    latitude: z.number().optional().describe('Latitud geográfica'),
    longitude: z.number().optional().describe('Longitud geográfica'),
    timezone: z.string().optional().describe('Zona horaria activa'),
    source: z
      .enum(['gps', 'browser-locale', 'portal-url', 'inferred'])
      .optional()
      .describe('Origen del dato geográfico'),
  })
  .describe(
    'Directiva de uso: Si el usuario busca viviendas cerca o sin indicar zona específica, puedes sugerir de forma sutil y natural explorar opciones en este entorno o portales relevantes de la zona. NUNCA fuerces esta ubicación en el saludo inicial ni la repitas rígidamente si el usuario menciona otra zona de interés.',
  );

export type NavigationGeolocation = z.infer<typeof navigationGeolocationSchema>;

export const navigationWindowInfoSchema = z
  .object({
    windowId: z.number().describe('ID de ventana'),
    tabId: z.number().optional().describe('ID de pestaña activa'),
    url: z.string().optional().describe('URL actual'),
    title: z.string().optional().describe('Título'),
    focused: z.boolean().optional().describe('Si la ventana tiene el foco'),
  })
  .describe(
    'Directiva: Consciencia situacional de ventanas del navegador en tiempo real. Ante preguntas sobre qué ventanas están abiertas o en foco, descríbelas basándote en esta información y usa "actions": [{"tool": "get_windows", "params": {}}] o [].',
  );

export type NavigationWindowInfo = z.infer<typeof navigationWindowInfoSchema>;

export const navigationOpenTabSchema = z
  .object({
    id: z.number().optional().describe('Identificador de la pestaña'),
    windowId: z.number().optional().describe('Identificador de la ventana contenedora'),
    url: z.string().optional().describe('URL de la pestaña'),
    title: z.string().optional().describe('Título de la página'),
    active: z.boolean().optional().describe('Si la pestaña está activa en su ventana'),
    status: z.string().optional().describe('Estado de carga de la pestaña'),
  })
  .describe(
    'Directiva: Tienes consciencia directa de estas pestañas abiertas. Si el usuario pregunta qué páginas o pestañas están abiertas, descríbeselas con naturalidad basándote en esta lista sin inventar nada y usando "actions": [{"tool": "get_tabs", "params": {}}] o "actions": []. NUNCA navegues a ninguna página ni abras enlaces ante preguntas sobre pestañas o ventanas abiertas.',
  );

export type NavigationOpenTab = z.infer<typeof navigationOpenTabSchema>;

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
 * Centraliza las directivas cognitivas inyectadas en tiempo real según el estado de la sesión, ventanas y navegación.
 */
export const contextualRulesSchema = z
  .object({
    geolocation: z
      .string()
      .describe(
        'Directiva de uso: Si el usuario busca viviendas cerca o sin indicar zona específica, puedes sugerir de forma sutil y natural explorar opciones en este entorno o portales relevantes de la zona. NUNCA fuerces esta ubicación en el saludo inicial ni la repitas rígidamente si el usuario menciona otra zona de interés.',
      ),
    hasIntroduced: z
      .string()
      .describe(
        'Ya te has presentado al usuario previamente en este diálogo (hasIntroduced = true). Tienes TERMINANTEMENTE PROHIBIDO volver a decir "Hola", "Soy Niko" o presentarte de nuevo en cualquier turno posterior. Responde directamente in medias res o ejecuta la acción requerida.',
      ),
    managedWindows: z
      .string()
      .describe(
        'Directiva: Consciencia situacional de ventanas del navegador en tiempo real. Ante preguntas sobre qué ventanas están abiertas o en foco, descríbelas basándote en esta información y usa "actions": [{"tool": "get_windows", "params": {}}] o [].',
      ),
    openTabs: z
      .string()
      .describe(
        'Directiva: Tienes consciencia directa de estas pestañas abiertas. Si el usuario pregunta qué páginas o pestañas están abiertas, descríbeselas con naturalidad basándote en esta lista sin inventar nada y usando "actions": [{"tool": "get_tabs", "params": {}}] o "actions": []. NUNCA navegues a ninguna página ni abras enlaces ante preguntas sobre pestañas o ventanas abiertas.',
      ),
    domainBoundary: z
      .string()
      .describe(
        'Directiva estricta de límites temáticos: Tu único cometido es asesorar y hablar sobre la compra y venta de pisos y viviendas. Si el usuario te pregunta por cualquier tema ajeno a la compraventa inmobiliaria (recetas, programación, deportes, etc.), declina con calidez y cercanía reconduciendo siempre la conversación a los pisos y viviendas.',
      ),
  })
  .describe('Reglas y directivas contextuales dinámicas gobernadas mediante esquemas ontológicos.');

export type ContextualRules = z.infer<typeof contextualRulesSchema>;

export function getContextualRule(rule: keyof typeof contextualRulesSchema.shape): string {
  return contextualRulesSchema.shape[rule].description ?? '';
}

export const navigationSessionSchema = z.object({
  sessionId: z.string().describe('Identificador vinculante de la sesión'),
  urlsVisited: z
    .array(z.string())
    .default([])
    .describe('Trayectoria de navegación web recorrida'),
  currentUrl: z.string().describe('Espacio web sobre el que converge la atención actual'),
  tabId: z.number().optional().describe('Identificador de la pestaña activa'),
  windowId: z.number().optional().describe('Identificador de la ventana activa del navegador'),
  geolocation: navigationGeolocationSchema.optional().describe('Contexto geográfico del usuario'),
  managedWindows: z.array(navigationWindowInfoSchema).optional().describe('Ventanas gestionadas del navegador'),
  openTabs: z.array(navigationOpenTabSchema).optional().describe('Pestañas actualmente abiertas en el navegador'),
});

export const assistantActionItemSchema = z.object({
  tool: z.string().describe('Identificador de la capacidad operativa a activar'),
  params: z.record(z.string(), z.unknown()).describe('Parámetros constitutivos de la acción'),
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
  actions: z
    .array(assistantActionItemSchema)
    .default([])
    .describe('Acciones operativas WebMCP a ejecutar cuando proceda'),
});

/**
 * Esquema JSON canónico para responseConstraint de Gemini Nano (Chrome Prompt API).
 * Formato estándar JSON Schema estricto requerido por el compilador de gramáticas GBNF en Chromium.
 */
export const ASSISTANT_RESPONSE_JSON_SCHEMA: Record<string, unknown> = {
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
    actions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          tool: { type: 'string' },
          params: {
            type: 'object',
            properties: {
              query: { type: 'string' },
              url: { type: 'string' },
              type: { type: 'string' },
              direction: { type: 'string' },
              amount: { type: 'number' },
              location: { type: 'string' },
              minRooms: { type: 'number' },
              minFloor: { type: 'number' },
              maxPrice: { type: 'number' },
            },
            additionalProperties: true,
          },
        },
        required: ['tool', 'params'],
      },
    },
  },
  required: ['speech', 'chat'],
  additionalProperties: false,
};

export interface ResolveContextualSystemInstructionOptions {
  baseInstruction?: string;
  navigationSession?: z.infer<typeof navigationSessionSchema>;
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

  const geo = options.navigationSession?.geolocation;
  if (geo?.city || geo?.region || geo?.country) {
    const locParts = [geo.city, geo.region, geo.country].filter(Boolean).join(', ');
    const rule =
      navigationGeolocationSchema.description ??
      getContextualRule('geolocation');
    contextual +=
      `\n\n[GEOLOCALIZACIÓN DEL USUARIO (suministrada por Navigation)]:\n` +
      `Ubicación detectada del usuario: ${locParts}${geo.source ? ` (origen: ${geo.source})` : ''}.\n` +
      `${rule}`;
  }

  if (options.hasIntroduced) {
    const rule =
      conversationalStateSchema.shape.hasIntroduced.description ??
      getContextualRule('hasIntroduced');
    contextual +=
      `\n\n[ESTADO CONVERSACIONAL CRÍTICO]:\n` +
      `${rule}`;
  }

  const nav = options.navigationSession;
  if (nav?.managedWindows && nav.managedWindows.length > 0) {
    const winSummary = nav.managedWindows
      .map(
        (w) =>
          `Ventana ${w.windowId}${w.focused ? ' (en foco)' : ''}${w.url ? ` con pestaña activa "${w.title || ''}" (${w.url})` : ''}`,
      )
      .join('; ');
    const rule =
      navigationWindowInfoSchema.description ??
      getContextualRule('managedWindows');
    contextual +=
      `\n\n[VENTANAS ABIERTAS EN EL NAVEGADOR]:\n` +
      `Ventanas actuales: ${winSummary}.\n` +
      `${rule}`;
  }

  if (nav?.openTabs && nav.openTabs.length > 0) {
    const relevantTabs = nav.openTabs.filter(
      (t) => t.url && !t.url.startsWith('chrome://'),
    );
    if (relevantTabs.length > 0) {
      const tabsSummary = relevantTabs
        .slice(0, 12)
        .map((t) => {
          const isNhiko = Boolean(
            t.url?.includes('app/pages/index.html') || t.title?.includes('Nhiko'),
          );
          const name = isNhiko
            ? 'Nhiko (esta aplicación/conversación)'
            : t.title || 'Sin título';
          return `ID ${t.id}${t.active ? ' [activa]' : ''}${t.windowId ? ` [Ventana ${t.windowId}]` : ''}: "${name}" (${t.url})`;
        })
        .join('\n  • ');
      const rule =
        navigationOpenTabSchema.description ??
        getContextualRule('openTabs');
      contextual +=
        `\n\n[PESTAÑAS ABIERTAS EN EL NAVEGADOR (consciencia situacional en tiempo real)]:\n` +
        `  • ${tabsSummary}\n` +
        `${rule}`;
    }
  }

  return contextual;
}



