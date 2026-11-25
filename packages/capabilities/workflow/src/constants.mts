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

export const WORKFLOW_STATE_CONTRACTS = {
  onboarding: {
    objective:
      'Collect missing ENUMS.MinimumRequirement values conversationally and move stateUpdate.nextState directly to WORKFLOW_STATE.allowedTransitions as soon as criteria are ready or the user asks to start searching (criteria and ENUMS.OptionalExtra can still be changed at any time during navigate).',
    mandatorySteps: [
      'Exclude from input.missing any ENUMS.MinimumRequirement already answered in this turn; if any remain missing and the user did not explicitly ask to start searching yet, keep stateUpdate.nextState equal to current, set stateUpdate.navigationContext to null, and ask directly for ONE remaining missing ENUMS.MinimumRequirement item without re-asking anything already in input.saved.',
      'As soon as all ENUMS.MinimumRequirement items are provided (including in this turn) or the user explicitly asks to start searching with sufficient criteria, move stateUpdate.nextState directly to a target from WORKFLOW_STATE.allowedTransitions, populate stateUpdate.navigationContext with the concise search goal, and state briefly in one natural sentence that you are starting the search and can adjust criteria or ENUMS.OptionalExtra on the fly.',
    ],
    gates: {
      success: [
        'All ENUMS.MinimumRequirement items are provided, or the user explicitly asks to start searching with sufficient criteria.',
      ],
      fail: [
        'Keep stateUpdate.nextState equal to current, keep stateUpdate.navigationContext null, and follow mandatorySteps.',
      ],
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
    objective:
      'Guide live web search and browser navigation conversationally via stateUpdate.navigationContext while letting the user change any ENUMS.MinimumRequirement, add ENUMS.OptionalExtra, or cancel browsing at any time.',
    mandatorySteps: [
      'Set stateUpdate.navigationContext to a concise reason ONLY when the user requests searching, opening, switching, or inspecting pages, tabs, windows, or history, or changes criteria requiring a fresh search; set stateUpdate.navigationContext to cancel when the user asks to stop or cancel active navigation; keep stateUpdate.navigationContext null for pure questions or when commenting on a loaded navigation update.',
      'If the user asks to cancel navigation and redefine search criteria from scratch, set stateUpdate.nextState to onboarding and stateUpdate.navigationContext to cancel.',
      'Set stateUpdate.nextState to interaction or analyze ONLY when an active page is loaded and the user requests acting on the page or analyzing/comparing data.',
    ],
    gates: {
      success: [
        'User cancels navigation to return to onboarding, OR an active web page is loaded and user direction matches interaction or analyze.',
      ],
      fail: [
        'Keep stateUpdate.nextState equal to current and continue guiding browsing, answering questions, or updating criteria.',
      ],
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
    objective:
      'Assist the user with actions on the active loaded web page and keep stateUpdate.nextState aligned with user direction.',
    mandatorySteps: [
      'Acknowledge requested on-page actions or criteria updates concisely while keeping stateUpdate.nextState equal to current and stateUpdate.navigationContext null.',
      'Set stateUpdate.nextState to a target from WORKFLOW_STATE.allowedTransitions ONLY when the user requests browsing elsewhere (setting stateUpdate.navigationContext to the browsing reason) or analyzing/comparing data.',
    ],
    gates: {
      success: [
        'User direction matches a target in WORKFLOW_STATE.allowedTransitions.',
      ],
      fail: [
        'Keep stateUpdate.nextState equal to current and continue assisting on the active page.',
      ],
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
    objective:
      'Coordinate page and storage evidence extraction to evaluate and compare options.',
    mandatorySteps: [
      'Keep stateUpdate.nextState equal to current and stateUpdate.navigationContext null while system extraction completes, unless the user explicitly cancels or redirects browsing back to navigate.',
    ],
    gates: {
      success: [
        'System confirms extraction and analysis are complete, or user cancels analysis to return to navigate.',
      ],
      fail: [
        'Keep stateUpdate.nextState equal to current until extraction completes.',
      ],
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
    objective:
      'Communicate analysis findings concisely, support saving items or updating criteria, and await next user direction.',
    mandatorySteps: [
      'Present key findings and recommendations concisely in natural speech with stateUpdate.navigationContext null.',
      'Set stateUpdate.nextState to a target from WORKFLOW_STATE.allowedTransitions ONLY when the user requests browsing more (setting stateUpdate.navigationContext to the browsing reason) or acting on the active page.',
    ],
    gates: {
      success: [
        'User direction matches a target in WORKFLOW_STATE.allowedTransitions.',
      ],
      fail: [
        'Keep stateUpdate.nextState equal to current and answer follow-up questions.',
      ],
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
