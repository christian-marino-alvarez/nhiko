import { INTERACTION_PAGE_STORAGE_EVENTS } from '@nhiko/capability-interaction-page/constants';
import { SIDE_PANEL_STORAGE_EVENTS } from '@nhiko/capability-side-panel/constants';
import { NAVIGATION_STORAGE_EVENTS } from '@nhiko/uca-navigation/constants';
import { USER_DATA_STORAGE_EVENTS } from '@nhiko/uca-user-data/constants';

export const TOOL_DISPATCHER_UCA_ID = 'offscreen-tool-dispatcher';

export const TOOL_DISPATCHER_AIM =
  'Deterministic cross-context tool registry, FIFO execution dispatcher, and NavigationSession bridge over Communication and OffscreenNavigationUca.';

export const SignalType = {
  EXECUTE_BATCH: 'tool-dispatcher.execute-batch',
  CANCEL: 'tool-dispatcher.cancel',
  REFRESH_TOOLS: 'tool-dispatcher.refresh-tools',
  OBSERVE_PAGE: 'tool-dispatcher.observe-page',
  CAPTURE_VISIBLE: 'tool-dispatcher.capture-visible',
  READ_PAGE_TEXT: 'tool-dispatcher.read-page-text',
  GET_SESSION: 'tool-dispatcher.get-session',
  SET_SESSION: 'tool-dispatcher.set-session',
  PUBLISH_CONFIRMATION: 'tool-dispatcher.publish-confirmation',

  TOOLS_UPDATED: 'tool-dispatcher.tools-updated',
  STEP_COMPLETED: 'tool-dispatcher.step-completed',
  VISUAL_CAPTURED: 'tool-dispatcher.visual-captured',
  VISUAL_CAPTURE_FAILED: 'tool-dispatcher.visual-capture-failed',
  PAGE_TEXT_READ: 'tool-dispatcher.page-text-read',
  PAGE_CHANGED: 'tool-dispatcher.page-changed',
  SESSION_UPDATED: 'tool-dispatcher.session-updated',
  PAGE_EVENT: 'tool-dispatcher.page-event',
  CONFIRMATION_RESPONSE: 'tool-dispatcher.confirmation-response',
  FAILED: 'tool-dispatcher.failed',
} as const;

export const DataType = {
  EXECUTE_BATCH_PAYLOAD: 'tool-dispatcher.execute-batch.payload',
  CANCEL_PAYLOAD: 'tool-dispatcher.cancel.payload',
  REFRESH_TOOLS_PAYLOAD: 'tool-dispatcher.refresh-tools.payload',
  OBSERVE_PAGE_PAYLOAD: 'tool-dispatcher.observe-page.payload',
  CAPTURE_VISIBLE_PAYLOAD: 'tool-dispatcher.capture-visible.payload',
  READ_PAGE_TEXT_PAYLOAD: 'tool-dispatcher.read-page-text.payload',
  GET_SESSION_PAYLOAD: 'tool-dispatcher.get-session.payload',
  SET_SESSION_PAYLOAD: 'tool-dispatcher.set-session.payload',
  PUBLISH_CONFIRMATION_PAYLOAD: 'tool-dispatcher.publish-confirmation.payload',

  TOOLS_UPDATED_RESULT: 'tool-dispatcher.tools-updated.result',
  STEP_COMPLETED_RESULT: 'tool-dispatcher.step-completed.result',
  VISUAL_CAPTURED_RESULT: 'tool-dispatcher.visual-captured.result',
  VISUAL_CAPTURE_FAILED_RESULT: 'tool-dispatcher.visual-capture-failed.result',
  PAGE_TEXT_READ_RESULT: 'tool-dispatcher.page-text-read.result',
  PAGE_CHANGED_RESULT: 'tool-dispatcher.page-changed.result',
  SESSION_UPDATED_RESULT: 'tool-dispatcher.session-updated.result',
  PAGE_EVENT_RESULT: 'tool-dispatcher.page-event.result',
  CONFIRMATION_RESPONSE_RESULT: 'tool-dispatcher.confirmation-response.result',
  FAILED_RESULT: 'tool-dispatcher.failed.result',
} as const;

export const TOOL_DISPATCHER_STORAGE_EVENTS = {
  NAVIGATION_TOOLS: NAVIGATION_STORAGE_EVENTS.TOOLS,
  USER_DATA_TOOLS: USER_DATA_STORAGE_EVENTS.TOOLS,
  INTERACTION_PAGE_TOOLS: INTERACTION_PAGE_STORAGE_EVENTS.TOOLS,
  SIDE_PANEL_TOOLS: SIDE_PANEL_STORAGE_EVENTS.TOOLS,
  USER_DATA_CALL: USER_DATA_STORAGE_EVENTS.USER_DATA_CALL,
  USER_DATA_RESULT: USER_DATA_STORAGE_EVENTS.USER_DATA_RESULT,
  USER_DATA_ERROR: USER_DATA_STORAGE_EVENTS.USER_DATA_ERROR,
  INTERACTION_PAGE_CALL: INTERACTION_PAGE_STORAGE_EVENTS.CALL,
  INTERACTION_PAGE_RESULT: INTERACTION_PAGE_STORAGE_EVENTS.RESULT,
  INTERACTION_PAGE_ERROR: INTERACTION_PAGE_STORAGE_EVENTS.ERROR,
  INTERACTION_PAGE_EVENT: INTERACTION_PAGE_STORAGE_EVENTS.PAGE_EVENT,
  SIDE_PANEL_CALL: SIDE_PANEL_STORAGE_EVENTS.CALL,
  SIDE_PANEL_RESULT: SIDE_PANEL_STORAGE_EVENTS.RESULT,
  SIDE_PANEL_ERROR: SIDE_PANEL_STORAGE_EVENTS.ERROR,
  CONFIRMATION_REQUIRED: 'brain.confirmation-required',
  CONFIRMATION_RESPONSE: 'brain.confirmation-response',
} as const;

export const TOOL_DISPATCHER_DOMAIN_TOOL_EVENTS = [
  TOOL_DISPATCHER_STORAGE_EVENTS.NAVIGATION_TOOLS,
  TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_TOOLS,
  TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_TOOLS,
  TOOL_DISPATCHER_STORAGE_EVENTS.SIDE_PANEL_TOOLS,
] as const;

export const TOOL_DISPATCHER_DOMAIN_CALL_EVENT_MAP = {
  'user-data': TOOL_DISPATCHER_STORAGE_EVENTS.USER_DATA_CALL,
  'interaction-page': TOOL_DISPATCHER_STORAGE_EVENTS.INTERACTION_PAGE_CALL,
  'side-panel': TOOL_DISPATCHER_STORAGE_EVENTS.SIDE_PANEL_CALL,
} as const;
