export {
  SignalType as BrowserSignalType,
  DataType as BrowserDataType,
} from '@nhiko/capability-browser/types';

export {
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/types';

export {
  SignalType as RuntimeSignalType,
  DataType as RuntimeDataType,
  type Install as RuntimeInstallType,
} from '@nhiko/capability-runtime/types';

export type {
  Body,
  EngineBody,
  PageBody,
  LifecycleTrigger,
  SidePanelAppBody,
  SidePanelPendingCall,
  SidePanelPendingStorageGet,
  SidePanelPendingViewRender,
} from './schema.mjs';