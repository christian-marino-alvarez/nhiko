import { TASK_PLANNER_MAX_STEP_DELAY_MS } from '@nhiko/capability-task-planner/constants';
import type { TaskStep, TaskStepResult } from '@nhiko/capability-task-planner/types';
import {
  TOOL_DISPATCHER_CONFIRMATION_REMEMBER_SUFFIX_BY_LANGUAGE,
  TOOL_DISPATCHER_CONFIRMATION_SUMMARY_MAX_CHARS,
  TOOL_DISPATCHER_CONFIRMATION_TITLE_MAX_CHARS,
  TOOL_DISPATCHER_CONFIRMATION_TITLE_MAX_WORDS,
  TOOL_DISPATCHER_CONFIRMATION_VOICE_PREFIX_BY_LANGUAGE,
  TOOL_DISPATCHER_CROSS_ORIGIN_NAV_TOOLS,
  TOOL_DISPATCHER_DEFAULT_ACTION_CATEGORIES,
  TOOL_DISPATCHER_DEFAULT_LANGUAGE,
  TOOL_DISPATCHER_MAX_FLOW_STEPS,
  TOOL_DISPATCHER_PAGE_INTERACTION_TOOLS,
  TOOL_DISPATCHER_SERP_QUERY_PARAMS,
  TOOL_DISPATCHER_SERP_SITE_ACCESS_TOOLS,
} from './constants.mjs';
import type {
  PublishedToolDescriptor,
  ToolDispatcherAction,
  ToolDispatcherConfirmationRequired,
  ToolDispatcherPermissionCategory,
  ToolDispatcherSitePermissionsMap,
  ToolDispatcherStepConfirmMeta,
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

export function requiresSiteAccessConfirmation(params: {
  tool: string;
  args: Record<string, unknown>;
  currentUrl?: string | null;
  knownSearchEngineOrigins: ReadonlyArray<string>;
}): boolean {
  const isCrossOriginNavTool = (
    TOOL_DISPATCHER_CROSS_ORIGIN_NAV_TOOLS as readonly string[]
  ).includes(params.tool);
  const destUrl = typeof params.args.url === 'string' ? params.args.url : null;
  const destOrigin = extractHttpOrigin(destUrl);
  const currentOrigin = extractHttpOrigin(params.currentUrl);
  const isCrossOriginNav =
    isCrossOriginNavTool && destOrigin !== null && (!currentOrigin || destOrigin !== currentOrigin);
  const isSerpClick =
    params.tool === 'page.click_at' &&
    isSearchResultsUrl(params.currentUrl, params.knownSearchEngineOrigins);
  return isCrossOriginNav || isSerpClick;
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

export interface StepConfirmationPolicy {
  requiresConfirmation: boolean;
  confirmationGroup?: string;
  grantedBySitePermission?: boolean;
  meta?: ToolDispatcherStepConfirmMeta;
}

function isFormSubmitCall(
  tool: string,
  args: Record<string, unknown>,
  desc: PublishedToolDescriptor,
): boolean {
  const hasFlag = Boolean(desc.requiresConfirmation);
  const argKey = desc.requiresConfirmationArg;
  const hasArg = Boolean(argKey && args[argKey]);
  const hasCategory = args.actionCategory === 'form_submit';
  const isSensitiveFill = tool === 'page.fill_at' && args.sensitive === true;
  return hasFlag || hasArg || hasCategory || isSensitiveFill;
}

function isFilterActionCall(tool: string, args: Record<string, unknown>): boolean {
  const isFilterClick = tool === 'page.click_at' && args.actionCategory === 'filter';
  const isFilterFill =
    tool === 'page.fill_at' && !args.submit && args.actionCategory === 'filter';
  return isFilterClick || isFilterFill;
}

function isFormFillCall(tool: string, args: Record<string, unknown>): boolean {
  const isNonSubmitFill =
    tool === 'page.fill_at' &&
    !args.submit &&
    args.sensitive !== true &&
    args.actionCategory !== 'filter' &&
    args.actionCategory !== 'form_submit';
  return isNonSubmitFill;
}

export function isPageInteractionCall(tool: string, args: Record<string, unknown>): boolean {
  const isInteractionTool = (
    TOOL_DISPATCHER_PAGE_INTERACTION_TOOLS as readonly string[]
  ).includes(tool);
  const isNonFilterNonSubmit =
    args.actionCategory !== 'filter' && args.actionCategory !== 'form_submit';
  return isInteractionTool && isNonFilterNonSubmit;
}

function buildSiteAccessPolicy(
  tool: string,
  args: Record<string, unknown>,
  sitePermissions: ToolDispatcherSitePermissionsMap,
): StepConfirmationPolicy {
  let policy: StepConfirmationPolicy = {
    requiresConfirmation: true,
    confirmationGroup: undefined,
    meta: {
      category: 'site_access',
      rememberable: false,
    },
  };
  if (tool !== 'page.click_at') {
    const destUrl = typeof args.url === 'string' ? args.url : null;
    const origin = extractHttpOrigin(destUrl) ?? undefined;
    const isGranted = Boolean(origin && sitePermissions[origin]?.site_access?.granted === true);
    const confirmationGroup = origin ? `site_access:${origin}` : undefined;
    policy = isGranted
      ? { requiresConfirmation: false }
      : {
          requiresConfirmation: true,
          confirmationGroup,
          meta: {
            category: 'site_access',
            ...(origin ? { origin } : {}),
            rememberable: Boolean(origin),
          },
        };
  }
  return policy;
}

function buildOriginPermissionPolicy(
  category: 'page_interaction' | 'filters' | 'form_fill',
  currentUrl: string | null | undefined,
  sitePermissions: ToolDispatcherSitePermissionsMap,
): StepConfirmationPolicy {
  const origin = extractHttpOrigin(currentUrl) ?? undefined;
  const isGranted = Boolean(origin && sitePermissions[origin]?.[category]?.granted === true);
  const confirmationGroup = origin ? `${category}:${origin}` : category;
  const policy: StepConfirmationPolicy = isGranted
    ? {
        requiresConfirmation: false,
        grantedBySitePermission: true,
      }
    : {
        requiresConfirmation: true,
        confirmationGroup,
        meta: {
          category,
          ...(origin ? { origin } : {}),
          rememberable: Boolean(origin),
        },
      };
  return policy;
}

type ConfirmationPolicyKind = ToolDispatcherPermissionCategory | 'none';

function resolveStepPolicyKind(params: {
  tool: string;
  args: Record<string, unknown>;
  desc: PublishedToolDescriptor;
  currentUrl?: string | null;
  knownSearchEngineOrigins: ReadonlyArray<string>;
}): ConfirmationPolicyKind {
  const isSubmit = isFormSubmitCall(params.tool, params.args, params.desc);
  const isSiteAccess = requiresSiteAccessConfirmation({
    tool: params.tool,
    args: params.args,
    currentUrl: params.currentUrl,
    knownSearchEngineOrigins: params.knownSearchEngineOrigins,
  });
  const isFilter = isFilterActionCall(params.tool, params.args);
  const isFormFill = isFormFillCall(params.tool, params.args);
  const isPageInteraction = isPageInteractionCall(params.tool, params.args);

  const candidates: Array<[boolean, ConfirmationPolicyKind]> = [
    [isSubmit, 'form_submit'],
    [isSiteAccess, 'site_access'],
    [isFilter, 'filters'],
    [isFormFill, 'form_fill'],
    [isPageInteraction, 'page_interaction'],
  ];
  const matched = candidates.find(([matches]) => matches);
  return matched ? matched[1] : 'none';
}

export function classifyStepConfirmationPolicy(params: {
  tool: string;
  args: Record<string, unknown>;
  desc: PublishedToolDescriptor;
  currentUrl?: string | null;
  knownSearchEngineOrigins: ReadonlyArray<string>;
  sitePermissions: ToolDispatcherSitePermissionsMap;
}): StepConfirmationPolicy {
  const matchedKind = resolveStepPolicyKind(params);
  let policy: StepConfirmationPolicy;
  switch (matchedKind) {
    case 'form_submit':
      policy = {
        requiresConfirmation: true,
        meta: { category: 'form_submit', rememberable: false },
      };
      break;
    case 'site_access':
      policy = buildSiteAccessPolicy(params.tool, params.args, params.sitePermissions);
      break;
    case 'filters':
      policy = buildOriginPermissionPolicy('filters', params.currentUrl, params.sitePermissions);
      break;
    case 'form_fill':
      policy = buildOriginPermissionPolicy('form_fill', params.currentUrl, params.sitePermissions);
      break;
    case 'page_interaction':
      policy = buildOriginPermissionPolicy(
        'page_interaction',
        params.currentUrl,
        params.sitePermissions,
      );
      break;
    default:
      policy = { requiresConfirmation: false };
      break;
  }
  return policy;
}

export function mergeSitePermissionGrant(
  existingPermissions: ToolDispatcherSitePermissionsMap,
  origin: string,
  category: ToolDispatcherPermissionCategory,
  timestamp: number,
): ToolDispatcherSitePermissionsMap {
  const currentOriginGrants = existingPermissions[origin] ?? {};
  return {
    ...existingPermissions,
    [origin]: {
      ...currentOriginGrants,
      [category]: {
        granted: true,
        grantedAt: timestamp,
      },
    },
  };
}

function areOriginGrantsEqual(
  currentGrants: Record<string, { granted: boolean; grantedAt: number }>,
  nextGrants: Record<string, { granted: boolean; grantedAt: number }>,
): boolean {
  const currentCategories = Object.keys(currentGrants);
  const nextCategories = Object.keys(nextGrants);
  let equal = currentCategories.length === nextCategories.length;
  if (equal) {
    equal = currentCategories.every((category) => {
      const currentGrant = currentGrants[category];
      const nextGrant = nextGrants[category];
      const hasBoth = Boolean(currentGrant && nextGrant);
      return (
        hasBoth &&
        currentGrant.granted === nextGrant.granted &&
        currentGrant.grantedAt === nextGrant.grantedAt
      );
    });
  }
  return equal;
}

export function areSitePermissionsEqual(
  current: ToolDispatcherSitePermissionsMap,
  next: ToolDispatcherSitePermissionsMap,
): boolean {
  const currentOrigins = Object.keys(current);
  const nextOrigins = Object.keys(next);
  let equal = currentOrigins.length === nextOrigins.length;
  if (equal) {
    equal = currentOrigins.every((origin) => {
      const currentGrants = current[origin];
      const nextGrants = next[origin];
      const hasBoth = Boolean(currentGrants && nextGrants);
      return hasBoth && areOriginGrantsEqual(currentGrants, nextGrants);
    });
  }
  return equal;
}

export function trimTrailingTruncatedConnector(text: string): string {
  const cleaned = text.replace(/[,.;:!?-]+$/g, '').trim();
  const words = cleaned ? cleaned.split(/\s+/) : [];
  const connectorPattern = /^[\p{L}]{1,3}$/u;
  while (words.length > 2 && connectorPattern.test(words[words.length - 1] ?? '')) {
    words.pop();
  }
  const result = words.join(' ').replace(/[,.;:!?-]+$/g, '').trim();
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
  const bounded = truncateToMaxChars(joined, maxChars);
  const wasTruncated = bounded.length < normalized.length;
  const result = wasTruncated ? trimTrailingTruncatedConnector(bounded) : bounded;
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

export function buildRememberVoiceCommand(voiceCommand: string, language: string): string {
  const normalizedLang = language.trim().toLowerCase();
  const baseLang = normalizedLang.split(/[-_]/)[0] || TOOL_DISPATCHER_DEFAULT_LANGUAGE;
  const defaultSuffix =
    TOOL_DISPATCHER_CONFIRMATION_REMEMBER_SUFFIX_BY_LANGUAGE[TOOL_DISPATCHER_DEFAULT_LANGUAGE] ??
    'siempre';
  const suffix = TOOL_DISPATCHER_CONFIRMATION_REMEMBER_SUFFIX_BY_LANGUAGE[baseLang] ?? defaultSuffix;
  const cleanCommand = voiceCommand.trim();
  const result = cleanCommand ? `${cleanCommand} ${suffix}` : suffix;
  return result;
}

export function buildConfirmationRequiredRecord(params: {
  taskId: string;
  confirmationId: string;
  rawTitle?: string;
  rawSummary?: string;
  summaries?: string[];
  confirmMeta?: ToolDispatcherStepConfirmMeta;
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
  const formattedSummaries =
    params.summaries && params.summaries.length > 1
      ? params.summaries
          .map((item) => truncateToMaxChars(item, TOOL_DISPATCHER_CONFIRMATION_SUMMARY_MAX_CHARS))
          .filter((item) => item.length > 0)
      : undefined;
  const meta = params.confirmMeta;
  const origin = meta?.origin?.trim() || undefined;
  const canRemember = Boolean(meta?.rememberable === true && origin);
  const rememberVoiceCommand = canRemember
    ? buildRememberVoiceCommand(voiceCommand, params.language)
    : undefined;
  return {
    taskId: params.taskId,
    confirmationId: params.confirmationId,
    title,
    summary,
    ...(formattedSummaries && formattedSummaries.length > 1
      ? { summaries: formattedSummaries }
      : {}),
    voiceCommand,
    ...(meta ? { category: meta.category, rememberable: canRemember } : {}),
    ...(origin ? { origin } : {}),
    ...(rememberVoiceCommand ? { rememberVoiceCommand } : {}),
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

function isNullSchemaVariant(variant: unknown): boolean {
  const isObj = typeof variant === 'object' && variant !== null && !Array.isArray(variant);
  const record = isObj ? (variant as Record<string, unknown>) : null;
  const isDirectNull = record?.type === 'null';
  const isUnionNull = Array.isArray(record?.type) && record.type.includes('null');
  return isDirectNull || isUnionNull;
}

export function schemaAllowsNull(propSchema: unknown): boolean {
  const isObj =
    typeof propSchema === 'object' && propSchema !== null && !Array.isArray(propSchema);
  let allowed = false;
  if (isObj) {
    const record = propSchema as Record<string, unknown>;
    const hasDirectNull = isNullSchemaVariant(record);
    const anyOfVariants = Array.isArray(record.anyOf) ? record.anyOf : [];
    const oneOfVariants = Array.isArray(record.oneOf) ? record.oneOf : [];
    const hasAnyOfNull = anyOfVariants.some(isNullSchemaVariant);
    const hasOneOfNull = oneOfVariants.some(isNullSchemaVariant);
    allowed = hasDirectNull || hasAnyOfNull || hasOneOfNull;
  }
  return allowed;
}

export function stripDisallowedNullArgs(
  args: Record<string, unknown>,
  inputSchema?: Record<string, unknown>,
): Record<string, unknown> {
  const rawProperties = inputSchema?.properties;
  const isPropsObj =
    typeof rawProperties === 'object' && rawProperties !== null && !Array.isArray(rawProperties);
  const properties = isPropsObj ? (rawProperties as Record<string, unknown>) : {};
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args)) {
    const propSchema = properties[key];
    const keepEntry = value !== null || schemaAllowsNull(propSchema);
    if (keepEntry) {
      result[key] = value;
    }
  }
  return result;
}

function resolveAllowedActionCategories(desc: PublishedToolDescriptor): readonly string[] {
  const properties = desc.inputSchema.properties as Record<string, unknown> | undefined;
  const actionCategoryProp = properties?.actionCategory as Record<string, unknown> | undefined;
  const rawEnum = actionCategoryProp?.enum;
  const stringValues = Array.isArray(rawEnum)
    ? rawEnum.filter((item): item is string => typeof item === 'string')
    : [];
  const allowed: readonly string[] =
    stringValues.length > 0 ? stringValues : TOOL_DISPATCHER_DEFAULT_ACTION_CATEGORIES;
  return allowed;
}

function sanitizeActionCategoryArg(
  args: Record<string, unknown>,
  desc: PublishedToolDescriptor,
): Record<string, unknown> {
  const hasActionCategory = Object.prototype.hasOwnProperty.call(args, 'actionCategory');
  const shouldCheck = desc.domain === 'interaction-page' && hasActionCategory;
  const allowed = shouldCheck ? resolveAllowedActionCategories(desc) : [];
  const rawValue = args.actionCategory;
  const isValid = typeof rawValue === 'string' && allowed.includes(rawValue);
  let result = args;
  if (shouldCheck && !isValid) {
    const { actionCategory: _omittedCategory, ...restArgs } = args;
    result = restArgs;
  }
  return result;
}

export function buildMappedStepArgs(
  args: Record<string, unknown>,
  desc: PublishedToolDescriptor,
  actionHash: string | null,
): Record<string, unknown> {
  const { delayMs: _omittedDelayMs, confirmed: _omittedConfirmed, ...withoutInternal } = args;
  const withoutDisallowedNulls = stripDisallowedNullArgs(withoutInternal, desc.inputSchema);
  const sanitizedArgs = sanitizeActionCategoryArg(withoutDisallowedNulls, desc);
  let result: Record<string, unknown> = sanitizedArgs;
  const trimmedHash = actionHash?.trim() || '';
  if (desc.domain === 'interaction-page' && trimmedHash.length > 0) {
    result = { ...sanitizedArgs, actionHash: trimmedHash };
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
  sitePermissions?: ToolDispatcherSitePermissionsMap;
}): { step: TaskStep; confirmMeta?: ToolDispatcherStepConfirmMeta } {
  const mappedArgs = buildMappedStepArgs(
    params.action.args,
    params.desc,
    params.actionHash,
  );
  const delayMs = extractStepDelayMs(params.action.args);
  const policy = classifyStepConfirmationPolicy({
    tool: params.action.tool,
    args: mappedArgs,
    desc: params.desc,
    currentUrl: params.currentUrl,
    knownSearchEngineOrigins: params.knownSearchEngineOrigins ?? [],
    sitePermissions: params.sitePermissions ?? {},
  });
  const requiresConfirmation = policy.requiresConfirmation;
  const shouldStampSiteConfirmed =
    policy.grantedBySitePermission === true &&
    !requiresConfirmation &&
    params.desc.domain === 'interaction-page';
  const finalArgs = shouldStampSiteConfirmed
    ? { ...mappedArgs, confirmed: true }
    : mappedArgs;
  const primaryAim = params.action.aim?.trim() || params.stepAim?.trim() || undefined;
  const fallbackGoal = params.goal.trim() || undefined;
  const confirmationTitle = requiresConfirmation
    ? buildConfirmationTitle(primaryAim, fallbackGoal, params.action.tool)
    : undefined;
  const confirmationSummary = requiresConfirmation
    ? buildConfirmationSummary(primaryAim, fallbackGoal, params.action.tool)
    : undefined;

  const step: TaskStep = {
    id: `${params.taskId}_step_${params.stepNumber}_${params.action.tool}`,
    action: params.action.tool,
    args: finalArgs,
    mutex: params.desc.domain ?? 'page',
    resource: params.desc.resource ?? 'page',
    mutates: !params.desc.readOnly,
    persistOnCancel: Boolean(params.desc.persistOnCancel),
    ...(delayMs !== undefined ? { delayMs } : {}),
    ...(requiresConfirmation ? { requiresConfirmation: true } : {}),
    ...(policy.confirmationGroup ? { confirmationGroup: policy.confirmationGroup } : {}),
    ...(confirmationTitle ? { confirmationTitle } : {}),
    ...(confirmationSummary ? { confirmationSummary } : {}),
  };

  return {
    step,
    ...(policy.meta ? { confirmMeta: policy.meta } : {}),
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
  const normalizedArgs = stripDisallowedNullArgs(action.args, desc.inputSchema);
  const dedupeKey =
    desc.dedupeInPlan === true ? buildActionDedupeKey(action.tool, normalizedArgs) : null;
  const isDuplicate = dedupeKey ? seenKeys.includes(dedupeKey) : false;
  if (!isDuplicate) {
    const normalizedAction: ToolDispatcherAction = { ...action, args: normalizedArgs };
    items.push({ action: normalizedAction, desc });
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
  sitePermissions?: ToolDispatcherSitePermissionsMap;
}): {
  steps: TaskStep[];
  seenIdempotentKeys: string[];
  stepConfirmMetaById: Record<string, ToolDispatcherStepConfirmMeta>;
} {
  const items: Array<{ action: ToolDispatcherAction; desc: PublishedToolDescriptor }> = [];
  const seenKeys: string[] = [];
  for (const action of params.actions) {
    const desc = params.toolsByName[action.tool];
    if (desc && items.length < TOOL_DISPATCHER_MAX_FLOW_STEPS) {
      appendIfEligible(items, seenKeys, action, desc);
    }
  }
  const steps: TaskStep[] = [];
  const stepConfirmMetaById: Record<string, ToolDispatcherStepConfirmMeta> = {};
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    const mapped = mapActionToTaskStep({
      taskId: params.taskId,
      stepNumber: index + 1,
      goal: params.goal,
      stepAim: params.stepAim,
      actionHash: params.actionHash,
      action: item.action,
      desc: item.desc,
      currentUrl: params.currentUrl,
      knownSearchEngineOrigins: params.knownSearchEngineOrigins,
      sitePermissions: params.sitePermissions,
    });
    steps.push(mapped.step);
    if (mapped.confirmMeta) {
      stepConfirmMetaById[mapped.step.id] = mapped.confirmMeta;
    }
  }
  return { steps, seenIdempotentKeys: seenKeys, stepConfirmMetaById };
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
