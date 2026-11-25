import type { TranscriptDelta } from '@nhiko/uca-hearing/types';
import { TURN_INFERENCE_MARKER } from '../../constants.mjs';

export type HearingLlmChunk = TranscriptDelta & {
  prompt?: string;
  responseConstraint?: Record<string, unknown>;
  systemInstruction?: string;
  expectIntent?: boolean;
};

export interface HearingLlmPromptTransformOptions {
  isExploring: () => boolean;
  getResetToken: () => number;
  formatStateContext: () => string;
  onFinalizeTurn: (fullUserText: string, isExploring: boolean) => void;
  resolveResponseConstraint: () => Record<string, unknown>;
  resolveContextualSystemInstruction: () => string;
}

/**
 * Streams user speech into LLM UCA strictly following:
 *   state + stable chunks (via append) + final turn-closing inference chunk (without re-sending full transcript).
 * Volatile interim previews (!chunk.delta && !chunk.isFinal) are dropped from the LLM stream.
 */
export function createHearingLlmPromptTransform(
  options: HearingLlmPromptTransformOptions,
): TransformStream<TranscriptDelta, HearingLlmChunk> {
  let turnOpened = false;
  let appendedParts: string[] = [];
  let observedResetToken = options.getResetToken();

  const transform = new TransformStream<TranscriptDelta, HearingLlmChunk>({
    transform: (chunk, controller) => {
      const currentResetToken = options.getResetToken();
      if (currentResetToken !== observedResetToken) {
        observedResetToken = currentResetToken;
        turnOpened = false;
        appendedParts = [];
      }

      const exploring = options.isExploring();

      if (!chunk.isFinal) {
        const stableDelta = (chunk.delta ?? '').trim();
        if (stableDelta.length > 0) {
          const stateCtx = !turnOpened && exploring ? options.formatStateContext().trim() : '';
          const payloadDelta =
            !turnOpened && exploring
              ? stateCtx
                ? `${stateCtx}\n[USER]: ${stableDelta}`
                : `[USER]: ${stableDelta}`
              : stableDelta;

          turnOpened = true;
          appendedParts.push(stableDelta);

          controller.enqueue({
            ...chunk,
            isFinal: false,
            delta: payloadDelta,
            accumulated: '',
          });
        }
      } else {
        const finalDelta = (chunk.delta ?? '').trim();
        const hasNewFinalDelta =
          finalDelta.length > 0 && !appendedParts.join(' ').endsWith(finalDelta);

        if (turnOpened || hasNewFinalDelta) {
          if (hasNewFinalDelta) {
            const stateCtx = !turnOpened && exploring ? options.formatStateContext().trim() : '';
            const payloadDelta =
              !turnOpened && exploring
                ? stateCtx
                  ? `${stateCtx}\n[USER]: ${finalDelta}`
                  : `[USER]: ${finalDelta}`
                : finalDelta;

            turnOpened = true;
            appendedParts.push(finalDelta);

            controller.enqueue({
              ...chunk,
              isFinal: false,
              delta: payloadDelta,
              accumulated: '',
            });
          }

          const fullUserText = appendedParts.join(' ').trim();
          options.onFinalizeTurn(fullUserText, exploring);

          turnOpened = false;
          appendedParts = [];

          controller.enqueue({
            ...chunk,
            isFinal: true,
            delta: TURN_INFERENCE_MARKER,
            prompt: TURN_INFERENCE_MARKER,
            accumulated: '',
            responseConstraint: options.resolveResponseConstraint(),
            systemInstruction: options.resolveContextualSystemInstruction(),
            expectIntent: exploring,
          });
        } else {
          turnOpened = false;
          appendedParts = [];
        }
      }
    },
  });

  return transform;
}
