export const FUNCTION_REGION = 'europe-west1';
export const MAX_BODY_BYTES = 16_384;
export const MAX_TRACKING_BODY_BYTES = 32_768;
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

export const TRACKING_CLIENTS = ['site', 'mv3', 'mobile'] as const;

export const TRACKING_SURFACES = [
  'site',
  'extension_engine',
  'extension_offscreen',
  'extension_pages',
  'extension_sidepanel',
  'extension_shard',
  'mobile_ios',
  'mobile_android',
] as const;

export const TRACKING_EVENT_KINDS = ['event', 'error'] as const;

export const GA4_MEASUREMENT_PROTOCOL_URL = 'https://www.google-analytics.com/mp/collect';
export const GA4_MAX_EVENTS_PER_BATCH = 25;
export const GA4_MAX_CUSTOM_PARAMS = 15;
export const GA4_MAX_PARAM_VALUE_LENGTH = 100;
export const GA4_DEFAULT_ENGAGEMENT_TIME_MSEC = 100;
export const GA4_RESERVED_EVENT_PREFIXES = ['firebase_', 'google_', 'ga_'] as const;
export const GA4_FETCH_TIMEOUT_MS = 5_000;

export const CLOUD_ERROR_REPORTING_TYPE =
  'type.googleapis.com/google.devtools.clouderrorreporting.v1beta1.ReportedErrorEvent';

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
export const TRACK_IP_RATE_LIMIT = 120;
export const TRACK_CLIENT_ID_RATE_LIMIT = 60;
export const VERIFY_UID_RATE_LIMIT = 10;
export const APP_CHECK_UID_RATE_LIMIT = 30;
export const FUNCTION_MAX_INSTANCES = 10;
