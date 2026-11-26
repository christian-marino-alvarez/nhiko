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
        '1. Return ONLY a raw JSON object matching RESPONSE_SCHEMA. 2. Select a tool from TOOLS ONLY when userMessage or purpose explicitly provides data to save, requests stored user data, or requests an action/inspection on the active web page (when activePageTitle is present and the user asks what was found, what results, listings, prices, or links appear on the loaded page, select page_read_text or page_list_links); otherwise return tool "none" with empty args {}. 3. For save_requirements, extract ONLY new or updated values stated in userMessage (use previousAssistantQuestion strictly to identify which field a bare value in userMessage answers; NEVER copy or overwrite numbers from assistantSpeech or previousAssistantQuestion when userMessage is a pure confirmation); map upper-bound budget to maxPrice and lower-bound budget to minPrice, keep canonical English enums, and never store declining or empty replies in lifestyleNotes, mustHave, or dealBreakers.',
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

export function shouldSummarizeInteractionPageResult(
  tool: string,
  rawPayload: Record<string, unknown>,
): boolean {
  const data =
    rawPayload.data && typeof rawPayload.data === 'object'
      ? (rawPayload.data as Record<string, unknown>)
      : rawPayload;
  let shouldSummarize = false;

  if (tool === 'page_read_text') {
    const text = String(data.text ?? '').trim();
    shouldSummarize = text.length > 250;
  } else if (tool === 'page_list_links') {
    const links = Array.isArray(data.links) ? data.links : [];
    shouldSummarize = links.length > 3;
  }

  return shouldSummarize;
}

export function buildDispatcherPageSummaryPrompt(
  tool: string,
  rawPayload: Record<string, unknown>,
  language?: string,
): string {
  const data =
    rawPayload.data && typeof rawPayload.data === 'object'
      ? (rawPayload.data as Record<string, unknown>)
      : rawPayload;
  const lang = resolveDispatcherLanguageKey(language);
  const title = typeof rawPayload.title === 'string' ? rawPayload.title.trim() : '';
  const payloadForSummary: Record<string, unknown> = {
    language: lang === 'en' ? 'English' : 'Spanish',
    tool,
    ...(title ? { title } : {}),
  };

  if (tool === 'page_read_text') {
    payloadForSummary.visibleText = String(data.text ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 5000);
  } else if (tool === 'page_list_links') {
    const links = Array.isArray(data.links) ? data.links : [];
    payloadForSummary.visibleLinks = links
      .slice(0, 30)
      .map((item) =>
        item && typeof item === 'object' ? String((item as { text?: unknown }).text ?? '').trim() : '',
      )
      .filter(Boolean);
  }

  return `[PAGE_CONTENT_TO_SUMMARIZE]: ${JSON.stringify(payloadForSummary)}`;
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
  pendingPageSummaryResult: z
    .object({
      call: dispatcherActiveCallSchema,
      result: z.record(z.string(), z.unknown()),
      language: z.string().optional(),
    })
    .nullable(),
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
