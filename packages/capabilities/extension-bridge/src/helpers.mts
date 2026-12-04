import {
  DEFAULT_CHROME_STORE_URL,
  DEFAULT_SITE_DOMAIN,
  DEFAULT_SITE_DOMAINS,
  EXTENSION_MESSAGE_TIMEOUT_MS,
} from './constants.mts';
import type {
  BridgeStatus,
  ExtensionState,
  Platform,
  SiteLanguage,
  SiteRouteView,
} from './types.mts';

declare const __NHIKO_EXTENSION_ID__: string | undefined;
declare const __NHIKO_CHROME_STORE_URL__: string | undefined;

export interface SiteBuildConfig {
  extensionId: string;
  chromeStoreUrl: string;
}

export interface ExternalCheckReply {
  installed?: boolean;
  currentVersion?: string;
  reason?: ExtensionState;
  availableVersion?: string;
}

export function detectPlatform(userAgent: string): Platform {
  let platform: Platform = 'desktop';
  const normalized = userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(normalized)) {
    platform = 'ios';
  } else if (/android/.test(normalized)) {
    platform = 'android';
  }
  return platform;
}

export function resolveSiteDomain(hostname: string): string {
  const cleanHost = hostname.trim().toLowerCase();
  let matched: string = DEFAULT_SITE_DOMAIN;
  for (const domain of DEFAULT_SITE_DOMAINS) {
    if (cleanHost === domain || cleanHost.endsWith(`.${domain}`)) {
      matched = domain;
    }
  }
  return matched;
}

export function resolveLanguageForHost(hostname: string): SiteLanguage {
  const cleanHost = hostname.trim().toLowerCase();
  let lang: SiteLanguage = 'es';
  if (cleanHost === 'nhiko.uk' || cleanHost.endsWith('.nhiko.uk')) {
    lang = 'en';
  }
  return lang;
}

export function resolveViewForPath(pathname: string): SiteRouteView {
  const cleanPath = pathname.trim().toLowerCase();
  let view: SiteRouteView = 'landing';
  if (cleanPath.startsWith('/privacy')) {
    view = 'privacy';
  }
  return view;
}

function resolveSafeHttpsUrl(raw: string, fallback: string): string {
  let safeUrl = fallback;
  try {
    const parsed = raw.length > 0 ? new URL(raw) : null;
    safeUrl = parsed?.protocol === 'https:' ? parsed.toString() : fallback;
  } catch {
    safeUrl = fallback;
  }
  return safeUrl;
}

export function readSiteBuildConfig(): SiteBuildConfig {
  const extensionId =
    typeof __NHIKO_EXTENSION_ID__ === 'string'
      ? __NHIKO_EXTENSION_ID__.trim()
      : '';
  const storeCandidate =
    typeof __NHIKO_CHROME_STORE_URL__ === 'string'
      ? __NHIKO_CHROME_STORE_URL__.trim()
      : '';
  const chromeStoreUrl = resolveSafeHttpsUrl(storeCandidate, DEFAULT_CHROME_STORE_URL);
  return { extensionId, chromeStoreUrl };
}

export function sendExternalExtensionMessage<T>(
  extensionId: string,
  payload: Record<string, unknown>,
): Promise<T | null> {
  const result = new Promise<T | null>((resolve) => {
    const hasRuntime =
      typeof chrome !== 'undefined' &&
      typeof chrome.runtime?.sendMessage === 'function' &&
      extensionId.length > 0;
    if (!hasRuntime) {
      resolve(null);
    } else {
      const timer = setTimeout(() => {
        resolve(null);
      }, EXTENSION_MESSAGE_TIMEOUT_MS);
      try {
        chrome.runtime.sendMessage(extensionId, payload, (reply: unknown) => {
          clearTimeout(timer);
          const lastError = chrome.runtime?.lastError;
          if (lastError) {
            resolve(null);
          } else {
            resolve((reply as T) ?? null);
          }
        });
      } catch {
        clearTimeout(timer);
        resolve(null);
      }
    }
  });
  return result;
}

export function buildStatusFromReply(
  reply: ExternalCheckReply | null,
  extensionId: string,
): BridgeStatus {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const path = typeof window !== 'undefined' ? window.location.pathname : '/';
  const platform = detectPlatform(ua);
  const domain = resolveSiteDomain(host);
  const language = resolveLanguageForHost(host);
  const initialView = resolveViewForPath(path);

  let extensionState: ExtensionState = 'not_installed';
  let currentVersion: string | undefined;
  let availableVersion: string | undefined;

  if (reply?.installed) {
    extensionState = reply.reason ?? 'no_update';
    currentVersion = reply.currentVersion;
    availableVersion = reply.availableVersion;
  }

  return {
    platform,
    extensionState,
    currentVersion,
    availableVersion,
    domain,
    language,
    initialView,
    extensionConfigured: extensionId.length > 0,
  };
}
