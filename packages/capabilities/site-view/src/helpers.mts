import {
  NHIKO_LOGO_SVG,
  SIDE_PANEL_SAMPLE_PROPERTIES,
  SITE_COPY_BY_LANGUAGE,
  SITE_SUPPORT_EMAIL,
} from './constants.mts';
import type { OrbState, SiteViewModel } from './types.mts';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildBetaNavControlsHtml(model: SiteViewModel): string {
  let html = '';
  if (model.betaGateEnabled && model.betaAuthorized) {
    const bg = SITE_COPY_BY_LANGUAGE[model.language].betaGate;
    const identity = model.betaUserName || model.betaUserEmail || 'Beta';
    html = `<span class="nhiko-beta-user-pill">${escapeHtml(identity)}</span>
      <button type="button" class="nhiko-nav-btn" data-site-action="beta-sign-out">${escapeHtml(bg.signOut)}</button>`;
  }
  return html;
}

function buildNavbarHtml(model: SiteViewModel): string {
  const copy = SITE_COPY_BY_LANGUAGE[model.language];
  const advisorActive = model.view === 'landing' ? ' is-active' : '';
  const privacyActive = model.view === 'privacy' ? ' is-active' : '';
  const esActive = model.language === 'es' ? ' is-active' : '';
  const enActive = model.language === 'en' ? ' is-active' : '';
  const homeNavLabel = model.siteEnabled
    ? copy.navAdvisor
    : copy.launchPage.navLaunch;
  const betaControls = buildBetaNavControlsHtml(model);

  return `<div class="nhiko-nav-wrap">
    <nav class="nhiko-nav" aria-label="Nhiko">
      <button type="button" class="nhiko-brand" data-site-action="navigate-view" data-site-value="landing">
        <span class="nhiko-brand-logo">${NHIKO_LOGO_SVG}</span>
        <span>nhiko</span>
      </button>
      <div class="nhiko-nav-links">
        <button type="button" class="nhiko-nav-btn${advisorActive}" data-site-action="navigate-view" data-site-value="landing">${escapeHtml(homeNavLabel)}</button>
        <button type="button" class="nhiko-nav-btn${privacyActive}" data-site-action="navigate-view" data-site-value="privacy">${escapeHtml(copy.navPrivacy)}</button>
        ${betaControls}
      </div>
      <div class="nhiko-lang-toggle" role="group" aria-label="Language">
        <button type="button" class="nhiko-lang-btn${esActive}" data-site-action="switch-language" data-site-value="es">ES</button>
        <button type="button" class="nhiko-lang-btn${enActive}" data-site-action="switch-language" data-site-value="en">EN</button>
      </div>
    </nav>
  </div>`;
}

function buildToastHtml(model: SiteViewModel): string {
  let html = '';
  if (model.statusToast) {
    const escaped = escapeHtml(model.statusToast);
    html = `<div class="nhiko-toast" role="status">
      <span>${escaped}</span>
      <button type="button" class="nhiko-toast-close" data-site-action="dismiss-toast" aria-label="Cerrar">✕</button>
    </div>`;
  }
  return html;
}

function buildInstallCtaHtml(model: SiteViewModel): string {
  const copy = SITE_COPY_BY_LANGUAGE[model.language];
  let html = '';

  if (model.platform !== 'desktop') {
    const mobileStoreHref = escapeHtml(model.chromeStoreUrl);
    html = `<div class="nhiko-cta-row">
      <button type="button" class="nhiko-btn-primary" data-site-action="install-mobile">${escapeHtml(copy.ctaMobile)}</button>
      <a class="nhiko-btn-secondary" href="${mobileStoreHref}" target="_blank" rel="noopener noreferrer" data-site-action="install-chrome">${escapeHtml(copy.ctaDesktop)}</a>
    </div>`;
  } else {
    html = buildDesktopExtensionCtaHtml(model);
  }

  return html;
}

function buildDesktopExtensionCtaHtml(model: SiteViewModel): string {
  const copy = SITE_COPY_BY_LANGUAGE[model.language];
  const storeHref = escapeHtml(model.chromeStoreUrl);
  let html = '';

  switch (model.extensionState) {
    case 'update_available': {
      const targetVer = model.availableVersion ?? 'nueva';
      const applyLabel = model.isUpdating ? copy.ctaUpdating : copy.ctaApplyUpdate;
      html = `<div class="nhiko-cta-row">
        <button type="button" class="nhiko-btn-gold" data-site-action="apply-update">${escapeHtml(applyLabel)} (v${escapeHtml(targetVer)})</button>
        <button type="button" class="nhiko-btn-secondary" data-site-action="open-app">${escapeHtml(copy.ctaOpenApp)}</button>
      </div>`;
      break;
    }
    case 'no_update':
    case 'throttled': {
      const currentVer = model.currentVersion ?? '1.0.0';
      html = `<div class="nhiko-cta-row">
        <span class="nhiko-pill">${escapeHtml(copy.installedLabel)} v${escapeHtml(currentVer)} · ${escapeHtml(copy.upToDateLabel)}</span>
        <button type="button" class="nhiko-btn-primary" data-site-action="open-app">${escapeHtml(copy.ctaOpenApp)}</button>
        <button type="button" class="nhiko-btn-secondary" data-site-action="check-update">${escapeHtml(copy.ctaCheckUpdate)}</button>
      </div>`;
      break;
    }
    default: {
      html = `<div class="nhiko-cta-row">
        <a class="nhiko-btn-primary" href="${storeHref}" target="_blank" rel="noopener noreferrer" data-site-action="install-chrome">${escapeHtml(copy.ctaInstallChrome)}</a>
        <button type="button" class="nhiko-btn-secondary" data-site-action="install-mobile">${escapeHtml(copy.ctaMobile)}</button>
      </div>`;
      break;
    }
  }

  return html;
}

function buildOrbControlsHtml(model: SiteViewModel): string {
  const copy = SITE_COPY_BY_LANGUAGE[model.language];
  const states: OrbState[] = ['idle', 'listening', 'thinking', 'speaking'];
  const buttons = states.map((st) => {
    const active = model.orbState === st ? ' is-active' : '';
    const label = escapeHtml(copy.orbStates[st].label);
    return `<button type="button" class="nhiko-orb-btn${active}" data-orb="${st}" data-site-action="select-orb-state" data-site-value="${st}">${label}</button>`;
  });
  return `<div class="nhiko-orb-controls">${buttons.join('')}</div>`;
}

function buildHeroHtml(model: SiteViewModel): string {
  const copy = SITE_COPY_BY_LANGUAGE[model.language];
  const pillsHtml = copy.trustPills
    .map((pill) => `<span class="nhiko-pill">${escapeHtml(pill)}</span>`)
    .join('');
  const activePhrase = escapeHtml(copy.orbStates[model.orbState].phrase);
  const orbControlsHtml = buildOrbControlsHtml(model);
  const ctaHtml = buildInstallCtaHtml(model);

  return `<section class="nhiko-hero">
    <div class="nhiko-cta-row">${pillsHtml}</div>
    <h1 class="nhiko-h1"><span class="nhiko-brand-accent">Nhiko</span>${escapeHtml(copy.h1Suffix)}</h1>
    <p class="nhiko-lead">${escapeHtml(copy.heroLead)}</p>
    ${ctaHtml}
    <div class="nhiko-orb-stage">
      <canvas class="nhiko-orb-canvas" data-nhiko-orb="true"></canvas>
      <div class="nhiko-orb-logo">${NHIKO_LOGO_SVG}</div>
    </div>
    ${orbControlsHtml}
    <div class="nhiko-pill">${activePhrase}</div>
    <p class="nhiko-muted">${escapeHtml(copy.multiplatformHint)}</p>
  </section>`;
}

function buildQuestionsCardHtml(model: SiteViewModel): string {
  const copy = SITE_COPY_BY_LANGUAGE[model.language];
  const clampedIdx = Math.min(Math.max(model.activeQuestionIndex, 0), copy.questions.length - 1);
  const activeItem = copy.questions[clampedIdx];
  const questionButtons = copy.questions
    .map((item, idx) => {
      const active = idx === clampedIdx ? ' is-active' : '';
      return `<button type="button" class="nhiko-q-btn${active}" data-site-action="select-question" data-site-numeric="${idx}">${escapeHtml(item.q)}</button>`;
    })
    .join('');

  return `<article class="nhiko-card nhiko-section-pad">
    <div class="nhiko-eyebrow">${escapeHtml(copy.questionsEyebrow)}</div>
    <h2 class="nhiko-h2">${escapeHtml(copy.questionsTitle)}</h2>
    <p class="nhiko-muted">${escapeHtml(copy.questionsLead)}</p>
    <div class="nhiko-q-list">${questionButtons}</div>
    <div class="nhiko-answer-box">
      <strong class="nhiko-brand-accent">Nhiko:</strong> ${escapeHtml(activeItem.a)}
    </div>
  </article>`;
}

function buildStarsRowHtml(
  propId: string,
  autoStars: number,
  manualRatings: Record<string, number>,
): string {
  const manualRating = manualRatings[propId];
  const activeStars = manualRating ?? autoStars;
  const safePropId = escapeHtml(propId);
  let starsHtml = '';
  for (let i = 1; i <= 5; i += 1) {
    const filled = i <= activeStars ? ' is-filled' : '';
    starsHtml += `<button type="button" class="nhiko-star-btn${filled}" data-site-action="rate-property" data-site-value="${safePropId}" data-site-numeric="${i}" aria-label="${i} estrellas">★</button>`;
  }
  const resetBtn =
    manualRating !== undefined
      ? `<button type="button" class="nhiko-chip" data-site-action="reset-rating" data-site-value="${safePropId}">↺ Auto</button>`
      : '';
  return `<div style="display:flex;align-items:center;gap:6px;"><span>${starsHtml}</span>${resetBtn}</div>`;
}

function buildSidePanelCardHtml(model: SiteViewModel): string {
  const copy = SITE_COPY_BY_LANGUAGE[model.language];
  const toggleLabel = model.sidePanelOpen
    ? copy.sidePanelToggleOpen
    : copy.sidePanelToggleClosed;

  let bodyHtml = `<div style="padding:18px;font-size:13px;color:rgba(20,33,61,0.7);">${escapeHtml(copy.sidePanelClosedHint)}</div>`;
  if (model.sidePanelOpen) {
    const cards = SIDE_PANEL_SAMPLE_PROPERTIES.map((prop) => {
      const highlightCls = prop.highlighted ? ' is-highlighted' : '';
      const title = escapeHtml(prop.title[model.language]);
      const meta = escapeHtml(prop.meta[model.language]);
      const starsRow = buildStarsRowHtml(prop.id, prop.autoStars, model.manualRatings);
      const chips = prop.chips[model.language]
        .map((chip) => `<span class="nhiko-chip${chip.ok ? '' : ' is-warn'}">${escapeHtml(chip.label)}</span>`)
        .join('');
      return `<div class="nhiko-prop-card${highlightCls}">
        <div class="nhiko-row-between">
          <div>
            <div style="font-size:13px;font-weight:700;">${title}</div>
            <div style="font-size:12px;color:rgba(20,33,61,0.66);">${escapeHtml(prop.price)} · ${meta}</div>
          </div>
          <span class="nhiko-count-badge">${prop.matchScore}%</span>
        </div>
        <div class="nhiko-row-between">
          ${starsRow}
          <div style="display:flex;flex-wrap:wrap;gap:4px;">${chips}</div>
        </div>
      </div>`;
    }).join('');
    bodyHtml = `<div class="nhiko-prop-list">${cards}</div>`;
  }

  return `<article class="nhiko-card nhiko-section-pad">
    <div class="nhiko-row-between" style="margin-bottom:10px;">
      <div>
        <div class="nhiko-eyebrow">${escapeHtml(copy.sidePanelEyebrow)}</div>
        <h2 class="nhiko-h2" style="margin-bottom:2px;">${escapeHtml(copy.sidePanelTitle)}</h2>
      </div>
      <button type="button" class="nhiko-pill" data-site-action="toggle-side-panel">${escapeHtml(toggleLabel)}</button>
    </div>
    <div class="nhiko-sidepanel-shell">
      <div class="nhiko-sidepanel-head">
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="nhiko-brand-logo" style="width:24px;height:24px;">${NHIKO_LOGO_SVG}</span>
          <div>
            <div style="font-size:13px;font-weight:700;">${escapeHtml(copy.sidePanelHeader)} <span class="nhiko-count-badge">3</span></div>
            <div style="font-size:12px;color:rgba(20,33,61,0.62);">${escapeHtml(copy.sidePanelSub)}</div>
          </div>
        </div>
      </div>
      ${bodyHtml}
    </div>
  </article>`;
}

function buildJourneySectionHtml(model: SiteViewModel): string {
  const copy = SITE_COPY_BY_LANGUAGE[model.language];
  const clamped = Math.min(Math.max(model.activeJourneyStep, 0), copy.journeySteps.length - 1);
  const current = copy.journeySteps[clamped];
  const stepButtons = copy.journeySteps
    .map((step, idx) => {
      const active = idx === clamped ? ' is-active' : '';
      return `<button type="button" class="nhiko-step-btn${active}" data-site-action="select-journey" data-site-numeric="${idx}">${escapeHtml(step.short)}</button>`;
    })
    .join('');

  return `<section class="nhiko-card nhiko-section-pad">
    <div class="nhiko-eyebrow">${escapeHtml(copy.journeyEyebrow)}</div>
    <h2 class="nhiko-h2">${escapeHtml(copy.journeyTitle)}</h2>
    <div class="nhiko-grid-4" style="margin-top:14px;">${stepButtons}</div>
    <div class="nhiko-answer-box">
      <div style="font-weight:700;margin-bottom:4px;">${escapeHtml(current.title)}</div>
      <div style="color:rgba(20,33,61,0.78);">${escapeHtml(current.desc)}</div>
    </div>
  </section>`;
}

function buildPrivacySummaryBannerHtml(model: SiteViewModel): string {
  const copy = SITE_COPY_BY_LANGUAGE[model.language];
  return `<section class="nhiko-card nhiko-section-pad">
    <div class="nhiko-row-between">
      <div style="max-width:680px;">
        <h2 class="nhiko-h2">${escapeHtml(copy.privacySummaryTitle)}</h2>
        <p class="nhiko-muted">${escapeHtml(copy.privacySummaryDesc)}</p>
      </div>
      <button type="button" class="nhiko-btn-primary" data-site-action="navigate-view" data-site-value="privacy">${escapeHtml(copy.privacyBtn)}</button>
    </div>
  </section>`;
}

function buildPrivacyPageHtml(model: SiteViewModel): string {
  const p = SITE_COPY_BY_LANGUAGE[model.language].privacyPage;
  const localList = p.localItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('');
  const oauthList = p.oauthItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('');

  return `<section class="nhiko-hero" style="text-align:left;align-items:flex-start;">
      <span class="nhiko-pill">${escapeHtml(p.eyebrow)}</span>
      <h1 class="nhiko-h1" style="max-width:900px;">${escapeHtml(p.title)}</h1>
      <p class="nhiko-lead">${escapeHtml(p.lead)}</p>
    </section>
    <div class="nhiko-grid-2">
      <article class="nhiko-card nhiko-section-pad">
        <div class="nhiko-eyebrow">100% Local</div>
        <h2 class="nhiko-h2">${escapeHtml(p.localTitle)}</h2>
        <ul style="padding-left:18px;margin:10px 0 0;line-height:1.7;font-size:13px;">${localList}</ul>
      </article>
      <article class="nhiko-card nhiko-section-pad">
        <div class="nhiko-eyebrow">${escapeHtml(p.authEyebrow)}</div>
        <h2 class="nhiko-h2">${escapeHtml(p.oauthTitle)}</h2>
        <ul style="padding-left:18px;margin:10px 0 0;line-height:1.7;font-size:13px;">${oauthList}</ul>
      </article>
    </div>
    <div>
      <button type="button" class="nhiko-btn-primary" data-site-action="navigate-view" data-site-value="landing">← ${escapeHtml(p.backBtn)}</button>
    </div>`;
}

function buildLaunchPillarsHtml(model: SiteViewModel): string {
  const lp = SITE_COPY_BY_LANGUAGE[model.language].launchPage;
  const itemsHtml = lp.pillars
    .map(
      (pillar) => `<article class="nhiko-card nhiko-section-pad nhiko-launch-pillar">
        <div class="nhiko-eyebrow">${escapeHtml(pillar.eyebrow)}</div>
        <h2 class="nhiko-h2" style="font-size:18px;">${escapeHtml(pillar.title)}</h2>
        <p class="nhiko-muted">${escapeHtml(pillar.desc)}</p>
      </article>`,
    )
    .join('');
  return `<section class="nhiko-grid-3">${itemsHtml}</section>`;
}

function buildLaunchCtaHtml(model: SiteViewModel): string {
  const lp = SITE_COPY_BY_LANGUAGE[model.language].launchPage;
  let html = '';
  if (model.launchCtaUrl) {
    const safeUrl = escapeHtml(model.launchCtaUrl);
    html = `<div class="nhiko-cta-row">
      <a class="nhiko-btn-primary" href="${safeUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(lp.ctaEarlyAccess)}</a>
      <button type="button" class="nhiko-btn-secondary" data-site-action="check-launch-status">${escapeHtml(lp.ctaCheckStatus)}</button>
      <button type="button" class="nhiko-btn-secondary" data-site-action="navigate-view" data-site-value="privacy">${escapeHtml(lp.ctaPrivacy)}</button>
    </div>`;
  } else {
    html = `<div class="nhiko-cta-row">
      <button type="button" class="nhiko-btn-primary" data-site-action="check-launch-status">${escapeHtml(lp.ctaCheckStatus)}</button>
      <button type="button" class="nhiko-btn-secondary" data-site-action="navigate-view" data-site-value="privacy">${escapeHtml(lp.ctaPrivacy)}</button>
    </div>`;
  }
  return html;
}

function buildWaitlistBodyHtml(model: SiteViewModel): string {
  const wl = SITE_COPY_BY_LANGUAGE[model.language].waitlist;
  const buttonLabel = model.waitlistSubmitting ? wl.ctaSubmitting : wl.ctaSubmit;
  const disabledAttr = model.waitlistSubmitting ? ' disabled' : '';
  let bodyHtml = '';

  if (model.waitlistSubmitted && model.waitlistMessage) {
    bodyHtml = `<div class="nhiko-waitlist-success" role="status">${escapeHtml(model.waitlistMessage)}</div>`;
  } else {
    const errorHtml = model.waitlistError
      ? `<div class="nhiko-beta-error" role="alert">${escapeHtml(model.waitlistError)}</div>`
      : '';
    bodyHtml = `<form data-site-form="join-waitlist" data-site-action="join-waitlist">
      <div class="nhiko-waitlist-row">
        <input id="nhiko-waitlist-email-input" class="nhiko-beta-input" type="email" required autocomplete="email" placeholder="${escapeHtml(wl.emailPlaceholder)}" />
        <button type="submit" class="nhiko-btn-gold"${disabledAttr}>${escapeHtml(buttonLabel)}</button>
      </div>
      ${errorHtml}
    </form>`;
  }

  return bodyHtml;
}

function buildWaitlistFormHtml(
  model: SiteViewModel,
  source: 'launch' | 'beta_gate',
): string {
  const wl = SITE_COPY_BY_LANGUAGE[model.language].waitlist;
  const title = source === 'beta_gate' ? wl.betaTitle : wl.launchTitle;
  const bodyHtml = buildWaitlistBodyHtml(model);

  return `<div class="nhiko-card nhiko-waitlist-card">
    <strong style="font-size:15px;color:#14213D;">${escapeHtml(title)}</strong>
    <p class="nhiko-waitlist-hint">${escapeHtml(wl.betaSubtitle)}</p>
    ${bodyHtml}
  </div>`;
}

function buildLaunchLandingHtml(model: SiteViewModel): string {
  const copy = SITE_COPY_BY_LANGUAGE[model.language];
  const lp = copy.launchPage;
  const badgeText = model.launchBadge ? model.launchBadge : lp.badgeFallback;
  const datePillHtml = model.launchDate
    ? `<span class="nhiko-pill">${escapeHtml(model.launchDate)}</span>`
    : '';
  const orbControlsHtml = buildOrbControlsHtml(model);
  const ctaHtml = buildLaunchCtaHtml(model);
  const waitlistHtml = buildWaitlistFormHtml(model, 'launch');
  const activePhrase = escapeHtml(copy.orbStates[model.orbState].phrase);
  const pillarsHtml = buildLaunchPillarsHtml(model);

  return `<section class="nhiko-hero">
      <div class="nhiko-launch-badge-row">
        <span class="nhiko-pill">${escapeHtml(badgeText)}</span>
        ${datePillHtml}
      </div>
      <h1 class="nhiko-h1"><span class="nhiko-brand-accent">Nhiko</span>${escapeHtml(lp.h1Suffix)}</h1>
      <p class="nhiko-lead">${escapeHtml(lp.lead)}</p>
      ${waitlistHtml}
      ${ctaHtml}
      <div class="nhiko-orb-stage">
        <canvas class="nhiko-orb-canvas" data-nhiko-orb="true"></canvas>
        <div class="nhiko-orb-logo">${NHIKO_LOGO_SVG}</div>
      </div>
      ${orbControlsHtml}
      <p class="nhiko-muted">${escapeHtml(lp.orbHint)}</p>
      <div class="nhiko-pill">${activePhrase}</div>
    </section>
    ${pillarsHtml}`;
}

function buildBetaGateHtml(model: SiteViewModel): string {
  const bg = SITE_COPY_BY_LANGUAGE[model.language].betaGate;
  const inviteFieldHtml = model.betaHasInviteLink
    ? `<span class="nhiko-pill">${escapeHtml(bg.inviteDetected)}</span>`
    : `<label style="text-align:left;font-size:12px;font-weight:700;color:#14213D;" for="nhiko-beta-invite-input">${escapeHtml(bg.inputLabel)}</label>
       <input id="nhiko-beta-invite-input" class="nhiko-beta-input" type="password" autocomplete="off" placeholder="${escapeHtml(bg.inputPlaceholder)}" />`;
  const errorHtml = model.betaAuthError
    ? `<div class="nhiko-beta-error" role="alert">${escapeHtml(model.betaAuthError)}</div>`
    : '';
  const signInLabel = model.betaSigningIn ? bg.ctaSigningIn : bg.ctaSignIn;
  const disabledAttr = model.betaSigningIn ? ' disabled' : '';
  const waitlistBodyHtml = buildWaitlistBodyHtml(model);

  return `<section class="nhiko-hero">
    <span class="nhiko-pill">${escapeHtml(bg.badge)}</span>
    <h1 class="nhiko-h1"><span class="nhiko-brand-accent">Nhiko</span>${escapeHtml(bg.h1Suffix)}</h1>
    <p class="nhiko-lead">${escapeHtml(bg.lead)}</p>
    <div class="nhiko-card nhiko-beta-unified-card">
      <div class="nhiko-beta-section">
        <label style="text-align:left;font-size:12px;font-weight:700;color:#14213D;" for="nhiko-waitlist-email-input">${escapeHtml(bg.emailSectionLabel)}</label>
        ${waitlistBodyHtml}
      </div>
      <div class="nhiko-beta-divider"><span>${escapeHtml(bg.dividerText)}</span></div>
      <form class="nhiko-beta-section" data-site-form="beta-sign-in" data-site-action="beta-sign-in">
        ${inviteFieldHtml}
        ${errorHtml}
        <button type="submit" class="nhiko-btn-primary"${disabledAttr}>${escapeHtml(signInLabel)}</button>
      </form>
    </div>
    <div class="nhiko-orb-stage">
      <canvas class="nhiko-orb-canvas" data-nhiko-orb="true"></canvas>
      <div class="nhiko-orb-logo">${NHIKO_LOGO_SVG}</div>
    </div>
    <div class="nhiko-cta-row">
      <button type="button" class="nhiko-btn-secondary" data-site-action="navigate-view" data-site-value="privacy">${escapeHtml(bg.ctaPrivacy)}</button>
    </div>
  </section>`;
}

function buildLiveLandingHtml(model: SiteViewModel): string {
  const hero = buildHeroHtml(model);
  const questions = buildQuestionsCardHtml(model);
  const sidePanel = buildSidePanelCardHtml(model);
  const journey = buildJourneySectionHtml(model);
  const privacyBanner = buildPrivacySummaryBannerHtml(model);
  return `${hero}
    <div class="nhiko-grid-2">${questions}${sidePanel}</div>
    ${journey}
    ${privacyBanner}`;
}

function resolveNonPrivacyBodyHtml(model: SiteViewModel): string {
  let html = '';
  if (model.betaGateEnabled && !model.betaAuthorized) {
    html = buildBetaGateHtml(model);
  } else {
    html = model.siteEnabled
      ? buildLiveLandingHtml(model)
      : buildLaunchLandingHtml(model);
  }
  return html;
}

function resolveMainBodyHtml(model: SiteViewModel): string {
  return model.view === 'privacy'
    ? buildPrivacyPageHtml(model)
    : resolveNonPrivacyBodyHtml(model);
}

function buildFooterHtml(model: SiteViewModel): string {
  const copy = SITE_COPY_BY_LANGUAGE[model.language];
  const label = escapeHtml(copy.footerContactLabel);
  const email = escapeHtml(SITE_SUPPORT_EMAIL);
  const footerLine = escapeHtml(copy.footerLine);
  return `<footer class="nhiko-footer">
    <div class="nhiko-footer-contact">${label} <a class="nhiko-footer-link" href="mailto:${email}">${email}</a></div>
    <div>${footerLine}</div>
  </footer>`;
}

export function buildFullSiteHtml(model: SiteViewModel): string {
  const navbar = buildNavbarHtml(model);
  const toast = buildToastHtml(model);
  const mainBody = resolveMainBodyHtml(model);
  const footer = buildFooterHtml(model);

  return `<main class="nhiko-shell">
    ${navbar}
    ${toast}
    ${mainBody}
    ${footer}
  </main>`;
}
