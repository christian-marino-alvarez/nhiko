import { z } from 'zod';

export const actionIntentDomainSchema = z.enum([
  'navigation',
  'page_interaction',
  'user_data',
  'report',
  'mixed',
]);

export const actionWorkflowStateSchema = z.enum(['analize', 'speak', 'navigate', 'interaction']);

export const actionIntentPayloadSchema = z.object({
  domain: actionIntentDomainSchema.optional(),
  workflowState: actionWorkflowStateSchema.optional(),
  assistantOffer: z.string().optional(),
  sessionId: z.string().nullable().optional(),
  navigationId: z.string().nullable().optional(),
  purpose: z.string(),
  context: z.string(),
  timestamp: z.number().optional(),
});

export const dispatchedActionSchema = z.object({
  callId: z.string(),
  sessionId: z.string().nullable().optional(),
  navigationId: z.string().nullable().optional(),
  domain: z.enum(['navigation', 'page_interaction', 'user_data']),
  name: z.string(),
  args: z.record(z.string(), z.unknown()),
});

export const sessionActionSchema = dispatchedActionSchema.extend({
  timestamp: z.number(),
});

export const actionExecutionResultSchema = z.object({
  operation: z.string(),
  domain: z.enum(['navigation', 'page_interaction', 'user_data', 'report']),
  requiresFeedback: z.boolean(),
  summaryText: z.string(),
  data: z.record(z.string(), z.unknown()).optional(),
  timestamp: z.number(),
});

export const actionsErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

export const actionsBodySchema = z.object({
  isExploring: z.boolean(),
  llmSessionReady: z.boolean(),
  llmCreateSessionId: z.number().int(),
  llmInferRequestId: z.number().int(),
  cancelLlmEventId: z.number().int(),
  activeTabId: z.number().int().optional(),
  workingTabId: z.number().int().optional(),
  activeWindowId: z.number().int().optional(),
  activeSessionId: z.string().nullable().optional(),
  activeNavigationId: z.string().nullable().optional(),
  currentUrl: z.string().optional(),
  currentTitle: z.string().optional(),
  currentStatus: z.enum(['idle', 'onsearch', 'onpage']),
  userRequirementsSummary: z.string(),
  activeIntent: actionIntentPayloadSchema.nullable(),
  queuedIntent: actionIntentPayloadSchema.nullable(),
  lastProcessedIntentSignature: z.string().optional(),
  allowNewTab: z.boolean(),
  pageCatalog: z.record(z.string(), z.unknown()).nullable(),
  navigationSession: z.record(z.string(), z.unknown()).nullable().optional(),
  domSession: z.record(z.string(), z.unknown()).nullable().optional(),
  lastIngestedCatalogUrl: z.string().optional(),
  pendingIngestPayload: z.record(z.string(), z.unknown()).nullable(),
  ingestListingsEventId: z.number().int(),
  pendingInferPrompt: z.string().optional(),
  pendingInferConstraint: z.record(z.string(), z.unknown()).optional(),
  pendingActions: z.array(dispatchedActionSchema),
  currentDispatchedAction: dispatchedActionSchema.nullable(),
  actionDispatchId: z.number().int(),
  preInferInspectPending: z.boolean(),
  domRefreshCallId: z.number().int(),
  pendingDomRefreshPayload: z.record(z.string(), z.unknown()).nullable(),
  pendingDomRequest: z
    .object({
      tabId: z.number().int().optional(),
      url: z.string().optional(),
      requestId: z.string().optional(),
      source: z.enum(['assistant-request', 'dom-action']),
    })
    .nullable(),
  summarizerRequestId: z.number().int(),
  pendingSummarizePayload: z.record(z.string(), z.unknown()).nullable(),
  pendingSummarizeCatalog: z.record(z.string(), z.unknown()).nullable(),
  pendingSummarizeSource: z.enum(['assistant-request', 'dom-action']).optional(),
  domChangedEventId: z.number().int(),
  pendingDomChangedPayload: z.record(z.string(), z.unknown()).nullable(),
  pendingActionResult: actionExecutionResultSchema.nullable(),
  actionResultEventId: z.number().int(),
  scanPhase: z.enum(['orient', 'focus', 'present']).default('orient'),
  visualCaptureRequestId: z.number().int(),
  pendingVisualCaptureRequest: z.record(z.string(), z.unknown()).nullable(),
  visualExtractRequestId: z.number().int(),
  pendingVisualInferPayload: z.record(z.string(), z.unknown()).nullable(),
  pendingVisualRequestId: z.string().nullable(),
  pendingVisualUrl: z.string().optional(),
  visualContextEventId: z.number().int(),
  pendingVisualContextPayload: z.record(z.string(), z.unknown()).nullable(),
  lastError: actionsErrorSchema.optional(),
  errorEventId: z.number().int(),
});

export interface ActionToolConstraintDescriptor {
  name: string;
  inputSchema: Record<string, unknown>;
}

export function buildActionsJsonSchema(
  tools: readonly ActionToolConstraintDescriptor[],
  options?: { maxItems?: number },
): Record<string, unknown> {
  const anyOfBranches = tools.map((tool) => {
    const requiredParams = (tool.inputSchema as { required?: unknown })?.required;
    const hasRequiredArgs = Array.isArray(requiredParams) && requiredParams.length > 0;
    return {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          enum: [tool.name],
        },
        args: tool.inputSchema,
      },
      required: hasRequiredArgs ? ['name', 'args'] : ['name'],
      additionalProperties: false,
    };
  });

  const actionsItemsSchema: Record<string, unknown> =
    anyOfBranches.length > 0
      ? { anyOf: anyOfBranches }
      : {
          type: 'object',
          properties: {
            name: { type: 'string' },
            args: {
              type: 'object',
              properties: {
                query: { type: 'string' },
              },
              additionalProperties: false,
            },
          },
          required: ['name', 'args'],
          additionalProperties: false,
        };

  return {
    type: 'object',
    properties: {
      actions: {
        type: 'array',
        maxItems: options?.maxItems ?? 3,
        items: actionsItemsSchema,
      },
    },
    required: ['actions'],
    additionalProperties: false,
  };
}

const USER_DATA_INTENT_REGEX =
  /\b(?:guarda(?:r|me)?|apunta(?:r|me)?|anota(?:r|me)?|registra(?:r)?|favorit[oa]s?|marcador(?:es)?|cita|citas|visita|visitas|agenda(?:r)?|requisit[oa]s?|presupuesto|tope|imprescindible|descarta(?:r|do)?|informe|comparativa|compara(?:r)?|resumen\s+de\s+(?:mis\s+)?pisos|qu[eé]\s+pisos\s+(?:tengo|hemos|llevamos|guardamos)|mis\s+pisos|mis\s+citas|mis\s+favoritos|tasaci[oó]n(?:es)?|tasador|hipoteca(?:s|rio)?|pr[eé]stamo(?:s)?|eur[ií]bor|macroeconom[ií]a|tendencias?|tipos?\s+de\s+inter[eé]s|reforma(?:s)?|fontaner[ií]a|el[eé]ctric[ao]|fachada|ite|ascensor|altura|planta|catastro|nota\s+simple|banco\s+de\s+espa[ñn]a|bce|ahe|tinsa|cype|ine|comunidades?\s+aut[oó]nomas?|fuentes?\s+de\s+datos)\b/i;

const PURE_USER_DATA_QUERY_REGEX =
  /\b(?:qu[eé]\s+(?:pisos|citas|visitas|requisitos|favoritos|p[aá]ginas|fuentes)|cu[aá]les?\s+son\s+(?:mis|las\s+fuentes)|haz(?:me)?\s+un\s+informe|dame\s+un\s+informe|comparativa\s+de\s+pisos|consultar?\s+(?:mis\s+)?(?:pisos|citas|requisitos|favoritos|tasaci[oó]n|hipoteca|eur[ií]bor|fuentes|reforma)|revisar?\s+(?:mis\s+)?(?:pisos|citas|favoritos)|c[oó]mo\s+(?:afecta|funciona|se\s+calcula)\s+(?:la\s+)?(?:tasaci[oó]n|hipoteca|eur[ií]bor)|cu[aá]nto\s+cuesta\s+(?:una\s+)?reforma|qu[eé]\s+(?:revisar|mirar)\s+en\s+(?:fontaner[ií]a|electricidad|fachada))\b/i;

export const USER_EXPLICIT_SAVE_REGEX =
  /\b(?:guarda(?:r|me|lo|la)?|apunta(?:r|me)?|anota(?:r|me)?|registra(?:r)?|favorit[oa]s?|marcador(?:es)?|descarta(?:r|do|la|lo)?|cita|citas|visita|visitas|agenda(?:r)?)\b/i;

const NAVIGATION_OR_DOM_INTENT_REGEX =
  /\b(?:navega(?:r)?|busca(?:r)?|abrir|abre|entrar|entra|portal|idealista|fotocasa|pisos\.com|habitaclia|yaencontre|google|web|enlace|link|clic|pulsa(?:r)?|filtra(?:r)?|rellena(?:r)?|escribe|selecciona(?:r)?|scroll|baja(?:r)?|sube|atrás|volver|recarga(?:r)?|pesta[ñn]a|ventana|ens[eé][ñn]ame|mu[eé]strame|dale|resum(?:ir|en)|sintetiz(?:ar)|calidades|planos|tipolog[ií]as|detalles|caracter[ií]sticas|m[aá]s\s+info|otra\s+pesta[ñn]a|pesta[ñn]as|cambia(?:r)?\s+a|compara(?:r)?|primer[ao]?|segund[ao]?|tercer[ao]?|s[ií]|vale|venga|esa|ese)\b/i;

export function classifyActionIntentDomains(intent: {
  domain?: string;
  purpose?: string;
  context?: string;
}): {
  includeNavigation: boolean;
  includePageInteraction: boolean;
  includeUserData: boolean;
  isPureUserDataOrReport: boolean;
} {
  const joined = `${intent.domain ?? ''} ${intent.purpose ?? ''} ${intent.context ?? ''}`;
  const mentionsUserData =
    intent.domain === 'user_data' ||
    intent.domain === 'report' ||
    intent.domain === 'mixed' ||
    USER_DATA_INTENT_REGEX.test(joined);
  const mentionsNavOrDom =
    intent.domain === 'navigation' ||
    intent.domain === 'page_interaction' ||
    intent.domain === 'mixed' ||
    NAVIGATION_OR_DOM_INTENT_REGEX.test(joined);
  const isPureQuery = PURE_USER_DATA_QUERY_REGEX.test(joined) && !NAVIGATION_OR_DOM_INTENT_REGEX.test(joined);

  const includeUserData = mentionsUserData || (!mentionsNavOrDom && Boolean(joined.trim()));
  const includeNavigation = !isPureQuery && (mentionsNavOrDom || !mentionsUserData);
  const includePageInteraction = includeNavigation;

  return {
    includeNavigation,
    includePageInteraction,
    includeUserData,
    isPureUserDataOrReport: isPureQuery || (mentionsUserData && !mentionsNavOrDom),
  };
}
