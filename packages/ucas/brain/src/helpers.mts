import { z } from 'zod';
import { TASK_PLANNER_MAX_STEP_DELAY_MS } from '@nhiko/capability-task-planner/constants';
import type { EmbeddingSearchHit } from '@nhiko/capability-embedding-search/types';
import type { TaskStep } from '@nhiko/capability-task-planner/types';
import type { NavigationSessionData } from '@nhiko/uca-navigation/types';
import {
  BRAIN_DEFAULT_LANGUAGE,
  BRAIN_IDEMPOTENT_DEDUPE_TOOLS,
  BRAIN_MAX_FLOW_STEPS,
  BRAIN_NOOP_TOOL_DESC,
  BRAIN_NOOP_TOOL_NAME,
  BRAIN_PLAN_RULES,
  BRAIN_SEQUENTIAL_VISUAL_STEP_DELAY_MS,
  BRAIN_SYNTHESIS_RULES,
  BRAIN_VISUAL_PACED_TOOLS,
} from './constants.mjs';
import {
  brainAnalysisResponseSchema,
  brainToolResultEnvelopeSchema,
  brainVisualElementSchema,
} from './schema.mjs';
import type {
  BrainAction,
  BrainDialogEntry,
  BrainPageContext,
  BrainPublishedTool,
  BrainTurnPayload,
  BrainVisualElement,
} from './types.mjs';

export const BRAIN_ANALYSIS_RESPONSE_JSON_SCHEMA = z.toJSONSchema(
  brainAnalysisResponseSchema,
) as Record<string, unknown>;

export function hasValidBrainActionHash(
  hash?: string | null,
  expiresAt?: number | null,
  now: number = Date.now(),
): boolean {
  const hasToken = typeof hash === 'string' && hash.trim().length > 0;
  const notExpired = typeof expiresAt === 'number' && Number.isFinite(expiresAt) && expiresAt > now;
  return hasToken && notExpired;
}

type DomainToolsMap = Record<string, Array<BrainPublishedTool>>;

export function flattenBrainDomainTools(
  domainTools?: DomainToolsMap | null,
): Array<BrainPublishedTool> {
  const seen = new Set<string>();
  const flat: Array<BrainPublishedTool> = [];
  if (domainTools) {
    for (const list of Object.values(domainTools)) {
      for (const tool of list) {
        if (tool?.name && !seen.has(tool.name)) {
          seen.add(tool.name);
          flat.push(tool);
        }
      }
    }
  }
  return flat;
}

export function findBrainToolDescriptor(
  toolName: string,
  domainTools?: DomainToolsMap | null,
): BrainPublishedTool | undefined {
  const cleanName = toolName.trim();
  const flat = flattenBrainDomainTools(domainTools);
  return flat.find((tool) => tool.name === cleanName);
}

export function isBrainNavigationTool(
  toolName: string,
  domainTools?: DomainToolsMap | null,
): boolean {
  const desc = findBrainToolDescriptor(toolName, domainTools);
  return desc?.domain === 'navigation' || desc?.executor === 'navigation';
}

export function isBrainReadOnlyTool(
  toolName: string,
  domainTools?: DomainToolsMap | null,
): boolean {
  const desc = findBrainToolDescriptor(toolName, domainTools);
  return Boolean(desc?.readOnly);
}

export function sanitizeBrainToolArgs(rawArgs: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawArgs ?? {})) {
    if (value !== undefined && value !== null) {
      clean[key] = value;
    }
  }
  return clean;
}

export function resolveBrainToolsForLlm(
  domainTools?: DomainToolsMap | null,
  includePageTools: boolean = true,
): Array<{
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}> {
  const discovered = flattenBrainDomainTools(domainTools)
    .filter((tool) => includePageTools || tool.domain !== 'interaction-page')
    .sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100))
    .map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    }));

  const noopTool = {
    name: BRAIN_NOOP_TOOL_NAME,
    description: BRAIN_NOOP_TOOL_DESC,
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  };
  return [...discovered, noopTool];
}

export function buildBrainPlanSystemInstruction(
  tools: Array<{ name: string; description: string }>,
  language?: string,
): string {
  const lang = language?.trim() || BRAIN_DEFAULT_LANGUAGE;
  const toolNames = tools.map((tool) => tool.name).join(', ');
  const rulesText = JSON.stringify(BRAIN_PLAN_RULES, null, 2);
  return [
    `sessionLanguage: ${lang}`,
    rulesText,
    `AuthorizedTOOLS: [${toolNames}]`,
  ].join('\n\n');
}

export function buildBrainPlanPrompt(params: {
  turn: BrainTurnPayload;
  navigationSession?: NavigationSessionData | null;
  activePageContext?: BrainPageContext | null;
  matchedVisitedPages?: EmbeddingSearchHit[];
  recentDialogs?: BrainDialogEntry[];
  priorStepResults?: Array<Record<string, unknown>>;
}): string {
  const requestObj = {
    userMessage: params.turn.userMessage,
    ...(params.turn.assistantSpeech ? { assistantSpeech: params.turn.assistantSpeech } : {}),
    ...(params.turn.previousAssistantQuestion
      ? { previousAssistantQuestion: params.turn.previousAssistantQuestion }
      : {}),
    ...(params.turn.activePageTitle ? { activePageTitle: params.turn.activePageTitle } : {}),
    ...(params.turn.requirements ? { requirements: params.turn.requirements } : {}),
    ...(params.turn.planningDirective
      ? { planningDirective: params.turn.planningDirective }
      : {}),
    ...(params.navigationSession ? { navigationSession: params.navigationSession } : {}),
    ...(params.activePageContext ? { activePageContext: params.activePageContext } : {}),
    ...(params.matchedVisitedPages && params.matchedVisitedPages.length > 0
      ? { matchedVisitedPages: params.matchedVisitedPages.slice(0, 5) }
      : {}),
    ...(params.recentDialogs && params.recentDialogs.length > 0
      ? { recentDialogs: params.recentDialogs.slice(-6) }
      : {}),
    ...(params.priorStepResults && params.priorStepResults.length > 0
      ? { priorStepResults: params.priorStepResults }
      : {}),
  };
  const serialized = JSON.stringify(requestObj, null, 2);
  return `[BRAIN_REQUEST]\n${serialized}`;
}

export function buildBrainSynthesisSystemInstruction(language?: string): string {
  const lang = language?.trim() || BRAIN_DEFAULT_LANGUAGE;
  const rulesText = JSON.stringify(BRAIN_SYNTHESIS_RULES, null, 2);
  return [`sessionLanguage: ${lang}`, rulesText].join('\n\n');
}

function stripImageDataUrlFromEntry(entry: Record<string, unknown>): Record<string, unknown> {
  const { imageDataUrl: _ignoredImg, data: rawData, ...rest } = entry;
  let nextData = rawData;
  if (rawData && typeof rawData === 'object' && !Array.isArray(rawData)) {
    const { imageDataUrl: _ignoredNested, ...cleanData } = rawData as Record<string, unknown>;
    nextData = cleanData;
  }
  return {
    ...rest,
    ...(nextData !== undefined ? { data: nextData } : {}),
  };
}

export function buildBrainSynthesisPrompt(params: {
  goal: string;
  combinedSummary: string;
  results: Array<Record<string, unknown>>;
  navigationSession?: NavigationSessionData | null;
  requirements?: Record<string, unknown>;
  priorPageContext?: BrainPageContext | null;
}): string {
  const truncatedSummary =
    params.combinedSummary.length > 4_000
      ? `${params.combinedSummary.slice(0, 4_000)}...`
      : params.combinedSummary;
  const sanitizedResults = params.results.map((entry) => stripImageDataUrlFromEntry(entry));
  const body = JSON.stringify(
    {
      goal: params.goal,
      ...(params.navigationSession ? { navigationSession: params.navigationSession } : {}),
      ...(params.requirements ? { requirements: params.requirements } : {}),
      ...(params.priorPageContext ? { priorPageContext: params.priorPageContext } : {}),
      combinedSummary: truncatedSummary,
      results: sanitizedResults,
    },
    null,
    2,
  );
  return `[TOOL_EXECUTION_RESULTS]\n${body}`;
}

export function parseBrainAnalysisResponse(rawText: string): {
  spoken: string;
  facts: string;
  elements: BrainVisualElement[];
} {
  const trimmed = rawText.trim();
  const parsed = tryParseJsonPayload(trimmed);
  const obj =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  const rawSpoken = typeof obj?.spoken === 'string' ? obj.spoken.trim() : '';
  const rawFacts = typeof obj?.facts === 'string' ? obj.facts.trim() : '';
  const rawElements = Array.isArray(obj?.elements) ? obj.elements : [];
  const elements: BrainVisualElement[] = [];
  for (const item of rawElements) {
    const valid = brainVisualElementSchema.safeParse(item);
    if (valid.success && elements.length < 24) {
      elements.push(valid.data);
    }
  }
  const spoken = rawSpoken || (!obj ? trimmed : '');
  const facts = rawFacts || rawSpoken || trimmed;
  return { spoken, facts, elements };
}

function pushValidActionObjects(rawList: unknown[], target: Array<Record<string, unknown>>): void {
  for (const entry of rawList) {
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      target.push(entry as Record<string, unknown>);
    }
  }
}

function collectActionObjects(raw: unknown): Array<Record<string, unknown>> {
  const items: Array<Record<string, unknown>> = [];
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  if (Array.isArray(raw)) {
    pushValidActionObjects(raw, items);
  } else if (obj && Array.isArray(obj.actions)) {
    pushValidActionObjects(obj.actions, items);
  } else if (obj && (typeof obj.tool === 'string' || typeof obj.name === 'string')) {
    items.push(obj);
  }
  return items;
}

function extractRawActionArgs(candidate: Record<string, unknown>): Record<string, unknown> {
  let result: Record<string, unknown> = {};
  if (candidate.args && typeof candidate.args === 'object' && !Array.isArray(candidate.args)) {
    result = candidate.args as Record<string, unknown>;
  } else if (
    candidate.arguments &&
    typeof candidate.arguments === 'object' &&
    !Array.isArray(candidate.arguments)
  ) {
    result = candidate.arguments as Record<string, unknown>;
  }
  return result;
}

function tryParseJsonPayload(rawText: string): unknown {
  let parsed: unknown = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }
  const start = parsed === null ? rawText.indexOf('{') : -1;
  const end = parsed === null ? rawText.lastIndexOf('}') : -1;
  if (parsed === null && start >= 0 && end > start) {
    try {
      const jsonSlice = rawText.slice(start, end + 1);
      parsed = JSON.parse(jsonSlice);
    } catch {
      parsed = null;
    }
  }
  return parsed;
}

export function parseBrainPlannedActions(
  rawText: string,
  authorizedToolNames: ReadonlySet<string>,
): Array<BrainAction> {
  const actions: Array<BrainAction> = [];
  const trimmed = rawText.trim();
  const seenIdempotent = new Set<string>();
  const parsed = tryParseJsonPayload(trimmed);

  const candidates = collectActionObjects(parsed);
  for (const candidate of candidates) {
    if (actions.length >= BRAIN_MAX_FLOW_STEPS) {
      break;
    }
    const toolName = String(candidate.tool ?? candidate.name ?? '').trim();
    const isAuthorized = Boolean(
      toolName && toolName !== BRAIN_NOOP_TOOL_NAME && authorizedToolNames.has(toolName),
    );
    const rawArgs = extractRawActionArgs(candidate);
    const isIdempotent =
      toolName.startsWith('save_') ||
      (BRAIN_IDEMPOTENT_DEDUPE_TOOLS as readonly string[]).includes(toolName);
    const dedupeKey = `${toolName}|${JSON.stringify(rawArgs)}`;
    const isDuplicate = isIdempotent && seenIdempotent.has(dedupeKey);
    if (isIdempotent && isAuthorized && !isDuplicate) {
      seenIdempotent.add(dedupeKey);
    }
    if (isAuthorized && !isDuplicate) {
      actions.push({ tool: toolName, args: rawArgs });
    }
  }

  return actions;
}

export function mapBrainActionToTaskStep(
  action: BrainAction,
  index: number,
  taskId: string,
  domainTools?: DomainToolsMap | null,
  previousActionTool?: string,
  planRound: number = 1,
): TaskStep {
  const tool = action.tool.trim();
  const desc = findBrainToolDescriptor(tool, domainTools);
  const mutex = desc?.domain ?? 'page';
  const resource = desc?.resource ?? 'page';
  const mutates = desc ? !desc.readOnly : true;
  const persistOnCancel = Boolean(desc?.persistOnCancel);
  const { delayMs: rawDelayMs, ...cleanArgs } = sanitizeBrainToolArgs(action.args);
  const isValidDelay = typeof rawDelayMs === 'number' && Number.isFinite(rawDelayMs) && rawDelayMs > 0;
  const roundedDelay = isValidDelay ? Math.round(rawDelayMs) : 0;
  const explicitDelayMs = isValidDelay
    ? Math.min(roundedDelay, TASK_PLANNER_MAX_STEP_DELAY_MS)
    : 0;
  const isSequentialVisual = Boolean(
    index > 0 &&
      previousActionTool &&
      (BRAIN_VISUAL_PACED_TOOLS as readonly string[]).includes(tool) &&
      (BRAIN_VISUAL_PACED_TOOLS as readonly string[]).includes(previousActionTool),
  );
  const resolvedDelayMs =
    explicitDelayMs > 0
      ? explicitDelayMs
      : isSequentialVisual
        ? BRAIN_SEQUENTIAL_VISUAL_STEP_DELAY_MS
        : undefined;
  const requiresConfirmation =
    tool === 'delete_user_data' || (tool === 'page.fill_at' && cleanArgs.submit === true);
  const confirmationSummary =
    tool === 'delete_user_data'
      ? `delete_user_data (${String(cleanArgs.collection ?? 'data')})`
      : 'page.fill_at (submit)';

  return {
    id: `${taskId}_r${planRound}_step_${index + 1}_${tool}`,
    action: tool,
    args: cleanArgs,
    mutex,
    resource,
    mutates,
    persistOnCancel,
    ...(resolvedDelayMs !== undefined ? { delayMs: resolvedDelayMs } : {}),
    ...(requiresConfirmation ? { requiresConfirmation: true, confirmationSummary } : {}),
  };
}

export function validateBrainToolResultEnvelope(
  rawValue: unknown,
  expectedCallId: string | undefined,
  isErrorChannel: boolean,
): {
  matched: boolean;
  ok: boolean;
  summary: string;
  data: Record<string, unknown>;
} {
  const parsed = brainToolResultEnvelopeSchema.safeParse(rawValue);
  const env = parsed.success ? parsed.data : null;
  const matched = Boolean(env && (!expectedCallId || !env.callId || env.callId === expectedCallId));
  let ok = false;
  let summary = '';
  let data: Record<string, unknown> = {};

  if (env && matched) {
    ok = isErrorChannel ? false : env.ok !== false && !env.error;
    const errMsg = env.error ?? env.message ?? '';
    data = env.data ?? env.result ?? (rawValue as Record<string, unknown>);
    const toolLabel = env.action ?? env.tool ?? env.name ?? 'tool';
    summary = env.summary?.trim() || errMsg.trim() || `${toolLabel} ${ok ? 'completed' : 'failed'}`;
  }

  return { matched, ok, summary, data };
}
