export interface SpeechTurnRecorderOptions {
  shouldRecord: () => boolean;
  onRecordAssistantTurn: (text: string) => void;
}

const GREETING_PREFIX_REGEX =
  /^(?:¡?hola[,!.\s]+(?:soy\s+(?:nhiko|niko)[,!.\s]*)?|¡?bienvenid[oa]s?(?:\s+a\s+[^,.!?:]+)?[,!.\s]*)/i;

function stripLeadingGreeting(raw: string): string {
  const stripped = raw.replace(GREETING_PREFIX_REGEX, '').trimStart();
  const formatted =
    stripped.length > 0 ? `${stripped.charAt(0).toUpperCase()}${stripped.slice(1)}` : '';
  return formatted;
}

export function createSpeechTurnRecorderTransform(
  options: SpeechTurnRecorderOptions,
): TransformStream<string, string> {
  let assistantTurnBuffer = '';
  let checkedGreetingPrefix = false;
  let leadingBuffer = '';

  const transform = new TransformStream<string, string>({
    transform: (chunk, controller) => {
      let toEmit = chunk;
      const shouldBufferLeading = !checkedGreetingPrefix && options.shouldRecord();
      if (shouldBufferLeading) {
        leadingBuffer += chunk;
        const readyToFlush = leadingBuffer.length >= 42 || /[,!.:?]/.test(leadingBuffer);
        if (readyToFlush) {
          checkedGreetingPrefix = true;
          toEmit = stripLeadingGreeting(leadingBuffer);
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
      const hasUncheckedLeading = !checkedGreetingPrefix && leadingBuffer.length > 0;
      if (hasUncheckedLeading) {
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
