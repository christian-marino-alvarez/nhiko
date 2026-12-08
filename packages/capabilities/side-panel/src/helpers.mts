import { DEFAULT_SIDE_PANEL_TOOLS } from './constants.mts';
import { sidePanelCallPayloadSchema } from './schema.mts';
import type { SidePanelCallPayload } from './types.mts';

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
