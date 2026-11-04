import type { ViewComponent } from '@nhiko/uca-view/types';

export const __ID__ = 'onboarding';

export const DEFAULT_NAMESPACE = 'nhiko';

export const PAGE_CAPABILITY_ID = 'page';

export const BROWSER_CAPABILITY_ID = 'browser';

export const TELEMETRY_CAPABILITY_ID = 'telemetry';

export const VIEW_UCA_ID = 'view';

export const ROOT_ELEMENT_ID = 'onboarding-root';

export const CARD_ELEMENT_ID = 'onboarding-card';

export const LOGO_ELEMENT_ID = 'onboarding-logo';

export const BADGES_ELEMENT_ID = 'onboarding-badges';

export const PRIVACY_BADGE_ELEMENT_ID = 'onboarding-privacy-badge';

export const PRIVACY_ICON_ELEMENT_ID = 'onboarding-privacy-icon';

export const PRIVACY_LABEL_ELEMENT_ID = 'onboarding-privacy-label';

export const ENGINE_BADGE_ELEMENT_ID = 'onboarding-engine-badge';

export const ENGINE_ICON_ELEMENT_ID = 'onboarding-engine-icon';

export const ENGINE_LABEL_ELEMENT_ID = 'onboarding-engine-label';

export const TITLE_ELEMENT_ID = 'onboarding-title';

export const MESSAGE_ELEMENT_ID = 'onboarding-message';

export const STATUS_ROW_ELEMENT_ID = 'onboarding-status-row';

export const STATUS_ICON_ELEMENT_ID = 'onboarding-status-icon';

export const STATUS_TEXT_ELEMENT_ID = 'onboarding-status-text';

export const ACTION_ELEMENT_ID = 'onboarding-action';

export const SETUP_PAGE_PATH = 'surface/pages/setup/index.html';

export const DEFAULT_LANGUAGE = 'es-ES';

export const DEFAULT_LOCALE = 'es';

export const DEFAULT_TITLE = 'Nhiko — Tu Asesor Inmobiliario Personal';

export const DEFAULT_STATUS = 'ready';

export const READY_STATUS = 'ready';

export const PRESENTING_STATUS = 'presenting';

export const DEFAULT_TONE = 'brand';

export interface OnboardingCopy {
  readonly title: string;
  readonly readyHeading: string;
  readonly readyMessage: string;
  readonly privacyBadge: string;
  readonly engineBadge: string;
  readonly loadingStatusLabel: string;
  readonly loadingActionLabel: string;
  readonly readyStatusLabel: string;
  readonly presentingStatusLabel: string;
  readonly presentingActionLabel: string;
  readonly actionLabel: string;
}

export const ONBOARDING_COPY_BY_LOCALE: Readonly<Record<string, OnboardingCopy>> = {
  es: {
    title: 'Nhiko — Tu Asesor Inmobiliario Personal',
    readyHeading: 'Bienvenido a Nhiko',
    readyMessage:
      'Bienvenido a tu asesor inmobiliario personal. Condiciones de uso: Nhiko funciona 100 % en local en tu navegador; tus búsquedas, criterios, conversaciones y pisos guardados son privados y nunca se envían a servidores externos, y sus análisis son orientativos para ayudarte a decidir con calma. Pulsa Start para abrir la ventana Picture-in-Picture donde verás tus mensajes y la presentación de Nhiko.',
    privacyBadge: '100% En tu Dispositivo',
    engineBadge: 'Asesor Personal Exclusivo',
    loadingStatusLabel: 'Preparando sesión de Nhiko en tu navegador...',
    loadingActionLabel: 'Cargando...',
    readyStatusLabel: 'Modelo verificado · Privacidad 100% local activa',
    presentingStatusLabel: 'Picture-in-Picture activo · Nhiko te acompaña',
    presentingActionLabel: 'Nhiko activo en Picture-in-Picture',
    actionLabel: 'Start',
  },
  en: {
    title: 'Nhiko — Your Personal Real Estate Advisor',
    readyHeading: 'Welcome to Nhiko',
    readyMessage:
      'Welcome to your personal real estate advisor. Terms of use: Nhiko runs 100% locally in your browser; your searches, criteria, conversations, and saved properties remain private and never leave your device, and its insights are advisory to help you decide calmly. Click Start to open the Picture-in-Picture window where your text and Nhiko’s responses will be displayed.',
    privacyBadge: '100% On-Device',
    engineBadge: 'Exclusive Personal Advisor',
    loadingStatusLabel: 'Preparing Nhiko session in your browser...',
    loadingActionLabel: 'Loading...',
    readyStatusLabel: 'Model verified · 100% local privacy active',
    presentingStatusLabel: 'Picture-in-Picture active · Nhiko is guiding you',
    presentingActionLabel: 'Nhiko active in Picture-in-Picture',
    actionLabel: 'Start',
  },
  fr: {
    title: 'Nhiko — Votre Conseiller Immobilier Personnel',
    readyHeading: 'Bienvenue sur Nhiko',
    readyMessage:
      'Bienvenue auprès de votre conseiller immobilier personnel. Conditions d’utilisation : Nhiko fonctionne 100 % en local dans votre navigateur ; vos recherches et biens enregistrés restent privés sur votre appareil. Cliquez sur Start pour ouvrir la fenêtre Picture-in-Picture où s’afficheront vos messages et les réponses de Nhiko.',
    privacyBadge: '100 % Sur votre Appareil',
    engineBadge: 'Conseiller Personnel Exclusif',
    loadingStatusLabel: 'Préparation de la session de Nhiko dans votre navigateur...',
    loadingActionLabel: 'Chargement...',
    readyStatusLabel: 'Modèle vérifié · Confidentialité 100 % locale active',
    presentingStatusLabel: 'Picture-in-Picture actif · Nhiko vous accompagne',
    presentingActionLabel: 'Nhiko actif en Picture-in-Picture',
    actionLabel: 'Start',
  },
  de: {
    title: 'Nhiko — Ihr Persönlicher Immobilienberater',
    readyHeading: 'Willkommen bei Nhiko',
    readyMessage:
      'Willkommen bei Ihrem persönlichen Immobilienberater. Nutzungsbedingungen: Nhiko läuft zu 100 % lokal in Ihrem Browser; Ihre Suchanfragen und gespeicherten Immobilien bleiben privat auf Ihrem Gerät. Klicken Sie auf Start, um das Picture-in-Picture-Fenster mit Ihren Texten und Nhikos Antworten zu öffnen.',
    privacyBadge: '100 % Auf Ihrem Gerät',
    engineBadge: 'Exklusiver Persönlicher Berater',
    loadingStatusLabel: 'Nhiko-Sitzung wird in Ihrem Browser vorbereitet...',
    loadingActionLabel: 'Wird geladen...',
    readyStatusLabel: 'Modell verifiziert · 100 % lokale Privatsphäre aktiv',
    presentingStatusLabel: 'Picture-in-Picture aktiv · Nhiko begleitet Sie',
    presentingActionLabel: 'Nhiko aktiv im Picture-in-Picture',
    actionLabel: 'Start',
  },
  it: {
    title: 'Nhiko — Il Tuo Consulente Immobiliare Personale',
    readyHeading: 'Benvenuto in Nhiko',
    readyMessage:
      'Benvenuto nel tuo consulente immobiliare personale. Condizioni d’uso: Nhiko funziona al 100% in locale nel tuo browser; le tue ricerche e gli immobili salvati restano privati sul tuo dispositivo. Premi Start per aprire la finestra Picture-in-Picture con il tuo testo e le risposte di Nhiko.',
    privacyBadge: '100% Sul tuo Dispositivo',
    engineBadge: 'Consulente Personale Esclusivo',
    loadingStatusLabel: 'Preparazione della sessione di Nhiko nel browser...',
    loadingActionLabel: 'Caricamento...',
    readyStatusLabel: 'Modello verificato · Privacy 100% locale attiva',
    presentingStatusLabel: 'Picture-in-Picture attivo · Nhiko ti accompagna',
    presentingActionLabel: 'Nhiko attivo in Picture-in-Picture',
    actionLabel: 'Start',
  },
  pt: {
    title: 'Nhiko — Seu Consultor Imobiliário Pessoal',
    readyHeading: 'Bem-vindo ao Nhiko',
    readyMessage:
      'Bem-vindo ao seu consultor imobiliário pessoal. Condições de uso: o Nhiko funciona 100% localmente no seu navegador; suas buscas e imóveis salvos permanecem privados no seu dispositivo. Clique em Start para abrir a janela Picture-in-Picture onde serão exibidos seu texto e as respostas do Nhiko.',
    privacyBadge: '100% No seu Dispositivo',
    engineBadge: 'Consultor Pessoal Exclusivo',
    loadingStatusLabel: 'Preparando a sessão do Nhiko no seu navegador...',
    loadingActionLabel: 'Carregando...',
    readyStatusLabel: 'Modelo verificado · Privacidade 100% local ativa',
    presentingStatusLabel: 'Picture-in-Picture ativo · Nhiko acompanha você',
    presentingActionLabel: 'Nhiko ativo em Picture-in-Picture',
    actionLabel: 'Start',
  },
} as const;

export const resolveOnboardingCopy = (language?: string): OnboardingCopy => {
  const normalized = language?.trim().toLowerCase() ?? DEFAULT_LOCALE;
  const locale = normalized.split('-')[0] || DEFAULT_LOCALE;
  return ONBOARDING_COPY_BY_LOCALE[locale] ?? ONBOARDING_COPY_BY_LOCALE[DEFAULT_LOCALE];
};

export const NHIKO_LOGO_SVG = `<svg width="96" height="96" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="4" y="4" width="112" height="112" rx="26" fill="#FAF8F5"/><rect x="4.75" y="4.75" width="110.5" height="110.5" rx="25.25" stroke="#14213D" stroke-width="1.5" stroke-opacity="0.10"/><path d="M 60 24 L 60 84 M 60 58 C 60 44, 72 40, 82 40 C 92 40, 98 48, 98 62 L 98 84" stroke="#C89B5E" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#FAF8F5" stroke-width="19.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#14213D" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export const NHIKO_LOGO_DATA_URI = `data:image/svg+xml;utf8,${encodeURIComponent(NHIKO_LOGO_SVG)}`;

export const DEFAULT_PURPOSE =
  'Dar la bienvenida al usuario a Nhiko una vez verificado el modelo local en SetupUca, explicando las condiciones de uso de privacidad 100% local y ofreciendo el botón Start para abrir la ventana Picture-in-Picture';

export const DEFAULT_AIM_DESCRIPTION =
  'Presentar la vista de bienvenida y condiciones de uso de Nhiko con el emblema agéntico centrado, insignias apiladas sin solapamiento y el botón Start para abrir la ventana Picture-in-Picture donde Nhiko se presenta';

export const DEFAULT_LIMITS: readonly string[] = [
  'Comenzar por un contenedor raíz box centrado a pantalla completa (id: "onboarding-root", parentId: "body", width: "full", height: "screen", direction: "column", alignment: "center", distribution: "center")',
  'Incluir una única tarjeta central card adaptada a la resolución del navegador (id: "onboarding-card", parentId: "onboarding-root", width: "half", maxWidth: "wide", height: "content", flex: "none", direction: "column", alignment: "center", gap: "medium", spacing: "xlarge", shape: "extraLarge", elevation: "level2")',
  'Dentro de la tarjeta incluir en orden: el emblema de Nhiko en el centro (picture#onboarding-logo), insignias en fila adaptable (box#onboarding-badges con direction: "row", wrap: "wrap", height: "content" y flex: "none"), título de bienvenida (heading#onboarding-title), mensaje de bienvenida y condiciones de uso (paragraph#onboarding-message), fila de estado verificado (box#onboarding-status-row) y botón principal Start (action#onboarding-action con icono rocket_launch)',
] as const;

export const buildOnboardingLimits = (language?: string): readonly string[] => {
  const copy = resolveOnboardingCopy(language);
  return [
    DEFAULT_LIMITS[0],
    DEFAULT_LIMITS[1],
    `Dentro de la tarjeta incluir en orden: picture#onboarding-logo centrado, insignias (${copy.privacyBadge} y ${copy.engineBadge}), heading#onboarding-title ("${copy.readyHeading}"), paragraph#onboarding-message ("${copy.readyMessage}") y action#onboarding-action (inicialmente "${copy.loadingActionLabel}" durante warmup y "${copy.actionLabel}" cuando esté listo)`,
  ];
};

export const buildOnboardingComponents = (
  language?: string,
): readonly ViewComponent[] => {
  const copy = resolveOnboardingCopy(language);
  return [
    {
      id: ROOT_ELEMENT_ID,
      parentId: 'body',
      component: 'box',
      purpose: 'Contenedor espacial raíz a pantalla completa de la vista de bienvenida',
      skeleton: false,
      qualities: {
        width: 'full',
        height: 'screen',
        direction: 'column',
        alignment: 'center',
        distribution: 'center',
        spacing: 'large',
        surface: 'default',
        textColor: 'light',
      },
    },
    {
      id: CARD_ELEMENT_ID,
      parentId: ROOT_ELEMENT_ID,
      component: 'card',
      purpose: 'Tarjeta tonal central de bienvenida y condiciones de uso de Nhiko adaptada a la resolución del viewport',
      qualities: {
        width: 'half',
        maxWidth: 'wide',
        minWidth: 'regular',
        height: 'content',
        flex: 'none',
        direction: 'column',
        alignment: 'center',
        gap: 'medium',
        spacing: 'xlarge',
        shape: 'extraLarge',
        outline: 'subtle',
        elevation: 'level2',
        surface: 'surfaceContainerHigh',
        textAlign: 'center',
      },
    },
    {
      id: LOGO_ELEMENT_ID,
      parentId: CARD_ELEMENT_ID,
      component: 'picture',
      purpose: 'Emblema agéntico central de Nhiko',
      src: NHIKO_LOGO_DATA_URI,
      alt: 'Emblema de Nhiko',
      qualities: {
        width: 'narrow',
        flex: 'none',
        shape: 'medium',
      },
    },
    {
      id: BADGES_ELEMENT_ID,
      parentId: CARD_ELEMENT_ID,
      component: 'box',
      purpose: 'Contenedor de insignias de privacidad local y asesor exclusivo adaptables en horizontal',
      qualities: {
        direction: 'row',
        wrap: 'wrap',
        alignment: 'center',
        distribution: 'center',
        gap: 'small',
        width: 'full',
        height: 'content',
        flex: 'none',
      },
    },
    {
      id: PRIVACY_BADGE_ELEMENT_ID,
      parentId: BADGES_ELEMENT_ID,
      component: 'box',
      purpose: 'Insignia de ejecución 100% local y privacidad garantizada',
      qualities: {
        direction: 'row',
        alignment: 'center',
        distribution: 'center',
        gap: 'small',
        spacingBlock: 'small',
        spacingInline: 'medium',
        shape: 'full',
        outline: 'subtle',
        surface: 'surfaceContainerLowest',
        width: 'content',
        height: 'content',
        flex: 'none',
      },
    },
    {
      id: PRIVACY_ICON_ELEMENT_ID,
      parentId: PRIVACY_BADGE_ELEMENT_ID,
      component: 'symbol',
      content: 'shield_lock',
      label: copy.privacyBadge,
      qualities: {
        textColor: 'brand',
        textSize: 'small',
      },
    },
    {
      id: PRIVACY_LABEL_ELEMENT_ID,
      parentId: PRIVACY_BADGE_ELEMENT_ID,
      component: 'paragraph',
      content: copy.privacyBadge,
      qualities: {
        textColor: 'light',
        textSize: 'small',
        fontWeight: 'medium',
      },
    },
    {
      id: ENGINE_BADGE_ELEMENT_ID,
      parentId: BADGES_ELEMENT_ID,
      component: 'box',
      purpose: 'Insignia de asesor personal exclusivo en dispositivo',
      qualities: {
        direction: 'row',
        alignment: 'center',
        distribution: 'center',
        gap: 'small',
        spacingBlock: 'small',
        spacingInline: 'medium',
        shape: 'full',
        outline: 'subtle',
        surface: 'surfaceContainerLowest',
        width: 'content',
        height: 'content',
        flex: 'none',
      },
    },
    {
      id: ENGINE_ICON_ELEMENT_ID,
      parentId: ENGINE_BADGE_ELEMENT_ID,
      component: 'symbol',
      content: 'home',
      label: copy.engineBadge,
      qualities: {
        textColor: 'brand',
        textSize: 'small',
      },
    },
    {
      id: ENGINE_LABEL_ELEMENT_ID,
      parentId: ENGINE_BADGE_ELEMENT_ID,
      component: 'paragraph',
      content: copy.engineBadge,
      qualities: {
        textColor: 'light',
        textSize: 'small',
        fontWeight: 'medium',
      },
    },
    {
      id: TITLE_ELEMENT_ID,
      parentId: CARD_ELEMENT_ID,
      component: 'heading',
      importance: 1,
      content: copy.readyHeading,
      qualities: {
        textAlign: 'center',
        flex: 'none',
      },
    },
    {
      id: MESSAGE_ELEMENT_ID,
      parentId: CARD_ELEMENT_ID,
      component: 'paragraph',
      content: copy.readyMessage,
      qualities: {
        textColor: 'muted',
        textSize: 'medium',
        lineHeight: 'relaxed',
        textAlign: 'center',
        flex: 'none',
      },
    },
    {
      id: STATUS_ROW_ELEMENT_ID,
      parentId: CARD_ELEMENT_ID,
      component: 'box',
      purpose: 'Indicador con icono Material Design de verificación de entorno local',
      qualities: {
        direction: 'row',
        alignment: 'center',
        distribution: 'center',
        gap: 'small',
        width: 'full',
        height: 'content',
        flex: 'none',
      },
    },
    {
      id: STATUS_ICON_ELEMENT_ID,
      parentId: STATUS_ROW_ELEMENT_ID,
      component: 'symbol',
      content: 'hourglass_top',
      label: copy.loadingStatusLabel,
      qualities: {
        textColor: 'brand',
        textSize: 'small',
      },
    },
    {
      id: STATUS_TEXT_ELEMENT_ID,
      parentId: STATUS_ROW_ELEMENT_ID,
      component: 'paragraph',
      content: copy.loadingStatusLabel,
      qualities: {
        textColor: 'brand',
        textSize: 'small',
        fontWeight: 'medium',
        textAlign: 'center',
      },
    },
    {
      id: ACTION_ELEMENT_ID,
      parentId: CARD_ELEMENT_ID,
      component: 'action',
      action: 'start',
      icon: 'hourglass_top',
      content: copy.loadingActionLabel,
      disabled: true,
      qualities: {
        variant: 'filled',
        shape: 'full',
        width: 'full',
        direction: 'row',
        alignment: 'center',
        distribution: 'center',
        gap: 'small',
        flex: 'none',
      },
    },
  ];
};

export const DEFAULT_SPECIFICATION = {
  id: __ID__,
  title: DEFAULT_TITLE,
  purpose: DEFAULT_PURPOSE,
  intention: DEFAULT_AIM_DESCRIPTION,
  tone: DEFAULT_TONE,
  logoSrc: NHIKO_LOGO_DATA_URI,
  limits: [
    ...DEFAULT_LIMITS,
  ],
} as const;

export const DEFAULT_AIM_BODY = {
  namespace: DEFAULT_NAMESPACE,
  rootElementId: ROOT_ELEMENT_ID,
  title: DEFAULT_TITLE,
  status: DEFAULT_STATUS,
  specification: DEFAULT_SPECIFICATION,
} as const;
