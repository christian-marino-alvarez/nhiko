export const __ID__ = 'workflow';

export const AIM =
  'Pure gated workflow state machine (WorkflowState -> WorkflowState) across onboarding, navigate, interaction, analyze, and results controlled by Assistant with state-scoped WebMCP tools';

export const SignalType = {
  CONFIGURE: 'workflow.configure',
  TRANSITION: 'workflow.transition',
  RESET: 'workflow.reset',
  STATE: 'workflow.state',
  ERROR: 'workflow.error',
} as const;

export const DataType = {
  BODY: 'workflow.body',
  STATE: 'workflow.state',
  RESET_PAYLOAD: 'workflow.reset.payload',
  ERROR_RESULT: 'workflow.error.result',
} as const;

export const WORKFLOW_STATE_NAMES = [
  'onboarding',
  'navigate',
  'interaction',
  'analyze',
  'results',
] as const;

export const DEFAULT_WORKFLOW_LANGUAGE = 'es';

export const WORKFLOW_TARGET_EVENTS = {
  USER_DATA: 'user-data.call',
  NAVIGATION: 'navigation.call',
  PAGE_INTERACTION: 'page-interaction.call',
} as const;

export const ONBOARDING_MINIMUM_REQUIREMENTS = [
  {
    key: 'operation_type',
    label: 'operation_type',
    storageKeys: ['operation', 'buildingType'],
  },
  {
    key: 'min_square_meters',
    label: 'min_square_meters',
    storageKeys: ['minAreaM2'],
  },
  {
    key: 'min_rooms',
    label: 'min_rooms',
    storageKeys: ['minRooms'],
  },
  {
    key: 'max_price',
    label: 'max_price',
    storageKeys: ['maxPrice'],
  },
  {
    key: 'zone',
    label: 'zone',
    storageKeys: ['zones'],
  },
] as const;

export const ONBOARDING_OPTIONAL_EXTRAS = [
  'terrace',
  'garage',
  'orientation',
  'local_services',
] as const;

export const WORKFLOW_TOOL_NAMES = [
  'save_requirements',
  'get_requirements',
  'get_tabs',
  'get_active_tab',
  'get_windows',
  'get_current_window',
  'get_navigation_history',
  'search',
  'navigate',
  'open_tab',
  'close_tab',
  'focus_tab',
  'back',
  'forward',
  'reload',
  'duplicate_tab',
  'group_tabs',
  'open_window',
  'focus_window',
  'close_window',
  'click_element',
  'fill_input',
  'select_option',
  'filter_page',
  'scroll_page',
  'inspect_page',
  'query_properties',
  'query_advisor_knowledge',
  'query_appointments',
  'query_favorite_pages',
  'build_user_report',
  'save_property',
  'save_appointment',
  'save_favorite_page',
  'save_user_data',
] as const;

export const WORKFLOW_ENUMS = {
  WorkflowState: WORKFLOW_STATE_NAMES,
  ToolName: WORKFLOW_TOOL_NAMES,
  MinimumRequirement: [
    'operation_type',
    'min_square_meters',
    'min_rooms',
    'max_price',
    'zone',
  ],
  OptionalExtra: ONBOARDING_OPTIONAL_EXTRAS,
} as const;

export const ASSISTANT_WORKFLOW_ENUMS = {
  WorkflowState: WORKFLOW_STATE_NAMES,
  MinimumRequirement: [
    'operation_type',
    'min_square_meters',
    'min_rooms',
    'max_price',
    'zone',
  ],
  OptionalExtra: ONBOARDING_OPTIONAL_EXTRAS,
} as const;

export const ASSISTANT_WORKFLOW_ENUM_DESCRIPTIONS = {
  WorkflowState: {
    onboarding:
      'Collect missing MinimumRequirement values conversationally before starting web search.',
    navigate:
      'Guide live web search, browsing, tab/window actions, or criteria adjustments via navigationAim.',
    interaction: 'Assist the user with actions on the active loaded web page.',
    analyze: 'Wait while system extracts and compares page and stored property evidence.',
    results: 'Present analysis findings concisely and handle follow-up saving or next direction.',
  },
  MinimumRequirement: {
    operation_type: 'Transaction or building type (buy, rent, new build, resale, or investment).',
    min_square_meters: 'Minimum usable floor area in square meters.',
    min_rooms: 'Minimum number of bedrooms.',
    max_price: 'Maximum budget in euros.',
    zone: 'Target city, district, neighborhood, or area.',
  },
  OptionalExtra: {
    terrace: 'Terrace or balcony preference.',
    garage: 'Parking space or garage preference.',
    orientation: 'Sun orientation preference.',
    local_services: 'Nearby services (transport, schools, shops, health).',
  },
} as const;

export const WORKFLOW_STATE_CONTRACTS = {
  onboarding: {
    objective: 'Collect missing MinimumRequirement criteria before starting web search.',
    transitionRule:
      'Move nextState to navigate and set a self-contained navigationAim (including all criteria from input.saved and this turn) as soon as all MinimumRequirement items are covered (including this turn) or the user explicitly asks to search with enough criteria; otherwise keep onboarding, keep navigationAim null, and ask for ONE missing item.',
    mandatorySteps: [
      'Respond conversationally and ask for ONE missing MinimumRequirement item at a time without mentioning or recapping input.saved.',
      'Move nextState to navigate with a self-contained navigationAim as soon as criteria are ready or the user asks to search.',
    ],
    gates: {
      success: [
        'All MinimumRequirement items are covered or the user asks to search with sufficient criteria.',
      ],
      fail: ['Keep nextState onboarding and navigationAim null.'],
    },
    tools: [
      {
        domain: 'userData',
        names: ['save_requirements'],
        targetEvent: WORKFLOW_TARGET_EVENTS.USER_DATA,
      },
    ],
    outputSpec: 'System-persisted user criteria from UserData.',
    transitionTo: ['navigate'],
  },
  navigate: {
    objective: 'Guide live web search, browser navigation, and criteria updates via navigationAim.',
    transitionRule:
      'Set navigationAim to a self-contained browsing, search, or tab/window goal ONLY when the user requests browsing or changes criteria requiring a fresh search, or literal cancel to stop active navigation (with nextState onboarding if redefining criteria from scratch); move to interaction or analyze ONLY when activePageTitle is present and the user asks to act on or compare the page; otherwise keep navigate and navigationAim null.',
    mandatorySteps: [
      'Populate navigationAim with a self-contained goal only when browsing is requested, or cancel to abort.',
      'Move to interaction or analyze only when activePageTitle is present and requested by the user.',
    ],
    gates: {
      success: [
        'User cancels to onboarding, or activePageTitle is present and user requests interaction or analyze.',
      ],
      fail: ['Keep nextState navigate and continue guiding browsing or updating criteria.'],
    },
    tools: [
      {
        domain: 'navigation',
        names: [
          'get_tabs',
          'get_active_tab',
          'get_windows',
          'get_current_window',
          'get_navigation_history',
          'search',
          'navigate',
          'open_tab',
          'close_tab',
          'focus_tab',
          'back',
          'forward',
          'reload',
          'duplicate_tab',
          'group_tabs',
          'open_window',
          'focus_window',
          'close_window',
        ],
        targetEvent: WORKFLOW_TARGET_EVENTS.NAVIGATION,
      },
      {
        domain: 'userData',
        names: ['save_requirements'],
        targetEvent: WORKFLOW_TARGET_EVENTS.USER_DATA,
      },
    ],
    outputSpec: 'Active loaded web page and navigation session metadata.',
    transitionTo: ['onboarding', 'interaction', 'analyze'],
  },
  interaction: {
    objective: 'Assist the user with actions on the active loaded web page.',
    transitionRule:
      'Keep interaction and navigationAim null while assisting on the active page; move to navigate (with a self-contained navigationAim) or analyze ONLY when user direction matches.',
    mandatorySteps: [
      'Keep interaction and navigationAim null while assisting on the active page.',
      'Move to navigate or analyze only when user direction matches.',
    ],
    gates: {
      success: ['User direction matches a target in allowedTransitions.'],
      fail: ['Keep nextState interaction and continue assisting on the active page.'],
    },
    tools: [
      {
        domain: 'pageInteraction',
        names: [
          'click_element',
          'fill_input',
          'select_option',
          'filter_page',
          'scroll_page',
          'inspect_page',
        ],
        targetEvent: WORKFLOW_TARGET_EVENTS.PAGE_INTERACTION,
      },
      {
        domain: 'userData',
        names: ['save_requirements', 'get_requirements'],
        targetEvent: WORKFLOW_TARGET_EVENTS.USER_DATA,
      },
    ],
    outputSpec: 'Completed DOM interaction outcome.',
    transitionTo: ['navigate', 'analyze'],
  },
  analyze: {
    objective: 'Coordinate page and storage evidence extraction to evaluate and compare options.',
    transitionRule:
      'Keep analyze and navigationAim null while system extraction completes, unless the user explicitly cancels or redirects browsing back to navigate.',
    mandatorySteps: [
      'Keep analyze and navigationAim null while extraction completes unless user redirects to navigate.',
    ],
    gates: {
      success: ['System completes extraction, or user cancels to navigate.'],
      fail: ['Keep nextState analyze until extraction completes.'],
    },
    tools: [
      {
        domain: 'pageInteraction',
        names: ['inspect_page'],
        targetEvent: WORKFLOW_TARGET_EVENTS.PAGE_INTERACTION,
      },
      {
        domain: 'userData',
        names: [
          'query_properties',
          'get_requirements',
          'query_advisor_knowledge',
          'query_appointments',
          'query_favorite_pages',
        ],
        targetEvent: WORKFLOW_TARGET_EVENTS.USER_DATA,
      },
    ],
    outputSpec: 'Structured comparison and evaluation evidence.',
    transitionTo: ['results', 'navigate'],
  },
  results: {
    objective: 'Communicate analysis findings concisely and await next user direction.',
    transitionRule:
      'Present findings concisely keeping results and navigationAim null; move to navigate (with a self-contained navigationAim) or interaction ONLY when user direction matches.',
    mandatorySteps: [
      'Present key findings concisely with navigationAim null.',
      'Move to navigate or interaction only when user direction matches.',
    ],
    gates: {
      success: ['User direction matches a target in allowedTransitions.'],
      fail: ['Keep nextState results and answer follow-up questions.'],
    },
    tools: [
      {
        domain: 'userData',
        names: [
          'build_user_report',
          'save_property',
          'save_appointment',
          'save_favorite_page',
          'save_user_data',
          'save_requirements',
          'get_requirements',
        ],
        targetEvent: WORKFLOW_TARGET_EVENTS.USER_DATA,
      },
    ],
    outputSpec: 'Next user direction after presenting results.',
    transitionTo: ['navigate', 'interaction'],
  },
} as const;
