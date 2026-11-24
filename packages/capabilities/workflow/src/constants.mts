export const __ID__ = 'workflow';

export const AIM =
  'Pure gated workflow state machine (WorkflowState -> WorkflowState) across speech, navigate, interaction, analyze, and results with state-scoped WebMCP tools';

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
  'speech',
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

export const SPEECH_MINIMUM_REQUIREMENTS = [
  {
    key: 'operation_type',
    label: 'operation_type',
    storageKeys: ['operation', 'buildingType'],
  },
  {
    key: 'min_area_m2',
    label: 'min_area_m2',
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

export const SPEECH_OPTIONAL_EXTRAS = [
  'terrace',
  'garage',
  'orientation',
  'local_services',
] as const;

export const WORKFLOW_ENUMS = {
  WorkflowState: WORKFLOW_STATE_NAMES,
  MinimumRequirement: [
    'operation_type',
    'min_area_m2',
    'min_rooms',
    'max_price',
    'zone',
  ],
  OptionalExtra: SPEECH_OPTIONAL_EXTRAS,
} as const;

export const WORKFLOW_STATE_CONTRACTS = {
  speech: {
    objective:
      'Collect all ENUMS.MinimumRequirement values from the user, persist them via tools, offer ENUMS.OptionalExtra once, and transition to transitionTo on user confirmation.',
    mandatorySteps: [
      'Whenever the user provides or updates any value matching ENUMS.MinimumRequirement or ENUMS.OptionalExtra, include the matching key from tools in stateUpdate.tools and put the literal user values in stateUpdate.output.',
      'If input.missing is non-empty, ask directly for the next missing ENUMS.MinimumRequirement item without recapping known criteria.',
      'If input.missing is absent, offer ENUMS.OptionalExtra briefly once and persist any accepted extra via tools.',
      'Only when input.missing is absent and the user confirms criteria are sufficient or requests starting the search, set stateUpdate.transitionTo to transitionTo and stateUpdate.tools to [].',
    ],
    gates: {
      success: [
        'All ENUMS.MinimumRequirement items are persisted in storage (input.missing is absent).',
        'User confirms criteria are sufficient or requests moving to transitionTo.',
      ],
      fail: [
        'Keep stateUpdate.transitionTo equal to current.',
        'Follow mandatorySteps.',
      ],
    },
    outputSpec:
      'Plain-text summary of ONLY literal user criteria stated in this turn (never action labels); omit unstated fields.',
    transitionTo: ['navigate'],
  },
  navigate: {
    objective:
      'Locate and load web pages matching input using tools, presenting each loaded page while awaiting user direction.',
    mandatorySteps: [
      'Include the matching key from tools in stateUpdate.tools (including persisting updated user criteria without leaving current).',
      'Present the loaded page concisely and await user direction.',
    ],
    gates: {
      success: [
        'An active web page is loaded and user direction matches a target in transitionTo.',
      ],
      fail: [
        'Keep stateUpdate.transitionTo equal to current and continue using tools or await user direction.',
      ],
    },
    outputSpec:
      'Active loaded web page metadata or updated criteria ready for tools or next phase input.',
    transitionTo: ['interaction', 'analyze'],
  },
  interaction: {
    objective:
      'Execute user-requested operations on the active page DOM using tools.',
    mandatorySteps: [
      'Include the matching key from tools in stateUpdate.tools (including persisting updated user criteria without leaving current).',
      'Confirm the completed action concisely and await user direction.',
    ],
    gates: {
      success: [
        'Navigation occurs or user direction matches a target in transitionTo.',
      ],
      fail: [
        'Keep stateUpdate.transitionTo equal to current and continue using tools.',
      ],
    },
    outputSpec:
      'Completed DOM interaction result or updated criteria ready for tools or next phase input.',
    transitionTo: ['navigate', 'analyze'],
  },
  analyze: {
    objective:
      'Extract required page and storage evidence using tools to evaluate and compare options.',
    mandatorySteps: [
      'Include the matching key from tools in stateUpdate.tools.',
      'Await system extraction completion before transitioning to transitionTo.',
    ],
    gates: {
      success: [
        'System confirms extraction and analysis are complete for transitionTo.',
      ],
      fail: [
        'Keep stateUpdate.transitionTo equal to current until extraction completes.',
      ],
    },
    outputSpec:
      'Structured comparison and evaluation findings ready for the next phase input.',
    transitionTo: ['results'],
  },
  results: {
    objective:
      'Communicate analysis findings concisely, optionally persisting outputs or updated criteria via tools, and await next user direction.',
    mandatorySteps: [
      'Present key findings and recommendations concisely in natural speech.',
      'If the user requests saving any artifact or updating criteria, include the matching key from tools in stateUpdate.tools.',
    ],
    gates: {
      success: [
        'User direction matches a target in transitionTo.',
      ],
      fail: [
        'Keep stateUpdate.transitionTo equal to current and answer follow-up questions.',
      ],
    },
    outputSpec:
      'Next user direction or updated criteria ready for tools or next phase input.',
    transitionTo: ['navigate', 'interaction'],
  },
} as const;

export const WORKFLOW_TOOL_BINDINGS_BY_STATE = {
  speech: [
    {
      domain: 'userData',
      names: ['save_requirements', 'get_requirements'],
      targetEvent: WORKFLOW_TARGET_EVENTS.USER_DATA,
    },
  ],
  navigate: [
    {
      domain: 'navigation',
      names: [
        'navigate',
        'search',
        'open_tab',
        'back',
        'forward',
        'reload',
        'close_tab',
        'focus',
        'duplicate_tab',
        'group_tabs',
        'get_history',
        'get_tabs',
        'get_windows',
      ],
      targetEvent: WORKFLOW_TARGET_EVENTS.NAVIGATION,
    },
    {
      domain: 'userData',
      names: ['save_requirements', 'get_requirements'],
      targetEvent: WORKFLOW_TARGET_EVENTS.USER_DATA,
    },
  ],
  interaction: [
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
  analyze: [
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
  results: [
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
} as const;
