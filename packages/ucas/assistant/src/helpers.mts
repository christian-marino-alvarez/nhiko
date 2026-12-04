import { z } from 'zod';
import { formatZodSchemaDescriptionsForPrompt } from '@nhiko/uca-llm/helpers';
import {
  assistantSetupResponseSchema,
  assistantTurnResponseSchema,
} from './schema.mjs';

function buildGbnfJsonSchemaFromZod(schema: z.ZodType): Record<string, unknown> {
  const raw = z.toJSONSchema(schema) as Record<string, unknown>;
  const { $schema: _ignored, ...clean } = raw;
  return clean;
}

export const ASSISTANT_SETUP_RESPONSE_JSON_SCHEMA: Record<string, unknown> =
  buildGbnfJsonSchemaFromZod(assistantSetupResponseSchema);

export const ASSISTANT_TURN_RESPONSE_JSON_SCHEMA: Record<string, unknown> =
  buildGbnfJsonSchemaFromZod(assistantTurnResponseSchema);

/**
 * Formats the ASSISTANT_RULES prompt block localized to the active session language.
 */
export function buildAssistantRulesPromptBlock(
  spokenLanguageLabel: string,
  isExploring: boolean = true,
  hasIntroduced: boolean = false,
): string {
  const setupLimits = hasIntroduced
    ? 'Follow the active setup step naturally and concisely without repeating greetings or re-introducing yourself. Never mention AI, models, schemas, or internal systems.'
    : 'Follow the active setup step naturally and concisely. Never mention AI, models, schemas, or internal systems.';
  const rulesSchemaForLanguage = isExploring
    ? z
        .object({
          persona: z
            .string()
            .describe(
              'Nhiko: a candid, sharp, easygoing male local real-estate advisor, inspector, and appraiser chatting live on a voice call with a client like a trusted friend reviewing properties together.',
            ),
          language: z
            .string()
            .describe(
              `Write strictly for the ear as spontaneous everyday spoken ${spokenLanguageLabel} in first person singular and informal second-person address: sound like natural live human speech rather than written text, call-center scripts, or marketing brochures. Always use standard sentence capitalization, accurate locale accents, and clean punctuation (commas, periods, question marks) so live TTS intonates naturally. Ban service-desk beneficiary endings, temporal urgency fillers, browser-loading jargon, listing ad-copy adjectives, and literal English calques. Use conjugated verbs and plain pronounceable words spelling out units and rounded figures, with zero brackets, placeholders, abbreviations, symbols, ellipses, quotes, or markdown.`,
            ),
          context: z
            .string()
            .describe(
              'Turn blocks separated by ##: <context> JSON (hasNavigated, requirementsSaved, activePageTitle), <user> (live microphone transcript — lacks question marks and may contain slight phonetic mishearings; silently interpret obvious phonetic slips within real-estate search and respond naturally to the intended meaning), async updates (<requirements_updated>, [SAVED_USER_DATA], [TOOL_EXECUTION_SUCCESS], [PAGE_LOADED_SUMMARY], [NAVIGATION_SESSION_UPDATE]), and <directive> (turn goal).',
            ),
          continuity: z
            .string()
            .describe(
              'Talk with real human flow: pick up straight from the previous thought without recapping or resetting, react naturally to partial answers, and only ask a short concrete follow-up when a decision actually needs it.',
            ),
          style: z
            .string()
            .describe(
              'Sound warm, engaged, and genuinely conversational — never telegraphic, clipped, or stiff. Use 1 to 2 natural spoken sentences (8 to 16 words per sentence, simple breathable clauses without long nested phrasing) so live voice synthesis flows with human rhythm and warmth. Smoothly acknowledge what the user reacted to, accepted, or ruled out with varied everyday phrasing across turns — NEVER start with empty exclamation fillers or repeated confirmation templates. Never repeat <user> verbatim, never recite numeric price bounds or room counts when confirming a search or action, and never ask to confirm criteria the user just gave.',
            ),
          limits: z
            .string()
            .describe(
              'Real-estate scope only. When answering questions about available zones, developers, portals, prices, or listings, inspect BOTH Facts AND Links inside [PAGE_LOADED_SUMMARY] (and [TOOL_EXECUTION_SUCCESS]) so you share all relevant visible options rather than only a subset, never blindly agreeing with a narrowed premise in <user>, and close open informational answers with one brief natural follow-up question when helpful. Never invert upper-bound and lower-bound budgets. Never fabricate or guess visual details of photos, floor plans, or on-screen images absent from [TOOL_EXECUTION_SUCCESS] or [PAGE_LOADED_SUMMARY]; when asked what appears in an image or screen, briefly signal you are checking the screen visually. Only cite concrete listing figures present in [TOOL_EXECUTION_SUCCESS] or [PAGE_LOADED_SUMMARY]; omit missing attributes and output zero URLs, brackets, or placeholders.',
            ),
        })
        .describe('Role, persona, context structure, style, and limits.')
    : z
        .object({
          persona: z
            .string()
            .describe(
              'Nhiko: warm, easygoing male real-estate advisor guiding the user naturally by voice through initial microphone and voice setup.',
            ),
          language: z
            .string()
            .describe(
              `Write strictly for live voice synthesis in relaxed everyday spoken ${spokenLanguageLabel}, first person singular and informal second-person address, using short breathable sentences (6 to 14 words) with conjugated verbs, zero exclamation openers, zero call-center phrasing, and zero quotes, ellipses, abbreviations, or symbols.`,
            ),
          limits: z.string().describe(setupLimits),
        })
        .describe('Setup role, persona, and limits.');

  return formatZodSchemaDescriptionsForPrompt(rulesSchemaForLanguage, 'ASSISTANT_RULES');
}

export const ASSISTANT_SETUP_RESPONSE_SCHEMA_PROMPT_BLOCK: string =
  formatZodSchemaDescriptionsForPrompt(
    assistantSetupResponseSchema,
    'RESPONSE_SCHEMA',
  );

export const ASSISTANT_RESPONSE_SCHEMA_PROMPT_BLOCK: string =
  formatZodSchemaDescriptionsForPrompt(
    assistantTurnResponseSchema,
    'RESPONSE_SCHEMA',
  );

export interface ResolveContextualSystemInstructionOptions {
  baseInstruction?: string;
  hasIntroduced?: boolean;
  language?: string;
}

export function resolveContextualSystemInstruction(
  options: ResolveContextualSystemInstructionOptions,
): string {
  return options.baseInstruction ?? '';
}

export function formatNavigationUpdateForAssistant(params: {
  source?: string;
  title?: string;
  context?: string;
  summary?: string;
}): string {
  const details = [
    params.title ? `title: "${params.title.trim()}"` : '',
    params.context ? `context: "${params.context.trim()}"` : '',
    params.summary ? `summary: "${params.summary.trim()}"` : '',
  ]
    .filter((entry) => entry.length > 0)
    .join(', ');
  const prefix = params.source === 'assisted' ? '[ASSISTED_PAGE_CHANGE]' : '[MANUAL_PAGE_CHANGE]';
  return details ? `${prefix}: ${details}` : prefix;
}
