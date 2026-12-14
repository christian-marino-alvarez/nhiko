import { TASK_PLANNER_MAX_STEP_DELAY_MS } from '@nhiko/capability-task-planner/constants';
import type { TaskStep, TaskStepResult } from '@nhiko/capability-task-planner/types';
import {
  TOOL_DISPATCHER_CONFIRMATION_SUMMARY_MAX_CHARS,
  TOOL_DISPATCHER_CONFIRMATION_TITLE_MAX_CHARS,
  TOOL_DISPATCHER_CONFIRMATION_TITLE_MAX_WORDS,
  TOOL_DISPATCHER_CONFIRMATION_VOICE_PREFIX_BY_LANGUAGE,
  TOOL_DISPATCHER_DEFAULT_LANGUAGE,
  TOOL_DISPATCHER_MAX_FLOW_STEPS,
  TOOL_DISPATCHER_SERP_QUERY_PARAMS,
  TOOL_DISPATCHER_SERP_SITE_ACCESS_TOOLS,
} from './constants.mjs';
import type {
  PublishedToolDescriptor,
  ToolDispatcherAction,
  ToolDispatcherConfirmationRequired,
  ToolDispatcherStepResultSummary,
} from './types.mjs';

export function humanizeToolName(tool: string): string {
  const spaced = tool.replace(/[._]+/g, ' ');
  const collapsed = spaced.replace(/\s+/g, ' ');
  return collapsed.trim();
}

function parseHttpUrl(rawUrl?: string | null): URL | null {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  let result: URL | null = null;
  if (trimmed) {
    try {
      const parsed = new URL(trimmed);
      const isHttp = parsed.protocol === 'http:' || parsed.protocol === 'https:';
      result = isHttp ? parsed : null;
    } catch {
      result = null;
    }
  }
  return result;
}

export function extractHttpOrigin(rawUrl?: string | null): string | null {
  const parsed = parseHttpUrl(rawUrl);
  return parsed ? parsed.origin : null;
}

export function isSearchResultsUrl(
  rawUrl: string | null | undefined,
  knownSearchEngineOrigins: ReadonlyArray<string>,
): boolean {
  const parsed = parseHttpUrl(rawUrl);
  let result = false;
  if (parsed) {
    const hasSearchQueryParam = TOOL_DISPATCHER_SERP_QUERY_PARAMS.some((param) => {
      const val = parsed.searchParams.get(param);
      return Boolean(val && val.trim().length > 0);
    });
    const isSearchPath = /^\/search\/?$/i.test(parsed.pathname);
    const isKnownOrigin = knownSearchEngineOrigins.includes(parsed.origin);
    const matchedKnownOrigin = isKnownOrigin && (hasSearchQueryParam || isSearchPath);
    const matchedStructuralSerp = isSearchPath && hasSearchQueryParam;
    result = matchedKnownOrigin || matchedStructuralSerp;
  }
  return result;
}

export function requiresSerpSiteAccessConfirmation(params: {
  tool: string;
  args: Record<string, unknown>;
  currentUrl?: string | null;
  knownSearchEngineOrigins: ReadonlyArray<string>;
}): boolean {
  const isSerp = isSearchResultsUrl(params.currentUrl, params.knownSearchEngineOrigins);
  const isSiteAccessTool = (TOOL_DISPATCHER_SERP_SITE_ACCESS_TOOLS as readonly string[]).includes(
    params.tool,
  );
  let result = false;
  if (isSerp && isSiteAccessTool) {
    const destUrl = typeof params.args.url === 'string' ? params.args.url : null;
    const destOrigin = extractHttpOrigin(destUrl);
    const currentOrigin = extractHttpOrigin(params.currentUrl);
    const isCrossOriginNav = Boolean(destOrigin && currentOrigin && destOrigin !== currentOrigin);
    result = params.tool === 'page.click_at' ? true : isCrossOriginNav;
  }
  return result;
}

export function appendKnownSearchOrigin(
  existingOrigins: ReadonlyArray<string>,
  origin: string,
  maxOrigins: number,
): string[] {
  const withoutDuplicate = existingOrigins.filter((item) => item !== origin);
  const appended = [...withoutDuplicate, origin];
  const result = appended.slice(-maxOrigins);
  return result;
}

export function truncateToMaxChars(rawText: string, maxChars: number): string {
  const normalized = rawText.replace(/\s+/g, ' ').trim();
  let result = normalized;
  if (normalized.length > maxChars) {
    const sliced = normalized.slice(0, maxChars);
    const lastSpace = sliced.lastIndexOf(' ');
    const halfLimit = Math.floor(maxChars * 0.5);
    const cutoff = lastSpace > halfLimit ? sliced.slice(0, lastSpace) : sliced;
    result = cutoff.replace(/[,.;:!?-]+$/g, '').trim();
  }
  return result;
}

export function truncateToMaxWordsAndChars(
  rawText: string,
  maxWords: number,
  maxChars: number,
): string {
  const normalized = rawText.replace(/\s+/g, ' ').trim();
  const words = normalized ? normalized.split(' ') : [];
  const limitedWords = words.slice(0, maxWords);
  const joined = limitedWords.join(' ');
  const result = truncateToMaxChars(joined, maxChars);
  return result;
}

export function buildConfirmationTitle(
  primaryText: string | undefined,
  fallbackText: string | undefined,
  tool: string,
): string {
  const toolLabel = humanizeToolName(tool);
  const primary = primaryText?.trim() || '';
  const fallback = fallbackText?.trim() || '';
  const source = primary || fallback || toolLabel;
  let result = truncateToMaxWordsAndChars(
    source,
    TOOL_DISPATCHER_CONFIRMATION_TITLE_MAX_WORDS,
    TOOL_DISPATCHER_CONFIRMATION_TITLE_MAX_CHARS,
  );
  if (!result) {
    result = truncateToMaxWordsAndChars(
      toolLabel,
      TOOL_DISPATCHER_CONFIRMATION_TITLE_MAX_WORDS,
      TOOL_DISPATCHER_CONFIRMATION_TITLE_MAX_CHARS,
    );
  }
  return result || 'Confirm';
}

export function buildConfirmationSummary(
  primaryText: string | undefined,
  fallbackText: string | undefined,
  tool: string,
): string {
  const toolLabel = humanizeToolName(tool);
  const primary = primaryText?.trim() || '';
  const fallback = fallbackText?.trim() || '';
  const source = primary || fallback || toolLabel;
  const result = truncateToMaxChars(source, TOOL_DISPATCHER_CONFIRMATION_SUMMARY_MAX_CHARS);
  return result;
}

export function buildConfirmationVoiceCommand(title: string, language: string): string {
  const normalizedLang = language.trim().toLowerCase();
  const baseLang = normalizedLang.split(/[-_]/)[0] || TOOL_DISPATCHER_DEFAULT_LANGUAGE;
  const defaultPrefix =
    TOOL_DISPATCHER_CONFIRMATION_VOICE_PREFIX_BY_LANGUAGE[TOOL_DISPATCHER_DEFAULT_LANGUAGE] ??
    'Confirmo';
  const prefix = TOOL_DISPATCHER_CONFIRMATION_VOICE_PREFIX_BY_LANGUAGE[baseLang] ?? defaultPrefix;
  const cleanTitle = title.trim();
  const loweredTitle = cleanTitle.toLowerCase();
  const loweredPrefix = prefix.toLowerCase();
  const alreadyPrefixed = loweredTitle.startsWith(loweredPrefix);
  let result = cleanTitle ? `${prefix} ${cleanTitle}` : prefix;
  if (alreadyPrefixed && cleanTitle) {
    result = cleanTitle;
  }
  return result;
}

export function buildConfirmationRequiredRecord(params: {
  taskId: string;
  confirmationId: string;
  rawTitle?: string;
  rawSummary?: string;
  goal?: string;
  stepAim?: string | null;
  goalText?: string | null;
  language: string;
  expiresAt: number;
  timestamp: number;
}): ToolDispatcherConfirmationRequired {
  const primaryTitle = params.rawTitle?.trim() || params.stepAim?.trim() || undefined;
  const fallbackTitle = params.goalText?.trim() || params.goal?.trim() || undefined;
  const title = buildConfirmationTitle(primaryTitle, fallbackTitle, 'confirm');
  const primarySummary = params.rawSummary?.trim() || params.stepAim?.trim() || undefined;
  const fallbackSummary = params.goalText?.trim() || params.goal?.trim() || title;
  const summary = buildConfirmationSummary(primarySummary, fallbackSummary, title);
  const voiceCommand = buildConfirmationVoiceCommand(title, params.language);
  return {
    taskId: params.taskId,
    confirmationId: params.confirmationId,
    title,
    summary,
    voiceCommand,
    expiresAt: params.expiresAt,
    timestamp: params.timestamp,
  };
}

export function buildActionDedupeKey(tool: string, args: Record<string, unknown>): string {
  const serialized = JSON.stringify(args);
  return `${tool}|${serialized}`;
}

export function extractStepDelayMs(args: Record<string, unknown>): number | undefined {
  const raw = args.delayMs;
  let result: number | undefined = undefined;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    const rounded = Math.round(raw);
    result = Math.min(rounded, TASK_PLANNER_MAX_STEP_DELAY_MS);
  }
  return result;
}

export function buildMappedStepArgs(
  args: Record<string, unknown>,
  domain: string | undefined,
  actionHash: string | null,
): Record<string, unknown> {
  const { delayMs: _omittedDelayMs, ...cleanArgs } = args;
  let result: Record<string, unknown> = cleanArgs;
  const trimmedHash = actionHash?.trim() || '';
  if (domain === 'interaction-page' && trimmedHash.length > 0) {
    result = { ...cleanArgs, actionHash: trimmedHash };
  }
  return result;
}

export function mapActionToTaskStep(params: {
  taskId: string;
  stepNumber: number;
  goal: string;
  stepAim: string | null;
  actionHash: string | null;
  action: ToolDispatcherAction;
  desc: PublishedToolDescriptor;
  currentUrl?: string | null;
  knownSearchEngineOrigins?: ReadonlyArray<string>;
}): TaskStep {
  const mappedArgs = buildMappedStepArgs(
    params.action.args,
    params.desc.domain,
    params.actionHash,
  );
  const delayMs = extractStepDelayMs(params.action.args);
  const hasFlag = Boolean(params.desc.requiresConfirmation);
  const argKey = params.desc.requiresConfirmationArg;
  const hasArg = Boolean(argKey && mappedArgs[argKey]);
  const requiresSerpAccess = requiresSerpSiteAccessConfirmation({
    tool: params.action.tool,
    args: mappedArgs,
    currentUrl: params.currentUrl,
    knownSearchEngineOrigins: params.knownSearchEngineOrigins ?? [],
  });
  const requiresConfirmation = hasFlag || hasArg || requiresSerpAccess;
  const primaryAim = params.action.aim?.trim() || params.stepAim?.trim() || undefined;
  const fallbackGoal = params.goal.trim() || undefined;
  const confirmationTitle = requiresConfirmation
    ? buildConfirmationTitle(primaryAim, fallbackGoal, params.action.tool)
    : undefined;
  const confirmationSummary = requiresConfirmation
    ? buildConfirmationSummary(primaryAim, fallbackGoal, params.action.tool)
    : undefined;

  return {
    id: `${params.taskId}_step_${params.stepNumber}_${params.action.tool}`,
    action: params.action.tool,
    args: mappedArgs,
    mutex: params.desc.domain ?? 'page',
    resource: params.desc.resource ?? 'page',
    mutates: !params.desc.readOnly,
    persistOnCancel: Boolean(params.desc.persistOnCancel),
    ...(delayMs !== undefined ? { delayMs } : {}),
    ...(requiresConfirmation ? { requiresConfirmation: true } : {}),
    ...(confirmationTitle ? { confirmationTitle } : {}),
    ...(confirmationSummary ? { confirmationSummary } : {}),
  };
}

function recordDedupeKey(seenKeys: string[], dedupeKey: string | null): void {
  if (dedupeKey) {
    seenKeys.push(dedupeKey);
  }
}

function appendIfEligible(
  items: Array<{ action: ToolDispatcherAction; desc: PublishedToolDescriptor }>,
  seenKeys: string[],
  action: ToolDispatcherAction,
  desc: PublishedToolDescriptor,
): void {
  const dedupeKey =
    desc.dedupeInPlan === true ? buildActionDedupeKey(action.tool, action.args) : null;
  const isDuplicate = Boolean(dedupeKey && seenKeys.includes(dedupeKey));
  if (!isDuplicate) {
    items.push({ action, desc });
    recordDedupeKey(seenKeys, dedupeKey);
  }
}

export function mapActionsToTaskSteps(params: {
  taskId: string;
  goal: string;
  stepAim: string | null;
  actionHash: string | null;
  actions: ToolDispatcherAction[];
  toolsByName: Record<string, PublishedToolDescriptor>;
  currentUrl?: string | null;
  knownSearchEngineOrigins?: ReadonlyArray<string>;
}): { steps: TaskStep[]; seenIdempotentKeys: string[] } {
  const items: Array<{ action: ToolDispatcherAction; desc: PublishedToolDescriptor }> = [];
  const seenKeys: string[] = [];
  for (const action of params.actions) {
    const desc = params.toolsByName[action.tool];
    if (desc && items.length < TOOL_DISPATCHER_MAX_FLOW_STEPS) {
      appendIfEligible(items, seenKeys, action, desc);
    }
  }
  const steps = items.map((item, index) =>
    mapActionToTaskStep({
      taskId: params.taskId,
      stepNumber: index + 1,
      goal: params.goal,
      stepAim: params.stepAim,
      actionHash: params.actionHash,
      action: item.action,
      desc: item.desc,
      currentUrl: params.currentUrl,
      knownSearchEngineOrigins: params.knownSearchEngineOrigins,
    }),
  );
  return { steps, seenIdempotentKeys: seenKeys };
}

export function computeIsPureNonVisualData(
  results: TaskStepResult[],
  toolsByName: Record<string, PublishedToolDescriptor>,
): boolean {
  const allValid = results.every((item) => {
    const desc = toolsByName[item.action];
    const isUserData = desc?.domain === 'user-data' && desc?.resource === 'user-data';
    const isSidePanel = desc?.domain === 'side-panel' && desc?.resource === 'side-panel';
    return item.ok && (isUserData || isSidePanel);
  });
  return results.length > 0 && allValid;
}

export function resolvePrimaryDomain(
  lastStepResult: ToolDispatcherStepResultSummary | null,
  results: TaskStepResult[],
  toolsByName: Record<string, PublishedToolDescriptor>,
): string | undefined {
  const lastResult = results[results.length - 1];
  const lastTool = lastStepResult?.tool ?? lastResult?.action;
  let primaryDomain: string | undefined = undefined;
  if (lastTool) {
    primaryDomain = toolsByName[lastTool]?.domain;
  }
  return primaryDomain;
}
