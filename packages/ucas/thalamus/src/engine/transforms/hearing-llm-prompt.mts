import type { TranscriptDelta } from '@nhiko/uca-hearing/types';
import { TURN_INFERENCE_MARKER } from '../../constants.mjs';

export type HearingLlmChunk = TranscriptDelta & {
  prompt?: string;
  historyContent?: string;
  responseConstraint?: Record<string, unknown>;
  systemInstruction?: string;
  emitFields?: boolean;
};

export interface HearingLlmPromptTransformOptions {
  isExploring: () => boolean;
  isInactive?: () => boolean;
  isConfirmationLocked?: () => boolean;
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
  let emittedPartial = false;
  let appendedParts: string[] = [];
  let observedResetToken = options.getResetToken();

  const handlePartialChunk = (
    chunk: TranscriptDelta,
    exploring: boolean,
    controller: TransformStreamDefaultController<HearingLlmChunk>,
  ): void => {
    const stableDelta = (chunk.delta ?? '').trim();
    const isLocked = Boolean(options.isConfirmationLocked?.());
    if (stableDelta.length > 0) {
      turnOpened = true;
      appendedParts.push(stableDelta);
    }
    if (stableDelta.length > 0 && !isLocked) {
      const payloadDelta = buildDeltaPayload(
        stableDelta,
        exploring,
        emittedPartial,
        options.formatStateContext,
      );
      emittedPartial = true;
      controller.enqueue({
        ...chunk,
        isFinal: false,
        delta: payloadDelta,
        accumulated: '',
      });
    }
  };

  const enqueueFinalTurn = (
    chunk: TranscriptDelta,
    exploring: boolean,
    finalDeltaText: string,
    fullUserText: string,
    controller: TransformStreamDefaultController<HearingLlmChunk>,
  ): void => {
    const directivePrompt = exploring
      ? options.buildExploreTurnDirectivePrompt()
      : TURN_INFERENCE_MARKER;
    const deltaPrefix = finalDeltaText
      ? buildDeltaPayload(finalDeltaText, exploring, emittedPartial, options.formatStateContext)
      : '';
    const finalPrompt = deltaPrefix ? `${deltaPrefix}\n##\n${directivePrompt}` : directivePrompt;
    const historyContent =
      exploring && fullUserText ? `<user>\n${fullUserText}\n</user>` : undefined;
    controller.enqueue({
      ...chunk,
      isFinal: true,
      delta: finalPrompt,
      prompt: finalPrompt,
      historyContent,
      accumulated: '',
      responseConstraint: options.resolveResponseConstraint(),
      systemInstruction: options.resolveContextualSystemInstruction(),
      emitFields: exploring,
    });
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
    const hasTurnText = turnOpened || hasNewFinalDelta;
    const parts = hasNewFinalDelta ? [...appendedParts, effectiveFinalDelta] : appendedParts;
    const fullUserText = hasTurnText ? parts.join(' ').trim() : '';
    const skipTurn = options.onFinalizeTurn(fullUserText, exploring) === true;
    if (hasTurnText && !skipTurn) {
      const textToEmit = !emittedPartial
        ? fullUserText
        : hasNewFinalDelta
          ? effectiveFinalDelta
          : '';
      enqueueFinalTurn(chunk, exploring, textToEmit, fullUserText, controller);
    }
    turnOpened = false;
    emittedPartial = false;
    appendedParts = [];
  };

  const processActiveChunk = (
    chunk: TranscriptDelta,
    controller: TransformStreamDefaultController<HearingLlmChunk>,
  ): void => {
    const currentResetToken = options.getResetToken();
    if (currentResetToken !== observedResetToken) {
      observedResetToken = currentResetToken;
      turnOpened = false;
      emittedPartial = false;
      appendedParts = [];
    }
    const exploring = options.isExploring();
    if (!chunk.isFinal) {
      handlePartialChunk(chunk, exploring, controller);
    } else {
      handleFinalChunk(chunk, exploring, controller);
    }
  };

  const transform = new TransformStream<TranscriptDelta, HearingLlmChunk>({
    transform: (chunk, controller) => {
      if (options.isInactive?.()) {
        turnOpened = false;
        emittedPartial = false;
        appendedParts = [];
      } else {
        processActiveChunk(chunk, controller);
      }
    },
  });

  return transform;
}
