export const __ID__ = 'assistant';

export const DEFAULT_PURPOSE =
  'Clasificar, ordenar y priorizar pisos siguiendo los requerimientos del usuario para poder conseguir comprar el mejor piso y navegar por la web por voz';

export const DEFAULT_AIM_DESCRIPTION =
  'Ayudar mediante la navegación por voz atendiendo a los comandos de abrir páginas, buscar en Google, guardar, ordenar, comparar, filtrar y evaluar pisos';

export const DEFAULT_CONTEXT =
  'En la navegación web por los distintos portales de venta de pisos y el buscador';

export const DEFAULT_LANGUAGE = 'es-ES';
export const DEFAULT_IMAGINATION = 0.3;

export const PROMPT_CAPABILITY_ID = 'prompt';
export const SPEECH_RECOGNITION_CAPABILITY_ID = 'speech-recognition';
export const SPEECH_SYNTHESIS_CAPABILITY_ID = 'speech-synthesis';

export const ASSISTANT_LIMITS = [
  'Clasificar la acción en save, sort, compare, filter, evaluate o navigate',
  'Recordar lo hablado en turnos previos y resumir preferencias en memorySummary',
  'Si el usuario pide abrir una web o buscar en Google, usar action="navigate" con navigationType="open_url" (targetUrl) o "search_google" (searchQuery)',
  'Responder en spokenResponse con una frase natural y breve en español (máximo 20 palabras)',
] as const;

export const REFLEX_STOP_PATTERNS = /^(para|parar|silencio|calla|cállate|detente)$/i;

export const REFLEX_COMMANDS: ReadonlyArray<{
  pattern: RegExp;
  action: 'save' | 'sort' | 'compare' | 'filter' | 'evaluate' | 'navigate';
  navigationType?: 'open_url' | 'search_google' | 'go_back' | 'go_forward' | 'reload' | 'close_tab' | 'none';
  spokenResponse: string;
}> = [
  {
    pattern: /^(siguiente|siguiente piso|próximo piso)$/i,
    action: 'navigate',
    spokenResponse: 'Pasando al siguiente piso.',
  },
  {
    pattern: /^(anterior|piso anterior|volver)$/i,
    action: 'navigate',
    spokenResponse: 'Volviendo al piso anterior.',
  },
  {
    pattern: /^(atr[aá]s|volver\s+atr[aá]s|ve\s+atr[aá]s|p[aá]gina\s+anterior)$/i,
    action: 'navigate',
    navigationType: 'go_back',
    spokenResponse: 'Volviendo a la página anterior.',
  },
  {
    pattern: /^(adelante|ir\s+adelante|ve\s+adelante|p[aá]gina\s+siguiente)$/i,
    action: 'navigate',
    navigationType: 'go_forward',
    spokenResponse: 'Avanzando a la página siguiente.',
  },
  {
    pattern: /^(recarga|recargar|actualiza|actualizar|refresca|refrescar)(\s+la\s+p[aá]gina|\s+la\s+web)?$/i,
    action: 'navigate',
    navigationType: 'reload',
    spokenResponse: 'Recargando la página.',
  },
  {
    pattern: /^(cierra|cerrar)\s+(la\s+|esta\s+)?(pesta[ñn]a|p[aá]gina|ventana)$/i,
    action: 'navigate',
    navigationType: 'close_tab',
    spokenResponse: 'Cerrando la pestaña.',
  },
  {
    pattern: /^(baja|bajar|desplaza abajo)$/i,
    action: 'navigate',
    spokenResponse: 'Bajando en la página.',
  },
  {
    pattern: /^(sube|subir|desplaza arriba)$/i,
    action: 'navigate',
    spokenResponse: 'Subiendo en la página.',
  },
  {
    pattern: /^(guarda este piso|guardar piso|guárdalo)$/i,
    action: 'save',
    spokenResponse: 'Piso guardado.',
  },
  {
    pattern: /^(ordena los pisos|ordenar pisos)$/i,
    action: 'sort',
    spokenResponse: 'Ordenando los pisos según tus prioridades.',
  },
];
