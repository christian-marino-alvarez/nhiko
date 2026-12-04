import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import {
  fetchAndActivate,
  getRemoteConfig,
  getString,
  getValue,
  isSupported,
  type RemoteConfig,
} from 'firebase/remote-config';
import {
  DEFAULT_REMOTE_CONFIG_FETCH_TIMEOUT_MS,
  DEFAULT_REMOTE_CONFIG_MIN_FETCH_MS,
  FIREBASE_SITE_APP_NAME,
  PREVIEW_QUERY_PARAM,
  PREVIEW_VALUE_LAUNCH,
  PREVIEW_VALUE_LIVE,
  REMOTE_CONFIG_KEYS,
} from './constants.mts';
import type { FlagSource, RemoteFlags } from './types.mts';

interface SiteFlagBuildDefaults {
  siteEnabled?: boolean;
  betaGateEnabled?: boolean;
  minFetchIntervalMs?: number;
  launchBadge?: string;
  launchDate?: string;
  launchCtaUrl?: string;
  allowPreviewParam?: boolean;
}

interface NormalizedSiteFlagDefaults {
  siteEnabled: boolean;
  betaGateEnabled: boolean;
  minFetchIntervalMs: number;
  launchBadge: string;
  launchDate: string;
  launchCtaUrl: string;
  allowPreviewParam: boolean;
}

declare const __NHIKO_FIREBASE_SITE_CONFIG__: FirebaseOptions | null | undefined;
declare const __NHIKO_SITE_FLAG_DEFAULTS__: SiteFlagBuildDefaults | undefined;

export function readFirebaseSiteConfig(): FirebaseOptions | null {
  let result: FirebaseOptions | null = null;
  const candidate =
    typeof __NHIKO_FIREBASE_SITE_CONFIG__ !== 'undefined'
      ? __NHIKO_FIREBASE_SITE_CONFIG__
      : null;
  const hasCoreFields = Boolean(
    candidate &&
      typeof candidate.apiKey === 'string' &&
      candidate.apiKey.trim().length > 0 &&
      typeof candidate.projectId === 'string' &&
      candidate.projectId.trim().length > 0 &&
      typeof candidate.appId === 'string' &&
      candidate.appId.trim().length > 0,
  );
  if (hasCoreFields) {
    result = candidate;
  }
  return result;
}

export function readSiteFlagDefaults(): NormalizedSiteFlagDefaults {
  const raw =
    typeof __NHIKO_SITE_FLAG_DEFAULTS__ !== 'undefined' &&
    __NHIKO_SITE_FLAG_DEFAULTS__
      ? __NHIKO_SITE_FLAG_DEFAULTS__
      : {};
  const minInterval =
    typeof raw.minFetchIntervalMs === 'number' && raw.minFetchIntervalMs >= 0
      ? raw.minFetchIntervalMs
      : DEFAULT_REMOTE_CONFIG_MIN_FETCH_MS;
  return {
    siteEnabled: Boolean(raw.siteEnabled),
    betaGateEnabled: Boolean(raw.betaGateEnabled),
    minFetchIntervalMs: minInterval,
    launchBadge: typeof raw.launchBadge === 'string' ? raw.launchBadge : '',
    launchDate: typeof raw.launchDate === 'string' ? raw.launchDate : '',
    launchCtaUrl: typeof raw.launchCtaUrl === 'string' ? raw.launchCtaUrl : '',
    allowPreviewParam: Boolean(raw.allowPreviewParam),
  };
}

export function sanitizeOptionalText(raw: string): string | undefined {
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function sanitizeOptionalHttpUrl(raw: string): string | undefined {
  const trimmed = raw.trim();
  let safeUrl: string | undefined;
  try {
    const parsed = trimmed.length > 0 ? new URL(trimmed) : null;
    safeUrl = parsed?.protocol === 'https:' ? parsed.toString() : undefined;
  } catch {
    safeUrl = undefined;
  }
  return safeUrl;
}

function isLocalPreviewHost(): boolean {
  const host =
    typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
  return host === 'localhost' || host === '127.0.0.1';
}

export function resolveLocalPreviewOverride(
  allowPreviewParam: boolean,
): boolean | undefined {
  let result: boolean | undefined;
  const canInspectWindow =
    typeof window !== 'undefined' &&
    (allowPreviewParam || isLocalPreviewHost());
  if (canInspectWindow) {
    const params = new URLSearchParams(window.location.search);
    const paramValue = (params.get(PREVIEW_QUERY_PARAM) ?? '').trim().toLowerCase();
    switch (paramValue) {
      case PREVIEW_VALUE_LIVE: {
        result = true;
        break;
      }
      case PREVIEW_VALUE_LAUNCH: {
        result = false;
        break;
      }
      default: {
        break;
      }
    }
  }
  return result;
}

export function ensureSiteFirebaseApp(config: FirebaseOptions): FirebaseApp {
  const existing = getApps().find((item) => item.name === FIREBASE_SITE_APP_NAME);
  return existing ? getApp(FIREBASE_SITE_APP_NAME) : initializeApp(config, FIREBASE_SITE_APP_NAME);
}

function buildDefaultFlags(
  defaults: NormalizedSiteFlagDefaults,
  options: {
    siteEnabled?: boolean;
    source: FlagSource;
    configured: boolean;
    fallbackReason?: string;
  },
): RemoteFlags {
  return {
    siteEnabled: options.siteEnabled ?? defaults.siteEnabled,
    betaGateEnabled: defaults.betaGateEnabled,
    source: options.source,
    launchBadge: sanitizeOptionalText(defaults.launchBadge),
    launchDate: sanitizeOptionalText(defaults.launchDate),
    launchCtaUrl: sanitizeOptionalHttpUrl(defaults.launchCtaUrl),
    configured: options.configured,
    fetchedAt: Date.now(),
    fallbackReason: options.fallbackReason,
  };
}

async function fetchRemoteConfigValues(
  fbConfig: FirebaseOptions,
  defaults: NormalizedSiteFlagDefaults,
  options: { forceRefresh: boolean; cachedRc?: RemoteConfig },
): Promise<{ flags: RemoteFlags; remoteConfig: RemoteConfig }> {
  const app = ensureSiteFirebaseApp(fbConfig);
  const rc = options.cachedRc ?? getRemoteConfig(app);
  rc.defaultConfig = {
    [REMOTE_CONFIG_KEYS.SITE_ENABLED]: defaults.siteEnabled,
    [REMOTE_CONFIG_KEYS.BETA_GATE_ENABLED]: defaults.betaGateEnabled,
    [REMOTE_CONFIG_KEYS.LAUNCH_BADGE]: defaults.launchBadge,
    [REMOTE_CONFIG_KEYS.LAUNCH_DATE]: defaults.launchDate,
    [REMOTE_CONFIG_KEYS.LAUNCH_CTA_URL]: defaults.launchCtaUrl,
  };
  rc.settings.fetchTimeoutMillis = DEFAULT_REMOTE_CONFIG_FETCH_TIMEOUT_MS;
  rc.settings.minimumFetchIntervalMillis = options.forceRefresh
    ? 0
    : defaults.minFetchIntervalMs;

  let flags: RemoteFlags;
  try {
    await fetchAndActivate(rc);
    const enabledValue = getValue(rc, REMOTE_CONFIG_KEYS.SITE_ENABLED);
    const betaGateValue = getValue(rc, REMOTE_CONFIG_KEYS.BETA_GATE_ENABLED);
    const badgeRaw = getString(rc, REMOTE_CONFIG_KEYS.LAUNCH_BADGE);
    const dateRaw = getString(rc, REMOTE_CONFIG_KEYS.LAUNCH_DATE);
    const ctaRaw = getString(rc, REMOTE_CONFIG_KEYS.LAUNCH_CTA_URL);
    flags = {
      siteEnabled: enabledValue.asBoolean(),
      betaGateEnabled: betaGateValue.asBoolean(),
      source: enabledValue.getSource(),
      launchBadge: sanitizeOptionalText(badgeRaw),
      launchDate: sanitizeOptionalText(dateRaw),
      launchCtaUrl: sanitizeOptionalHttpUrl(ctaRaw),
      configured: true,
      fetchedAt: Date.now(),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('[FirebaseRemoteConfig] Fallback to default flags:', message);
    flags = buildDefaultFlags(defaults, {
      source: 'default',
      configured: true,
      fallbackReason: message,
    });
  } finally {
    rc.settings.minimumFetchIntervalMillis = defaults.minFetchIntervalMs;
  }

  return { flags, remoteConfig: rc };
}

export async function resolveRemoteFlagsAsync(options: {
  forceRefresh: boolean;
  cachedRc?: RemoteConfig;
}): Promise<{ flags: RemoteFlags; remoteConfig?: RemoteConfig }> {
  const defaults = readSiteFlagDefaults();
  const fbConfig = readFirebaseSiteConfig();
  const previewOverride = resolveLocalPreviewOverride(defaults.allowPreviewParam);

  let result: { flags: RemoteFlags; remoteConfig?: RemoteConfig };
  if (previewOverride !== undefined) {
    const previewFlags = buildDefaultFlags(defaults, {
      siteEnabled: previewOverride,
      source: 'preview',
      configured: Boolean(fbConfig),
    });
    result = { flags: previewFlags, remoteConfig: options.cachedRc };
  } else {
    const rcSupported = fbConfig ? await isSupported() : false;
    if (fbConfig && rcSupported) {
      result = await fetchRemoteConfigValues(fbConfig, defaults, options);
    } else {
      const reason = !fbConfig ? 'firebase_unconfigured' : 'remote_config_unsupported';
      const fallbackFlags = buildDefaultFlags(defaults, {
        source: 'default',
        configured: Boolean(fbConfig),
        fallbackReason: reason,
      });
      result = { flags: fallbackFlags, remoteConfig: options.cachedRc };
    }
  }

  return result;
}
