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

function buildDeltaPayload(
  text: string,
  exploring: boolean,
  turnOpened: boolean,
  formatStateContext: () => string,
): string {
  const stateCtx = !turnOpened && exploring ? formatStateContext().trim() : '';
  const result = exploring
    ? !turnOpened && stateCtx
      ? `${stateCtx}\n##\n<user>\n${text}\n</user>`
      : `<user>\n${text}\n</user>`
    : text;
  return result;
}

export function createHearingLlmPromptTransform(
  options: HearingLlmPromptTransformOptions,
): TransformStream<TranscriptDelta, HearingLlmChunk> {
  let turnOpened = false;
  let appendedParts: string[] = [];
  let observedResetToken = options.getResetToken();

  const handlePartialChunk = (
    chunk: TranscriptDelta,
    exploring: boolean,
    controller: TransformStreamDefaultController<HearingLlmChunk>,
  ): void => {
    const stableDelta = (chunk.delta ?? '').trim();
    if (stableDelta.length > 0) {
      const payloadDelta = buildDeltaPayload(
        stableDelta,
        exploring,
        turnOpened,
        options.formatStateContext,
      );
      turnOpened = true;
      appendedParts.push(stableDelta);
      controller.enqueue({
        ...chunk,
        isFinal: false,
        delta: payloadDelta,
        accumulated: '',
      });
    }
  };

  const handleFinalChunk = (
    chunk: TranscriptDelta,
    exploring: boolean,
    controller: TransformStreamDefaultController<HearingLlmChunk>,
  ): void => {
    const finalDelta = (chunk.delta ?? '').trim();
    const fallbackAccumulated =
      !turnOpened && finalDelta.length === 0 ? (chunk.accumulated ?? '').trim() : '';
    const effectiveFinalDelta = finalDelta.length > 0 ? finalDelta : fallbackAccumulated;
    const hasNewFinalDelta =
      effectiveFinalDelta.length > 0 &&
      !appendedParts.join(' ').endsWith(effectiveFinalDelta);

    if (turnOpened || hasNewFinalDelta) {
      const parts = hasNewFinalDelta ? [...appendedParts, effectiveFinalDelta] : appendedParts;
      const fullUserText = parts.join(' ').trim();
      const skipTurn = options.onFinalizeTurn(fullUserText, exploring) === true;
      if (!skipTurn) {
        const directivePrompt = exploring
          ? options.buildExploreTurnDirectivePrompt()
          : TURN_INFERENCE_MARKER;
        const deltaPrefix = hasNewFinalDelta
          ? buildDeltaPayload(effectiveFinalDelta, exploring, turnOpened, options.formatStateContext)
          : '';
        const finalPrompt = deltaPrefix ? `${deltaPrefix}\n##\n${directivePrompt}` : directivePrompt;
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
    } else {
      options.onFinalizeTurn('', exploring);
    }
    turnOpened = false;
    appendedParts = [];
  };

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
        handlePartialChunk(chunk, exploring, controller);
      } else {
        handleFinalChunk(chunk, exploring, controller);
      }
    },
  });

  return transform;
}
