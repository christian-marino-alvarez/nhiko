import type { TranscriptDelta } from '@nhiko/uca-hearing/types';

export type HearingLlmChunk = TranscriptDelta & {
  responseConstraint?: Record<string, unknown>;
  systemInstruction?: string;
  expectIntent?: boolean;
};

export interface HearingLlmPromptTransformOptions {
  isExploring: () => boolean;
  getAbortedPrefix: () => string | null | undefined;
  getListenLanguage: () => string | undefined;
  onFinalizeTurn: (mergedUserText: string, isExploring: boolean) => void;
  resolveResponseConstraint: (lang?: string) => Record<string, unknown>;
  resolveContextualSystemInstruction: () => string;
}

/**
 * Normalizes finalized voice turns from Hearing UCA:
 * - During active exploration (`isExploring = true`), delegates prompt compilation to TurnCoordinator.
 * - Outside exploration (setup), forwards the finalized chunk directly to LlmUca with feedback constraint.
 */
export function createHearingLlmPromptTransform(
  options: HearingLlmPromptTransformOptions,
): TransformStream<TranscriptDelta, HearingLlmChunk> {
  const transform = new TransformStream<TranscriptDelta, HearingLlmChunk>({
    transform: (chunk, controller) => {
      if (chunk.isFinal) {
        const userText = chunk.accumulated || chunk.delta || '';
        const trimmedUserText = userText.trim();
        const abortedPrefix = options.getAbortedPrefix()?.trim();
        const lowerUser = trimmedUserText.toLowerCase();
        const lowerPrefix = (abortedPrefix ?? '').toLowerCase();
        const mergedUserText =
          !abortedPrefix || !trimmedUserText
            ? abortedPrefix || userText
            : lowerUser.startsWith(lowerPrefix)
              ? userText
              : lowerPrefix.includes(lowerUser)
                ? abortedPrefix
                : `${abortedPrefix} ${trimmedUserText}`.trim();
        const exploring = options.isExploring();
        options.onFinalizeTurn(mergedUserText, exploring);

        if (!exploring) {
          controller.enqueue({
            ...chunk,
            accumulated: mergedUserText,
            responseConstraint: options.resolveResponseConstraint(options.getListenLanguage()),
            systemInstruction: options.resolveContextualSystemInstruction(),
            expectIntent: false,
          });
        }
      } else {
        controller.enqueue(chunk);
      }
    },
  });

  return transform;
}
