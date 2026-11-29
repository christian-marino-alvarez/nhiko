export const __ID__: string = 'telemetry';

export const AIM: string =
  'Interceptar, trazar y registrar en consola todas las señales y actividad de cada UCA y Capability en el bus reactivo';

export const INTERCEPTED_SIGNALS: readonly string[] = [
  '*',
] as const;

export const DEFAULT_FILTER: readonly string[] = [
  '*',
  '!communication.changed',
  '!communication.set-completed',
  '!assistant.stream',
  '!speech-recognition.chunk',
  '!prompt-api.progress',
  '!assistant.progress',
  '!llm.status',
] as const;

export const SOURCE_COLORS: Readonly<Record<string, string>> = {
  nhiko: '#0284C7',
  'nhiko:engine': '#0891B2',
  'nhiko:shard': '#0D9488',
  'nhiko:telemetry': '#475569',
  onboarding: '#059669',
  'nhiko:onboarding': '#059669',
  'nhiko:onboarding:browser': '#0891B2',
  'nhiko:onboarding:communication': '#2563EB',
  setup: '#D97706',
  'nhiko:setup': '#D97706',
  assistant: '#9333EA',
  'nhiko:assistant': '#9333EA',
  'offscreen-assistant': '#A855F7',
  llm: '#7C3AED',
  'prompt-api': '#6366F1',
  'stream-transformer': '#EC4899',
  browser: '#0891B2',
  communication: '#2563EB',
  runtime: '#475569',
  card: '#EA580C',
  picture: '#F59E0B',
  heading: '#10B981',
  paragraph: '#64748B',
  action: '#3B82F6',
};

export const COLOR_PALETTE: readonly string[] = [
  '#0284C7',
  '#E11D48',
  '#7C3AED',
  '#D97706',
  '#059669',
  '#4F46E5',
  '#DB2777',
  '#0891B2',
  '#CA8A04',
  '#475569',
] as const;

export const DOMAIN_ICONS: Readonly<Record<string, string>> = {
  action: '🔘',
  assistant: '🤖',
  browser: '🌐',
  card: '🃏',
  communication: '📡',
  css: '🎨',
  disposition: '⚡',
  engine: '⚙️',
  heading: '🔤',
  llm: '🧠',
  material: '📐',
  memory: '💾',
  onboarding: '🚀',
  page: '📄',
  paragraph: '📝',
  picture: '🖼️',
  progress: '📊',
  'prompt-api': '✨',
  runtime: '🔌',
  setup: '🛠️',
  shard: '🧩',
  'stream-transformer': '🌊',
  telemetry: '👁️',
  'web-component': '🧱',
};

