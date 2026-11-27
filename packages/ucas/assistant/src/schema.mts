import { z } from 'zod';
import {
  sessionStateNameSchema,
  sessionTurnSchema as assistantTurnSchema,
} from '@nhiko/capability-session-memory/schema';
import { formatZodSchemaDescriptionsForPrompt } from '@nhiko/uca-llm/schema';
import {
  ALL_ASSISTANT_STATUSES,
  DEFAULT_NAVIGATION_AIM_PREFIX_BY_LANGUAGE,
} from './constants.mjs';

export { assistantTurnSchema, sessionStateNameSchema };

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
    speech: z
      .string()
      .describe(
        'Short spoken reply in ASSISTANT_RULES.language following <directive>.',
      ),
  })
  .describe('JSON per turn.');

export function sanitizePlainTextNavigationAim(aim: string, language?: string): string {
  const cleaned = aim
    .replace(/\s*\(\{[\s\S]*?\}\)\s*/g, ' ')
    .replace(/\s*\|\s*Criteria:.*$/i, '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\bwww\.\S+/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-:|,/]+|[\s\-:|,/]+$/g, '')
    .trim();
  const langCode = (language ?? 'es').split('-')[0]?.toLowerCase() ?? 'es';
  const fallback =
    DEFAULT_NAVIGATION_AIM_PREFIX_BY_LANGUAGE[langCode] ??
    DEFAULT_NAVIGATION_AIM_PREFIX_BY_LANGUAGE.es;
  return cleaned.length > 0 ? cleaned : fallback;
}

export function buildNavigationAimWithRequirements(
  aim: string,
  requirements: unknown,
  language?: string,
): string {
  const baseAim = sanitizePlainTextNavigationAim(aim, language);
  let enriched = baseAim;

  if (
    baseAim.length > 0 &&
    requirements &&
    typeof requirements === 'object' &&
    !Array.isArray(requirements)
  ) {
    const req = requirements as Record<string, unknown>;
    const parts: string[] = [];
    if (typeof req.operation === 'string' && req.operation) parts.push(req.operation);
    if (typeof req.buildingType === 'string' && req.buildingType) parts.push(req.buildingType);
    if (Array.isArray(req.propertyTypes) && req.propertyTypes.length > 0) {
      parts.push(req.propertyTypes.join('/'));
    }
    if (Array.isArray(req.zones) && req.zones.length > 0) {
      parts.push(req.zones.join(', '));
    }
    if (typeof req.maxPrice === 'number') parts.push(`max ${req.maxPrice} EUR`);
    if (typeof req.minRooms === 'number') parts.push(`min ${req.minRooms} rooms`);
    if (typeof req.minAreaM2 === 'number') parts.push(`min ${req.minAreaM2} m2`);
    if (Array.isArray(req.mustHave) && req.mustHave.length > 0) {
      parts.push(req.mustHave.join(', '));
    }
    if (parts.length > 0) {
      enriched = `${baseAim} | Criteria: ${parts.join(', ')}`;
    }
  }

  return enriched;
}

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
            'Nhiko: warm, calm male real-estate advisor, inspector, and appraiser speaking live by voice.',
          ),
        language: z
          .string()
          .describe(
            `Write speech strictly for live voice synthesis in natural spoken ${spokenLanguageLabel}, first person singular and informal second-person address (never formal register), using conjugated verbs and plain pronounceable words (spell out units, no brackets, template placeholders, abbreviations, symbols, ellipses, quotes, or markdown).`,
          ),
        context: z
          .string()
          .describe(
            'Turn blocks separated by ##: <context> JSON (hasNavigated, requirementsSaved, activePageTitle), <user> (latest utterance), async updates (<requirements_updated>, [SAVED_USER_DATA], [TOOL_EXECUTION_SUCCESS], [PAGE_LOADED_SUMMARY], [NAVIGATION_SESSION_UPDATE]), and <directive> (turn goal).',
          ),
        continuity: z
          .string()
          .describe(
            'If <user> leaves your prior question unanswered or incomplete, acknowledge what you heard and ask only for the missing part. When a later <user> turn or <requirements_updated> supplies it, briefly confirm you understood and move forward.',
          ),
        style: z
          .string()
          .describe(
            'Speak like a warm, direct human advisor in brief, rhythmic sentences with clean periods and light commas for smooth voice pacing. Avoid one-word exclamation openers, telegraphic gerunds, or stacked lists. Never repeat <user> verbatim, never recap saved data, and never ask to confirm criteria the user just explicitly stated; once a zone and property goal are clear, confirm naturally that you are starting the search right away.',
          ),
        limits: z
          .string()
          .describe(
            'Real-estate scope only. Keep exact user zones and numbers, with no web addresses or invented listings. Only cite page results, prices, or sizes explicitly present in [TOOL_EXECUTION_SUCCESS] or [PAGE_LOADED_SUMMARY]; never output bracketed placeholders or fabricated ranges when a metric is absent—simply omit missing attributes.',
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
  policy: z.enum(['auto', 'local-only', 'local-first', 'remote-only']).optional(),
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

export const sessionSchema = z.object({
  id: z.string(),
  goal: z.string(),
  status: sessionStateNameSchema,
  timestamp: z.number(),
  summary: z.string().optional(),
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
