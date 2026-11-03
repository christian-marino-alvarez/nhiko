export type {
  AssistantInference,
  AssistantMode,
  AssistantStatePayload,
  Body,
  CommandAction,
  CommandPayload,
  DownloadProgressPayload,
  ErrorPayload,
  RequestDownloadPayload,
  ResolvedPayload,
  StartListeningPayload,
  StreamPayload,
} from './schema.mts';

export enum SignalType {
  COMMAND = 'assistant.command',
  STREAM = 'assistant.stream',
  START_LISTENING = 'assistant.start-listening',
  STOP_LISTENING = 'assistant.stop-listening',
  REQUEST_DOWNLOAD = 'assistant.request-download',
  DOWNLOAD_PROGRESS = 'assistant.download-progress',
  TRANSCRIPT = 'assistant.transcript',
  STATE = 'assistant.state',
  RESOLVED = 'assistant.resolved',
  ERROR = 'assistant.error',
}

export enum DataType {
  BODY = 'Body',
  COMMAND_PAYLOAD = 'CommandPayload',
  STREAM_PAYLOAD = 'StreamPayload',
  START_LISTENING_PAYLOAD = 'StartListeningPayload',
  REQUEST_DOWNLOAD_PAYLOAD = 'RequestDownloadPayload',
  DOWNLOAD_PROGRESS_PAYLOAD = 'DownloadProgressPayload',
  STATE_PAYLOAD = 'AssistantStatePayload',
  RESOLVED_PAYLOAD = 'ResolvedPayload',
  ERROR_PAYLOAD = 'ErrorPayload',
}
