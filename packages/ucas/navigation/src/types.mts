import { z } from 'zod';
import { DataType, SignalType } from './constants.mts';
import {
  closeTabInputSchema,
  closeWindowInputSchema,
  deleteSessionInputSchema,
  engineNavigationBodySchema,
  engineNavigationPendingCommandSchema,
  focusTabInputSchema,
  focusWindowInputSchema,
  getActiveTabInputSchema,
  getCurrentWindowInputSchema,
  getSessionInputSchema,
  getTabsInputSchema,
  getWindowsInputSchema,
  goBackInputSchema,
  goForwardInputSchema,
  navigateInputSchema,
  navigationBrowserEventPayloadSchema,
  navigationCallPayloadSchema,
  navigationCallResultPayloadSchema,
  navigationCancelledResultSchema,
  navigationCancelPayloadSchema,
  navigationCommunicationReadSchema,
  navigationCompletedResultSchema,
  navigationExecutePayloadSchema,
  navigationFailedResultSchema,
  navigationGetSessionPayloadSchema,
  navigationHistoryEntrySchema,
  navigationPageChangedResultSchema,
  navigationPageEventPayloadSchema,
  navigationSessionDataSchema,
  navigationSessionUpdatedResultSchema,
  navigationSourceSchema,
  navigationStorageReadSchema,
  navigationStorageWriteSchema,
  navigationToolNameSchema,
  navigationViewportElementSchema,
  navigationViewportStateSchema,
  offscreenNavigationBodySchema,
  openTabInputSchema,
  openWindowInputSchema,
  reloadInputSchema,
  setSessionInputSchema,
} from './schema.mts';

export { SignalType, DataType };

export type NavigationToolName = z.infer<typeof navigationToolNameSchema>;
export type NavigationSource = z.infer<typeof navigationSourceSchema>;
export type NavigateInput = z.infer<typeof navigateInputSchema>;
export type GoBackInput = z.infer<typeof goBackInputSchema>;
export type GoForwardInput = z.infer<typeof goForwardInputSchema>;
export type ReloadInput = z.infer<typeof reloadInputSchema>;
export type OpenTabInput = z.infer<typeof openTabInputSchema>;
export type CloseTabInput = z.infer<typeof closeTabInputSchema>;
export type FocusTabInput = z.infer<typeof focusTabInputSchema>;
export type GetTabsInput = z.infer<typeof getTabsInputSchema>;
export type GetActiveTabInput = z.infer<typeof getActiveTabInputSchema>;
export type OpenWindowInput = z.infer<typeof openWindowInputSchema>;
export type CloseWindowInput = z.infer<typeof closeWindowInputSchema>;
export type FocusWindowInput = z.infer<typeof focusWindowInputSchema>;
export type GetWindowsInput = z.infer<typeof getWindowsInputSchema>;
export type GetCurrentWindowInput = z.infer<typeof getCurrentWindowInputSchema>;
export type GetSessionInput = z.infer<typeof getSessionInputSchema>;
export type SetSessionInput = z.infer<typeof setSessionInputSchema>;
export type DeleteSessionInput = z.infer<typeof deleteSessionInputSchema>;

export type NavigationHistoryEntry = z.infer<typeof navigationHistoryEntrySchema>;
export type NavigationViewportElement = z.infer<typeof navigationViewportElementSchema>;
export type NavigationViewportState = z.infer<typeof navigationViewportStateSchema>;
export type NavigationPageEventPayload = z.infer<typeof navigationPageEventPayloadSchema>;
export type NavigationSessionData = z.infer<typeof navigationSessionDataSchema>;
export type NavigationCommunicationRead = z.infer<typeof navigationCommunicationReadSchema>;
export type NavigationExecutePayload = z.infer<typeof navigationExecutePayloadSchema>;
export type NavigationCancelPayload = z.infer<typeof navigationCancelPayloadSchema>;
export type NavigationGetSessionPayload = z.infer<typeof navigationGetSessionPayloadSchema>;
export type NavigationCallPayload = z.infer<typeof navigationCallPayloadSchema>;
export type NavigationCallResultPayload = z.infer<typeof navigationCallResultPayloadSchema>;
export type NavigationBrowserEventPayload = z.infer<typeof navigationBrowserEventPayloadSchema>;
export type NavigationCompletedResult = z.infer<typeof navigationCompletedResultSchema>;
export type NavigationPageChangedResult = z.infer<typeof navigationPageChangedResultSchema>;
export type NavigationSessionUpdatedResult = z.infer<typeof navigationSessionUpdatedResultSchema>;
export type NavigationCancelledResult = z.infer<typeof navigationCancelledResultSchema>;
export type NavigationFailedResult = z.infer<typeof navigationFailedResultSchema>;
export type EngineNavigationPendingCommand = z.infer<typeof engineNavigationPendingCommandSchema>;
export type EngineNavigationBody = z.infer<typeof engineNavigationBodySchema>;
export type NavigationStorageRead = z.infer<typeof navigationStorageReadSchema>;
export type NavigationStorageWrite = z.infer<typeof navigationStorageWriteSchema>;
export type OffscreenNavigationBody = z.infer<typeof offscreenNavigationBodySchema>;
