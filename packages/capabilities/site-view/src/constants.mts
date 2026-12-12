export const SITE_STYLE_ELEMENT_ID = 'nhiko-site-styles';

export const SITE_DOMAINS = ['nhiko.com', 'nhiko.app', 'nhiko.uk'] as const;

export const SITE_SUPPORT_EMAIL = 'soporte@nhiko.com';

export const NHIKO_LOGO_SVG = `<svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <rect x="4" y="4" width="112" height="112" rx="26" fill="#FAF8F5" />
  <rect x="4.75" y="4.75" width="110.5" height="110.5" rx="25.25" stroke="#14213D" stroke-width="1.5" stroke-opacity="0.10" />
  <path d="M 60 24 L 60 84 M 60 58 C 60 44, 72 40, 82 40 C 92 40, 98 48, 98 62 L 98 84" stroke="#C89B5E" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#FAF8F5" stroke-width="19.5" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#14213D" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;

export const SITE_CSS = `
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    max-width: 100%;
    min-height: 100%;
    overflow-x: hidden;
    font-family: "Sora", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    background-color: #FAF8F5;
    background-image:
      radial-gradient(circle at 18% 16%, rgba(200, 155, 94, 0.20) 0%, transparent 48%),
      radial-gradient(circle at 84% 82%, rgba(245, 158, 11, 0.14) 0%, transparent 52%),
      linear-gradient(160deg, #FDFBF7 0%, #FAF5EC 52%, #F3E9D8 100%);
    color: #14213D;
    -webkit-font-smoothing: antialiased;
  }
  a { color: inherit; text-decoration: none; }
  button { font-family: inherit; cursor: pointer; }
  .nhiko-shell {
    width: 100%;
    max-width: 1120px;
    min-width: 0;
    margin: 0 auto;
    padding: 20px 18px 56px;
    display: flex;
    flex-direction: column;
    gap: 28px;
  }
  .nhiko-nav-wrap {
    width: 100%;
    min-width: 0;
    display: flex;
    justify-content: center;
    padding-top: 4px;
  }
  .nhiko-nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 10px 18px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.92);
    border: 1px solid rgba(200, 155, 94, 0.30);
    box-shadow: 0 10px 30px -10px rgba(20, 33, 61, 0.12);
    width: 100%;
    max-width: 920px;
    min-width: 0;
  }
  .nhiko-brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    background: transparent;
    border: none;
    padding: 0;
    color: #14213D;
    font-weight: 700;
    font-size: 18px;
    letter-spacing: 0.04em;
    flex-shrink: 0;
  }
  .nhiko-brand-logo { width: 40px; height: 40px; display: inline-flex; flex-shrink: 0; }
  .nhiko-nav-links {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-left: auto;
  }
  .nhiko-nav-btn {
    background: transparent;
    border: 1px solid transparent;
    border-radius: 999px;
    padding: 6px 12px;
    font-size: 13px;
    font-weight: 600;
    color: rgba(20, 33, 61, 0.78);
    white-space: nowrap;
  }
  .nhiko-nav-btn.is-active {
    background: linear-gradient(135deg, #FFFDF9 0%, #FBF3E4 100%);
    border-color: rgba(200, 155, 94, 0.45);
    color: #14213D;
  }
  .nhiko-lang-toggle {
    display: inline-flex;
    border-radius: 999px;
    border: 1px solid rgba(20, 33, 61, 0.15);
    background: #FAF8F5;
    padding: 2px;
    gap: 2px;
  }
  .nhiko-lang-btn {
    border: none;
    border-radius: 999px;
    padding: 4px 10px;
    font-size: 12px;
    font-weight: 700;
    background: transparent;
    color: rgba(20, 33, 61, 0.7);
  }
  .nhiko-lang-btn.is-active {
    background: #14213D;
    color: #FFFFFF;
  }
  .nhiko-card {
    background-image: linear-gradient(180deg, #FFFFFF 0%, #FDFBF7 100%);
    border-radius: 22px;
    box-shadow:
      0 20px 50px -12px rgba(20, 33, 61, 0.12),
      0 6px 20px -4px rgba(200, 155, 94, 0.16),
      0 0 0 1px rgba(200, 155, 94, 0.24);
  }
  .nhiko-pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 6px 12px;
    border-radius: 999px;
    background: linear-gradient(135deg, #FFFDF9 0%, #FBF3E4 100%);
    border: 1px solid rgba(200, 155, 94, 0.34);
    box-shadow: 0 2px 8px rgba(200, 155, 94, 0.10);
    font-size: 12px;
    font-weight: 600;
    color: #14213D;
    max-width: 100%;
    text-align: center;
  }
  .nhiko-btn-primary {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 13px 22px;
    border-radius: 999px;
    background: #14213D;
    color: #FFFFFF;
    border: 1px solid #14213D;
    font-size: 13px;
    font-weight: 600;
  }
  .nhiko-btn-primary:hover { background: #1E325C; border-color: #1E325C; }
  .nhiko-btn-secondary {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 12px 18px;
    border-radius: 999px;
    background: #FFFFFF;
    color: #14213D;
    border: 1px solid rgba(20, 33, 61, 0.18);
    font-size: 13px;
    font-weight: 600;
  }
  .nhiko-btn-secondary:hover { background: #FAF8F5; }
  .nhiko-btn-gold {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 13px 22px;
    border-radius: 999px;
    background: #C89B5E;
    color: #FFFFFF;
    border: 1px solid #B5823B;
    font-size: 13px;
    font-weight: 700;
  }
  .nhiko-btn-gold:hover { background: #B5823B; }
  .nhiko-hero {
    width: 100%;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 18px;
    padding: 12px 8px 8px;
  }
  .nhiko-orb-stage {
    position: relative;
    width: 172px;
    height: 172px;
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 0 auto;
  }
  .nhiko-orb-canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .nhiko-orb-logo {
    position: relative;
    z-index: 2;
    width: 64px;
    height: 64px;
    border-radius: 16px;
    box-shadow: 0 10px 26px rgba(20, 33, 61, 0.14);
    overflow: hidden;
  }
  .nhiko-orb-controls {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
  }
  .nhiko-orb-btn {
    border-radius: 999px;
    padding: 6px 12px;
    font-size: 12px;
    font-weight: 600;
    border: 1px solid rgba(20, 33, 61, 0.14);
    background: #FFFFFF;
    color: #14213D;
  }
  .nhiko-orb-btn.is-active[data-orb="idle"] { background: #FAF8F5; border-color: #14213D; }
  .nhiko-orb-btn.is-active[data-orb="listening"] { background: #14213D; color: #FFFFFF; border-color: #14213D; }
  .nhiko-orb-btn.is-active[data-orb="thinking"] { background: #FBF3E4; color: #14213D; border-color: #C89B5E; }
  .nhiko-orb-btn.is-active[data-orb="speaking"] { background: #C89B5E; color: #FFFFFF; border-color: #B5823B; }
  .nhiko-h1 {
    margin: 0;
    font-size: clamp(28px, 4.4vw, 46px);
    line-height: 1.14;
    letter-spacing: -0.025em;
    max-width: 820px;
    color: #14213D;
  }
  .nhiko-brand-accent { color: #B5823B; }
  .nhiko-lead {
    margin: 0;
    font-size: 16px;
    line-height: 1.6;
    color: rgba(20, 33, 61, 0.76);
    max-width: 680px;
  }
  .nhiko-cta-row {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
  }
  .nhiko-toast {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    border-radius: 14px;
    background: #14213D;
    color: #FFFFFF;
    font-size: 13px;
  }
  .nhiko-toast-close {
    background: transparent;
    border: none;
    color: #C89B5E;
    font-weight: 700;
    font-size: 14px;
  }
  .nhiko-grid-2 {
    display: grid;
    grid-template-columns: repeat(1, minmax(0, 1fr));
    gap: 20px;
  }
  .nhiko-grid-3 {
    display: grid;
    grid-template-columns: repeat(1, minmax(0, 1fr));
    gap: 16px;
  }
  .nhiko-grid-4 {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  @media (min-width: 820px) {
    .nhiko-grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  }
  @media (min-width: 860px) {
    .nhiko-grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .nhiko-grid-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }
  .nhiko-launch-pillar {
    display: flex;
    flex-direction: column;
    gap: 6px;
    text-align: left;
  }
  .nhiko-launch-badge-row {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
  }
  .nhiko-beta-form {
    width: 100%;
    max-width: 440px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 22px;
  }
  .nhiko-beta-unified-card {
    width: 100%;
    max-width: 480px;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 24px;
    text-align: left;
  }
  .nhiko-beta-section {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .nhiko-beta-divider {
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 12px;
    font-weight: 600;
    color: rgba(20, 33, 61, 0.56);
  }
  .nhiko-beta-divider::before,
  .nhiko-beta-divider::after {
    content: '';
    flex: 1;
    height: 1px;
    background: rgba(20, 33, 61, 0.12);
  }
  .nhiko-beta-input {
    width: 100%;
    padding: 12px 16px;
    border-radius: 14px;
    border: 1px solid rgba(20, 33, 61, 0.22);
    background: #FFFFFF;
    color: #14213D;
    font-family: inherit;
    font-size: 14px;
    outline: none;
  }
  .nhiko-beta-input:focus {
    border-color: #C89B5E;
    box-shadow: 0 0 0 3px rgba(200, 155, 94, 0.20);
  }
  .nhiko-beta-error {
    padding: 10px 14px;
    border-radius: 12px;
    background: #FFFDF9;
    border: 1px solid rgba(181, 130, 59, 0.55);
    color: #14213D;
    font-size: 13px;
    font-weight: 600;
  }
  .nhiko-beta-user-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border-radius: 999px;
    background: #FAF8F5;
    border: 1px solid rgba(200, 155, 94, 0.35);
    font-size: 12px;
    font-weight: 600;
    color: #14213D;
    max-width: 180px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .nhiko-waitlist-card {
    width: 100%;
    max-width: 480px;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 20px;
    text-align: left;
  }
  .nhiko-waitlist-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .nhiko-waitlist-row .nhiko-beta-input {
    flex: 1 1 180px;
    min-width: 0;
  }
  @media (max-width: 639px) {
    .nhiko-shell { padding: 14px 12px 44px; gap: 22px; }
    .nhiko-nav {
      border-radius: 20px;
      padding: 10px 14px;
      gap: 8px 10px;
    }
    .nhiko-brand { order: 1; font-size: 17px; }
    .nhiko-brand-logo { width: 36px; height: 36px; }
    .nhiko-lang-toggle { order: 2; margin-left: auto; }
    .nhiko-nav-links {
      order: 3;
      flex: 1 0 100%;
      margin-left: 0;
      padding-top: 8px;
      border-top: 1px solid rgba(20, 33, 61, 0.08);
      gap: 6px;
      justify-content: flex-start;
    }
    .nhiko-nav-btn { padding: 6px 10px; font-size: 12px; }
    .nhiko-beta-user-pill { max-width: 140px; }
    .nhiko-h1 { font-size: clamp(24px, 6.8vw, 32px); }
    .nhiko-waitlist-row { flex-direction: column; }
    .nhiko-waitlist-row .nhiko-beta-input,
    .nhiko-waitlist-row button { width: 100%; flex: none; }
    .nhiko-orb-stage { width: 144px; height: 144px; }
  }
  .nhiko-waitlist-success {
    padding: 10px 14px;
    border-radius: 12px;
    background: linear-gradient(135deg, #FFFDF9 0%, #FBF3E4 100%);
    border: 1px solid rgba(200, 155, 94, 0.45);
    color: #14213D;
    font-size: 13px;
    font-weight: 600;
  }
  .nhiko-waitlist-hint {
    margin: 0;
    font-size: 12px;
    color: rgba(20, 33, 61, 0.68);
  }
  .nhiko-section-pad { padding: 24px; }
  .nhiko-eyebrow {
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #B5823B;
    margin-bottom: 8px;
  }
  .nhiko-h2 {
    margin: 0 0 8px;
    font-size: 22px;
    line-height: 1.25;
    color: #14213D;
  }
  .nhiko-muted {
    margin: 0;
    font-size: 13px;
    line-height: 1.55;
    color: rgba(20, 33, 61, 0.74);
  }
  .nhiko-q-list { display: flex; flex-direction: column; gap: 8px; margin-top: 14px; }
  .nhiko-q-btn {
    text-align: left;
    padding: 11px 14px;
    border-radius: 14px;
    font-size: 13px;
    font-weight: 600;
    border: 1px solid rgba(20, 33, 61, 0.12);
    background: #FAF8F5;
    color: #14213D;
  }
  .nhiko-q-btn.is-active {
    background: #14213D;
    color: #FFFFFF;
    border-color: #14213D;
  }
  .nhiko-answer-box {
    margin-top: 14px;
    padding: 16px;
    border-radius: 16px;
    background: #FFFFFF;
    border: 1px solid rgba(200, 155, 94, 0.45);
    font-size: 13px;
    line-height: 1.6;
    color: #14213D;
  }
  .nhiko-sidepanel-shell {
    background: #FAF8F5;
    border: 1px solid rgba(20, 33, 61, 0.10);
    border-radius: 16px;
    overflow: hidden;
  }
  .nhiko-sidepanel-head {
    padding: 12px 14px;
    background: #FFFFFF;
    border-bottom: 1px solid rgba(20, 33, 61, 0.08);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .nhiko-count-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 20px;
    padding: 0 6px;
    border-radius: 999px;
    background: #14213D;
    color: #FAF8F5;
    font-size: 12px;
    font-weight: 700;
  }
  .nhiko-prop-list { padding: 12px; display: flex; flex-direction: column; gap: 10px; }
  .nhiko-prop-card {
    background: #FFFFFF;
    border: 1px solid rgba(20, 33, 61, 0.10);
    border-radius: 14px;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .nhiko-prop-card.is-highlighted {
    border-color: #C89B5E;
    box-shadow: 0 0 0 2px rgba(200, 155, 94, 0.22);
  }
  .nhiko-row-between {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .nhiko-star-btn {
    border: none;
    background: transparent;
    padding: 0 2px;
    font-size: 15px;
    line-height: 1;
    color: rgba(20, 33, 61, 0.22);
  }
  .nhiko-star-btn.is-filled { color: #C89B5E; }
  .nhiko-chip {
    display: inline-flex;
    align-items: center;
    padding: 3px 8px;
    border-radius: 999px;
    font-size: 12px;
    background: #FAF8F5;
    border: 1px solid rgba(20, 33, 61, 0.12);
    color: #14213D;
  }
  .nhiko-chip.is-warn {
    background: #FFFDF9;
    border-color: rgba(200, 155, 94, 0.55);
    color: #B5823B;
  }
  .nhiko-step-btn {
    text-align: left;
    padding: 12px;
    border-radius: 14px;
    font-size: 12px;
    font-weight: 700;
    border: 1px solid rgba(200, 155, 94, 0.30);
    background: #FAF8F5;
    color: #14213D;
  }
  .nhiko-step-btn.is-active {
    background: #14213D;
    color: #FFFFFF;
    border-color: #14213D;
  }
  .nhiko-footer {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    text-align: center;
    font-size: 12px;
    color: rgba(20, 33, 61, 0.65);
    padding-top: 12px;
    border-top: 1px solid rgba(20, 33, 61, 0.10);
  }
  .nhiko-footer-contact {
    font-size: 13px;
    color: rgba(20, 33, 61, 0.80);
  }
  .nhiko-footer-link {
    color: #14213D;
    font-weight: 700;
    text-decoration: underline;
    text-decoration-color: rgba(200, 155, 94, 0.70);
    text-underline-offset: 3px;
  }
  .nhiko-footer-link:hover {
    color: #B5823B;
  }
`;

export const SIDE_PANEL_SAMPLE_PROPERTIES = [
  {
    id: 'prop-1',
    highlighted: true,
    price: '245.000 €',
    matchScore: 94,
    autoStars: 5,
    title: {
      es: 'Piso luminoso · Ensanche',
      en: 'Bright flat · City Center',
    },
    meta: {
      es: '3 hab · Cuota est. ~795 €/mes',
      en: '3 bed · Est. ~£1,015/mo',
    },
    chips: {
      es: [
        { ok: true, label: '✓ Presupuesto' },
        { ok: true, label: '✓ Nota simple OK' },
        { ok: true, label: '✓ Terraza' },
      ],
      en: [
        { ok: true, label: '✓ Budget' },
        { ok: true, label: '✓ Title OK' },
        { ok: true, label: '✓ Terrace' },
      ],
    },
  },
  {
    id: 'prop-2',
    highlighted: false,
    price: '268.000 €',
    matchScore: 88,
    autoStars: 4,
    title: {
      es: 'Promoción Abando (Obra Nueva)',
      en: 'Abando New Build',
    },
    meta: {
      es: 'Cita Jue 17:30 · IVA 10% calc.',
      en: 'Viewing Thu 17:30 · Stamp duty calc.',
    },
    chips: {
      es: [
        { ok: true, label: '✓ Obra nueva' },
        { ok: true, label: '✓ Cita Jue 17:30' },
      ],
      en: [
        { ok: true, label: '✓ New build' },
        { ok: true, label: '✓ Thu 17:30' },
      ],
    },
  },
  {
    id: 'prop-3',
    highlighted: false,
    price: '230.000 €',
    matchScore: 81,
    autoStars: 4,
    title: {
      es: 'Piso reformado · Indautxu',
      en: 'Renovated flat · Indautxu',
    },
    meta: {
      es: 'Total con gastos ~254.000 €',
      en: 'Total with fees ~£239k',
    },
    chips: {
      es: [
        { ok: true, label: '✓ Precio' },
        { ok: false, label: '⚠ Revisar ITE' },
      ],
      en: [
        { ok: true, label: '✓ Price' },
        { ok: false, label: '⚠ Check survey' },
      ],
    },
  },
] as const;

export const SITE_COPY_BY_LANGUAGE = {
  es: {
    navAdvisor: 'Tu Asesor',
    navPrivacy: 'Seguridad y Privacidad',
    trustPills: ['De confianza', 'Privado en tu dispositivo', 'Te comprende'],
    h1Prefix: '',
    h1Suffix: ', tu asesor de confianza desde el primer piso hasta el notario.',
    heroLead:
      'Guarda y compara tus pisos favoritos mientras te ayuda a entender hipotecas, arras, notarios, impuestos y visitas sin jerga, en tu ordenador y en tu móvil.',
    ctaInstallChrome: 'Instalar en Chrome Web Store',
    ctaMobile: 'Móvil (iOS y Android)',
    ctaDesktop: 'Usar en tu ordenador (Chrome)',
    ctaOpenApp: 'Abrir Nhiko en Chrome',
    ctaCheckUpdate: 'Comprobar actualización',
    ctaApplyUpdate: 'Actualizar sin cerrar sesión',
    ctaUpdating: 'Actualizando Nhiko...',
    installedLabel: 'Instalada',
    upToDateLabel: 'Al día ✓',
    updateAvailablePrefix: 'Nueva versión lista:',
    multiplatformHint:
      'Disponible en ordenador (Chrome) y muy pronto en móvil (iOS y Android).',
    orbStates: {
      idle: {
        label: 'Listo',
        phrase: '«Cuando quieras hablamos sobre un piso, tu presupuesto o los gastos de notaría.»',
      },
      listening: {
        label: 'Escuchando',
        phrase: '«Te escucho: cuéntame qué barrio buscas o qué duda tienes con la hipoteca.»',
      },
      thinking: {
        label: 'Pensando...',
        phrase: '«Calculando entrada, impuestos aproximados y encaje con tus requisitos locales...»',
      },
      speaking: {
        label: 'Hablando',
        phrase: '«Con el 20% de entrada la cuota saldría sobre 795 €/mes y sumarías unos 24.000 € de impuestos y notaría.»',
      },
    },
    questionsEyebrow: 'Acompañamiento real sin tecnicismos',
    questionsTitle: 'Pregúntale a Nhiko lo que de verdad importa',
    questionsLead:
      'Pulsa una duda real para ver cómo Nhiko te explica cada paso con claridad y sin intereses ocultos.',
    questions: [
      {
        q: '¿Cuánto dinero extra necesito para notario e impuestos?',
        a: 'Además de la entrada (normalmente el 20%), calcula entre un 8% y un 12% extra según tu comunidad para ITP (segunda mano) o IVA + AJD (obra nueva), más notaría, registro y gestoría. Nhiko te estima el total exacto antes de ofertar.',
      },
      {
        q: '¿Me conviene más hipoteca fija, mixta o variable?',
        a: 'Una fija te da tranquilidad pagando siempre lo mismo cada mes; una mixta ofrece tipo estable los primeros años. Nhiko compara cuotas orientativas según tu caso sin jerga bancaria.',
      },
      {
        q: '¿Qué debo revisar antes de firmar el contrato de arras?',
        a: 'Tres claves: pedir la nota simple actualizada para comprobar cargas, confirmar que sean arras penitenciales y dejar un plazo realista para conseguir tu hipoteca.',
      },
      {
        q: '¿Mis pisos guardados, citas y promociones los ve alguien más?',
        a: 'No. Todos tus pisos, citas, promociones y notas quedan únicamente en tu dispositivo. Solo verificamos tu correo y nombre con tu cuenta de Google para proteger el acceso.',
      },
    ],
    sidePanelEyebrow: 'Tus favoritos siempre a la vista',
    sidePanelTitle: 'Tu comparador de pisos siempre a mano',
    sidePanelHeader: 'Pisos guardados',
    sidePanelSub: 'Guardado en tu dispositivo',
    sidePanelToggleOpen: '★ Pisos (3) · Abierto',
    sidePanelToggleClosed: '★ Pisos (3) · Cerrado',
    sidePanelClosedHint: 'Panel oculto. Pulsa «★ Pisos (3)» para volver a ver tus favoritos.',
    journeyEyebrow: 'De principio a fin',
    journeyTitle: 'Te acompaña en las 4 etapas del camino',
    journeySteps: [
      {
        short: '01 · Hipoteca y Números',
        title: 'Entiende tu presupuesto real antes de enamorarte de un piso',
        desc: 'Entrada necesaria, cuota orientativa, TAE y gastos asociados explicados claro para evitar sorpresas.',
      },
      {
        short: '02 · Búsqueda y Comparador',
        title: 'Navega por portales y compara con calma tus favoritos',
        desc: 'Guarda pisos y promociones hablando con Nhiko y comprueba al instante cómo encajan con lo que buscas.',
      },
      {
        short: '03 · Visitas y Citas',
        title: 'Prepara cada visita en ordenador o en tu móvil',
        desc: 'Anota citas y revisa orientación, comunidad, derramas, certificado energético o nota simple.',
      },
      {
        short: '04 · Arras, Notario y Llaves',
        title: 'Llega tranquilo a la firma de arras y ante notario',
        desc: 'Comprende cláusulas, notaría, registro, gestoría e impuestos antes de comprometerte.',
      },
    ],
    privacySummaryTitle: 'Tus datos siempre en tu dispositivo. Acceso protegido con Google.',
    privacySummaryDesc:
      'Todos tus pisos, citas y promociones quedan únicamente en tu dispositivo. Solo comprobamos tu correo y nombre con Google para evitar usos indebidos.',
    privacyBtn: 'Ver cómo protegemos tus datos',
    privacyPage: {
      eyebrow: 'Privacidad por Diseño',
      title: 'Tus pisos, citas y promociones nunca salen de tu dispositivo.',
      lead:
        'Separamos por completo tu acceso de seguridad de toda tu actividad inmobiliaria.',
      localTitle: '100% en tu dispositivo',
      localItems: [
        'Pisos guardados, notas personales y valoraciones.',
        'Citas de visitas y seguimiento de promociones de obra nueva.',
        'Tu presupuesto, criterios de búsqueda y dudas sobre hipoteca o notaría.',
      ],
      authEyebrow: 'Acceso con Google',
      oauthTitle: 'Únicamente correo y nombre',
      oauthItems: [
        'Para entrar en Nhiko solo confirmamos tu identidad de forma segura con tu cuenta de Google.',
        'Conservamos solo tu correo y nombre estrictamente por seguridad y prevención de mal uso.',
        'Tus datos inmobiliarios nunca se comparten con terceros sin tu permiso.',
      ],
      backBtn: 'Volver al inicio',
    },
    launchPage: {
      navLaunch: 'Lanzamiento',
      badgeFallback: 'Próximo lanzamiento',
      h1Suffix: ' llega muy pronto: tu asesor de confianza desde el primer piso hasta el notario.',
      lead:
        'Estamos ultimando los últimos detalles de Nhiko para tu ordenador y tu móvil. Muy pronto podrás hablar con calma sobre pisos, hipotecas, arras y notaría manteniendo todos tus datos en tu dispositivo.',
      orbHint: 'Explora los 4 estados de voz de Nhiko mientras ultimamos el lanzamiento.',
      ctaEarlyAccess: 'Quiero acceso anticipado',
      ctaCheckStatus: 'Comprobar si ya está activo',
      ctaPrivacy: 'Ver privacidad',
      pillars: [
        {
          eyebrow: '01 · Voz y Criterio',
          title: 'Asesoría clara sin tecnicismos',
          desc: 'Dudas reales sobre entrada, ITP o IVA, hipoteca fija vs mixta, arras penitenciales y firma ante notario.',
        },
        {
          eyebrow: '02 · Ordenador y Móvil',
          title: 'Siempre contigo al buscar',
          desc: 'Compara viviendas y promociones mientras navegas en tu ordenador o prepara visitas desde iOS y Android.',
        },
        {
          eyebrow: '03 · Privacidad',
          title: 'Tus pisos nunca salen de tu dispositivo',
          desc: 'Pisos, citas y promociones se quedan en tu dispositivo; tu cuenta de Google solo sirve para verificar correo y nombre.',
        },
      ],
    },
    betaGate: {
      badge: 'Beta privada · Acceso por invitación',
      h1Suffix: ' Beta: acceso privado con tu cuenta de Google e invitación.',
      lead:
        'Déjanos tu correo para solicitar tu invitación, o introduce tu código si ya tienes uno.',
      emailSectionLabel: 'Tu correo para solicitar acceso',
      dividerText: 'o si ya tienes invitación',
      inviteDetected: 'Enlace de invitación validado ✓ · Solo inicia sesión con Google',
      inputLabel: 'Código de invitación',
      inputPlaceholder: 'Introduce el código de invitación beta',
      ctaSignIn: 'Continuar con Google',
      ctaSigningIn: 'Verificando acceso...',
      ctaPrivacy: 'Ver privacidad',
      signOut: 'Salir',
    },
    waitlist: {
      launchTitle: 'Apúntate para probar la beta',
      betaTitle: '¿Aún no tienes invitación o código?',
      betaSubtitle: 'Introduce primero tu correo para recibir tu invitación en cuanto abramos nuevas plazas.',
      emailPlaceholder: 'tu@correo.com',
      ctaSubmit: 'Quiero probarla',
      ctaSubmitting: 'Apuntando...',
    },
    footerContactLabel: 'Contacto y soporte:',
    footerLine: 'Dominios oficiales: nhiko.com · nhiko.app · nhiko.uk · Tus datos siempre en tu dispositivo',
  },
  en: {
    navAdvisor: 'Your Advisor',
    navPrivacy: 'Trust & Privacy',
    trustPills: ['Trustworthy', 'Private on your device', 'Understands you'],
    h1Prefix: '',
    h1Suffix: ', your trusted advisor from your first search to the keys.',
    heroLead:
      'Save and compare your favorite homes while Nhiko helps you understand mortgages, legal fees, taxes, contracts, and viewings clearly on desktop and mobile.',
    ctaInstallChrome: 'Install on Chrome Web Store',
    ctaMobile: 'Mobile (iOS & Android)',
    ctaDesktop: 'Use on Desktop (Chrome)',
    ctaOpenApp: 'Open Nhiko in Chrome',
    ctaCheckUpdate: 'Check for updates',
    ctaApplyUpdate: 'Update without restarting',
    ctaUpdating: 'Updating Nhiko...',
    installedLabel: 'Installed',
    upToDateLabel: 'Up to date ✓',
    updateAvailablePrefix: 'New version ready:',
    multiplatformHint:
      'Available on desktop (Chrome) and coming soon to mobile (iOS & Android).',
    orbStates: {
      idle: {
        label: 'Ready',
        phrase: '«Whenever you are ready, ask me about a home, your mortgage budget, or solicitor costs.»',
      },
      listening: {
        label: 'Listening',
        phrase: '«Listening: tell me which neighborhood you like or any question on your mortgage.»',
      },
      thinking: {
        label: 'Thinking...',
        phrase: '«Checking deposit needs, Stamp Duty estimate, and how this fits your local criteria...»',
      },
      speaking: {
        label: 'Speaking',
        phrase: '«With a 20% deposit your monthly mortgage is around £1,015, plus ~£2,000 in solicitor searches.»',
      },
    },
    questionsEyebrow: 'Clear answers, zero jargon',
    questionsTitle: 'Ask Nhiko what really matters',
    questionsLead:
      'Click any common question to see how Nhiko guides you calmly with zero hidden agenda.',
    questions: [
      {
        q: 'What extra solicitor & Stamp Duty costs should I budget?',
        a: 'Beyond your deposit, factor in Stamp Duty, conveyancing solicitor fees, searches, and mortgage valuation. Nhiko estimates the full total before you make an offer.',
      },
      {
        q: 'Should I look at a fixed or tracker mortgage?',
        a: 'Fixed rates keep monthly payments predictable for 2–5 years; trackers follow the base rate. Nhiko compares monthly comfort cleanly without banking jargon.',
      },
      {
        q: 'What should I check before signing or exchanging contracts?',
        a: 'Verify the title register, survey findings, leasehold service charges if it is a flat, and ensure your formal mortgage offer is in place before exchange.',
      },
      {
        q: 'Does anyone else see my saved homes, viewings, or developments?',
        a: 'No. All saved flats, viewings, and new-build developments remain strictly on your device. Only your email and name are verified with your Google account for security.',
      },
    ],
    sidePanelEyebrow: 'Your favorites always beside you',
    sidePanelTitle: 'Your shortlist always at hand',
    sidePanelHeader: 'Saved homes',
    sidePanelSub: 'Saved on your device',
    sidePanelToggleOpen: '★ Saved (3) · Open',
    sidePanelToggleClosed: '★ Saved (3) · Closed',
    sidePanelClosedHint: 'Panel hidden. Click «★ Saved (3)» to view your saved homes again.',
    journeyEyebrow: 'End-to-end companion',
    journeyTitle: 'With you across all 4 stages',
    journeySteps: [
      {
        short: '01 · Mortgage & Budget',
        title: 'Know your true budget before falling for a listing',
        desc: 'Clear deposit math, monthly repayments, and extra fees so there are zero surprises.',
      },
      {
        short: '02 · Search & Shortlist',
        title: 'Browse listings hands-free and compare calmly',
        desc: 'Save homes and developments by voice and see right away how well they fit what you want.',
      },
      {
        short: '03 · Viewings & Checks',
        title: 'Prepare every viewing on desktop or mobile',
        desc: 'Track viewings and get reminders on lease length, service charges, EPC rating, and surveys.',
      },
      {
        short: '04 · Solicitor & Completion',
        title: 'Reach exchange and completion feeling calm',
        desc: 'Understand conveyancing, searches, and Stamp Duty clearly before signing.',
      },
    ],
    privacySummaryTitle: 'Your data stays on your device. Protected with Google sign-in.',
    privacySummaryDesc:
      'All saved homes, viewing appointments, and developments remain strictly on your device. Only your email and name are checked with Google to keep access safe.',
    privacyBtn: 'How we protect your data',
    privacyPage: {
      eyebrow: 'Privacy by Design',
      title: 'Your homes, viewings, and developments never leave your device.',
      lead:
        'We keep your sign-in details strictly separate from your personal home search.',
      localTitle: '100% on your device',
      localItems: [
        'Saved listings, personal notes, and star ratings.',
        'Scheduled viewings and new-build development tracking.',
        'Your budget, search preferences, and mortgage/solicitor questions.',
      ],
      authEyebrow: 'Google Sign-In',
      oauthTitle: 'Email & name only',
      oauthItems: [
        'Signing in simply confirms your identity safely with your Google account.',
        'We keep only your email and name strictly for security and abuse prevention.',
        'Your housing activity is never shared without your permission.',
      ],
      backBtn: 'Back to home',
    },
    launchPage: {
      navLaunch: 'Launch',
      badgeFallback: 'Launching soon',
      h1Suffix: ' is launching soon: your trusted advisor from your first search to the keys.',
      lead:
        'We are putting the finishing touches on Nhiko for your computer and mobile. Soon you will be able to talk calmly through listings, mortgages, contracts, and viewings while keeping your data on your device.',
      orbHint: 'Preview Nhiko’s 4 voice states while we prepare for launch.',
      ctaEarlyAccess: 'Join early access',
      ctaCheckStatus: 'Check if live now',
      ctaPrivacy: 'View privacy',
      pillars: [
        {
          eyebrow: '01 · Voice Guidance',
          title: 'Clear answers, zero jargon',
          desc: 'Honest help with deposits, Stamp Duty, fixed vs tracker mortgages, conveyancing searches, and viewings.',
        },
        {
          eyebrow: '02 · Desktop & Mobile',
          title: 'Always with you as you search',
          desc: 'Compare homes and new developments as you browse on desktop or review notes on iOS and Android.',
        },
        {
          eyebrow: '03 · Privacy',
          title: 'Your homes stay on your device',
          desc: 'Saved homes, viewings, and notes live on your device; Google sign-in only checks your email and name.',
        },
      ],
    },
    betaGate: {
      badge: 'Private Beta · Invite Only',
      h1Suffix: ' Beta: private access with Google and an invite.',
      lead:
        'Leave your email to request an invite, or enter your invite code if you already have one.',
      emailSectionLabel: 'Your email to request access',
      dividerText: 'or if you already have an invite',
      inviteDetected: 'Invite link detected ✓ · Just sign in with Google',
      inputLabel: 'Invite code',
      inputPlaceholder: 'Enter your beta invite code',
      ctaSignIn: 'Continue with Google',
      ctaSigningIn: 'Verifying access...',
      ctaPrivacy: 'View privacy',
      signOut: 'Sign out',
    },
    waitlist: {
      launchTitle: 'Sign up to try the beta',
      betaTitle: 'Need an invite or code?',
      betaSubtitle: 'Enter your email first to receive your invite as soon as new spots open.',
      emailPlaceholder: 'you@email.com',
      ctaSubmit: 'Request access',
      ctaSubmitting: 'Signing up...',
    },
    footerContactLabel: 'Contact & support:',
    footerLine: 'Official domains: nhiko.com · nhiko.app · nhiko.uk · Your data stays on your device',
  },
} as const;
