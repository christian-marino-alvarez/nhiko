export interface SpeechTurnRecorderOptions {
  shouldRecord: () => boolean;
  onRecordAssistantTurn: (text: string) => void;
}

/**
 * Crea el TransformStream que acumula los fragmentos de speechStream
 * y registra el turno completo del asistente al cerrar el stream.
 */
export function createSpeechTurnRecorderTransform(
  options: SpeechTurnRecorderOptions,
): TransformStream<string, string> {
  let assistantTurnBuffer = '';
  const transform = new TransformStream<string, string>({
    transform: (chunk, controller) => {
      assistantTurnBuffer += chunk;
      controller.enqueue(chunk);
    },
    flush: () => {
      if (options.shouldRecord() && assistantTurnBuffer.trim()) {
        options.onRecordAssistantTurn(assistantTurnBuffer);
      }
    },
  });

  return transform;
}
