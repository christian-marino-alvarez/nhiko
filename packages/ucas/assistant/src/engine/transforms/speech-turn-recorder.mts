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
  let checkedGreetingPrefix = false;
  let leadingBuffer = '';
  const GREETING_PREFIX_REGEX =
    /^(?:¡?hola[,!.\s]+(?:soy\s+(?:nhiko|niko)[,!.\s]*)?|¡?bienvenid[oa]s?(?:\s+a\s+[^,.!?:]+)?[,!.\s]*)/i;

  const transform = new TransformStream<string, string>({
    transform: (chunk, controller) => {
      let toEmit = chunk;
      if (!checkedGreetingPrefix && options.shouldRecord()) {
        leadingBuffer += chunk;
        if (leadingBuffer.length >= 42 || /[,!.:?]/.test(leadingBuffer)) {
          checkedGreetingPrefix = true;
          const stripped = leadingBuffer.replace(GREETING_PREFIX_REGEX, '').trimStart();
          toEmit =
            stripped.length > 0
              ? `${stripped.charAt(0).toUpperCase()}${stripped.slice(1)}`
              : '';
          leadingBuffer = '';
        } else {
          toEmit = '';
        }
      }
      if (toEmit) {
        assistantTurnBuffer += toEmit;
        controller.enqueue(toEmit);
      }
    },
    flush: (controller) => {
      if (!checkedGreetingPrefix && leadingBuffer) {
        const stripped = options.shouldRecord()
          ? leadingBuffer.replace(GREETING_PREFIX_REGEX, '').trimStart()
          : leadingBuffer;
        if (stripped) {
          assistantTurnBuffer += stripped;
          controller.enqueue(stripped);
        }
        leadingBuffer = '';
      }
      if (options.shouldRecord() && assistantTurnBuffer.trim()) {
        options.onRecordAssistantTurn(assistantTurnBuffer);
      }
    },
  });

  return transform;
}
