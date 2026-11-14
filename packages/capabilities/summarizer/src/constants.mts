export const __ID__ = 'summarizer';
export const AIM =
  'Resumir el historial de diálogo de la sesión mediante Chrome Built-in AI Summarizer API para preservar memoria compacta entre rotaciones de contexto';

export const SignalType = {
  SUMMARIZE: 'summarizer.summarize',
  SUMMARIZED: 'summarizer.summarized',
  DESTROY: 'summarizer.destroy',
  ERROR: 'summarizer.error',
} as const;

export const DataType = {
  SUMMARIZE_PAYLOAD: 'summarizer.summarize.payload',
  SUMMARIZED_RESULT: 'summarizer.summarized.result',
  DESTROY_PAYLOAD: 'summarizer.destroy.payload',
  ERROR_RESULT: 'summarizer.error.result',
} as const;

export const SummarizerType = {
  KEY_POINTS: 'key-points',
  TLDR: 'tldr',
  TEASER: 'teaser',
  HEADLINE: 'headline',
} as const;

export const SummarizerFormat = {
  PLAIN_TEXT: 'plain-text',
  MARKDOWN: 'markdown',
} as const;

export const SummarizerLength = {
  SHORT: 'short',
  MEDIUM: 'medium',
  LONG: 'long',
} as const;

export const DEFAULT_SUMMARIZER_MAX_FALLBACK_CHARS = 320;

export const DEFAULT_SUMMARIZER_BODY = {
  summarizedEventId: 0,
  errorEventId: 0,
} as const;
