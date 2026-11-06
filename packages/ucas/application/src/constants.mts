export const __ID__ = 'nhiko';

export const DEFAULT_PURPOSE =
  'Clasificar, ordenar y priorizar pisos siguiendo los requerimientos del usuario para poder conseguir comprar el mejor piso';

export const DEFAULT_AIM_DESCRIPTION =
  'Ayudar mediante la navegación por voz atendiendo a los comandos de voz de guardar, ordenar, comparar, etc. que el usuario requiera tras la búsqueda de su piso';

export const DEFAULT_CONTEXT =
  'En la navegación web por los distintos portales de venta de pisos';

export const DEFAULT_LANGUAGE = 'es-ES';

export const DEFAULT_AIM_BODY = {
  context: DEFAULT_CONTEXT,
  language: DEFAULT_LANGUAGE,
} as const;

export const BROWSER_CAPABILITY_ID = 'browser';
export const COMMUNICATION_CAPABILITY_ID = 'communication';
export const ENGINE_CAPABILITY_ID = 'engine';
export const TELEMETRY_CAPABILITY_ID = 'telemetry';
export const DOCUMENT_PIP_CAPABILITY_ID = 'document-pip';
export const SETUP_UCA_ID = 'setup';
export const ONBOARDING_UCA_ID = 'onboarding';
export const ASSISTANT_UCA_ID = 'assistant';
export const SETUP_PAGE_PATH = 'surface/pages/setup/index.html';
export const ONBOARDING_PAGE_PATH = 'surface/pages/onboarding/index.html';
