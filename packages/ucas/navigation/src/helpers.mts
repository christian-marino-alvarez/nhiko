import {
  DEFAULT_NAVIGATION_TOOLS,
  DEFAULT_SEARCH_ENGINE_BASE_URL,
  MAX_NAVIGATION_HISTORY_ENTRIES,
  MAX_PROMPT_HISTORY_ENTRIES,
  NAVIGATION_ACTION_SUMMARY_LABELS,
  NAVIGATION_DEFAULT_LANGUAGE,
  NAVIGATION_INSPECTION_TOOL_NAMES,
  NAVIGATION_PAGE_SUMMARY_LABELS,
  NAVIGATION_SUBVIEW_PATH_SUFFIX_PATTERN,
  NAVIGATION_TOOL_METADATA,
  PROTECTED_URL_PREFIXES,
  SEARCH_ENGINE_HOSTS,
  SEARCH_QUERY_URL_PARAMS,
} from './constants.mjs';
import {
  navigationSessionSchema,
  navigationSyncStateSchema,
} from './schema.mjs';
import type {
  NavigationHistoryEntry,
  NavigationPageInterpretation,
  NavigationRecordInterpretationPayload,
  NavigationSessionData,
  NavigationSyncState,
  NavigationToolName,
} from './types.mts';

const INSPECTION_TOOL_SET = new Set<string>(NAVIGATION_INSPECTION_TOOL_NAMES);

function normalizeLang(language?: string): 'es' | 'en' {
  const base = (language ?? NAVIGATION_DEFAULT_LANGUAGE).split('-')[0]?.toLowerCase() ?? 'es';
  return base === 'en' ? 'en' : 'es';
}

export function createEmptyNavigationSession(
  id: string = `nav_${Date.now()}`,
): NavigationSessionData {
  return {
    id,
    aim: null,
    currentTabId: null,
    currentWindowId: null,
    history: [],
  };
}

export function createDefaultNavigationSyncState(): NavigationSyncState {
  return {
    pendingAssistantInference: false,
    revision: 0,
    reason: null,
    updatedAt: Date.now(),
  };
}

export function normalizeNavigationSession(raw: unknown): NavigationSessionData {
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

export function normalizeNavigationSyncState(raw: unknown): NavigationSyncState {
  const parsed = navigationSyncStateSchema.safeParse(raw);
  return parsed.success ? parsed.data : createDefaultNavigationSyncState();
}

export function normalizeNavigationHistoryUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let normalized = trimmed;

  try {
    const parsed = new URL(trimmed);
    const cleanedPath = parsed.pathname
      .replace(NAVIGATION_SUBVIEW_PATH_SUFFIX_PATTERN, '')
      .replace(/\/+$/, '');
    normalized = `${parsed.origin}${cleanedPath || '/'}${parsed.search}`;
  } catch {
    normalized = trimmed
      .split('#')[0]
      .replace(NAVIGATION_SUBVIEW_PATH_SUFFIX_PATTERN, '')
      .replace(/\/+$/, '');
  }

  return normalized;
}

export function appendOrUpdateNavigationVisit(
  session: NavigationSessionData,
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
  session: NavigationSessionData;
  entry: NavigationHistoryEntry;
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
  const isSameCanonicalPage = Boolean(
    lastEntry &&
      normalizeNavigationHistoryUrl(lastEntry.url) === normalizeNavigationHistoryUrl(cleanUrl),
  );
  let finalEntry: NavigationHistoryEntry = {
    url: cleanUrl,
    title: cleanTitle,
    query: cleanQuery,
    context: cleanContext,
  };

  if (lastEntry && isSameCanonicalPage) {
    const cleanUrlIsSubview = NAVIGATION_SUBVIEW_PATH_SUFFIX_PATTERN.test(cleanUrl);
    const lastUrlIsSubview = NAVIGATION_SUBVIEW_PATH_SUFFIX_PATTERN.test(lastEntry.url);
    const preferredUrl = cleanUrlIsSubview && !lastUrlIsSubview ? lastEntry.url : cleanUrl;
    finalEntry = {
      url: preferredUrl,
      title: cleanTitle !== cleanUrl ? cleanTitle : lastEntry.title,
      query: cleanQuery ?? lastEntry.query,
      context:
        cleanContext !== 'Browser page visit' && cleanContext.length > 0
          ? cleanContext
          : lastEntry.context,
      ...(lastEntry.interpretation ? { interpretation: lastEntry.interpretation } : {}),
    };
    nextHistory[lastIndex] = finalEntry;
  } else {
    nextHistory.push(finalEntry);
  }

  const trimmedHistory = nextHistory.slice(-MAX_NAVIGATION_HISTORY_ENTRIES);
  const nextSession: NavigationSessionData = {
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

export function recordNavigationHistoryInterpretation(
  session: NavigationSessionData,
  payload: NavigationRecordInterpretationPayload,
): {
  session: NavigationSessionData;
  updated: boolean;
} {
  const targetKey = normalizeNavigationHistoryUrl(payload.url);
  let targetIndex = -1;
  for (let i = session.history.length - 1; i >= 0; i -= 1) {
    const entry = session.history[i];
    if (entry && normalizeNavigationHistoryUrl(entry.url) === targetKey) {
      targetIndex = i;
      break;
    }
  }

  let resultSession = session;
  let updated = false;
  if (targetIndex >= 0) {
    const nextHistory = session.history.map((item, idx) =>
      idx === targetIndex
        ? {
            ...item,
            interpretation: {
              facts: payload.facts.slice(0, 480),
              actions: payload.actions.slice(0, 8),
              updatedAt: payload.updatedAt ?? Date.now(),
            },
          }
        : item,
    );
    resultSession = {
      ...session,
      history: nextHistory,
    };
    updated = true;
  }

  return {
    session: resultSession,
    updated,
  };
}

export function findNavigationHistoryInterpretation(
  session: NavigationSessionData | null | undefined,
  url?: string | null,
): NavigationPageInterpretation | null {
  let found: NavigationPageInterpretation | null = null;
  if (session && url && url.trim().length > 0) {
    const targetKey = normalizeNavigationHistoryUrl(url);
    for (let i = session.history.length - 1; i >= 0; i -= 1) {
      const entry = session.history[i];
      if (entry && normalizeNavigationHistoryUrl(entry.url) === targetKey && entry.interpretation) {
        found = entry.interpretation;
        break;
      }
    }
  }
  return found;
}

export function getLatestSearchQuery(session: NavigationSessionData): string | null {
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

export function resolvePreviousHistoryUrl(
  session: NavigationSessionData,
  currentUrl?: string | null,
): string | null {
  let previousUrl: string | null = null;
  const trimmedCurrent = typeof currentUrl === 'string' ? currentUrl.trim() : '';
  const latestHistoryUrl = session.history[session.history.length - 1]?.url?.trim() ?? '';
  const referenceUrl = isNavigableHttpUrl(trimmedCurrent) ? trimmedCurrent : latestHistoryUrl;
  const normalizedReference = referenceUrl ? normalizeNavigationHistoryUrl(referenceUrl) : '';

  for (let i = session.history.length - 1; i >= 0; i--) {
    const candidate = session.history[i]?.url?.trim() ?? '';
    const isDifferentTarget =
      isNavigableHttpUrl(candidate) &&
      normalizeNavigationHistoryUrl(candidate) !== normalizedReference;
    if (isDifferentTarget) {
      previousUrl = candidate;
      break;
    }
  }
  return previousUrl;
}

export function formatCompactNavigationSessionForPrompt(
  session: NavigationSessionData,
  maxEntries: number = MAX_PROMPT_HISTORY_ENTRIES,
): NavigationSessionData {
  const seen = new Set<string>();
  const reversedDistinct: NavigationHistoryEntry[] = [];

  for (let i = session.history.length - 1; i >= 0; i--) {
    const entry = session.history[i];
    if (!entry) continue;
    const key = normalizeNavigationHistoryUrl(entry.url) || entry.title.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    reversedDistinct.push(entry);
    if (reversedDistinct.length >= maxEntries) break;
  }

  return {
    id: session.id,
    currentTabId: session.currentTabId,
    currentWindowId: session.currentWindowId,
    history: reversedDistinct.reverse(),
    aim: session.aim,
  };
}

export function resolveNavigationToolDescriptors(language?: string): Array<{
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}> {
  const lang = normalizeLang(language);
  const tools = DEFAULT_NAVIGATION_TOOLS[lang] ?? DEFAULT_NAVIGATION_TOOLS.es;
  return tools
    .filter((tool) => tool.name !== 'none')
    .map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: { ...(tool.inputSchema as Record<string, unknown>) },
    }));
}

export function buildNavigationToolsCatalog(language?: string): {
  domain: 'navigation';
  executor: 'navigation';
  resource: 'page';
  tools: Array<{
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
    domain: 'navigation';
    executor: 'navigation';
    resource: 'page';
    readOnly: boolean;
    persistOnCancel: boolean;
    scopes: readonly ('initial' | 'active' | 'serp' | 'followup_nav' | 'followup_portal')[];
    priority: number;
  }>;
} {
  return {
    domain: 'navigation',
    executor: 'navigation',
    resource: 'page',
    tools: resolveNavigationToolDescriptors(language).map((tool) => {
      const meta = NAVIGATION_TOOL_METADATA[tool.name];
      return {
        ...tool,
        domain: 'navigation' as const,
        executor: 'navigation' as const,
        resource: 'page' as const,
        readOnly: INSPECTION_TOOL_SET.has(tool.name),
        persistOnCancel: false,
        scopes: meta?.scopes ?? [],
        priority: meta?.priority ?? 80,
      };
    }),
  };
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
    const hasHttpScheme = lower.startsWith('http://') || lower.startsWith('https://');
    valid = !isProtected && hasHttpScheme;
  }
  return valid;
}

function parseNavigableUrlCandidate(trimmed: string): string | null {
  let normalized: string | null = null;
  const lower = trimmed.toLowerCase();
  const isProtected = PROTECTED_URL_PREFIXES.some((prefix) => lower.startsWith(prefix));
  if (!isProtected && trimmed.length > 0) {
    const candidate =
      lower.startsWith('http://') || lower.startsWith('https://')
        ? trimmed
        : `https://${trimmed}`;
    try {
      const parsed = new URL(candidate);
      const isHttpProtocol = parsed.protocol === 'http:' || parsed.protocol === 'https:';
      normalized = isHttpProtocol ? parsed.toString() : null;
    } catch {
      normalized = null;
    }
  }
  return normalized;
}

export function normalizeDestinationUrl(rawUrl?: string | null): string | null {
  return typeof rawUrl === 'string' ? parseNavigableUrlCandidate(rawUrl.trim()) : null;
}

export function buildSearchUrlFromQuery(query: string): string {
  const stripped = query.replace(/\bsite:([^\s]+)/gi, (full, host: string) => {
    const lowerHost = host.toLowerCase();
    return SEARCH_ENGINE_HOSTS.some((known) => lowerHost.includes(known)) ? '' : full;
  });
  const clean = stripped.trim().replace(/\s+/g, ' ');
  return `${DEFAULT_SEARCH_ENGINE_BASE_URL}${encodeURIComponent(clean)}`;
}

function extractQueryParamFromParsedUrl(parsed: URL): string | null {
  let extracted: string | null = null;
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
  return extracted;
}

export function extractSearchQueryFromUrl(rawUrl?: string | null): string | null {
  let extracted: string | null = null;
  if (isNavigableHttpUrl(rawUrl) && rawUrl) {
    try {
      extracted = extractQueryParamFromParsedUrl(new URL(rawUrl));
    } catch {
      extracted = null;
    }
  }
  return extracted;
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
  tool: NavigationToolName,
  data: Record<string, unknown> | undefined,
  language?: string,
): string {
  const lang = normalizeLang(language);
  const labels = NAVIGATION_ACTION_SUMMARY_LABELS[lang] ?? NAVIGATION_ACTION_SUMMARY_LABELS.es;
  let summary = labels.defaultTemplate.replace('{tool}', tool);

  switch (tool) {
    case 'get_tabs': {
      const count = typeof data?.count === 'number' ? data.count : 0;
      summary = labels.getTabsTemplate.replace('{count}', String(count));
      break;
    }
    case 'get_windows': {
      const count = typeof data?.count === 'number' ? data.count : 0;
      summary = labels.getWindowsTemplate.replace('{count}', String(count));
      break;
    }
    case 'get_navigation_history': {
      const entries = Array.isArray(data?.history) ? data.history.length : 0;
      summary = labels.getHistoryTemplate.replace('{count}', String(entries));
      break;
    }
    case 'capture_screen':
      summary = labels.captureScreen;
      break;
    case 'close_tab':
      summary = labels.closeTab;
      break;
    case 'focus_tab':
      summary = labels.focusTab;
      break;
    case 'close_window':
      summary = labels.closeWindow;
      break;
    case 'focus_window':
      summary = labels.focusWindow;
      break;
    default:
      break;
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
