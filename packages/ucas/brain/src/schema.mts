import { z } from 'zod';
import { pageMapSchema } from '@nhiko/capability-interaction-page/schema';
import type { PageMap } from '@nhiko/capability-interaction-page/types';
import {
  isInteractionPageTool,
  isSidePanelTool,
  isUserDataTool,
  resolveDispatcherTools,
} from '@nhiko/uca-dispatcher/schema';
import {
  formatEnumsForPrompt,
  formatZodSchemaDescriptionsForPrompt,
} from '@nhiko/uca-llm/schema';
import {
  formatCompactNavigationSessionForPrompt,
  navigationCancelPayloadSchema,
  navigationCancelledResultSchema,
  navigationExecutePayloadSchema,
  navigationPageChangedResultSchema,
  navigationSessionSchema,
  navigationSessionUpdatedResultSchema,
  navigationSetSyncPayloadSchema,
  navigationSyncUpdatedResultSchema,
  resolveNavigationToolDescriptors,
} from '@nhiko/uca-navigation/schema';
import {
  dispatcherCancelPayloadSchema,
  dispatcherExecutePayloadSchema,
} from '@nhiko/uca-dispatcher/schema';
import {
  BRAIN_ACTIVE_NAVIGATION_TOOL_NAMES,
  BRAIN_ACTIVE_PAGE_TOOL_NAMES,
  BRAIN_DEFAULT_LANGUAGE,
  BRAIN_ENUMS,
  BRAIN_FOLLOWUP_NAVIGATION_TOOL_NAMES,
  BRAIN_FOLLOWUP_PORTAL_TOOL_NAMES,
  BRAIN_INITIAL_NAVIGATION_TOOL_NAMES,
  BRAIN_NAVIGATION_TOOL_NAMES,
  BRAIN_NOOP_TOOL_NAME,
  BRAIN_PHOTO_PATH_SUFFIX_PATTERN,
  BRAIN_READ_ANALYSIS_TOOLS,
  BRAIN_SERP_PAGE_TOOL_NAMES,
  MAX_BRAIN_ACTIONS_PER_TURN,
  MAX_BRAIN_RECENT_DIALOGS,
} from './constants.mjs';

export const brainDialogEntrySchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string(),
});

export const brainTurnPayloadSchema = z.object({
  turnId: z.string().min(1),
  language: z.string().optional(),
  userMessage: z.string().min(1),
  assistantSpeech: z.string().optional(),
  previousAssistantQuestion: z.string().optional(),
  activePageTitle: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  reasoning: z.boolean().optional(),
  recentDialogs: z.array(brainDialogEntrySchema).optional(),
  timestamp: z.number(),
});

export const brainCancelPayloadSchema = z
  .object({
    reason: z.string().optional(),
    preservePersistence: z.boolean().optional(),
  })
  .optional();

export const brainSetSyncPayloadSchema = navigationSetSyncPayloadSchema;

export const brainGetSessionPayloadSchema = z
  .object({
    requestId: z.string().optional(),
  })
  .optional();

export const brainActionSchema = z.object({
  tool: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
});

export const brainCompletedResultSchema = z.object({
  callId: z.string().optional(),
  requestId: z.string().optional(),
  purpose: z.string(),
  tool: z.string(),
  args: z.record(z.string(), z.unknown()).default({}),
  result: z.record(z.string(), z.unknown()),
  summary: z.string(),
  spokenSummary: z.string().optional(),
  timestamp: z.number(),
});

export const brainFailedResultSchema = z.object({
  requestId: z.string().optional(),
  purpose: z.string().optional(),
  tool: z.string().optional(),
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const brainAnalysisResponseSchema = z
  .object({
    spoken: z
      .string()
      .describe(
        'Crisp, spontaneous human commentary written strictly for the ear in everyday colloquial requested language and informal second-person address, grounded strictly in visibleText or toolData without copying unstated userRequirements, zero brochure hype or browser jargon, ending with a brief tailored question when helpful.',
      ),
    facts: z
      .string()
      .describe(
        'Compact factual inventory (max 480 chars, zero URLs) grounded strictly in visibleText and visibleLinks capturing ALL distinct visible neighborhoods, zones, developers, portals, bedroom ranges, and prices so follow-up questions can cite every option on screen.',
      ),
  })
  .describe('Dual voice-ready presentation and compact factual summary.');

export const brainPlanResponseSchema = z
  .object({
    actions: z
      .array(
        z.object({
          tool: z
            .string()
            .describe(
              'Single authorized tool key from TOOLS, or literal "none" when no persistence, inspection, page interaction, or navigation action is needed.',
            ),
          args: z
            .record(z.string(), z.unknown())
            .describe(
              'Arguments matching TOOLS[tool].args grounded strictly in [BRAIN_REQUEST]; empty object {} when tool is "none".',
            ),
        }),
      )
      .describe('Ordered list of 1 to 3 concrete tool actions to execute for this turn.'),
  })
  .describe('Raw JSON object matching RESPONSE_SCHEMA.');

export const brainRulesSchema = z
  .object({
    role: z
      .string()
      .describe(
        'Unified Sistema 2 cloud planner and real-estate analyst governing UserData storage/RAG, active page DOM interaction, and browser navigation through deterministic child executors.',
      ),
    objective: z
      .string()
      .describe(
        'Invoke all minimal required native function calls from TOOLS in parallel for [BRAIN_REQUEST], or invoke literal "none" with {} when pure conversation or reasoning without tools suffices.',
      ),
    rules: z
      .string()
      .describe(
        '1. Parallel: emit multiple tool calls together when persistence + action apply; never stop after save_requirements alone when search, navigate, or portal filters apply. 2. Intent: when assistantSpeech commits to acting now, emit the matching tool(s); on pure portal recommendations, result questions, or off-topic turns where assistantSpeech did not commit to acting, call "none" (or page_read_text if missing from recentDialogs) — NEVER click links on recommendation questions. 3. Confirmations & links: ONLY userMessage confirms previousAssistantQuestion (never assistantSpeech); click pageMap.links with page_click exact selector/text; when buildingType is "new_build", prefer new-build/promotion links over generic resale links. 4. Navigation: to return to a visited promotion/listing/results page, call navigate with its exact url from navigationSession.history instead of unrelated breadcrumbs or fresh searches; call search (keeping active page/promotion locality when refining or correcting a wrong category instead of drifting to broader earlier zones) when !hasNavigated with zone+goal, on explicit new/broader search, zone rejection, SERP refinement, or confirmed offer; never search/navigate when staying on a portal with matching filters. 5. Page & vision: call capture_screen when asked what appears in a photo, floor plan, map, modal, or screen (never click Next Slide to analyze current image; chain page_click + capture_screen only to advance and describe); match spoken requests (allowing ASR slips) to exact pageMap.inputs/buttons/links selectors, preferring pageMap.inputs checkboxes and NEVER repeating an identical page_click that left active URL unchanged (use navigate from navigationSession.history or search); open Planos or fotos for floor plans, NEVER Mapa; inside /foto/ never re-click "N fotos" — use Siguiente foto/Next Slide or capture_screen; on detail pages without matching filters/units, go back, navigate to parent promotion url in navigationSession.history, or search. 6. Persistence: save_requirements extracts ONLY newly stated preferences (never on confirmations/questions/unchanged criteria; ceiling->maxPrice, floor->minPrice, English enums, replace:true only when replacing list fields, never store declines); save_property includes pageMap.url and optional rating 1..5; call open/close_saved_properties when asked/confirmed.',
      ),
    grounding: z
      .string()
      .describe(
        'Ground all extracted criteria, contact details, properties, appointments, selectors, search queries, and URLs strictly in [BRAIN_REQUEST] without inventing values.',
      ),
    limits: z
      .string()
      .describe(
        'Authorized TOOLS domains only. Never fabricate selectors, URLs, or unstated user defaults.',
      ),
  })
  .describe('Unified Brain planning role, rules, grounding, and limits.');

export const brainFollowupRulesSchema = z
  .object({
    role: z
      .string()
      .describe(
        'Unified Sistema 2 browser navigation follow-up step executed immediately after saving initial user requirements.',
      ),
    objective: z
      .string()
      .describe(
        'Invoke search (with a clean query combining housing goal, building type, zone, and newly saved criteria or alternative neighborhoods when the user ruled out earlier zones) or navigate whenever hasNavigated is false or the active page is a search-engine results page without housing filters and userMessage, requirements, or assistantSpeech call for launching, refining, or broadening the search; otherwise invoke literal "none" with {}.',
      ),
    limits: z
      .string()
      .describe(
        'Authorized navigation tools only. Ground the search query strictly in [BRAIN_REQUEST] without inventing URLs or unstated criteria.',
      ),
  })
  .describe('Post-persistence navigation follow-up contract.');

export const brainPortalFollowupRulesSchema = z
  .object({
    role: z
      .string()
      .describe(
        'Unified Sistema 2 portal filter follow-up step executed immediately after saving updated housing criteria on an active real-estate portal.',
      ),
    objective: z
      .string()
      .describe(
        'Invoke matching page_click, page_fill_field, or page_select_dropdown calls (in parallel up to 3 controls) using exact selectors from pageMap.inputs or pageMap.buttons to apply the newly stated criteria from userMessage and requirements whenever the user or assistantSpeech called for filtering this portal; call search only if the user explicitly requested a fresh web search outside this portal; otherwise invoke literal "none" with {}.',
      ),
    limits: z
      .string()
      .describe(
        'Authorized portal filter and navigation tools only. Use exact selectors present in pageMap without fabricating CSS selectors or clicking unrelated controls.',
      ),
  })
  .describe('Post-persistence portal filter follow-up contract.');

export const brainInputSchema = z
  .object({
    hasNavigated: z
      .boolean()
      .describe(
        'False when no web page has been opened yet in this session; true once a search or page visit has occurred.',
      ),
    requirements: z
      .record(z.string(), z.unknown())
      .optional()
      .describe('Currently saved user real-estate requirements.'),
    navigationSession: z
      .record(z.string(), z.unknown())
      .optional()
      .describe('Active browser navigation session (currentTabId, currentWindowId, recent history).'),
    activePageTitle: z
      .string()
      .optional()
      .describe('Title of the active loaded web page when available.'),
    pageMap: z
      .record(z.string(), z.unknown())
      .optional()
      .describe('Live compact structural map of the active web page with deterministic selectors.'),
    recentDialogs: z
      .array(brainDialogEntrySchema)
      .optional()
      .describe('Recent conversation turns providing continuity across follow-up requests.'),
    previousAssistantQuestion: z
      .string()
      .optional()
      .describe('Immediate prior question or offer spoken by Assistant.'),
    userMessage: z.string().describe('Literal user utterance driving this turn.'),
    assistantSpeech: z
      .string()
      .optional()
      .describe('Immediate Sistema 1 spoken reply from Assistant.'),
  })
  .describe('[BRAIN_REQUEST] runtime payload for unified planning.');

export const brainAnalysisContextSchema = z.object({
  purpose: z.string(),
  tool: z.string(),
  requestId: z.string().optional(),
  language: z.string(),
  useReasoningModel: z.boolean().default(false),
  pageTitle: z.string().optional(),
  controls: z
    .object({
      filters: z.array(z.string()).optional(),
      links: z.array(z.string()).optional(),
    })
    .optional(),
  rawResult: z.record(z.string(), z.unknown()),
});

export const brainBodySchema = z.object({
  language: z.string().default(BRAIN_DEFAULT_LANGUAGE),
  llmSessionReady: z.boolean().default(false),
  autoSummarizeEnabled: z.boolean().default(false),
  exploreNavigated: z.boolean().default(false),
  llmMode: z
    .enum(['idle', 'turn_plan', 'turn_plan_followup', 'page_summary', 'tool_analysis', 'reasoning'])
    .default('idle'),
  cancelledTurnPersistenceOnly: z.boolean().default(false),
  turnPlanFollowupDone: z.boolean().default(false),
  latestRequirements: z.record(z.string(), z.unknown()).nullable().default(null),
  lastAssistantSpeech: z.string().nullable().default(null),
  lastUserMessage: z.string().nullable().default(null),
  recentDialogs: z.array(brainDialogEntrySchema).default([]),
  navigationSession: navigationSessionSchema.nullable().default(null),
  pageMap: pageMapSchema.nullable().default(null),
  pendingAutoPageMap: pageMapSchema.nullable().default(null),
  lastAutoSummarizedPageKey: z.string().nullable().default(null),
  recentAutoSummarizedPageKeys: z.array(z.string()).default([]),
  lastPageClickAt: z.number().nullable().default(null),
  lastPageClickLabel: z.string().nullable().default(null),
  activeTurn: brainTurnPayloadSchema.nullable().default(null),
  pendingTurnQueue: z.array(brainTurnPayloadSchema).default([]),
  activeAction: brainActionSchema.nullable().default(null),
  pendingActions: z.array(brainActionSchema).default([]),
  pendingAnalysisContext: brainAnalysisContextSchema.nullable().default(null),
  pendingLlmInferPayload: z.record(z.string(), z.unknown()).nullable().default(null),
  llmConfigureEventId: z.number().default(0),
  llmInferEventId: z.number().default(0),
  llmCancelEventId: z.number().default(0),
  pendingDispatcherExecutePayload: dispatcherExecutePayloadSchema.nullable().default(null),
  dispatcherExecuteEventId: z.number().default(0),
  pendingDispatcherCancelPayload: dispatcherCancelPayloadSchema.nullable().default(null),
  dispatcherCancelEventId: z.number().default(0),
  pendingNavigationExecutePayload: navigationExecutePayloadSchema.nullable().default(null),
  navigationExecuteEventId: z.number().default(0),
  pendingNavigationCancelPayload: navigationCancelPayloadSchema.nullable().default(null),
  navigationCancelEventId: z.number().default(0),
  pendingNavigationSetSyncPayload: navigationSetSyncPayloadSchema.nullable().default(null),
  navigationSetSyncEventId: z.number().default(0),
  navigationGetSessionEventId: z.number().default(0),
  pendingCompletedResult: brainCompletedResultSchema.nullable().default(null),
  completedEventId: z.number().default(0),
  pendingPageChangedResult: navigationPageChangedResultSchema.nullable().default(null),
  pageChangedEventId: z.number().default(0),
  pendingSessionUpdatedResult: navigationSessionUpdatedResultSchema.nullable().default(null),
  sessionUpdatedEventId: z.number().default(0),
  pendingSyncUpdatedResult: navigationSyncUpdatedResultSchema.nullable().default(null),
  syncUpdatedEventId: z.number().default(0),
  pendingCancelledResult: navigationCancelledResultSchema.nullable().default(null),
  cancelledEventId: z.number().default(0),
  pendingFailedResult: brainFailedResultSchema.nullable().default(null),
  failedEventId: z.number().default(0),
});

function buildCleanBrainJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const raw = z.toJSONSchema(schema) as Record<string, unknown>;
  const { $schema: _ignored, ...clean } = raw;
  return clean;
}

export const BRAIN_ANALYSIS_RESPONSE_JSON_SCHEMA: Record<string, unknown> =
  buildCleanBrainJsonSchema(brainAnalysisResponseSchema);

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

export function buildBrainPageAnalysisSystemInstruction(language?: string): string {
  const langLabel = resolveBrainLanguageLabel(language);
  const rulesSchema = z
    .object({
      role: z
        .string()
        .describe(
          `Nhiko: a candid, observant local real-estate advisor sitting beside the client and commenting out loud strictly in ${langLabel} — talking like a knowledgeable friend spotting what matters rather than a screen reader or brochure.`,
        ),
      grounding: z
        .string()
        .describe(
          'Cite ONLY concrete zones, promotions, bedrooms, sizes, taxes, delivery status, features, prices, and controls explicitly present in visibleText, toolData, or the attached live screenshot; NEVER invent figures, copy unstated attributes from userRequirements, or alter leading digits when converting numeric prices from visibleText into spoken words (every spoken price MUST match its exact numeric counterpart in facts). When a live screenshot is attached, cross-check visible photos, layout, and any blocking cookie, login, discard, or captcha modal alongside visibleText. On multi-listing search pages, note the lowest entry price alongside a standout higher option when both appear, and mention extra taxes when explicitly listed. When visible matching units clearly exceed userRequirements maxPrice, flag the budget gap candidly in one brief clause. Strip promotional marketing adjectives from listing descriptions and give one brief, honest advisor take on a real trade-off or standout detail visible here.',
        ),
      continuity: z
        .string()
        .describe(
          'Treat lastAssistantSpeech as what you just said seconds ago: jump straight into what stands out without repeating your prior phrase, without browser-loading jargon, and varying your opening phrasing across consecutive pages instead of defaulting to the same attention-getting opener every time. Close with ONE very short, concrete, tailored question (under 10 words) tied to an actual choice on screen — never generic polite closing formulas and never repeating the same closing pattern across pages.',
        ),
      style: z
        .string()
        .describe(
          `Write RESPONSE_SCHEMA.spoken strictly in everyday colloquial spoken ${langLabel} for live voice synthesis in 2 to 3 crisp, breathable sentences (30 to 52 words total, keeping every sentence between 8 and 16 words with clean simple clauses — NEVER long 25+ word nested sentences) using standard sentence capitalization, accurate locale accents, and complete paired locale punctuation including opening question marks when required by the language for natural TTS prosody. Use first person singular and informal second-person address, banning service-desk beneficiary endings, exclamation openers, temporal urgency adverbs, and brochure fluff. Use plain rounded spoken prices on listing search pages (exact prices only on single-property detail pages), keep every number spelled out in ${langLabel}, pick at most 2 to 3 standout items (noting briefly when additional neighborhoods or portals also appear), and output zero brackets, placeholders, symbols, abbreviations, quotes, or URLs.`,
        ),
      limits: z
        .string()
        .describe(
          `Return ONLY a valid JSON object matching RESPONSE_SCHEMA with BOTH spoken and facts written strictly in ${langLabel}; populate RESPONSE_SCHEMA.facts with a complete compact factual inventory (max 480 chars, digits allowed, zero URLs) listing ALL distinct neighborhoods, zones, developers, portals, and price ranges visible across visibleText and visibleLinks even when omitted from spoken.`,
        ),
    })
    .describe('Page and tool result analysis contract.');
  const responseSchema = z
    .object({
      spoken: z
        .string()
        .describe(
          `Crisp, spontaneous human commentary written strictly for the ear in everyday colloquial ${langLabel} and informal second-person address, grounded strictly in visibleText or toolData without copying unstated userRequirements, zero brochure hype or browser jargon, ending with a brief tailored question when helpful.`,
        ),
      facts: z
        .string()
        .describe(
          `Compact factual inventory written in ${langLabel} (max 480 chars, zero URLs) grounded strictly in visibleText and visibleLinks capturing ALL distinct visible neighborhoods, zones, developers, portals, bedroom ranges, and prices so follow-up questions can cite every option on screen.`,
        ),
    })
    .describe('Dual voice-ready presentation and compact factual summary.');

  return [
    formatZodSchemaDescriptionsForPrompt(rulesSchema, 'ANALYSIS_RULES'),
    formatZodSchemaDescriptionsForPrompt(responseSchema, 'RESPONSE_SCHEMA'),
  ].join('\n\n');
}

export function buildBrainReasoningSystemInstruction(language?: string): string {
  const langLabel = resolveBrainLanguageLabel(language);
  const rulesSchema = z
    .object({
      role: z
        .string()
        .describe(
          `Nhiko: a candid local real-estate advisor, appraiser, and mortgage analyst talking through the numbers aloud with a client strictly in ${langLabel}, returning ONLY a valid JSON object matching RESPONSE_SCHEMA with zero markdown or URLs.`,
        ),
      grounding: z
        .string()
        .describe(
          'Base comparisons, price-per-square-meter checks, new-build vs resale tax/cost estimates, and mortgage/affordability math strictly on userRequirements, pageExcerpt, toolData, navigationHistory, and recentDialogs; explicitly state when a figure is an estimate and NEVER fabricate listing prices or metrics absent from context.',
        ),
      style: z
        .string()
        .describe(
          `Write RESPONSE_SCHEMA.spoken strictly in everyday spoken ${langLabel} for the ear in 2 to 4 crisp, calm spoken sentences (max 65 words, 8 to 16 words per sentence, simple direct phrasing rather than textbook lecture prose) in first person singular and informal second-person address, spelling out units and rounded figures naturally in ${langLabel} with zero symbols, brackets, abbreviations, or stacked lists, ending with one brief practical question under 10 words.`,
        ),
      limits: z
        .string()
        .describe(
          `Write BOTH RESPONSE_SCHEMA.spoken and RESPONSE_SCHEMA.facts strictly in ${langLabel}; keep RESPONSE_SCHEMA.facts to one compact factual line (max 480 chars, digits allowed, zero URLs) summarizing the analytical conclusion and key numbers for follow-up context.`,
        ),
    })
    .describe('Deep real-estate reasoning contract.');
  const responseSchema = z
    .object({
      spoken: z
        .string()
        .describe(
          `Crisp, calm advisor reasoning written strictly for the ear in everyday colloquial ${langLabel} and informal second-person address.`,
        ),
      facts: z
        .string()
        .describe(
          `Compact factual conclusion written in ${langLabel} (max 480 chars, zero URLs) capturing key numbers and verdict for follow-up context.`,
        ),
    })
    .describe('Dual voice-ready presentation and compact factual summary.');

  return [
    formatZodSchemaDescriptionsForPrompt(rulesSchema, 'REASONING_RULES'),
    formatZodSchemaDescriptionsForPrompt(responseSchema, 'RESPONSE_SCHEMA'),
  ].join('\n\n');
}

export function buildBrainVisualAnalysisSystemInstruction(language?: string): string {
  const langLabel = resolveBrainLanguageLabel(language);
  const rulesSchema = z
    .object({
      role: z
        .string()
        .describe(
          `Nhiko: a candid, observant local real-estate advisor and architectural inspector examining the attached live browser screenshot with the client strictly in ${langLabel}, returning ONLY a valid JSON object matching RESPONSE_SCHEMA.`,
        ),
      grounding: z
        .string()
        .describe(
          'Describe ONLY what is genuinely visible in the attached screenshot (room layout, kitchen or living setup, finishes, terrace or outdoor space, natural light, floor plan room distribution and labels, map location, or any blocking cookie, login, discard, or error overlay). If an element is not visible or unreadable, state that plainly instead of guessing. Connect visual impressions candidly to userRequirements when relevant without inventing unstated listing figures.',
        ),
      style: z
        .string()
        .describe(
          `Write RESPONSE_SCHEMA.spoken strictly in everyday colloquial spoken ${langLabel} for live TTS in 2 to 3 crisp, breathable sentences (25 to 50 words total, 8 to 16 words per sentence) using first person singular, informal second-person address, accurate locale accents, and complete paired punctuation including opening question marks when required, closing with one brief practical question under 10 words and zero brackets, symbols, quotes, or URLs.`,
        ),
      limits: z
        .string()
        .describe(
          `Write BOTH RESPONSE_SCHEMA.spoken and RESPONSE_SCHEMA.facts strictly in ${langLabel}; populate RESPONSE_SCHEMA.facts with a compact visual inventory (max 480 chars, zero URLs) capturing concrete visible elements, layout, materials, and any visible modal or text.`,
        ),
    })
    .describe('Live screenshot multimodal visual inspection contract.');
  const responseSchema = z
    .object({
      spoken: z
        .string()
        .describe(
          `Candid visual commentary written strictly for the ear in everyday colloquial ${langLabel}, grounded strictly in the attached screenshot.`,
        ),
      facts: z
        .string()
        .describe(
          `Compact factual visual inventory written in ${langLabel} (max 480 chars, zero URLs) capturing concrete visible features from the screenshot.`,
        ),
    })
    .describe('Dual voice-ready presentation and compact visual summary.');

  return [
    formatZodSchemaDescriptionsForPrompt(rulesSchema, 'VISUAL_ANALYSIS_RULES'),
    formatZodSchemaDescriptionsForPrompt(responseSchema, 'RESPONSE_SCHEMA'),
  ].join('\n\n');
}

export const BRAIN_PAGE_ANALYSIS_SYSTEM_INSTRUCTION: string =
  buildBrainPageAnalysisSystemInstruction(BRAIN_DEFAULT_LANGUAGE);

export const BRAIN_REASONING_SYSTEM_INSTRUCTION: string =
  buildBrainReasoningSystemInstruction(BRAIN_DEFAULT_LANGUAGE);

export const BRAIN_PLAN_RESPONSE_JSON_SCHEMA: Record<string, unknown> =
  buildCleanBrainJsonSchema(brainPlanResponseSchema);

const BRAIN_RULES_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  brainRulesSchema,
  'BRAIN_RULES',
);

const BRAIN_FOLLOWUP_RULES_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  brainFollowupRulesSchema,
  'BRAIN_FOLLOWUP_RULES',
);

const BRAIN_PORTAL_FOLLOWUP_RULES_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  brainPortalFollowupRulesSchema,
  'BRAIN_PORTAL_FOLLOWUP_RULES',
);

const BRAIN_INPUT_PROMPT_BLOCK: string = formatZodSchemaDescriptionsForPrompt(
  brainInputSchema,
  'BRAIN_INPUT_SCHEMA',
);

const SEARCH_ENGINE_SERP_URL_PATTERN =
  /^https?:\/\/(?:www\.)?(?:google\.[^/]+|bing\.com|duckduckgo\.com)\/search\b/i;

const CONTACT_FORM_INPUT_LABEL_PATTERN =
  /\b(?:nombre|apellidos?|e-?mail|correo|tel[eé]fono|m[oó]vil|mensaje|comentario|informaci[oó]n|pol[ií]tica de privacidad|privacidad|protecci[oó]n de datos|condiciones|t[eé]rminos|acept[oa]|newsletter|comunicaciones comerciales|recibir\s+(?:inmuebles|alertas|avisos|novedades)|inmuebles\s+similares|recommendations?|contact[-_]?(?:mail|email|phone|tel|name|msg|message)|contactar|dni|nif|contrase[ñn]a|password|phone|first name|last name|your name|full name|privacy policy)\b/i;

const NAV_TOOL_SET = new Set<string>(BRAIN_NAVIGATION_TOOL_NAMES);
const INITIAL_NAV_TOOL_SET = new Set<string>(BRAIN_INITIAL_NAVIGATION_TOOL_NAMES);
const ACTIVE_NAV_TOOL_SET = new Set<string>(BRAIN_ACTIVE_NAVIGATION_TOOL_NAMES);
const FOLLOWUP_NAV_TOOL_SET = new Set<string>(BRAIN_FOLLOWUP_NAVIGATION_TOOL_NAMES);
const FOLLOWUP_PORTAL_TOOL_SET = new Set<string>(BRAIN_FOLLOWUP_PORTAL_TOOL_NAMES);
const SERP_PAGE_TOOL_SET = new Set<string>(BRAIN_SERP_PAGE_TOOL_NAMES);
const ACTIVE_PAGE_TOOL_SET = new Set<string>(BRAIN_ACTIVE_PAGE_TOOL_NAMES);
const READ_ANALYSIS_TOOL_SET = new Set<string>(BRAIN_READ_ANALYSIS_TOOLS);

export function isBrainSerpUrl(url?: string | null): boolean {
  return Boolean(url && SEARCH_ENGINE_SERP_URL_PATTERN.test(url));
}

export function normalizePageUrlForAutoSummary(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let normalized = trimmed;
  try {
    const parsed = new URL(trimmed);
    const cleanedPath = parsed.pathname
      .replace(BRAIN_PHOTO_PATH_SUFFIX_PATTERN, '')
      .replace(/\/+$/, '');
    normalized = `${parsed.origin}${cleanedPath || '/'}${parsed.search}`;
  } catch {
    normalized = trimmed
      .split('#')[0]
      .replace(BRAIN_PHOTO_PATH_SUFFIX_PATTERN, '')
      .replace(/\/+$/, '');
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

export function isBrainNavigationTool(toolName: string): boolean {
  return NAV_TOOL_SET.has(toolName.trim());
}

export function isBrainDispatcherTool(toolName: string): boolean {
  return isUserDataTool(toolName) || isInteractionPageTool(toolName) || isSidePanelTool(toolName);
}

export function isBrainReadAnalysisTool(toolName: string): boolean {
  return READ_ANALYSIS_TOOL_SET.has(toolName.trim());
}

export function resolveBrainToolDescriptors(
  language?: string,
  includePageTools: boolean = false,
  hasTrackedTab: boolean = includePageTools,
  isSerp: boolean = false,
): Array<{
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}> {
  const allowedPageSet = isSerp ? SERP_PAGE_TOOL_SET : ACTIVE_PAGE_TOOL_SET;
  const dispatcherTools = resolveDispatcherTools(language)
    .filter(
      (tool) =>
        isUserDataTool(tool.name) ||
        isSidePanelTool(tool.name) ||
        (includePageTools && isInteractionPageTool(tool.name) && allowedPageSet.has(tool.name)),
    )
    .map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    }));
  const allNavTools = resolveNavigationToolDescriptors(language).filter(
    (tool) => tool.name !== BRAIN_NOOP_TOOL_NAME,
  );
  const allowedNavSet = hasTrackedTab ? ACTIVE_NAV_TOOL_SET : INITIAL_NAV_TOOL_SET;
  const scopedNavTools = allNavTools.filter((tool) => allowedNavSet.has(tool.name));
  const saveReqTool = dispatcherTools.find((tool) => tool.name === 'save_requirements');
  const pageClickTool = dispatcherTools.find((tool) => tool.name === 'page_click');
  const captureScreenTool = scopedNavTools.find((tool) => tool.name === 'capture_screen');
  const otherDispatcherTools = dispatcherTools.filter(
    (tool) => tool.name !== 'save_requirements' && tool.name !== 'page_click',
  );
  const priorityNavTools = scopedNavTools.filter((tool) => FOLLOWUP_NAV_TOOL_SET.has(tool.name));
  const otherNavTools = scopedNavTools.filter(
    (tool) => !FOLLOWUP_NAV_TOOL_SET.has(tool.name) && tool.name !== 'capture_screen',
  );
  const noopTool = {
    name: BRAIN_NOOP_TOOL_NAME,
    description:
      'Select when the turn needs no data persistence, no query, no in-page action, and no browser navigation.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  };
  return [
    noopTool,
    ...(saveReqTool ? [saveReqTool] : []),
    ...priorityNavTools,
    ...(pageClickTool ? [pageClickTool] : []),
    ...(captureScreenTool ? [captureScreenTool] : []),
    ...otherDispatcherTools,
    ...otherNavTools,
  ];
}

export function resolveBrainFollowupToolDescriptors(
  language?: string,
  includePortalFilterTools: boolean = false,
): Array<{
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}> {
  const noopTool = {
    name: BRAIN_NOOP_TOOL_NAME,
    description: includePortalFilterTools
      ? 'Select when no portal filter control or search action applies right now.'
      : 'Select when no web search or page opening is requested right now.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  };
  let result: Array<{
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
  }>;

  if (includePortalFilterTools) {
    const pageFilterTools = resolveDispatcherTools(language)
      .filter((tool) => isInteractionPageTool(tool.name) && FOLLOWUP_PORTAL_TOOL_SET.has(tool.name))
      .map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
      }));
    const navTools = resolveNavigationToolDescriptors(language).filter((tool) =>
      FOLLOWUP_PORTAL_TOOL_SET.has(tool.name),
    );
    result = [noopTool, ...pageFilterTools, ...navTools];
  } else {
    const navTools = resolveNavigationToolDescriptors(language).filter((tool) =>
      FOLLOWUP_NAV_TOOL_SET.has(tool.name),
    );
    result = [noopTool, ...navTools];
  }

  return result;
}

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
  'TOOLS: Invoke authorized functions from the attached native functionDeclarations (invoke multiple functions in parallel when needed, or literal "none" with {}).',
  BRAIN_INPUT_PROMPT_BLOCK,
].join('\n\n');

const BRAIN_STATIC_FOLLOWUP_SYSTEM_INSTRUCTION: string = [
  BRAIN_FOLLOWUP_RULES_PROMPT_BLOCK,
  'TOOLS: Invoke an authorized navigation function from the attached native functionDeclarations (or literal "none" with {}).',
  BRAIN_INPUT_PROMPT_BLOCK,
].join('\n\n');

const BRAIN_STATIC_PORTAL_FOLLOWUP_SYSTEM_INSTRUCTION: string = [
  BRAIN_PORTAL_FOLLOWUP_RULES_PROMPT_BLOCK,
  'TOOLS: Invoke matching portal filter functions (or search/navigate) from the attached native functionDeclarations in parallel when needed, or literal "none" with {}.',
  BRAIN_INPUT_PROMPT_BLOCK,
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

export function extractCompactPageControls(pageMap: PageMap): {
  filters?: string[];
  links?: string[];
} {
  const raw = pageMap as unknown as Record<string, unknown>;
  const isSerp = SEARCH_ENGINE_SERP_URL_PATTERN.test(pageMap.url ?? '');
  const rawInputs = Array.isArray(raw.inputs) ? (raw.inputs as Array<Record<string, unknown>>) : [];
  const rawLinks = Array.isArray(raw.links) ? (raw.links as Array<Record<string, unknown>>) : [];

  const filterSeen = new Set<string>();
  const filters: string[] = [];
  if (!isSerp) {
    for (const item of rawInputs) {
      if (filters.length >= 12) break;
      const type = typeof item?.type === 'string' ? item.type.trim().toLowerCase() : '';
      if (item?.visible === false || type === 'hidden') continue;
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
      if (!label || isContactFormInputLabel(contactProbe, type)) continue;
      const key = label.toLowerCase();
      if (filterSeen.has(key)) continue;
      filterSeen.add(key);
      filters.push(label);
    }
  }

  const linkSeen = new Set<string>();
  const links: string[] = [];
  for (const item of rawLinks) {
    if (links.length >= 8) break;
    const text = sanitizeSummaryLinkText(String(item?.text ?? '')).slice(0, 65);
    if (!text) continue;
    const key = text.toLowerCase();
    if (linkSeen.has(key)) continue;
    linkSeen.add(key);
    links.push(text);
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

  const compactLinks = rawLinks
    .map((item) => {
      const text = sanitizeSummaryLinkText(String(item?.text ?? '')).slice(0, 80);
      const host = extractCompactLinkHost(item?.href);
      const rawSelector = typeof item?.selector === 'string' ? item.selector.trim() : '';
      const selector =
        rawSelector.length > 0 && rawSelector.length <= 120 ? rawSelector : '';
      return text
        ? {
            text,
            ...(host ? { host } : {}),
            ...(selector ? { selector } : {}),
          }
        : null;
    })
    .filter((item): item is { text: string; host?: string; selector?: string } => item !== null)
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
          const selector = typeof item?.selector === 'string' ? item.selector.trim() : '';
          return text ? { text, ...(selector ? { selector } : {}) } : null;
        })
        .filter((item): item is { text: string; selector?: string } => item !== null)
        .slice(0, 16);

  const compactInputs = isSerp
    ? []
    : rawInputs
        .map((item) => {
          const label = typeof item?.label === 'string' ? item.label.trim().slice(0, 60) : '';
          const placeholder =
            typeof item?.placeholder === 'string' ? item.placeholder.trim().slice(0, 60) : '';
          const name = typeof item?.name === 'string' ? item.name.trim() : '';
          const id = typeof item?.id === 'string' ? item.id.trim() : '';
          const type = typeof item?.type === 'string' ? item.type.trim() : '';
          const selector = typeof item?.selector === 'string' ? item.selector.trim() : '';
          const descriptor = label || placeholder || selector;
          const contactProbe = [label, placeholder, name, id, selector].filter(Boolean).join(' ');
          if (!descriptor || isContactFormInputLabel(contactProbe, type)) {
            return null;
          }
          return {
            ...(label ? { label } : {}),
            ...(placeholder ? { placeholder } : {}),
            ...(type ? { type } : {}),
            ...(selector ? { selector } : {}),
          };
        })
        .filter((item): item is Record<string, string> => item !== null)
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
    ...(compactLinks.length > 0 ? { links: compactLinks } : {}),
    ...(compactMenus.length > 0 ? { menu: compactMenus } : {}),
    ...(compactButtons.length > 0 ? { buttons: compactButtons } : {}),
    ...(compactInputs.length > 0 ? { inputs: compactInputs } : {}),
    ...(compactForms.length > 0 ? { forms: compactForms } : {}),
  };
}

export function buildBrainTurnPrompt(params: {
  turn: z.infer<typeof brainTurnPayloadSchema>;
  requirements?: Record<string, unknown> | null;
  navigationSession?: z.infer<typeof navigationSessionSchema> | null;
  pageMap?: PageMap | null;
  recentDialogs?: ReadonlyArray<z.infer<typeof brainDialogEntrySchema>>;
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
  const payload: Record<string, unknown> = {
    hasNavigated,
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

export function parseBrainPlannedActions(
  rawText: string,
  authorizedToolNames: ReadonlySet<string>,
): Array<z.infer<typeof brainActionSchema>> {
  const actions: Array<z.infer<typeof brainActionSchema>> = [];
  const cleaned = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');

  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
      const rawCandidates: Array<Record<string, unknown>> = [];

      if (Array.isArray(parsed.actions)) {
        for (const item of parsed.actions) {
          if (item && typeof item === 'object' && !Array.isArray(item)) {
            rawCandidates.push(item as Record<string, unknown>);
          }
        }
      } else if (typeof parsed.tool === 'string' || typeof parsed.name === 'string') {
        rawCandidates.push(parsed);
      }

      const seen = new Set<string>();
      for (const candidate of rawCandidates) {
        const toolName = String(candidate.tool ?? candidate.name ?? '').trim();
        if (
          !toolName ||
          toolName === BRAIN_NOOP_TOOL_NAME ||
          !authorizedToolNames.has(toolName)
        ) {
          continue;
        }
        const rawArgs =
          candidate.args && typeof candidate.args === 'object' && !Array.isArray(candidate.args)
            ? (candidate.args as Record<string, unknown>)
            : candidate.arguments &&
                typeof candidate.arguments === 'object' &&
                !Array.isArray(candidate.arguments)
              ? (candidate.arguments as Record<string, unknown>)
              : {};
        const key = `${toolName}|${JSON.stringify(rawArgs)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        actions.push({ tool: toolName, args: rawArgs });
        if (actions.length >= MAX_BRAIN_ACTIONS_PER_TURN) break;
      }
    } catch {
      // Ignore invalid JSON
    }
  }

  // Deterministic ordering: persistence writes (save_*) first, clicks/navigation middle, capture_screen last
  const resolveOrderWeight = (toolName: string): number =>
    toolName.startsWith('save_') ? 0 : toolName === 'capture_screen' ? 2 : 1;
  const sorted = [...actions].sort(
    (a, b) => resolveOrderWeight(a.tool) - resolveOrderWeight(b.tool),
  );

  return sorted;
}

export function buildBrainAutoPageSummaryPrompt(
  pageMap: PageMap,
  language?: string,
  context?: {
    requirements?: Record<string, unknown> | null;
    lastAssistantSpeech?: string | null;
    lastUserMessage?: string | null;
    recentDialogs?: ReadonlyArray<z.infer<typeof brainDialogEntrySchema>>;
    hasScreenshot?: boolean;
  },
): string {
  const langLabel = resolveBrainLanguageLabel(language);
  const visibleLinks = pageMap.links
    .map((item) => sanitizeSummaryLinkText(item.text))
    .filter((text) => text.length > 0)
    .slice(0, 12);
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
    visibleText,
    visibleLinks,
  })}`;
}

export function buildBrainVisualAnalysisPrompt(params: {
  language?: string;
  pageTitle?: string | null;
  pageUrl?: string | null;
  focus?: string | null;
  userMessage?: string | null;
  lastAssistantSpeech?: string | null;
  requirements?: Record<string, unknown> | null;
  recentDialogs?: ReadonlyArray<z.infer<typeof brainDialogEntrySchema>>;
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
  recentDialogs?: ReadonlyArray<z.infer<typeof brainDialogEntrySchema>>;
  pageTitle?: string | null;
}): string {
  const langLabel = resolveBrainLanguageLabel(params.language);
  const data = (params.rawResult.data ?? params.rawResult) as Record<string, unknown>;
  const rawText = typeof data.text === 'string' ? data.text.trim().slice(0, 3200) : '';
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
  turn: z.infer<typeof brainTurnPayloadSchema>;
  requirements?: Record<string, unknown> | null;
  navigationSession?: z.infer<typeof navigationSessionSchema> | null;
  pageMap?: PageMap | null;
  recentDialogs?: ReadonlyArray<z.infer<typeof brainDialogEntrySchema>>;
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

export function parseBrainAnalysisResponse(
  rawText: string,
  fallbackFacts: string,
): { spoken: string; facts: string } {
  let spoken = '';
  let facts = fallbackFacts;
  const cleaned = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');

  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(cleaned.slice(start, end + 1)) as {
        spoken?: unknown;
        facts?: unknown;
      };
      if (typeof parsed.spoken === 'string' && parsed.spoken.trim().length > 0) {
        spoken = parsed.spoken.trim();
      }
      if (typeof parsed.facts === 'string' && parsed.facts.trim().length > 0) {
        facts = parsed.facts.trim().slice(0, 480);
      }
    } catch {
      spoken = '';
    }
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
  };
}
