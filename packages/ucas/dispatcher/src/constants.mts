import {
  INTERACTION_PAGE_READ_ONLY_TOOLS,
  INTERACTION_PAGE_SCROLL_BEHAVIORS,
  INTERACTION_PAGE_SCROLL_DIRECTIONS,
  INTERACTION_PAGE_STORAGE_EVENTS,
  INTERACTION_PAGE_TOOL_NAMES,
} from '@nhiko/capability-interaction-page/constants';
import {
  SIDE_PANEL_STORAGE_EVENTS,
  SIDE_PANEL_TOOL_NAMES,
} from '@nhiko/capability-side-panel/constants';
import { USER_DATA_TOOL_NAMES } from '@nhiko/uca-user-data/constants';

export const DISPATCHER_UCA_ID = 'offscreen-dispatcher';

export const DISPATCHER_DEFAULT_LANGUAGE = 'es';

export const MAX_DISPATCHER_QUEUE = 8;

export const SignalType = {
  EXECUTE: 'dispatcher.execute',
  CANCEL: 'dispatcher.cancel',
  COMPLETED: 'dispatcher.completed',
  USER_DATA_COMPLETED: 'dispatcher.user-data.completed',
  FAILED: 'dispatcher.failed',
} as const;

export const DataType = {
  EXECUTE_PAYLOAD: 'dispatcher.execute.payload',
  CANCEL_PAYLOAD: 'dispatcher.cancel.payload',
  COMPLETED_RESULT: 'dispatcher.completed.result',
  USER_DATA_COMPLETED_RESULT: 'dispatcher.user-data.completed.result',
  FAILED_RESULT: 'dispatcher.failed.result',
} as const;

export const DISPATCHER_STORAGE_EVENTS = {
  USER_DATA_CALL: 'user-data.call',
  USER_DATA_RESULT: 'user-data.result',
  USER_DATA_ERROR: 'user-data.error',
  INTERACTION_PAGE_CALL: INTERACTION_PAGE_STORAGE_EVENTS.CALL,
  INTERACTION_PAGE_RESULT: INTERACTION_PAGE_STORAGE_EVENTS.RESULT,
  INTERACTION_PAGE_ERROR: INTERACTION_PAGE_STORAGE_EVENTS.ERROR,
  SIDE_PANEL_CALL: SIDE_PANEL_STORAGE_EVENTS.CALL,
  SIDE_PANEL_RESULT: SIDE_PANEL_STORAGE_EVENTS.RESULT,
  SIDE_PANEL_ERROR: SIDE_PANEL_STORAGE_EVENTS.ERROR,
} as const;

export const DISPATCHER_USER_DATA_TOOL_NAMES = USER_DATA_TOOL_NAMES;

export const DISPATCHER_INTERACTION_PAGE_TOOL_NAMES = INTERACTION_PAGE_TOOL_NAMES;

export const DISPATCHER_SIDE_PANEL_TOOL_NAMES = SIDE_PANEL_TOOL_NAMES;

export const DISPATCHER_TOOL_NAMES = [
  ...USER_DATA_TOOL_NAMES,
  ...INTERACTION_PAGE_TOOL_NAMES,
  ...SIDE_PANEL_TOOL_NAMES,
] as const;

export const DISPATCHER_READ_ONLY_TOOLS = [
  'get_requirements',
  'build_user_report',
  'query_advisor_knowledge',
  'query_properties',
  'query_appointments',
  'query_favorite_pages',
  ...INTERACTION_PAGE_READ_ONLY_TOOLS,
] as const;

export const DISPATCHER_PERSISTENCE_TOOLS = [
  'save_requirements',
  'save_user_data',
  'save_property',
  'save_appointment',
  'save_favorite_page',
  'save_advisor_knowledge',
] as const;

export const DISPATCHER_ENUMS = {
  DispatcherToolName: DISPATCHER_TOOL_NAMES,
  OperationType: ['buy', 'rent', 'new_build', 'investment'],
  BuildingType: ['new_build', 'resale', 'indifferent'],
  PropertyStatus: ['seen', 'favorite', 'comparing', 'visited', 'discarded', 'all'],
  AppointmentStatus: ['scheduled', 'completed', 'cancelled', 'all'],
  FavoritePageCategory: ['portal', 'search', 'listing', 'guide', 'other'],
  ScrollDirection: INTERACTION_PAGE_SCROLL_DIRECTIONS,
  ScrollBehavior: INTERACTION_PAGE_SCROLL_BEHAVIORS,
} as const;

export const DEFAULT_DISPATCHER_BODY = {
  activeToolCall: null,
  pendingQueue: [],
  pendingStoreDispatch: null,
  storeDispatchEventId: 0,
  pendingCompletedResult: null,
  completedEventId: 0,
  pendingUserDataCompletedResult: null,
  userDataCompletedEventId: 0,
  pendingFailedResult: null,
  failedEventId: 0,
} as const;
