import type { ViewComponent } from '@nhiko/uca-view/types';

export const __ID__ = 'setup';

export const DEFAULT_NAMESPACE = 'nhiko';

export const PAGE_CAPABILITY_ID = 'page';

export const PROMPT_CAPABILITY_ID = 'prompt';

export const BROWSER_CAPABILITY_ID = 'browser';

export const TELEMETRY_CAPABILITY_ID = 'telemetry';

export const VIEW_UCA_ID = 'view';

export const ROOT_ELEMENT_ID = 'setup-root';

export const CARD_ELEMENT_ID = 'setup-card';

export const LOGO_ELEMENT_ID = 'setup-logo';

export const BADGES_ELEMENT_ID = 'setup-badges';

export const PRIVACY_BADGE_ELEMENT_ID = 'setup-privacy-badge';

export const PRIVACY_ICON_ELEMENT_ID = 'setup-privacy-icon';

export const PRIVACY_LABEL_ELEMENT_ID = 'setup-privacy-label';

export const ENGINE_BADGE_ELEMENT_ID = 'setup-engine-badge';

export const ENGINE_ICON_ELEMENT_ID = 'setup-engine-icon';

export const ENGINE_LABEL_ELEMENT_ID = 'setup-engine-label';

export const TITLE_ELEMENT_ID = 'setup-title';

export const MESSAGE_ELEMENT_ID = 'setup-message';

export const STATUS_ROW_ELEMENT_ID = 'setup-status-row';

export const STATUS_ICON_ELEMENT_ID = 'setup-status-icon';

export const STATUS_TEXT_ELEMENT_ID = 'setup-status-text';

export const PROGRESS_ELEMENT_ID = 'setup-progress';

export const ONBOARDING_PAGE_PATH = 'surface/pages/onboarding/index.html';

export const DEFAULT_LANGUAGE = 'es-ES';

export const DEFAULT_LOCALE = 'es';

export const DEFAULT_TITLE = 'Nhiko — Instalación y Verificación del Modelo';

export const DEFAULT_STATUS = 'loading';

export const READY_STATUS = 'ready';

export const DEFAULT_PROGRESS = 0;

export const READY_PROGRESS = 100;

export const DEFAULT_TONE = 'brand';

export interface SetupCopy {
  readonly title: string;
  readonly heading: string;
  readonly message: string;
  readonly privacyBadge: string;
  readonly engineBadge: string;
  readonly checkingLabel: string;
  readonly progressLabel: string;
  readonly configuringLabel: string;
  readonly readyLabel: string;
}

export const SETUP_COPY_BY_LOCALE: Readonly<Record<string, SetupCopy>> = {
  es: {
    title: 'Nhiko — Instalación y Verificación del Modelo',
    heading: 'Instalando y verificando Nhiko',
    message:
      'Estamos validando, descargando el modelo operativo local y creando tu sesión en el navegador para que Nhiko responda al instante y de forma 100 % privada en tu dispositivo.',
    privacyBadge: '100% En tu Dispositivo',
    engineBadge: 'Modelo Local Exclusivo',
    checkingLabel: 'Comprobando disponibilidad del modelo local...',
    progressLabel: 'Descargando modelo de Nhiko',
    configuringLabel: 'Nhiko está configurando el navegador y preparando la sesión para su uso...',
    readyLabel: 'Modelo y sesión de Nhiko listos (100%)',
  },
  en: {
    title: 'Nhiko — Setup & Model Verification',
    heading: 'Installing & verifying Nhiko',
    message:
      'We are validating, downloading the local operational model, and creating your browser session so Nhiko responds instantly and 100% privately on your device.',
    privacyBadge: '100% On-Device',
    engineBadge: 'Exclusive Local Model',
    checkingLabel: 'Checking local model availability...',
    progressLabel: 'Downloading Nhiko model',
    configuringLabel: 'Nhiko is configuring the browser and preparing your session for use...',
    readyLabel: 'Nhiko model and session ready (100%)',
  },
  fr: {
    title: 'Nhiko — Installation et Vérification du Modèle',
    heading: 'Installation et vérification de Nhiko',
    message:
      'Nous validons, téléchargeons le modèle opérationnel local et préparons votre session dans le navigateur afin que Nhiko réponde instantanément et de manière 100 % privée.',
    privacyBadge: '100 % Sur votre Appareil',
    engineBadge: 'Modèle Local Exclusif',
    checkingLabel: 'Vérification de la disponibilité du modèle local...',
    progressLabel: 'Téléchargement du modèle de Nhiko',
    configuringLabel: 'Nhiko configure le navigateur et prépare la session pour son utilisation...',
    readyLabel: 'Modèle et session de Nhiko prêts (100 %)',
  },
  de: {
    title: 'Nhiko — Einrichtung & Modellprüfung',
    heading: 'Nhiko wird eingerichtet und geprüft',
    message:
      'Wir validieren, laden das lokale Betriebsmodell herunter und bereiten Ihre Browsersitzung vor, damit Nhiko sofort und zu 100 % privat antwortet.',
    privacyBadge: '100 % Auf Ihrem Gerät',
    engineBadge: 'Exklusives Lokales Modell',
    checkingLabel: 'Verfügbarkeit des lokalen Modells wird geprüft...',
    progressLabel: 'Modell von Nhiko wird heruntergeladen',
    configuringLabel: 'Nhiko konfiguriert den Browser und bereitet die Sitzung für die Nutzung vor...',
    readyLabel: 'Modell und Sitzung von Nhiko bereit (100 %)',
  },
  it: {
    title: 'Nhiko — Installazione e Verifica del Modello',
    heading: 'Installazione e verifica di Nhiko',
    message:
      'Stiamo validando, scaricando il modello operativo locale e preparando la sessione nel browser affinché Nhiko risponda istantaneamente e in modo 100% privato.',
    privacyBadge: '100% Sul tuo Dispositivo',
    engineBadge: 'Modello Locale Esclusivo',
    checkingLabel: 'Verifica della disponibilità del modello locale...',
    progressLabel: 'Download del modello di Nhiko',
    configuringLabel: 'Nhiko sta configurando il browser e preparando la sessione per l’uso...',
    readyLabel: 'Modello e sessione di Nhiko pronti (100%)',
  },
  pt: {
    title: 'Nhiko — Instalação e Verificação do Modelo',
    heading: 'Instalando e verificando o Nhiko',
    message:
      'Estamos validando, baixando o modelo operacional local e preparando sua sessão no navegador para que o Nhiko responda instantaneamente e de forma 100% privada.',
    privacyBadge: '100% No seu Dispositivo',
    engineBadge: 'Modelo Local Exclusivo',
    checkingLabel: 'Verificando disponibilidade do modelo local...',
    progressLabel: 'Baixando modelo do Nhiko',
    configuringLabel: 'O Nhiko está configurando o navegador e preparando a sessão para uso...',
    readyLabel: 'Modelo e sessão do Nhiko prontos (100%)',
  },
} as const;

export const formatBytesProgress = (loaded: number, total: number): string => {
  if (total <= 100) {
    const pct = Math.min(100, Math.max(0, Math.round((loaded / (total || 1)) * 100)));
    return `${pct}%`;
  }
  const formatUnit = (bytes: number): string => {
    if (bytes >= 1_073_741_824) {
      return `${(bytes / 1_073_741_824).toFixed(2)} GB`;
    }
    if (bytes >= 1_048_576) {
      return `${(bytes / 1_048_576).toFixed(1)} MB`;
    }
    if (bytes >= 1_024) {
      return `${(bytes / 1_024).toFixed(0)} KB`;
    }
    return `${Math.round(bytes)} B`;
  };
  const pct = Math.min(100, Math.max(0, Math.round((loaded / total) * 100)));
  return `${formatUnit(loaded)} / ${formatUnit(total)} (${pct}%)`;
};

export const resolveSetupCopy = (language?: string): SetupCopy => {
  const normalized = language?.trim().toLowerCase() ?? DEFAULT_LOCALE;
  const locale = normalized.split('-')[0] || DEFAULT_LOCALE;
  return SETUP_COPY_BY_LOCALE[locale] ?? SETUP_COPY_BY_LOCALE[DEFAULT_LOCALE];
};

export const NHIKO_LOGO_SVG = `<svg width="96" height="96" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="4" y="4" width="112" height="112" rx="26" fill="#FAF8F5"/><rect x="4.75" y="4.75" width="110.5" height="110.5" rx="25.25" stroke="#14213D" stroke-width="1.5" stroke-opacity="0.10"/><path d="M 60 24 L 60 84 M 60 58 C 60 44, 72 40, 82 40 C 92 40, 98 48, 98 62 L 98 84" stroke="#C89B5E" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#FAF8F5" stroke-width="19.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#14213D" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export const NHIKO_LOGO_DATA_URI = `data:image/svg+xml;utf8,${encodeURIComponent(NHIKO_LOGO_SVG)}`;

export const DEFAULT_PURPOSE =
  'Validar y chequear en la página de instalación que disponemos del modelo operativo local para que AssistantUca funcione como Nhiko, mostrando la barra de progreso de carga o descarga del modelo';

export const DEFAULT_AIM_DESCRIPTION =
  'Presentar la página de instalación y verificación de Nhiko centrada a pantalla completa con el emblema agéntico, insignias de privacidad local, estado de validación y barra de progreso (0..100%) de carga o descarga del modelo';

export const DEFAULT_LIMITS: readonly string[] = [
  'Comenzar por un contenedor raíz box centrado a pantalla completa (id: "setup-root", parentId: "body", width: "full", height: "screen", direction: "column", alignment: "center", distribution: "center")',
  'Incluir una única tarjeta central card adaptada a la resolución del navegador (id: "setup-card", parentId: "setup-root", width: "half", maxWidth: "wide", minWidth: "regular", direction: "column", alignment: "center", gap: "medium", spacing: "xlarge", shape: "extraLarge", elevation: "level2")',
  'Dentro de la tarjeta incluir en orden: el emblema de Nhiko en el centro (picture#setup-logo), insignias en fila adaptable (box#setup-badges con direction: "row", wrap: "wrap"), título de instalación (heading#setup-title), explicación de validación del modelo operativo local (paragraph#setup-message), fila de estado (box#setup-status-row) y barra de progreso (progress#setup-progress)',
] as const;

export const buildSetupLimits = (language?: string): readonly string[] => {
  const copy = resolveSetupCopy(language);
  return [
    DEFAULT_LIMITS[0],
    DEFAULT_LIMITS[1],
    `Dentro de la tarjeta incluir en orden: picture#setup-logo centrado, insignias (${copy.privacyBadge} y ${copy.engineBadge}), heading#setup-title ("${copy.heading}"), paragraph#setup-message ("${copy.message}") y progress#setup-progress ("${copy.progressLabel}")`,
  ];
};

export const buildSetupComponents = (
  language?: string,
): readonly ViewComponent[] => {
  const copy = resolveSetupCopy(language);
  return [
    {
      id: ROOT_ELEMENT_ID,
      parentId: 'body',
      component: 'box',
      purpose: 'Contenedor espacial raíz a pantalla completa de la página de instalación',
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
      purpose: 'Tarjeta tonal central de instalación y verificación del modelo de Nhiko adaptada a la resolución del viewport',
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
      purpose: 'Contenedor de insignias de privacidad local y modelo exclusivo adaptables en horizontal',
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
      purpose: 'Insignia de ejecución 100% local en dispositivo',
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
      purpose: 'Insignia de modelo local exclusivo',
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
      content: 'memory',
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
      content: copy.heading,
      qualities: {
        textAlign: 'center',
        flex: 'none',
      },
    },
    {
      id: MESSAGE_ELEMENT_ID,
      parentId: CARD_ELEMENT_ID,
      component: 'paragraph',
      content: copy.message,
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
      purpose: 'Indicador con icono Material Design del estado de verificación del modelo',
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
      content: 'auto_awesome',
      label: copy.progressLabel,
      qualities: {
        textColor: 'brand',
        textSize: 'small',
      },
    },
    {
      id: STATUS_TEXT_ELEMENT_ID,
      parentId: STATUS_ROW_ELEMENT_ID,
      component: 'paragraph',
      content: `${copy.progressLabel} (0%)`,
      qualities: {
        textColor: 'brand',
        textSize: 'small',
        fontWeight: 'medium',
        textAlign: 'center',
      },
    },
    {
      id: PROGRESS_ELEMENT_ID,
      parentId: CARD_ELEMENT_ID,
      component: 'progress',
      label: copy.progressLabel,
      value: DEFAULT_PROGRESS,
      total: READY_PROGRESS,
      qualities: {
        width: 'full',
        shape: 'full',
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
  progress: DEFAULT_PROGRESS,
  specification: DEFAULT_SPECIFICATION,
} as const;

