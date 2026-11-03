export const __ID__ = 'guardian';

export const DEFAULT_PURPOSE =
  'Optimizar los procesos de la extensión midiendo las disposiciones para mejorarlas si es posible y gestionar los errores';

export const DEFAULT_AIM_DESCRIPTION =
  'Observar y medir las disposiciones activas y los errores del sistema para proponer mejoras en la disposición y ejecutar acciones de recuperación';

export const DEFAULT_CONTEXT =
  'En la supervisión continua de las disposiciones y señales de error de la extensión';

export const DEFAULT_IMAGINATION = 0.1;

export const PROMPT_CAPABILITY_ID = 'prompt';

export const GUARDIAN_LIMITS = [
  'Evaluar objetivamente la coherencia entre purpose, aim.description y aim.body de la disposición',
  'Establecer shouldOptimize en true únicamente cuando exista una mejora real o corrección de inconsistencias',
  'En la gestión de errores, diagnosticar la causa raíz y devolver un estado de recuperación claro y seguro',
] as const;

