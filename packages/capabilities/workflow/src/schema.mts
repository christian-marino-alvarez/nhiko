import { z } from 'zod';
import {
  DEFAULT_WORKFLOW_DISPATCH_INSTRUCTIONS,
  DEFAULT_WORKFLOW_STATES,
  WORKFLOW_ONPAGE_SEARCH_CHOICE_VALUES,
  WORKFLOW_STATE_NAMES,
  WORKFLOW_STATE_STATUSES,
} from './constants.mjs';

export const workflowStateNameDescriptionsSchema = z.object({
  analize: z
    .string()
    .describe(
      'Evaluar la petición, recoger o consultar requisitos y datos estructurados del usuario sin navegar ni interactuar con controles de página',
    ),
  speak: z
    .string()
    .describe(
      'Comunicar, explicar o responder al usuario con la información ya disponible en el contexto o página visible sin ejecutar herramientas',
    ),
  navigate: z
    .string()
    .describe(
      'Iniciar o refinar una búsqueda web, abrir un destino externo o gestionar pestañas del navegador usando los requisitos validados',
    ),
  interaction: z
    .string()
    .describe(
      'Interactuar con los elementos de la página activa actual o abrir y consultar el detalle de un resultado concreto ya visible en ella',
    ),
});

export const workflowStateNameSchema = z
  .enum(WORKFLOW_STATE_NAMES)
  .describe('Nombre canónico de estado del workflow: analize | speak | navigate | interaction');

export const workflowStateStatusSchema = z
  .enum(WORKFLOW_STATE_STATUSES)
  .describe('Estado de validación de requirements y cumplimiento de goal: pending | ready | done | blocked');

export const workflowStateSchema = z
  .object({
    name: workflowStateNameSchema.describe(
      'Nombre del estado actual dentro de stateName (analize | speak | navigate | interaction)',
    ),
    status: workflowStateStatusSchema,
    transition: workflowStateNameSchema
      .nullable()
      .describe(
        'stateName destino diferente de name para el siguiente paso tras validar requirements y respetar limits; null si permanece en name',
      ),
    goal: z.string().describe('Objetivo operativo concreto que debe cumplirse en este estado'),
    requirements: z
      .array(z.string())
      .describe('Condiciones obligatorias que deben estar cubiertas para dar el estado por ready o done'),
    limits: z
      .array(z.string())
      .describe('Restricciones estrictas que prohíben acciones fuera del alcance de este estado'),
    tools: z
      .array(z.string())
      .describe('Herramientas autorizadas para este estado (vacío en speak)'),
  })
  .refine((val) => val.transition === null || val.transition !== val.name, {
    message: 'transition debe ser distinto de name o null',
  })
  .describe('Definición de un estado del workflow con validación de requirements, limits y transition');

export const workflowStateTurnSchema = z
  .object({
    name: workflowStateNameSchema.describe(
      'Nombre del estado actual dentro de stateName (analize | speak | navigate | interaction)',
    ),
    status: workflowStateStatusSchema,
    transitionAvailable: z
      .boolean()
      .describe(
        'true únicamente si se cumplen requirements y procede avanzar ahora a otro stateName distinto en transition; false si permaneces en name',
      ),
    transition: workflowStateNameSchema
      .nullable()
      .describe(
        'stateName destino diferente de name cuando transitionAvailable es true; null si transitionAvailable es false',
      ),
  })
  .refine(
    (val) =>
      val.transitionAvailable
        ? val.transition !== null && val.transition !== val.name
        : val.transition === null,
    {
      message:
        'Si transitionAvailable es true, transition debe ser distinto de name; si es false, debe ser null',
    },
  )
  .describe(
    'Decisión de estado del turno actual tras evaluar requirements y limits en [MAQUINA DE ESTADOS]',
  );

export const workflowStateMachineSchema = z.object({
  current: workflowStateNameSchema,
  states: z.object({
    analize: workflowStateSchema,
    speak: workflowStateSchema,
    navigate: workflowStateSchema,
    interaction: workflowStateSchema,
  }),
});

export const workflowConfigurePayloadSchema = z.object({
  machine: workflowStateMachineSchema,
});

export const workflowToolOutcomeSchema = z.object({
  domain: z.enum(['navigate', 'interact', 'analyze']),
  tool: z.string(),
  success: z.boolean(),
  isWriteOnly: z.boolean().optional(),
});

export const workflowIncomingStateHintSchema = z.object({
  name: z.string().optional(),
  status: z.string().optional(),
  transitionAvailable: z.boolean().optional(),
  transition: z.string().nullable().optional(),
});

export const workflowTransitionPayloadSchema = z.object({
  activeName: workflowStateNameSchema.optional(),
  nextState: workflowStateNameSchema.optional(),
  status: workflowStateStatusSchema.optional(),
  transition: workflowStateNameSchema.nullable().optional(),
  navigationStatus: z.enum(['idle', 'onsearch', 'onpage']).optional(),
  incomingState: workflowIncomingStateHintSchema.optional(),
  fallbackWorkflowState: workflowStateNameSchema.optional(),
  originState: workflowStateNameSchema.nullable().optional(),
  userText: z.string().optional(),
  currentUrl: z.string().optional(),
  hasAssistantOffer: z.boolean().optional(),
  needsFreshSearch: z.boolean().optional(),
  pendingOnpageSearchDecision: z.boolean().optional(),
  onpageSearchChoice: z.enum(WORKFLOW_ONPAGE_SEARCH_CHOICE_VALUES).nullable().optional(),
  toolOutcome: workflowToolOutcomeSchema.optional(),
});

export const workflowSyncNavigationPayloadSchema = z.object({
  url: z.string().optional(),
  markNavigateDone: z.boolean().optional(),
  isSearchEngine: z.boolean().optional(),
});

export const workflowPrepareTurnPayloadSchema = z.object({
  sessionId: z.string(),
  userText: z.string(),
  goal: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  navigationStatus: z.enum(['idle', 'onsearch', 'onpage']),
  currentUrl: z.string().optional(),
  hasAssistantOffer: z.boolean().optional(),
  needsFreshSearch: z.boolean().optional(),
  pendingOnpageSearchDecision: z.boolean().optional(),
  onpageSearchChoice: z.enum(WORKFLOW_ONPAGE_SEARCH_CHOICE_VALUES).nullable().optional(),
  timestamp: z.number(),
  tabsSummary: z.string().optional(),
  activePageSummary: z.string().optional(),
  statusOverride: workflowStateNameSchema.optional(),
});

export const workflowTurnReadyResultSchema = z.object({
  prompt: z.string(),
  userText: z.string(),
  machine: workflowStateMachineSchema,
  plannedState: workflowStateNameSchema.optional(),
  isActionTurn: z.boolean().optional(),
});

export const workflowErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

export const workflowBodySchema = z.object({
  machine: workflowStateMachineSchema,
  lastNavigationStatus: z.enum(['idle', 'onsearch', 'onpage']).optional(),
  stateEventId: z.number().int(),
  transitionEventId: z.number().int(),
  turnEventId: z.number().int(),
  pendingTurnPrompt: z.string().optional(),
  pendingTurnUserText: z.string().optional(),
  pendingTurnPlannedState: workflowStateNameSchema.optional(),
  pendingTurnIsAction: z.boolean().optional(),
  errorEventId: z.number().int(),
  lastError: workflowErrorSchema.optional(),
});

/**
 * Formatea la definición del schema de máquina de estados para inyectarla en el SystemPrompt
 * leyendo exclusivamente los `.describe()` de Zod sin duplicar descripciones.
 */
export function formatWorkflowSchemaForSystemPrompt(
  states?: z.infer<typeof workflowStateMachineSchema>['states'],
): string {
  const nameShapes = workflowStateNameDescriptionsSchema.shape;
  const stateShapes = workflowStateSchema.shape;
  const stateNamesList = (Object.keys(nameShapes) as Array<keyof typeof nameShapes>)
    .map((key) => `  - ${key}: ${nameShapes[key].description ?? ''}`)
    .join('\n');
  const fieldsList = (Object.keys(stateShapes) as Array<keyof typeof stateShapes>)
    .filter((key) => key !== 'tools')
    .map((key) => `  - ${key}: ${stateShapes[key].description ?? ''}`)
    .join('\n');

  const lines = [
    '[ESTRUCTURA DEL WORKFLOW]:',
    '- Estados válidos:',
    stateNamesList,
    '- Campos de "state":',
    fieldsList,
  ];

  if (states) {
    const stateDefs = (Object.keys(states) as Array<z.infer<typeof workflowStateNameSchema>>).map(
      (key) => `  - ${states[key].name}: ${states[key].goal}`,
    );
    lines.push('- Objetivo por estado:', ...stateDefs);
  }

  return lines.join('\n');
}

/**
 * Serializa el bloque compacto `[MAQUINA DE ESTADOS]` para inyectar en el contexto de cada turno.
 */
export function formatCompactWorkflowState(
  machine: z.infer<typeof workflowStateMachineSchema>,
  omitDetails: boolean = false,
): Record<string, unknown> {
  const activeDef = machine.states[machine.current];
  return {
    current: machine.current,
    canTransition: WORKFLOW_STATE_NAMES.filter((s) => s !== machine.current),
    ...(omitDetails
      ? {}
      : {
          active: {
            goal: activeDef.goal,
            limits: activeDef.limits,
          },
        }),
  };
}

export interface WorkflowToolAnnotations {
  title?: string;
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  idempotentHint?: boolean;
  openWorldHint?: boolean;
}

export interface WorkflowToolSourceEntry {
  targetEvent: string;
  tools: ReadonlyArray<{
    readonly name: string;
    readonly description: string;
    readonly inputSchema: Readonly<Record<string, unknown>>;
    readonly annotations?: WorkflowToolAnnotations;
  }>;
}

export interface WorkflowResolvedToolDescriptor {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, Record<string, unknown>>;
    required?: string[];
  };
  annotations?: WorkflowToolAnnotations;
  targetEvent: string;
}

export function resolveAuthorizedWorkflowTools(
  stateName: z.infer<typeof workflowStateNameSchema>,
  sources: readonly WorkflowToolSourceEntry[],
  machine?: z.infer<typeof workflowStateMachineSchema>,
): WorkflowResolvedToolDescriptor[] {
  const activeStates = machine?.states ?? DEFAULT_WORKFLOW_STATES;
  const allowedToolNames =
    activeStates[stateName]?.tools ?? DEFAULT_WORKFLOW_STATES[stateName]?.tools ?? [];
  const registry = new Map<string, WorkflowResolvedToolDescriptor>();

  for (const source of sources) {
    for (const tool of source.tools) {
      if (!registry.has(tool.name)) {
        const rawProperties =
          tool.inputSchema.properties && typeof tool.inputSchema.properties === 'object'
            ? (tool.inputSchema.properties as Record<string, unknown>)
            : {};
        const mutableProperties: Record<string, Record<string, unknown>> = {};
        for (const [propKey, propSchema] of Object.entries(rawProperties)) {
          if (propSchema && typeof propSchema === 'object') {
            mutableProperties[propKey] = {
              ...(propSchema as Record<string, unknown>),
            };
          }
        }
        const rawRequired = tool.inputSchema.required;
        registry.set(tool.name, {
          name: tool.name,
          description: tool.description,
          inputSchema: {
            type: 'object',
            properties: mutableProperties,
            ...(Array.isArray(rawRequired)
              ? {
                  required: rawRequired.filter(
                    (item): item is string => typeof item === 'string',
                  ),
                }
              : {}),
          },
          ...(tool.annotations ? { annotations: { ...tool.annotations } } : {}),
          targetEvent: source.targetEvent,
        });
      }
    }
  }

  const resolved: WorkflowResolvedToolDescriptor[] = [];
  const seen = new Set<string>();
  for (const toolName of allowedToolNames) {
    const descriptor = registry.get(toolName);
    if (descriptor && !seen.has(toolName)) {
      seen.add(toolName);
      resolved.push(descriptor);
    }
  }

  return resolved;
}

export interface BuildWorkflowDispatchBundleParams {
  stateName: z.infer<typeof workflowStateNameSchema>;
  dispatchSignal: string;
  language: string;
  userText: string;
  assistantOffer?: string;
  sessionGoal?: string;
  intentContext?: string;
  requirements?: Record<string, unknown>;
  navigationStatus: 'idle' | 'onsearch' | 'onpage';
  needsFreshSearch: boolean;
  onpageChoice?: 'new_tab' | 'replace' | 'filter' | null;
  navUrl?: string;
  openTabs?: Array<{ id?: number; title?: string; url?: string }>;
  links?: ReadonlyArray<string>;
  domTitle?: string;
  domUrl?: string;
  clickable?: ReadonlyArray<unknown>;
  fillable?: ReadonlyArray<unknown>;
  filters?: ReadonlyArray<unknown>;
  tools: WorkflowResolvedToolDescriptor[];
}

export interface WorkflowDispatchBundleResult {
  dispatch: {
    signal: string;
    payload: Record<string, unknown>;
  };
  turnContext: {
    userText?: string;
    goal?: string;
    context?: string;
    requirements?: Record<string, unknown>;
    navigationStatus?: string;
    needsFreshSearch?: boolean;
  };
}

export function buildWorkflowDispatchBundle(
  params: BuildWorkflowDispatchBundleParams,
): WorkflowDispatchBundleResult | null {
  let bundle: WorkflowDispatchBundleResult | null = null;
  const {
    stateName,
    dispatchSignal,
    language,
    userText,
    assistantOffer,
    sessionGoal,
    intentContext,
    requirements,
    navigationStatus,
    needsFreshSearch,
    onpageChoice,
    navUrl,
    openTabs,
    links,
    domTitle,
    clickable,
    fillable,
    filters,
    tools,
  } = params;

  const trimmedUser = userText.trim();
  const isShortAffirmation =
    Boolean(assistantOffer) &&
    trimmedUser.split(/\s+/).length <= 3 &&
    /^(s[ií]|vale|ok|perfecto|adelante|dale|hazlo|venga|claro|bueno)\b/i.test(trimmedUser);
  const goal = isShortAffirmation
    ? (assistantOffer ?? userText)
    : sessionGoal?.trim() || userText;
  const instruction = DEFAULT_WORKFLOW_DISPATCH_INSTRUCTIONS[stateName] ?? '';

  if (stateName !== 'speak' && tools.length > 0) {
    const cleanOpenTabs = openTabs?.map((t) => ({
      ...(typeof t.id === 'number' ? { id: t.id } : {}),
      ...(t.title ? { title: t.title } : {}),
    }));
    const contextSnapshot: Record<string, unknown> = {
      ...(intentContext ? { intentContext } : {}),
      ...(requirements && Object.keys(requirements).length > 0 ? { requirements } : {}),
      ...(stateName === 'navigate'
        ? {
            navigationStatus,
            ...(needsFreshSearch ? { needsFreshSearch: true } : {}),
            ...(onpageChoice === 'new_tab' || onpageChoice === 'replace'
              ? { searchTabMode: onpageChoice }
              : {}),
            ...(cleanOpenTabs && cleanOpenTabs.length > 0 ? { openTabs: cleanOpenTabs } : {}),
          }
        : {}),
      ...(stateName === 'interaction'
        ? {
            navigationStatus,
            ...(domTitle ? { title: domTitle } : {}),
            ...(links?.length ? { links: links.slice(0, 12) } : {}),
            ...(clickable?.length ? { clickable: clickable.slice(0, 12) } : {}),
            ...(fillable?.length ? { fillable: fillable.slice(0, 8) } : {}),
            ...(filters?.length ? { filters: filters.slice(0, 8) } : {}),
          }
        : {}),
    };

    bundle = {
      dispatch: {
        signal: dispatchSignal,
        payload: {
          language,
          workflowState: stateName,
          ...(instruction ? { instruction } : {}),
          userText,
          goal,
          context: contextSnapshot,
          tools,
        },
      },
      turnContext: {
        userText,
        goal,
        ...(intentContext ? { context: intentContext } : {}),
        ...(requirements && Object.keys(requirements).length > 0 ? { requirements } : {}),
        navigationStatus,
        ...(needsFreshSearch ? { needsFreshSearch: true } : {}),
        ...(navUrl ? { currentUrl: navUrl } : {}),
      },
    };
  }

  return bundle;
}
