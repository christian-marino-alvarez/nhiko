import {
  DEFAULT_INTERACTION_PAGE_TOOLS,
  INTERACTION_PAGE_READ_ONLY_TOOLS,
  INTERACTION_PAGE_TOOL_METADATA,
} from './constants.mjs';
import {
  interactionPageCallEnvelopeSchema,
  interactionPageToolNameSchema,
} from './schema.mjs';
import type { InteractionPageToolName } from './types.mts';

const READ_ONLY_INTERACTION_PAGE_TOOL_SET = new Set<string>(INTERACTION_PAGE_READ_ONLY_TOOLS);

/**
 * Builds the WebMCP catalog published by EngineInteractionPage.
 */
export function buildInteractionPageToolsCatalog(language?: string): {
  domain: 'interaction-page';
  executor: 'dispatcher';
  resource: 'page';
  tools: Array<{
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
    domain: 'interaction-page';
    executor: 'dispatcher';
    resource: 'page';
    readOnly: boolean;
    persistOnCancel: boolean;
    scopes: readonly ('initial' | 'active' | 'serp' | 'followup_nav' | 'followup_portal')[];
    priority: number;
  }>;
} {
  const lang = language === 'en' ? 'en' : 'es';
  const rawTools = DEFAULT_INTERACTION_PAGE_TOOLS[lang] ?? DEFAULT_INTERACTION_PAGE_TOOLS.es;
  return {
    domain: 'interaction-page',
    executor: 'dispatcher',
    resource: 'page',
    tools: rawTools.map((tool) => {
      const meta = INTERACTION_PAGE_TOOL_METADATA[tool.name];
      return {
        name: tool.name,
        description: tool.description,
        inputSchema: { ...(tool.inputSchema as Record<string, unknown>) },
        domain: 'interaction-page' as const,
        executor: 'dispatcher' as const,
        resource: 'page' as const,
        readOnly: READ_ONLY_INTERACTION_PAGE_TOOL_SET.has(tool.name),
        persistOnCancel: false,
        scopes: meta?.scopes ?? [],
        priority: meta?.priority ?? 80,
      };
    }),
  };
}

/**
 * Parses and validates an incoming InteractionPage tool call envelope.
 */
export function parseInteractionPageCall(
  raw: unknown,
): {
  callId: string;
  toolName: InteractionPageToolName;
  args: Record<string, unknown>;
} | null {
  let result: {
    callId: string;
    toolName: InteractionPageToolName;
    args: Record<string, unknown>;
  } | null = null;

  const parsed = interactionPageCallEnvelopeSchema.safeParse(raw);
  const candidateName = parsed.success ? (parsed.data.name ?? parsed.data.tool ?? '').trim() : '';
  const validatedTool = interactionPageToolNameSchema.safeParse(candidateName);
  if (parsed.success && validatedTool.success) {
    const rawArgs = (parsed.data.args ?? parsed.data.arguments ?? {}) as Record<string, unknown>;
    const callId = parsed.data.callId?.trim() || `ip_${Date.now()}`;
    result = {
      callId,
      toolName: validatedTool.data,
      args: { ...rawArgs, callId },
    };
  }

  return result;
}

function formatClickSummary(data: Record<string, unknown>): string {
  const target = String(data.matchedText ?? data.matchedSelector ?? 'element');
  const revealed = typeof data.revealedText === 'string' ? data.revealedText.trim() : '';
  const successSummary = revealed
    ? `Clicked "${target}". Revealed text: ${revealed.slice(0, 1000)}`
    : `Clicked "${target}".`;
  return data.clicked ? successSummary : `Could not click "${target}".`;
}

function formatLinkSummaryEntry(item: unknown): string {
  let entry = '';
  if (item && typeof item === 'object') {
    const rec = item as { text?: unknown; context?: unknown };
    const text = String(rec.text ?? '').trim();
    const context = typeof rec.context === 'string' ? rec.context.trim() : '';
    const formatted = context ? `${context} — ${text}` : text;
    entry = text ? formatted : '';
  }
  return entry;
}

function formatListedLinksSummary(data: Record<string, unknown>): string {
  const links = Array.isArray(data.links) ? data.links : [];
  const labels = links.slice(0, 15).map(formatLinkSummaryEntry).filter(Boolean);
  return labels.length > 0
    ? `Visible links (${links.length}): ${labels.join(' | ')}`
    : `Found ${links.length} visible links.`;
}

function formatListedMenuItemsSummary(data: Record<string, unknown>): string {
  const items = Array.isArray(data.items) ? data.items : [];
  const labels = items
    .slice(0, 15)
    .map((item) =>
      item && typeof item === 'object'
        ? String((item as { text?: unknown }).text ?? '').trim()
        : '',
    )
    .filter(Boolean);
  return labels.length > 0
    ? `Visible menu items (${items.length}): ${labels.join(' | ')}`
    : `Found ${items.length} menu items.`;
}

function formatInteractionPageDefaultSummary(
  tool: string,
  data: Record<string, unknown>,
): string {
  let summary = `Completed ${tool}.`;
  switch (tool) {
    case 'page_click':
      summary = formatClickSummary(data);
      break;
    case 'page_scroll':
      summary = `Scrolled ${String(data.direction ?? 'down')} to y=${String(data.scrollY ?? 0)}.`;
      break;
    case 'page_listen_event': {
      const eventName = String(data.eventName ?? 'event');
      summary = data.fired
        ? `Captured "${eventName}" event on ${String(data.targetTag ?? 'target')}.`
        : `Timed out waiting for "${eventName}" event.`;
      break;
    }
    case 'page_select_dropdown': {
      const choice = String(data.selectedText ?? data.selectedValue ?? 'option');
      summary = data.selected ? `Selected "${choice}".` : `Could not select "${choice}".`;
      break;
    }
    case 'page_read_text': {
      const text = String(data.text ?? '').replace(/\s+/g, ' ').trim();
      summary = text.length > 0 ? text.slice(0, 1500) : 'No visible text found on page.';
      break;
    }
    case 'page_list_links':
      summary = formatListedLinksSummary(data);
      break;
    case 'page_list_menu_items':
      summary = formatListedMenuItemsSummary(data);
      break;
    case 'page_list_form_items': {
      const forms = Array.isArray(data.forms) ? data.forms : [];
      summary = `Found ${forms.length} forms with ${String(data.totalFields ?? 0)} fields.`;
      break;
    }
    case 'page_fill_form':
      summary = `Filled ${String(data.filledCount ?? 0)}/${String(data.totalRequested ?? 0)} form fields${data.submitted ? ' and submitted' : ''}.`;
      break;
    case 'page_fill_field':
      summary = data.filled
        ? `Filled field "${String(data.selector ?? data.tagName ?? 'input')}".`
        : 'Could not find target field to fill.';
      break;
    default:
      break;
  }
  return summary;
}

/**
 * Formats a concise human-readable summary for a completed InteractionPage tool execution.
 */
export function summarizeInteractionPageResultPayload(
  tool: string,
  rawPayload: Record<string, unknown>,
): string {
  const data =
    rawPayload.data && typeof rawPayload.data === 'object'
      ? (rawPayload.data as Record<string, unknown>)
      : rawPayload;
  const explicitSummary =
    typeof rawPayload.summary === 'string' && rawPayload.summary.trim().length > 0
      ? rawPayload.summary.trim()
      : '';
  return explicitSummary || formatInteractionPageDefaultSummary(tool, data);
}
