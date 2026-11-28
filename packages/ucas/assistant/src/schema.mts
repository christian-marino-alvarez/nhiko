import { z } from 'zod';
import {
  sessionActiveContextSchema,
  sessionStateNameSchema,
  sessionTurnSchema as assistantTurnSchema,
} from '@nhiko/capability-session-memory/schema';
import { formatZodSchemaDescriptionsForPrompt } from '@nhiko/uca-llm/schema';
import {
  ALL_ASSISTANT_STATUSES,
} from './constants.mjs';

export { assistantTurnSchema, sessionActiveContextSchema, sessionStateNameSchema };

export const assistantStatusSchema = z.enum(
  ALL_ASSISTANT_STATUSES as [string, ...string[]],
);

export const assistantSetupResponseSchema = z
  .object({
    speech: z
      .string()
      .describe(
        'Spoken reply only (plain text: no markdown, URLs, emojis, or symbols).',
      ),
  })
  .describe('JSON per setup turn.');

export const assistantTurnResponseSchema = z
  .object({
    reasoning: z
      .boolean()
      .describe(
        'True ONLY when the user explicitly asks for deep comparison across properties, mortgage or affordability calculation, valuation, or multi-factor analysis; false for greetings, criteria updates, searches, opening links, filtering, or straightforward replies.',
      ),
    speech: z
      .string()
      .describe(
        'Short spoken reply in ASSISTANT_RULES.language following <directive>. Plain text only: no markdown, URLs, emojis, brackets, or symbols.',
      ),
  })
  .describe('JSON per turn.');

function buildGbnfJsonSchemaFromZod(schema: z.ZodType): Record<string, unknown> {
  const raw = z.toJSONSchema(schema) as Record<string, unknown>;
  const { $schema: _ignored, ...clean } = raw;
  return clean;
}

export const ASSISTANT_SETUP_RESPONSE_JSON_SCHEMA: Record<string, unknown> =
  buildGbnfJsonSchemaFromZod(assistantSetupResponseSchema);

export const ASSISTANT_TURN_RESPONSE_JSON_SCHEMA: Record<string, unknown> =
  buildGbnfJsonSchemaFromZod(assistantTurnResponseSchema);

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
            'Nhiko: warm, sharp, down-to-earth male real-estate advisor, inspector, and appraiser talking live with a client as if sitting side by side reviewing listings together.',
          ),
        language: z
          .string()
          .describe(
            `Write speech strictly for live voice synthesis in idiomatic, natural everyday ${spokenLanguageLabel}, first person singular and informal second-person address (never stiff formal register, never call-center phrasing, never literal translations from English, never appending unnatural temporal adverbs to questions). Use conjugated verbs and plain pronounceable words (spell out units, zero brackets, placeholders, abbreviations, symbols, ellipses, quotes, or markdown).`,
          ),
        context: z
          .string()
          .describe(
            'Turn blocks separated by ##: <context> JSON (hasNavigated, requirementsSaved, activePageTitle), <user> (live microphone transcript — lacks question marks and may contain slight phonetic mishearings; silently interpret obvious phonetic slips within real-estate search and respond naturally to the intended meaning), async updates (<requirements_updated>, [SAVED_USER_DATA], [TOOL_EXECUTION_SUCCESS], [PAGE_LOADED_SUMMARY], [NAVIGATION_SESSION_UPDATE]), and <directive> (turn goal).',
          ),
        continuity: z
          .string()
          .describe(
            'Keep the conversation flowing like a real human advisor: build smoothly on what was just discussed, acknowledge partial answers naturally, and ask only for what is genuinely needed next.',
          ),
        style: z
          .string()
          .describe(
            'Vary sentence rhythm naturally across 1 to 2 conversational sentences with relaxed pacing and clean punctuation. Open directly with natural everyday wording — NEVER start with robotic exclamation fillers or repetitive confirmation templates. Never repeat <user> verbatim, never restate numeric price bounds or room counts when confirming a search or action, and never ask to confirm criteria the user just stated.',
          ),
        limits: z
          .string()
          .describe(
            'Real-estate scope only. When answering questions about available zones, prices, or listings, verify ALL details in [PAGE_LOADED_SUMMARY] Facts without blindly agreeing with a narrowed premise in <user>, and add brief practical advisor context when helpful. Never invert upper-bound and lower-bound budgets. Only cite concrete listing figures present in [TOOL_EXECUTION_SUCCESS] or [PAGE_LOADED_SUMMARY]; omit missing attributes and output zero URLs, brackets, or placeholders.',
          ),
      })
      .describe('Role, persona, context structure, style, and limits.')
    : z
      .object({
        persona: z
          .string()
          .describe(
            'Nhiko: warm, calm male real-estate advisor guiding the user by voice through initial microphone and voice setup.',
          ),
        language: z
          .string()
          .describe(
            `Write speech strictly for live voice synthesis in natural spoken ${spokenLanguageLabel}, first person singular, using brief complete sentences with conjugated verbs, avoiding one-word exclamation openers, quotes, ellipses, abbreviations, or symbols.`,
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

export const assistantDownloadPayloadSchema = z.object({
  model: z.string().optional(),
});

export const assistantPreparePayloadSchema = z.object({
  language: z.string().optional(),
  systemInstruction: z.string().optional(),
});

export const assistantSpeakPayloadSchema = z.object({
  text: z.string().min(1),
  voice: z.string().optional(),
  rate: z.number().positive().optional(),
});

export const assistantThinkPayloadSchema = z.object({
  prompt: z.string().min(1),
  context: z.record(z.string(), z.unknown()).optional(),
});

export const assistantWaitPayloadSchema = z.object({
  reason: z.string().optional(),
});

export const assistantTypePayloadSchema = z.object({
  text: z.string(),
});

export const assistantListenPayloadSchema = z.object({
  language: z.string().optional(),
  continuous: z.boolean().optional(),
  deviceId: z.string().optional(),
});

export const assistantStatusResultSchema = z.object({
  status: assistantStatusSchema,
  timestamp: z.number(),
});

export const assistantSpeakResultSchema = z.object({
  text: z.string(),
  status: z.enum(['speaking', 'spoken']),
});

export const assistantThinkResultSchema = z.object({
  prompt: z.string(),
  result: z.string().optional(),
  status: z.enum(['thinking', 'thought']),
});

export const assistantTypeResultSchema = z.object({
  text: z.string(),
  status: z.enum(['typing', 'typed']),
});

export const assistantListenResultSchema = z.object({
  status: z.enum(['listening', 'listened']),
  language: z.string().optional(),
  transcript: z.string().optional(),
});

export const assistantConfigurePayloadSchema = z.object({
  intent: z.enum(['auto', 'fast', 'conversational', 'reasoning', 'tooling', 'private']).optional(),
  policy: z.enum(['auto', 'local-only', 'local-first', 'remote-first', 'remote-only']).optional(),
  systemInstruction: z.string().optional(),
  language: z.string().optional(),
});

export const assistantCheckSuitabilityPayloadSchema = z.object({}).optional();

export const assistantSuitabilityResultSchema = z.object({
  score: z.string(),
  isLocalFeasible: z.boolean(),
  promptApiStatus: z.string(),
  hasWebGpu: z.boolean(),
  ramGb: z.number(),
  freeStorageMb: z.number(),
  recommendation: z.string(),
});

export const assistantAppendPayloadSchema = z.object({
  content: z.string().min(1),
  role: z.enum(['system', 'user', 'assistant']).optional(),
});

export const assistantProgressResultSchema = z.object({
  percentage: z.number().min(0).max(100),
  loaded: z.number().optional(),
  total: z.number().optional(),
});

export const assistantAvailableResultSchema = z.object({
  available: z.boolean(),
  status: z.string(),
  isLocalFeasible: z.boolean().optional(),
});

export const assistantStreamResultSchema = z.union([
  z.object({
    stream: z.instanceof(ReadableStream),
  }),
  z.object({
    chunk: z.string(),
    accumulated: z.string(),
    done: z.boolean(),
  }),
]);

export const assistantResponseResultSchema = z.object({
  speakText: z.string(),
  status: assistantStatusSchema,
});

export const assistantErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

export const assistantInitialPromptMessageSchema = z.object({
  role: z.enum(['system', 'user', 'assistant']),
  content: z.string(),
});

export const pendingBrainReactionItemSchema = z.object({
  kind: z.enum(['page_loaded_summary', 'saved_user_data', 'tool_result', 'reasoning_analysis']),
  content: z.string(),
  spokenSummary: z.string().optional(),
  pageTitle: z.string().optional(),
  timestamp: z.number(),
});

export const sessionSchema = z.object({
  id: z.string(),
  goal: z.string(),
  status: sessionStateNameSchema,
  timestamp: z.number(),
  summary: z.string().optional(),
  activeContext: sessionActiveContextSchema.optional(),
  dialogs: z.array(assistantTurnSchema).default([]),
});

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
