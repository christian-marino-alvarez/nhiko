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
  buildExploreTurnDirectivePrompt: () => string;
  onFinalizeTurn: (fullUserText: string, isExploring: boolean) => boolean | void;
  resolveResponseConstraint: () => Record<string, unknown>;
  resolveContextualSystemInstruction: () => string;
}

/**
 * Streams user speech into LLM UCA activeSession incrementally via append:
 *   - Explore: <context> + <user> chunks appended live while speaking, closed immediately
 *     with <directive> while OffscreenDispatcherUca runs in parallel and injects results via append.
 *   - Setup (!isExploring): incremental append + TURN_INFERENCE_MARKER.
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
          const payloadDelta = exploring
            ? !turnOpened && stateCtx
              ? `${stateCtx}\n##\n<user>\n${stableDelta}\n</user>`
              : `<user>\n${stableDelta}\n</user>`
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
          const fullUserText = (
            hasNewFinalDelta ? [...appendedParts, finalDelta] : appendedParts
          )
            .join(' ')
            .trim();
          const skipTurn = options.onFinalizeTurn(fullUserText, exploring) === true;

          if (!skipTurn) {
            if (hasNewFinalDelta) {
              const stateCtx = !turnOpened && exploring ? options.formatStateContext().trim() : '';
              const payloadDelta = exploring
                ? !turnOpened && stateCtx
                  ? `${stateCtx}\n##\n<user>\n${finalDelta}\n</user>`
                  : `<user>\n${finalDelta}\n</user>`
                : finalDelta;

              controller.enqueue({
                ...chunk,
                isFinal: false,
                delta: payloadDelta,
                accumulated: '',
              });
            }

            const finalPrompt = exploring
              ? options.buildExploreTurnDirectivePrompt()
              : TURN_INFERENCE_MARKER;

            controller.enqueue({
              ...chunk,
              isFinal: true,
              delta: finalPrompt,
              prompt: finalPrompt,
              accumulated: '',
              responseConstraint: options.resolveResponseConstraint(),
              systemInstruction: options.resolveContextualSystemInstruction(),
              expectIntent: exploring,
            });
          }

          turnOpened = false;
          appendedParts = [];
        } else {
          turnOpened = false;
          appendedParts = [];
        }
      }
    },
  });

  return transform;
}
