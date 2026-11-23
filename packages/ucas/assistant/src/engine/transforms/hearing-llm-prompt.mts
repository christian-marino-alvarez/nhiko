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
  onFinalizeUserTurn: (userText: string) => void;
  onPrepareWorkflowTurn: (mergedUserText: string) => void;
  resolveResponseConstraint: (lang?: string) => Record<string, unknown>;
  resolveContextualSystemInstruction: () => string;
}

/**
 * Crea el TransformStream que normaliza turnos finales de voz:
 * - En exploración (`isExploring = true`), deriva el turno a la capability Workflow
 *   (`workflow.prepare-turn` -> `workflow.turn-ready`) para que ésta construya el prompt.
 * - Fuera de exploración (setup), reenvía el chunk directamente hacia LlmUca.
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
        const shouldPrependPrefix = Boolean(
          abortedPrefix &&
            trimmedUserText &&
            !trimmedUserText.toLowerCase().startsWith(abortedPrefix.toLowerCase()) &&
            !abortedPrefix.toLowerCase().includes(trimmedUserText.toLowerCase()),
        );
        const mergedUserText = shouldPrependPrefix
          ? `${abortedPrefix} ${trimmedUserText}`.trim()
          : userText;
        options.onFinalizeUserTurn(mergedUserText);

        if (options.isExploring()) {
          options.onPrepareWorkflowTurn(mergedUserText);
        } else {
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
