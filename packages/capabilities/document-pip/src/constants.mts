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

export const NHIKO_LOGO_SVG = `<svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="112" height="112" rx="26" fill="#FAF8F5" />
  <rect x="4.75" y="4.75" width="110.5" height="110.5" rx="25.25" stroke="#14213D" stroke-width="1.5" stroke-opacity="0.10" />
  <path d="M 60 24 L 60 84 M 60 58 C 60 44, 72 40, 82 40 C 92 40, 98 48, 98 62 L 98 84" stroke="#C89B5E" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#FAF8F5" stroke-width="19.5" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#14213D" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;

export const NHIKO_LOGO_DATA_URI = `data:image/svg+xml;utf8,${encodeURIComponent(NHIKO_LOGO_SVG)}`;

