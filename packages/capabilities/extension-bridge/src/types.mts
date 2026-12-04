import type { z } from 'zod';
import type {
  bodySchema,
  bridgeStatusSchema,
  errorSchema,
  extensionStateSchema,
  languageSchema,
  openedResultSchema,
  platformSchema,
  reloadingResultSchema,
  viewSchema,
} from './schema.mts';

export enum SignalType {
  PROBE = 'extension-bridge.probe',
  CHECK_UPDATE = 'extension-bridge.check-update',
  APPLY_UPDATE = 'extension-bridge.apply-update',
  OPEN_APP = 'extension-bridge.open-app',
  STATUS = 'extension-bridge.status',
  RELOADING = 'extension-bridge.reloading',
  OPENED = 'extension-bridge.opened',
  ERROR = 'extension-bridge.error',
}

export enum DataType {
  EMPTY_REQUEST = 'extension-bridge.request.empty',
  STATUS = 'extension-bridge.status.result',
  RELOADING = 'extension-bridge.reloading.result',
  OPENED = 'extension-bridge.opened.result',
  ERROR = 'extension-bridge.error.result',
}

export type Platform = z.infer<typeof platformSchema>;
export type ExtensionState = z.infer<typeof extensionStateSchema>;
export type SiteLanguage = z.infer<typeof languageSchema>;
export type SiteRouteView = z.infer<typeof viewSchema>;
export type BridgeStatus = z.infer<typeof bridgeStatusSchema>;
export type ReloadingResult = z.infer<typeof reloadingResultSchema>;
export type OpenedResult = z.infer<typeof openedResultSchema>;
export type BridgeError = z.infer<typeof errorSchema>;
export type Body = z.infer<typeof bodySchema>;
