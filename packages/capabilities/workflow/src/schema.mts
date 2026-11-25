import { z } from 'zod';
import { DEFAULT_NAVIGATION_TOOLS } from '@nhiko/uca-navigation/constants';
import { DEFAULT_USER_DATA_TOOLS } from '@nhiko/uca-user-data/constants';
import {
  DEFAULT_WORKFLOW_LANGUAGE,
  ONBOARDING_MINIMUM_REQUIREMENTS,
  WORKFLOW_STATE_CONTRACTS,
  WORKFLOW_STATE_NAMES,
  WORKFLOW_TOOL_NAMES,
} from './constants.mjs';

export const workflowStateNameSchema = z
  .enum(WORKFLOW_STATE_NAMES)
  .describe('Canonical workflow state from ENUMS.WorkflowState.');

export const workflowToolNameSchema = z
  .enum(WORKFLOW_TOOL_NAMES)
  .describe('Canonical tool name from ENUMS.ToolName.');

export const workflowUpdateSourceSchema = z.enum(['llm', 'system']);

export const workflowGatesSchema = z.object({
  success: z
    .array(z.string())
    .describe('Conditions required to satisfy the current phase objective and allow transitioning.'),
  fail: z
    .array(z.string())
    .describe('Fallback guidance when any success condition is not yet satisfied.'),
});

export const workflowStatePromptSchema = z
  .object({
    current: workflowStateNameSchema.describe('Active workflow phase.'),
    objective: z.string().min(1).describe('Single goal to fulfill in the active phase.'),
    mandatorySteps: z
      .array(z.string())
      .describe('Ordered conversational steps referencing ENUMS and stateUpdate.nextState.'),
    gates: workflowGatesSchema.optional().describe('Success and fail rules governing stateUpdate.nextState.'),
    allowedTransitions: z
      .array(workflowStateNameSchema)
      .describe('Permitted target states when gates.success is satisfied; otherwise keep nextState equal to current.'),
    input: z
      .record(z.string(), z.unknown())
      .optional()
      .describe('Context inherited from prior steps or storage (may include saved, missing, readyToSearch, or activePageTitle).'),
  })
  .describe('[WORKFLOW_STATE] runtime phase contract controlled by Assistant and validated deterministically by Workflow.');

export const workflowToolDescriptorSchema = z.object({
  name: z.string().min(1),
  targetEvent: z.string().min(1),
  description: z.string().min(1),
  inputSchema: z.record(z.string(), z.unknown()),
});

export const workflowStateUpdateSchema = z.object({
  nextState: workflowStateNameSchema
    .optional()
    .describe('Target state proposed by Assistant or system from WORKFLOW_STATE.allowedTransitions or current.'),
  transitionTo: workflowStateNameSchema
    .optional()
    .describe('Optional system alias for explicit target state.'),
  tools: z
    .array(z.string())
    .optional()
    .describe('Exact keys from WORKFLOW_STATE.tools requested for execution in this turn.'),
  output: z
    .record(z.string(), z.unknown())
    .optional()
    .describe('Internal system metadata produced or updated in the current phase.'),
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
  blockedReason: z.string().nullable().optional(),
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

export function evaluateOnboardingMinimumRequirements(savedRequirements: unknown): {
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

  for (const requirement of ONBOARDING_MINIMUM_REQUIREMENTS) {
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

export function canStartNavigatingFromOnboarding(
  savedRequirements: unknown,
  priorGateBlocked: boolean = false,
): {
  allowed: boolean;
  complete: boolean;
  missing: string[];
  metKeys: string[];
} {
  const check = evaluateOnboardingMinimumRequirements(savedRequirements);
  const hasZone = !check.missing.includes('zone');
  const allowExplicitSearch =
    hasZone &&
    (check.missing.length <= 1 || (check.missing.length <= 2 && priorGateBlocked));

  return {
    allowed: check.complete || allowExplicitSearch,
    complete: check.complete,
    missing: check.missing,
    metKeys: check.metKeys,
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
  const bindings = WORKFLOW_STATE_CONTRACTS[stateName].tools;
  const descriptors: Array<z.infer<typeof workflowToolDescriptorSchema>> = [];

  for (const binding of bindings) {
    const sourceCatalog =
      binding.domain === 'userData'
        ? (DEFAULT_USER_DATA_TOOLS[lang] ?? DEFAULT_USER_DATA_TOOLS.es ?? [])
        : binding.domain === 'navigation'
          ? (DEFAULT_NAVIGATION_TOOLS[lang] ?? DEFAULT_NAVIGATION_TOOLS.es ?? [])
          : [];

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
  const contract = WORKFLOW_STATE_CONTRACTS.onboarding;
  const safeInput = { ...input };
  return {
    current: 'onboarding',
    input: safeInput,
    objective: contract.objective,
    mandatorySteps: [...contract.mandatorySteps],
    gates: resolveWorkflowGatesForState('onboarding', safeInput),
    output: {},
    outputSpec: contract.outputSpec,
    transitionTo: [...contract.transitionTo],
    tools: resolveWorkflowToolsForState('onboarding', language),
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
  const updateSource = update.updateSource ?? 'llm';
  const requestedTarget = update.nextState ?? update.transitionTo ?? null;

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
    requestedTransition: requestedTarget,
    updateSource,
  };
}

export function resolveWorkflowTransitionTarget(
  state: z.infer<typeof workflowStateSchema>,
): z.infer<typeof workflowStateNameSchema> | null {
  const requested = state.requestedTransition ?? null;
  return requested && requested !== state.current ? requested : null;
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
    if (state.current === 'onboarding' && requestedTarget === 'navigate') {
      const check = canStartNavigatingFromOnboarding(
        state.input.requirements,
        Boolean(state.input.priorGateBlocked),
      );
      result = check.allowed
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
  const requestedTarget = resolveWorkflowTransitionTarget(state);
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
      : { ...preservedContext }
    : { ...state.input };
  const nextOutput = canTransition ? {} : { ...state.output };
  const nextGates = resolveWorkflowGatesForState(nextCurrent, nextInput);
  const nextTools = resolveWorkflowToolsForState(nextCurrent, language);
  const targetToolNames = new Set(nextTools.map((tool) => tool.name));
  const currentToolNames = new Set(state.tools.map((tool) => tool.name));
  const validatedRequestedTools = canTransition
    ? state.requestedTools.filter((toolName) => targetToolNames.has(toolName))
    : state.requestedTools.filter((toolName) => currentToolNames.has(toolName));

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
    blockedReason:
      requestedTarget && !validation.allowed
        ? (validation.reason ?? 'Transition gate not satisfied.')
        : null,
    updateSource: undefined,
  };
}

export interface FormatCompactWorkflowStateOptions {
  compactRepeat?: boolean;
  language?: string;
}

function formatSavedRequirementsForPrompt(
  raw: Record<string, unknown>,
  language?: string,
): string {
  const locale = normalizeLanguageKey(language) === 'en' ? 'en-US' : 'es-ES';
  const formatter = new Intl.NumberFormat(locale);
  const parts: string[] = [];

  if (typeof raw.operation === 'string' && raw.operation.trim().length > 0) {
    parts.push(`operation=${raw.operation.trim()}`);
  }
  if (typeof raw.buildingType === 'string' && raw.buildingType.trim().length > 0) {
    parts.push(`buildingType=${raw.buildingType.trim()}`);
  }
  if (Array.isArray(raw.propertyTypes) && raw.propertyTypes.length > 0) {
    parts.push(`propertyTypes=${raw.propertyTypes.join(',')}`);
  }
  if (Array.isArray(raw.zones) && raw.zones.length > 0) {
    parts.push(`zones=${raw.zones.join(',')}`);
  }
  if (typeof raw.minAreaM2 === 'number' && Number.isFinite(raw.minAreaM2) && raw.minAreaM2 > 0) {
    parts.push(`minAreaM2=${raw.minAreaM2}m2`);
  }
  if (typeof raw.minRooms === 'number' && Number.isFinite(raw.minRooms) && raw.minRooms > 0) {
    parts.push(`minRooms=${raw.minRooms}`);
  }
  if (typeof raw.minBathrooms === 'number' && Number.isFinite(raw.minBathrooms) && raw.minBathrooms > 0) {
    parts.push(`minBathrooms=${raw.minBathrooms}`);
  }
  if (typeof raw.minPrice === 'number' && Number.isFinite(raw.minPrice) && raw.minPrice > 0) {
    parts.push(`minPrice=${formatter.format(raw.minPrice)} EUR`);
  }
  if (typeof raw.maxPrice === 'number' && Number.isFinite(raw.maxPrice) && raw.maxPrice > 0) {
    parts.push(`maxPrice=${formatter.format(raw.maxPrice)} EUR`);
  }
  if (Array.isArray(raw.mustHave) && raw.mustHave.length > 0) {
    parts.push(`mustHave=${raw.mustHave.join(',')}`);
  }
  if (Array.isArray(raw.dealBreakers) && raw.dealBreakers.length > 0) {
    parts.push(`dealBreakers=${raw.dealBreakers.join(',')}`);
  }
  if (typeof raw.lifestyleNotes === 'string' && raw.lifestyleNotes.trim().length > 0) {
    parts.push(`notes=${raw.lifestyleNotes.trim()}`);
  }

  return parts.join(' | ');
}

export function formatCompactWorkflowStatePrompt(
  state: z.infer<typeof workflowStateSchema>,
  options?: FormatCompactWorkflowStateOptions,
): string {
  const promptInput: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(state.input)) {
    if (
      key !== 'requirements' &&
      key !== 'summary' &&
      key !== 'priorGateBlocked' &&
      key !== 'savedStorageAvailable' &&
      key !== 'savedStorageHint' &&
      key !== 'activeTabId' &&
      key !== 'activeWindowId' &&
      key !== 'activePageUrl' &&
      key !== 'activeQuery'
    ) {
      promptInput[key] = value;
    }
  }
  const activePageTitle =
    typeof state.output.activePageTitle === 'string' && state.output.activePageTitle.trim().length > 0
      ? state.output.activePageTitle.trim()
      : undefined;
  if (activePageTitle && !promptInput.activePageTitle) {
    promptInput.activePageTitle = activePageTitle;
  }

  const rawRequirements =
    state.input.requirements &&
    typeof state.input.requirements === 'object' &&
    !Array.isArray(state.input.requirements)
      ? (state.input.requirements as Record<string, unknown>)
      : null;
  const savedSummary = rawRequirements
    ? formatSavedRequirementsForPrompt(rawRequirements, options?.language)
    : '';
  if (savedSummary) {
    promptInput.saved = savedSummary;
  }

  const onboardingMinCheck =
    state.current === 'onboarding'
      ? canStartNavigatingFromOnboarding(
          state.input.requirements,
          Boolean(state.input.priorGateBlocked),
        )
      : null;
  if (onboardingMinCheck) {
    if (onboardingMinCheck.complete) {
      promptInput.missing = [];
      promptInput.readyToSearch = true;
    } else {
      promptInput.missing = onboardingMinCheck.missing;
    }
  }

  const hasInput = Object.keys(promptInput).length > 0;
  const allowedTransitions =
    state.current === 'onboarding' && onboardingMinCheck && !onboardingMinCheck.allowed
      ? []
      : state.transitionTo;
  const compactPayload = options?.compactRepeat
    ? {
        current: state.current,
        allowedTransitions,
        ...(hasInput ? { input: promptInput } : {}),
      }
    : {
        current: state.current,
        objective: state.objective,
        mandatorySteps: state.mandatorySteps,
        gates: state.gates,
        allowedTransitions,
        ...(hasInput ? { input: promptInput } : {}),
      };

  return `[WORKFLOW_STATE]: ${JSON.stringify(compactPayload)}`;
}

export function resolveAllWorkflowTools(
  language?: string,
): Array<z.infer<typeof workflowToolDescriptorSchema>> {
  const seen = new Set<string>();
  const allTools: Array<z.infer<typeof workflowToolDescriptorSchema>> = [];
  for (const stateName of WORKFLOW_STATE_NAMES) {
    for (const descriptor of resolveWorkflowToolsForState(stateName, language)) {
      if (!seen.has(descriptor.name)) {
        seen.add(descriptor.name);
        allTools.push(descriptor);
      }
    }
  }
  return allTools;
}

export function formatWorkflowToolsCatalogForPrompt(
  language?: string,
  title: string = 'TOOLS',
  enumRegistry?: Record<string, readonly string[]>,
): string {
  const allTools = resolveAllWorkflowTools(language);
  const catalog: Record<string, { description: string; args: unknown }> = {};
  for (const tool of allTools) {
    const rawSchema = (tool.inputSchema ?? {}) as Record<string, unknown>;
    const hasProps =
      rawSchema.properties &&
      typeof rawSchema.properties === 'object' &&
      Object.keys(rawSchema.properties as Record<string, unknown>).length > 0;
    catalog[tool.name] = {
      description: tool.description,
      args: hasProps ? formatJsonSchemaTemplateForPrompt(rawSchema, enumRegistry) : {},
    };
  }
  return `${title} (Catalog of all ToolName definitions and args; invoke ONLY keys listed in WORKFLOW_STATE.tools):\n${JSON.stringify(catalog, null, 2)}`;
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
