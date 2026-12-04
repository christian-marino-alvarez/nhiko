import type { BridgeStatus } from '@nhiko/capability-extension-bridge/types';
import type { RemoteFlags } from '@nhiko/capability-firebase-remote-config/types';
import type { SiteAuthStatus, WaitlistResult } from '@nhiko/capability-site-auth/types';
import type {
  OrbState,
  SiteEvent,
  SiteLanguage,
  SiteRouteView,
  SiteViewModel,
} from '@nhiko/capability-site-view/types';
import {
  BETA_AUTH_ERROR_BY_LANGUAGE,
  DEFAULT_CHROME_STORE_URL,
  DEFAULT_SITE_DOMAIN,
  SITE_CONTAINER_SELECTOR,
  SITE_TOAST_BY_LANGUAGE,
  WAITLIST_FEEDBACK_BY_LANGUAGE,
} from './constants.mts';
import type { Body } from './types.mts';

declare const __NHIKO_CHROME_STORE_URL__: string | undefined;

function resolveStoreUrl(): string {
  const configured =
    typeof __NHIKO_CHROME_STORE_URL__ === 'string'
      ? __NHIKO_CHROME_STORE_URL__.trim()
      : '';
  let safeUrl: string = DEFAULT_CHROME_STORE_URL;
  try {
    const parsed = configured.length > 0 ? new URL(configured) : null;
    safeUrl = parsed?.protocol === 'https:' ? parsed.toString() : DEFAULT_CHROME_STORE_URL;
  } catch {
    safeUrl = DEFAULT_CHROME_STORE_URL;
  }
  return safeUrl;
}

export function buildBridgeStatusPatch(
  current: Body,
  status: BridgeStatus,
): Partial<Body> {
  const nextLanguage: SiteLanguage = current.language ?? status.language;
  const nextView: SiteRouteView = current.view ?? status.initialView;
  const copy = SITE_TOAST_BY_LANGUAGE[nextLanguage];
  let statusToast = current.statusToast;
  if (current.renderSeq && status.extensionState === 'no_update') {
    statusToast = copy.upToDate;
  }
  const nextRenderSeq =
    current.configReady === true && current.authReady === true
      ? (current.renderSeq ?? 0) + 1
      : current.renderSeq;

  return {
    bridgeReady: true,
    platform: status.platform,
    extensionState: status.extensionState,
    currentVersion: status.currentVersion,
    availableVersion: status.availableVersion,
    isUpdating: false,
    domain: status.domain,
    language: nextLanguage,
    view: nextView,
    orbState: current.orbState ?? 'speaking',
    activeQuestionIndex: current.activeQuestionIndex ?? 0,
    activeJourneyStep: current.activeJourneyStep ?? 0,
    sidePanelOpen: current.sidePanelOpen ?? true,
    manualRatings: current.manualRatings ?? {},
    chromeStoreUrl: current.chromeStoreUrl ?? resolveStoreUrl(),
    statusToast,
    ...(nextRenderSeq !== undefined ? { renderSeq: nextRenderSeq } : {}),
  };
}

export function buildRemoteConfigLoadedPatch(
  current: Body,
  flags: RemoteFlags,
): Partial<Body> {
  const lang: SiteLanguage = current.language ?? 'es';
  const copy = SITE_TOAST_BY_LANGUAGE[lang];
  let statusToast = current.statusToast;
  if (current.renderSeq && !flags.siteEnabled) {
    statusToast = copy.stillPreLaunch;
  }
  if (flags.siteEnabled && current.siteEnabled === false) {
    statusToast = undefined;
  }
  const nextRenderSeq =
    current.bridgeReady === true && current.authReady === true
      ? (current.renderSeq ?? 0) + 1
      : current.renderSeq;

  return {
    configReady: true,
    siteEnabled: flags.siteEnabled,
    betaGateEnabled: flags.betaGateEnabled,
    siteFlagSource: flags.source,
    launchBadge: flags.launchBadge,
    launchDate: flags.launchDate,
    launchCtaUrl: flags.launchCtaUrl,
    statusToast,
    ...(nextRenderSeq !== undefined ? { renderSeq: nextRenderSeq } : {}),
  };
}

export function buildAuthStatusPatch(
  current: Body,
  status: SiteAuthStatus,
): Partial<Body> {
  const lang: SiteLanguage = current.language ?? 'es';
  const errors = BETA_AUTH_ERROR_BY_LANGUAGE[lang];
  const betaAuthError = status.errorCode ? errors[status.errorCode] : undefined;
  const nextRenderSeq =
    current.bridgeReady === true && current.configReady === true
      ? (current.renderSeq ?? 0) + 1
      : current.renderSeq;

  return {
    authReady: status.ready,
    betaAuthorized: status.authorized,
    betaUserEmail: status.email,
    betaUserName: status.name,
    betaHasInviteLink: status.hasInviteFromLink,
    betaSigningIn: false,
    betaAuthError,
    ...(nextRenderSeq !== undefined ? { renderSeq: nextRenderSeq } : {}),
  };
}

export function buildWaitlistResultPatch(
  current: Body,
  result: WaitlistResult,
): Partial<Body> {
  const lang: SiteLanguage = current.language ?? 'es';
  const feedback = WAITLIST_FEEDBACK_BY_LANGUAGE[lang];
  const nextRenderSeq = (current.renderSeq ?? 0) + 1;
  let waitlistSubmitted = false;
  let waitlistMessage: string | undefined;
  let waitlistError: string | undefined;

  if (result.ok) {
    waitlistSubmitted = true;
    waitlistMessage = result.alreadyRegistered
      ? feedback.alreadyRegistered
      : feedback.success;
  } else {
    const code = result.errorCode ?? 'waitlist_failed';
    waitlistError = feedback[code];
  }

  return {
    waitlistSubmitting: false,
    waitlistSubmitted,
    waitlistMessage,
    waitlistError,
    renderSeq: nextRenderSeq,
  };
}

export function buildSiteEventPatch(
  current: Body,
  event: SiteEvent,
): Partial<Body> {
  const lang: SiteLanguage = current.language ?? 'es';
  const copy = SITE_TOAST_BY_LANGUAGE[lang];
  const nextRenderSeq = (current.renderSeq ?? 0) + 1;
  const nextBridgeSeq = (current.bridgeActionSeq ?? 0) + 1;
  let patch: Partial<Body> = {};

  switch (event.action) {
    case 'navigate-view': {
      const nextView: SiteRouteView = event.value === 'privacy' ? 'privacy' : 'landing';
      patch = { view: nextView, renderSeq: nextRenderSeq };
      break;
    }
    case 'switch-language': {
      const nextLang: SiteLanguage = event.value === 'en' ? 'en' : 'es';
      patch = { language: nextLang, statusToast: undefined, renderSeq: nextRenderSeq };
      break;
    }
    case 'select-orb-state': {
      const nextOrb = (event.value as OrbState) ?? 'speaking';
      patch = { orbState: nextOrb, renderSeq: nextRenderSeq };
      break;
    }
    case 'select-question': {
      patch = { activeQuestionIndex: event.numericValue ?? 0, renderSeq: nextRenderSeq };
      break;
    }
    case 'select-journey': {
      patch = { activeJourneyStep: event.numericValue ?? 0, renderSeq: nextRenderSeq };
      break;
    }
    case 'toggle-side-panel': {
      patch = { sidePanelOpen: !(current.sidePanelOpen ?? true), renderSeq: nextRenderSeq };
      break;
    }
    case 'rate-property': {
      if (event.value && event.numericValue !== undefined) {
        const ratings = { ...(current.manualRatings ?? {}), [event.value]: event.numericValue };
        patch = { manualRatings: ratings, renderSeq: nextRenderSeq };
      }
      break;
    }
    case 'reset-rating': {
      if (event.value) {
        const ratings = { ...(current.manualRatings ?? {}) };
        delete ratings[event.value];
        patch = { manualRatings: ratings, renderSeq: nextRenderSeq };
      }
      break;
    }
    case 'install-mobile': {
      patch = { statusToast: copy.mobileInstall, renderSeq: nextRenderSeq };
      break;
    }
    case 'check-update': {
      patch = {
        statusToast: copy.updateCheckPending,
        bridgeAction: 'check-update',
        bridgeActionSeq: nextBridgeSeq,
        renderSeq: nextRenderSeq,
      };
      break;
    }
    case 'apply-update': {
      patch = {
        isUpdating: true,
        statusToast: copy.reloading,
        bridgeAction: 'apply-update',
        bridgeActionSeq: nextBridgeSeq,
        renderSeq: nextRenderSeq,
      };
      break;
    }
    case 'open-app': {
      patch = {
        statusToast: copy.appOpened,
        bridgeAction: 'open-app',
        bridgeActionSeq: nextBridgeSeq,
        renderSeq: nextRenderSeq,
      };
      break;
    }
    case 'check-launch-status': {
      patch = {
        statusToast: copy.checkingLaunch,
        configFetchSeq: (current.configFetchSeq ?? 0) + 1,
        renderSeq: nextRenderSeq,
      };
      break;
    }
    case 'beta-sign-in': {
      patch = {
        betaSigningIn: true,
        betaAuthError: undefined,
        authAction: 'sign-in',
        authInviteCode: event.value ?? '',
        authActionSeq: (current.authActionSeq ?? 0) + 1,
        renderSeq: nextRenderSeq,
      };
      break;
    }
    case 'beta-sign-out': {
      patch = {
        authAction: 'sign-out',
        authActionSeq: (current.authActionSeq ?? 0) + 1,
        renderSeq: nextRenderSeq,
      };
      break;
    }
    case 'join-waitlist': {
      patch = {
        waitlistSubmitting: true,
        waitlistError: undefined,
        waitlistMessage: undefined,
        authAction: 'join-waitlist',
        waitlistEmail: event.value ?? '',
        authActionSeq: (current.authActionSeq ?? 0) + 1,
        renderSeq: nextRenderSeq,
      };
      break;
    }
    case 'dismiss-toast': {
      patch = { statusToast: undefined, renderSeq: nextRenderSeq };
      break;
    }
    default: {
      break;
    }
  }

  return patch;
}

export function buildSiteViewModel(body: Body): SiteViewModel {
  return {
    containerSelector: SITE_CONTAINER_SELECTOR,
    language: body.language ?? 'es',
    view: body.view ?? 'landing',
    platform: body.platform ?? 'desktop',
    extensionState: body.extensionState ?? 'not_installed',
    currentVersion: body.currentVersion,
    availableVersion: body.availableVersion,
    isUpdating: body.isUpdating ?? false,
    statusToast: body.statusToast,
    orbState: body.orbState ?? 'speaking',
    activeQuestionIndex: body.activeQuestionIndex ?? 0,
    activeJourneyStep: body.activeJourneyStep ?? 0,
    sidePanelOpen: body.sidePanelOpen ?? true,
    manualRatings: body.manualRatings ?? {},
    chromeStoreUrl: body.chromeStoreUrl ?? resolveStoreUrl(),
    domain: body.domain ?? DEFAULT_SITE_DOMAIN,
    siteEnabled: body.siteEnabled ?? false,
    siteFlagSource: body.siteFlagSource,
    launchBadge: body.launchBadge,
    launchDate: body.launchDate,
    launchCtaUrl: body.launchCtaUrl,
    betaGateEnabled: body.betaGateEnabled ?? false,
    betaAuthorized: body.betaAuthorized ?? false,
    betaUserEmail: body.betaUserEmail,
    betaUserName: body.betaUserName,
    betaHasInviteLink: body.betaHasInviteLink ?? false,
    betaSigningIn: body.betaSigningIn ?? false,
    betaAuthError: body.betaAuthError,
    waitlistSubmitting: body.waitlistSubmitting ?? false,
    waitlistSubmitted: body.waitlistSubmitted ?? false,
    waitlistMessage: body.waitlistMessage,
    waitlistError: body.waitlistError,
  };
}
