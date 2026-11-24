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

export const WORKFLOW_STATE_CONTRACTS = {
  speech: {
    purpose:
      'Build on any already saved or stated requirements in input/output (never restart from scratch or re-ask known criteria); collect or update only missing/changed housing requirements, save them via WebMCP tools, and obtain explicit confirmation before browsing.',
    outputSpec:
      'Plain-text summary of all known and updated housing requirements (zones, propertyTypes, operation, buildingType, budget, rooms, features) for Dispatcher.',
  },
  navigate: {
    purpose:
      'Search or navigate to web pages using confirmed input requirements via WebMCP tools and present each newly loaded page waiting for user direction.',
    outputSpec:
      'Active loaded web page metadata (activePageTitle, target) ready for user inspection or interaction.',
  },
  interaction: {
    purpose:
      'Operate on the active page DOM (click, scroll, filter, fill forms, select items) via WebMCP tools according to user instruction.',
    outputSpec:
      'Completed DOM interaction target or newly selected items ready for comparison or navigation.',
  },
  analyze: {
    purpose:
      'Extract required data from the active page DOM and/or saved storage via WebMCP tools to compare and evaluate options.',
    outputSpec:
      'Structured comparison and evaluation findings ready to be explained in results.',
  },
  results: {
    purpose:
      'Explain analysis findings clearly in plain speech, optionally saving reports, favorites, or appointments via WebMCP tools, and await next user direction.',
    outputSpec:
      'Next user direction (target page, interaction request, or updated requirements).',
  },
} as const;

export const WORKFLOW_GATES_BY_STATE = {
  speech: [
    {
      id: 'requirements_defined',
      target: 'navigate',
      owner: 'llm',
      gates: [],
      description: 'User housing search requirements have been extracted into stateUpdate.output.',
      met: false,
    },
    {
      id: 'requirements_saved',
      target: 'navigate',
      owner: 'system',
      gates: ['requirements_defined'],
      description: 'Defined requirements have been saved in storage via WebMCP tools (system-verified only).',
      met: false,
    },
    {
      id: 'user_confirmed',
      target: 'navigate',
      owner: 'llm',
      gates: ['requirements_defined', 'requirements_saved'],
      description: 'User explicitly confirms that the saved requirements are accurate to start browsing.',
      met: false,
    },
  ],
  navigate: [
    {
      id: 'user_requests_interaction',
      target: 'interaction',
      owner: 'llm',
      gates: [],
      description: 'User asks to interact with elements on the currently loaded web page.',
      met: false,
    },
    {
      id: 'user_requests_analysis',
      target: 'analyze',
      owner: 'llm',
      gates: [],
      description: 'User asks to analyze or compare visible page data or saved storage data.',
      met: false,
    },
    {
      id: 'user_modifies_requirements',
      target: 'speech',
      owner: 'llm',
      gates: [],
      description: 'User adds, modifies, or cancels any defined search requirement.',
      met: false,
    },
  ],
  interaction: [
    {
      id: 'navigation_triggered',
      target: 'navigate',
      owner: 'llm',
      gates: [],
      description:
        'User asks to open or transition to another web page, tab, or window, or an automatic/DOM navigation change occurred.',
      met: false,
    },
    {
      id: 'user_requests_analysis',
      target: 'analyze',
      owner: 'llm',
      gates: [],
      description:
        'User asks to analyze or compare page data against saved storage data, another tab, or listing items.',
      met: false,
    },
    {
      id: 'user_modifies_requirements',
      target: 'speech',
      owner: 'llm',
      gates: [],
      description: 'User alters, modifies, or cancels any saved search requirement.',
      met: false,
    },
  ],
  analyze: [
    {
      id: 'analysis_completed',
      target: 'results',
      owner: 'system',
      gates: [],
      description: 'Required DOM and storage data has been extracted and comparison analysis is complete (system-verified only).',
      met: false,
    },
  ],
  results: [
    {
      id: 'user_requests_navigation',
      target: 'navigate',
      owner: 'llm',
      gates: [],
      description: 'User asks to navigate or check data on another web page or tab.',
      met: false,
    },
    {
      id: 'user_requests_interaction',
      target: 'interaction',
      owner: 'llm',
      gates: [],
      description: 'User asks to interact with the currently open web page.',
      met: false,
    },
    {
      id: 'user_modifies_requirements',
      target: 'speech',
      owner: 'llm',
      gates: [],
      description: 'User modifies search requirements to start a new search cycle.',
      met: false,
    },
  ],
} as const;

export const WORKFLOW_TOOL_BINDINGS_BY_STATE = {
  speech: [
    {
      domain: 'userData',
      names: ['save_requirements', 'get_requirements', 'save_user_data'],
      targetEvent: WORKFLOW_TARGET_EVENTS.USER_DATA,
      gateIds: ['requirements_defined', 'requirements_saved'],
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
      gateIds: [],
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
      gateIds: [],
    },
  ],
  analyze: [
    {
      domain: 'pageInteraction',
      names: ['inspect_page'],
      targetEvent: WORKFLOW_TARGET_EVENTS.PAGE_INTERACTION,
      gateIds: ['analysis_completed'],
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
      gateIds: ['analysis_completed'],
    },
  ],
  results: [
    {
      domain: 'userData',
      names: ['build_user_report', 'save_property', 'save_appointment', 'save_favorite_page'],
      targetEvent: WORKFLOW_TARGET_EVENTS.USER_DATA,
      gateIds: [],
    },
  ],
} as const;
