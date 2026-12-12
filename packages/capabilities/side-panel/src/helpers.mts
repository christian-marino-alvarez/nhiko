import { DEFAULT_SIDE_PANEL_TOOLS } from './constants.mts';
import { propertyNoteItemSchema, sidePanelCallPayloadSchema } from './schema.mts';
import type { PropertyNoteItem, SidePanelCallPayload } from './types.mts';

const HOST_PREFIX_TOKENS = new Set(['www', 'm', 'mobile', 'app']);
const MULTI_PART_TLD_SECOND_LEVEL = new Set(['co', 'com', 'org', 'net', 'gov', 'edu']);

/**
 * Builds the dynamically localized tool catalog published by EngineSidePanel.
 */
export function buildSidePanelToolsCatalog(language?: string): {
  domain: 'side-panel';
  executor: 'dispatcher';
  resource: 'side-panel';
  tools: Array<{
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
    domain: 'side-panel';
    executor: 'dispatcher';
    resource: 'side-panel';
    readOnly: boolean;
    persistOnCancel: boolean;
    scopes: readonly ('initial' | 'active' | 'serp' | 'followup_nav' | 'followup_portal')[];
    priority: number;
  }>;
} {
  const lang = language === 'en' ? 'en' : 'es';
  const rawTools = DEFAULT_SIDE_PANEL_TOOLS[lang] ?? DEFAULT_SIDE_PANEL_TOOLS.es;
  return {
    domain: 'side-panel',
    executor: 'dispatcher',
    resource: 'side-panel',
    tools: rawTools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: { ...(tool.inputSchema as Record<string, unknown>) },
      domain: 'side-panel' as const,
      executor: 'dispatcher' as const,
      resource: 'side-panel' as const,
      readOnly: false,
      persistOnCancel: false,
      scopes: ['initial', 'active'] as const,
      priority: 55,
    })),
  };
}

/**
 * Parses and validates an incoming side-panel WebMCP call envelope.
 */
export function parseSidePanelCall(raw: unknown): SidePanelCallPayload | null {
  const parsed = sidePanelCallPayloadSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

function summarizeDefaultSidePanelAction(
  action: string,
  payload: Record<string, unknown>,
): string {
  let summary = `Side panel action "${action}" completed.`;
  switch (action) {
    case 'open_saved_properties': {
      const count = typeof payload.count === 'number' ? payload.count : 0;
      summary =
        count > 0
          ? `Opened saved properties side panel with ${count} saved listing(s).`
          : 'Opened saved properties side panel (no saved listings yet).';
      break;
    }
    case 'close_saved_properties':
      summary = 'Closed saved properties side panel.';
      break;
    case 'rate_saved_property':
      summary = 'Updated saved property star rating.';
      break;
    case 'remove_saved_property':
      summary = 'Removed saved property from side panel.';
      break;
    case 'open_workspace': {
      const tab =
        typeof payload.tab === 'string' && payload.tab.trim().length > 0
          ? payload.tab.trim()
          : 'properties';
      summary = `Opened Nhiko Workspace (${tab}).`;
      break;
    }
    default:
      break;
  }
  return summary;
}

/**
 * Formats a concise human-readable summary of a completed side-panel tool call.
 */
export function summarizeSidePanelResultPayload(
  action: string,
  payload: Record<string, unknown>,
): string {
  const explicitSummary =
    typeof payload.summary === 'string' && payload.summary.trim().length > 0
      ? payload.summary.trim()
      : '';
  return explicitSummary || summarizeDefaultSidePanelAction(action, payload);
}

function parseHttpUrl(rawUrl?: string): URL | null {
  let parsed: URL | null = null;
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (trimmed.length > 0) {
    try {
      const candidate = new URL(trimmed);
      const isHttp = candidate.protocol === 'http:' || candidate.protocol === 'https:';
      parsed = isHttp ? candidate : null;
    } catch {
      parsed = null;
    }
  }
  return parsed;
}

function formatHostnameLabel(hostname: string): string {
  const rawParts = hostname.toLowerCase().split('.').filter(Boolean);
  const firstToken = rawParts[0] ?? '';
  const parts =
    rawParts.length > 2 && HOST_PREFIX_TOKENS.has(firstToken) ? rawParts.slice(1) : rawParts;
  let coreToken = parts[0] ?? '';
  if (parts.length >= 2) {
    const secondLast = parts[parts.length - 2] ?? '';
    const useThirdLast = parts.length >= 3 && MULTI_PART_TLD_SECOND_LEVEL.has(secondLast);
    coreToken = useThirdLast ? (parts[parts.length - 3] ?? secondLast) : secondLast;
  }
  const cleaned = coreToken.replace(/[-_]+/g, ' ').trim();
  const formatted =
    cleaned.length > 0 ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : '';
  return formatted;
}

/**
 * Derives language-agnostic portal label and home origin URL purely from `new URL(url)`.
 */
export function resolvePortalMetadata(
  url?: string,
  explicitPortal?: string,
): { portalLabel?: string; portalHomeUrl?: string } {
  const parsed = parseHttpUrl(url);
  const portalHomeUrl = parsed ? `${parsed.protocol}//${parsed.hostname}` : undefined;
  const trimmedExplicit = typeof explicitPortal === 'string' ? explicitPortal.trim() : '';
  const derivedLabel = parsed ? formatHostnameLabel(parsed.hostname) : '';
  const portalLabel = trimmedExplicit || derivedLabel || undefined;
  return {
    ...(portalLabel ? { portalLabel } : {}),
    ...(portalHomeUrl ? { portalHomeUrl } : {}),
  };
}

function normalizeSingleNoteItem(entry: unknown, index: number): PropertyNoteItem | null {
  const obj = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : null;
  const rawText = typeof obj?.text === 'string' ? obj.text.trim() : '';
  let result: PropertyNoteItem | null = null;
  if (obj && rawText.length > 0) {
    const rawId = typeof obj.id === 'string' ? obj.id.trim() : '';
    const rawCreatedAt =
      typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : 0;
    const candidate = {
      id: rawId || `note-${index + 1}`,
      tag: obj.tag,
      origin: obj.origin,
      text: rawText,
      createdAt: rawCreatedAt,
    };
    const parsed = propertyNoteItemSchema.safeParse(candidate);
    result = parsed.success ? parsed.data : null;
  }
  return result;
}

function collectNormalizedNoteItems(rawNoteItems: unknown): PropertyNoteItem[] {
  const list = Array.isArray(rawNoteItems) ? rawNoteItems : [];
  const items: PropertyNoteItem[] = [];
  for (let i = 0; i < list.length; i += 1) {
    const normalized = normalizeSingleNoteItem(list[i], i);
    if (normalized) {
      items.push(normalized);
    }
  }
  return items;
}

/**
 * Normalizes legacy `notes` string and structured `noteItems[]` into unified `PropertyNoteItem[]`.
 */
export function normalizePropertyNoteItems(
  rawNotes?: unknown,
  rawNoteItems?: unknown,
): PropertyNoteItem[] {
  const items = collectNormalizedNoteItems(rawNoteItems);
  const legacyText = typeof rawNotes === 'string' ? rawNotes.trim() : '';
  const hasLegacyAlready = legacyText.length > 0 && items.some((item) => item.text === legacyText);
  if (legacyText.length > 0 && !hasLegacyAlready) {
    items.unshift({
      id: 'note-legacy',
      tag: 'general',
      origin: 'user',
      text: legacyText,
      createdAt: 0,
    });
  }
  return items;
}
