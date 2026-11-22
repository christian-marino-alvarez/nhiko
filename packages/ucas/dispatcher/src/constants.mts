export const SignalType = {
  NAVIGATE: 'dispatcher.navigate',
  INTERACT: 'dispatcher.interact',
  ANALYZE: 'dispatcher.analyze',
  STORE: 'dispatcher.store',
  DISPATCHED: 'dispatcher.dispatched',
  ERROR: 'dispatcher.error',
} as const;

export const DataType = {
  NAVIGATE_PAYLOAD: 'dispatcher:navigate-payload',
  INTERACT_PAYLOAD: 'dispatcher:interact-payload',
  ANALYZE_PAYLOAD: 'dispatcher:analyze-payload',
  STORE_PAYLOAD: 'dispatcher:store-payload',
  DISPATCHED_RESULT: 'dispatcher:dispatched-result',
  ERROR_RESULT: 'dispatcher:error-result',
} as const;

export const DISPATCHER_STORAGE_KEYS = {
  REQUIREMENTS: 'nhiko:user-data:requirements',
  USER_PROFILE: 'nhiko:user-data:profile',
} as const;

export const DISPATCHER_SYSTEM_INSTRUCTION =
  'You are the stateless technical tool dispatcher for Nhiko. You receive a direct domain command (navigate, interact, analyze, or store) and must return exactly ONE valid JSON decision {"tool", "args"}. STRICT RULE: NEVER invent, guess, or fabricate URLs, domains, paths, or portal names not explicitly present in the turn context; keep user search queries and text arguments in the active session language.';

export const DISPATCHER_PROMPT_CONTEXT_PREFIX = 'TURN CONTEXT:';

export const DISPATCHER_WEBMCP_TOOLS_PREFIX = 'AVAILABLE WEBMCP TOOLS:';

export const DISPATCHER_PROMPT_OUTPUT_RULE =
  'Return strictly valid JSON {"tool": "...", "args": {...}}.';

export const DISPATCHER_BUILTIN_STORAGE_TOOLS = {
  es: [
    {
      name: 'save_user_data',
      description:
        'Guardar datos de contacto o notas personales del usuario en almacenamiento local.',
      inputSchema: {
        type: 'object' as const,
        properties: {
          name: { type: 'string', description: 'Nombre del usuario' },
          phone: { type: 'string', description: 'Teléfono de contacto del usuario' },
          email: { type: 'string', description: 'Correo electrónico del usuario' },
          notes: { type: 'string', description: 'Notas o preferencias generales del usuario' },
        },
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
        consequentialHint: false,
      },
      targetEvent: 'user-data.call',
    },
  ],
  en: [
    {
      name: 'save_user_data',
      description:
        'Save user contact details or general personal notes into local storage.',
      inputSchema: {
        type: 'object' as const,
        properties: {
          name: { type: 'string', description: 'User name' },
          phone: { type: 'string', description: 'User contact phone' },
          email: { type: 'string', description: 'User email address' },
          notes: { type: 'string', description: 'General notes or personal preferences' },
        },
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
        consequentialHint: false,
      },
      targetEvent: 'user-data.call',
    },
  ],
};

export const DISPATCHER_INVALID_PORTAL_PLACEHOLDERS: readonly string[] = [
  'portal',
  'web',
  'site',
  'website',
  'internet',
  'buscador',
  'search',
  'google',
  'ninguno',
  'none',
  'cualquiera',
  'any',
];

export const DISPATCHER_DOMAIN_INSTRUCTIONS: Record<
  'navigate' | 'interact' | 'analyze' | 'store',
  string
> = {
  navigate:
    'Domain NAVIGATE: If TURN CONTEXT includes visibleLinks matching the portal or result requested by the user, choose "navigate" (or "open_tab" when user wants to compare options or open in another tab) using that EXACT full url from visibleLinks without truncating its path to homepage. Choose "search" ONLY when no literal HTTP URL or matching url in visibleLinks/context fits, combining requirements cleanly without filler words or generic portal placeholders like "portal". Choose "focus" or "close_tab" to switch or close an existing open tab.',
  interact:
    'Domain INTERACT: Choose one of click_element (click a visible link, button, or listing), fill_input (type into a visible field), select_option (pick an option), filter_page (apply property filters: ONLY pass minPrice when user explicitly requested a minimum > 0, NEVER duplicate maxPrice into minPrice as an equal pair, and keep operation aligned with requirements or "buy" for purchase budgets), scroll_page (scroll up/down), or inspect_page.',
  analyze:
    'Domain ANALYZE: Choose one of save_requirements (persist property search requirements), save_user_data (persist personal profile/contact/notes), get_requirements (read saved requirements), query_properties (query saved listings), query_advisor_knowledge (query appraisal, mortgage, or Euribor knowledge), or build_user_report.',
  store:
    'Domain STORE: Choose save_requirements to persist housing search criteria or save_user_data to persist user profile/contact/notes in Storage.',
};

export const DISPATCHER_TARGET_CALL_EVENT: Record<
  'navigate' | 'interact' | 'analyze' | 'store',
  string
> = {
  navigate: 'navigation.call',
  interact: 'page-interaction.call',
  analyze: 'user-data.call',
  store: 'user-data.call',
};

export const DISPATCHER_DEFAULT_FALLBACK_QUERY: Record<string, string> = {
  es: 'vivienda',
  en: 'housing',
  de: 'immobilie',
  fr: 'logement',
  ja: '住宅',
};
