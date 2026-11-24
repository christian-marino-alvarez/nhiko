import { z } from 'zod';
import { DEFAULT_NAVIGATION_TOOLS } from '@nhiko/uca-navigation/constants';
import { DEFAULT_PAGE_INTERACTION_TOOLS } from '@nhiko/uca-page-interaction/constants';
import { DEFAULT_USER_DATA_TOOLS } from '@nhiko/uca-user-data/constants';
import {
  DEFAULT_WORKFLOW_LANGUAGE,
  SPEECH_MINIMUM_REQUIREMENTS,
  WORKFLOW_STATE_CONTRACTS,
  WORKFLOW_STATE_NAMES,
  WORKFLOW_TOOL_BINDINGS_BY_STATE,
} from './constants.mjs';

export const workflowStateNameSchema = z
  .enum(WORKFLOW_STATE_NAMES)
  .describe('Canonical workflow state from ENUMS.WorkflowState.');

export const workflowUpdateSourceSchema = z.enum(['llm', 'system']);

export const workflowGatesSchema = z.object({
  success: z
    .array(z.string())
    .describe('Conditions required to pass this phase and transition to transitionTo.'),
  fail: z
    .array(z.string())
    .describe('Fallback actions when any success condition is not yet satisfied.'),
});

export const workflowStatePromptSchema = z
  .object({
    current: workflowStateNameSchema,
    input: z
      .record(z.string(), z.unknown())
      .describe('Data inherited from the previous phase or saved storage (may include missing items).'),
    objective: z.string().min(1).describe('Single goal to fulfill in current.'),
    mandatorySteps: z
      .array(z.string())
      .describe('Ordered mandatory steps referencing tools, ENUMS, and stateUpdate keys.'),
    gates: workflowGatesSchema.describe('Pass/fail gate rules controlling transitionTo.'),
    tools: z
      .record(z.string(), z.string())
      .describe('Authorized tool catalog for current as toolName: description (invoked via stateUpdate.tools).'),
    output: z
      .record(z.string(), z.unknown())
      .describe('Accumulated output of current; becomes input of transitionTo upon transition.'),
    outputSpec: z.string().min(1).describe('Contract for stateUpdate.output.'),
    transitionTo: z
      .array(workflowStateNameSchema)
      .describe('Allowed destination states once mandatorySteps and gates.success are satisfied.'),
  })
  .describe('[WORKFLOW_STATE] snapshot provided at turn start.');

export const workflowToolDescriptorSchema = z.object({
  name: z.string().min(1),
  targetEvent: z.string().min(1),
  description: z.string().min(1),
  inputSchema: z.record(z.string(), z.unknown()),
});

export const workflowStateUpdateSchema = z.object({
  transitionTo: workflowStateNameSchema
    .optional()
    .describe('Target state name from WORKFLOW_STATE.transitionTo when gates.success are satisfied.'),
  tools: z
    .array(z.string())
    .optional()
    .describe('Exact tool keys from WORKFLOW_STATE.tools to execute in this turn, or [] if none.'),
  output: z
    .record(z.string(), z.unknown())
    .optional()
    .describe('Key-value output data produced or updated in the current phase.'),
  updateSource: workflowUpdateSourceSchema.optional(),
});

export const workflowStateSchema = z.object({
  current: workflowStateNameSchema,
  input: z.record(z.string(), z.unknown()),
  objective: z.string().min(1),
  mandatorySteps: z.array(z.string()),
  gates: workflowGatesSchema,
  output: z.record(z.string(), z.unknown()),
  outputSpec: z.string().min(1),
  transitionTo: z.array(workflowStateNameSchema),
  tools: z.array(workflowToolDescriptorSchema),
  requestedTools: z.array(z.string()).default([]),
  requestedTransition: workflowStateNameSchema.nullable().default(null),
  updateSource: workflowUpdateSourceSchema.optional(),
});

export const workflowResetPayloadSchema = z
  .object({
    language: z.string().optional(),
    input: z.record(z.string(), z.unknown()).optional(),
  })
  .optional();

export const workflowErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

export const workflowBodySchema = z.object({
  state: workflowStateSchema,
  language: z.string(),
  stateEventId: z.number().int(),
  lastError: workflowErrorSchema.nullable(),
  errorEventId: z.number().int(),
});

function normalizeLanguageKey(language?: string): 'es' | 'en' {
  const base = (language ?? DEFAULT_WORKFLOW_LANGUAGE).split('-')[0]?.toLowerCase() ?? 'es';
  return base === 'en' ? 'en' : 'es';
}

function isRequirementValuePresent(value: unknown): boolean {
  let present = false;
  if (typeof value === 'string') {
    present = value.trim().length > 0;
  } else if (typeof value === 'number') {
    present = Number.isFinite(value) && value > 0;
  } else if (Array.isArray(value)) {
    present = value.some((item) => typeof item === 'string' && item.trim().length > 0);
  }
  return present;
}

export function evaluateSpeechMinimumRequirements(savedRequirements: unknown): {
  complete: boolean;
  missing: string[];
  metKeys: string[];
} {
  const record =
    savedRequirements && typeof savedRequirements === 'object' && !Array.isArray(savedRequirements)
      ? (savedRequirements as Record<string, unknown>)
      : {};
  const missing: string[] = [];
  const metKeys: string[] = [];

  for (const requirement of SPEECH_MINIMUM_REQUIREMENTS) {
    const satisfied = requirement.storageKeys.some((storageKey) =>
      isRequirementValuePresent(record[storageKey]),
    );
    if (satisfied) {
      metKeys.push(requirement.key);
    } else {
      missing.push(requirement.label);
    }
  }

  return {
    complete: missing.length === 0,
    missing,
    metKeys,
  };
}

export function resolveWorkflowGatesForState(
  stateName: z.infer<typeof workflowStateNameSchema>,
  _input: Record<string, unknown> = {},
): z.infer<typeof workflowGatesSchema> {
  const contract = WORKFLOW_STATE_CONTRACTS[stateName];
  return {
    success: [...contract.gates.success],
    fail: [...contract.gates.fail],
  };
}

export function resolveWorkflowToolsForState(
  stateName: z.infer<typeof workflowStateNameSchema>,
  language?: string,
): Array<z.infer<typeof workflowToolDescriptorSchema>> {
  const lang = normalizeLanguageKey(language);
  const bindings = WORKFLOW_TOOL_BINDINGS_BY_STATE[stateName];
  const descriptors: Array<z.infer<typeof workflowToolDescriptorSchema>> = [];

  for (const binding of bindings) {
    const sourceCatalog =
      binding.domain === 'userData'
        ? (DEFAULT_USER_DATA_TOOLS[lang] ?? DEFAULT_USER_DATA_TOOLS.es ?? [])
        : binding.domain === 'navigation'
          ? (DEFAULT_NAVIGATION_TOOLS[lang] ?? DEFAULT_NAVIGATION_TOOLS.es ?? [])
          : (DEFAULT_PAGE_INTERACTION_TOOLS[lang] ?? DEFAULT_PAGE_INTERACTION_TOOLS.es ?? []);

    const allowedNames = new Set<string>(binding.names);
    for (const rawTool of sourceCatalog) {
      if (allowedNames.has(rawTool.name)) {
        descriptors.push({
          name: rawTool.name,
          targetEvent: binding.targetEvent,
          description: rawTool.description,
          inputSchema: { ...(rawTool.inputSchema as Record<string, unknown>) },
        });
      }
    }
  }

  return descriptors;
}

export function createInitialWorkflowState(
  input: Record<string, unknown> = {},
  language?: string,
): z.infer<typeof workflowStateSchema> {
  const contract = WORKFLOW_STATE_CONTRACTS.speech;
  const safeInput = { ...input };
  return {
    current: 'speech',
    input: safeInput,
    objective: contract.objective,
    mandatorySteps: [...contract.mandatorySteps],
    gates: resolveWorkflowGatesForState('speech', safeInput),
    output: {},
    outputSpec: contract.outputSpec,
    transitionTo: [...contract.transitionTo],
    tools: resolveWorkflowToolsForState('speech', language),
    requestedTools: [],
    requestedTransition: null,
  };
}

export function applyWorkflowStateUpdate(
  currentState: z.infer<typeof workflowStateSchema>,
  update: z.infer<typeof workflowStateUpdateSchema>,
): z.infer<typeof workflowStateSchema> {
  const mergedOutput = update.output
    ? { ...currentState.output, ...update.output }
    : { ...currentState.output };
  const requestedTools = (update.tools ?? [])
    .map((toolName) => toolName.trim())
    .filter((toolName) => toolName.length > 0);

  return {
    current: currentState.current,
    input: { ...currentState.input },
    objective: currentState.objective,
    mandatorySteps: [...currentState.mandatorySteps],
    gates: {
      success: [...currentState.gates.success],
      fail: [...currentState.gates.fail],
    },
    output: mergedOutput,
    outputSpec: currentState.outputSpec,
    transitionTo: [...currentState.transitionTo],
    tools: currentState.tools.map((tool) => ({ ...tool })),
    requestedTools,
    requestedTransition: update.transitionTo ?? null,
    updateSource: update.updateSource ?? 'llm',
  };
}

function hasActivePageContext(state: z.infer<typeof workflowStateSchema>): boolean {
  const outputTitle =
    typeof state.output.activePageTitle === 'string' ? state.output.activePageTitle.trim() : '';
  const inputTitle =
    typeof state.input.activePageTitle === 'string' ? state.input.activePageTitle.trim() : '';
  return outputTitle.length > 0 || inputTitle.length > 0;
}

export function validateWorkflowTransition(
  state: z.infer<typeof workflowStateSchema>,
  requestedTarget: z.infer<typeof workflowStateNameSchema> | null,
): { allowed: boolean; reason?: string } {
  const source = state.updateSource ?? 'llm';
  const currentContract = WORKFLOW_STATE_CONTRACTS[state.current];
  const allowedTargets = currentContract.transitionTo as readonly string[];
  let result: { allowed: boolean; reason?: string } = {
    allowed: false,
    reason: 'No valid transition target requested.',
  };

  if (requestedTarget && requestedTarget !== state.current && allowedTargets.includes(requestedTarget)) {
    if (state.current === 'speech' && requestedTarget === 'navigate') {
      const check = evaluateSpeechMinimumRequirements(state.input.requirements);
      result = check.complete
        ? { allowed: true }
        : { allowed: false, reason: `Missing MinimumRequirement items: ${check.missing.join(', ')}` };
    } else if (
      (state.current === 'navigate' &&
        (requestedTarget === 'interaction' || requestedTarget === 'analyze')) ||
      (state.current === 'interaction' && requestedTarget === 'analyze')
    ) {
      result = hasActivePageContext(state)
        ? { allowed: true }
        : { allowed: false, reason: 'No active loaded web page context available.' };
    } else if (state.current === 'analyze' && requestedTarget === 'results') {
      result =
        source === 'system'
          ? { allowed: true }
          : { allowed: false, reason: 'System extraction must complete before transitioning to results.' };
    } else {
      result = { allowed: true };
    }
  }

  return result;
}

export function transitionWorkflowState(
  state: z.infer<typeof workflowStateSchema>,
  language?: string,
): z.infer<typeof workflowStateSchema> {
  const requestedTarget = state.requestedTransition;
  const validation = validateWorkflowTransition(state, requestedTarget);
  const canTransition = validation.allowed && Boolean(requestedTarget);
  const nextCurrent = canTransition && requestedTarget ? requestedTarget : state.current;
  const nextContract = WORKFLOW_STATE_CONTRACTS[nextCurrent];
  const preservedContext: Record<string, unknown> = {
    ...(state.input.requirements !== undefined ? { requirements: state.input.requirements } : {}),
    ...(typeof state.input.activePageTitle === 'string' && state.input.activePageTitle.trim().length > 0
      ? { activePageTitle: state.input.activePageTitle }
      : {}),
  };
  const nextInput = canTransition
    ? Object.keys(state.output).length > 0
      ? { ...preservedContext, ...state.output }
      : { ...state.input }
    : { ...state.input };
  const nextOutput = canTransition ? {} : { ...state.output };
  const nextGates = resolveWorkflowGatesForState(nextCurrent, nextInput);
  const nextTools = resolveWorkflowToolsForState(nextCurrent, language);
  const allowedToolNames = new Set(state.tools.map((tool) => tool.name));
  const validatedRequestedTools = canTransition
    ? []
    : state.requestedTools.filter((toolName) => allowedToolNames.has(toolName));

  return {
    current: nextCurrent,
    input: nextInput,
    objective: nextContract.objective,
    mandatorySteps: [...nextContract.mandatorySteps],
    gates: nextGates,
    output: nextOutput,
    outputSpec: nextContract.outputSpec,
    transitionTo: [...nextContract.transitionTo],
    tools: nextTools,
    requestedTools: validatedRequestedTools,
    requestedTransition: null,
    updateSource: undefined,
  };
}

export function formatCompactWorkflowStatePrompt(
  state: z.infer<typeof workflowStateSchema>,
): string {
  const promptInput: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(state.input)) {
    if (key !== 'requirements') {
      promptInput[key] = value;
    }
  }
  const speechMinCheck =
    state.current === 'speech'
      ? evaluateSpeechMinimumRequirements(state.input.requirements)
      : null;
  if (speechMinCheck && !speechMinCheck.complete) {
    promptInput.missing = speechMinCheck.missing;
  }

  const hasInput = Object.keys(promptInput).length > 0;
  const hasOutput = Object.keys(state.output).length > 0;
  const toolsMap: Record<string, string> = {};
  for (const tool of state.tools) {
    toolsMap[tool.name] = tool.description;
  }

  const compactPayload = {
    current: state.current,
    ...(hasInput ? { input: promptInput } : {}),
    objective: state.objective,
    mandatorySteps: state.mandatorySteps,
    gates: state.gates,
    tools: toolsMap,
    ...(hasOutput ? { output: state.output } : {}),
    outputSpec: state.outputSpec,
    transitionTo: state.transitionTo,
  };

  return `[WORKFLOW_STATE]: ${JSON.stringify(compactPayload)}`;
}

function resolveEnumTypeName(
  enumValues: readonly string[],
  enumRegistry?: Record<string, readonly string[]>,
): string | null {
  let matchedName: string | null = null;
  if (enumRegistry && enumValues.length > 0) {
    for (const [enumName, registeredValues] of Object.entries(enumRegistry)) {
      if (
        registeredValues.length === enumValues.length &&
        registeredValues.every((value, index) => value === enumValues[index])
      ) {
        matchedName = enumName;
        break;
      }
    }
  }
  return matchedName;
}

export function formatEnumsForPrompt(
  enums: Record<string, readonly string[]>,
  title: string = 'ENUMS',
): string {
  const normalized: Record<string, string[]> = {};
  for (const [key, values] of Object.entries(enums)) {
    normalized[key] = [...values];
  }
  return `${title}:\n${JSON.stringify(normalized, null, 2)}`;
}

export function formatJsonSchemaTemplateForPrompt(
  node: Record<string, unknown>,
  enumRegistry?: Record<string, readonly string[]>,
): unknown {
  const description = typeof node.description === 'string' ? node.description.trim() : '';
  const enumValues = Array.isArray(node.enum)
    ? node.enum.filter((v): v is string => typeof v === 'string')
    : [];
  let result: unknown = description || String(node.type ?? 'any');

  if (node.properties && typeof node.properties === 'object') {
    const obj: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(node.properties as Record<string, unknown>)) {
      if (child && typeof child === 'object') {
        obj[key] = formatJsonSchemaTemplateForPrompt(
          child as Record<string, unknown>,
          enumRegistry,
        );
      }
    }
    result = obj;
  } else if (node.items && typeof node.items === 'object' && !Array.isArray(node.items)) {
    const itemsNode = node.items as Record<string, unknown>;
    if (itemsNode.properties && typeof itemsNode.properties === 'object') {
      result = [formatJsonSchemaTemplateForPrompt(itemsNode, enumRegistry)];
    } else {
      const itemEnum = Array.isArray(itemsNode.enum)
        ? itemsNode.enum.filter((v): v is string => typeof v === 'string')
        : [];
      const itemEnumRef = resolveEnumTypeName(itemEnum, enumRegistry);
      const itemHint = itemEnumRef
        ? itemEnumRef
        : itemEnum.length > 0
          ? itemEnum.join('|')
          : String(itemsNode.type ?? 'string');
      result = description ? `[${itemHint}] - ${description}` : `[${itemHint}]`;
    }
  } else if (enumValues.length > 0) {
    const enumRef = resolveEnumTypeName(enumValues, enumRegistry);
    const enumHint = enumRef ?? enumValues.join('|');
    result = description ? `${enumHint} - ${description}` : enumHint;
  }

  return result;
}

export function formatZodSchemaDescriptionsForPrompt(
  schema: z.ZodType,
  title: string,
  enumRegistry?: Record<string, readonly string[]>,
): string {
  const rawJsonSchema = z.toJSONSchema(schema) as Record<string, unknown>;
  const rootDescription =
    typeof rawJsonSchema.description === 'string' ? rawJsonSchema.description.trim() : '';
  const template = formatJsonSchemaTemplateForPrompt(rawJsonSchema, enumRegistry);
  const header = rootDescription ? `${title} (${rootDescription}):` : `${title}:`;
  return `${header}\n${JSON.stringify(template, null, 2)}`;
}
