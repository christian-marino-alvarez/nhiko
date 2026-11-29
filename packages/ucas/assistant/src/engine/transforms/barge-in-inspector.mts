import type { TranscriptDelta } from '@nhiko/uca-hearing/types';

export interface BargeInInspectorOptions {
  isUserSpeaking: () => boolean;
  isAssistantSpeaking?: () => boolean;
  onBargeIn: (chunk: TranscriptDelta) => void;
  onUserSpeechStart: () => void;
  onUserSpeechEnd: () => void;
}

/**
 * Crea el TransformStream que inspecciona barge-in acústico/léxico y estado de habla del usuario
 * en el stream de transcripción proveniente de Hearing UCA.
 */
export function createBargeInInspectorTransform(
  options: BargeInInspectorOptions,
): TransformStream<TranscriptDelta, TranscriptDelta> {
  const transform = new TransformStream<TranscriptDelta, TranscriptDelta>({
    transform: (chunk, controller) => {
      const isGhostPartialWhileSpeaking = Boolean(
        !chunk.bargeIn && !chunk.isFinal && options.isAssistantSpeaking?.(),
      );
      if (!isGhostPartialWhileSpeaking) {
        const hasChunkSpeech = Boolean(
          (chunk.preview || chunk.delta || chunk.accumulated || '').trim(),
        );
        if (chunk.bargeIn) {
          options.onBargeIn(chunk);
        } else if (!chunk.isFinal && hasChunkSpeech && !options.isUserSpeaking()) {
          options.onUserSpeechStart();
        } else if (chunk.isFinal && options.isUserSpeaking()) {
          options.onUserSpeechEnd();
        }
        controller.enqueue(chunk);
      }
    },
  });

  return transform;
}
