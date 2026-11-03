import type { z } from 'zod';
import type {
  bodySchema,
  closePayloadSchema,
  errorPayloadSchema,
  historyStepPayloadSchema,
  navigatedPayloadSchema,
  openPayloadSchema,
  reloadPayloadSchema,
  searchPayloadSchema,
} from './schema.mts';

export const SignalType = {
  OPEN: 'tabs.open',
  SEARCH: 'tabs.search',
  RELOAD: 'tabs.reload',
  GO_BACK: 'tabs.go-back',
  GO_FORWARD: 'tabs.go-forward',
  CLOSE: 'tabs.close',
  NAVIGATED: 'tabs.navigated',
  ERROR: 'tabs.error',
} as const;

export const DataType = {
  OPEN_PAYLOAD: 'tabs.open.payload',
  SEARCH_PAYLOAD: 'tabs.search.payload',
  RELOAD_PAYLOAD: 'tabs.reload.payload',
  HISTORY_STEP_PAYLOAD: 'tabs.history-step.payload',
  CLOSE_PAYLOAD: 'tabs.close.payload',
  NAVIGATED_PAYLOAD: 'tabs.navigated.payload',
  ERROR_PAYLOAD: 'tabs.error.payload',
  BODY: 'tabs.body',
} as const;

export type OpenPayload = z.infer<typeof openPayloadSchema>;
export type SearchPayload = z.infer<typeof searchPayloadSchema>;
export type EditableReloadPayload = z.infer<typeof reloadPayloadSchema>;
export type ReloadPayload = z.infer<typeof reloadPayloadSchema>;
export type HistoryStepPayload = z.infer<typeof historyStepPayloadSchema>;
export type ClosePayload = z.infer<typeof closePayloadSchema>;
export type NavigatedPayload = z.infer<typeof navigatedPayloadSchema>;
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;

