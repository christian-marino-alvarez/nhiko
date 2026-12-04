export const FIREBASE_SITE_APP_NAME = 'nhiko-site';

export const DEFAULT_REMOTE_CONFIG_MIN_FETCH_MS = 60_000;

export const DEFAULT_REMOTE_CONFIG_FETCH_TIMEOUT_MS = 5_000;

export const PREVIEW_QUERY_PARAM = 'site';

export const PREVIEW_VALUE_LIVE = 'live';

export const PREVIEW_VALUE_LAUNCH = 'launch';

export const REMOTE_CONFIG_KEYS = {
  SITE_ENABLED: 'site_enabled',
  BETA_GATE_ENABLED: 'site_beta_gate_enabled',
  LAUNCH_BADGE: 'site_launch_badge',
  LAUNCH_DATE: 'site_launch_date',
  LAUNCH_CTA_URL: 'site_launch_cta_url',
} as const;
