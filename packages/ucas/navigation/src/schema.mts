import { z } from 'zod';
import {
  formatCompactNavigationSessionForPrompt,
  getLatestSearchQuery,
  navigationHistoryEntrySchema,
  navigationSessionSchema,
  navigationSyncStateSchema,
} from '@nhiko/uca-navigation-session/schema';
import {
  formatEnumsForPrompt,
  formatJsonSchemaTemplateForPrompt,
  formatZodSchemaDescriptionsForPrompt,
  workflowStateSchema,
} from '@nhiko/capability-workflow/schema';
import {
  BUILDING_TYPE_SEARCH_TERMS,
  DEFAULT_NAVIGATION_TOOLS,
  DEFAULT_SEARCH_ENGINE_BASE_URL,
  NAVIGATION_ACTION_SUMMARY_LABELS,
  NAVIGATION_DEFAULT_LANGUAGE,
  NAVIGATION_ENUMS,
  NAVIGATION_INSPECTION_TOOL_NAMES,
  NAVIGATION_PAGE_SUMMARY_LABELS,
  NAVIGATION_TOOL_NAMES,
  OPERATION_SEARCH_TERMS,
  PROTECTED_URL_PREFIXES,
  REQUIREMENT_SEARCH_UNIT_LABELS,
  SEARCH_ENGINE_HOSTS,
  SEARCH_QUERY_URL_PARAMS,
} from './constants.mjs';

export {
  navigationHistoryEntrySchema,
  navigationSessionSchema,
  navigationSyncStateSchema,
};

export const navigationToolNameSchema = z
  .enum(NAVIGATION_TOOL_NAMES)
  .describe('Canonical Navigation tool from ENUMS.NavigationToolName.');

export const navigationRequestPayloadSchema = z.object({
  requestId: z.string().optional(),
  language: z.string().optional(),
  navigationContext: z.string().min(1),
  userMessage: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  workflowState: workflowStateSchema.optional(),
  initialSearch: z.boolean().optional(),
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

export const navigationLlmResponseSchema = z
  .object({
    tool: navigationToolNameSchema,
    args: z
      .record(z.string(), z.unknown())
      .describe(
        'Arguments matching TOOLS[tool].args grounded strictly in [NAVIGATION_REQUEST] and [NAVIGATION_SESSION].',
      ),
    visitContext: z
      .string()
      .describe(
        'Concise reason explaining why the user is performing this navigation or visit, stored in NAVIGATION_SESSION_SCHEMA.history.context.',
      ),
  })
  .describe('Raw JSON object matching RESPONSE_SCHEMA.');

export const navigationRulesSchema = z
  .object({
    role: z
      .string()
      .describe(
        'Reactive Chrome browser navigation planner managing live tabs, windows, web searches, and contextual visit history.',
      ),
    objective: z
      .string()
      .describe(
        'Select the single best tool in RESPONSE_SCHEMA from ENUMS.NavigationToolName and TOOLS to fulfill [NAVIGATION_REQUEST] given [NAVIGATION_SESSION].',
      ),
    queryComposition: z
      .string()
      .describe(
        'When choosing search, compose args.query including all relevant active criteria from requirements and refining lastQuery from history without dropping stated zones, area, rooms, bathrooms, property type, or budget.',
      ),
    liveInspection: z
      .string()
      .describe(
        'Navigation stores only active currentTabId and currentWindowId references; invoke get_tabs, get_active_tab, get_windows, get_current_window, or get_navigation_history whenever live tab, window, or past visit details are needed before acting.',
      ),
    rules: z
      .string()
      .describe(
        '1. Invoke ONLY one authorized tool from TOOLS matching its exact argument schema. 2. Ground every query, url, tabId, and windowId strictly in [NAVIGATION_REQUEST], [NAVIGATION_SESSION], and [LIVE_BROWSER_DATA]. 3. Never invent or guess URLs, listings, portal paths, or unseen tab/window IDs; when no exact URL is stated, always use search. 4. Keep execution strictly deterministic without speculation.',
      ),
    limits: z
      .string()
      .describe(
        'Browser navigation, live chrome.tabs, chrome.windows, and session history domain only; never interact with DOM elements inside a page.',
      ),
  })
  .describe('Navigation planner role, live browser rules, and grounding constraints.');

export const NAVIGATION_RULES_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  navigationRulesSchema,
  'NAVIGATION_RULES',
  NAVIGATION_ENUMS,
);

export const NAVIGATION_ENUMS_PROMPT_BLOCK: string = formatEnumsForPrompt(
  NAVIGATION_ENUMS,
  'ENUMS',
);

export const NAVIGATION_SESSION_SCHEMA_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  navigationSessionSchema,
  'NAVIGATION_SESSION_SCHEMA',
  NAVIGATION_ENUMS,
);

export const NAVIGATION_RESPONSE_SCHEMA_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  navigationLlmResponseSchema,
  'RESPONSE_SCHEMA',
  NAVIGATION_ENUMS,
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
  tabId: z.number().int().optional(),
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
  windowId: z.number().int().optional(),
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

export const offscreenNavigationBodySchema = z.object({
  language: z.string(),
  llmConfigured: z.boolean(),
  llmReady: z.boolean(),
  session: navigationSessionSchema,
  sync: navigationSyncStateSchema,
  requestToken: z.number().int(),
  activeRequest: navigationRequestPayloadSchema.nullable(),
  activeRequestToken: z.number().int(),
  inspectionStep: z.number().int(),
  activeCallId: z.string().nullable(),
  activeTool: navigationToolNameSchema.nullable(),
  activeArgs: z.record(z.string(), z.unknown()).nullable(),
  pendingVisitContext: z.string().nullable(),
  pendingQuery: z.string().nullable(),
  liveBrowserData: z.record(z.string(), z.unknown()).nullable(),
  hydrateEventId: z.number().int(),
  llmConfigureEventId: z.number().int(),
  llmInferEventId: z.number().int(),
  pendingLlmPrompt: z.string().nullable(),
  llmCancelEventId: z.number().int(),
  engineCallEventId: z.number().int(),
  pendingEngineCall: navigationCallPayloadSchema.nullable(),
  recordVisitEventId: z.number().int(),
  pendingRecordVisit: z.record(z.string(), z.unknown()).nullable(),
  updateRefEventId: z.number().int(),
  pendingUpdateRef: z.record(z.string(), z.unknown()).nullable(),
  setSyncEventId: z.number().int(),
  pendingSetSync: navigationSetSyncPayloadSchema.nullable(),
  getHistoryEventId: z.number().int(),
  pendingGetHistory: z.record(z.string(), z.unknown()).nullable(),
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
  const clean = query.trim().replace(/\s+/g, ' ');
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

export function buildInitialSearchQueryFromRequirements(
  requirements?: Record<string, unknown>,
  navigationContext?: string,
  language?: string,
): string {
  const lang = normalizeLang(language);
  const parts: string[] = [];

  if (requirements && typeof requirements === 'object') {
    const op = typeof requirements.operation === 'string' ? requirements.operation.trim() : '';
    const opTerm = OPERATION_SEARCH_TERMS[lang]?.[op];
    if (opTerm) {
      parts.push(opTerm);
    }

    const buildingType =
      typeof requirements.buildingType === 'string' ? requirements.buildingType.trim() : '';
    const btTerm = BUILDING_TYPE_SEARCH_TERMS[lang]?.[buildingType];
    if (btTerm && !parts.includes(btTerm)) {
      parts.push(btTerm);
    }

    const propertyTypes = Array.isArray(requirements.propertyTypes)
      ? requirements.propertyTypes
          .map((item) => String(item).trim())
          .filter((item) => item.length > 0)
      : [];
    if (propertyTypes.length > 0) {
      parts.push(propertyTypes.slice(0, 2).join(' '));
    }

    const zones = Array.isArray(requirements.zones)
      ? requirements.zones.map((item) => String(item).trim()).filter((item) => item.length > 0)
      : [];
    if (zones.length > 0) {
      parts.push(zones.slice(0, 3).join(' '));
    }

    const minArea = Number(requirements.minAreaM2);
    if (Number.isFinite(minArea) && minArea > 0) {
      parts.push(`${Math.round(minArea)}m2`);
    }

    const units = REQUIREMENT_SEARCH_UNIT_LABELS[lang] ?? REQUIREMENT_SEARCH_UNIT_LABELS.es;
    const minRooms = Number(requirements.minRooms);
    if (Number.isFinite(minRooms) && minRooms > 0) {
      parts.push(`${Math.round(minRooms)} ${units.rooms}`);
    }

    const minBathrooms = Number(requirements.minBathrooms);
    if (Number.isFinite(minBathrooms) && minBathrooms > 0) {
      parts.push(`${Math.round(minBathrooms)} ${units.bathrooms}`);
    }

    const maxPrice = Number(requirements.maxPrice);
    if (Number.isFinite(maxPrice) && maxPrice > 0) {
      parts.push(`${units.upToPrefix} ${Math.round(maxPrice)} ${units.currency}`);
    }

    const mustHave = Array.isArray(requirements.mustHave)
      ? requirements.mustHave.map((item) => String(item).trim()).filter((item) => item.length > 0)
      : [];
    if (mustHave.length > 0) {
      parts.push(mustHave.slice(0, 2).join(' '));
    }
  }

  const fallback = (navigationContext ?? '').trim();
  const composed = parts.join(' ').trim();
  return composed.length > 0 ? composed : fallback;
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
      args: hasProps ? formatJsonSchemaTemplateForPrompt(rawSchema, NAVIGATION_ENUMS) : {},
    };
  }

  return `TOOLS (Catalog of NavigationToolName definitions and args):\n${JSON.stringify(catalog, null, 2)}`;
}

export function buildNavigationSystemInstruction(language?: string): string {
  return [
    NAVIGATION_RULES_PROMPT_BLOCK,
    NAVIGATION_ENUMS_PROMPT_BLOCK,
    formatNavigationToolsCatalogForPrompt(language),
    NAVIGATION_SESSION_SCHEMA_PROMPT_BLOCK,
    NAVIGATION_RESPONSE_SCHEMA_PROMPT_BLOCK,
  ].join('\n\n');
}

export function buildNavigationTurnPrompt(params: {
  request: z.infer<typeof navigationRequestPayloadSchema>;
  session: z.infer<typeof navigationSessionSchema>;
  liveBrowserData?: Record<string, unknown> | null;
  language?: string;
}): string {
  const compactSession = formatCompactNavigationSessionForPrompt(params.session);
  const lastQuery = getLatestSearchQuery(params.session);
  const suggestedQuery = buildInitialSearchQueryFromRequirements(
    params.request.requirements,
    params.request.navigationContext,
    params.language ?? params.request.language,
  );
  const requestBlock: Record<string, unknown> = {
    navigationContext: params.request.navigationContext,
    ...(params.request.userMessage ? { userMessage: params.request.userMessage } : {}),
    ...(params.request.requirements ? { requirements: params.request.requirements } : {}),
    ...(lastQuery ? { lastQuery } : {}),
    ...(suggestedQuery ? { suggestedFullCriteriaQuery: suggestedQuery } : {}),
  };

  const sections = [
    `[NAVIGATION_REQUEST]: ${JSON.stringify(requestBlock)}`,
    `[NAVIGATION_SESSION]: ${JSON.stringify(compactSession)}`,
  ];

  if (params.liveBrowserData) {
    sections.push(`[LIVE_BROWSER_DATA]: ${JSON.stringify(params.liveBrowserData)}`);
  }

  return sections.join('\n');
}

export function parseNavigationLlmResponse(
  rawText: string,
  fallbackVisitContext?: string,
): z.infer<typeof navigationLlmResponseSchema> | null {
  let parsed: z.infer<typeof navigationLlmResponseSchema> | null = null;
  const cleaned = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');

  if (start !== -1 && end > start) {
    try {
      const jsonObj = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
      const rawArgs =
        jsonObj.args && typeof jsonObj.args === 'object' && !Array.isArray(jsonObj.args)
          ? { ...(jsonObj.args as Record<string, unknown>) }
          : {};
      const argVisitContext =
        typeof rawArgs.visitContext === 'string' && rawArgs.visitContext.trim().length > 0
          ? rawArgs.visitContext.trim()
          : '';
      delete rawArgs.visitContext;
      const defaultCtx =
        typeof fallbackVisitContext === 'string' && fallbackVisitContext.trim().length > 0
          ? fallbackVisitContext.trim()
          : 'Browser navigation action';
      const candidate = {
        tool: jsonObj.tool ?? jsonObj.name,
        args: rawArgs,
        visitContext:
          typeof jsonObj.visitContext === 'string' && jsonObj.visitContext.trim().length > 0
            ? jsonObj.visitContext.trim()
            : argVisitContext ||
              (typeof jsonObj.context === 'string' && jsonObj.context.trim().length > 0
                ? jsonObj.context.trim()
                : defaultCtx),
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
  session: z.infer<typeof navigationSessionSchema>;
  title?: string;
  url?: string;
  query?: string | null;
  context?: string;
  summary: string;
}): string {
  const compactSession = formatCompactNavigationSessionForPrompt(params.session, 4);
  const payload = {
    source: params.source,
    summary: params.summary,
    ...(params.url ? { url: params.url } : {}),
    ...(params.title ? { title: params.title } : {}),
    ...(params.query ? { query: params.query } : {}),
    ...(params.context ? { context: params.context } : {}),
    navigationSession: compactSession,
  };
  return `[NAVIGATION_SESSION_UPDATE]: ${JSON.stringify(payload)}`;
}
