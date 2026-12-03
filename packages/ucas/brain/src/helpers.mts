import { z } from 'zod';
import type { PageMap } from '@nhiko/capability-interaction-page/types';
import { TASK_PLANNER_MAX_STEP_DELAY_MS } from '@nhiko/capability-task-planner/constants';
import type { TaskStep } from '@nhiko/capability-task-planner/types';
import {
  formatEnumsForPrompt,
  formatZodSchemaDescriptionsForPrompt,
} from '@nhiko/uca-llm/helpers';
import { formatCompactNavigationSessionForPrompt } from '@nhiko/uca-navigation/helpers';
import { navigationPageActionItemSchema } from '@nhiko/uca-navigation/schema';
import type {
  NavigationPageActionItem,
  NavigationPageInterpretation,
  NavigationSessionData,
} from '@nhiko/uca-navigation/types';
import {
  BRAIN_BLANK_URL_PATTERN,
  BRAIN_DEFAULT_LANGUAGE,
  BRAIN_ENUMS,
  BRAIN_IDEMPOTENT_DEDUPE_TOOLS,
  BRAIN_MAX_FLOW_STEPS,
  BRAIN_NOOP_TOOL_NAME,
  BRAIN_PAGE_ERROR_TITLE_PATTERN,
  BRAIN_PROMPT_MODES,
  BRAIN_RESPONSE_PROMPTS,
  BRAIN_SEQUENTIAL_VISUAL_STEP_DELAY_MS,
  BRAIN_VISUAL_PACED_TOOLS,
  type BrainPromptModeSpec,
  MAX_BRAIN_RECENT_DIALOGS,
} from './constants.mjs';
import {
  brainAnalysisResponseSchema,
  brainInputSchema,
  brainPlanResponseSchema,
} from './schema.mjs';
import type {
  BrainAction,
  BrainDialogEntry,
  BrainPublishedTool,
  BrainTurnPayload,
} from './types.mjs';

const SEARCH_ENGINE_SERP_URL_PATTERN =
  /^https?:\/\/(?:www\.)?(?:google\.[^/]+|bing\.com|duckduckgo\.com)\/search\b/i;

const CONTACT_FORM_INPUT_LABEL_PATTERN =
  /\b(?:nombre|apellidos?|e-?mail|correo|tel[eé]fono|m[oó]vil|mensaje|comentario|informaci[oó]n|pol[ií]tica de privacidad|privacidad|protecci[oó]n de datos|condiciones|t[eé]rminos|acept[oa]|newsletter|comunicaciones comerciales|recibir\s+(?:inmuebles|alertas|avisos|novedades)|inmuebles\s+similares|recommendations?|contact[-_]?(?:mail|email|phone|tel|name|msg|message)|contactar|dni|nif|contrase[ñn]a|password|phone|first name|last name|your name|full name|privacy policy)\b/i;

type DomainToolsMap = Record<string, ReadonlyArray<BrainPublishedTool>>;

function interpolateBrainPrompt(template: string, langLabel: string): string {
  return template.replaceAll('{{LANG}}', langLabel);
}

export function resolveBrainLanguageLabel(language?: string): string {
  const base = (language ?? BRAIN_DEFAULT_LANGUAGE).split('-')[0]?.toLowerCase() ?? 'es';
  const labels: Record<string, string> = {
    es: 'Spanish',
    en: 'English',
    fr: 'French',
    de: 'German',
    ja: 'Japanese',
  };
  return labels[base] ?? 'Spanish';
}

function buildBrainAnalysisResponseSchemaForLang(langLabel?: string) {
  const effectiveLang = langLabel ?? resolveBrainLanguageLabel(BRAIN_DEFAULT_LANGUAGE);
  return z
    .object({
      spoken: z
        .string()
        .describe(interpolateBrainPrompt(BRAIN_RESPONSE_PROMPTS.ANALYSIS_SPOKEN_DESC, effectiveLang)),
      facts: z
        .string()
        .describe(interpolateBrainPrompt(BRAIN_RESPONSE_PROMPTS.ANALYSIS_FACTS_DESC, effectiveLang)),
      actions: z
        .array(navigationPageActionItemSchema)
        .optional()
        .describe(BRAIN_RESPONSE_PROMPTS.ANALYSIS_ACTIONS_DESC),
    })
    .describe(BRAIN_RESPONSE_PROMPTS.ANALYSIS_RESPONSE_DESC);
}

export function buildBrainRulesPromptBlock(
  modeSpec: BrainPromptModeSpec,
  langLabel: string = 'Spanish',
): string {
  const unifiedSchema = z
    .object({
      persona: z.string().describe(interpolateBrainPrompt(modeSpec.PERSONA, langLabel)),
      language: z.string().describe(interpolateBrainPrompt(modeSpec.LANGUAGE, langLabel)),
      context: z.string().describe(interpolateBrainPrompt(modeSpec.CONTEXT, langLabel)),
      continuity: z.string().describe(interpolateBrainPrompt(modeSpec.CONTINUITY, langLabel)),
      style: z.string().describe(interpolateBrainPrompt(modeSpec.STYLE, langLabel)),
      limits: z.string().describe(interpolateBrainPrompt(modeSpec.LIMITS, langLabel)),
    })
    .describe(modeSpec.DESCRIPTION);

  return formatZodSchemaDescriptionsForPrompt(unifiedSchema, 'BRAIN_RULES');
}

function buildCleanBrainJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const raw = z.toJSONSchema(schema) as Record<string, unknown>;
  const { $schema: _ignored, ...clean } = raw;
  return clean;
}

export const BRAIN_ANALYSIS_RESPONSE_JSON_SCHEMA: Record<string, unknown> =
  buildCleanBrainJsonSchema(brainAnalysisResponseSchema);

export const BRAIN_PLAN_RESPONSE_JSON_SCHEMA: Record<string, unknown> =
  buildCleanBrainJsonSchema(brainPlanResponseSchema);

export function buildBrainPageAnalysisSystemInstruction(language?: string): string {
  const langLabel = resolveBrainLanguageLabel(language);
  return [
    buildBrainRulesPromptBlock(BRAIN_PROMPT_MODES.PAGE_ANALYSIS, langLabel),
    formatZodSchemaDescriptionsForPrompt(
      buildBrainAnalysisResponseSchemaForLang(langLabel),
      'RESPONSE_SCHEMA',
    ),
  ].join('\n\n');
}

export function buildBrainReasoningSystemInstruction(language?: string): string {
  const langLabel = resolveBrainLanguageLabel(language);
  return [
    buildBrainRulesPromptBlock(BRAIN_PROMPT_MODES.REASONING, langLabel),
    formatZodSchemaDescriptionsForPrompt(
      buildBrainAnalysisResponseSchemaForLang(langLabel),
      'RESPONSE_SCHEMA',
    ),
  ].join('\n\n');
}

export function buildBrainVisualAnalysisSystemInstruction(language?: string): string {
  const langLabel = resolveBrainLanguageLabel(language);
  return [
    buildBrainRulesPromptBlock(BRAIN_PROMPT_MODES.VISUAL_ANALYSIS, langLabel),
    formatZodSchemaDescriptionsForPrompt(
      buildBrainAnalysisResponseSchemaForLang(langLabel),
      'RESPONSE_SCHEMA',
    ),
  ].join('\n\n');
}

export const BRAIN_PAGE_ANALYSIS_SYSTEM_INSTRUCTION: string =
  buildBrainPageAnalysisSystemInstruction(BRAIN_DEFAULT_LANGUAGE);

export const BRAIN_REASONING_SYSTEM_INSTRUCTION: string =
  buildBrainReasoningSystemInstruction(BRAIN_DEFAULT_LANGUAGE);

const BRAIN_RULES_PROMPT_BLOCK: string = buildBrainRulesPromptBlock(BRAIN_PROMPT_MODES.TURN_PLAN);

const BRAIN_FOLLOWUP_RULES_PROMPT_BLOCK: string = buildBrainRulesPromptBlock(
  BRAIN_PROMPT_MODES.FOLLOWUP_NAV,
);

const BRAIN_PORTAL_FOLLOWUP_RULES_PROMPT_BLOCK: string = buildBrainRulesPromptBlock(
  BRAIN_PROMPT_MODES.FOLLOWUP_PORTAL,
);

const BRAIN_PLAN_RESPONSE_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  brainPlanResponseSchema,
  'RESPONSE_SCHEMA',
);

const BRAIN_INPUT_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  brainInputSchema,
  'BRAIN_INPUT_SCHEMA',
);

const BRAIN_ALL_ENUMS_PROMPT_BLOCK: string = formatEnumsForPrompt({
  OperationType: BRAIN_ENUMS.OperationType,
  BuildingType: BRAIN_ENUMS.BuildingType,
  PropertyStatus: BRAIN_ENUMS.PropertyStatus,
  AppointmentStatus: BRAIN_ENUMS.AppointmentStatus,
  FavoritePageCategory: BRAIN_ENUMS.FavoritePageCategory,
  ScrollDirection: BRAIN_ENUMS.ScrollDirection,
  ScrollBehavior: BRAIN_ENUMS.ScrollBehavior,
});

const BRAIN_STATIC_SYSTEM_INSTRUCTION: string = [
  BRAIN_RULES_PROMPT_BLOCK,
  BRAIN_ALL_ENUMS_PROMPT_BLOCK,
  BRAIN_RESPONSE_PROMPTS.TOOLS_HEADER,
  BRAIN_INPUT_PROMPT_BLOCK,
  BRAIN_PLAN_RESPONSE_PROMPT_BLOCK,
].join('\n\n');

const BRAIN_STATIC_FOLLOWUP_SYSTEM_INSTRUCTION: string = [
  BRAIN_FOLLOWUP_RULES_PROMPT_BLOCK,
  BRAIN_RESPONSE_PROMPTS.FOLLOWUP_NAV_TOOLS_HEADER,
  BRAIN_INPUT_PROMPT_BLOCK,
  BRAIN_PLAN_RESPONSE_PROMPT_BLOCK,
].join('\n\n');

const BRAIN_STATIC_PORTAL_FOLLOWUP_SYSTEM_INSTRUCTION: string = [
  BRAIN_PORTAL_FOLLOWUP_RULES_PROMPT_BLOCK,
  BRAIN_RESPONSE_PROMPTS.FOLLOWUP_PORTAL_TOOLS_HEADER,
  BRAIN_INPUT_PROMPT_BLOCK,
  BRAIN_PLAN_RESPONSE_PROMPT_BLOCK,
].join('\n\n');

export function buildBrainSystemInstruction(
  _tools?: ReadonlyArray<{ name: string; description: string }>,
  _includePageTools?: boolean,
): string {
  return BRAIN_STATIC_SYSTEM_INSTRUCTION;
}

export function buildBrainFollowupSystemInstruction(
  _tools?: ReadonlyArray<{ name: string; description: string }>,
  includePortalFilterTools: boolean = false,
): string {
  return includePortalFilterTools
    ? BRAIN_STATIC_PORTAL_FOLLOWUP_SYSTEM_INSTRUCTION
    : BRAIN_STATIC_FOLLOWUP_SYSTEM_INSTRUCTION;
}

export function isBrainSerpUrl(url?: string | null): boolean {
  return Boolean(url && SEARCH_ENGINE_SERP_URL_PATTERN.test(url));
}

export function normalizePageUrlForAutoSummary(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let normalized = trimmed;
  try {
    const parsed = new URL(trimmed);
    const cleanedPath = parsed.pathname.replace(/\/+$/, '');
    normalized = `${parsed.origin}${cleanedPath || '/'}${parsed.search}`;
  } catch {
    normalized = trimmed.split('#')[0].replace(/\/+$/, '');
  }
  return normalized;
}

function isContactFormInputLabel(label: string, type: string): boolean {
  return (
    type === 'email' ||
    type === 'tel' ||
    type === 'password' ||
    CONTACT_FORM_INPUT_LABEL_PATTERN.test(label)
  );
}

function flattenDomainTools(domainTools?: DomainToolsMap | null): BrainPublishedTool[] {
  const all: BrainPublishedTool[] = [];
  if (domainTools) {
    for (const group of Object.values(domainTools)) {
      all.push(...group);
    }
  }
  return all;
}

export function findBrainToolDescriptor(
  toolName: string,
  domainTools?: DomainToolsMap | null,
): BrainPublishedTool | undefined {
  const cleanName = toolName.trim();
  return flattenDomainTools(domainTools).find((tool) => tool.name === cleanName);
}

export function isBrainNavigationTool(
  toolName: string,
  domainTools?: DomainToolsMap | null,
): boolean {
  return findBrainToolDescriptor(toolName, domainTools)?.executor === 'navigation';
}

export function isBrainDispatcherTool(
  toolName: string,
  domainTools?: DomainToolsMap | null,
): boolean {
  return findBrainToolDescriptor(toolName, domainTools)?.executor === 'dispatcher';
}

export function isBrainReadAnalysisTool(
  toolName: string,
  domainTools?: DomainToolsMap | null,
): boolean {
  return Boolean(findBrainToolDescriptor(toolName, domainTools)?.readOnly);
}

function isPublishedToolIncludedInTurnPlan(
  tool: BrainPublishedTool,
  includePageTools: boolean,
  hasTrackedTab: boolean,
  isSerp: boolean,
): boolean {
  let included = tool.domain === 'user-data' || tool.domain === 'side-panel';
  if (tool.domain === 'interaction-page') {
    included = includePageTools && tool.scopes.includes(isSerp ? 'serp' : 'active');
  } else if (tool.domain === 'navigation') {
    included = tool.scopes.includes(hasTrackedTab ? 'active' : 'initial');
  }
  return included;
}

export function resolveBrainToolDescriptors(
  domainTools?: DomainToolsMap | null,
  includePageTools: boolean = false,
  hasTrackedTab: boolean = includePageTools,
  isSerp: boolean = false,
): Array<{
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}> {
  const scoped = flattenDomainTools(domainTools)
    .filter((tool) => isPublishedToolIncludedInTurnPlan(tool, includePageTools, hasTrackedTab, isSerp))
    .sort((a, b) => (a.priority ?? 50) - (b.priority ?? 50))
    .map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    }));
  const noopTool = {
    name: BRAIN_NOOP_TOOL_NAME,
    description: BRAIN_RESPONSE_PROMPTS.NOOP_TOOL_DESC,
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  };
  return [noopTool, ...scoped];
}

export function resolveBrainFollowupToolDescriptors(
  domainTools?: DomainToolsMap | null,
  includePortalFilterTools: boolean = false,
): Array<{
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}> {
  const targetScope = includePortalFilterTools ? 'followup_portal' : 'followup_nav';
  const scoped = flattenDomainTools(domainTools)
    .filter((tool) => tool.scopes.includes(targetScope))
    .sort((a, b) => (a.priority ?? 50) - (b.priority ?? 50))
    .map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    }));
  const noopTool = {
    name: BRAIN_NOOP_TOOL_NAME,
    description: includePortalFilterTools
      ? BRAIN_RESPONSE_PROMPTS.FOLLOWUP_NOOP_PORTAL_DESC
      : BRAIN_RESPONSE_PROMPTS.FOLLOWUP_NOOP_SEARCH_DESC,
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  };
  return [noopTool, ...scoped];
}

function sanitizeSummaryLinkText(raw: string): string {
  return raw
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\bwww\.\S+/gi, '')
    .replace(/\s*›\s*[^›]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractCompactLinkHost(rawHref: unknown): string {
  let host = '';
  if (typeof rawHref === 'string' && rawHref.trim().length > 0) {
    try {
      const parsed = new URL(rawHref.trim());
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        host = parsed.hostname.replace(/^www\./i, '').toLowerCase().slice(0, 48);
      }
    } catch {
      host = '';
    }
  }
  return host;
}

function extractCompactLinkHref(rawHref: unknown): string {
  let href = '';
  if (typeof rawHref === 'string') {
    const trimmed = rawHref.trim();
    const lower = trimmed.toLowerCase();
    const isHttp = lower.startsWith('http://') || lower.startsWith('https://');
    if (isHttp && trimmed.length <= 240) {
      href = trimmed;
    }
  }
  return href;
}

function extractVisibleFilterLabels(rawInputs: Array<Record<string, unknown>>): string[] {
  const filterSeen = new Set<string>();
  const filters: string[] = [];
  for (const item of rawInputs) {
    if (filters.length >= 12) break;
    const type = typeof item?.type === 'string' ? item.type.trim().toLowerCase() : '';
    const isHidden = item?.visible === false || type === 'hidden';
    const label = (
      (typeof item?.label === 'string' ? item.label : '') ||
      (typeof item?.placeholder === 'string' ? item.placeholder : '')
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40);
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    const id = typeof item?.id === 'string' ? item.id.trim() : '';
    const contactProbe = [label, name, id].filter(Boolean).join(' ');
    const key = label.toLowerCase();
    const shouldAdd =
      !isHidden && label.length > 0 && !isContactFormInputLabel(contactProbe, type) && !filterSeen.has(key);
    if (shouldAdd) {
      filterSeen.add(key);
      filters.push(label);
    }
  }
  return filters;
}

export function extractCompactPageControls(pageMap: PageMap): {
  filters?: string[];
  links?: string[];
} {
  const raw = pageMap as unknown as Record<string, unknown>;
  const isSerp = SEARCH_ENGINE_SERP_URL_PATTERN.test(pageMap.url ?? '');
  const rawInputs = Array.isArray(raw.inputs) ? (raw.inputs as Array<Record<string, unknown>>) : [];
  const rawLinks = Array.isArray(raw.links) ? (raw.links as Array<Record<string, unknown>>) : [];
  const filters = isSerp ? [] : extractVisibleFilterLabels(rawInputs);

  const linkSeen = new Set<string>();
  const links: string[] = [];
  for (const item of rawLinks) {
    if (links.length >= 8) break;
    const text = sanitizeSummaryLinkText(String(item?.text ?? '')).slice(0, 65);
    const key = text.toLowerCase();
    if (text && !linkSeen.has(key)) {
      linkSeen.add(key);
      links.push(text);
    }
  }

  return {
    ...(filters.length > 0 ? { filters } : {}),
    ...(links.length > 0 ? { links } : {}),
  };
}

export function buildBrainStructuralPageMap(pageMap: PageMap): Record<string, unknown> {
  const raw = pageMap as unknown as Record<string, unknown>;
  const isSerp = SEARCH_ENGINE_SERP_URL_PATTERN.test(pageMap.url ?? '');
  const rawLinks = Array.isArray(raw.links) ? (raw.links as Array<Record<string, unknown>>) : [];
  const rawMenu = Array.isArray(raw.menu) ? (raw.menu as Array<Record<string, unknown>>) : [];
  const rawButtons = Array.isArray(raw.buttons)
    ? (raw.buttons as Array<Record<string, unknown>>)
    : [];
  const rawInputs = Array.isArray(raw.inputs) ? (raw.inputs as Array<Record<string, unknown>>) : [];
  const rawForms = Array.isArray(raw.forms) ? (raw.forms as Array<Record<string, unknown>>) : [];
  const rawHeadings = Array.isArray(raw.headings)
    ? (raw.headings as Array<Record<string, unknown>>)
    : [];
  const rawTextBlocks = Array.isArray(raw.textBlocks)
    ? (raw.textBlocks as Array<Record<string, unknown>>)
    : [];
  const rawImages = Array.isArray(raw.images) ? (raw.images as Array<Record<string, unknown>>) : [];

  const compactHeadings = rawHeadings
    .map((item) => {
      const text = String(item?.text ?? '').trim().slice(0, 100);
      const level = typeof item?.level === 'number' ? item.level : 2;
      const context = typeof item?.context === 'string' ? item.context.trim().slice(0, 80) : '';
      return text
        ? { level, text, ...(context ? { context } : {}) }
        : null;
    })
    .filter((item): item is { level: number; text: string; context?: string } => item !== null)
    .slice(0, 12);

  const compactTextBlocks = isSerp
    ? []
    : rawTextBlocks
        .map((item) => {
          const text = String(item?.text ?? '').trim().slice(0, 160);
          const context = typeof item?.context === 'string' ? item.context.trim().slice(0, 80) : '';
          return text ? { text, ...(context ? { context } : {}) } : null;
        })
        .filter((item): item is { text: string; context?: string } => item !== null)
        .slice(0, 6);

  const compactImages = isSerp
    ? []
    : rawImages
        .filter((item) => item?.visible !== false)
        .map((item) => {
          const alt = String(item?.alt ?? '').trim().slice(0, 90);
          const context = typeof item?.context === 'string' ? item.context.trim().slice(0, 80) : '';
          return alt || context
            ? { ...(alt ? { alt } : {}), ...(context ? { context } : {}) }
            : null;
        })
        .filter((item): item is { alt?: string; context?: string } => item !== null)
        .slice(0, 8);

  const compactLinks = rawLinks
    .map((item) => {
      const text = sanitizeSummaryLinkText(String(item?.text ?? '')).slice(0, 80);
      const context =
        typeof item?.context === 'string'
          ? sanitizeSummaryLinkText(item.context).slice(0, 90)
          : '';
      const host = extractCompactLinkHost(item?.href);
      const href = extractCompactLinkHref(item?.href);
      const rawSelector = typeof item?.selector === 'string' ? item.selector.trim() : '';
      const selector =
        rawSelector.length > 0 && rawSelector.length <= 120 ? rawSelector : '';
      return text
        ? {
            text,
            ...(context ? { context } : {}),
            ...(host ? { host } : {}),
            ...(href ? { href } : {}),
            ...(selector ? { selector } : {}),
          }
        : null;
    })
    .filter(
      (item): item is { text: string; context?: string; host?: string; href?: string; selector?: string } =>
        item !== null,
    )
    .slice(0, 12);

  const compactMenus = isSerp
    ? []
    : rawMenu
        .filter((item) => item?.visible !== false)
        .map((item) => String(item?.text ?? '').trim().slice(0, 50))
        .filter((text) => text.length > 0)
        .slice(0, 10);

  const compactButtons = isSerp
    ? []
    : rawButtons
        .filter((item) => item?.visible !== false)
        .map((item) => {
          const text = String(item?.text ?? '').trim().slice(0, 60);
          const context = typeof item?.context === 'string' ? item.context.trim().slice(0, 70) : '';
          const selector = typeof item?.selector === 'string' ? item.selector.trim() : '';
          return text
            ? { text, ...(context ? { context } : {}), ...(selector ? { selector } : {}) }
            : null;
        })
        .filter((item): item is { text: string; context?: string; selector?: string } => item !== null)
        .slice(0, 18);

  const compactInputs = isSerp
    ? []
    : rawInputs
        .map((item) => {
          const label = typeof item?.label === 'string' ? item.label.trim().slice(0, 60) : '';
          const context =
            typeof item?.context === 'string' ? item.context.trim().slice(0, 70) : '';
          const placeholder =
            typeof item?.placeholder === 'string' ? item.placeholder.trim().slice(0, 60) : '';
          const name = typeof item?.name === 'string' ? item.name.trim() : '';
          const id = typeof item?.id === 'string' ? item.id.trim() : '';
          const type = typeof item?.type === 'string' ? item.type.trim() : '';
          const selector = typeof item?.selector === 'string' ? item.selector.trim() : '';
          const rawOptions = Array.isArray(item?.options)
            ? (item.options as Array<{ text?: unknown; value?: unknown }>)
            : [];
          const optionsSample = rawOptions
            .map((opt) => String(opt?.text ?? opt?.value ?? '').trim().slice(0, 30))
            .filter((optText) => optText.length > 0)
            .slice(0, 6);
          const descriptor = label || context || placeholder || selector;
          const contactProbe = [label, context, placeholder, name, id, selector]
            .filter(Boolean)
            .join(' ');
          return !descriptor || isContactFormInputLabel(contactProbe, type)
            ? null
            : {
                ...(label ? { label } : {}),
                ...(context ? { context } : {}),
                ...(placeholder ? { placeholder } : {}),
                ...(type ? { type } : {}),
                ...(selector ? { selector } : {}),
                ...(optionsSample.length > 0 ? { options: optionsSample } : {}),
              };
        })
        .filter((item): item is Record<string, unknown> => item !== null)
        .slice(0, 14);

  const compactForms =
    isSerp || compactInputs.length === 0
      ? []
      : rawForms
          .map((item) => {
            const id = typeof item?.id === 'string' ? item.id.trim() : '';
            const selector = typeof item?.selector === 'string' ? item.selector.trim() : '';
            const fieldsCount = Array.isArray(item?.fields) ? item.fields.length : 0;
            return {
              ...(id ? { id } : {}),
              ...(selector ? { selector } : {}),
              fieldsCount,
            };
          })
          .slice(0, 4);

  return {
    title: pageMap.title,
    ...(!isSerp && pageMap.url ? { url: pageMap.url.trim().slice(0, 180) } : {}),
    ...(pageMap.description ? { description: pageMap.description.trim().slice(0, 200) } : {}),
    ...(compactHeadings.length > 0 ? { headings: compactHeadings } : {}),
    ...(compactTextBlocks.length > 0 ? { textBlocks: compactTextBlocks } : {}),
    ...(compactImages.length > 0 ? { images: compactImages } : {}),
    ...(compactLinks.length > 0 ? { links: compactLinks } : {}),
    ...(compactMenus.length > 0 ? { menu: compactMenus } : {}),
    ...(compactButtons.length > 0 ? { buttons: compactButtons } : {}),
    ...(compactInputs.length > 0 ? { inputs: compactInputs } : {}),
    ...(compactForms.length > 0 ? { forms: compactForms } : {}),
  };
}

function buildBrainBrowserState(
  pageMap: PageMap | null | undefined,
  compactNavSession: NavigationSessionData | undefined,
  hasNavigated: boolean,
): Record<string, unknown> {
  const url = pageMap?.url?.trim() ?? '';
  const titleAndDesc = `${pageMap?.title ?? ''} ${pageMap?.description ?? ''}`.trim();
  const isBlank = !hasNavigated || !url || BRAIN_BLANK_URL_PATTERN.test(url);
  const isError = !isBlank && BRAIN_PAGE_ERROR_TITLE_PATTERN.test(titleAndDesc);
  const pageStatus = isBlank ? 'blank' : isError ? 'error' : 'ready';
  const historyCount = compactNavSession?.history?.length ?? 0;
  const canGoBack = historyCount > 1;
  const availablePageActions =
    pageStatus === 'ready' && pageMap
      ? [
          ...(pageMap.links?.length ? ['click_links'] : []),
          ...(pageMap.buttons?.length ? ['click_buttons'] : []),
          ...(pageMap.inputs?.length ? ['fill_or_filter_inputs'] : []),
          'scroll',
          'read_text',
          'list_links',
        ]
      : [];

  return {
    pageStatus,
    canGoBack,
    historyCount,
    availablePageActions,
  };
}

export function buildBrainTurnPrompt(params: {
  turn: BrainTurnPayload;
  requirements?: Record<string, unknown> | null;
  navigationSession?: NavigationSessionData | null;
  pageMap?: PageMap | null;
  pageInterpretation?: NavigationPageInterpretation | null;
  recentDialogs?: ReadonlyArray<BrainDialogEntry>;
  hasNavigated?: boolean;
}): string {
  const activePageTitle = params.turn.activePageTitle?.trim() || '';
  const hasPageMap = Boolean(activePageTitle && params.pageMap);
  const effectiveRequirements = params.requirements ?? params.turn.requirements ?? undefined;
  const compactNavSession = params.navigationSession
    ? formatCompactNavigationSessionForPrompt(params.navigationSession, 6)
    : undefined;
  const dialogs = (params.turn.recentDialogs ?? params.recentDialogs ?? [])
    .slice(-4)
    .map((entry) => ({
      role: entry.role,
      text: entry.text.trim().slice(0, 180),
    }));

  const hasNavigated = Boolean(
    params.hasNavigated ??
      (activePageTitle || (params.navigationSession?.history?.length ?? 0) > 0),
  );
  const effectiveNavSession =
    hasNavigated || !compactNavSession?.history?.length ? compactNavSession : undefined;
  const browserState = buildBrainBrowserState(
    hasPageMap ? params.pageMap : null,
    effectiveNavSession,
    hasNavigated,
  );
  const payload: Record<string, unknown> = {
    hasNavigated,
    browserState,
    ...(effectiveRequirements && Object.keys(effectiveRequirements).length > 0
      ? { requirements: effectiveRequirements }
      : {}),
    ...(effectiveNavSession
      ? {
          navigationSession: {
            currentTabId: effectiveNavSession.currentTabId,
            currentWindowId: effectiveNavSession.currentWindowId,
            history: effectiveNavSession.history.map((item) => ({
              title: item.title.slice(0, 90),
              ...(item.url ? { url: item.url.slice(0, 180) } : {}),
              ...(item.query ? { query: item.query } : {}),
            })),
          },
        }
      : {}),
    ...(activePageTitle ? { activePageTitle } : {}),
    ...(hasPageMap && params.pageMap ? { pageMap: buildBrainStructuralPageMap(params.pageMap) } : {}),
    ...(hasPageMap && params.pageMap && params.pageInterpretation
      ? {
          pageInterpretation: {
            facts: params.pageInterpretation.facts.slice(0, 480),
            actions: params.pageInterpretation.actions.slice(0, 8),
          },
        }
      : {}),
    ...(dialogs.length > 0 ? { recentDialogs: dialogs } : {}),
    ...(params.turn.previousAssistantQuestion?.trim()
      ? { previousAssistantQuestion: params.turn.previousAssistantQuestion.trim() }
      : {}),
    userMessage: params.turn.userMessage.trim(),
    ...(params.turn.assistantSpeech?.trim()
      ? { assistantSpeech: params.turn.assistantSpeech.trim() }
      : {}),
  };

  return `[BRAIN_REQUEST]: ${JSON.stringify(payload)}`;
}

function collectCandidateObjects(parsed: Record<string, unknown>): Array<Record<string, unknown>> {
  const list: Array<Record<string, unknown>> = [];
  if (Array.isArray(parsed.actions)) {
    for (const item of parsed.actions) {
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        list.push(item as Record<string, unknown>);
      }
    }
  } else if (typeof parsed.tool === 'string' || typeof parsed.name === 'string') {
    list.push(parsed);
  }
  return list;
}

function extractRawBrainActionCandidates(rawText: string): Array<Record<string, unknown>> {
  const candidates: Array<Record<string, unknown>> = [];
  const cleaned = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');

  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
      candidates.push(...collectCandidateObjects(parsed));
    } catch {
      // Ignore invalid JSON
    }
  }
  return candidates;
}

function maybeAppendAuthorizedBrainAction(
  candidate: Record<string, unknown>,
  authorizedToolNames: ReadonlySet<string>,
  seenIdempotent: Set<string>,
  actions: Array<BrainAction>,
): void {
  const toolName = String(candidate.tool ?? candidate.name ?? '').trim();
  const isAuthorized = Boolean(
    toolName && toolName !== BRAIN_NOOP_TOOL_NAME && authorizedToolNames.has(toolName),
  );
  const rawArgs =
    candidate.args && typeof candidate.args === 'object' && !Array.isArray(candidate.args)
      ? (candidate.args as Record<string, unknown>)
      : candidate.arguments &&
          typeof candidate.arguments === 'object' &&
          !Array.isArray(candidate.arguments)
        ? (candidate.arguments as Record<string, unknown>)
        : {};
  const isIdempotent =
    toolName.startsWith('save_') ||
    (BRAIN_IDEMPOTENT_DEDUPE_TOOLS as readonly string[]).includes(toolName);
  const key = `${toolName}|${JSON.stringify(rawArgs)}`;
  const isDuplicate = isIdempotent && seenIdempotent.has(key);

  if (isIdempotent && isAuthorized && !isDuplicate && actions.length < BRAIN_MAX_FLOW_STEPS) {
    seenIdempotent.add(key);
  }
  if (isAuthorized && !isDuplicate && actions.length < BRAIN_MAX_FLOW_STEPS) {
    actions.push({ tool: toolName, args: rawArgs });
  }
}

export function parseBrainPlannedActions(
  rawText: string,
  authorizedToolNames: ReadonlySet<string>,
): Array<BrainAction> {
  const actions: Array<BrainAction> = [];
  const rawCandidates = extractRawBrainActionCandidates(rawText);
  const seenIdempotent = new Set<string>();

  for (const candidate of rawCandidates) {
    maybeAppendAuthorizedBrainAction(candidate, authorizedToolNames, seenIdempotent, actions);
  }

  const resolveOrderWeight = (toolName: string): number => (toolName.startsWith('save_') ? 0 : 1);
  return [...actions].sort(
    (a, b) => resolveOrderWeight(a.tool) - resolveOrderWeight(b.tool),
  );
}

export function mapBrainActionToTaskStep(
  action: BrainAction,
  index: number,
  taskId: string,
  domainTools?: DomainToolsMap | null,
  previousActionTool?: string,
): TaskStep {
  const tool = action.tool.trim();
  const desc = findBrainToolDescriptor(tool, domainTools);
  const mutex = desc?.executor === 'navigation' ? 'navigation' : 'dispatcher';
  const resource = desc?.resource ?? 'page';
  const mutates = desc ? !desc.readOnly && tool !== 'capture_screen' : true;
  const persistOnCancel = Boolean(desc?.persistOnCancel);
  const { delayMs: rawDelayMs, ...cleanArgs } = action.args;
  const explicitDelayMs =
    typeof rawDelayMs === 'number' && Number.isFinite(rawDelayMs) && rawDelayMs > 0
      ? Math.min(Math.round(rawDelayMs), TASK_PLANNER_MAX_STEP_DELAY_MS)
      : 0;
  const isSequentialVisualFollowup = Boolean(
    index > 0 &&
      previousActionTool &&
      (BRAIN_VISUAL_PACED_TOOLS as readonly string[]).includes(tool) &&
      (BRAIN_VISUAL_PACED_TOOLS as readonly string[]).includes(previousActionTool),
  );
  const resolvedDelayMs =
    explicitDelayMs > 0
      ? explicitDelayMs
      : isSequentialVisualFollowup
        ? BRAIN_SEQUENTIAL_VISUAL_STEP_DELAY_MS
        : undefined;

  return {
    id: `${taskId}_step_${index + 1}_${tool}`,
    action: tool,
    args: cleanArgs,
    mutex,
    resource,
    mutates,
    persistOnCancel,
    ...(resolvedDelayMs !== undefined ? { delayMs: resolvedDelayMs } : {}),
  };
}

export function buildBrainAutoPageSummaryPrompt(
  pageMap: PageMap,
  language?: string,
  context?: {
    requirements?: Record<string, unknown> | null;
    lastAssistantSpeech?: string | null;
    lastUserMessage?: string | null;
    recentDialogs?: ReadonlyArray<BrainDialogEntry>;
    hasScreenshot?: boolean;
  },
): string {
  const langLabel = resolveBrainLanguageLabel(language);
  const links = pageMap.links
    .map((item) => {
      const text = sanitizeSummaryLinkText(item.text).slice(0, 80);
      const contextLabel = item.context ? sanitizeSummaryLinkText(item.context).slice(0, 80) : '';
      return text
        ? {
            text,
            ...(contextLabel ? { context: contextLabel } : {}),
            selector: item.selector,
          }
        : null;
    })
    .filter((item): item is { text: string; context?: string; selector: string } => item !== null)
    .slice(0, 12);
  const headings = (pageMap.headings ?? [])
    .slice(0, 12)
    .map((item) => ({
      level: item.level,
      text: item.text,
      ...(item.context ? { context: item.context } : {}),
    }));
  const images = (pageMap.images ?? [])
    .filter((item) => item.visible && (item.alt || item.context))
    .slice(0, 10)
    .map((item) => ({
      ...(item.alt ? { alt: item.alt } : {}),
      ...(item.context ? { context: item.context } : {}),
    }));
  const textBlocks = (pageMap.textBlocks ?? [])
    .slice(0, 8)
    .map((item) => ({
      text: item.text.slice(0, 180),
      ...(item.context ? { context: item.context } : {}),
    }));
  const buttons = (pageMap.buttons ?? [])
    .filter((item) => item.visible)
    .slice(0, 20)
    .map((item) => ({
      text: item.text,
      ...(item.context ? { context: item.context } : {}),
      selector: item.selector,
    }));
  const inputs = (pageMap.inputs ?? [])
    .filter((item) => item.visible)
    .map((item) => {
      const label = (item.label ?? '').trim().slice(0, 60);
      const contextLabel = (item.context ?? '').trim().slice(0, 70);
      const placeholder = (item.placeholder ?? '').trim().slice(0, 60);
      const contactProbe = [label, contextLabel, placeholder, item.name, item.id, item.selector]
        .filter(Boolean)
        .join(' ');
      const optionsSample = (item.options ?? [])
        .map((opt) => (opt.text || opt.value || '').trim().slice(0, 30))
        .filter((optText) => optText.length > 0)
        .slice(0, 6);
      return isContactFormInputLabel(contactProbe, item.type)
        ? null
        : {
            ...(label ? { label } : {}),
            ...(contextLabel ? { context: contextLabel } : {}),
            ...(placeholder ? { placeholder } : {}),
            type: item.type,
            selector: item.selector,
            ...(optionsSample.length > 0 ? { options: optionsSample } : {}),
          };
    })
    .filter((item) => item !== null)
    .slice(0, 14);

  const controls = extractCompactPageControls(pageMap);
  const visibleText = (pageMap.textExcerpt || pageMap.description || pageMap.title || '')
    .trim()
    .slice(0, 3200);
  const compactDialogs = (context?.recentDialogs ?? []).slice(-4).map((item) => ({
    role: item.role,
    text: item.text.trim().slice(0, 140),
  }));

  return `[PAGE_CONTENT_TO_SUMMARIZE]: ${JSON.stringify({
    language: langLabel,
    tool: 'page_loaded_summary',
    title: pageMap.title,
    ...(context?.hasScreenshot ? { hasScreenshot: true } : {}),
    ...(pageMap.description ? { description: pageMap.description } : {}),
    ...(context?.requirements && Object.keys(context.requirements).length > 0
      ? { userRequirements: context.requirements }
      : {}),
    ...(compactDialogs.length > 0 ? { recentDialogs: compactDialogs } : {}),
    ...(context?.lastUserMessage ? { lastUserMessage: context.lastUserMessage } : {}),
    ...(context?.lastAssistantSpeech ? { lastAssistantSpeech: context.lastAssistantSpeech } : {}),
    ...(controls.filters ? { availableFilters: controls.filters } : {}),
    ...(headings.length > 0 ? { headings } : {}),
    ...(textBlocks.length > 0 ? { textBlocks } : {}),
    ...(images.length > 0 ? { images } : {}),
    ...(buttons.length > 0 ? { buttons } : {}),
    ...(links.length > 0 ? { links } : {}),
    ...(inputs.length > 0 ? { inputs } : {}),
    visibleText,
  })}`;
}

export function buildBrainVisualAnalysisPrompt(params: {
  language?: string;
  pageTitle?: string | null;
  pageUrl?: string | null;
  focus?: string | null;
  combinedSummary?: string | null;
  userMessage?: string | null;
  lastAssistantSpeech?: string | null;
  requirements?: Record<string, unknown> | null;
  recentDialogs?: ReadonlyArray<BrainDialogEntry>;
}): string {
  const langLabel = resolveBrainLanguageLabel(params.language);
  const compactDialogs = (params.recentDialogs ?? []).slice(-4).map((item) => ({
    role: item.role,
    text: item.text.trim().slice(0, 140),
  }));

  return `[VISUAL_SCREEN_TO_ANALYZE]: ${JSON.stringify({
    language: langLabel,
    tool: 'capture_screen',
    ...(params.pageTitle ? { title: params.pageTitle } : {}),
    ...(params.pageUrl ? { url: params.pageUrl.slice(0, 180) } : {}),
    ...(params.focus ? { focus: params.focus } : {}),
    ...(params.combinedSummary ? { stepContext: params.combinedSummary.slice(0, 1600) } : {}),
    ...(params.userMessage ? { userMessage: params.userMessage } : {}),
    ...(params.lastAssistantSpeech ? { lastAssistantSpeech: params.lastAssistantSpeech } : {}),
    ...(params.requirements && Object.keys(params.requirements).length > 0
      ? { userRequirements: params.requirements }
      : {}),
    ...(compactDialogs.length > 0 ? { recentDialogs: compactDialogs } : {}),
  })}`;
}

export function buildBrainToolAnalysisPrompt(params: {
  tool: string;
  rawResult: Record<string, unknown>;
  language?: string;
  requirements?: Record<string, unknown> | null;
  lastAssistantSpeech?: string | null;
  lastUserMessage?: string | null;
  recentDialogs?: ReadonlyArray<BrainDialogEntry>;
  pageTitle?: string | null;
}): string {
  const langLabel = resolveBrainLanguageLabel(params.language);
  const data = (params.rawResult.data ?? params.rawResult) as Record<string, unknown>;
  const rawCombined =
    typeof data.combinedSummary === 'string' ? data.combinedSummary.trim().slice(0, 3200) : '';
  const rawText =
    rawCombined || (typeof data.text === 'string' ? data.text.trim().slice(0, 3200) : '');
  const rawLinks = Array.isArray(data.links)
    ? (data.links as Array<{ text?: string }>)
        .map((item) => sanitizeSummaryLinkText(String(item?.text ?? '')))
        .filter((text) => text.length > 0)
        .slice(0, 15)
    : [];
  const compactDialogs = (params.recentDialogs ?? []).slice(-4).map((item) => ({
    role: item.role,
    text: item.text.trim().slice(0, 140),
  }));

  return `[TOOL_RESULT_TO_ANALYZE]: ${JSON.stringify({
    language: langLabel,
    tool: params.tool,
    ...(params.pageTitle ? { title: params.pageTitle } : {}),
    ...(params.requirements && Object.keys(params.requirements).length > 0
      ? { userRequirements: params.requirements }
      : {}),
    ...(compactDialogs.length > 0 ? { recentDialogs: compactDialogs } : {}),
    ...(params.lastUserMessage ? { lastUserMessage: params.lastUserMessage } : {}),
    ...(params.lastAssistantSpeech ? { lastAssistantSpeech: params.lastAssistantSpeech } : {}),
    ...(rawText ? { visibleText: rawText } : {}),
    ...(rawLinks.length > 0 ? { visibleLinks: rawLinks } : {}),
    ...(!rawText && rawLinks.length === 0 ? { toolData: data } : {}),
  })}`;
}

export function buildBrainReasoningPrompt(params: {
  turn: BrainTurnPayload;
  requirements?: Record<string, unknown> | null;
  navigationSession?: NavigationSessionData | null;
  pageMap?: PageMap | null;
  recentDialogs?: ReadonlyArray<BrainDialogEntry>;
  toolData?: Record<string, unknown> | null;
}): string {
  const langLabel = resolveBrainLanguageLabel(params.turn.language);
  const dialogs = (params.turn.recentDialogs ?? params.recentDialogs ?? [])
    .slice(-MAX_BRAIN_RECENT_DIALOGS)
    .map((entry) => ({
      role: entry.role,
      text: entry.text.trim().slice(0, 220),
    }));
  const historyTitles = (params.navigationSession?.history ?? [])
    .slice(-6)
    .map((entry) => entry.title.slice(0, 90));

  return `[REASONING_REQUEST]: ${JSON.stringify({
    language: langLabel,
    userMessage: params.turn.userMessage.trim(),
    ...(params.turn.assistantSpeech ? { lastAssistantSpeech: params.turn.assistantSpeech } : {}),
    ...(params.requirements && Object.keys(params.requirements).length > 0
      ? { userRequirements: params.requirements }
      : {}),
    ...(params.pageMap?.title ? { activePageTitle: params.pageMap.title } : {}),
    ...(params.pageMap?.textExcerpt
      ? { pageExcerpt: params.pageMap.textExcerpt.trim().slice(0, 3200) }
      : {}),
    ...(historyTitles.length > 0 ? { navigationHistory: historyTitles } : {}),
    ...(dialogs.length > 0 ? { recentDialogs: dialogs } : {}),
    ...(params.toolData ? { toolData: params.toolData } : {}),
  })}`;
}

function normalizeActionMatchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildPageMapSelectorDescriptors(pageMap: PageMap): Map<string, string> {
  const selectorDescriptors = new Map<string, string>();
  for (const btn of pageMap.buttons ?? []) {
    if (btn.selector) {
      selectorDescriptors.set(
        btn.selector.trim(),
        normalizeActionMatchText([btn.text, btn.context ?? ''].join(' ')),
      );
    }
  }
  for (const link of pageMap.links ?? []) {
    if (link.selector) {
      selectorDescriptors.set(
        link.selector.trim(),
        normalizeActionMatchText([link.text, link.context ?? ''].join(' ')),
      );
    }
  }
  for (const input of pageMap.inputs ?? []) {
    if (input.selector) {
      const optionTexts = (input.options ?? [])
        .map((opt) => opt.text || opt.value || '')
        .slice(0, 6)
        .join(' ');
      selectorDescriptors.set(
        input.selector.trim(),
        normalizeActionMatchText(
          [input.label ?? '', input.context ?? '', input.placeholder ?? '', optionTexts].join(' '),
        ),
      );
    }
  }
  return selectorDescriptors;
}

export function validateBrainPageActionsAgainstPageMap(
  actions: ReadonlyArray<NavigationPageActionItem>,
  pageMap?: PageMap | null,
): Array<NavigationPageActionItem> {
  const selectorDescriptors = pageMap ? buildPageMapSelectorDescriptors(pageMap) : null;
  return actions.map((action) => {
    const rawSelector = typeof action.selector === 'string' ? action.selector.trim() : '';
    const mappedText = rawSelector && selectorDescriptors ? selectorDescriptors.get(rawSelector) : undefined;
    const normLabel = normalizeActionMatchText(action.label);
    const labelTokens = normLabel.split(' ').filter((token) => token.length >= 2);
    const mappedTokens = new Set((mappedText ?? '').split(' ').filter((token) => token.length >= 2));
    const selectorMatchesLabel = Boolean(
      mappedText &&
        normLabel &&
        (mappedText.includes(normLabel) ||
          normLabel.includes(mappedText) ||
          labelTokens.some((token) => mappedTokens.has(token))),
    );

    return {
      label: action.label,
      ...(selectorMatchesLabel ? { selector: rawSelector } : {}),
      intent: action.intent,
    };
  });
}

function extractJsonStringField(rawJson: string, fieldName: string): string {
  let extracted = '';
  const match = new RegExp(`"${fieldName}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`).exec(rawJson);
  if (match?.[1]) {
    try {
      const parsed = JSON.parse(`"${match[1]}"`);
      if (typeof parsed === 'string') {
        extracted = parsed.trim();
      }
    } catch {
      extracted = match[1].trim();
    }
  }
  return extracted;
}

function normalizeParsedActions(candidates: ReadonlyArray<unknown>): Array<NavigationPageActionItem> {
  const normalized: Array<NavigationPageActionItem> = [];
  for (const candidate of candidates.slice(0, 8)) {
    const valid = navigationPageActionItemSchema.safeParse(candidate);
    if (valid.success && valid.data.label.trim()) {
      const cleanSelector =
        typeof valid.data.selector === 'string' && valid.data.selector.trim().length > 0
          ? valid.data.selector.trim().slice(0, 120)
          : undefined;
      normalized.push({
        label: valid.data.label.trim().slice(0, 80),
        ...(cleanSelector ? { selector: cleanSelector } : {}),
        intent: valid.data.intent.trim().slice(0, 120),
      });
    }
  }
  return normalized;
}

function recoverTruncatedBrainAnalysis(rawJson: string): {
  spoken: string;
  facts: string;
  actions: Array<NavigationPageActionItem>;
} {
  const spoken = extractJsonStringField(rawJson, 'spoken');
  const facts = extractJsonStringField(rawJson, 'facts').slice(0, 480);
  const actions: unknown[] = [];
  const actionsMatch = /"actions"\s*:\s*\[/i.exec(rawJson);
  if (actionsMatch) {
    const tail = rawJson.slice(actionsMatch.index + actionsMatch[0].length);
    const objectPattern = /\{[^{}]*\}/g;
    let objMatch = objectPattern.exec(tail);
    while (objMatch && actions.length < 8) {
      try {
        actions.push(JSON.parse(objMatch[0]));
      } catch {
        // Ignore incomplete action object
      }
      objMatch = objectPattern.exec(tail);
    }
  }
  return {
    spoken,
    facts,
    actions: normalizeParsedActions(actions),
  };
}

function parseBrainJsonSlice(
  jsonSlice: string,
  partialTail: string,
  fallbackFacts: string,
): {
  spoken: string;
  facts: string;
  actions: Array<NavigationPageActionItem>;
} {
  let spoken = '';
  let facts = fallbackFacts;
  let actions: Array<NavigationPageActionItem> = [];
  try {
    const parsed = JSON.parse(jsonSlice) as {
      spoken?: unknown;
      facts?: unknown;
      actions?: unknown;
    };
    spoken = typeof parsed.spoken === 'string' ? parsed.spoken.trim() : '';
    const parsedFacts = typeof parsed.facts === 'string' ? parsed.facts.trim().slice(0, 480) : '';
    facts = parsedFacts || fallbackFacts;
    actions = Array.isArray(parsed.actions) ? normalizeParsedActions(parsed.actions) : [];
  } catch {
    const recovered = recoverTruncatedBrainAnalysis(partialTail);
    spoken = recovered.spoken;
    facts = recovered.facts || fallbackFacts;
    actions = recovered.actions;
  }
  return { spoken, facts, actions };
}

export function parseBrainAnalysisResponse(
  rawText: string,
  fallbackFacts: string,
): {
  spoken: string;
  facts: string;
  actions: Array<NavigationPageActionItem>;
} {
  let spoken = '';
  let facts = fallbackFacts;
  let actions: Array<NavigationPageActionItem> = [];
  const cleaned = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');

  if (start >= 0 && end > start) {
    const parsedResult = parseBrainJsonSlice(
      cleaned.slice(start, end + 1),
      cleaned.slice(start),
      fallbackFacts,
    );
    spoken = parsedResult.spoken;
    facts = parsedResult.facts;
    actions = parsedResult.actions;
  } else if (start >= 0) {
    const recovered = recoverTruncatedBrainAnalysis(cleaned.slice(start));
    spoken = recovered.spoken;
    facts = recovered.facts || fallbackFacts;
    actions = recovered.actions;
  }

  if (!spoken && cleaned.length > 0 && !cleaned.startsWith('{')) {
    spoken = cleaned.slice(0, 360);
  }
  if (!facts && spoken) {
    facts = spoken.slice(0, 320);
  }

  return {
    spoken: spoken || fallbackFacts,
    facts: facts || spoken || fallbackFacts,
    actions,
  };
}
