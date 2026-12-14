export const USER_DATA_UCA_ID = 'engine-user-data';

export const USER_DATA_AIM =
  'Deterministic CRUD persistence of user data collections over Storage.';

export const USER_DATA_STORAGE_PREFIX = 'nhiko:user-data:';

export const USER_DATA_REQUIREMENTS_COLLECTION = 'requirements';

export const USER_DATA_PROFILE_COLLECTION = 'profile';

export const USER_DATA_PROFILE_NAME_ALIAS_KEYS = [
  'name',
  'userName',
  'fullName',
  'firstName',
  'displayName',
] as const;

export const USER_DATA_ALLOWED_COLLECTIONS = [
  'requirements',
  'properties',
  'appointments',
  'developments',
  'profile',
  'favorite-pages',
] as const;

export const USER_DATA_INTERNAL_SCHEMA_FIELDS = ['confirmed'] as const;

export const USER_DATA_SAVE_CONTROL_KEYS = [
  'collection',
  'id',
  'data',
  'dataJson',
  'merge',
  'callId',
] as const;

export const USER_DATA_DEFAULT_QUERY_LIMIT = 20;

export const USER_DATA_MAX_COLLECTION_ITEMS = 500;

export const USER_DATA_SELF_WRITE_ECHO_TTL_MS = 1500;

export const SignalType = {
  GET: 'user-data.get',
  QUERY: 'user-data.query',
  SAVE: 'user-data.save',
  DELETE: 'user-data.delete',
  CALL: 'user-data.call',

  RESULT: 'user-data.result',
  SNAPSHOT: 'user-data.snapshot',
  EVENT: 'user-data.event',
  ERROR: 'user-data.error',
} as const;

export const DataType = {
  BODY: 'user-data.body',
  GET_PAYLOAD: 'user-data.get.payload',
  QUERY_PAYLOAD: 'user-data.query.payload',
  SAVE_PAYLOAD: 'user-data.save.payload',
  DELETE_PAYLOAD: 'user-data.delete.payload',
  CALL_PAYLOAD: 'user-data.call.payload',
  RESULT_PAYLOAD: 'user-data.result.payload',
  SNAPSHOT_PAYLOAD: 'user-data.snapshot.payload',
  EVENT_PAYLOAD: 'user-data.event.payload',
  ERROR_PAYLOAD: 'user-data.error.payload',
} as const;

export const USER_DATA_TOOL_NAMES = [
  'get_user_data',
  'query_user_data',
  'save_user_data',
  'delete_user_data',
] as const;

export const USER_DATA_READ_ONLY_TOOLS = [
  'get_user_data',
  'query_user_data',
] as const;

export const USER_DATA_PERSISTENCE_TOOLS = [
  'save_user_data',
  'delete_user_data',
] as const;

export const USER_DATA_DEDUPE_IN_PLAN_TOOLS = ['save_user_data'] as const;

export const USER_DATA_CONFIRMATION_TOOLS = ['delete_user_data'] as const;

export const USER_DATA_ENUMS = {
  UserDataToolName: USER_DATA_TOOL_NAMES,
} as const;

export const USER_DATA_TOOL_TO_SIGNAL = {
  get_user_data: SignalType.GET,
  query_user_data: SignalType.QUERY,
  save_user_data: SignalType.SAVE,
  delete_user_data: SignalType.DELETE,
} as const;

export const USER_DATA_SIGNAL_TO_TOOL = {
  [SignalType.GET]: 'get_user_data',
  [SignalType.QUERY]: 'query_user_data',
  [SignalType.SAVE]: 'save_user_data',
  [SignalType.DELETE]: 'delete_user_data',
} as const;

export const USER_DATA_TOOL_DESCRIPTIONS = {
  get_user_data:
    'Read a user data collection or a single record by collection name and optional record id.',
  query_user_data:
    'Query and filter records inside a user data collection using exact or substring field filters.',
  save_user_data:
    'Create or update a user data collection document or keyed record without altering business semantics.',
  delete_user_data:
    'Delete a single record by id from a user data collection, or clear the entire collection.',
} as const;

export const USER_DATA_TOOL_ANNOTATIONS = {
  get_user_data: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
  },
  query_user_data: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
  },
  save_user_data: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
  },
  delete_user_data: {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
  },
} as const;

export const USER_DATA_TOOL_SCOPES = ['turn_plan', 'turn_plan_followup'] as const;

export const USER_DATA_STORAGE_EVENTS = {
  USER_DATA_CALL: 'user-data.call',
  USER_DATA_RESULT: 'user-data.result',
  USER_DATA_ERROR: 'user-data.error',
  USER_DATA_SNAPSHOT: 'user-data.snapshot',
  EVENT: 'user-data.event',
  TOOLS: 'user-data.tools',
} as const;

export const DEFAULT_USER_DATA_BODY = {
  ready: false,
  recentCallIds: [],
  pendingOperations: [],
  pendingStorageRead: null,
  pendingStorageWrite: null,
  lastSelfWrite: null,
  pendingEvent: null,
  lastResult: null,
  lastSnapshot: null,
  lastError: null,
} as const;
