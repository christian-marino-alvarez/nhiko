export const __ID__ = 'skeleton';

export const AIM =
  'Renderizar y gestionar marcadores visuales de carga (skeleton) a pantalla completa con el isotipo de Nhiko y texto localizado según el idioma del navegador durante la preparación e inferencia asíncrona';

export const DEFAULT_CLASS = 'uca-skeleton';

export const STYLE_TAG_ID = 'uca-skeleton-styles';

export const DEFAULT_LOCALE = 'es';

export const SKELETON_TEXT_BY_LOCALE: Readonly<Record<string, string>> = {
  de: 'Ihr persönlicher Immobilienberater wird vorbereitet...',
  en: 'Preparing your personal real estate advisor...',
  es: 'Preparando tu asesor inmobiliario personal...',
  fr: 'Préparation de votre conseiller immobilier personnel...',
  it: 'Preparazione del tuo consulente immobiliare personale...',
  pt: 'Preparando seu consultor imobiliário pessoal...',
} as const;

export const DEFAULT_TEXT = SKELETON_TEXT_BY_LOCALE[DEFAULT_LOCALE];

export const NHIKO_ICON_SVG = `<svg class="uca-skeleton-logo" width="88" height="88" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Nhiko">
  <rect x="4" y="4" width="112" height="112" rx="26" fill="#FAF8F5" />
  <rect x="4.75" y="4.75" width="110.5" height="110.5" rx="25.25" stroke="#14213D" stroke-width="1.5" stroke-opacity="0.10" />
  <path
    d="M 60 24 L 60 84 M 60 58 C 60 44, 72 40, 82 40 C 92 40, 98 48, 98 62 L 98 84"
    stroke="#C89B5E"
    stroke-width="13.5"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
  <path
    d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84"
    stroke="#FAF8F5"
    stroke-width="19.5"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
  <path
    d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84"
    stroke="#14213D"
    stroke-width="13.5"
    stroke-linecap="round"
    stroke-linejoin="round"
  />
</svg>`;

export const createSkeletonTemplate = (text: string = DEFAULT_TEXT): string => `
<div class="uca-skeleton-center">
  <div class="uca-skeleton-badge">
    ${NHIKO_ICON_SVG}
  </div>
  <p class="uca-skeleton-text">${text}</p>
  <div class="uca-skeleton-bar"></div>
</div>
`;

export const DEFAULT_TEMPLATE = createSkeletonTemplate(DEFAULT_TEXT);

export const DEFAULT_STYLES = `
@keyframes uca-skeleton-shimmer {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
}
@keyframes uca-skeleton-pulse {
    0%, 100% { transform: scale(1); filter: drop-shadow(0 8px 24px rgba(200, 155, 94, 0.18)); }
    50% { transform: scale(1.04); filter: drop-shadow(0 12px 32px rgba(200, 155, 94, 0.34)); }
}
@keyframes uca-skeleton-enter {
    from { opacity: 0; transform: scale(0.99); }
    to { opacity: 1; transform: scale(1); }
}
.uca-skeleton {
    position: fixed;
    inset: 0;
    z-index: 9999;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100dvh;
    background-color: var(--uca-surface-default, #FAF8F5);
    background-image: radial-gradient(circle at 18% 16%, rgba(200, 155, 94, 0.20) 0%, transparent 48%), radial-gradient(circle at 84% 82%, rgba(245, 158, 11, 0.14) 0%, transparent 52%), linear-gradient(160deg, #FDFBF7 0%, #FAF5EC 52%, #F3E9D8 100%);
    pointer-events: none;
    box-sizing: border-box;
    animation: uca-skeleton-enter 220ms cubic-bezier(0.2, 0, 0, 1) both;
}
.uca-skeleton-center {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 18px;
    padding: 32px;
}
.uca-skeleton-badge {
    width: 88px;
    height: 88px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 22px;
    animation: uca-skeleton-pulse 2.2s ease-in-out infinite;
}
.uca-skeleton-logo {
    width: 88px;
    height: 88px;
    display: block;
}
.uca-skeleton-text {
    margin: 0;
    font-family: "Outfit", "Plus Jakarta Sans", var(--uca-typeface-sans, Inter, system-ui, -apple-system, sans-serif);
    font-size: 0.9375rem;
    font-weight: 600;
    letter-spacing: 0.015em;
    color: var(--uca-textColor-light, #14213D);
    text-align: center;
}
.uca-skeleton-bar {
    width: 160px;
    height: 6px;
    border-radius: 9999px;
    background: linear-gradient(
        110deg,
        rgba(200, 155, 94, 0.24) 25%,
        rgba(200, 155, 94, 0.85) 50%,
        rgba(20, 33, 61, 0.55) 75%
    );
    background-size: 250% 100%;
    animation: uca-skeleton-shimmer 1.8s ease-in-out infinite;
}
`;
