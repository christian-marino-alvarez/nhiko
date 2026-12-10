import {
  Capability,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  captureAndStripInviteParam,
  fetchBetaSessionAsync,
  performBetaSignOutAsync,
  performGoogleBetaSignInAsync,
  submitBetaWaitlistAsync,
} from '../helpers.mts';
import {
  bodySchema,
  signInRequestSchema,
  signOutRequestSchema,
  siteAuthStatusSchema,
  waitlistRequestSchema,
  waitlistResultSchema,
} from '../schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type SiteAuthStatus,
  type WaitlistRequest,
  type WaitlistResult,
} from '../types.mts';

interface SiteAuthRuntime {
  linkInviteCode?: string;
  inFlight?: Promise<void>;
  waitlistInFlight?: Promise<void>;
  lastEventTimestamp?: number;
}

const SITE_AUTH_RUNTIME = new WeakMap<SiteAuth, SiteAuthRuntime>();

/** Leaf capability handling Google OAuth and beta invite-link session verification. */
export class SiteAuth extends Capability<Body> {
  static readonly __ID__ = 'site-auth';
  static readonly AIM =
    'Gestionar acceso OAuth con Google y validación de enlace o código de invitación beta contra el Worker de Cloudflare';

  static override disposition: Disposition<Body> = {
    aim: {
      description: SiteAuth.AIM,
      body: {
        pendingStatus: null,
        pendingWaitlistResult: null,
      },
    },
    reactTo: [SignalType.SIGN_IN, SignalType.SIGN_OUT, SignalType.JOIN_WAITLIST],
    inputs: [
      {
        signal: SignalType.SIGN_IN,
        type: DataType.SIGN_IN_REQUEST,
        schema: signInRequestSchema,
        description: 'Iniciar sesión con Google OAuth validando código o link de invitación',
        handler: SiteAuth.prototype.handleSignIn,
      },
      {
        signal: SignalType.SIGN_OUT,
        type: DataType.SIGN_OUT_REQUEST,
        schema: signOutRequestSchema,
        description: 'Cerrar sesión beta activa',
        handler: SiteAuth.prototype.handleSignOut,
      },
      {
        signal: SignalType.JOIN_WAITLIST,
        type: DataType.WAITLIST_REQUEST,
        schema: waitlistRequestSchema,
        description: 'Registrar correo en la lista de espera beta',
        handler: SiteAuth.prototype.handleJoinWaitlist,
      },
    ],
    outputs: [
      {
        signal: SignalType.STATUS,
        type: DataType.STATUS,
        schema: siteAuthStatusSchema,
        description: 'Estado actual de autenticación y autorización beta',
      },
      {
        signal: SignalType.WAITLIST_RESULT,
        type: DataType.WAITLIST_RESULT,
        schema: waitlistResultSchema,
        description: 'Resultado del registro en lista de espera beta',
      },
    ],
  };

  constructor(id: string = SiteAuth.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    const rt = this.getRuntime();
    const captured = captureAndStripInviteParam();
    if (captured) {
      rt.linkInviteCode = captured;
    }
    queueMicrotask(() => {
      this.startSessionCheck();
    });
  }

  public override denervate(): void {
    SITE_AUTH_RUNTIME.delete(this);
    super.denervate();
  }

  private handleSignIn(signal: Signal): void {
    const raw = this.extractPayload(signal.value);
    const parsed = signInRequestSchema.safeParse(raw);
    const providedCode = parsed.success ? (parsed.data.inviteCode ?? '').trim() : '';
    const rt = this.getRuntime();
    const effectiveCode = providedCode.length > 0 ? providedCode : (rt.linkInviteCode ?? '');
    if (!rt.inFlight) {
      const task = this.executeSignIn(rt, effectiveCode);
      rt.inFlight = task;
    }
  }

  private handleSignOut(_signal: Signal): void {
    const rt = this.getRuntime();
    if (!rt.inFlight) {
      const task = this.executeSignOut(rt);
      rt.inFlight = task;
    }
  }

  private handleJoinWaitlist(signal: Signal): void {
    const raw = this.extractPayload(signal.value);
    const parsed = waitlistRequestSchema.safeParse(raw);
    const rt = this.getRuntime();
    if (parsed.success && !rt.waitlistInFlight) {
      const task = this.executeJoinWaitlist(rt, parsed.data);
      rt.waitlistInFlight = task;
    }
  }

  private getRuntime(): SiteAuthRuntime {
    let rt = SITE_AUTH_RUNTIME.get(this);
    if (!rt) {
      rt = {};
      SITE_AUTH_RUNTIME.set(this, rt);
    }
    return rt;
  }

  private startSessionCheck(): void {
    const rt = this.getRuntime();
    if (!rt.inFlight) {
      const task = this.executeSessionCheck(rt);
      rt.inFlight = task;
    }
  }

  private async executeSessionCheck(rt: SiteAuthRuntime): Promise<void> {
    try {
      const hasLink = Boolean(rt.linkInviteCode);
      const status = await fetchBetaSessionAsync(hasLink);
      if (status.authorized) {
        rt.linkInviteCode = undefined;
      }
      this.commitStatus(rt, status);
    } finally {
      rt.inFlight = undefined;
    }
  }

  private async executeSignIn(rt: SiteAuthRuntime, inviteCode: string): Promise<void> {
    try {
      const hasLink = Boolean(rt.linkInviteCode);
      const status = await performGoogleBetaSignInAsync(inviteCode, hasLink);
      if (status.authorized) {
        rt.linkInviteCode = undefined;
      }
      this.commitStatus(rt, status);
    } finally {
      rt.inFlight = undefined;
    }
  }

  private async executeSignOut(rt: SiteAuthRuntime): Promise<void> {
    try {
      const hasLink = Boolean(rt.linkInviteCode);
      const status = await performBetaSignOutAsync(hasLink);
      this.commitStatus(rt, status);
    } finally {
      rt.inFlight = undefined;
    }
  }

  private async executeJoinWaitlist(
    rt: SiteAuthRuntime,
    request: WaitlistRequest,
  ): Promise<void> {
    try {
      const result = await submitBetaWaitlistAsync(
        request.email,
        request.language ?? 'es',
        request.source ?? 'launch',
      );
      this.commitWaitlistResult(rt, result);
    } finally {
      rt.waitlistInFlight = undefined;
    }
  }

  private nextUniqueTimestamp(rt: SiteAuthRuntime): number {
    const now = Date.now();
    const prev = rt.lastEventTimestamp ?? 0;
    const next = now > prev ? now : prev + 1;
    rt.lastEventTimestamp = next;
    return next;
  }

  private buildClearedOutputSlotsPatch(): Partial<Body> {
    return {
      pendingStatus: null,
      pendingWaitlistResult: null,
    };
  }

  private commitStatus(rt: SiteAuthRuntime, status: SiteAuthStatus): void {
    const cleared = this.buildClearedOutputSlotsPatch();
    const timestamp = this.nextUniqueTimestamp(rt);
    this.updateDisposition({
      ...cleared,
      pendingStatus: { ...status, timestamp },
    });
  }

  private commitWaitlistResult(rt: SiteAuthRuntime, result: WaitlistResult): void {
    const cleared = this.buildClearedOutputSlotsPatch();
    const timestamp = this.nextUniqueTimestamp(rt);
    this.updateDisposition({
      ...cleared,
      pendingWaitlistResult: { ...result, timestamp },
    });
  }

  @onDispositionPresent<SiteAuthStatus>('pendingStatus')
  private onStatusPresent(status: SiteAuthStatus): void {
    this.pulse(SignalType.STATUS, status);
  }

  @onDispositionPresent<WaitlistResult>('pendingWaitlistResult')
  private onWaitlistResultPresent(result: WaitlistResult): void {
    this.pulse(SignalType.WAITLIST_RESULT, result);
  }
}

export { SignalType, DataType } from '../types.mts';
export { bodySchema };
