import type { TranscriptDelta } from '@nhiko/uca-hearing/types';

export interface BargeInInspectorOptions {
  isInactive?: () => boolean;
  isUserSpeaking: () => boolean;
  isAssistantSpeaking?: () => boolean;
  onBargeIn: (chunk: TranscriptDelta) => void;
  onUserSpeechStart: () => void;
  onUserSpeechEnd: () => void;
}

function dispatchInspectorCallbacks(
  chunk: TranscriptDelta,
  options: BargeInInspectorOptions,
): void {
  const hasChunkSpeech = Boolean(
    (chunk.preview || chunk.delta || chunk.accumulated || '').trim(),
  );
  const isStart =
    !chunk.bargeIn && !chunk.isFinal && hasChunkSpeech && !options.isUserSpeaking();
  const isEnd = !chunk.bargeIn && chunk.isFinal && options.isUserSpeaking();
  if (chunk.bargeIn) {
    options.onBargeIn(chunk);
  } else if (isStart) {
    options.onUserSpeechStart();
  }
  if (isEnd) {
    options.onUserSpeechEnd();
  }
}

/**
 * Creates the TransformStream that inspects acoustic/lexical barge-in and user speech boundaries
 * on the live transcript stream from Hearing UCA, dropping all chunks while inactive.
 */
export function createBargeInInspectorTransform(
  options: BargeInInspectorOptions,
): TransformStream<TranscriptDelta, TranscriptDelta> {
  const transform = new TransformStream<TranscriptDelta, TranscriptDelta>({
    transform: (chunk, controller) => {
      const isInactive = Boolean(options.isInactive?.());
      const isGhostPartialWhileSpeaking = Boolean(
        !chunk.bargeIn && !chunk.isFinal && options.isAssistantSpeaking?.(),
      );
      if (!isInactive && !isGhostPartialWhileSpeaking) {
        dispatchInspectorCallbacks(chunk, options);
        controller.enqueue(chunk);
      }
    },
  });

  return transform;
}
