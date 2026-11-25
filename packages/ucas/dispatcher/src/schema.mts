import { z } from 'zod';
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
  DISPATCHER_NOOP_TOOL_NAME,
  DISPATCHER_PERSISTENCE_TOOLS,
  DISPATCHER_QUERY_FAST_PATH_TOOLS,
  DISPATCHER_STORAGE_EVENTS,
  DISPATCHER_TOOL_NAMES,
  DISPATCHER_USER_DATA_TOOL_NAMES,
  DISPATCHER_ZERO_ARG_FAST_PATH_TOOLS,
} from './constants.mjs';

export const dispatcherToolNameSchema = z
  .enum(DISPATCHER_TOOL_NAMES)
  .describe('Canonical UserData tool from ENUMS.DispatcherToolName.');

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
        'Stateless WebMCP tool executor structuring real-estate user-data persistence and query calls.',
      ),
    objective: z
      .string()
      .describe(
        'Select the single best tool in RESPONSE_SCHEMA from ENUMS.DispatcherToolName and TOOLS to satisfy [DISPATCHER_REQUEST].',
      ),
    rules: z
      .string()
      .describe(
        '1. Return ONLY a raw JSON object matching RESPONSE_SCHEMA. 2. Select a tool from TOOLS ONLY when userMessage explicitly provides data to save or requests stored user data; otherwise return tool "none" with empty args {}. 3. For save_requirements, extract ONLY new or updated values stated in userMessage (use previousAssistantQuestion strictly to identify which field a bare value in userMessage answers; NEVER copy or overwrite numbers from assistantSpeech or previousAssistantQuestion when userMessage is a pure confirmation); map upper-bound budget to maxPrice and lower-bound budget to minPrice, keep canonical English enums, and never store declining or empty replies in lifestyleNotes, mustHave, or dealBreakers.',
      ),
    grounding: z
      .string()
      .describe(
        'Ground all extracted criteria, contact details, properties, and appointments strictly in [DISPATCHER_REQUEST] without inventing values or URLs.',
      ),
    limits: z
      .string()
      .describe(
        'User-data storage and query domain only. Never invent unstated defaults.',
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

export function isPersistenceTool(toolName?: string | null): boolean {
  return Boolean(toolName && PERSISTENCE_TOOL_SET.has(toolName.trim()));
}

export function resolveDispatcherTargetEvent(_toolName: string): string {
  return DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL;
}

export function resolveDispatcherTools(
  incomingTools?: ReadonlyArray<z.infer<typeof toolDescriptorSchema>>,
  language?: string,
): Array<z.infer<typeof toolDescriptorSchema>> {
  const filtered = (incomingTools ?? []).filter(
    (tool) =>
      USER_DATA_TOOL_NAME_SET.has(tool.name) &&
      tool.targetEvent === DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL,
  );
  let resolved = filtered;

  if (resolved.length === 0) {
    const lang = resolveDispatcherLanguageKey(language);
    const userCatalog = DEFAULT_USER_DATA_TOOLS[lang] ?? DEFAULT_USER_DATA_TOOLS.es ?? [];
    resolved = userCatalog
      .filter((tool) => USER_DATA_TOOL_NAME_SET.has(tool.name))
      .map((tool) => ({
        name: tool.name,
        targetEvent: DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL,
        description: tool.description,
        inputSchema: { ...(tool.inputSchema as Record<string, unknown>) },
      }));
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

export function buildDispatcherSystemInstruction(
  scopedTools: ReadonlyArray<z.infer<typeof toolDescriptorSchema>>,
): string {
  return [
    DISPATCHER_RULES_PROMPT_BLOCK,
    DISPATCHER_ENUMS_PROMPT_BLOCK,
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

export function resolveDeterministicFastPath(
  payload: z.infer<typeof dispatcherDispatchPayloadSchema>,
): { toolName: z.infer<typeof dispatcherToolNameSchema>; args: Record<string, unknown> } | null {
  const purpose = payload.purpose.trim();
  const validated = dispatcherToolNameSchema.safeParse(purpose);
  let resolved: {
    toolName: z.infer<typeof dispatcherToolNameSchema>;
    args: Record<string, unknown>;
  } | null = null;

  if (validated.success) {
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
    }
  }

  return resolved;
}

export function buildDispatcherTurnPrompt(
  payload: z.infer<typeof dispatcherDispatchPayloadSchema>,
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
  return summarizeUserDataResultPayload(tool, rawPayload);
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
