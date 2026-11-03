export type {
  AssistantState,
  Body,
  EnqueueTranscriptPayload,
  PageStep,
  RenderPayload,
  RequestDownloadPayload,
  StartAssistantPayload,
} from './schema.mts';

export enum SignalType {
  RENDER = 'page.render',
  RENDERED = 'page.rendered',
  SYNC = 'page.sync',
  SYNCED = 'page.synced',
  ENQUEUE_TRANSCRIPT = 'page.enqueue-transcript',
  REQUEST_DOWNLOAD = 'page.request-download',
  START_ASSISTANT = 'page.start-assistant',
  ASSISTANT_STATE_CHANGED = 'page.assistant-state-changed',
}

export enum DataType {
  BODY = 'Body',
  RENDER_PAYLOAD = 'RenderPayload',
  ENQUEUE_TRANSCRIPT_PAYLOAD = 'EnqueueTranscriptPayload',
  REQUEST_DOWNLOAD_PAYLOAD = 'RequestDownloadPayload',
  START_ASSISTANT_PAYLOAD = 'StartAssistantPayload',
  ASSISTANT_STATE_PAYLOAD = 'AssistantState',
}
