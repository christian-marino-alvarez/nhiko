export type {
  Body,
  BrowserContext,
  DestroyedResult,
  DestroyPayload,
  DetectPayload,
  NavigatorContext,
  ScreenContext,
  ViewportContext,
} from './schema.mts';

export enum SignalType {
  DETECT = 'browser.detect',
  DETECTED = 'browser.detected',
  CHANGED = 'browser.changed',
  DESTROY = 'browser.destroy',
  DESTROYED = 'browser.destroyed',
}

export enum DataType {
  BODY = 'Body',
  DETECT_PAYLOAD = 'DetectPayload',
  DESTROY_PAYLOAD = 'DestroyPayload',
  DESTROYED_RESULT = 'DestroyedResult',
  CONTEXT = 'BrowserContext',
}

