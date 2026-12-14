export const WORKSPACE_UCA_ID = 'workspace';
export const WORKSPACE_ROOT_ELEMENT_ID = 'workspace-root';
export const WORKSPACE_SHELL_ELEMENT_ID = 'workspace-shell';
export const WORKSPACE_STYLES_ELEMENT_ID = 'workspace-styles';
export const WORKSPACE_LOGO_ID = 'workspace-logo';
export const WORKSPACE_TITLE_ID = 'workspace-title';
export const WORKSPACE_SUBTITLE_ID = 'workspace-subtitle';
export const WORKSPACE_NAV_SLOT_ID = 'workspace-nav-slot';
export const WORKSPACE_CONTENT_SLOT_ID = 'workspace-content-slot';
export const WORKSPACE_LOGO_SLOT_SELECTOR = '#workspace-logo-slot';
export const WORKSPACE_BRAND_TEXT_SELECTOR = '#workspace-brand-text';
export const WORKSPACE_NAV_HOST_SELECTOR = '#workspace-nav-host';
export const WORKSPACE_CONTENT_HOST_SELECTOR = '#workspace-content-host';
export const WORKSPACE_DEFAULT_LANGUAGE = 'es';
export const WORKSPACE_TOAST_DURATION_MS = 2600;
export const WORKSPACE_MATERIAL_DIMENSIONS = {
  width: 1280,
  height: 900,
} as const;

export const WORKSPACE_NAV_EVENTS = ['click'] as const;
export const WORKSPACE_CONTENT_EVENTS = ['click', 'input', 'change'] as const;

export const WORKSPACE_LOGO_DATA_URI =
  'data:image/svg+xml;utf8,%3Csvg%20width%3D%22512%22%20height%3D%22512%22%20viewBox%3D%220%200%20120%20120%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Crect%20x%3D%224%22%20y%3D%224%22%20width%3D%22112%22%20height%3D%22112%22%20rx%3D%2226%22%20fill%3D%22%23FAF8F5%22%2F%3E%3Crect%20x%3D%224.75%22%20y%3D%224.75%22%20width%3D%22110.5%22%20height%3D%22110.5%22%20rx%3D%2225.25%22%20stroke%3D%22%2314213D%22%20stroke-width%3D%221.5%22%20stroke-opacity%3D%220.10%22%2F%3E%3Cpath%20d%3D%22M%2060%2024%20L%2060%2084%20M%2060%2058%20C%2060%2044%2C%2072%2040%2C%2082%2040%20C%2092%2040%2C%2098%2048%2C%2098%2062%20L%2098%2084%22%20stroke%3D%22%23C89B5E%22%20stroke-width%3D%2213.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M%2022%2084%20L%2022%2058%20C%2022%2044%2C%2032%2040%2C%2041%2040%20C%2050%2040%2C%2060%2046%2C%2060%2062%20L%2060%2084%22%20stroke%3D%22%23FAF8F5%22%20stroke-width%3D%2219.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3Cpath%20d%3D%22M%2022%2084%20L%2022%2058%20C%2022%2044%2C%2032%2040%2C%2041%2040%20C%2050%2040%2C%2060%2046%2C%2060%2062%20L%2060%2084%22%20stroke%3D%22%2314213D%22%20stroke-width%3D%2213.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E';

export const WORKSPACE_SHELL_MARKUP = `<header id="workspace-topbar" class="nh-topbar">
  <div class="nh-topbar-inner">
    <div class="nh-brand">
      <div class="nh-orb-wrap">
        <span class="nh-silk-orb"></span>
        <div id="workspace-logo-slot" class="nh-logo-squircle"></div>
      </div>
      <div id="workspace-brand-text" class="nh-brand-text"></div>
    </div>
    <div id="workspace-nav-host" class="nh-nav-host"></div>
  </div>
</header>
<div id="workspace-content-host" class="nh-content-host"></div>`;

export const WORKSPACE_STORAGE_KEYS = {
  PROFILE: 'nhiko:user-data:profile',
  REQUIREMENTS: 'nhiko:user-data:requirements',
  PROPERTIES: 'nhiko:user-data:properties',
  PROPERTIES_INDEX: 'nhiko:user-data:properties:index',
  PROPERTY_DETAIL_PREFIX: 'nhiko:user-data:properties:detail:',
  APPOINTMENTS: 'nhiko:user-data:appointments',
  NAVIGATION_SESSION: 'nhiko:navigation:session',
  SESSION_MEMORY: 'nhiko.assistant.session.memory',
} as const;

export const WORKSPACE_TABS = [
  'properties',
  'appointments',
  'history',
  'personal-data',
  'sensitive-data',
] as const;

export const WORKSPACE_NOTE_TAGS = [
  'visit',
  'pros',
  'cons',
  'question',
  'renovation',
  'general',
] as const;

export const WORKSPACE_OS_PLATFORMS = ['macos', 'windows', 'linux'] as const;

export const WORKSPACE_BOOT_PHASES = [
  'idle',
  'css-mount',
  'material-query',
  'css-apply',
  'shell-render',
  'logo-render',
  'title-render',
  'subtitle-render',
  'nav-render',
  'content-render',
  'ready',
] as const;

export const WORKSPACE_CHILD_SIGNALS = {
  CSS_MOUNT: 'style.mount',
  CSS_APPLY: 'style.apply',
  CSS_MOUNTED: 'style.mounted',
  CSS_APPLIED: 'style.applied',
  CSS_ERROR: 'style.error',
  MATERIAL_QUERY: 'material.query',
  MATERIAL_PROVIDED: 'material.provided',
  MATERIAL_ERROR: 'material.error',
  COMPONENT_RENDER: 'component.render',
  COMPONENT_UPDATE: 'component.update',
  COMPONENT_RENDERED: 'component.rendered',
  COMPONENT_UPDATED: 'component.updated',
  COMPONENT_EVENT: 'component.event',
  COMPONENT_ERROR: 'component.error',
  PICTURE_RENDER: 'picture.render',
  PICTURE_CREATED: 'picture.created',
  PICTURE_ERROR: 'picture.error',
  HEADING_RENDER: 'heading.render',
  HEADING_CREATED: 'heading.created',
  HEADING_ERROR: 'heading.error',
  PARAGRAPH_RENDER: 'paragraph.render',
  PARAGRAPH_CREATED: 'paragraph.created',
  PARAGRAPH_ERROR: 'paragraph.error',
} as const;

export const WORKSPACE_CHILD_DATA_TYPES = {
  CSS_MOUNT_PAYLOAD: 'mount.payload',
  CSS_APPLY_PAYLOAD: 'apply.payload',
  CSS_MOUNTED_RESULT: 'mounted.result',
  CSS_APPLIED_RESULT: 'applied.result',
  CSS_ERROR: 'css.error',
  MATERIAL_QUERY_REQUEST: 'query.request',
  MATERIAL_MODEL: 'material.model',
  MATERIAL_ERROR: 'material.error',
  COMPONENT_RENDER_PAYLOAD: 'render.payload',
  COMPONENT_UPDATE_PAYLOAD: 'update.payload',
  COMPONENT_RENDERED_RESULT: 'rendered.result',
  COMPONENT_UPDATED_RESULT: 'updated.result',
  COMPONENT_EVENT_CONTEXT: 'event.context',
  COMPONENT_ERROR: 'component.error',
  PICTURE_BODY: 'picture.body',
  PICTURE_ERROR: 'picture.error',
  HEADING_BODY: 'heading.body',
  HEADING_ERROR: 'heading.error',
  PARAGRAPH_BODY: 'paragraph.body',
  PARAGRAPH_ERROR: 'paragraph.error',
} as const;

export const SignalType = {
  RENDER: 'workspace.render',
  HASH_CHANGED: 'workspace.hash-changed',
  TOAST_SHOW: 'workspace.toast-show',

  RENDERED: 'workspace.rendered',
  PROPERTY_ACTION: 'workspace.property-action',
  APPOINTMENT_ACTION: 'workspace.appointment-action',
  HISTORY_ACTION: 'workspace.history-action',
  PROFILE_ACTION: 'workspace.profile-action',
  STORAGE_ACTION: 'workspace.storage-action',
  BOOKMARKS_ACTION: 'workspace.bookmarks-action',
  UTILITY_ACTION: 'workspace.utility-action',
} as const;

export const DataType = {
  RENDER_PAYLOAD: 'workspace.render.payload',
  HASH_CHANGED_PAYLOAD: 'workspace.hash-changed.payload',
  TOAST_SHOW_PAYLOAD: 'workspace.toast-show.payload',
  RENDERED_RESULT: 'workspace.rendered.result',
  PROPERTY_ACTION_RESULT: 'workspace.property-action.result',
  APPOINTMENT_ACTION_RESULT: 'workspace.appointment-action.result',
  HISTORY_ACTION_RESULT: 'workspace.history-action.result',
  PROFILE_ACTION_RESULT: 'workspace.profile-action.result',
  STORAGE_ACTION_RESULT: 'workspace.storage-action.result',
  BOOKMARKS_ACTION_RESULT: 'workspace.bookmarks-action.result',
  UTILITY_ACTION_RESULT: 'workspace.utility-action.result',
} as const;

export interface WorkspaceLocaleLabels {
  numberLocale: string;
  brandTitle: string;
  brandSubtitle: string;
  localOnlyBadge: string;
  tabs: Record<'properties' | 'appointments' | 'history' | 'personal-data' | 'sensitive-data', string>;
  filters: {
    searchPlaceholder: string;
    all: string;
    withNotes: string;
    highMatch: string;
    fiveStars: string;
    allPortals: string;
    sortRating: string;
    sortMatch: string;
    sortRecent: string;
    sortPriceAsc: string;
    bookmarksPillTitle: string;
    bookmarksRequestPermission: string;
    bookmarksSyncNow: string;
    bookmarksSyncedSuffix: string;
  };
  properties: {
    emptyTitle: string;
    emptyHint: string;
    originPrefix: string;
    bookmarkBadge: string;
    matchSuffix: string;
    autoBadge: string;
    manualBadge: string;
    resetRatingTitle: string;
    noPrice: string;
    roomsUnit: string;
    bathroomsUnit: string;
    terraceFeature: string;
    garageFeature: string;
    elevatorFeature: string;
    notesAction: string;
    viewListing: string;
    scheduleVisit: string;
    removeProperty: string;
    statusLabels: Record<string, string>;
    drawerTitle: string;
    closeDrawer: string;
    noNotesYet: string;
    noteTagLabel: string;
    notePlaceholder: string;
    addNoteBtn: string;
    deleteNoteBtn: string;
    originUser: string;
    originAssistant: string;
    noteTags: Record<'visit' | 'pros' | 'cons' | 'question' | 'renovation' | 'general', string>;
  };
  appointments: {
    title: string;
    subtitle: string;
    newAppointmentBtn: string;
    cancelFormBtn: string;
    propertyLabel: string;
    noPropertyOption: string;
    dateLabel: string;
    timeLabel: string;
    contactLabel: string;
    addressLabel: string;
    notesLabel: string;
    saveAppointmentBtn: string;
    upcomingTitle: string;
    pastTitle: string;
    emptyTitle: string;
    emptyHint: string;
    linkedQuestionsTitle: string;
    markCompleted: string;
    markPending: string;
    deleteBtn: string;
    completedBadge: string;
    pendingBadge: string;
  };
  history: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    originAll: string;
    originAssisted: string;
    originUser: string;
    clearHistoryBtn: string;
    todayLabel: string;
    yesterdayLabel: string;
    emptyTitle: string;
    emptyHint: string;
    assistedBadge: string;
    manualBadge: string;
    savedPropertyBadge: string;
    openLink: string;
    deleteEntry: string;
  };
  personalData: {
    title: string;
    subtitle: string;
    enginesTitle: string;
    refreshEnginesBtn: string;
    profileTitle: string;
    profileNameLabel: string;
    saveNameBtn: string;
    requirementsTitle: string;
    noRequirements: string;
    clearRequirementsBtn: string;
    rawStorageTitle: string;
    rawStorageEmpty: string;
    copyJsonBtn: string;
    downloadJsonBtn: string;
    deleteKeyBtn: string;
    logsTitle: string;
    logsDesc: string;
    logsLinesUnit: string;
    downloadLogsBtn: string;
    clearLogsBtn: string;
    logsDownloadedToast: string;
    logsClearedToast: string;
    logsEmptyToast: string;
    engineCards: {
      bookmarksTitle: string;
      bookmarksDesc: string;
      localTitle: string;
      localDesc: string;
      indexedDbTitle: string;
      indexedDbDesc: string;
      sessionTitle: string;
      sessionDesc: string;
      cacheTitle: string;
      cacheDesc: string;
      grantedLabel: string;
      notGrantedLabel: string;
      keysUnit: string;
      pagesUnit: string;
      memoriesUnit: string;
      modelsUnit: string;
    };
  };
  sensitiveData: {
    title: string;
    subtitle: string;
    revealBtn: string;
    maskBtn: string;
    exportAllBtn: string;
    wipeAllBtn: string;
    shieldsTitle: string;
    shields: Array<{ title: string; detail: string }>;
    budgetCardTitle: string;
    contactsCardTitle: string;
    memoryCardTitle: string;
    noSensitiveData: string;
    devtoolsTitle: string;
    devtoolsSubtitle: string;
    devtoolsSteps: string[];
    osPathsTitle: string;
    osPaths: Record<'macos' | 'windows' | 'linux', string>;
    consoleCommandsTitle: string;
    consoleInspectSnippet: string;
    consoleDeleteSnippet: string;
    copyCommandBtn: string;
  };
  modal: {
    cancel: string;
    confirm: string;
    deleteKeyTitle: string;
    deleteKeyBody: string;
    clearHistoryTitle: string;
    clearHistoryBody: string;
    wipeAllTitle: string;
    wipeAllBody: string;
    wipeEmbeddingsLabel: string;
    wipeCacheLabel: string;
    wipeBookmarksLabel: string;
  };
  toasts: {
    copied: string;
    downloaded: string;
    dismiss: string;
  };
}

export const WORKSPACE_LABELS_BY_LANGUAGE: Record<string, WorkspaceLocaleLabels> = {
  es: {
    numberLocale: 'es-ES',
    brandTitle: 'Nhiko Workspace',
    brandSubtitle: 'Tu espacio local de búsqueda y privacidad',
    localOnlyBadge: '🔒 100% Local',
    tabs: {
      properties: 'Mis pisos',
      appointments: 'Citas',
      history: 'Historial de navegación',
      'personal-data': 'Datos personales',
      'sensitive-data': 'Datos sensibles',
    },
    filters: {
      searchPlaceholder: 'Buscar por título, zona o nota...',
      all: 'Todos',
      withNotes: 'Con notas',
      highMatch: '≥ 85%',
      fiveStars: '5★',
      allPortals: 'Todos los orígenes',
      sortRating: 'Mejor valoración',
      sortMatch: 'Mayor ajuste',
      sortRecent: 'Más recientes',
      sortPriceAsc: 'Menor precio',
      bookmarksPillTitle: 'Favoritos · Nhiko / Mis pisos',
      bookmarksRequestPermission: 'Conectar marcadores',
      bookmarksSyncNow: 'Sincronizar',
      bookmarksSyncedSuffix: 'sincronizados',
    },
    properties: {
      emptyTitle: 'Todavía no hay pisos que coincidan',
      emptyHint: 'Guarda viviendas desde el asistente o ajusta los filtros superiores para revisarlas aquí.',
      originPrefix: 'Origen',
      bookmarkBadge: 'Favorito',
      matchSuffix: '% ajuste',
      autoBadge: 'Auto',
      manualBadge: 'Tu nota',
      resetRatingTitle: 'Restaurar valoración automática',
      noPrice: 'Precio sin indicar',
      roomsUnit: 'habs',
      bathroomsUnit: 'baños',
      terraceFeature: 'Terraza',
      garageFeature: 'Garaje',
      elevatorFeature: 'Ascensor',
      notesAction: 'Notas',
      viewListing: 'Ver ficha',
      scheduleVisit: 'Cita',
      removeProperty: 'Eliminar',
      statusLabels: {
        favorite: 'Favorito',
        comparing: 'Comparando',
        visited: 'Visitado',
        seen: 'Visto',
        discarded: 'Descartado',
      },
      drawerTitle: 'Notas y comentarios',
      closeDrawer: 'Cerrar panel de notas',
      noNotesYet: 'Sin notas todavía. Añade preguntas para la visita, pros o detalles clave.',
      noteTagLabel: 'Etiqueta',
      notePlaceholder: 'Escribe una nota sobre este piso...',
      addNoteBtn: 'Guardar nota',
      deleteNoteBtn: 'Borrar',
      originUser: 'Tú',
      originAssistant: 'Nhiko',
      noteTags: {
        visit: 'Visita',
        pros: 'A favor',
        cons: 'En contra',
        question: 'Pregunta',
        renovation: 'Reforma',
        general: 'General',
      },
    },
    appointments: {
      title: 'Agenda de visitas',
      subtitle: 'Organiza citas vinculadas a tus pisos guardados y lleva tus preguntas preparadas',
      newAppointmentBtn: '+ Nueva cita',
      cancelFormBtn: 'Cancelar',
      propertyLabel: 'Piso vinculado',
      noPropertyOption: 'Sin piso asociado',
      dateLabel: 'Fecha',
      timeLabel: 'Hora',
      contactLabel: 'Contacto / Agencia',
      addressLabel: 'Dirección / Punto de encuentro',
      notesLabel: 'Notas de la visita',
      saveAppointmentBtn: 'Guardar cita',
      upcomingTitle: 'Próximas visitas',
      pastTitle: 'Visitas completadas o pasadas',
      emptyTitle: 'No tienes citas programadas',
      emptyHint: 'Crea una nueva cita o pulsa «Cita» en cualquiera de tus pisos guardados.',
      linkedQuestionsTitle: 'Preguntas vinculadas desde tus notas',
      markCompleted: 'Marcar completada',
      markPending: 'Reabrir cita',
      deleteBtn: 'Eliminar',
      completedBadge: 'Completada',
      pendingBadge: 'Pendiente',
    },
    history: {
      title: 'Historial de navegación',
      subtitle: 'Registro cronológico de sesiones asistidas y navegación manual almacenado en local',
      searchPlaceholder: 'Filtrar historial por título o dominio...',
      originAll: 'Todo el origen',
      originAssisted: 'Asistida por Nhiko',
      originUser: 'Manual',
      clearHistoryBtn: 'Vaciar historial',
      todayLabel: 'Hoy',
      yesterdayLabel: 'Ayer',
      emptyTitle: 'Sin entradas en el historial',
      emptyHint: 'Las páginas visitadas durante tus sesiones aparecerán agrupadas por día aquí.',
      assistedBadge: 'Asistida',
      manualBadge: 'Manual',
      savedPropertyBadge: 'Piso guardado',
      openLink: 'Abrir página',
      deleteEntry: 'Quitar',
    },
    personalData: {
      title: 'Datos personales y transparencia local',
      subtitle: 'Mapa completo de los 5 motores locales de tu navegador y edición directa de tus datos',
      enginesTitle: 'Mapa de transparencia (5 motores locales)',
      refreshEnginesBtn: 'Inspeccionar motores',
      profileTitle: 'Perfil de usuario',
      profileNameLabel: 'Nombre preferido',
      saveNameBtn: 'Guardar nombre',
      requirementsTitle: 'Requisitos de búsqueda activos',
      noRequirements: 'No hay requisitos guardados en este momento.',
      clearRequirementsBtn: 'Limpiar requisitos',
      rawStorageTitle: 'Inspector de claves locales (chrome.storage.local)',
      rawStorageEmpty: 'No hay claves almacenadas.',
      copyJsonBtn: 'Copiar JSON',
      downloadJsonBtn: 'Descargar .json',
      deleteKeyBtn: 'Eliminar clave',
      logsTitle: 'Registros de diagnóstico',
      logsDesc: 'Traza técnica local almacenada en el navegador para depurar incidencias de sesión.',
      logsLinesUnit: 'líneas',
      downloadLogsBtn: 'Descargar logs.txt',
      clearLogsBtn: 'Vaciar registros',
      logsDownloadedToast: 'Archivo logs.txt descargado',
      logsClearedToast: 'Registros de diagnóstico eliminados',
      logsEmptyToast: 'No hay registros de diagnóstico guardados',
      engineCards: {
        bookmarksTitle: 'Marcadores de Chrome (chrome.bookmarks)',
        bookmarksDesc: 'Carpeta dedicada «Nhiko / Mis pisos» sincronizada bajo permiso explícito.',
        localTitle: 'Almacenamiento local (chrome.storage.local)',
        localDesc: 'Perfil, requisitos, pisos, citas, historial y estado de interfaz.',
        indexedDbTitle: 'Vectores locales (IndexedDB)',
        indexedDbDesc: 'Base nhiko_page_embeddings_v1 con resúmenes y recuerdos vectoriales.',
        sessionTitle: 'Sesión volátil (chrome.storage.session)',
        sessionDesc: 'Bus de mensajes temporales entre Service Worker, Offscreen y vistas.',
        cacheTitle: 'Modelos locales (Cache API)',
        cacheDesc: 'Caché nhiko-models-v1 para modelos ONNX/WASM descargados localmente.',
        grantedLabel: 'Permiso concedido',
        notGrantedLabel: 'Sin permiso',
        keysUnit: 'claves',
        pagesUnit: 'páginas',
        memoriesUnit: 'recuerdos',
        modelsUnit: 'artefactos',
      },
    },
    sensitiveData: {
      title: 'Datos sensibles y control local del navegador',
      subtitle: 'Enmascarado activo en pantalla, auditoría directa en DevTools y borrado granular',
      revealBtn: 'Mostrar datos sensibles',
      maskBtn: 'Ocultar y enmascarar',
      exportAllBtn: 'Exportar copia completa (.json)',
      wipeAllBtn: 'Borrar datos locales',
      shieldsTitle: 'Garantías de almacenamiento local en el navegador',
      shields: [
        {
          title: 'Almacenamiento local en tu perfil Chrome',
          detail: 'Tus pisos, notas, presupuestos y citas se guardan en chrome.storage.local e IndexedDB en este equipo.',
        },
        {
          title: 'Enmascarado visual por defecto',
          detail: 'Importes, contactos y métricas de memoria se difuminan en pantalla hasta que pulses mostrar.',
        },
        {
          title: 'Sin contenido privado en analíticas',
          detail: 'Textos personales, direcciones, notas y URLs privadas nunca se envían a servicios de analítica.',
        },
        {
          title: 'Auditoría y borrado en Chrome DevTools',
          detail: 'Inspecciona, exporta o elimina cualquier clave, índice vectorial o caché directamente en tu navegador.',
        },
      ],
      budgetCardTitle: 'Presupuesto y rango financiero',
      contactsCardTitle: 'Contactos y direcciones de citas',
      memoryCardTitle: 'Memoria conversacional y embeddings',
      noSensitiveData: 'Sin datos registrados en esta categoría.',
      devtoolsTitle: 'Guía en 4 pasos para verificar en Chrome DevTools',
      devtoolsSubtitle: 'Comprueba tú mismo qué guarda la extensión en tu equipo sin confiar en terceros',
      devtoolsSteps: [
        '1. Pulsa F12 (o Cmd+Opt+I en macOS / Ctrl+Shift+I en Windows y Linux) sobre esta pestaña.',
        '2. Abre la pestaña «Application» (Aplicación) en el panel superior de DevTools.',
        '3. Revisa «Extension Storage -> Local» y «IndexedDB -> nhiko_page_embeddings_v1».',
        '4. En «Cache Storage -> nhiko-models-v1» verás únicamente los binarios locales de IA.',
      ],
      osPathsTitle: 'Ruta del perfil local en tu sistema operativo',
      osPaths: {
        macos: '~/Library/Application Support/Google/Chrome/Default/Local Extension Settings/<extension-id>',
        windows: '%LOCALAPPDATA%\\Google\\Chrome\\User Data\\Default\\Local Extension Settings\\<extension-id>',
        linux: '~/.config/google-chrome/Default/Local Extension Settings/<extension-id>',
      },
      consoleCommandsTitle: 'Comandos verificables en la consola de la extensión',
      consoleInspectSnippet: 'await chrome.storage.local.get(null)',
      consoleDeleteSnippet: "await chrome.storage.local.remove('nhiko:user-data:properties')",
      copyCommandBtn: 'Copiar',
    },
    modal: {
      cancel: 'Cancelar',
      confirm: 'Confirmar eliminación',
      deleteKeyTitle: '¿Eliminar clave local?',
      deleteKeyBody: 'Se borrará permanentemente esta clave de chrome.storage.local.',
      clearHistoryTitle: '¿Vaciar historial de navegación?',
      clearHistoryBody: 'Se eliminará el registro cronológico de páginas visitadas en tu sesión.',
      wipeAllTitle: 'Confirmación final de borrado local',
      wipeAllBody: 'Esta acción eliminará los datos locales seleccionados de forma irreversible.',
      wipeEmbeddingsLabel: 'Eliminar también índice vectorial e historial semántico (IndexedDB)',
      wipeCacheLabel: 'Eliminar caché de modelos locales ONNX/WASM (Cache API)',
      wipeBookmarksLabel: 'Solicitar limpieza de la carpeta de marcadores sincronizada',
    },
    toasts: {
      copied: 'Copiado al portapapeles',
      downloaded: 'Archivo JSON descargado',
      dismiss: 'Cerrar notificación',
    },
  },
  en: {
    numberLocale: 'en-US',
    brandTitle: 'Nhiko Workspace',
    brandSubtitle: 'Your local home search & privacy workspace',
    localOnlyBadge: '🔒 100% Local',
    tabs: {
      properties: 'My homes',
      appointments: 'Appointments',
      history: 'Browsing history',
      'personal-data': 'Personal data',
      'sensitive-data': 'Sensitive data',
    },
    filters: {
      searchPlaceholder: 'Search by title, area or note...',
      all: 'All',
      withNotes: 'With notes',
      highMatch: '≥ 85%',
      fiveStars: '5★',
      allPortals: 'All sources',
      sortRating: 'Top rated',
      sortMatch: 'Best match',
      sortRecent: 'Most recent',
      sortPriceAsc: 'Lowest price',
      bookmarksPillTitle: 'Bookmarks · Nhiko / My homes',
      bookmarksRequestPermission: 'Connect bookmarks',
      bookmarksSyncNow: 'Sync',
      bookmarksSyncedSuffix: 'synced',
    },
    properties: {
      emptyTitle: 'No matching homes yet',
      emptyHint: 'Ask Nhiko to save listings while browsing or adjust the filters above.',
      originPrefix: 'Source',
      bookmarkBadge: 'Bookmark',
      matchSuffix: '% match',
      autoBadge: 'Auto',
      manualBadge: 'Your rating',
      resetRatingTitle: 'Reset to automatic stars',
      noPrice: 'Price not listed',
      roomsUnit: 'beds',
      bathroomsUnit: 'baths',
      terraceFeature: 'Terrace',
      garageFeature: 'Garage',
      elevatorFeature: 'Elevator',
      notesAction: 'Notes',
      viewListing: 'View listing',
      scheduleVisit: 'Visit',
      removeProperty: 'Remove',
      statusLabels: {
        favorite: 'Favorite',
        comparing: 'Comparing',
        visited: 'Visited',
        seen: 'Seen',
        discarded: 'Discarded',
      },
      drawerTitle: 'Notes & comments',
      closeDrawer: 'Close notes drawer',
      noNotesYet: 'No notes yet. Add viewing questions, pros or key observations.',
      noteTagLabel: 'Tag',
      notePlaceholder: 'Write a note about this home...',
      addNoteBtn: 'Save note',
      deleteNoteBtn: 'Delete',
      originUser: 'You',
      originAssistant: 'Nhiko',
      noteTags: {
        visit: 'Visit',
        pros: 'Pros',
        cons: 'Cons',
        question: 'Question',
        renovation: 'Renovation',
        general: 'General',
      },
    },
    appointments: {
      title: 'Viewing schedule',
      subtitle: 'Organize appointments linked to your saved homes and prepare questions',
      newAppointmentBtn: '+ New appointment',
      cancelFormBtn: 'Cancel',
      propertyLabel: 'Linked home',
      noPropertyOption: 'No linked home',
      dateLabel: 'Date',
      timeLabel: 'Time',
      contactLabel: 'Contact / Agency',
      addressLabel: 'Address / Meeting point',
      notesLabel: 'Viewing notes',
      saveAppointmentBtn: 'Save appointment',
      upcomingTitle: 'Upcoming viewings',
      pastTitle: 'Completed or past viewings',
      emptyTitle: 'No appointments scheduled',
      emptyHint: 'Create a new appointment or click «Visit» on any saved home.',
      linkedQuestionsTitle: 'Linked questions from your notes',
      markCompleted: 'Mark completed',
      markPending: 'Reopen',
      deleteBtn: 'Delete',
      completedBadge: 'Completed',
      pendingBadge: 'Pending',
    },
    history: {
      title: 'Browsing history',
      subtitle: 'Chronological log of assisted and manual navigation stored locally',
      searchPlaceholder: 'Filter history by title or domain...',
      originAll: 'All sources',
      originAssisted: 'Nhiko assisted',
      originUser: 'Manual',
      clearHistoryBtn: 'Clear history',
      todayLabel: 'Today',
      yesterdayLabel: 'Yesterday',
      emptyTitle: 'No history entries yet',
      emptyHint: 'Pages visited during your sessions will appear grouped by day here.',
      assistedBadge: 'Assisted',
      manualBadge: 'Manual',
      savedPropertyBadge: 'Saved home',
      openLink: 'Open page',
      deleteEntry: 'Remove',
    },
    personalData: {
      title: 'Personal data & local transparency',
      subtitle: 'Full map of the 5 local browser storage engines and direct editing',
      enginesTitle: 'Transparency map (5 local engines)',
      refreshEnginesBtn: 'Inspect engines',
      profileTitle: 'User profile',
      profileNameLabel: 'Preferred name',
      saveNameBtn: 'Save name',
      requirementsTitle: 'Active search requirements',
      noRequirements: 'No saved requirements at the moment.',
      clearRequirementsBtn: 'Clear requirements',
      rawStorageTitle: 'Local key inspector (chrome.storage.local)',
      rawStorageEmpty: 'No stored keys.',
      copyJsonBtn: 'Copy JSON',
      downloadJsonBtn: 'Download .json',
      deleteKeyBtn: 'Delete key',
      logsTitle: 'Diagnostic logs',
      logsDesc: 'Local technical trace stored in your browser to debug session errors and flows.',
      logsLinesUnit: 'lines',
      downloadLogsBtn: 'Download logs.txt',
      clearLogsBtn: 'Clear logs',
      logsDownloadedToast: 'logs.txt file downloaded',
      logsClearedToast: 'Diagnostic logs cleared',
      logsEmptyToast: 'No diagnostic logs recorded',
      engineCards: {
        bookmarksTitle: 'Chrome Bookmarks (chrome.bookmarks)',
        bookmarksDesc: 'Dedicated «Nhiko / My homes» folder synced only after explicit permission.',
        localTitle: 'Local storage (chrome.storage.local)',
        localDesc: 'Profile, requirements, properties, appointments, history and UI state.',
        indexedDbTitle: 'Local vectors (IndexedDB)',
        indexedDbDesc: 'Database nhiko_page_embeddings_v1 storing local page & memory vectors.',
        sessionTitle: 'Volatile session (chrome.storage.session)',
        sessionDesc: 'Ephemeral message bus between Service Worker, Offscreen and extension pages.',
        cacheTitle: 'Local models (Cache API)',
        cacheDesc: 'Cache nhiko-models-v1 for locally cached ONNX/WASM binaries.',
        grantedLabel: 'Permission granted',
        notGrantedLabel: 'Not granted',
        keysUnit: 'keys',
        pagesUnit: 'pages',
        memoriesUnit: 'memories',
        modelsUnit: 'artifacts',
      },
    },
    sensitiveData: {
      title: 'Sensitive data & browser-local controls',
      subtitle: 'Active screen masking, direct Chrome DevTools verification and granular wipe',
      revealBtn: 'Reveal sensitive data',
      maskBtn: 'Hide & mask',
      exportAllBtn: 'Export full backup (.json)',
      wipeAllBtn: 'Wipe local data',
      shieldsTitle: 'Browser-local privacy guarantees',
      shields: [
        {
          title: 'Stored locally in your Chrome profile',
          detail: 'Your homes, notes, budgets and appointments live inside chrome.storage.local and IndexedDB on this device.',
        },
        {
          title: 'Masked by default on screen',
          detail: 'Budgets, contacts and memory metrics stay blurred on screen until you explicitly click reveal.',
        },
        {
          title: 'No private content in analytics',
          detail: 'Personal texts, addresses, notes and browsing URLs are never sent to analytics.',
        },
        {
          title: 'Full DevTools audit & wipe control',
          detail: 'Inspect, export or delete any key, vector store or model cache directly inside Chrome DevTools.',
        },
      ],
      budgetCardTitle: 'Budget & financial range',
      contactsCardTitle: 'Appointment contacts & addresses',
      memoryCardTitle: 'Conversational memory & embeddings',
      noSensitiveData: 'No data recorded in this category.',
      devtoolsTitle: '4-step Chrome DevTools verification guide',
      devtoolsSubtitle: 'Verify firsthand what the extension stores on your machine',
      devtoolsSteps: [
        '1. Press F12 (or Cmd+Opt+I on macOS / Ctrl+Shift+I on Windows & Linux) on this tab.',
        '2. Open the «Application» tab in the DevTools top bar.',
        '3. Inspect «Extension Storage -> Local» and «IndexedDB -> nhiko_page_embeddings_v1».',
        '4. Under «Cache Storage -> nhiko-models-v1» you will only see local AI model assets.',
      ],
      osPathsTitle: 'Local profile path on your operating system',
      osPaths: {
        macos: '~/Library/Application Support/Google/Chrome/Default/Local Extension Settings/<extension-id>',
        windows: '%LOCALAPPDATA%\\Google\\Chrome\\User Data\\Default\\Local Extension Settings\\<extension-id>',
        linux: '~/.config/google-chrome/Default/Local Extension Settings/<extension-id>',
      },
      consoleCommandsTitle: 'Verifiable extension console commands',
      consoleInspectSnippet: 'await chrome.storage.local.get(null)',
      consoleDeleteSnippet: "await chrome.storage.local.remove('nhiko:user-data:properties')",
      copyCommandBtn: 'Copy',
    },
    modal: {
      cancel: 'Cancel',
      confirm: 'Confirm deletion',
      deleteKeyTitle: 'Delete local key?',
      deleteKeyBody: 'This key will be permanently removed from chrome.storage.local.',
      clearHistoryTitle: 'Clear browsing history?',
      clearHistoryBody: 'This removes the chronological history entries from your local session.',
      wipeAllTitle: 'Final local wipe confirmation',
      wipeAllBody: 'This action permanently deletes the selected local data categories.',
      wipeEmbeddingsLabel: 'Also delete vector index and semantic memories (IndexedDB)',
      wipeCacheLabel: 'Delete cached local ONNX/WASM model assets (Cache API)',
      wipeBookmarksLabel: 'Request clearing the synced bookmarks folder',
    },
    toasts: {
      copied: 'Copied to clipboard',
      downloaded: 'JSON file downloaded',
      dismiss: 'Dismiss notification',
    },
  },
};

export const DEFAULT_WORKSPACE_BODY = {} as const;
