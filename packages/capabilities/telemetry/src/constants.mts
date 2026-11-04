export const __ID__ = 'telemetry';

export const AIM =
  'Interceptar, trazar y registrar en consola todas las señales y actividad de cada UCA y Capability en el bus reactivo';

export const INTERCEPTED_SIGNALS = [
  '*',
] as const;

export const DEFAULT_FILTER = [
  '*',
] as const;

export const SOURCE_COLORS: Readonly<Record<string, string>> = {
  nhiko: '#0284C7',
  'nhiko:engine': '#0891B2',
  'nhiko:shard': '#0D9488',
  'nhiko:telemetry': '#475569',
  onboarding: '#059669',
  'nhiko:onboarding': '#059669',
  'nhiko:onboarding:page': '#2563EB',
  'nhiko:onboarding:browser': '#0891B2',
  'nhiko:onboarding:prompt': '#9333EA',
  'nhiko:onboarding:view': '#D97706',
  view: '#D97706',
  'view:browser': '#0891B2',
  'view:material': '#CA8A04',
  'view:memory': '#0D9488',
  'view:prompt': '#9333EA',
  'view:stream-transformer': '#7C3AED',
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
  box: '📦',
  browser: '🌐',
  card: '🃏',
  css: '🎨',
  disposition: '⚡',
  engine: '⚙️',
  heading: '🔤',
  material: '📐',
  memory: '💾',
  onboarding: '🚀',
  page: '📄',
  paragraph: '📝',
  picture: '🖼️',
  progress: '📊',
  prompt: '🧠',
  shard: '🧩',
  skeleton: '⏳',
  'stream-transformer': '🌊',
  view: '👁️',
  'web-component': '🧱',
};

