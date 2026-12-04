export const FUNCTION_REGION = 'europe-west1';
export const MAX_BODY_BYTES = 16_384;
export const APP_CHECK_TTL_MILLIS = 3_600_000;

export const ALLOWED_AUTH_PROVIDERS = ['google.com', 'apple.com'] as const;

export const SUPPORTED_PLATFORMS = [
  'web',
  'chrome_extension',
  'safari_extension',
  'ios',
  'android',
  'macos',
] as const;

export const NHIKO_ENVIRONMENTS = ['beta', 'pro'] as const;

export const SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
};

export const CORS_ALLOWED_HEADERS = 'Authorization, Content-Type';
export const CORS_ALLOWED_METHODS = 'POST, OPTIONS';
export const CORS_MAX_AGE_SECONDS = '86400';

export const RATE_LIMIT_WINDOW_MS = 600_000;
export const RATE_LIMIT_MAX_KEYS = 5_000;
export const IP_RATE_LIMIT = 60;
export const VERIFY_UID_RATE_LIMIT = 10;
export const APP_CHECK_UID_RATE_LIMIT = 30;
export const FUNCTION_MAX_INSTANCES = 10;
