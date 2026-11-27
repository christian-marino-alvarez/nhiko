import { z } from 'zod';
import {
  formatJsonSchemaTemplateForPrompt,
  formatZodSchemaDescriptionsForPrompt,
} from '@nhiko/uca-llm/schema';
import {
  DEFAULT_NAVIGATION_TOOLS,
  DEFAULT_SEARCH_ENGINE_BASE_URL,
  MAX_NAVIGATION_HISTORY_ENTRIES,
  MAX_PROMPT_HISTORY_ENTRIES,
  NAVIGATION_ACTION_SUMMARY_LABELS,
  NAVIGATION_DEFAULT_LANGUAGE,
  NAVIGATION_INSPECTION_TOOL_NAMES,
  NAVIGATION_PAGE_SUMMARY_LABELS,
  NAVIGATION_PURPOSE,
  NAVIGATION_SESSION_STORAGE_KEY,
  NAVIGATION_SYNC_STORAGE_KEY,
  NAVIGATION_TOOL_NAMES,
  PROTECTED_URL_PREFIXES,
  SEARCH_ENGINE_HOSTS,
  SEARCH_QUERY_URL_PARAMS,
} from './constants.mjs';

export const navigationHistoryEntrySchema = z
  .object({
    url: z.string().describe('Visited http(s) page URL.'),
    title: z.string().describe('Resolved document title of the visited page.'),
    query: z
      .string()
      .nullable()
      .describe(
        'Exact search query text entered or executed to reach this page, or null for direct navigation.',
      ),
    context: z
      .string()
      .describe('Concise reason explaining why the user visited this page in the current search flow.'),
  })
  .describe('Single contextual navigation visit entry.');

export const navigationSessionSchema = z
  .object({
    id: z.string().describe('Unique identifier of the active navigation session.'),
    aim: z
      .string()
      .nullable()
      .default(null)
      .describe(
        'Specific punctual goal assigned to the navigation session, or null when no goal is active.',
      ),
    currentTabId: z
      .number()
      .int()
      .nullable()
      .describe('Active Chrome http(s) tab ID currently tracked, or null when no web tab is active.'),
    currentWindowId: z
      .number()
      .int()
      .nullable()
      .describe('Active normal Chrome window ID owning currentTabId, or null when none is focused.'),
    history: z
      .array(navigationHistoryEntrySchema)
      .describe('Ordered contextual visit history with url, title, search query, and visit reason.'),
  })
  .describe('Active browser navigation session state owned by Navigation.');

export const navigationSyncStateSchema = z.object({
  pendingAssistantInference: z.boolean(),
  revision: z.number().int(),
  reason: z.string().nullable(),
  updatedAt: z.number(),
});

export function createEmptyNavigationSession(
  id: string = `nav_${Date.now()}`,
): z.infer<typeof navigationSessionSchema> {
  return {
    id,
    aim: null,
    currentTabId: null,
    currentWindowId: null,
    history: [],
  };
}

export function createDefaultNavigationSyncState(): z.infer<typeof navigationSyncStateSchema> {
  return {
    pendingAssistantInference: false,
    revision: 0,
    reason: null,
    updatedAt: Date.now(),
  };
}

export function normalizeNavigationSession(
  raw: unknown,
): z.infer<typeof navigationSessionSchema> {
  const parsed = navigationSessionSchema.safeParse(raw);
  let normalized = createEmptyNavigationSession();

  if (parsed.success) {
    normalized = {
      ...parsed.data,
      history: parsed.data.history.slice(-MAX_NAVIGATION_HISTORY_ENTRIES),
    };
  }

  return normalized;
}

export function normalizeNavigationSyncState(
  raw: unknown,
): z.infer<typeof navigationSyncStateSchema> {
  const parsed = navigationSyncStateSchema.safeParse(raw);
  return parsed.success ? parsed.data : createDefaultNavigationSyncState();
}

export function appendOrUpdateNavigationVisit(
  session: z.infer<typeof navigationSessionSchema>,
  payload: {
    aim?: string | null;
    tabId?: number | null;
    windowId?: number | null;
    url: string;
    title: string;
    query?: string | null;
    context: string;
  },
): {
  session: z.infer<typeof navigationSessionSchema>;
  entry: z.infer<typeof navigationHistoryEntrySchema>;
} {
  const cleanUrl = payload.url.trim();
  const cleanTitle = payload.title.trim() || cleanUrl;
  const cleanQuery =
    typeof payload.query === 'string' && payload.query.trim().length > 0
      ? payload.query.trim()
      : null;
  const cleanContext = payload.context.trim() || 'Browser page visit';
  const nextHistory = session.history.map((item) => ({ ...item }));
  const lastIndex = nextHistory.length - 1;
  const lastEntry = lastIndex >= 0 ? nextHistory[lastIndex] : null;
  let finalEntry: z.infer<typeof navigationHistoryEntrySchema> = {
    url: cleanUrl,
    title: cleanTitle,
    query: cleanQuery,
    context: cleanContext,
  };

  if (lastEntry && lastEntry.url === cleanUrl) {
    finalEntry = {
      url: cleanUrl,
      title: cleanTitle !== cleanUrl ? cleanTitle : lastEntry.title,
      query: cleanQuery ?? lastEntry.query,
      context:
        cleanContext !== 'Browser page visit' && cleanContext.length > 0
          ? cleanContext
          : lastEntry.context,
    };
    nextHistory[lastIndex] = finalEntry;
  } else {
    nextHistory.push(finalEntry);
  }

  const trimmedHistory = nextHistory.slice(-MAX_NAVIGATION_HISTORY_ENTRIES);
  const nextSession: z.infer<typeof navigationSessionSchema> = {
    id: session.id,
    aim: payload.aim !== undefined ? payload.aim : session.aim,
    currentTabId:
      payload.tabId !== undefined ? payload.tabId : session.currentTabId,
    currentWindowId:
      payload.windowId !== undefined ? payload.windowId : session.currentWindowId,
    history: trimmedHistory,
  };

  return {
    session: nextSession,
    entry: finalEntry,
  };
}

export function getLatestSearchQuery(
  session: z.infer<typeof navigationSessionSchema>,
): string | null {
  let latest: string | null = null;
  for (let i = session.history.length - 1; i >= 0; i--) {
    const candidate = session.history[i]?.query?.trim();
    if (candidate) {
      latest = candidate;
      break;
    }
  }
  return latest;
}

export function formatCompactNavigationSessionForPrompt(
  session: z.infer<typeof navigationSessionSchema>,
  maxEntries: number = MAX_PROMPT_HISTORY_ENTRIES,
): z.infer<typeof navigationSessionSchema> {
  return {
    id: session.id,
    currentTabId: session.currentTabId,
    currentWindowId: session.currentWindowId,
    history: session.history.slice(-maxEntries),
    aim: session.aim,
  };
}

export const navigationToolNameSchema = z
  .enum(NAVIGATION_TOOL_NAMES)
  .describe('Single tool key from TOOLS.');

export const navigationRequestPayloadSchema = z.object({
  requestId: z.string().optional(),
  language: z.string().optional(),
  aim: z.string().min(1),
});

export const navigationCancelPayloadSchema = z
  .object({
    reason: z.string().optional(),
  })
  .optional();

export const navigationSetSyncPayloadSchema = z.object({
  pendingAssistantInference: z.boolean(),
  reason: z.string().nullable().optional(),
});

export const navigationGetSessionPayloadSchema = z
  .object({
    requestId: z.string().optional(),
  })
  .optional();

export const navigationCallPayloadSchema = z.object({
  callId: z.string().min(1),
  requestId: z.string().optional(),
  name: z.string().min(1),
  args: z.record(z.string(), z.unknown()),
  context: z.string().optional(),
  query: z.string().nullable().optional(),
  timestamp: z.number(),
});

export const navigationEngineResultSchema = z.object({
  callId: z.string().min(1),
  requestId: z.string().optional(),
  name: z.string().min(1),
  ok: z.boolean(),
  data: z.record(z.string(), z.unknown()).optional(),
  tabId: z.number().int().nullable().optional(),
  windowId: z.number().int().nullable().optional(),
  url: z.string().optional(),
  title: z.string().optional(),
  query: z.string().nullable().optional(),
  error: z.string().optional(),
  timestamp: z.number(),
});

export const navigationEngineEventSchema = z.object({
  kind: z.enum(['page-changed', 'tab-activated', 'tab-removed', 'window-removed', 'window-focused']),
  tabId: z.number().int().nullable(),
  windowId: z.number().int().nullable(),
  url: z.string().optional(),
  title: z.string().optional(),
  query: z.string().nullable().optional(),
  source: z.enum(['assisted', 'manual']),
  assistedCallId: z.string().optional(),
  timestamp: z.number(),
});

export const navigationPageSnapshotSchema = z.object({
  tabId: z.number().int().nullable(),
  windowId: z.number().int().nullable(),
  url: z.string(),
  title: z.string(),
  query: z.string().nullable(),
  context: z.string(),
});

export const navigationCompletedResultSchema = z.object({
  requestId: z.string().optional(),
  tool: navigationToolNameSchema,
  args: z.record(z.string(), z.unknown()),
  summary: z.string(),
  session: navigationSessionSchema,
  sync: navigationSyncStateSchema,
  page: navigationPageSnapshotSchema.optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  timestamp: z.number(),
});

export const navigationPageChangedResultSchema = z.object({
  source: z.enum(['assisted', 'manual']),
  tabId: z.number().int().nullable(),
  windowId: z.number().int().nullable(),
  url: z.string(),
  title: z.string(),
  query: z.string().nullable(),
  context: z.string(),
  summary: z.string(),
  session: navigationSessionSchema,
  sync: navigationSyncStateSchema,
  timestamp: z.number(),
});

export const navigationSessionUpdatedResultSchema = z.object({
  session: navigationSessionSchema,
  sync: navigationSyncStateSchema,
  reason: z.string(),
  timestamp: z.number(),
});

export const navigationSyncUpdatedResultSchema = z.object({
  sync: navigationSyncStateSchema,
  timestamp: z.number(),
});

export const navigationCancelledResultSchema = z.object({
  requestId: z.string().optional(),
  reason: z.string(),
  session: navigationSessionSchema,
  sync: navigationSyncStateSchema,
  timestamp: z.number(),
});

export const navigationFailedResultSchema = z.object({
  requestId: z.string().optional(),
  tool: z.string().optional(),
  operation: z.string(),
  message: z.string(),
  session: navigationSessionSchema,
  timestamp: z.number(),
});

export const navigationActionSchema = z
  .object({
    tool: navigationToolNameSchema,
    args: z
      .record(z.string(), z.unknown())
      .describe('Arguments matching TOOLS[tool].args grounded strictly in aim and context (SESSION_STATE).'),
  })
  .describe(
    'Single tool action from TOOLS to fulfill SESSION_STATE.aim (never more than one action per aim).',
  );

export const navigationSessionStateDeltaSchema = navigationSessionSchema
  .partial()
  .describe(
    'Partial of SESSION_STATE containing ONLY fields that change in this turn (omit unchanged fields).',
  );

export const navigationLlmResponseSchema = z
  .object({
    sessionState: navigationSessionStateDeltaSchema.optional(),
    action: navigationActionSchema
      .nullable()
      .optional()
      .describe(
        'Legacy single action fallback when actions is omitted.',
      ),
    actions: z
      .array(navigationActionSchema)
      .optional()
      .describe(
        'Ordered list of 1 or more actions from TOOLS to execute sequentially for SESSION_STATE.aim, or empty array [] when no goal (aim) is assigned.',
      ),
  })
  .describe(
    'JSON response returning ONLY changed SESSION_STATE fields plus the ordered actions to execute.',
  );

const navigationLlmResponsePromptSchema = z
  .object({
    sessionState: z
      .string()
      .describe(
        'Partial<SESSION_STATE> - Include ONLY SESSION_STATE keys that change in this turn (omit unchanged keys).',
      ),
    actions: z
      .array(
        z.object({
          tool: z
            .string()
            .describe(
              'Tool key from TOOLS to execute in sequence for the current SESSION_STATE.aim.',
            ),
          args: z
            .string()
            .describe(
              'Arguments matching TOOLS[tool].args grounded strictly in aim and context (SESSION_STATE).',
            ),
        }),
      )
      .describe(
        'Ordered list of 1 or more actions to execute sequentially for the assigned aim (emit multiple actions whenever the aim requires opening or operating on multiple tabs/pages), or empty array [] when no aim is assigned.',
      ),
  })
  .describe(
    'JSON response returning ONLY changed SESSION_STATE keys plus the ordered actions list to execute.',
  );

export const navigationRulesSchema = z
  .object({
    purpose: z.string().describe(NAVIGATION_PURPOSE),
    intention: z
      .string()
      .describe(
        'Control and inspect the browser navigation session exclusively through the tabs and windows capabilities exposed in TOOLS.',
      ),
    aim: z
      .string()
      .describe(
        'The specific punctual goal assigned to the navigation session for the current request.',
      ),
    limits: z
      .string()
      .describe(
        'When aim contains assistantSpeech and assistantSpeech asks a clarifying or confirmation question instead of confirming that it is launching a search or navigation now, ALWAYS select tool "none" with empty args {} and wait for the user answer. Also select "none" whenever the turn only converses or shares criteria without initiating or confirming a web search, site load, or tab/window action. Execute search, navigate, or tab/window tools ONLY when assistantSpeech explicitly confirms launching/updating a search or navigation, when userMessage directly commands an immediate browser or tab action, or when aim is a direct navigation request without assistantSpeech; produce actions grounded strictly in TOOLS, aim, requirements, and context (SESSION_STATE).',
      ),
  })
  .describe('Navigation purpose, intention, aim, and execution limits.');

export const NAVIGATION_RULES_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  navigationRulesSchema,
  'NAVIGATION_RULES',
);

export const NAVIGATION_SESSION_STATE_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  navigationSessionSchema,
  'SESSION_STATE',
);

export const NAVIGATION_RESPONSE_SCHEMA_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  navigationLlmResponsePromptSchema,
  'RESPONSE_SCHEMA',
);

function buildCleanJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const raw = z.toJSONSchema(schema) as Record<string, unknown>;
  const { $schema: _ignored, ...clean } = raw;
  return clean;
}

export const NAVIGATION_LLM_RESPONSE_JSON_SCHEMA: Record<string, unknown> =
  buildCleanJsonSchema(navigationLlmResponseSchema);

export function resolveNavigationToolDescriptors(language?: string): Array<{
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}> {
  const lang = normalizeLang(language);
  const tools = DEFAULT_NAVIGATION_TOOLS[lang] ?? DEFAULT_NAVIGATION_TOOLS.es;
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    inputSchema: { ...(tool.inputSchema as Record<string, unknown>) },
  }));
}

export const rawBrowserTabSchema = z.object({
  id: z.number().int().optional(),
  windowId: z.number().int().optional(),
  url: z.string().optional(),
  pendingUrl: z.string().optional(),
  title: z.string().optional(),
  active: z.boolean().optional(),
  index: z.number().int().optional(),
  status: z.string().optional(),
});

export const rawBrowserWindowSchema = z.object({
  id: z.number().int().optional(),
  type: z.string().optional(),
  focused: z.boolean().optional(),
  state: z.string().optional(),
  tabs: z.array(rawBrowserTabSchema).optional(),
});

export const engineNavigationBodySchema = z.object({
  currentTabId: z.number().int().nullable(),
  currentWindowId: z.number().int().nullable(),
  activeCall: navigationCallPayloadSchema.nullable(),
  activeCallStage: z.enum(['idle', 'executing', 'fallback-create']),
  probingTabId: z.number().int().nullable(),
  probingWindowId: z.number().int().nullable(),
  pendingAssistedTabId: z.number().int().nullable(),
  pendingAssistedCallId: z.string().nullable(),
  pendingAssistedQuery: z.string().nullable(),
  cancelledCallIds: z.array(z.string()),
  lastReportedTabId: z.number().int().nullable(),
  lastReportedUrl: z.string().nullable(),
  lastReportedTitle: z.string().nullable(),
  tabCommandId: z.number().int(),
  pendingTabCommand: z
    .object({
      signal: z.string(),
      payload: z.record(z.string(), z.unknown()),
    })
    .nullable(),
  windowCommandId: z.number().int(),
  pendingWindowCommand: z
    .object({
      signal: z.string(),
      payload: z.record(z.string(), z.unknown()),
    })
    .nullable(),
  resultPublishId: z.number().int(),
  pendingResultPublish: navigationEngineResultSchema.nullable(),
  eventPublishId: z.number().int(),
  pendingEventPublish: navigationEngineEventSchema.nullable(),
});

export const navigationQueuedStorageOpSchema = z.object({
  kind: z.enum(['get', 'set']),
  operation: z.enum(['hydrate', 'record-visit', 'update-active-ref', 'set-sync']),
  storagePayload: z.record(z.string(), z.unknown()),
  syncUpdatedResult: navigationSyncUpdatedResultSchema.nullable().optional(),
});

export const offscreenNavigationBodySchema = z.object({
  language: z.string(),
  llmConfigured: z.boolean(),
  llmReady: z.boolean(),
  sessionKey: z.string(),
  syncKey: z.string(),
  session: navigationSessionSchema,
  sync: navigationSyncStateSchema,
  activeStorageOp: navigationQueuedStorageOpSchema.nullable(),
  pendingStorageQueue: z.array(navigationQueuedStorageOpSchema),
  storageGetEventId: z.number().int(),
  pendingStorageGetPayload: z.record(z.string(), z.unknown()).nullable(),
  storageSetEventId: z.number().int(),
  pendingStorageSetPayload: z.record(z.string(), z.unknown()).nullable(),
  requestToken: z.number().int(),
  activeRequest: navigationRequestPayloadSchema.nullable(),
  activeRequestToken: z.number().int(),
  inspectionStep: z.number().int(),
  activeCallId: z.string().nullable(),
  activeTool: navigationToolNameSchema.nullable(),
  activeArgs: z.record(z.string(), z.unknown()).nullable(),
  pendingActions: z.array(navigationActionSchema),
  pendingVisitContext: z.string().nullable(),
  pendingQuery: z.string().nullable(),
  liveBrowserData: z.record(z.string(), z.unknown()).nullable(),
  llmConfigureEventId: z.number().int(),
  llmInferEventId: z.number().int(),
  pendingLlmPrompt: z.string().nullable(),
  llmCancelEventId: z.number().int(),
  engineCallEventId: z.number().int(),
  pendingEngineCall: navigationCallPayloadSchema.nullable(),
  completedEventId: z.number().int(),
  pendingCompletedResult: navigationCompletedResultSchema.nullable(),
  pageChangedEventId: z.number().int(),
  pendingPageChangedResult: navigationPageChangedResultSchema.nullable(),
  sessionUpdatedEventId: z.number().int(),
  pendingSessionUpdatedResult: navigationSessionUpdatedResultSchema.nullable(),
  syncUpdatedEventId: z.number().int(),
  pendingSyncUpdatedResult: navigationSyncUpdatedResultSchema.nullable(),
  cancelledEventId: z.number().int(),
  pendingCancelledResult: navigationCancelledResultSchema.nullable(),
  failedEventId: z.number().int(),
  pendingFailedResult: navigationFailedResultSchema.nullable(),
});

const INSPECTION_TOOL_SET = new Set<string>(NAVIGATION_INSPECTION_TOOL_NAMES);

function normalizeLang(language?: string): 'es' | 'en' {
  const base = (language ?? NAVIGATION_DEFAULT_LANGUAGE).split('-')[0]?.toLowerCase() ?? 'es';
  return base === 'en' ? 'en' : 'es';
}

export function isInspectionNavigationTool(toolName: string): boolean {
  return INSPECTION_TOOL_SET.has(toolName.trim());
}

export function isNavigableHttpUrl(rawUrl?: string | null): boolean {
  let valid = false;
  if (typeof rawUrl === 'string') {
    const trimmed = rawUrl.trim();
    const lower = trimmed.toLowerCase();
    const isProtected = PROTECTED_URL_PREFIXES.some((prefix) => lower.startsWith(prefix));
    if (!isProtected && (lower.startsWith('http://') || lower.startsWith('https://'))) {
      valid = true;
    }
  }
  return valid;
}

export function normalizeDestinationUrl(rawUrl?: string | null): string | null {
  let normalized: string | null = null;
  if (typeof rawUrl === 'string') {
    const trimmed = rawUrl.trim();
    if (trimmed.length > 0) {
      const lower = trimmed.toLowerCase();
      const isProtected = PROTECTED_URL_PREFIXES.some((prefix) => lower.startsWith(prefix));
      if (!isProtected) {
        const candidate =
          lower.startsWith('http://') || lower.startsWith('https://')
            ? trimmed
            : `https://${trimmed}`;
        try {
          const parsed = new URL(candidate);
          if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            normalized = parsed.toString();
          }
        } catch {
          normalized = null;
        }
      }
    }
  }
  return normalized;
}

export function buildSearchUrlFromQuery(query: string): string {
  const stripped = query.replace(/\bsite:([^\s]+)/gi, (full, host: string) => {
    const lowerHost = host.toLowerCase();
    return SEARCH_ENGINE_HOSTS.some((known) => lowerHost.includes(known)) ? '' : full;
  });
  const clean = stripped.trim().replace(/\s+/g, ' ');
  return `${DEFAULT_SEARCH_ENGINE_BASE_URL}${encodeURIComponent(clean)}`;
}

export function extractSearchQueryFromUrl(rawUrl?: string | null): string | null {
  let extracted: string | null = null;
  if (isNavigableHttpUrl(rawUrl) && rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      const host = parsed.hostname.toLowerCase();
      const isSearchHost = SEARCH_ENGINE_HOSTS.some((known) => host.includes(known));
      if (isSearchHost) {
        for (const param of SEARCH_QUERY_URL_PARAMS) {
          const value = parsed.searchParams.get(param)?.trim();
          if (value) {
            extracted = value;
            break;
          }
        }
      }
    } catch {
      extracted = null;
    }
  }
  return extracted;
}

export function formatNavigationToolsCatalogForPrompt(language?: string): string {
  const lang = normalizeLang(language);
  const tools = DEFAULT_NAVIGATION_TOOLS[lang] ?? DEFAULT_NAVIGATION_TOOLS.es;
  const catalog: Record<string, { description: string; args: unknown }> = {};

  for (const tool of tools) {
    const rawSchema = tool.inputSchema as Record<string, unknown>;
    const hasProps =
      rawSchema.properties &&
      typeof rawSchema.properties === 'object' &&
      Object.keys(rawSchema.properties as Record<string, unknown>).length > 0;
    catalog[tool.name] = {
      description: tool.description,
      args: hasProps ? formatJsonSchemaTemplateForPrompt(rawSchema) : {},
    };
  }

  return `TOOLS (Tabs and windows capabilities catalog with descriptions and arguments.):\n${JSON.stringify(catalog, null, 2)}`;
}

export function buildNavigationSystemInstruction(language?: string): string {
  return [
    NAVIGATION_RULES_PROMPT_BLOCK,
    NAVIGATION_SESSION_STATE_PROMPT_BLOCK,
    formatNavigationToolsCatalogForPrompt(language),
    NAVIGATION_RESPONSE_SCHEMA_PROMPT_BLOCK,
  ].join('\n\n');
}

export function buildNavigationTurnPrompt(params: {
  aim: string;
  session: z.infer<typeof navigationSessionSchema>;
  liveBrowserData?: Record<string, unknown> | null;
}): string {
  const assignedAim = params.aim.trim();
  let structuredAim: unknown = assignedAim;
  if (assignedAim.startsWith('{') && assignedAim.endsWith('}')) {
    try {
      structuredAim = JSON.parse(assignedAim);
    } catch {
      structuredAim = assignedAim;
    }
  }
  const { aim: _ignoredSessionAim, ...compactSessionWithoutAim } =
    formatCompactNavigationSessionForPrompt(params.session);
  const context = params.liveBrowserData
    ? { ...compactSessionWithoutAim, liveBrowserData: params.liveBrowserData }
    : compactSessionWithoutAim;

  return JSON.stringify({
    purpose: NAVIGATION_PURPOSE,
    context,
    aim: structuredAim,
  });
}

export function parseNavigationLlmResponse(
  rawText: string,
  fallbackAim?: string,
): z.infer<typeof navigationLlmResponseSchema> | null {
  let parsed: z.infer<typeof navigationLlmResponseSchema> | null = null;
  const cleaned = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');

  if (start !== -1 && end > start) {
    try {
      const jsonObj = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
      const rawSessionState =
        jsonObj.sessionState &&
        typeof jsonObj.sessionState === 'object' &&
        !Array.isArray(jsonObj.sessionState)
          ? (jsonObj.sessionState as Record<string, unknown>)
          : undefined;
      const rawActionList = Array.isArray(jsonObj.actions) ? jsonObj.actions : null;
      const rawCandidates: Record<string, unknown>[] = [];

      if (rawActionList) {
        for (const item of rawActionList) {
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            rawCandidates.push(item as Record<string, unknown>);
          }
        }
      } else if (
        jsonObj.action &&
        typeof jsonObj.action === 'object' &&
        !Array.isArray(jsonObj.action)
      ) {
        rawCandidates.push(jsonObj.action as Record<string, unknown>);
      } else if (typeof jsonObj.tool === 'string' || typeof jsonObj.name === 'string') {
        rawCandidates.push(jsonObj);
      }

      const candidateActions: Array<{ tool: unknown; args: Record<string, unknown> }> = [];
      let extractedAim: string | undefined;

      for (const rawItem of rawCandidates) {
        const rawArgs =
          rawItem.args && typeof rawItem.args === 'object' && !Array.isArray(rawItem.args)
            ? { ...(rawItem.args as Record<string, unknown>) }
            : {};
        if (
          !extractedAim &&
          typeof rawArgs.visitContext === 'string' &&
          rawArgs.visitContext.trim().length > 0
        ) {
          extractedAim = rawArgs.visitContext.trim();
        }
        delete rawArgs.visitContext;
        candidateActions.push({
          tool: rawItem.tool ?? rawItem.name,
          args: rawArgs,
        });
      }

      const candidateAction = candidateActions[0] ?? null;

      const fallbackAimValue =
        typeof fallbackAim === 'string' && fallbackAim.trim().length > 0
          ? fallbackAim.trim()
          : undefined;
      const explicitSessionDelta: Record<string, unknown> = {
        ...(rawSessionState ?? {}),
      };
      if (
        explicitSessionDelta.aim === undefined &&
        (extractedAim || (typeof jsonObj.visitContext === 'string' && jsonObj.visitContext.trim()))
      ) {
        explicitSessionDelta.aim =
          extractedAim || (jsonObj.visitContext as string).trim() || fallbackAimValue;
      }

      const candidate = {
        ...(Object.keys(explicitSessionDelta).length > 0
          ? { sessionState: explicitSessionDelta }
          : {}),
        action: candidateAction,
        ...(candidateActions.length > 0 ? { actions: candidateActions } : {}),
      };
      const validated = navigationLlmResponseSchema.safeParse(candidate);
      if (validated.success) {
        parsed = validated.data;
      }
    } catch {
      parsed = null;
    }
  }

  return parsed;
}

export function summarizeNavigationPageUpdate(params: {
  source: 'assisted' | 'manual';
  title: string;
  url: string;
  query: string | null;
  context: string;
  language?: string;
}): string {
  const lang = normalizeLang(params.language);
  const labels = NAVIGATION_PAGE_SUMMARY_LABELS[lang] ?? NAVIGATION_PAGE_SUMMARY_LABELS.es;
  const sourceLabel = params.source === 'manual' ? labels.manualPrefix : labels.assistedPrefix;
  const queryPart = params.query ? ` | ${labels.queryPrefix}: "${params.query}"` : '';
  const contextPart = params.context ? ` | ${labels.contextPrefix}: ${params.context}` : '';
  return `${sourceLabel}: "${params.title}" (${params.url})${queryPart}${contextPart}`;
}

export function summarizeNavigationActionOutcome(
  tool: z.infer<typeof navigationToolNameSchema>,
  data: Record<string, unknown> | undefined,
  language?: string,
): string {
  const lang = normalizeLang(language);
  const labels = NAVIGATION_ACTION_SUMMARY_LABELS[lang] ?? NAVIGATION_ACTION_SUMMARY_LABELS.es;
  let summary = labels.defaultTemplate.replace('{tool}', tool);

  if (tool === 'get_tabs') {
    const count = typeof data?.count === 'number' ? data.count : 0;
    summary = labels.getTabsTemplate.replace('{count}', String(count));
  } else if (tool === 'get_windows') {
    const count = typeof data?.count === 'number' ? data.count : 0;
    summary = labels.getWindowsTemplate.replace('{count}', String(count));
  } else if (tool === 'get_navigation_history') {
    const entries = Array.isArray(data?.history) ? data.history.length : 0;
    summary = labels.getHistoryTemplate.replace('{count}', String(entries));
  } else if (tool === 'close_tab') {
    summary = labels.closeTab;
  } else if (tool === 'focus_tab') {
    summary = labels.focusTab;
  } else if (tool === 'close_window') {
    summary = labels.closeWindow;
  } else if (tool === 'focus_window') {
    summary = labels.focusWindow;
  }

  return summary;
}

export function formatNavigationUpdateForAssistant(params: {
  source: 'assisted' | 'manual';
  title?: string;
  query?: string | null;
  context?: string;
  summary: string;
}): string {
  const payload = {
    source: params.source,
    summary: params.summary,
    ...(params.title ? { title: params.title } : {}),
    ...(params.query ? { query: params.query } : {}),
    ...(params.context ? { context: params.context } : {}),
  };
  return `[NAVIGATION_SESSION_UPDATE]: ${JSON.stringify(payload)}`;
}
