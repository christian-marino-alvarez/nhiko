import { z } from 'zod';
import {
  sessionStateNameSchema,
  sessionTurnSchema as assistantTurnSchema,
} from '@nhiko/capability-session-memory/schema';
import { formatZodSchemaDescriptionsForPrompt } from '@nhiko/uca-llm/schema';
import {
  ALL_ASSISTANT_STATUSES,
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
        'Spoken reply only (plain text: no markdown, URLs, emojis, or symbols). Never claim you are searching or browsing while navigationAim is null, and never ask another confirmation question when the user just confirmed or ordered starting navigation.',
      ),
    navigationAim: z
      .union([z.string(), z.null()])
      .describe(
        'Natural-language phrase describing Assistant\u2019s web search or page-opening intention in the spoken language, or literal "cancel", or null. ALLOWED: a complete plain-text phrase stating what Assistant wants to search, open, or compare online (matching speech), or "cancel", or null. FORBIDDEN: never output URLs, key=value prefixes, browser actions, or raw [CONTEXT] key names/identifiers (such as operation, building_type, min_square_meters, min_rooms, zone, max_price, activePageTitle, hasNavigated, or missing). RULES: (1) emit this phrase ONLY when the user gives an explicit navigation mandate, OR accepts/confirms starting navigation in reply to Assistant\u2019s last dialog turn in the session, OR refines an active search when [CONTEXT].hasNavigated is true; (2) return null whenever [CONTEXT].missing is non-empty without an explicit navigation mandate, OR when speech asks a question or requests confirmation, OR when the user is only providing criteria without confirming navigation; (3) preserve exact user zones and numeric bounds without inventing unstated municipalities.',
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
        minimumRequirements: z
          .string()
          .describe(
            'The 6 minimum property-search requirements are: operation (buy/rent), building type (new build/resale), floor area (m2), bedrooms, municipality or district, and max price. Gather missing items before starting a search. Once all 6 are gathered and [CONTEXT].hasNavigated is false, ask the user briefly to confirm starting navigation; once [CONTEXT].hasNavigated is true, the session is already navigating so do not ask confirmation again.',
          ),
        context: z
          .string()
          .describe(
            '[CONTEXT] may include missing (uncollected keys from minimumRequirements), hasNavigated (boolean indicating whether navigation already started in this session), and activePageTitle (current page title). Never speak raw key names aloud. Ask for missing items naturally only when narrowing a property search; never force them during general questions.',
          ),
        style: z
          .string()
          .describe(
            'Be concise and direct when gathering search criteria without recapping previously saved criteria or repeating greetings; give clear, complete answers when explaining listings, appraisals, defects, renovations, or mortgages.',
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
