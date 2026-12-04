import {
  Uca,
  onDispositionChanged,
  type Cooky,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  ExtensionBridge,
  SignalType as BridgeSignalType,
} from '@nhiko/capability-extension-bridge/pages';
import { bridgeStatusSchema } from '@nhiko/capability-extension-bridge/schema';
import {
  FirebaseRemoteConfig,
  SignalType as RemoteConfigSignalType,
} from '@nhiko/capability-firebase-remote-config/pages';
import { remoteFlagsSchema } from '@nhiko/capability-firebase-remote-config/schema';
import {
  SiteAuth,
  SignalType as SiteAuthSignalType,
} from '@nhiko/capability-site-auth/pages';
import {
  siteAuthStatusSchema,
  waitlistResultSchema,
} from '@nhiko/capability-site-auth/schema';
import {
  SiteView,
  SignalType as SiteViewSignalType,
} from '@nhiko/capability-site-view/pages';
import {
  renderedResultSchema,
  siteEventSchema,
} from '@nhiko/capability-site-view/schema';
import { SITE_TOAST_BY_LANGUAGE } from '../constants.mts';
import {
  buildAuthStatusPatch,
  buildBridgeStatusPatch,
  buildRemoteConfigLoadedPatch,
  buildSiteEventPatch,
  buildSiteViewModel,
  buildWaitlistResultPatch,
} from '../helpers.mts';
import type { Body } from '../types.mts';

/** Root UCA orchestrating the official Nhiko Cloudflare website. */
export class SiteUca extends Uca<Body> {
  static readonly __ID__ = 'site';
  static readonly AIM =
    'Orquestar la web oficial multiplataforma de Nhiko, su orbe O3, la vista de privacidad y la detección/actualización en vivo con Chrome';

  static override disposition: Disposition<Body> = {
    aim: {
      description: SiteUca.AIM,
      body: {} as Body,
    },
    reactTo: [
      BridgeSignalType.STATUS,
      BridgeSignalType.RELOADING,
      BridgeSignalType.OPENED,
      BridgeSignalType.ERROR,
      RemoteConfigSignalType.LOADED,
      SiteAuthSignalType.STATUS,
      SiteAuthSignalType.WAITLIST_RESULT,
      SiteViewSignalType.RENDERED,
      SiteViewSignalType.EVENT,
    ],
    inputs: [
      {
        signal: BridgeSignalType.STATUS,
        type: 'extension-bridge.status.result',
        schema: bridgeStatusSchema,
        description: 'Actualizar estado de plataforma y extensión desde ExtensionBridge',
        handler: SiteUca.prototype.handleBridgeStatus,
      },
      {
        signal: BridgeSignalType.RELOADING,
        type: 'extension-bridge.reloading.result',
        schema: bridgeStatusSchema.partial(),
        description: 'Confirmar que la extensión está aplicando la actualización',
        handler: SiteUca.prototype.handleBridgeReloading,
      },
      {
        signal: BridgeSignalType.OPENED,
        type: 'extension-bridge.opened.result',
        schema: bridgeStatusSchema.partial(),
        description: 'Confirmar apertura de la extensión Nhiko',
        handler: SiteUca.prototype.handleBridgeOpened,
      },
      {
        signal: BridgeSignalType.ERROR,
        type: 'extension-bridge.error.result',
        schema: bridgeStatusSchema.partial(),
        description: 'Gestionar error de comunicación externa con Chrome',
        handler: SiteUca.prototype.handleBridgeError,
      },
      {
        signal: RemoteConfigSignalType.LOADED,
        type: 'firebase-remote-config.loaded.result',
        schema: remoteFlagsSchema,
        description: 'Aplicar estado de activación (site_enabled) desde Firebase Remote Config',
        handler: SiteUca.prototype.handleRemoteConfigLoaded,
      },
      {
        signal: SiteAuthSignalType.STATUS,
        type: 'site-auth.status.result',
        schema: siteAuthStatusSchema,
        description: 'Actualizar estado de autenticación Google OAuth e invitación beta',
        handler: SiteUca.prototype.handleAuthStatus,
      },
      {
        signal: SiteAuthSignalType.WAITLIST_RESULT,
        type: 'site-auth.waitlist-result',
        schema: waitlistResultSchema,
        description: 'Actualizar estado de suscripción en lista de espera beta',
        handler: SiteUca.prototype.handleWaitlistResult,
      },
      {
        signal: SiteViewSignalType.RENDERED,
        type: 'site-view.rendered.result',
        schema: renderedResultSchema,
        description: 'Confirmar renderizado de la web oficial en el DOM',
        handler: SiteUca.prototype.handleSiteRendered,
      },
      {
        signal: SiteViewSignalType.EVENT,
        type: 'site-view.event.payload',
        schema: siteEventSchema,
        description: 'Procesar interacciones del usuario sobre la web oficial',
        handler: SiteUca.prototype.handleSiteEvent,
      },
    ],
    outputs: [],
  };

  public constructor(id: string = SiteUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(ExtensionBridge),
      this.addToCatalog(FirebaseRemoteConfig),
      this.addToCatalog(SiteAuth),
      this.addToCatalog(SiteView),
    ];
  }

  private handleBridgeStatus(signal: Signal): void {
    const parsed = bridgeStatusSchema.safeParse(this.extractPayload(signal.value));
    if (parsed.success) {
      const currentBody = this.body ?? {};
      const patch = buildBridgeStatusPatch(currentBody, parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleBridgeReloading(_signal: Signal): void {
    const currentBody = this.body ?? {};
    const lang = currentBody.language ?? 'es';
    const copy = SITE_TOAST_BY_LANGUAGE[lang];
    const nextRenderSeq = (currentBody.renderSeq ?? 0) + 1;
    this.updateDisposition({
      isUpdating: false,
      extensionState: 'no_update',
      currentVersion: currentBody.availableVersion ?? currentBody.currentVersion,
      availableVersion: undefined,
      statusToast: copy.upToDate,
      renderSeq: nextRenderSeq,
    });
  }

  private handleBridgeOpened(_signal: Signal): void {
    const currentBody = this.body ?? {};
    const lang = currentBody.language ?? 'es';
    const copy = SITE_TOAST_BY_LANGUAGE[lang];
    const nextRenderSeq = (currentBody.renderSeq ?? 0) + 1;
    this.updateDisposition({
      statusToast: copy.appOpened,
      renderSeq: nextRenderSeq,
    });
  }

  private handleBridgeError(_signal: Signal): void {
    const currentBody = this.body ?? {};
    const lang = currentBody.language ?? 'es';
    const copy = SITE_TOAST_BY_LANGUAGE[lang];
    const nextRenderSeq = (currentBody.renderSeq ?? 0) + 1;
    this.updateDisposition({
      isUpdating: false,
      statusToast: copy.bridgeUnavailable,
      renderSeq: nextRenderSeq,
    });
  }

  private handleRemoteConfigLoaded(signal: Signal): void {
    const raw = this.extractPayload(signal.value);
    const parsed = remoteFlagsSchema.safeParse(raw);
    if (parsed.success) {
      const currentBody = this.body ?? {};
      const patch = buildRemoteConfigLoadedPatch(currentBody, parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleAuthStatus(signal: Signal): void {
    const raw = this.extractPayload(signal.value);
    const parsed = siteAuthStatusSchema.safeParse(raw);
    if (parsed.success) {
      const currentBody = this.body ?? {};
      const patch = buildAuthStatusPatch(currentBody, parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleWaitlistResult(signal: Signal): void {
    const raw = this.extractPayload(signal.value);
    const parsed = waitlistResultSchema.safeParse(raw);
    if (parsed.success) {
      const currentBody = this.body ?? {};
      const patch = buildWaitlistResultPatch(currentBody, parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleSiteRendered(_signal: Signal): void {
    // Render confirmation acknowledged without side-effect loops.
  }

  private handleSiteEvent(signal: Signal): void {
    const parsed = siteEventSchema.safeParse(this.extractPayload(signal.value));
    const currentBody = this.body ?? {};
    const patch = parsed.success
      ? buildSiteEventPatch(currentBody, parsed.data)
      : {};
    if (Object.keys(patch).length > 0) {
      this.updateDisposition(patch);
    }
  }

  @onDispositionChanged<number>('renderSeq')
  private onRenderSequenceChanged(seq: number): void {
    if (seq > 0) {
      const currentBody = this.body ?? {};
      const viewModel = buildSiteViewModel(currentBody);
      this.pulse(SiteViewSignalType.RENDER, viewModel);
    }
  }

  @onDispositionChanged<number>('bridgeActionSeq')
  private onBridgeActionSequenceChanged(seq: number): void {
    const currentBody = this.body ?? {};
    let targetSignal: BridgeSignalType | undefined;
    switch (seq > 0 ? currentBody.bridgeAction : undefined) {
      case 'check-update': {
        targetSignal = BridgeSignalType.CHECK_UPDATE;
        break;
      }
      case 'apply-update': {
        targetSignal = BridgeSignalType.APPLY_UPDATE;
        break;
      }
      case 'open-app': {
        targetSignal = BridgeSignalType.OPEN_APP;
        break;
      }
      default: {
        break;
      }
    }
    if (targetSignal) {
      this.pulse(targetSignal, {});
    }
  }

  @onDispositionChanged<number>('configFetchSeq')
  private onConfigFetchSequenceChanged(seq: number): void {
    if (seq > 0) {
      this.pulse(RemoteConfigSignalType.FETCH, { forceRefresh: true });
    }
  }

  @onDispositionChanged<number>('authActionSeq')
  private onAuthActionSequenceChanged(seq: number): void {
    const currentBody = this.body ?? {};
    let targetSignal: SiteAuthSignalType | undefined;
    let payload: Record<string, unknown> = {};
    switch (seq > 0 ? currentBody.authAction : undefined) {
      case 'sign-in': {
        targetSignal = SiteAuthSignalType.SIGN_IN;
        payload = { inviteCode: currentBody.authInviteCode };
        break;
      }
      case 'sign-out': {
        targetSignal = SiteAuthSignalType.SIGN_OUT;
        break;
      }
      case 'join-waitlist': {
        targetSignal = SiteAuthSignalType.JOIN_WAITLIST;
        const source =
          currentBody.betaGateEnabled && !currentBody.betaAuthorized
            ? 'beta_gate'
            : 'launch';
        payload = {
          email: currentBody.waitlistEmail ?? '',
          language: currentBody.language ?? 'es',
          source,
        };
        break;
      }
      default: {
        break;
      }
    }
    if (targetSignal) {
      this.pulse(targetSignal, payload);
    }
  }
}

export { SignalType, DataType } from '../types.mts';
export { siteBodySchema } from '../schema.mts';
