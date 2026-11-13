export interface ReflexBody {
  status: 'idle' | 'preparing' | 'ready' | 'reacting' | 'thinking' | 'streaming';
  sessionReady?: boolean;
  language?: string;
  thoughtPrompt?: string;
  actionIntent?: string;
  leadInPrompt?: string;
  lastLeadIn?: string;
}

export interface ReflexPreparePayload {
  language?: string;
}

export interface ReflexStreamPayload {
  prompt: string;
  action?: string;
  context?: string;
  contextDesc?: string;
  hasIntroduced?: boolean;
  language?: string;
}

export type ReflexRequestPayload = ReflexStreamPayload;

export interface ReflexCompletedPayload {
  text: string;
}

export interface ReflexStreamedResult {
  stream: ReadableStream<string>;
  chatStream?: ReadableStream<string>;
}
