import { z } from 'zod';

export const navigationHistoryEntrySchema = z.object({
  id: z.string().min(1),
  tabId: z.number().int(),
  windowId: z.number().int().optional(),
  url: z.string().min(1),
  title: z.string().optional(),
  timestamp: z.number(),
  transition: z.enum(['navigation', 'search', 'activation', 'restoration']).optional(),
});

export const navigationTabSummarySchema = z.object({
  tabId: z.number().int(),
  windowId: z.number().int(),
  url: z.string(),
  title: z.string().optional(),
  active: z.boolean(),
  status: z.string().optional(),
});

export const navigationSessionSchema = z.object({
  activeTabId: z.number().int().optional(),
  activeWindowId: z.number().int().optional(),
  currentUrl: z.string().optional(),
  currentTitle: z.string().optional(),
  status: z.enum(['loading', 'complete']).optional(),
  openTabsCount: z.number().int(),
  historyCount: z.number().int(),
  timestamp: z.number(),
});

export const navigationErrorSchema = z.object({
  operation: z.string().min(1),
  message: z.string(),
});

export const navigationOpenedSchema = z.object({
  tabId: z.number().int(),
  windowId: z.number().int().optional(),
  url: z.string().optional(),
});

export const navigationBodySchema = z.object({
  activeTabId: z.number().int().optional(),
  activeWindowId: z.number().int().optional(),
  currentUrl: z.string().optional(),
  currentTitle: z.string().optional(),
  status: z.enum(['loading', 'complete']).optional(),
  history: z.array(navigationHistoryEntrySchema),
  openTabs: z.array(navigationTabSummarySchema),
  lastRecordedEntry: navigationHistoryEntrySchema.optional(),
  lastSessionSnapshot: navigationSessionSchema.optional(),
  lastError: navigationErrorSchema.optional(),
  isExploring: z.boolean().optional(),
  windowLifecycleSyncAt: z.number().optional(),
  workingTabId: z.number().int().optional(),
  pendingCreatedUrl: z.string().optional(),
  lastOpenedTab: navigationOpenedSchema.optional(),
  pendingTabAction: z
    .object({
      mode: z.enum(['create', 'update']),
      tabId: z.number().int().optional(),
      url: z.string(),
      active: z.boolean(),
      sequenceId: z.number().int(),
    })
    .optional(),
  windowLifecycleSyncId: z.number().optional(),
  llmSessionReady: z.boolean().optional(),
  llmCreateSessionId: z.number().optional(),
  llmInferRequestId: z.number().optional(),
  pendingInferPrompt: z.string().optional(),
  pendingInferConstraint: z.record(z.string(), z.unknown()).optional(),
  cancelLlmEventId: z.number().optional(),
  activeIntent: z
    .object({
      proposito: z.string(),
      intencion: z.string(),
      context: z.string(),
      timestamp: z.number().optional(),
    })
    .nullable()
    .optional(),
  queuedIntent: z
    .object({
      proposito: z.string(),
      intencion: z.string(),
      context: z.string(),
      timestamp: z.number().optional(),
    })
    .nullable()
    .optional(),
  lastProcessedIntentSignature: z.string().optional(),
  pageCatalog: z.record(z.string(), z.unknown()).nullable().optional(),
  pendingActions: z
    .array(
      z.object({
        callId: z.string(),
        name: z.string(),
        args: z.record(z.string(), z.unknown()),
      }),
    )
    .optional(),
  actionDispatchId: z.number().optional(),
  awaitingPageFeedback: z.boolean().optional(),
  actionStartedUrl: z.string().optional(),
  requiresNavigationLoad: z.boolean().optional(),
  expectedNavigationKind: z.enum(['search', 'navigate', 'back', 'any']).optional(),
  expectedTargetHost: z.string().optional(),
  dispatchedActionCount: z.number().optional(),
  pageReadyEventId: z.number().optional(),
  pendingPageReadyPayload: z.record(z.string(), z.unknown()).nullable().optional(),
  lastFeedbackSignature: z.string().optional(),
  allowNewTab: z.boolean().optional(),
  needsDomRefresh: z.boolean().optional(),
  domRefreshCallId: z.number().optional(),
  pendingDomRefreshPayload: z.record(z.string(), z.unknown()).nullable().optional(),
});

export const navigationNavigateSchema = z.object({
  url: z.string().min(1),
  tabId: z.number().int().optional(),
  newTab: z.boolean().optional(),
});

export const navigationSearchSchema = z.object({
  query: z.string().min(1),
  engineUrl: z.string().url().optional(),
  newTab: z.boolean().optional(),
});

export const navigationBackSchema = z.object({
  tabId: z.number().int().optional(),
});

export const navigationForwardSchema = z.object({
  tabId: z.number().int().optional(),
});

export const navigationReloadSchema = z.object({
  tabId: z.number().int().optional(),
  bypassCache: z.boolean().optional(),
});

export const navigationOpenSchema = z.object({
  url: z.string().optional(),
  active: z.boolean().optional(),
});

export const navigationCloseSchema = z.object({
  tabId: z.number().int().optional(),
});

export const navigationFocusSchema = z.object({
  tabId: z.number().int().optional(),
  windowId: z.number().int().optional(),
  query: z.string().optional(),
  url: z.string().optional(),
});

export const navigationGetSessionSchema = z
  .object({
    timestamp: z.number().optional(),
  })
  .optional();

export const navigationGetHistorySchema = z
  .object({
    limit: z.number().int().positive().max(200).optional(),
  })
  .optional();

export const navigationClearHistorySchema = z
  .object({
    confirm: z.boolean().optional(),
  })
  .optional();

export const navigationNavigatedSchema = z.object({
  tabId: z.number().int().optional(),
  url: z.string(),
  newTab: z.boolean().optional(),
});

export const navigationLoadedSchema = z.object({
  tabId: z.number().int(),
  windowId: z.number().int().optional(),
  url: z.string().optional(),
  title: z.string().optional(),
});

export const navigationRecordedSchema = navigationHistoryEntrySchema;

export const navigationHistorySchema = z.object({
  history: z.array(navigationHistoryEntrySchema),
  total: z.number().int(),
});

export const navigationHistoryClearedSchema = z.object({
  cleared: z.boolean(),
  timestamp: z.number(),
});

export const navigationClosedSchema = z.object({
  tabId: z.number().int(),
  windowId: z.number().int().optional(),
});

export const navigationFocusedSchema = z.object({
  tabId: z.number().int(),
  windowId: z.number().int().optional(),
});

export const navigationReloadedSchema = z.object({
  tabId: z.number().int(),
});

export const navigationToolDefinitionSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  inputSchema: z.record(z.string(), z.unknown()),
  parameters: z.record(z.string(), z.string()),
  context: z.string().min(1),
  intention: z.string().min(1),
  proposito: z.string().min(1),
});

export const navigationIntentPayloadSchema = z.object({
  proposito: z.string(),
  intencion: z.string(),
  context: z.string(),
  timestamp: z.number().optional(),
});

export interface NavigationToolConstraintDescriptor {
  name: string;
  inputSchema: Record<string, unknown>;
}

/**
 * Construye el JSON Schema GBNF-compatible (`anyOf` discriminado sobre `{ name, args }`)
 * utilizado por `OffscreenNavigationUca` para traducir intenciones en acciones ejecutables.
 */
export function buildNavigationActionsJsonSchema(
  tools: readonly NavigationToolConstraintDescriptor[],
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
                url: { type: 'string' },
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

const EXPLICIT_NEW_TAB_REGEX =
  /\b(?:nueva\s+pesta[ñn]a|otra\s+pesta[ñn]a|otro\s+tab|otra\s+ventana|new\s+tab|separate\s+tab)\b/i;

/**
 * Detecta si la intención pide explícitamente abrir una pestaña o ventana adicional.
 */
export function isExplicitNewTabRequest(intent?: {
  proposito?: string;
  intencion?: string;
  context?: string;
} | null): boolean {
  const joined = `${intent?.proposito ?? ''} ${intent?.intencion ?? ''} ${intent?.context ?? ''}`.trim();
  return Boolean(joined) && EXPLICIT_NEW_TAB_REGEX.test(joined);
}

const CONVERSATIONAL_INTENT_REGEX =
  /^(?:comunicar|conversar|saludar|dar\s+bienvenida|bienvenida|despedir(?:se)?|agradecer|charlar|greet|welcome)$/i;

/**
 * Determina si un objeto intent emitido por el LLM conversacional corresponde a
 * charla/bienvenida sin acción operativa real en el navegador o DOM.
 */
export function isConversationalNonNavigationIntent(intent?: {
  intencion?: string;
} | null): boolean {
  const normalized = intent?.intencion?.trim().toLowerCase() ?? '';
  return !normalized || CONVERSATIONAL_INTENT_REGEX.test(normalized);
}
