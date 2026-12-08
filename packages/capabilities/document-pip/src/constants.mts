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

export const PIP_SAVED_PROPERTIES_STORAGE_KEY = 'nhiko:user-data:properties:index';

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
    readonly compactTooltip: string;
    readonly expandTooltip: string;
    readonly userSpeakerLabel: string;
    readonly compactWaitingText: string;
    readonly compactPromptTitle: string;
    readonly expandPromptTitle: string;
    readonly compactActionLabel: string;
    readonly expandActionLabel: string;
    readonly dismissLabel: string;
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
    compactTooltip: 'Modo compacto',
    expandTooltip: 'Expandir ventana',
    userSpeakerLabel: 'Tú',
    compactWaitingText: 'Esperando voz...',
    compactPromptTitle: '¿Compactar ventana?',
    expandPromptTitle: '¿Expandir ventana?',
    compactActionLabel: 'Compactar',
    expandActionLabel: 'Expandir',
    dismissLabel: 'Cerrar',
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
    compactTooltip: 'Compact mode',
    expandTooltip: 'Expand window',
    userSpeakerLabel: 'You',
    compactWaitingText: 'Waiting for voice...',
    compactPromptTitle: 'Switch to compact?',
    expandPromptTitle: 'Expand window?',
    compactActionLabel: 'Compact',
    expandActionLabel: 'Expand',
    dismissLabel: 'Dismiss',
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
    compactTooltip: 'Kompaktmodus',
    expandTooltip: 'Fenster vergrößern',
    userSpeakerLabel: 'Du',
    compactWaitingText: 'Warte auf Stimme...',
    compactPromptTitle: 'Kompaktmodus?',
    expandPromptTitle: 'Fenster vergrößern?',
    compactActionLabel: 'Verkleinern',
    expandActionLabel: 'Vergrößern',
    dismissLabel: 'Schließen',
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
    compactTooltip: 'Mode compact',
    expandTooltip: 'Agrandir la fenêtre',
    userSpeakerLabel: 'Toi',
    compactWaitingText: 'En attente de voix...',
    compactPromptTitle: 'Mode compact ?',
    expandPromptTitle: 'Agrandir la fenêtre ?',
    compactActionLabel: 'Réduire',
    expandActionLabel: 'Agrandir',
    dismissLabel: 'Fermer',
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
    compactTooltip: 'コンパクト表示',
    expandTooltip: 'ウィンドウを拡大',
    userSpeakerLabel: 'あなた',
    compactWaitingText: '音声を待機中...',
    compactPromptTitle: '縮小表示にしますか？',
    expandPromptTitle: 'ウィンドウを拡大しますか？',
    compactActionLabel: '縮小',
    expandActionLabel: '拡大',
    dismissLabel: '閉じる',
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


