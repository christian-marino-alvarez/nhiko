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

export const TELEMETRY_CLIENT_ID_STORAGE_KEY = 'nhiko:telemetry:client-id';
export const TELEMETRY_BATCH_MAX_EVENTS = 10;
export const TELEMETRY_FLUSH_INTERVAL_MS = 10_000;
export const TELEMETRY_SESSION_IDLE_MS = 30 * 60 * 1_000;

export const TELEMETRY_GA4_EVENTS = {
  REQ_RECEIVED: 'nhiko_req_received',
  REQ_ROUTED: 'nhiko_req_routed',
  REQ_PLANNED: 'nhiko_req_planned',
  REQ_CONFIRMATION: 'nhiko_req_confirmation',
  REQ_STEP_EXECUTED: 'nhiko_req_step_executed',
  REQ_COMPLETED: 'nhiko_req_completed',
  REQ_FAILED: 'nhiko_req_failed',
  REQ_CANCELLED: 'nhiko_req_cancelled',
} as const;

export const TELEMETRY_SCOPE_TO_SURFACE: Readonly<Record<string, string>> = {
  engine: 'extension_engine',
  offscreen: 'extension_offscreen',
  page: 'extension_pages',
  shard: 'extension_shard',
};

export const TELEMETRY_INLINE_PREVIEW_MAX_CHARS = 600;

export const TELEMETRY_INLINE_PREVIEW_SIGNALS = [
  'llm.response',
  'llm.fields',
  'llm.item',
  'firebase-ai.inferred',
  'firebase-ai.usage',
  'brain.completed',
  'voice.spoken',
  'thalamus.speak',
  'thalamus.aim-updated',
  'embeddings.ready',
  'embeddings.embedded',
  'hippocampus.ready',
  'hippocampus.recalled',
] as const;

export const TELEMETRY_LOG_EVENT_PREFIX = 'telemetry.logs.';
export const TELEMETRY_LOG_STORAGE_KEY_PREFIX = 'signal::telemetry.logs.';
export const TELEMETRY_LOG_CLEARED_AT_STORAGE_KEY = 'nhiko:telemetry:logs-cleared-at';
export const TELEMETRY_LOG_MAX_ENTRIES_PER_SCOPE = 500;
export const TELEMETRY_LOG_FLUSH_DEBOUNCE_MS = 400;
export const TELEMETRY_LOG_MAX_LINE_CHARS = 900;

export const TELEMETRY_LOG_NEWLINE_REGEX = /[\r\n]+/g;
export const TELEMETRY_REDACT_DATA_IMAGE_REGEX =
  /data:image\/[^,\s"'`<>)\]}]+(?:,[^\s"'`<>)\]},]+)?/gi;
export const TELEMETRY_REDACT_IMAGE_DATA_URL_REGEX =
  /(["']?imageDataUrl["']?\s*[:=]\s*)(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\s,}\]]+)/gi;
export const TELEMETRY_REDACT_ACTION_HASH_REGEX =
  /(["']?actionHash["']?\s*[:=]\s*)(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\s,}\]]+)/gi;

