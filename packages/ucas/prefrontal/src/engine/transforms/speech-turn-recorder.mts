export interface SpeechTurnRecorderOptions {
  shouldRecord: () => boolean;
  onRecordAssistantTurn: (text: string) => void;
}

export function createSpeechTurnRecorderTransform(
  options: SpeechTurnRecorderOptions,
): TransformStream<string, string> {
  let assistantTurnBuffer = '';

  const transform = new TransformStream<string, string>({
    transform: (chunk, controller) => {
      if (chunk) {
        assistantTurnBuffer += chunk;
        controller.enqueue(chunk);
      }
    },
    flush: () => {
      if (options.shouldRecord() && assistantTurnBuffer.trim()) {
        options.onRecordAssistantTurn(assistantTurnBuffer);
      }
    },
  });

  return transform;
}
