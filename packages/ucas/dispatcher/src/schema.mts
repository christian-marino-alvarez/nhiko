import { z } from 'zod';
import { DEFAULT_INTERACTION_PAGE_TOOLS } from '@nhiko/capability-interaction-page/constants';
import {
  pageMapSchema,
  summarizeInteractionPageResultPayload,
} from '@nhiko/capability-interaction-page/schema';
import type { PageMap } from '@nhiko/capability-interaction-page/types';
import {
  formatEnumsForPrompt,
  formatJsonSchemaTemplateForPrompt,
  formatZodSchemaDescriptionsForPrompt,
  toolDescriptorSchema,
} from '@nhiko/uca-llm/schema';
import { DEFAULT_USER_DATA_TOOLS } from '@nhiko/uca-user-data/constants';
import {
  sanitizeGroundedSaveRequirementsArgs,
  summarizeUserDataResultPayload,
} from '@nhiko/uca-user-data/schema';
import {
  DISPATCHER_DEFAULT_LANGUAGE,
  DISPATCHER_ENUMS,
  DISPATCHER_EVALUATE_TURN_PURPOSE,
  DISPATCHER_INTERACTION_PAGE_TOOL_NAMES,
  DISPATCHER_NOOP_TOOL_NAME,
  DISPATCHER_PAGE_FAST_PATH_TOOLS,
  DISPATCHER_PERSISTENCE_TOOLS,
  DISPATCHER_QUERY_FAST_PATH_TOOLS,
  DISPATCHER_STORAGE_EVENTS,
  DISPATCHER_TOOL_NAMES,
  DISPATCHER_USER_DATA_TOOL_NAMES,
  DISPATCHER_ZERO_ARG_FAST_PATH_TOOLS,
} from './constants.mjs';

export const dispatcherToolNameSchema = z
  .enum(DISPATCHER_TOOL_NAMES)
  .describe('Canonical Dispatcher tool from ENUMS.DispatcherToolName.');

export const dispatcherDispatchPayloadSchema = z.object({
  requestId: z.string().optional(),
  language: z.string().optional(),
  purpose: z.string().min(1),
  context: z.object({
    context: z.record(z.string(), z.unknown()),
    state: z.record(z.string(), z.unknown()).optional(),
    tools: z.array(toolDescriptorSchema),
  }),
});

export const dispatcherCancelPayloadSchema = z
  .object({
    reason: z.string().optional(),
    preservePersistence: z.boolean().optional(),
  })
  .optional();

export const dispatcherCompletedResultSchema = z.object({
  callId: z.string(),
  requestId: z.string().optional(),
  purpose: z.string(),
  tool: dispatcherToolNameSchema,
  targetEvent: z.string(),
  args: z.record(z.string(), z.unknown()),
  state: z.record(z.string(), z.unknown()).optional(),
  result: z.record(z.string(), z.unknown()),
  summary: z.string(),
  timestamp: z.number(),
});

export const dispatcherFailedResultSchema = z.object({
  callId: z.string().optional(),
  requestId: z.string().optional(),
  purpose: z.string().optional(),
  tool: z.string().optional(),
  state: z.record(z.string(), z.unknown()).optional(),
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const dispatcherToolCallResponseSchema = z
  .object({
    tool: z
      .string()
      .describe(
        'Single key from ENUMS.DispatcherToolName authorized in TOOLS, or literal "none" when no persistence or query is needed.',
      ),
    args: z
      .record(z.string(), z.unknown())
      .describe(
        'Arguments matching TOOLS[tool].args grounded strictly in [DISPATCHER_REQUEST]; empty object {} when tool is "none".',
      ),
  })
  .describe('Raw JSON object matching RESPONSE_SCHEMA.');

export const dispatcherRulesSchema = z
  .object({
    role: z
      .string()
      .describe(
        'Stateless WebMCP tool executor structuring real-estate user-data persistence/queries and active web page interaction/inspection calls.',
      ),
    objective: z
      .string()
      .describe(
        'Select the single best tool in RESPONSE_SCHEMA from ENUMS.DispatcherToolName and TOOLS to satisfy [DISPATCHER_REQUEST].',
      ),
    rules: z
      .string()
      .describe(
        '1. Return ONLY a raw JSON object matching RESPONSE_SCHEMA. 2. Select a tool from TOOLS ONLY when userMessage explicitly provides data to save, requests stored user data, or requests an action/query on the active web page; otherwise return tool "none" with empty args {}. 3. For save_requirements, extract ONLY new or updated values stated in userMessage (use previousAssistantQuestion strictly to identify which field a bare value in userMessage answers; NEVER copy or overwrite numbers from assistantSpeech or previousAssistantQuestion when userMessage is a pure confirmation); map upper-bound budget to maxPrice and lower-bound budget to minPrice, keep canonical English enums, and never store declining or empty replies in lifestyleNotes, mustHave, or dealBreakers.',
      ),
    grounding: z
      .string()
      .describe(
        'Ground all extracted criteria, contact details, properties, appointments, and page interaction arguments strictly in [DISPATCHER_REQUEST] without inventing values or URLs.',
      ),
    limits: z
      .string()
      .describe(
        'User-data storage/query and interaction.page execution domains only. Never invent unstated defaults.',
      ),
  })
  .describe('Stateless Dispatcher role, grounding, and execution constraints.');

export const dispatcherInputPromptSchema = z
  .object({
    purpose: z.string().describe('Requested tool name or execution goal from Assistant.'),
    previousAssistantQuestion: z
      .string()
      .optional()
      .describe('Immediate prior question asked by Assistant to disambiguate short user replies.'),
    userMessage: z
      .string()
      .optional()
      .describe('Literal user utterance driving this tool call.'),
    assistantSpeech: z
      .string()
      .optional()
      .describe('Current turn confirmation spoken by Assistant clarifying resolved user facts.'),
    missing: z
      .array(z.string())
      .optional()
      .describe('MinimumRequirement keys still missing prior to this turn.'),
    activePageTitle: z
      .string()
      .optional()
      .describe('Title of the currently loaded web page when available.'),
    pageMap: z
      .record(z.string(), z.unknown())
      .optional()
      .describe(
        'Live structural map of the active web page (url, title, description, viewport, forms, inputs, menu with coordinates, buttons, links, images) used to ground interaction.page calls.',
      ),
  })
  .describe('[DISPATCHER_REQUEST] runtime payload for stateless tool execution.');

export const DISPATCHER_RULES_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  dispatcherRulesSchema,
  'DISPATCHER_RULES',
  DISPATCHER_ENUMS,
);

export const DISPATCHER_ENUMS_PROMPT_BLOCK: string = formatEnumsForPrompt(
  DISPATCHER_ENUMS,
  'ENUMS',
);

export const DISPATCHER_INPUT_SCHEMA_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  dispatcherInputPromptSchema,
  'DISPATCHER_INPUT_SCHEMA',
  DISPATCHER_ENUMS,
);

export const DISPATCHER_RESPONSE_SCHEMA_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  dispatcherToolCallResponseSchema,
  'RESPONSE_SCHEMA',
  DISPATCHER_ENUMS,
);

const USER_DATA_TOOL_NAME_SET = new Set<string>(DISPATCHER_USER_DATA_TOOL_NAMES);
const INTERACTION_PAGE_TOOL_NAME_SET = new Set<string>(DISPATCHER_INTERACTION_PAGE_TOOL_NAMES);
const PERSISTENCE_TOOL_SET = new Set<string>(DISPATCHER_PERSISTENCE_TOOLS);

const DISPATCHER_OMITTED_CONTEXT_KEYS = new Set([
  'input',
  'output',
  'state',
  'savedStorageAvailable',
  'savedStorageHint',
  'savedRequirements',
  'requirements',
]);

function resolveDispatcherLanguageKey(language?: string): 'es' | 'en' {
  const base = (language ?? DISPATCHER_DEFAULT_LANGUAGE).split('-')[0]?.toLowerCase() ?? 'es';
  return base === 'en' ? 'en' : 'es';
}

export function isUserDataTool(toolName: string): boolean {
  return USER_DATA_TOOL_NAME_SET.has(toolName.trim());
}

export function isInteractionPageTool(toolName: string): boolean {
  return INTERACTION_PAGE_TOOL_NAME_SET.has(toolName.trim());
}

export function isPersistenceTool(toolName?: string | null): boolean {
  return Boolean(toolName && PERSISTENCE_TOOL_SET.has(toolName.trim()));
}

export function resolveDispatcherTargetEvent(toolName: string): string {
  return isInteractionPageTool(toolName)
    ? DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL
    : DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL;
}

export function resolveDispatcherTools(
  incomingTools?: ReadonlyArray<z.infer<typeof toolDescriptorSchema>>,
  language?: string,
): Array<z.infer<typeof toolDescriptorSchema>> {
  const filtered = (incomingTools ?? []).filter(
    (tool) =>
      (USER_DATA_TOOL_NAME_SET.has(tool.name) &&
        tool.targetEvent === DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL) ||
      (INTERACTION_PAGE_TOOL_NAME_SET.has(tool.name) &&
        tool.targetEvent === DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL),
  );
  let resolved = filtered;

  if (resolved.length === 0) {
    const lang = resolveDispatcherLanguageKey(language);
    const userCatalog = DEFAULT_USER_DATA_TOOLS[lang] ?? DEFAULT_USER_DATA_TOOLS.es ?? [];
    const pageCatalog =
      DEFAULT_INTERACTION_PAGE_TOOLS[lang] ?? DEFAULT_INTERACTION_PAGE_TOOLS.es ?? [];
    resolved = [
      ...userCatalog
        .filter((tool) => USER_DATA_TOOL_NAME_SET.has(tool.name))
        .map((tool) => ({
          name: tool.name,
          targetEvent: DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL,
          description: tool.description,
          inputSchema: { ...(tool.inputSchema as Record<string, unknown>) },
        })),
      ...pageCatalog
        .filter((tool) => INTERACTION_PAGE_TOOL_NAME_SET.has(tool.name))
        .map((tool) => ({
          name: tool.name,
          targetEvent: DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL,
          description: tool.description,
          inputSchema: { ...(tool.inputSchema as Record<string, unknown>) },
        })),
    ];
  }

  return resolved;
}

export function resolveScopedDispatcherTools(
  tools: ReadonlyArray<z.infer<typeof toolDescriptorSchema>>,
  purpose?: string,
): ReadonlyArray<z.infer<typeof toolDescriptorSchema>> {
  const normalizedPurpose = (purpose ?? '').trim();
  const exactMatch = normalizedPurpose
    ? tools.find((tool) => tool.name === normalizedPurpose)
    : undefined;
  return exactMatch ? [exactMatch] : tools;
}

export function buildDispatcherToolsPromptBlock(
  tools: ReadonlyArray<z.infer<typeof toolDescriptorSchema>>,
): string {
  const catalog: Record<string, { description: string; args: unknown }> = {};
  for (const tool of tools) {
    const rawSchema = (tool.inputSchema ?? {}) as Record<string, unknown>;
    const hasProps =
      rawSchema.properties &&
      typeof rawSchema.properties === 'object' &&
      Object.keys(rawSchema.properties as Record<string, unknown>).length > 0;
    catalog[tool.name] = {
      description: tool.description,
      args: hasProps ? formatJsonSchemaTemplateForPrompt(rawSchema, DISPATCHER_ENUMS) : {},
    };
  }
  return `TOOLS (Authorized tools and args for this request):\n${JSON.stringify(catalog, null, 2)}`;
}

function buildScopedDispatcherEnums(
  scopedTools: ReadonlyArray<z.infer<typeof toolDescriptorSchema>>,
): Record<string, readonly string[]> {
  const names = new Set(scopedTools.map((tool) => tool.name));
  const scoped: Record<string, readonly string[]> = {
    DispatcherToolName: scopedTools.map((tool) => tool.name),
  };

  if (names.has('save_requirements')) {
    scoped.OperationType = DISPATCHER_ENUMS.OperationType;
    scoped.BuildingType = DISPATCHER_ENUMS.BuildingType;
  }
  if (names.has('save_property') || names.has('query_properties')) {
    scoped.PropertyStatus = DISPATCHER_ENUMS.PropertyStatus;
  }
  if (names.has('save_appointment') || names.has('query_appointments')) {
    scoped.AppointmentStatus = DISPATCHER_ENUMS.AppointmentStatus;
  }
  if (names.has('save_favorite_page') || names.has('query_favorite_pages')) {
    scoped.FavoritePageCategory = DISPATCHER_ENUMS.FavoritePageCategory;
  }
  if (names.has('page_scroll')) {
    scoped.ScrollDirection = DISPATCHER_ENUMS.ScrollDirection;
    scoped.ScrollBehavior = DISPATCHER_ENUMS.ScrollBehavior;
  }

  return scoped;
}

export function buildDispatcherSystemInstruction(
  scopedTools: ReadonlyArray<z.infer<typeof toolDescriptorSchema>>,
): string {
  const scopedEnums = buildScopedDispatcherEnums(scopedTools);
  return [
    DISPATCHER_RULES_PROMPT_BLOCK,
    formatEnumsForPrompt(scopedEnums, 'ENUMS'),
    buildDispatcherToolsPromptBlock(scopedTools),
    DISPATCHER_INPUT_SCHEMA_PROMPT_BLOCK,
    DISPATCHER_RESPONSE_SCHEMA_PROMPT_BLOCK,
  ].join('\n\n');
}

export function buildDispatcherToolCallJsonSchema(
  tools: ReadonlyArray<z.infer<typeof toolDescriptorSchema>>,
  purpose?: string,
): Record<string, unknown> {
  const scopedTools = resolveScopedDispatcherTools(tools, purpose);
  const allowNoop = scopedTools.length > 1 || !(purpose && scopedTools.some((t) => t.name === purpose.trim()));
  const toolNames = allowNoop
    ? [DISPATCHER_NOOP_TOOL_NAME, ...scopedTools.map((tool) => tool.name)]
    : scopedTools.map((tool) => tool.name);
  const mergedProperties: Record<string, unknown> = {};

  for (const tool of scopedTools) {
    const props = (tool.inputSchema?.properties ?? {}) as Record<string, unknown>;
    for (const [key, schemaDef] of Object.entries(props)) {
      if (!(key in mergedProperties)) {
        mergedProperties[key] = schemaDef;
      }
    }
  }

  return {
    type: 'object',
    properties: {
      tool: {
        type: 'string',
        enum: toolNames,
      },
      args: {
        type: 'object',
        properties: mergedProperties,
        additionalProperties: false,
      },
    },
    required: ['tool', 'args'],
    additionalProperties: false,
  };
}

const PURE_NOOP_TURN_REGEX =
  /^(?:si|vale|ok|okay|perfecto|genial|estupendo|de acuerdo|claro|por supuesto|adelante|hecho|bueno|no|nada|nada mas|eso es todo|listo|empieza|empieza a buscar|empecemos|busca|busca ya|buscalo|dale|venga|vamos)(?:\s+(?:si|vale|gracias|por favor|ya|ahora|busca|a buscar|empieza|empecemos|adelante|perfecto|vale|nada mas|eso es todo|por mi))*$/;

const SPANISH_NUMBER_WORDS: Readonly<Record<string, number>> = {
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiuno: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  treinta: 30,
  cuarenta: 40,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
  cien: 100,
  ciento: 100,
  doscientos: 200,
  doscientas: 200,
  trescientos: 300,
  trescientas: 300,
  cuatrocientos: 400,
  cuatrocientas: 400,
  quinientos: 500,
  quinientas: 500,
  seiscientos: 600,
  seiscientas: 600,
  setecientos: 700,
  setecientas: 700,
  ochocientos: 800,
  ochocientas: 800,
  novecientos: 900,
  novecientas: 900,
};

const RESIDUAL_FILLER_TOKENS = new Set([
  'si',
  'no',
  'pues',
  'bueno',
  'vale',
  'ok',
  'hola',
  'mira',
  'quiero',
  'busco',
  'necesito',
  'prefiero',
  'gusta',
  'gustaria',
  'seria',
  'serian',
  'como',
  'unos',
  'unas',
  'un',
  'una',
  'el',
  'la',
  'los',
  'las',
  'de',
  'del',
  'al',
  'a',
  'para',
  'por',
  'con',
  'y',
  'o',
  'que',
  'tenga',
  'sea',
  'minimo',
  'maximo',
  'menos',
  'mas',
  'alrededor',
  'aproximadamente',
  'aprox',
  'sobre',
  'partir',
  'tope',
  'hasta',
  'desde',
  'presupuesto',
  'precio',
  'tamano',
  'superficie',
  'piso',
  'casa',
  'vivienda',
  'inmueble',
  'favor',
  'gracias',
  'diria',
  'creo',
  'tambien',
  'me',
  'da',
  'igual',
  'en',
  'principio',
]);

function normalizeTextForFastPath(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¿?¡!,;:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function replaceSpanishNumbersWithDigits(normalized: string): string {
  const mergedDigits = normalized
    .replace(/\b(\d{1,3}(?:\.\d{3})+)\b/g, (_m, digits: string) => digits.replace(/\./g, ''))
    .replace(/\b(\d{1,3}(?:\s\d{3})+)\b/g, (_m, digits: string) => digits.replace(/\s+/g, ''))
    .replace(/\b(\d+)\s*(?:k|mil)\b/g, (_m, digits: string) => String(Number(digits) * 1000))
    .replace(/\b(\d+(?:[.,]\d+)?)\s*millon(?:es)?\b/g, (_m, digits: string) =>
      String(Math.round(Number(digits.replace(',', '.')) * 1000000)),
    );

  const tokens = mergedDigits.split(' ').filter(Boolean);
  const out: string[] = [];
  let accTotal = 0;
  let accCurrent = 0;
  let inNumber = false;
  let pendingConjunction = false;

  const flushAccumulator = () => {
    if (inNumber) {
      out.push(String(accTotal + accCurrent));
      accTotal = 0;
      accCurrent = 0;
      inNumber = false;
    }
    if (pendingConjunction) {
      out.push('y');
      pendingConjunction = false;
    }
  };

  for (const token of tokens) {
    if (token === 'y' && inNumber) {
      pendingConjunction = true;
    } else if (token === 'mil') {
      pendingConjunction = false;
      const factor = inNumber && accCurrent > 0 ? accCurrent : 1;
      accTotal += factor * 1000;
      accCurrent = 0;
      inNumber = true;
    } else if (token === 'millon' || token === 'millones') {
      pendingConjunction = false;
      const factor = inNumber && accCurrent > 0 ? accCurrent : 1;
      accTotal += factor * 1000000;
      accCurrent = 0;
      inNumber = true;
    } else if (token in SPANISH_NUMBER_WORDS) {
      pendingConjunction = false;
      accCurrent += SPANISH_NUMBER_WORDS[token]!;
      inNumber = true;
    } else {
      flushAccumulator();
      out.push(token);
    }
  }
  flushAccumulator();

  return out.join(' ');
}

function inferBareNumberField(
  previousAssistantQuestion: string,
  missing: readonly string[],
): 'minAreaM2' | 'minRooms' | 'minBathrooms' | 'maxPrice' | null {
  const normalizedQuestion = normalizeTextForFastPath(previousAssistantQuestion);
  let field: 'minAreaM2' | 'minRooms' | 'minBathrooms' | 'maxPrice' | null = null;

  if (/\b(?:tamano|metros|superficie|m2)\b/.test(normalizedQuestion)) {
    field = 'minAreaM2';
  } else if (/\b(?:habitaciones|dormitorios)\b/.test(normalizedQuestion)) {
    field = 'minRooms';
  } else if (/\b(?:banos|aseos)\b/.test(normalizedQuestion)) {
    field = 'minBathrooms';
  } else if (/\b(?:presupuesto|precio|euros|gastar)\b/.test(normalizedQuestion)) {
    field = 'maxPrice';
  } else if (missing.length === 1) {
    const onlyMissing = missing[0];
    if (
      onlyMissing === 'minAreaM2' ||
      onlyMissing === 'minRooms' ||
      onlyMissing === 'maxPrice'
    ) {
      field = onlyMissing;
    }
  }

  return field;
}

function resolveDeterministicEvaluateTurnFastPath(
  payload: z.infer<typeof dispatcherDispatchPayloadSchema>,
): {
  toolName: z.infer<typeof dispatcherToolNameSchema> | typeof DISPATCHER_NOOP_TOOL_NAME;
  args: Record<string, unknown>;
} | null {
  const ctx = payload.context.context;
  const activePageTitle =
    typeof ctx.activePageTitle === 'string' ? ctx.activePageTitle.trim() : '';
  const rawUserMessage = typeof ctx.userMessage === 'string' ? ctx.userMessage.trim() : '';
  const previousQuestion =
    typeof ctx.previousAssistantQuestion === 'string' ? ctx.previousAssistantQuestion.trim() : '';
  const missing = Array.isArray(ctx.missing)
    ? ctx.missing.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
  const hasSaveRequirements = payload.context.tools.some((tool) => tool.name === 'save_requirements');

  let resolved: {
    toolName: z.infer<typeof dispatcherToolNameSchema> | typeof DISPATCHER_NOOP_TOOL_NAME;
    args: Record<string, unknown>;
  } | null = null;

  if (!activePageTitle && rawUserMessage.length > 0 && !rawUserMessage.includes('?')) {
    const normalized = normalizeTextForFastPath(rawUserMessage);

    if (PURE_NOOP_TURN_REGEX.test(normalized)) {
      resolved = { toolName: DISPATCHER_NOOP_TOOL_NAME, args: {} };
    } else if (hasSaveRequirements && missing.length > 0) {
      let working = replaceSpanishNumbersWithDigits(normalized);
      const args: Record<string, unknown> = {};

      working = working.replace(
        /(?:al menos|minimo|como minimo|unos|unas|de|a partir de|mas de)?\s*(\d{2,4})\s*(?:metros cuadrados|metro cuadrado|metros|metro|m2|m²)\b/g,
        (match, rawNum: string) => {
          const val = Number(rawNum);
          let replacement = match;
          if (Number.isFinite(val) && val >= 15 && val <= 2000) {
            args.minAreaM2 = val;
            replacement = ' ';
          }
          return replacement;
        },
      );

      working = working.replace(
        /(?:al menos|minimo|como minimo|unos|unas|de|con|a partir de|mas de)?\s*(\d{1,2})\s*(?:habitaciones|habitacion|dormitorios|dormitorio|cuartos|cuarto|hab)\b/g,
        (match, rawNum: string) => {
          const val = Number(rawNum);
          let replacement = match;
          if (Number.isFinite(val) && val >= 1 && val <= 15) {
            args.minRooms = val;
            replacement = ' ';
          }
          return replacement;
        },
      );

      working = working.replace(
        /(?:al menos|minimo|como minimo|unos|unas|de|con|a partir de|mas de)?\s*(\d{1,2})\s*(?:banos|bano|aseos|aseo)\b/g,
        (match, rawNum: string) => {
          const val = Number(rawNum);
          let replacement = match;
          if (Number.isFinite(val) && val >= 1 && val <= 10) {
            args.minBathrooms = val;
            replacement = ' ';
          }
          return replacement;
        },
      );

      working = working.replace(
        /(desde|minimo|como minimo|a partir de|mas de|hasta|maximo|como maximo|tope|presupuesto maximo de|presupuesto de|unos|unas|de|por)?\s*(\d{3,8})\s*(?:euros|euro|eur|€)(?:\s*(?:maximo|como maximo|al mes|mensuales|mensual|de tope))?\b/g,
        (match, qualifier: string | undefined, rawNum: string) => {
          const val = Number(rawNum);
          let replacement = match;
          if (Number.isFinite(val) && val >= 200 && val <= 20000000) {
            const isLowerBound = Boolean(
              qualifier &&
                /^(?:desde|minimo|como minimo|a partir de|mas de)$/.test(qualifier.trim()) &&
                !/maximo|hasta|tope/.test(match),
            );
            if (isLowerBound) {
              args.minPrice = val;
            } else {
              args.maxPrice = val;
            }
            replacement = ' ';
          }
          return replacement;
        },
      );

      working = working.replace(/\b(?:para\s+)?(?:comprar|compra)\b/g, () => {
        args.operation = 'buy';
        return ' ';
      });
      working = working.replace(/\b(?:para\s+|de\s+)?(?:alquilar|alquiler)\b/g, () => {
        args.operation = 'rent';
        return ' ';
      });
      working = working.replace(/\b(?:para\s+)?(?:invertir|inversion)\b/g, () => {
        args.operation = 'investment';
        return ' ';
      });

      working = working.replace(/\b(?:obra nueva|nueva construccion|a estrenar)\b/g, () => {
        args.buildingType = 'new_build';
        return ' ';
      });
      working = working.replace(/\b(?:segunda mano|usado|usada)\b/g, () => {
        args.buildingType = 'resale';
        return ' ';
      });
      const asksBuildingType =
        missing.includes('buildingType') ||
        /\b(?:obra nueva|segunda mano)\b/.test(normalizeTextForFastPath(previousQuestion));
      if (asksBuildingType) {
        working = working.replace(
          /\b(?:me da igual|da igual|indiferente|cualquiera|ambos|ambas|cualquier tipo)\b/g,
          () => {
            args.buildingType = 'indifferent';
            return ' ';
          },
        );
      }

      if (Object.keys(args).length === 0) {
        const bareNumbers = working.match(/\b\d+\b/g) ?? [];
        const targetField =
          bareNumbers.length === 1 ? inferBareNumberField(previousQuestion, missing) : null;
        if (targetField) {
          const val = Number(bareNumbers[0]);
          const inRange =
            (targetField === 'minAreaM2' && val >= 15 && val <= 2000) ||
            (targetField === 'minRooms' && val >= 1 && val <= 15) ||
            (targetField === 'minBathrooms' && val >= 1 && val <= 10) ||
            (targetField === 'maxPrice' && val >= 200 && val <= 20000000);
          if (inRange) {
            args[targetField] = val;
            working = working.replace(/\b\d+\b/, ' ');
          }
        }
      }

      const residualTokens = working
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((token) => token.length > 0 && !RESIDUAL_FILLER_TOKENS.has(token));

      if (residualTokens.length === 0 && Object.keys(args).length > 0) {
        const sanitized = sanitizeGroundedSaveRequirementsArgs(args, rawUserMessage);
        if (Object.keys(sanitized).length === Object.keys(args).length) {
          resolved = { toolName: 'save_requirements', args: sanitized };
        }
      }
    }
  }

  return resolved;
}

export function resolveDeterministicFastPath(
  payload: z.infer<typeof dispatcherDispatchPayloadSchema>,
): {
  toolName: z.infer<typeof dispatcherToolNameSchema> | typeof DISPATCHER_NOOP_TOOL_NAME;
  args: Record<string, unknown>;
} | null {
  const purpose = payload.purpose.trim();
  const validated = dispatcherToolNameSchema.safeParse(purpose);
  let resolved: {
    toolName: z.infer<typeof dispatcherToolNameSchema> | typeof DISPATCHER_NOOP_TOOL_NAME;
    args: Record<string, unknown>;
  } | null = null;

  if (purpose === DISPATCHER_EVALUATE_TURN_PURPOSE) {
    resolved = resolveDeterministicEvaluateTurnFastPath(payload);
  } else if (validated.success) {
    const toolName = validated.data;
    const rawUserMessage = payload.context.context.userMessage;
    const userQuery = typeof rawUserMessage === 'string' ? rawUserMessage.trim() : '';

    if ((DISPATCHER_ZERO_ARG_FAST_PATH_TOOLS as readonly string[]).includes(toolName)) {
      resolved = { toolName, args: {} };
    } else if ((DISPATCHER_QUERY_FAST_PATH_TOOLS as readonly string[]).includes(toolName)) {
      resolved = {
        toolName,
        args: userQuery.length > 0 ? { query: userQuery } : {},
      };
    } else if ((DISPATCHER_PAGE_FAST_PATH_TOOLS as readonly string[]).includes(toolName)) {
      const ctx = payload.context.context;
      const directArgs: Record<string, unknown> = {};
      if (typeof ctx.selector === 'string' && ctx.selector.trim().length > 0) {
        directArgs.selector = ctx.selector.trim();
      }
      if (typeof ctx.filterText === 'string' && ctx.filterText.trim().length > 0) {
        directArgs.filterText = ctx.filterText.trim();
      }
      if (typeof ctx.limit === 'number' && ctx.limit > 0) {
        directArgs.limit = ctx.limit;
      }
      if (typeof ctx.maxLength === 'number' && ctx.maxLength > 0) {
        directArgs.maxLength = ctx.maxLength;
      }
      if (typeof ctx.tabId === 'number' && ctx.tabId > 0) {
        directArgs.tabId = ctx.tabId;
      }
      resolved = { toolName, args: directArgs };
    }
  }

  return resolved;
}

export function buildDispatcherTurnPrompt(
  payload: z.infer<typeof dispatcherDispatchPayloadSchema>,
  pageMap?: PageMap | null,
): string {
  const extraContext: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload.context.context)) {
    if (
      !DISPATCHER_OMITTED_CONTEXT_KEYS.has(key) &&
      value !== undefined &&
      value !== null &&
      (typeof value !== 'object' ||
        (Array.isArray(value)
          ? value.length > 0
          : Object.keys(value as Record<string, unknown>).length > 0))
    ) {
      extraContext[key] = value;
    }
  }

  const compactRequest: Record<string, unknown> = {
    purpose: payload.purpose,
    ...extraContext,
    ...(pageMap ? { pageMap } : {}),
  };

  return `[DISPATCHER_REQUEST]: ${JSON.stringify(compactRequest)}`;
}

export function buildDispatcherGroundingText(
  payload?: z.infer<typeof dispatcherDispatchPayloadSchema> | null,
): string {
  const rawUserMessage = payload?.context.context.userMessage;
  return typeof rawUserMessage === 'string' ? rawUserMessage.trim() : '';
}

export function parseSelectedDispatcherToolCall(
  rawText: string,
  tools: ReadonlyArray<z.infer<typeof toolDescriptorSchema>>,
  groundingText?: string,
): {
  descriptor: z.infer<typeof toolDescriptorSchema>;
  toolName: z.infer<typeof dispatcherToolNameSchema>;
  args: Record<string, unknown>;
} | null {
  let resolved: {
    descriptor: z.infer<typeof toolDescriptorSchema>;
    toolName: z.infer<typeof dispatcherToolNameSchema>;
    args: Record<string, unknown>;
  } | null = null;

  try {
    const trimmed = rawText.trim();
    const jsonStart = trimmed.indexOf('{');
    const jsonEnd = trimmed.lastIndexOf('}');
    if (jsonStart >= 0 && jsonEnd > jsonStart) {
      const parsed = JSON.parse(trimmed.slice(jsonStart, jsonEnd + 1)) as {
        tool?: string;
        name?: string;
        args?: Record<string, unknown>;
        arguments?: Record<string, unknown>;
        parameters?: Record<string, unknown>;
      };
      const candidateName = (parsed.tool ?? parsed.name ?? '').trim();
      const validatedToolName = dispatcherToolNameSchema.safeParse(candidateName);
      const descriptor = validatedToolName.success
        ? tools.find((item) => item.name === validatedToolName.data)
        : undefined;
      if (descriptor && validatedToolName.success) {
        const fallbackParams = parsed.parameters;
        const unwrappedParams =
          fallbackParams &&
          typeof fallbackParams.properties === 'object' &&
          fallbackParams.properties !== null &&
          !Array.isArray(fallbackParams.properties)
            ? (fallbackParams.properties as Record<string, unknown>)
            : fallbackParams;
        const rawArgs = (parsed.args ?? parsed.arguments ?? unwrappedParams ?? {}) as Record<
          string,
          unknown
        >;
        const allowedProps = new Set(
          Object.keys((descriptor.inputSchema?.properties ?? {}) as Record<string, unknown>),
        );
        const prunedArgs: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(rawArgs)) {
          if (
            (allowedProps.size === 0 || allowedProps.has(key)) &&
            val !== undefined &&
            val !== null
          ) {
            prunedArgs[key] = val;
          }
        }
        const sanitizedArgs =
          validatedToolName.data === 'save_requirements'
            ? sanitizeGroundedSaveRequirementsArgs(prunedArgs, groundingText)
            : prunedArgs;
        resolved = { descriptor, toolName: validatedToolName.data, args: sanitizedArgs };
      }
    }
  } catch {
    resolved = null;
  }

  return resolved;
}

export function summarizeDispatcherResultPayload(
  tool: string,
  rawPayload: Record<string, unknown>,
): string {
  return isInteractionPageTool(tool)
    ? summarizeInteractionPageResultPayload(tool, rawPayload)
    : summarizeUserDataResultPayload(tool, rawPayload);
}

export const dispatcherActiveCallSchema = z.object({
  callId: z.string(),
  requestId: z.string().optional(),
  purpose: z.string(),
  tool: dispatcherToolNameSchema,
  targetEvent: z.string(),
  args: z.record(z.string(), z.unknown()),
  state: z.record(z.string(), z.unknown()).optional(),
  startedAt: z.number(),
});

export const dispatcherBodySchema = z.object({
  llmSessionReady: z.boolean(),
  pageMap: pageMapSchema.nullable(),
  activeDispatch: dispatcherDispatchPayloadSchema.nullable(),
  activeToolCall: dispatcherActiveCallSchema.nullable(),
  pendingDispatchQueue: z.array(dispatcherDispatchPayloadSchema),
  pendingLlmInferPayload: z.record(z.string(), z.unknown()).nullable(),
  llmInferEventId: z.number(),
  llmCancelEventId: z.number(),
  pendingStoreDispatch: z
    .object({
      event: z.string(),
      value: z.record(z.string(), z.unknown()),
    })
    .nullable(),
  storeDispatchEventId: z.number(),
  pendingCompletedResult: dispatcherCompletedResultSchema.nullable(),
  completedEventId: z.number(),
  pendingFailedResult: dispatcherFailedResultSchema.nullable(),
  failedEventId: z.number(),
});
