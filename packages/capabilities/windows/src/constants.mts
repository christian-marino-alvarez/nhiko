export const CAPABILITY_ID = 'windows' as const;
export const ENGINE_CAPABILITY_ID = 'engine-windows' as const;
export const OFFSCREEN_CAPABILITY_ID = 'offscreen-windows' as const;
export const PAGES_CAPABILITY_ID = 'pages-windows' as const;
export const SHARD_CAPABILITY_ID = 'shard-windows' as const;

export const SignalType = {
  // Inputs
  GET: 'windows.get',
  GET_CURRENT: 'windows.get-current',
  GET_ALL: 'windows.get-all',
  CREATE: 'windows.create',
  UPDATE: 'windows.update',
  REMOVE: 'windows.remove',

  // Outputs
  GOT: 'windows.got',
  CURRENT: 'windows.current',
  ALL: 'windows.all',
  CREATED: 'windows.created',
  UPDATED: 'windows.updated',
  REMOVED: 'windows.removed',
  ERROR: 'windows.error',

  // Native Browser Events
  ON_CREATED: 'windows.on-created',
  ON_REMOVED: 'windows.on-removed',
  ON_FOCUS_CHANGED: 'windows.on-focus-changed',
} as const;

export const DataType = {
  GET_PAYLOAD: 'windows.get.payload',
  GET_CURRENT_PAYLOAD: 'windows.get-current.payload',
  GET_ALL_PAYLOAD: 'windows.get-all.payload',
  CREATE_PAYLOAD: 'windows.create.payload',
  UPDATE_PAYLOAD: 'windows.update.payload',
  REMOVE_PAYLOAD: 'windows.remove.payload',

  WINDOW_RESULT: 'windows.window.result',
  WINDOWS_LIST_RESULT: 'windows.list.result',
  REMOVED_RESULT: 'windows.removed.result',
  WINDOW_ID_RESULT: 'windows.window-id.result',
  ERROR_RESULT: 'windows.error.result',
} as const;
