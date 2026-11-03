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

export const ENGINE_CAPABILITY_ID = 'engine';
export const PAGE_CAPABILITY_ID = 'page';
export const DOCUMENT_PIP_CAPABILITY_ID = 'document-pip';
export const SHARD_CAPABILITY_ID = 'shard';
export const ASSISTANT_UCA_ID = 'assistant';
export const NAVIGATION_UCA_ID = 'navigation';
export const GUARDIAN_UCA_ID = 'guardian';
