export const SITE_CONTAINER_SELECTOR = '#app';

export const DEFAULT_CHROME_STORE_URL = 'https://chromewebstore.google.com/';

export const DEFAULT_SITE_DOMAIN = 'nhiko.com';

export const SITE_TOAST_BY_LANGUAGE = {
  es: {
    mobileInstall:
      'La versión móvil de Nhiko (iOS y Android) comparte tu acceso seguro con Google y mantiene tus datos en local.',
    updateCheckPending:
      'Consultando si hay una nueva versión disponible en Chrome Web Store...',
    upToDate:
      'Tu extensión Nhiko ya está en la última versión disponible.',
    reloading:
      'Aplicando actualización sin cerrar tu sesión...',
    appOpened:
      'Abriendo Nhiko en tu navegador Chrome.',
    bridgeUnavailable:
      'No se pudo conectar con la extensión en esta pestaña. Verifica si está activa en Chrome.',
    checkingLaunch:
      'Comprobando si el lanzamiento ya está disponible...',
    stillPreLaunch:
      'Nhiko sigue en preparación. En cuanto activemos el lanzamiento verás la web completa aquí.',
  },
  en: {
    mobileInstall:
      'Nhiko Mobile (iOS & Android) shares your secure Google sign-in and keeps your data local.',
    updateCheckPending:
      'Checking Chrome Web Store for a newer version...',
    upToDate:
      'Your Nhiko extension is already up to date.',
    reloading:
      'Applying update without closing your session...',
    appOpened:
      'Opening Nhiko in your Chrome browser.',
    bridgeUnavailable:
      'Could not reach the extension from this tab. Please check Chrome.',
    checkingLaunch:
      'Checking whether the launch is live...',
    stillPreLaunch:
      'Nhiko is still getting ready. The full site will unlock here as soon as we launch.',
  },
} as const;

export const BETA_AUTH_ERROR_BY_LANGUAGE = {
  es: {
    missing_invite: 'Introduce tu código de invitación o deja primero tu correo abajo para solicitar una.',
    invalid_invite: 'El código de invitación no es válido o ha caducado.',
    invalid_token: 'No se pudo verificar tu cuenta de Google. Inténtalo de nuevo.',
    email_not_allowed: 'Tu cuenta de Google no está autorizada para esta beta privada.',
    popup_closed: 'Cerraste la ventana de Google antes de completar el acceso.',
    firebase_unconfigured: 'El acceso a la beta no está disponible en este momento.',
    server_not_configured: 'El acceso por invitación no está disponible temporalmente. Inténtalo más tarde.',
    auth_failed: 'No se pudo completar el inicio de sesión. Inténtalo de nuevo.',
  },
  en: {
    missing_invite: 'Enter your invite code or leave your email below first to request one.',
    invalid_invite: 'That invite code is invalid or expired.',
    invalid_token: 'Your Google sign-in could not be verified. Please try again.',
    email_not_allowed: 'Your Google account does not have access to this private beta.',
    popup_closed: 'The Google sign-in window was closed before completing access.',
    firebase_unconfigured: 'Beta sign-in is not available right now.',
    server_not_configured: 'Invite access is temporarily unavailable. Please try again later.',
    auth_failed: 'Could not complete sign-in. Please try again.',
  },
} as const;

export const WAITLIST_FEEDBACK_BY_LANGUAGE = {
  es: {
    success: '¡Gracias! Te hemos apuntado y te avisaremos en cuanto abramos nuevas plazas.',
    alreadyRegistered: 'Tu correo ya estaba apuntado. ¡Te avisaremos muy pronto!',
    invalid_email: 'Introduce un correo electrónico válido.',
    waitlist_unconfigured: 'La lista de espera no está disponible temporalmente. Inténtalo más tarde.',
    waitlist_failed: 'No pudimos guardar tu correo. Inténtalo de nuevo en unos segundos.',
  },
  en: {
    success: 'Thanks! You’re on the list and we’ll email you as soon as new spots open.',
    alreadyRegistered: 'This email is already on the list. We’ll be in touch soon!',
    invalid_email: 'Please enter a valid email address.',
    waitlist_unconfigured: 'The waitlist is temporarily unavailable. Please try again later.',
    waitlist_failed: 'We could not save your email right now. Please try again shortly.',
  },
} as const;
