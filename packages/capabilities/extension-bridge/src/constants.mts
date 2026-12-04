export const EXTERNAL_ACTIONS = {
  CHECK_UPDATE: 'nhiko.check-update',
  APPLY_UPDATE: 'nhiko.apply-update',
  OPEN_APP: 'nhiko.open-app',
} as const;

export const DEFAULT_CHROME_STORE_URL =
  'https://chromewebstore.google.com/';

export const DEFAULT_SITE_DOMAIN = 'nhiko.com';

export const DEFAULT_SITE_DOMAINS = [
  'nhiko.com',
  'nhiko.app',
  'nhiko.uk',
] as const;

export const EXTENSION_MESSAGE_TIMEOUT_MS = 2500;
