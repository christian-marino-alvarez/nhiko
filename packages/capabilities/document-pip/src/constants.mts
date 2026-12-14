export const __ID__ = 'document-pip';

export enum SignalType {
  OPEN = 'document-pip.open',
  UPDATE = 'document-pip.update',
  CLOSE = 'document-pip.close',
  OPENED = 'document-pip.opened',
  UPDATED = 'document-pip.updated',
  CLOSED = 'document-pip.closed',
  EVENT = 'document-pip.event',
  ERROR = 'document-pip.error',
}

export enum DataType {
  OPEN_PAYLOAD = 'DocumentPipOpenPayload',
  UPDATE_PAYLOAD = 'DocumentPipUpdatePayload',
  CLOSE_PAYLOAD = 'DocumentPipClosePayload',
  OPENED_RESULT = 'DocumentPipOpenedResult',
  UPDATED_RESULT = 'DocumentPipUpdatedResult',
  CLOSED_RESULT = 'DocumentPipClosedResult',
  EVENT_RESULT = 'DocumentPipEventResult',
  ERROR_RESULT = 'DocumentPipErrorResult',
  UNKNOWN = 'Unknown',
}

export const NHIKO_LOGO_SVG = `<svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="112" height="112" rx="26" fill="#FAF8F5" />
  <rect x="4.75" y="4.75" width="110.5" height="110.5" rx="25.25" stroke="#14213D" stroke-width="1.5" stroke-opacity="0.10" />
  <path d="M 60 24 L 60 84 M 60 58 C 60 44, 72 40, 82 40 C 92 40, 98 48, 98 62 L 98 84" stroke="#C89B5E" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#FAF8F5" stroke-width="19.5" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#14213D" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;

export const NHIKO_LOGO_DATA_URI = `data:image/svg+xml;utf8,${encodeURIComponent(NHIKO_LOGO_SVG)}`;

export const NHIKO_LOGO_MARK_SVG = `<svg viewBox="12 16 96 76" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <path d="M 60 24 L 60 84 M 60 58 C 60 44, 72 40, 82 40 C 92 40, 98 48, 98 62 L 98 84" stroke="#C89B5E" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#FAF8F5" stroke-width="19.5" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#14213D" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;

export const DEFAULT_PIP_LANGUAGE = 'es';

export const PIP_SAVED_PROPERTIES_STORAGE_KEY = 'nhiko:user-data:properties';

export const PIP_HYBRID_STATUS_STORAGE_KEY = 'nhiko:hybrid:runtime-status';

export const PIP_COMPACT_PREF_STORAGE_KEY = 'nhiko:pip:compact-mode';

export const PIP_EXPANDED_WIDTH = 380;

export const PIP_EXPANDED_HEIGHT = 480;

export const PIP_COMPACT_WIDTH = 304;

export const PIP_COMPACT_HEIGHT = 122;

export const PIP_MIN_EXPANDED_WIDTH = 320;

export const PIP_MIN_EXPANDED_HEIGHT = 360;

export const PIP_COMPACT_AUTO_SCREEN_MAX_WIDTH = 1366;

export const PIP_REQUIREMENTS_LABELS_BY_LANGUAGE: Record<
  string,
  {
    readonly title: string;
    readonly locale: string;
    readonly emptyCriteria: string;
    readonly greetingFallback: string;
    readonly defaultStatus: string;
    readonly preparingStatus: string;
    readonly speakingStatus: string;
    readonly listeningStatus: string;
    readonly pausedStatus: string;
    readonly pauseLabel: string;
    readonly resumeLabel: string;
    readonly pauseTooltip: string;
    readonly resumeTooltip: string;
    readonly savedPropertiesLabel: string;
    readonly savedPropertiesTooltip: string;
    readonly workspaceLabel: string;
    readonly workspaceTooltip: string;
    readonly compactTooltip: string;
    readonly expandTooltip: string;
    readonly userSpeakerLabel: string;
    readonly compactWaitingText: string;
    readonly compactPromptTitle: string;
    readonly expandPromptTitle: string;
    readonly compactActionLabel: string;
    readonly expandActionLabel: string;
    readonly dismissLabel: string;
    readonly confirmActionHeading: string;
    readonly confirmActionVoiceLabel: string;
    readonly confirmActionApproveLabel: string;
    readonly confirmActionRejectLabel: string;
    readonly rememberForSiteLabel: string;
    readonly hybridOnDeviceLabel: string;
    readonly hybridCloudLabel: string;
    readonly operation: Record<string, string>;
    readonly buildingType: Record<string, string>;
    readonly constructionPhase: Record<string, string>;
    readonly condition: Record<string, string>;
    readonly upTo: string;
    readonly from: string;
    readonly roomsSuffix: string;
    readonly bathroomsSuffix: string;
    readonly areaPrefix: string;
    readonly areaSuffix: string;
    readonly minFloorPrefix: string;
    readonly elevator: string;
    readonly garageAndStorage: string;
    readonly dealBreakerPrefix: string;
    readonly energyPrefix: string;
    readonly deliveryPrefix: string;
  }
> = {
  es: {
    title: 'Requisitos de búsqueda',
    locale: 'es-ES',
    emptyCriteria: 'Dime qué buscas y verás tus filtros aquí',
    greetingFallback: 'Reactivando a Nhiko...',
    defaultStatus: 'Nhiko listo',
    preparingStatus: 'Preparando...',
    speakingStatus: 'Hablando...',
    listeningStatus: 'Escuchando...',
    pausedStatus: 'En pausa',
    pauseLabel: 'Pausar',
    resumeLabel: 'Reanudar',
    pauseTooltip: 'Pausar micrófono y voz de Nhiko',
    resumeTooltip: 'Reanudar micrófono y voz de Nhiko',
    savedPropertiesLabel: 'Pisos',
    savedPropertiesTooltip: 'Abrir panel lateral de pisos guardados',
    workspaceLabel: 'App',
    workspaceTooltip: 'Abrir aplicación completa (Mis pisos, Citas, Historial y Datos)',
    compactTooltip: 'Modo compacto',
    expandTooltip: 'Expandir ventana',
    userSpeakerLabel: 'Tú',
    compactWaitingText: 'Esperando voz...',
    compactPromptTitle: '¿Compactar ventana?',
    expandPromptTitle: '¿Expandir ventana?',
    compactActionLabel: 'Compactar',
    expandActionLabel: 'Expandir',
    dismissLabel: 'Cerrar',
    confirmActionHeading: 'Confirmación requerida',
    confirmActionVoiceLabel: 'O di exactamente:',
    confirmActionApproveLabel: 'Confirmar',
    confirmActionRejectLabel: 'Cancelar',
    rememberForSiteLabel: 'Recordar en este sitio',
    hybridOnDeviceLabel: 'Local',
    hybridCloudLabel: 'Cloud',
    operation: {
      buy: 'Compra',
      rent: 'Alquiler',
      new_build: 'Obra nueva',
      investment: 'Inversión',
    },
    buildingType: {
      new_build: 'Obra nueva',
      resale: 'Segunda mano',
      indifferent: 'Obra nueva / 2ª mano',
    },
    constructionPhase: {
      off_plan: 'Sobre plano',
      under_construction: 'En construcción',
      key_ready: 'Llave en mano',
    },
    condition: {
      renovated: 'Reformado',
      good: 'Buen estado',
      needs_renovation: 'A reformar',
    },
    upTo: 'Hasta',
    from: 'Desde',
    roomsSuffix: '+ hab.',
    bathroomsSuffix: '+ baños',
    areaPrefix: '≥',
    areaSuffix: 'm²',
    minFloorPrefix: 'Planta ≥',
    elevator: 'Ascensor',
    garageAndStorage: 'Garaje y trastero',
    dealBreakerPrefix: 'Sin:',
    energyPrefix: 'Energía',
    deliveryPrefix: 'Entrega ≤',
  },
  en: {
    title: 'Search requirements',
    locale: 'en-US',
    emptyCriteria: 'Tell me what you want to filter here',
    greetingFallback: 'Reconnecting with Nhiko...',
    defaultStatus: 'Nhiko ready',
    preparingStatus: 'Preparing...',
    speakingStatus: 'Speaking...',
    listeningStatus: 'Listening...',
    pausedStatus: 'Paused',
    pauseLabel: 'Pause',
    resumeLabel: 'Resume',
    pauseTooltip: 'Pause Nhiko microphone and voice',
    resumeTooltip: 'Resume Nhiko microphone and voice',
    savedPropertiesLabel: 'Saved',
    savedPropertiesTooltip: 'Open saved properties side panel',
    workspaceLabel: 'App',
    workspaceTooltip: 'Open full workspace (Saved homes, Appointments, History & Data)',
    compactTooltip: 'Compact mode',
    expandTooltip: 'Expand window',
    userSpeakerLabel: 'You',
    compactWaitingText: 'Waiting for voice...',
    compactPromptTitle: 'Switch to compact?',
    expandPromptTitle: 'Expand window?',
    compactActionLabel: 'Compact',
    expandActionLabel: 'Expand',
    dismissLabel: 'Dismiss',
    confirmActionHeading: 'Confirmation required',
    confirmActionVoiceLabel: 'Or say exactly:',
    confirmActionApproveLabel: 'Confirm',
    confirmActionRejectLabel: 'Cancel',
    rememberForSiteLabel: 'Remember for this site',
    hybridOnDeviceLabel: 'On-Device',
    hybridCloudLabel: 'Cloud',
    operation: {
      buy: 'Buy',
      rent: 'Rent',
      new_build: 'New build',
      investment: 'Investment',
    },
    buildingType: {
      new_build: 'New build',
      resale: 'Resale',
      indifferent: 'New build / Resale',
    },
    constructionPhase: {
      off_plan: 'Off-plan',
      under_construction: 'Under construction',
      key_ready: 'Key ready',
    },
    condition: {
      renovated: 'Renovated',
      good: 'Good condition',
      needs_renovation: 'Needs renovation',
    },
    upTo: 'Up to',
    from: 'From',
    roomsSuffix: '+ beds',
    bathroomsSuffix: '+ baths',
    areaPrefix: '≥',
    areaSuffix: 'm²',
    minFloorPrefix: 'Floor ≥',
    elevator: 'Elevator',
    garageAndStorage: 'Garage & storage',
    dealBreakerPrefix: 'No:',
    energyPrefix: 'Energy',
    deliveryPrefix: 'Delivery ≤',
  },
  de: {
    title: 'Suchkriterien',
    locale: 'de-DE',
    emptyCriteria: 'Sag mir, wonach du suchst',
    greetingFallback: 'Nhiko wird reaktiviert...',
    defaultStatus: 'Nhiko bereit',
    preparingStatus: 'Wird vorbereitet...',
    speakingStatus: 'Spricht...',
    listeningStatus: 'Hört zu...',
    pausedStatus: 'Pausiert',
    pauseLabel: 'Pause',
    resumeLabel: 'Fortsetzen',
    pauseTooltip: 'Mikrofon und Stimme von Nhiko pausieren',
    resumeTooltip: 'Mikrofon und Stimme von Nhiko fortsetzen',
    savedPropertiesLabel: 'Merkliste',
    savedPropertiesTooltip: 'Gespeicherte Immobilien im Seitenpanel öffnen',
    workspaceLabel: 'App',
    workspaceTooltip: 'Vollansicht öffnen (Merkliste, Termine, Verlauf & Daten)',
    compactTooltip: 'Kompaktmodus',
    expandTooltip: 'Fenster vergrößern',
    userSpeakerLabel: 'Du',
    compactWaitingText: 'Warte auf Stimme...',
    compactPromptTitle: 'Kompaktmodus?',
    expandPromptTitle: 'Fenster vergrößern?',
    compactActionLabel: 'Verkleinern',
    expandActionLabel: 'Vergrößern',
    dismissLabel: 'Schließen',
    confirmActionHeading: 'Bestätigung erforderlich',
    confirmActionVoiceLabel: 'Oder sag genau:',
    confirmActionApproveLabel: 'Bestätigen',
    confirmActionRejectLabel: 'Abbrechen',
    rememberForSiteLabel: 'Für diese Website merken',
    hybridOnDeviceLabel: 'Lokal',
    hybridCloudLabel: 'Cloud',
    operation: {
      buy: 'Kaufen',
      rent: 'Mieten',
      new_build: 'Neubau',
      investment: 'Investment',
    },
    buildingType: {
      new_build: 'Neubau',
      resale: 'Bestand',
      indifferent: 'Neubau / Bestand',
    },
    constructionPhase: {
      off_plan: 'Vom Plan',
      under_construction: 'Im Bau',
      key_ready: 'Schlüsselfertig',
    },
    condition: {
      renovated: 'Renoviert',
      good: 'Guter Zustand',
      needs_renovation: 'Renovierungsbedürftig',
    },
    upTo: 'Bis',
    from: 'Ab',
    roomsSuffix: '+ Zi.',
    bathroomsSuffix: '+ Bäder',
    areaPrefix: '≥',
    areaSuffix: 'm²',
    minFloorPrefix: 'Etage ≥',
    elevator: 'Aufzug',
    garageAndStorage: 'Garage & Keller',
    dealBreakerPrefix: 'Ohne:',
    energyPrefix: 'Energie',
    deliveryPrefix: 'Übergabe ≤',
  },
  fr: {
    title: 'Critères de recherche',
    locale: 'fr-FR',
    emptyCriteria: 'Dites-moi ce que vous recherchez',
    greetingFallback: 'Réactivation de Nhiko...',
    defaultStatus: 'Nhiko prêt',
    preparingStatus: 'Préparation...',
    speakingStatus: 'En train de parler...',
    listeningStatus: 'À l’écoute...',
    pausedStatus: 'En pause',
    pauseLabel: 'Pause',
    resumeLabel: 'Reprendre',
    pauseTooltip: 'Mettre en pause le micro et la voix de Nhiko',
    resumeTooltip: 'Réactiver le micro et la voix de Nhiko',
    savedPropertiesLabel: 'Favoris',
    savedPropertiesTooltip: 'Ouvrir le panneau des biens enregistrés',
    workspaceLabel: 'App',
    workspaceTooltip: 'Ouvrir l’espace complet (Logements, Rendez-vous, Historique & Données)',
    compactTooltip: 'Mode compact',
    expandTooltip: 'Agrandir la fenêtre',
    userSpeakerLabel: 'Toi',
    compactWaitingText: 'En attente de voix...',
    compactPromptTitle: 'Mode compact ?',
    expandPromptTitle: 'Agrandir la fenêtre ?',
    compactActionLabel: 'Réduire',
    expandActionLabel: 'Agrandir',
    dismissLabel: 'Fermer',
    confirmActionHeading: 'Confirmation requise',
    confirmActionVoiceLabel: 'Ou dites exactement :',
    confirmActionApproveLabel: 'Confirmer',
    confirmActionRejectLabel: 'Annuler',
    rememberForSiteLabel: 'Mémoriser pour ce site',
    hybridOnDeviceLabel: 'Local',
    hybridCloudLabel: 'Cloud',
    operation: {
      buy: 'Acheter',
      rent: 'Louer',
      new_build: 'Neuf',
      investment: 'Investissement',
    },
    buildingType: {
      new_build: 'Neuf',
      resale: 'Ancien',
      indifferent: 'Neuf / Ancien',
    },
    constructionPhase: {
      off_plan: 'Sur plan',
      under_construction: 'En construction',
      key_ready: 'Clés en main',
    },
    condition: {
      renovated: 'Rénové',
      good: 'Bon état',
      needs_renovation: 'À rénover',
    },
    upTo: 'Jusqu’à',
    from: 'À partir de',
    roomsSuffix: '+ ch.',
    bathroomsSuffix: '+ sdb',
    areaPrefix: '≥',
    areaSuffix: 'm²',
    minFloorPrefix: 'Étage ≥',
    elevator: 'Ascenseur',
    garageAndStorage: 'Garage & cave',
    dealBreakerPrefix: 'Sans :',
    energyPrefix: 'Énergie',
    deliveryPrefix: 'Livraison ≤',
  },
  ja: {
    title: '検索条件',
    locale: 'ja-JP',
    emptyCriteria: '希望条件を話すとここに表示されます',
    greetingFallback: 'Nhikoを再起動しています...',
    defaultStatus: 'Nhiko 準備完了',
    preparingStatus: '準備中...',
    speakingStatus: '発話中...',
    listeningStatus: '聞き取り中...',
    pausedStatus: '一時停止',
    pauseLabel: '一時停止',
    resumeLabel: '再開',
    pauseTooltip: 'Nhikoのマイクと音声を一時停止',
    resumeTooltip: 'Nhikoのマイクと音声を再開',
    savedPropertiesLabel: '保存済み',
    savedPropertiesTooltip: '保存した物件パネルを開く',
    workspaceLabel: 'アプリ',
    workspaceTooltip: 'フルワークスペースを開く（物件・予定・履歴・データ）',
    compactTooltip: 'コンパクト表示',
    expandTooltip: 'ウィンドウを拡大',
    userSpeakerLabel: 'あなた',
    compactWaitingText: '音声を待機中...',
    compactPromptTitle: '縮小表示にしますか？',
    expandPromptTitle: 'ウィンドウを拡大しますか？',
    compactActionLabel: '縮小',
    expandActionLabel: '拡大',
    dismissLabel: '閉じる',
    confirmActionHeading: '確認が必要です',
    confirmActionVoiceLabel: 'または正確に言ってください:',
    confirmActionApproveLabel: '確認',
    confirmActionRejectLabel: 'キャンセル',
    rememberForSiteLabel: 'このサイトで記憶する',
    hybridOnDeviceLabel: 'ローカル',
    hybridCloudLabel: 'クラウド',
    operation: {
      buy: '購入',
      rent: '賃貸',
      new_build: '新築',
      investment: '投資',
    },
    buildingType: {
      new_build: '新築',
      resale: '中古',
      indifferent: '新築・中古',
    },
    constructionPhase: {
      off_plan: '未着工・青田売り',
      under_construction: '建築中',
      key_ready: '即入居可',
    },
    condition: {
      renovated: 'リフォーム済',
      good: '良好',
      needs_renovation: '要リフォーム',
    },
    upTo: '上限',
    from: '下限',
    roomsSuffix: '部屋以上',
    bathroomsSuffix: '浴室以上',
    areaPrefix: '≥',
    areaSuffix: 'm²',
    minFloorPrefix: '階数 ≥',
    elevator: 'エレベーター',
    garageAndStorage: '駐車場・倉庫付',
    dealBreakerPrefix: '除外:',
    energyPrefix: '省エネ',
    deliveryPrefix: '引渡 ≤',
  },
};

export const PIP_STYLES = `
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Sora', sans-serif;
        background: #faf8f5;
        color: #14213d;
        display: flex;
        flex-direction: column;
        height: 100vh;
        overflow: hidden;
        user-select: none;
      }
      header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-shrink: 0;
        padding: 10px 14px;
        background: #ffffff;
        border-bottom: 1px solid rgba(20, 33, 61, 0.08);
      }
      .brand {
        display: flex;
        align-items: center;
        flex-shrink: 0;
        gap: 8px;
      }
      .pip-orb-host {
        position: relative;
        width: 40px;
        height: 40px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .pip-orb-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
      }
      .pip-orb-logo {
        position: relative;
        z-index: 2;
        width: 58%;
        height: 58%;
        border-radius: 50%;
        background: #faf8f5;
        border: 1px solid rgba(20, 33, 61, 0.10);
        box-shadow: 0 1px 4px rgba(20, 33, 61, 0.18);
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
      }
      .pip-orb-logo svg {
        width: 66%;
        height: 66%;
        display: block;
      }
      .brand-name {
        font-size: 13px;
        font-weight: 700;
        color: #14213d;
      }
      .hybrid-badge {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 2px 7px;
        border-radius: 9999px;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.02em;
        white-space: nowrap;
        flex-shrink: 0;
        background: #e6f4ea;
        color: #137333;
        border: 1px solid rgba(19, 115, 51, 0.22);
        transition: background-color 0.2s ease, color 0.2s ease, border-color 0.2s ease;
      }
      .hybrid-badge[data-source="in_cloud"] {
        background: #e8f0fe;
        color: #174ea6;
        border-color: rgba(23, 78, 166, 0.24);
      }
      .header-actions {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 6px;
        min-width: 0;
      }
      .header-meta-row {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 6px;
      }
      .saved-panel-btn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 8px;
        border-radius: 9999px;
        border: 1px solid rgba(20, 33, 61, 0.14);
        background: #faf8f5;
        color: #14213d;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.18s ease, border-color 0.18s ease, transform 0.12s ease;
      }
      .saved-panel-btn:hover {
        background: #f4ece0;
        border-color: rgba(200, 155, 94, 0.55);
      }
      .saved-panel-btn:active {
        transform: scale(0.97);
      }
      .saved-panel-btn[data-has-items="true"] {
        background: #fdf6ec;
        border-color: rgba(200, 155, 94, 0.52);
      }
      .saved-star {
        color: #c89b5e;
        font-size: 12px;
        line-height: 1;
      }
      .saved-count {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 16px;
        height: 16px;
        padding: 0 4px;
        border-radius: 9999px;
        background: rgba(20, 33, 61, 0.08);
        color: #14213d;
        font-size: 10px;
        font-weight: 700;
      }
      .saved-panel-btn[data-has-items="true"] .saved-count {
        background: #14213d;
        color: #faf8f5;
      }
      .workspace-open-btn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 8px;
        border-radius: 9999px;
        border: 1px solid rgba(20, 33, 61, 0.14);
        background: #faf8f5;
        color: #14213d;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.18s ease, border-color 0.18s ease, transform 0.12s ease;
      }
      .workspace-open-btn:hover {
        background: #f4ece0;
        border-color: rgba(200, 155, 94, 0.55);
      }
      .workspace-open-btn:active {
        transform: scale(0.97);
      }
      .workspace-open-btn .material-symbols-outlined {
        font-family: "Material Symbols Outlined", sans-serif;
        font-variation-settings: "FILL" 0, "wght" 500, "GRAD" 0, "opsz" 20;
        font-size: 13px;
        line-height: 1;
        color: #c89b5e;
      }
      .status-pill {
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 11px;
        font-weight: 600;
        padding: 3px 8px;
        border-radius: 9999px;
        background: #e8f5e9;
        color: #2e7d32;
        transition: background-color 0.2s ease, color 0.2s ease;
      }
      .status-pill[data-state="loading"] {
        background: #fdf6ec;
        color: #9a6b24;
      }
      .status-pill[data-state="speaking"] {
        background: #eef2ff;
        color: #14213d;
      }
      .status-pill[data-state="paused"] {
        background: #f1f3f5;
        color: #5c6470;
      }
      .status-pill[data-state="paused"] .status-dot {
        animation: none;
        opacity: 0.7;
      }
      .mute-toggle-btn {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 3px 8px;
        border-radius: 9999px;
        border: 1px solid rgba(20, 33, 61, 0.14);
        background: #faf8f5;
        color: #14213d;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
        transition: background-color 0.18s ease, border-color 0.18s ease, color 0.18s ease, transform 0.12s ease;
      }
      .mute-toggle-btn:hover {
        background: #f4ece0;
        border-color: rgba(200, 155, 94, 0.55);
      }
      .mute-toggle-btn:active {
        transform: scale(0.97);
      }
      .mute-toggle-btn[data-muted="true"] {
        background: #14213d;
        border-color: #14213d;
        color: #faf8f5;
      }
      .mute-toggle-btn .material-symbols-outlined {
        font-family: "Material Symbols Outlined", sans-serif;
        font-variation-settings: "FILL" 0, "wght" 500, "GRAD" 0, "opsz" 20;
        font-size: 13px;
        line-height: 1;
      }
      .status-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: currentColor;
        animation: pulse 1.5s infinite ease-in-out;
      }
      @keyframes pulse {
        0%, 100% { opacity: 1; transform: scale(1); }
        50% { opacity: 0.4; transform: scale(1.2); }
      }
      .assistant-loading {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        color: rgba(20, 33, 61, 0.72);
      }
      .loading-dots {
        display: inline-flex;
        align-items: center;
        gap: 3px;
      }
      .loading-dots span {
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: #c89b5e;
        animation: dotBounce 1.2s infinite ease-in-out;
      }
      .loading-dots span:nth-child(2) { animation-delay: 0.15s; }
      .loading-dots span:nth-child(3) { animation-delay: 0.3s; }
      @keyframes dotBounce {
        0%, 80%, 100% { opacity: 0.35; transform: scale(0.8); }
        40% { opacity: 1; transform: scale(1.15); }
      }
      .requirements-bar {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        gap: 8px;
        padding: 10px 14px;
        background: rgba(255, 255, 255, 0.78);
        border-bottom: 1px solid rgba(20, 33, 61, 0.08);
        max-height: 128px;
        overflow-y: auto;
      }
      .requirements-bar[hidden] {
        display: none;
      }
      .req-header {
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: rgba(20, 33, 61, 0.62);
      }
      .req-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .req-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 10px;
        border-radius: 9999px;
        background: #ffffff;
        border: 1px solid rgba(20, 33, 61, 0.12);
        color: #14213d;
        font-size: 11px;
        font-weight: 500;
        line-height: 1.25;
        box-shadow: 0 1px 2px rgba(20, 33, 61, 0.04);
      }
      .req-chip--empty {
        background: rgba(20, 33, 61, 0.03);
        border-style: dashed;
        color: rgba(20, 33, 61, 0.58);
        box-shadow: none;
      }
      .req-chip--avoid {
        background: rgba(198, 40, 40, 0.05);
        border-color: rgba(198, 40, 40, 0.22);
        color: #7f1d1d;
      }
      .req-chip--avoid .material-symbols-outlined {
        color: #c62828;
      }
      .req-chip .material-symbols-outlined,
      .req-header .material-symbols-outlined {
        font-family: "Material Symbols Outlined", sans-serif;
        font-variation-settings: "FILL" 0, "wght" 500, "GRAD" 0, "opsz" 20;
        font-size: 14px;
        line-height: 1;
        color: #c89b5e;
        flex-shrink: 0;
      }
      .dialog-container {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        padding: 14px;
        gap: 12px;
        overflow: hidden;
      }
      .bubble-assistant {
        align-self: flex-start;
        background: #ffffff;
        color: #14213d;
        padding: 10px 14px;
        border-radius: 16px;
        border-bottom-left-radius: 4px;
        border: 1px solid rgba(20, 33, 61, 0.08);
        font-size: 13px;
        line-height: 1.45;
        box-shadow: 0 2px 8px rgba(20, 33, 61, 0.04);
        max-width: 88%;
        max-height: 220px;
        overflow-y: auto;
        word-break: break-word;
      }
      .user-container {
        align-self: flex-end;
        width: 100%;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 4px;
      }
      .user-label {
        font-size: 11px;
        font-weight: 600;
        color: #8b92a0;
        padding-right: 4px;
      }
      .bubble-user {
        background: #14213d;
        color: #ffffff;
        padding: 8px 12px;
        border-radius: 14px;
        border-bottom-right-radius: 4px;
        box-shadow: 0 2px 10px rgba(20, 33, 61, 0.12);
        width: 100%;
        min-height: 36px;
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
      }
      .transcript-viewport {
        width: 100%;
        max-height: 38px;
        line-height: 1.4;
        font-size: 13px;
        overflow-y: hidden;
        word-break: break-word;
        white-space: normal;
        display: block;
      }
      .transcript-content {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .transcript-row {
        line-height: 1.4;
        word-break: break-word;
      }
      .transcript-row.past {
        opacity: 0.65;
        font-size: 12px;
      }
      .transcript-row.active {
        color: #ffffff;
        font-weight: 500;
        font-size: 13px;
      }
      .transcript-preview {
        opacity: 0.85;
        font-style: italic;
        color: #fca311;
      }
      .transcript-empty {
        color: rgba(255, 255, 255, 0.45);
        font-style: italic;
        font-size: 12px;
        line-height: 1.4;
      }
      .confirm-banner {
        flex-shrink: 0;
        margin: 8px 12px;
        padding: 10px 12px;
        border-radius: 12px;
        background: #fff8eb;
        border: 1px solid #e0b872;
        display: flex;
        flex-direction: column;
        gap: 6px;
        font-size: 12px;
        color: #14213d;
        min-width: 0;
      }
      .confirm-banner[hidden] {
        display: none;
      }
      #confirm-action-heading {
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #9a6b24;
      }
      #confirm-action-origin {
        font-size: 10.5px;
        line-height: 1.25;
        color: rgba(20, 33, 61, 0.6);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #confirm-action-origin[hidden] {
        display: none;
      }
      #confirm-action-title {
        font-size: 13px;
        font-weight: 700;
        line-height: 1.3;
        color: #14213d;
        word-break: break-word;
      }
      #confirm-action-summary {
        font-size: 11px;
        line-height: 1.35;
        color: rgba(20, 33, 61, 0.72);
        word-break: break-word;
      }
      #confirm-action-summary[hidden] {
        display: none;
      }
      #confirm-action-voice-hint {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
        padding: 4px 8px;
        border-radius: 8px;
        background: rgba(20, 33, 61, 0.06);
        border: 1px solid rgba(20, 33, 61, 0.14);
        font-size: 11px;
        line-height: 1.25;
        color: #14213d;
        min-width: 0;
      }
      .confirm-action-voice-label {
        color: rgba(20, 33, 61, 0.72);
        flex-shrink: 0;
      }
      .confirm-action-voice-command {
        font-weight: 700;
        color: #14213d;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .confirm-banner-footer {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
      }
      #confirm-action-remember-wrap {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 11px;
        line-height: 1.25;
        color: rgba(20, 33, 61, 0.86);
        cursor: pointer;
        user-select: none;
        min-width: 0;
      }
      #confirm-action-remember-wrap[hidden] {
        display: none;
      }
      #confirm-action-remember {
        width: 14px;
        height: 14px;
        margin: 0;
        flex-shrink: 0;
        accent-color: #14213d;
        cursor: pointer;
      }
      #confirm-action-remember-label {
        min-width: 0;
        word-break: break-word;
      }
      .confirm-banner-actions {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
      }
      .confirm-btn {
        border: none;
        border-radius: 999px;
        padding: 5px 12px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      .confirm-btn-approve {
        background: #14213d;
        color: #faf8f5;
      }
      .confirm-btn-reject {
        background: #e9e4dc;
        color: #14213d;
      }
      .compact-toggle-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 22px;
        padding: 0;
        border-radius: 9999px;
        border: 1px solid rgba(20, 33, 61, 0.14);
        background: #faf8f5;
        color: #14213d;
        cursor: pointer;
        transition: background-color 0.18s ease, border-color 0.18s ease, transform 0.12s ease;
      }
      .compact-toggle-btn:hover {
        background: #f4ece0;
        border-color: rgba(200, 155, 94, 0.55);
      }
      .compact-toggle-btn:active {
        transform: scale(0.97);
      }
      .compact-toggle-btn .material-symbols-outlined {
        font-family: "Material Symbols Outlined", sans-serif;
        font-variation-settings: "FILL" 0, "wght" 500, "GRAD" 0, "opsz" 20;
        font-size: 13px;
        line-height: 1;
      }
      .compact-conversation-line {
        display: none;
        align-items: center;
        gap: 6px;
        padding: 5px 10px;
        background: #ffffff;
        border-bottom: 1px solid rgba(20, 33, 61, 0.06);
        flex-shrink: 0;
        min-width: 0;
      }
      .compact-line-speaker {
        font-size: 10px;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 9999px;
        background: #fdf6ec;
        color: #9a6b24;
        border: 1px solid rgba(200, 155, 94, 0.35);
        flex-shrink: 0;
      }
      .compact-conversation-line[data-speaker="user"] .compact-line-speaker {
        background: #14213d;
        color: #faf8f5;
        border-color: #14213d;
      }
      .compact-line-text {
        flex: 1;
        min-width: 0;
        font-size: 12px;
        line-height: 1.3;
        color: #14213d;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .compact-prompt-banner {
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 6px 10px;
        background: #fdf6ec;
        border-bottom: 1px solid rgba(200, 155, 94, 0.38);
        font-size: 11px;
        color: #14213d;
      }
      .compact-prompt-banner[hidden] {
        display: none;
      }
      .compact-prompt-title {
        font-weight: 600;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .compact-prompt-actions {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .compact-prompt-btn {
        border: none;
        border-radius: 9999px;
        padding: 3px 9px;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
      }
      .compact-prompt-btn-apply {
        background: #14213d;
        color: #faf8f5;
      }
      .compact-prompt-btn-dismiss {
        background: rgba(20, 33, 61, 0.08);
        color: #14213d;
        padding: 3px 7px;
      }
      body[data-compact="true"] header {
        padding: 7px 10px;
        gap: 8px;
      }
      body[data-compact="true"] .pip-orb-host {
        width: 34px;
        height: 34px;
      }
      body[data-compact="true"] .compact-conversation-line {
        display: flex;
      }
      body[data-compact="true"] .brand-name,
      body[data-compact="true"] #hybrid-mode-badge,
      body[data-compact="true"] .requirements-bar,
      body[data-compact="true"] .dialog-container,
      body[data-compact="true"] #toggle-mute-label,
      body[data-compact="true"] .saved-label,
      body[data-compact="true"] .workspace-label {
        display: none;
      }
      body[data-compact="true"] .header-actions {
        flex-direction: row;
        align-items: center;
        flex: 1;
        justify-content: flex-end;
        gap: 6px;
      }
      body[data-compact="true"] .header-meta-row {
        flex-wrap: nowrap;
        gap: 4px;
      }
      body[data-compact="true"] .mute-toggle-btn,
      body[data-compact="true"] .saved-panel-btn,
      body[data-compact="true"] .workspace-open-btn {
        padding: 3px 6px;
      }
      body[data-compact="true"][data-confirming="true"] header {
        padding: 4px 10px;
      }
      body[data-compact="true"][data-confirming="true"] .pip-orb-host {
        width: 28px;
        height: 28px;
      }
      body[data-compact="true"][data-confirming="true"] .compact-conversation-line,
      body[data-compact="true"][data-confirming="true"] .compact-prompt-banner,
      body[data-compact="true"][data-confirming="true"] .confirm-action-heading,
      body[data-compact="true"][data-confirming="true"] #confirm-action-origin,
      body[data-compact="true"][data-confirming="true"] .confirm-action-summary {
        display: none;
      }
      body[data-compact="true"][data-confirming="true"] .confirm-banner {
        margin: 3px 8px;
        padding: 4px 8px;
        gap: 3px;
        border-radius: 10px;
      }
      body[data-compact="true"][data-confirming="true"] #confirm-action-title {
        font-size: 11px;
        line-height: 1.2;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      body[data-compact="true"][data-confirming="true"] #confirm-action-voice-hint {
        flex-wrap: nowrap;
        padding: 2px 6px;
        border-radius: 6px;
        font-size: 10px;
        line-height: 1.2;
      }
      body[data-compact="true"][data-confirming="true"] .confirm-action-voice-command {
        white-space: nowrap;
      }
      body[data-compact="true"][data-confirming="true"] .confirm-banner-footer {
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
      }
      body[data-compact="true"][data-confirming="true"] #confirm-action-remember-wrap {
        flex: 1;
        min-width: 0;
        gap: 4px;
        font-size: 10px;
        line-height: 1.2;
      }
      body[data-compact="true"][data-confirming="true"] #confirm-action-remember {
        width: 12px;
        height: 12px;
      }
      body[data-compact="true"][data-confirming="true"] #confirm-action-remember-label {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      body[data-compact="true"][data-confirming="true"] .confirm-banner-actions {
        flex-shrink: 0;
        margin-left: auto;
        gap: 5px;
      }
      body[data-compact="true"][data-confirming="true"] .confirm-btn {
        padding: 3px 9px;
        font-size: 10.5px;
        line-height: 1.2;
      }
`;


