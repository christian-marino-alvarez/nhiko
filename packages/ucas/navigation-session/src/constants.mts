export const __ID__ = 'navigation-session';
export const OFFSCREEN_ID = 'offscreen-navigation-session';

export const AIM =
  'Orchestrate contextual NavigationSession (id, active tab/window references, visit history with search query and context) and Assistant sync flag persistence reactively through the Storage capability';

export const NAVIGATION_SESSION_STORAGE_KEY = 'nhiko:navigation:session';
export const NAVIGATION_SYNC_STORAGE_KEY = 'nhiko:navigation:sync';

export const MAX_NAVIGATION_HISTORY_ENTRIES = 100;
export const MAX_PROMPT_HISTORY_ENTRIES = 8;

export const SignalType = {
  HYDRATE: 'navigation-session.hydrate',
  RECORD_VISIT: 'navigation-session.record-visit',
  UPDATE_ACTIVE_REF: 'navigation-session.update-active-ref',
  SET_SYNC: 'navigation-session.set-sync',
  GET_HISTORY: 'navigation-session.get-history',
  CLEAR: 'navigation-session.clear',

  HYDRATED: 'navigation-session.hydrated',
  SAVED: 'navigation-session.saved',
  SYNC_UPDATED: 'navigation-session.sync-updated',
  HISTORY: 'navigation-session.history',
  ERROR: 'navigation-session.error',
} as const;

export const DataType = {
  BODY: 'navigation-session.body',
  HYDRATE_PAYLOAD: 'navigation-session.hydrate.payload',
  RECORD_VISIT_PAYLOAD: 'navigation-session.record-visit.payload',
  UPDATE_ACTIVE_REF_PAYLOAD: 'navigation-session.update-active-ref.payload',
  SET_SYNC_PAYLOAD: 'navigation-session.set-sync.payload',
  GET_HISTORY_PAYLOAD: 'navigation-session.get-history.payload',
  CLEAR_PAYLOAD: 'navigation-session.clear.payload',

  HYDRATED_RESULT: 'navigation-session.hydrated.result',
  SAVED_RESULT: 'navigation-session.saved.result',
  SYNC_RESULT: 'navigation-session.sync.result',
  HISTORY_RESULT: 'navigation-session.history.result',
  ERROR_RESULT: 'navigation-session.error.result',
} as const;
