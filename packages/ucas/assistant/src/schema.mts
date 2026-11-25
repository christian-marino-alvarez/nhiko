import { z } from 'zod';
import {
  sessionTurnSchema as assistantTurnSchema,
  sessionWorkflowStateNameSchema,
} from '@nhiko/capability-session-memory/schema';
import {
  ASSISTANT_WORKFLOW_ENUM_DESCRIPTIONS,
  ASSISTANT_WORKFLOW_ENUMS,
} from '@nhiko/capability-workflow/constants';
import {
  formatDescribedEnumsForPrompt,
  formatZodSchemaDescriptionsForPrompt,
  workflowStateNameSchema,
  workflowStatePromptSchema,
} from '@nhiko/capability-workflow/schema';
import {
  ALL_ASSISTANT_STATUSES,
  ASSISTANT_PURPOSE,
  NO_REPEATED_GREETING_RULE,
} from './constants.mjs';

export { assistantTurnSchema, sessionWorkflowStateNameSchema };

export const assistantStatusSchema = z.enum(
  ALL_ASSISTANT_STATUSES as [string, ...string[]],
);

export const assistantStateUpdateSchema = z
  .object({
    nextState: workflowStateNameSchema
      .optional()
      .describe(
        'Include ONLY when transitioning to a phase in allowedTransitions; omit to stay in current phase.',
      ),
    navigationAim: z
      .union([z.null(), z.string()])
      .optional()
      .describe(
        'Include ONLY when the turn requires web search, browsing, or tab/window/history control with a self-contained goal, or literal cancel to abort active navigation; omit otherwise.',
      ),
  })
  .describe(
    'Optional workflow phase transition and navigation aim delta referencing ENUMS.WorkflowState.',
  );

export const assistantTurnResponseSchema = z
  .object({
    speech: z
      .string()
      .describe(
        'Natural, fluid spoken reply in first person (no markdown, URLs, emojis, or symbols; never list or recap previously saved criteria).',
      ),
    stateUpdate: assistantStateUpdateSchema
      .optional()
      .describe(
        'Omit completely when staying in current phase without navigation; include ONLY changed keys.',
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

export const ASSISTANT_TURN_RESPONSE_JSON_SCHEMA: Record<string, unknown> =
  buildGbnfJsonSchemaFromZod(assistantTurnResponseSchema);

export function buildAssistantRulesPromptBlock(spokenLanguageLabel: string): string {
  const rulesSchemaForLanguage = z
    .object({
      purpose: z.string().describe(ASSISTANT_PURPOSE),
      intention: z
        .string()
        .describe(
          'Lead a natural voice dialogue while controlling the conversational workflow state and delegating self-contained browsing aims to Navigation.',
        ),
      aim: z
        .string()
        .describe('Fulfill the active phase goal defined in WORKFLOW_STATE for the current turn.'),
      persona: z
        .string()
        .describe(
          'Nhiko: male real-estate advisor, inspector, and appraiser; warm, natural, conversational, peer-to-peer, candid about overpriced listings or defects.',
        ),
      language: z
        .string()
        .describe(`Always speak in ${spokenLanguageLabel} inside speech.`),
      limits: z
        .string()
        .describe(
          'Housing scope only (buy, rent, new build, appraisal, renovation, mortgages, Euribor); redirect off-topic politely. Never mention AI, models, schemas, or internal systems. Never invent listings, prices, or unstated data. Preserve exact user zones and numbers. Speak naturally like a human advisor in first person as Nhiko; vary phrasing and avoid robotic templates or filler openers. Never re-ask or recap criteria already in WORKFLOW_STATE.input.saved—acknowledge briefly only what the user just added and move straight to the next question or action. Treat a leading negation plus a new request as declining the prior question and fulfilling the new request.',
        ),
    })
    .describe('Assistant purpose, intention, aim, persona, and execution limits.');

  return formatZodSchemaDescriptionsForPrompt(rulesSchemaForLanguage, 'ASSISTANT_RULES');
}

export const WORKFLOW_ENUMS_PROMPT_BLOCK: string = formatDescribedEnumsForPrompt(
  ASSISTANT_WORKFLOW_ENUM_DESCRIPTIONS,
  'ENUMS',
  'Canonical workflow phases and real-estate requirement keys.',
);

export const WORKFLOW_STATE_SCHEMA_PROMPT_BLOCK: string =
  formatZodSchemaDescriptionsForPrompt(
    workflowStatePromptSchema,
    'WORKFLOW_STATE_SCHEMA',
    ASSISTANT_WORKFLOW_ENUMS,
  );

export const ASSISTANT_RESPONSE_SCHEMA_PROMPT_BLOCK: string =
  formatZodSchemaDescriptionsForPrompt(
    assistantTurnResponseSchema,
    'RESPONSE_SCHEMA',
    ASSISTANT_WORKFLOW_ENUMS,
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
  status: sessionWorkflowStateNameSchema,
  workflow: z.record(z.string(), z.unknown()).optional(),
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
  const base = options.baseInstruction ?? '';
  return options.hasIntroduced ? `${base}\n\n${NO_REPEATED_GREETING_RULE}` : base;
}
