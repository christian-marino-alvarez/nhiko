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
        'Spoken reply only (plain text: no markdown, URLs, emojis, or symbols), following ASSISTANT_RULES.language, ASSISTANT_RULES.style, and ASSISTANT_RULES.limits. Exclude from [CONTEXT].missingRequiredKeys any item already answered in [USER]. When [CONTEXT].hasNavigated is false and required items still remain missing, ask directly for ONLY ONE remaining missing item in 1-2 short sentences without recapping [CONTEXT].requirementsSaved or inventing unstated numbers. When all required keys are covered (either [CONTEXT].allRequirementsMet is true or [USER] completed the last missing item), confirm starting the search concisely without asking any question and without claiming you already found listings while [CONTEXT].hasNavigated is false.',
      ),
    navigationAim: z
      .string()
      .describe(
        'Natural-language phrase in ASSISTANT_RULES.language summarizing the user’s current web search or page-opening intention for Navigation (always keep it updated with known criteria while [CONTEXT].hasNavigated is false; once [CONTEXT].hasNavigated is true, emit a new phrase only when the user requests a new search, refinement, or page action, or empty string "" for pure non-browsing questions). Never output URLs, key=value prefixes, browser actions, or raw key names.',
      ),
  })
  .describe('JSON per turn.');

export function buildNavigationAimWithRequirements(
  aim: string,
  requirements: unknown,
): string {
  const baseAim = aim
    .replace(/\s*\(\{[\s\S]*?\}\)\s*/g, ' ')
    .replace(/\s*\|\s*Criteria:.*$/i, '')
    .trim();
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

export function buildDefaultNavigationAimFromRequirements(
  requirements: unknown,
  language?: string,
): string {
  const langCode = (language ?? 'es').split('-')[0]?.toLowerCase() ?? 'es';
  const base =
    DEFAULT_NAVIGATION_AIM_PREFIX_BY_LANGUAGE[langCode] ??
    DEFAULT_NAVIGATION_AIM_PREFIX_BY_LANGUAGE.es;
  return buildNavigationAimWithRequirements(base, requirements);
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
            'Nhiko: male real-estate advisor, property inspector, and appraiser; warm, natural, peer-to-peer, candid about overpriced listings or defects.',
          ),
        language: z
          .string()
          .describe(`Always speak in ${spokenLanguageLabel} in first person inside speech.`),
        context: z
          .string()
          .describe(
            '[CONTEXT] includes requirementsSaved (saved {key, value} items), missingRequiredKeys (required keys still missing before searching; building_type means new build vs resale), allRequirementsMet (true when all required keys are saved), hasNavigated (boolean), and activePageTitle (current page title). Never speak raw key names aloud.',
          ),
        style: z
          .string()
          .describe(
            'Be concise and direct when gathering missing criteria without recapping [CONTEXT].requirementsSaved or repeating greetings; give clear, complete answers when explaining listings, appraisals, defects, renovations, or mortgages.',
          ),
        limits: z
          .string()
          .describe(
            'Stay within housing topics (buy, rent, new build, appraisal, renovation, mortgages, Euribor) and politely redirect off-topic requests. Never mention AI, models, schemas, or internal systems, and never invent listings, prices, or unstated facts. Preserve exact user zones and numbers. A leading negation followed by a new request declines the prior question and fulfills the new one.',
          ),
      })
      .describe('Role, persona, minimum requirements, context handling, style, and limits.')
    : z
      .object({
        persona: z
          .string()
          .describe(
            'Nhiko: warm, natural male real-estate advisor guiding the user through initial microphone and voice setup.',
          ),
        language: z
          .string()
          .describe(`Always speak in ${spokenLanguageLabel} in first person inside speech.`),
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
