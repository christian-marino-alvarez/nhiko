export const __ID__ = 'navigation';

export const DEFAULT_PURPOSE =
  'Ejecutar la navegación web en las pestañas del navegador (abrir páginas, portales inmobiliarios, buscar en Google y controlar el historial) a partir de los comandos del Asistente';

export const DEFAULT_AIM_DESCRIPTION =
  'Coordinar la apertura de URLs, búsquedas en Google y navegación entre pestañas mediante la capacidad Tabs cuando el Asistente detecta una intención de navegación';

export const DEFAULT_CONTEXT =
  'En el contexto activo del navegador con acceso a la API de pestañas (Service Worker y Extension Pages)';

export const TABS_CAPABILITY_ID = 'tabs';

export const KNOWN_SITE_URLS: Readonly<Record<string, string>> = {
  google: 'https://www.google.com',
  'google.es': 'https://www.google.es',
  'google.com': 'https://www.google.com',
  maps: 'https://www.google.com/maps',
  'google maps': 'https://www.google.com/maps',
  idealista: 'https://www.idealista.com',
  fotocasa: 'https://www.fotocasa.es',
  habitaclia: 'https://www.habitaclia.com',
  'pisos.com': 'https://www.pisos.com',
  pisos: 'https://www.pisos.com',
  yaencontre: 'https://www.yaencontre.com',
  indomio: 'https://www.indomio.es',
  milanuncios: 'https://www.milanuncios.com/inmobiliaria/',
  youtube: 'https://www.youtube.com',
  wikipedia: 'https://es.wikipedia.org',
  gmail: 'https://mail.google.com',
};

