export const __ID__: string = 'turn-coordinator';

export const AIM: string =
  'Coordinate turn context, deterministic workflow state transitions, requirements coherence, and WebMCP tool dispatching';

export const DEFAULT_COORDINATOR_LANGUAGE = 'es';

export const SignalType = {
  SYNC_RUNTIME: 'turn-coordinator.sync-runtime',
  PREPARE_TURN: 'turn-coordinator.prepare-turn',
  EVALUATE_INTENT: 'turn-coordinator.evaluate-intent',
  SPOKEN_COMPLETED: 'turn-coordinator.spoken-completed',
  RESET: 'turn-coordinator.reset',

  TURN_READY: 'turn-coordinator.turn-ready',
  PROMPT_FEEDBACK: 'turn-coordinator.prompt-feedback',
  SESSION_STATE: 'turn-coordinator.session-state',
  ERROR: 'turn-coordinator.error',
} as const;

export const DataType = {
  BODY: 'turn-coordinator.body',
  SYNC_RUNTIME_PAYLOAD: 'turn-coordinator.sync-runtime.payload',
  PREPARE_TURN_PAYLOAD: 'turn-coordinator.prepare-turn.payload',
  EVALUATE_INTENT_PAYLOAD: 'turn-coordinator.evaluate-intent.payload',
  SPOKEN_COMPLETED_PAYLOAD: 'turn-coordinator.spoken-completed.payload',
  RESET_PAYLOAD: 'turn-coordinator.reset.payload',
  TURN_READY_RESULT: 'turn-coordinator.turn-ready.result',
  PROMPT_FEEDBACK_RESULT: 'turn-coordinator.prompt-feedback.result',
  SESSION_STATE_RESULT: 'turn-coordinator.session-state.result',
  ERROR_RESULT: 'turn-coordinator.error.result',
} as const;

export const TURN_FEEDBACK_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    speech: {
      type: 'string',
      description:
        'Texto oral limpio para el sintetizador de voz (TTS), sin markdown ni etiquetas técnicas',
    },
  },
  required: ['speech'],
  additionalProperties: false,
};

export const TURN_PENDING_NAVIGATION_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    speech: {
      type: 'string',
      description:
        'Locución breve pidiendo esperar un momento mientras carga la página, o confirmando cancelación si la pidió el usuario',
    },
    state: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          enum: ['navigate'],
          description: 'Estado actual durante la espera de navegación',
        },
        status: {
          type: 'string',
          enum: ['pending', 'blocked'],
          description:
            '"pending" para seguir esperando carga; "blocked" ÚNICAMENTE si el usuario pide cancelar o anular la búsqueda/carga',
        },
        transitionAvailable: {
          type: 'boolean',
          description:
            'false mientras seguimos esperando carga; true ÚNICAMENTE si el usuario pide cancelar o anular',
        },
        transition: {
          anyOf: [{ type: 'string', enum: ['speak'] }, { type: 'null' }],
          description:
            'null para seguir esperando; "speak" ÚNICAMENTE si el usuario pide cancelar o anular la búsqueda/carga',
        },
      },
      required: ['name', 'status', 'transitionAvailable', 'transition'],
      additionalProperties: false,
    },
  },
  required: ['speech', 'state'],
  additionalProperties: false,
};

export const DEFAULT_TURN_COORDINATOR_BODY = {
  assistantStatus: 'waiting',
  language: DEFAULT_COORDINATOR_LANGUAGE,
  isExploring: false,
  isPipClosed: false,
  isPendingNavigationTurn: false,
  isTurnIntentPending: false,
  isUserSpeaking: false,
  turnReadyEventId: 0,
  promptFeedbackEventId: 0,
  sessionStateEventId: 0,
  errorEventId: 0,
  workflowConfigureEventId: 0,
  workflowTransitionEventId: 0,
  workflowSyncEventId: 0,
  workflowPrepareTurnEventId: 0,
  requirementsSyncEventId: 0,
  requirementsMarkSearchedEventId: 0,
  turnContextSyncEventId: 0,
  actionDispatchEventId: 0,
  storeDispatchEventId: 0,
  dispatcherCallEventId: 0,
  navigationCancelEventId: 0,
  domInspectEventId: 0,
} as const;
