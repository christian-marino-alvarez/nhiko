import type { z } from 'zod';
import type {
  bodySchema,
  closeTabPayloadSchema,
  errorPayloadSchema,
  executeCommandPayloadSchema,
  historyNavigationPayloadSchema,
  navigatedResultPayloadSchema,
  navigationTypeSchema,
  openUrlPayloadSchema,
  reloadTabPayloadSchema,
  searchGooglePayloadSchema,
} from './schema.mts';

export const SignalType = {
  OPEN_URL: 'navigation.open_url',
  SEARCH_GOOGLE: 'navigation.search_google',
  RELOAD: 'navigation.reload',
  GO_BACK: 'navigation.go_back',
  GO_FORWARD: 'navigation.go_forward',
  CLOSE_TAB: 'navigation.close_tab',
  EXECUTE: 'navigation.execute',
  NAVIGATED: 'navigation.navigated',
  ERROR: 'navigation.error',
} as const;

export const DataType = {
  OPEN_URL_PAYLOAD: 'navigation.open_url.payload',
  SEARCH_GOOGLE_PAYLOAD: 'navigation.search_google.payload',
  RELOAD_PAYLOAD: 'navigation.reload.payload',
  HISTORY_NAVIGATION_PAYLOAD: 'navigation.history.payload',
  CLOSE_TAB_PAYLOAD: 'navigation.close_tab.payload',
  EXECUTE_PAYLOAD: 'navigation.execute.payload',
  NAVIGATED_PAYLOAD: 'navigation.navigated.payload',
  ERROR_PAYLOAD: 'navigation.error.payload',
  BODY: 'navigation.body',
} as const;

export type NavigationType = z.infer<typeof navigationTypeSchema>;
export type OpenUrlPayload = z.infer<typeof openUrlPayloadSchema>;
export type SearchGooglePayload = z.infer<typeof searchGooglePayloadSchema>;
export type ReloadTabPayload = z.infer<typeof reloadTabPayloadSchema>;
export type HistoryNavigationPayload = z.infer<typeof historyNavigationPayloadSchema>;
export type CloseTabPayload = z.infer<typeof closeTabPayloadSchema>;
export type ExecuteCommandPayload = z.infer<typeof executeCommandPayloadSchema>;
export type NavigatedResultPayload = z.infer<typeof navigatedResultPayloadSchema>;
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;
