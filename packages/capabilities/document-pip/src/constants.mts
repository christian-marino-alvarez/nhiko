export const __ID__ = 'document-pip';

export enum SignalType {
  OPEN = 'document-pip.open',
  UPDATE = 'document-pip.update',
  CLOSE = 'document-pip.close',
  OPENED = 'document-pip.opened',
  UPDATED = 'document-pip.updated',
  CLOSED = 'document-pip.closed',
  ERROR = 'document-pip.error',
}

export enum DataType {
  OPEN_PAYLOAD = 'DocumentPipOpenPayload',
  UPDATE_PAYLOAD = 'DocumentPipUpdatePayload',
  CLOSE_PAYLOAD = 'DocumentPipClosePayload',
  OPENED_RESULT = 'DocumentPipOpenedResult',
  UPDATED_RESULT = 'DocumentPipUpdatedResult',
  CLOSED_RESULT = 'DocumentPipClosedResult',
  ERROR_RESULT = 'DocumentPipErrorResult',
  UNKNOWN = 'Unknown',
}

export const NHIKO_LOGO_DATA_URI =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cdefs%3E%3ClinearGradient id='nhikoGrad' x1='0%25' y1='0%25' x2='100%25' y2='100%25'%3E%3Cstop offset='0%25' stop-color='%2314213d'/%3E%3Cstop offset='100%25' stop-color='%23000000'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='100' height='100' rx='22' fill='url(%23nhikoGrad)'/%3E%3Cpath d='M30 72 V28 L70 72 V28' stroke='%23fca311' stroke-width='10' stroke-linecap='round' stroke-linejoin='round' fill='none'/%3E%3C/svg%3E";

