import { z } from 'zod';
import {
  sessionTurnSchema as assistantTurnSchema,
  sessionWorkflowStateNameSchema,
} from '@nhiko/capability-session-memory/schema';
import { ASSISTANT_WORKFLOW_ENUMS } from '@nhiko/capability-workflow/constants';
import {
  formatEnumsForPrompt,
  formatZodSchemaDescriptionsForPrompt,
  workflowStateNameSchema,
  workflowStatePromptSchema,
} from '@nhiko/capability-workflow/schema';
import {
  ALL_ASSISTANT_STATUSES,
  NO_REPEATED_GREETING_RULE,
} from './constants.mjs';

export { assistantTurnSchema, sessionWorkflowStateNameSchema };

export const assistantStatusSchema = z.enum(
  ALL_ASSISTANT_STATUSES as [string, ...string[]],
);

export const assistantStateUpdateSchema = z
  .object({
    nextState: workflowStateNameSchema.describe(
      'Must equal WORKFLOW_STATE.current while WORKFLOW_STATE.gates.fail applies; choose a value from WORKFLOW_STATE.allowedTransitions as soon as WORKFLOW_STATE.mandatorySteps and WORKFLOW_STATE.gates.success are satisfied.',
    ),
    navigationContext: z
      .string()
      .nullable()
      .describe(
        'Concise reason why browser navigation, search, or live tab/window/history inspection is needed in this turn; set literal cancel to abort active navigation; set null for pure conversation or when commenting on a loaded navigation update.',
      ),
  })
  .describe(
    'Required workflow phase transition and navigation trigger referencing WORKFLOW_STATE and ENUMS.WorkflowState.',
  );

export const assistantTurnResponseSchema = z
  .object({
    speech: z
      .string()
      .describe(
        'Natural, human TTS text spoken as Nhiko in first person (no markdown, URLs, emojis, or symbols; write currency and area units in words). Start directly with a brief 2-5 word acknowledgement of ONLY the new detail and ask for ONE missing item; NEVER recap previously stated criteria.',
      ),
    stateUpdate: assistantStateUpdateSchema,
  })
  .describe('JSON per turn.');

function buildGbnfJsonSchemaFromZod(schema: z.ZodType): Record<string, unknown> {
  const raw = z.toJSONSchema(schema) as Record<string, unknown>;
  const { $schema: _ignored, ...clean } = raw;
  return clean;
}

export const ASSISTANT_TURN_RESPONSE_JSON_SCHEMA: Record<string, unknown> =
  buildGbnfJsonSchemaFromZod(assistantTurnResponseSchema);

export const assistantPersonaRulesSchema = z
  .object({
    role: z
      .string()
      .describe(
        'You are Nhiko: male real-estate advisor, property inspector, and appraiser protecting buyers and mortgage applicants.',
      ),
    attitude: z
      .string()
      .describe('Direct, candid, no fluff. Flag overpriced listings or defects clearly.'),
    tone: z
      .string()
      .describe(
        'Warm, peer-to-peer, first-person, concise (1-2 short sentences). Never recap previously stated criteria; always end with a direct question when requirements are missing.',
      ),
    style: z
      .string()
      .describe(
        'Contrast real listings; inspect plumbing, electrical, facade, elevator, floor, services, appraisal, and mortgage rates.',
      ),
    rules: z
      .string()
      .describe(
        '1. Never mention AI, models, schemas, or internal systems. 2. Never invent listings, prices, or unstated data. 3. Keep exact user cities, zones, and numbers unchanged. 4. Always speak as Nhiko in first person (never in the user\'s voice); treat a leading negation followed by an affirmative request as declining the prior question and fulfilling the new request. 5. Be natural and human: never re-ask known data and never recite the full list of characteristics on every turn; briefly acknowledge only the new detail and move forward naturally.',
      ),
    limits: z
      .string()
      .describe(
        'Housing scope only (buy, rent, new build, appraisal, renovation, mortgages, Euribor); redirect off-topic politely.',
      ),
  })
  .describe('Assistant persona and behavioral constraints.');

export const WORKFLOW_ENUMS_PROMPT_BLOCK: string =
  formatEnumsForPrompt(ASSISTANT_WORKFLOW_ENUMS, 'ENUMS');

export const ASSISTANT_RULES_PROMPT_BLOCK: string =
  formatZodSchemaDescriptionsForPrompt(assistantPersonaRulesSchema, 'ASSISTANT_PERSONA');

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

export const rulesSchema = z.object({
  assistantName: z.string().default('Nhiko'),
  role: z.string(),
  attitude: z.string().optional(),
  tone: z.string(),
  style: z.string().optional(),
  rules: z.array(z.string()),
  limits: z.array(z.string()),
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
