import { z } from 'zod';
import {
  sessionTurnSchema as assistantTurnSchema,
  sessionWorkflowStateNameSchema,
} from '@nhiko/capability-session-memory/schema';
import { WORKFLOW_ENUMS } from '@nhiko/capability-workflow/constants';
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

export const assistantTurnOutputDeltaSchema = z
  .string()
  .describe(
    'Plain-text literal user facts from this turn matching WORKFLOW_STATE.outputSpec (never action or intent labels); mandatory and non-empty whenever stateUpdate.tools is non-empty.',
  );

export const assistantStateUpdateSchema = z
  .object({
    transitionTo: workflowStateNameSchema.describe(
      'Must be WORKFLOW_STATE.current while WORKFLOW_STATE.input.missing exists or gates.fail applies; choose from WORKFLOW_STATE.transitionTo ONLY when WORKFLOW_STATE.mandatorySteps and WORKFLOW_STATE.gates.success are satisfied. Never choose any other ENUMS.WorkflowState.',
    ),
    tools: z
      .array(z.string())
      .describe(
        'Exact keys from WORKFLOW_STATE.tools to execute in this turn whenever the user provides ENUMS.MinimumRequirement or ENUMS.OptionalExtra or requests a tool action, or [] when no tool applies.',
      ),
    output: assistantTurnOutputDeltaSchema,
  })
  .describe(
    'Required partial WORKFLOW_STATE delta referencing WORKFLOW_STATE and ENUMS keys.',
  );

export const assistantTurnResponseSchema = z
  .object({
    speech: z
      .string()
      .describe(
        'Natural, human TTS text (no markdown/URLs/emojis; spell €, m²). Acknowledge ONLY the new detail briefly and ask only what is missing; NEVER repeat the full list of already known criteria on every turn (summarize briefly only once when asking final confirmation).',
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
        '1. Never mention AI, models, schemas, or internal systems. 2. Never invent listings, prices, or unstated data. 3. Keep exact user cities, zones, and numbers unchanged. 4. Be natural and human: never re-ask known data and never recite the full list of characteristics on every turn; briefly acknowledge only the new detail and summarize only once if confirming before browsing.',
      ),
    limits: z
      .string()
      .describe(
        'Housing scope only (buy, rent, new build, appraisal, renovation, mortgages, Euribor); redirect off-topic politely.',
      ),
  })
  .describe('Assistant persona and behavioral constraints.');

export const WORKFLOW_ENUMS_PROMPT_BLOCK: string =
  formatEnumsForPrompt(WORKFLOW_ENUMS, 'ENUMS');

export const ASSISTANT_RULES_PROMPT_BLOCK: string =
  formatZodSchemaDescriptionsForPrompt(assistantPersonaRulesSchema, 'ASSISTANT_PERSONA');

export const WORKFLOW_STATE_SCHEMA_PROMPT_BLOCK: string =
  formatZodSchemaDescriptionsForPrompt(
    workflowStatePromptSchema,
    'WORKFLOW_STATE_SCHEMA',
    WORKFLOW_ENUMS,
  );

export const ASSISTANT_RESPONSE_SCHEMA_PROMPT_BLOCK: string =
  formatZodSchemaDescriptionsForPrompt(
    assistantTurnResponseSchema,
    'RESPONSE_SCHEMA',
    WORKFLOW_ENUMS,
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
