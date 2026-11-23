import { z } from 'zod';
import {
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
    .map((key) => `  - ${key}: ${stateShapes[key].description ?? ''}`)
    .join('\n');

  const lines = [
    '[SCHEMA DE MÁQUINA DE ESTADOS DEL WORKFLOW]:',
    '- stateName (valores válidos):',
    stateNamesList,
    '- Campos obligatorios de cada estado:',
    fieldsList,
  ];

  if (states) {
    const stateDefs = (Object.keys(states) as Array<z.infer<typeof workflowStateNameSchema>>).map(
      (key) => {
        const def = states[key];
        return `  - ${def.name}: goal="${def.goal}" | requirements=${JSON.stringify(def.requirements)} | limits=${JSON.stringify(def.limits)}`;
      },
    );
    lines.push('[DEFINICIÓN DE ESTADOS DEL WORKFLOW]:', ...stateDefs);
  }

  return lines.join('\n');
}

/**
 * Serializa el bloque compacto `[MAQUINA DE ESTADOS]` para inyectar en el contexto de cada turno.
 */
export function formatCompactWorkflowState(
  machine: z.infer<typeof workflowStateMachineSchema>,
): Record<string, unknown> {
  const activeDef = machine.states[machine.current];
  return {
    current: machine.current,
    canTransition: WORKFLOW_STATE_NAMES.filter((s) => s !== machine.current),
    statuses: {
      analize: machine.states.analize.status,
      speak: machine.states.speak.status,
      navigate: machine.states.navigate.status,
      interaction: machine.states.interaction.status,
    },
    active: {
      goal: activeDef.goal,
      requirements: activeDef.requirements,
      limits: activeDef.limits,
    },
  };
}
