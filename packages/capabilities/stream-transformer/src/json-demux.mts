import { NULL_LIKE_NAVIGATION_VALUES } from './constants.mjs';
import { streamStateUpdateSchema } from './schema.mjs';
import type { StreamStateUpdate } from './types.mjs';

export interface ParsedStreamIntent {
  speech?: string;
  brain?: boolean;
  navigation?: boolean;
  reasoning?: boolean;
  pipMode?: 'compact' | 'expand';
  brainAim?: string | null;
  navigationAim?: string | null;
  dispatcherAim?: string | null;
  stateUpdate: StreamStateUpdate;
}

export interface StreamDemuxResult {
  speechStream: ReadableStream<string>;
  chatStream: ReadableStream<string>;
  intentPromise: Promise<ParsedStreamIntent | null>;
  fullRawTextPromise: Promise<string>;
}

const MAX_SPEECH_FIELD_CHARS = 1200;
const MAX_CHAT_FIELD_CHARS = 1200;
const MAX_NAVIGATION_AIM_CHARS = 480;
const LEAKED_JSON_KEY_PREFIX_REGEX = /^\r?\n(?:"[a-zA-Z0-9_]*(?:"\s*:?)?)?$/;
const LEAKED_JSON_KEY_MATCH_REGEX = /^\r?\n"[a-zA-Z0-9_]+"\s*:/;

function isLeakedFieldPrefix(candidate: string): boolean {
  return LEAKED_JSON_KEY_PREFIX_REGEX.test(candidate);
}

function isLeakedFieldMatch(candidate: string): boolean {
  return LEAKED_JSON_KEY_MATCH_REGEX.test(candidate);
}

function hasInlineRepetitionLoop(tail: string): boolean {
  let detected = false;
  for (let len = 18; len <= 48 && !detected; len++) {
    if (tail.length >= len * 3) {
      const c = tail.slice(tail.length - len);
      const b = tail.slice(tail.length - len * 2, tail.length - len);
      const a = tail.slice(tail.length - len * 3, tail.length - len * 2);
      if (a === b && b === c && c.trim().length > 0) {
        detected = true;
      }
    }
  }
  return detected;
}

function parseBooleanFlag(raw: string): boolean | undefined {
  const lower = raw.trim().toLowerCase();
  return lower === 'true' ? true : lower === 'false' ? false : undefined;
}

function normalizePipModeValue(raw: string): 'compact' | 'expand' | undefined {
  const lower = raw.trim().toLowerCase();
  let mode: 'compact' | 'expand' | undefined;
  if (lower === 'compact') {
    mode = 'compact';
  } else if (lower === 'expand') {
    mode = 'expand';
  }
  return mode;
}

function normalizeAimValue(raw: unknown): string | null | undefined {
  let normalized: string | null | undefined;
  if (raw === null) {
    normalized = null;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    const isNullLike =
      trimmed.length === 0 || NULL_LIKE_NAVIGATION_VALUES.includes(trimmed.toLowerCase());
    normalized = isNullLike ? null : trimmed;
  }
  return normalized;
}

function normalizeParsedStateUpdate(raw: unknown): StreamStateUpdate {
  let result: StreamStateUpdate = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const rec = raw as Record<string, unknown>;
    const candidate: Record<string, unknown> = {};
    const rawBrainValue = rec.brainAim !== undefined ? rec.brainAim : rec.brain;
    const normalizedBrain = normalizeAimValue(rawBrainValue);
    if (normalizedBrain !== undefined) {
      candidate.brainAim = normalizedBrain;
    }
    const rawNavValue =
      rec.navigationAim !== undefined
        ? rec.navigationAim
        : rec.navigationContext !== undefined
          ? rec.navigationContext
          : rec.navigation;
    const normalizedNav = normalizeAimValue(rawNavValue);
    if (normalizedNav !== undefined) {
      candidate.navigationAim = normalizedNav;
    }
    const rawDispValue =
      rec.dispatcherAim !== undefined ? rec.dispatcherAim : rec.dispatcher;
    const normalizedDisp = normalizeAimValue(rawDispValue);
    if (normalizedDisp !== undefined) {
      candidate.dispatcherAim = normalizedDisp;
    }
    const validated = streamStateUpdateSchema.safeParse(candidate);
    if (validated.success) {
      result = validated.data;
    }
  }
  return result;
}

export type JsonDemuxCancelReason = 'JSON_COMPLETE' | 'JSON_LOOP_ABORT';

export interface JsonStreamDemuxOptions {
  expectIntent?: boolean;
}

export function createJsonStreamDemux(
  sourceStream: ReadableStream<string>,
  signal?: AbortSignal,
  onComplete?: (reason: JsonDemuxCancelReason) => void,
  options?: JsonStreamDemuxOptions,
): StreamDemuxResult {
  const expectIntent = options?.expectIntent !== false;
  let speechController: ReadableStreamDefaultController<string> | null = null;
  let chatController: ReadableStreamDefaultController<string> | null = null;
  let speechClosed = false;
  let chatClosed = false;

  let resolveIntent: (intent: ParsedStreamIntent | null) => void;
  const intentPromise = new Promise<ParsedStreamIntent | null>((resolve) => {
    resolveIntent = resolve;
  });

  let resolveRaw: (raw: string) => void;
  const fullRawTextPromise = new Promise<string>((resolve) => {
    resolveRaw = resolve;
  });

  const speechStream = new ReadableStream<string>({
    start(controller) {
      speechController = controller;
    },
    cancel() {
      speechClosed = true;
    },
  });

  const chatStream = new ReadableStream<string>({
    start(controller) {
      chatController = controller;
    },
    cancel() {
      chatClosed = true;
    },
  });

  void (async () => {
    const reader = sourceStream.getReader();
    let accumulatedRaw = '';
    let accumulatedSpeech = '';

    let mode: 'DETECTING' | 'PASSTHROUGH' | 'JSON' = 'DETECTING';
    let currentKey:
      | 'speech'
      | 'chat'
      | 'brain'
      | 'navigation'
      | 'reasoning'
      | 'pipMode'
      | 'brainAim'
      | 'navigationAim'
      | 'dispatcherAim'
      | 'stateUpdate'
      | 'other'
      | null = null;
    let inString = false;
    let escapeActive = false;
    let unicodeBuffer = '';
    let readingUnicode = false;

    let keyBuffer = '';
    let readingKey = false;
    let rootBraceDepth = 0;
    let rootBraceSeen = false;
    let postChatWhitespaceCount = 0;
    let speechChars = 0;
    let chatChars = 0;
    let speechTail = '';
    let chatTail = '';
    let speechHoldBuffer = '';
    let brainBoolBuffer = '';
    let navigationBoolBuffer = '';
    let reasoningBoolBuffer = '';
    let pipModeBuffer = '';
    let brainAimBuffer = '';
    let hasTopLevelBrainAimString = false;
    let topLevelBrainAimNull = false;
    let navigationAimBuffer = '';
    let hasTopLevelNavigationAimString = false;
    let topLevelNavigationAimNull = false;
    let dispatcherAimBuffer = '';
    let hasTopLevelDispatcherAimString = false;
    let topLevelDispatcherAimNull = false;
    let earlyCompleted = false;
    let earlyCancelKind: JsonDemuxCancelReason = 'JSON_COMPLETE';
    let streamAborted = Boolean(signal?.aborted);
    let stateUpdateBuffer = '';
    let inStateUpdate = false;
    let stateUpdateBraceDepth = 0;
    let stateUpdateInString = false;
    let stateUpdateEscape = false;

    const closeSpeech = () => {
      if (!speechClosed && speechController) {
        try {
          speechController.close();
        } catch {
          // Ignore if already closed
        }
        speechClosed = true;
      }
    };

    const closeChat = () => {
      if (!chatClosed && chatController) {
        try {
          chatController.close();
        } catch {
          // Ignore if already closed
        }
        chatClosed = true;
      }
    };

    const stripUnexpectedScripts = (text: string): string =>
      text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');

    const enqueueSpeech = (text: string) => {
      const sanitized = stripUnexpectedScripts(text);
      if (sanitized.length > 0) {
        accumulatedSpeech += sanitized;
        if (!speechClosed && speechController) {
          try {
            speechController.enqueue(sanitized);
          } catch {
            speechClosed = true;
          }
        }
      }
    };

    const enqueueChat = (text: string) => {
      const sanitized = stripUnexpectedScripts(text);
      if (!chatClosed && chatController && sanitized.length > 0) {
        try {
          chatController.enqueue(sanitized);
        } catch {
          chatClosed = true;
        }
      }
    };

    function processJsonTokens(tokens: string) {
      let speechPending = '';
      let chatPending = '';

      const appendFieldChar = (valueChar: string): boolean => {
        let stopped = false;
        if (currentKey === 'speech') {
          if (speechHoldBuffer.length > 0 || valueChar === '\n' || valueChar === '\r') {
            speechHoldBuffer += valueChar;
            if (isLeakedFieldMatch(speechHoldBuffer)) {
              speechHoldBuffer = '';
              if (speechPending.length > 0) {
                enqueueSpeech(speechPending);
                speechPending = '';
              }
              closeSpeech();
              earlyCompleted = true;
              earlyCancelKind = 'JSON_COMPLETE';
              stopped = true;
            } else if (!isLeakedFieldPrefix(speechHoldBuffer)) {
              speechPending += speechHoldBuffer;
              speechChars += speechHoldBuffer.length;
              speechTail = (speechTail + speechHoldBuffer).slice(-160);
              speechHoldBuffer = '';
            }
          } else {
            speechPending += valueChar;
            speechChars += valueChar.length;
            speechTail = (speechTail + valueChar).slice(-160);
          }

          if (!stopped && (speechChars >= MAX_SPEECH_FIELD_CHARS || hasInlineRepetitionLoop(speechTail))) {
            if (speechHoldBuffer.length > 0 && !isLeakedFieldPrefix(speechHoldBuffer)) {
              speechPending += speechHoldBuffer;
            }
            speechHoldBuffer = '';
            if (speechPending.length > 0) {
              enqueueSpeech(speechPending);
              speechPending = '';
            }
            closeSpeech();
            earlyCompleted = true;
            earlyCancelKind = 'JSON_LOOP_ABORT';
            stopped = true;
          }
        } else if (currentKey === 'chat') {
          chatPending += valueChar;
          chatChars += valueChar.length;
          chatTail = (chatTail + valueChar).slice(-160);
          if (chatChars >= MAX_CHAT_FIELD_CHARS || hasInlineRepetitionLoop(chatTail)) {
            if (chatPending.length > 0) {
              enqueueChat(chatPending);
              chatPending = '';
            }
            closeChat();
            earlyCompleted = true;
            earlyCancelKind = 'JSON_LOOP_ABORT';
            stopped = true;
          }
        } else if (currentKey === 'brain') {
          if (brainBoolBuffer.length < 8) {
            brainBoolBuffer += valueChar;
          }
        } else if (currentKey === 'navigation') {
          if (navigationBoolBuffer.length < 8) {
            navigationBoolBuffer += valueChar;
          }
        } else if (currentKey === 'reasoning') {
          if (reasoningBoolBuffer.length < 8) {
            reasoningBoolBuffer += valueChar;
          }
        } else if (currentKey === 'pipMode') {
          if (pipModeBuffer.length < 16) {
            pipModeBuffer += valueChar;
          }
        } else if (currentKey === 'brainAim') {
          if (brainAimBuffer.length < MAX_NAVIGATION_AIM_CHARS) {
            brainAimBuffer += valueChar;
          }
          hasTopLevelBrainAimString = true;
        } else if (currentKey === 'navigationAim') {
          if (navigationAimBuffer.length < MAX_NAVIGATION_AIM_CHARS) {
            navigationAimBuffer += valueChar;
          }
          hasTopLevelNavigationAimString = true;
        } else if (currentKey === 'dispatcherAim') {
          if (dispatcherAimBuffer.length < MAX_NAVIGATION_AIM_CHARS) {
            dispatcherAimBuffer += valueChar;
          }
          hasTopLevelDispatcherAimString = true;
        }
        return stopped;
      };

      for (let i = 0; i < tokens.length; i++) {
        const char = tokens[i];

        if (readingKey) {
          if (char === '"') {
            readingKey = false;
            const normKey = keyBuffer.trim();
            const lowerKey = normKey.toLowerCase();
            if (lowerKey === 'speech' || lowerKey === 'speak') {
              currentKey = 'speech';
            } else if (lowerKey === 'chat') {
              currentKey = 'chat';
            } else if (lowerKey === 'brain') {
              currentKey = 'brain';
            } else if (lowerKey === 'navigation') {
              currentKey = 'navigation';
            } else if (lowerKey === 'reasoning') {
              currentKey = 'reasoning';
            } else if (lowerKey === 'pipmode') {
              currentKey = 'pipMode';
            } else if (normKey === 'brainAim' || lowerKey === 'brainaim') {
              currentKey = 'brainAim';
            } else if (
              normKey === 'navigationAim' ||
              lowerKey === 'navigationaim' ||
              lowerKey === 'navigationcontext'
            ) {
              currentKey = 'navigationAim';
            } else if (normKey === 'dispatcherAim' || lowerKey === 'dispatcheraim') {
              currentKey = 'dispatcherAim';
            } else if (normKey === 'stateUpdate' || lowerKey === 'stateupdate') {
              currentKey = 'stateUpdate';
            } else {
              currentKey = 'other';
            }
            keyBuffer = '';
          } else {
            keyBuffer += char;
          }
          continue;
        }

        if (inStateUpdate) {
          stateUpdateBuffer += char;
          if (stateUpdateEscape) {
            stateUpdateEscape = false;
          } else if (stateUpdateInString) {
            if (char === '\\') stateUpdateEscape = true;
            else if (char === '"') stateUpdateInString = false;
          } else if (char === '"') {
            stateUpdateInString = true;
          } else if (char === '{') {
            stateUpdateBraceDepth++;
          } else if (char === '}') {
            stateUpdateBraceDepth--;
            if (stateUpdateBraceDepth <= 0) {
              inStateUpdate = false;
              currentKey = null;
            }
          }
          continue;
        }

        if (inString) {
          if (escapeActive) {
            if (readingUnicode) {
              unicodeBuffer += char;
              if (unicodeBuffer.length === 4) {
                const code = parseInt(unicodeBuffer, 16);
                const unescaped = isNaN(code) ? '' : String.fromCharCode(code);
                readingUnicode = false;
                unicodeBuffer = '';
                escapeActive = false;
                if (appendFieldChar(unescaped)) {
                  break;
                }
              }
            } else if (char === 'u') {
              readingUnicode = true;
              unicodeBuffer = '';
            } else {
              let unescaped = char;
              if (char === 'n') unescaped = '\n';
              else if (char === 'r') unescaped = '\r';
              else if (char === 't') unescaped = '\t';
              else if (char === '"') unescaped = '"';
              else if (char === '\\') unescaped = '\\';
              else if (char === '/') unescaped = '/';

              escapeActive = false;
              if (appendFieldChar(unescaped)) {
                break;
              }
            }
            continue;
          }

          if (char === '\\') {
            escapeActive = true;
            continue;
          }

          if (char === '"') {
            inString = false;
            if (currentKey === 'speech') {
              if (speechHoldBuffer.length > 0 && !isLeakedFieldMatch(speechHoldBuffer)) {
                speechPending += speechHoldBuffer;
              }
              speechHoldBuffer = '';
              if (speechPending.length > 0) {
                enqueueSpeech(speechPending);
                speechPending = '';
              }
              closeSpeech();
              currentKey = null;
            } else if (currentKey === 'chat') {
              if (chatPending.length > 0) {
                enqueueChat(chatPending);
                chatPending = '';
              }
              closeChat();
              currentKey = null;
            } else {
              currentKey = null;
            }
            continue;
          }

          if (appendFieldChar(char)) {
            break;
          }
          continue;
        }

        if (
          (currentKey === 'brain' || currentKey === 'navigation' || currentKey === 'reasoning') &&
          /[a-z]/i.test(char)
        ) {
          if (currentKey === 'brain' && brainBoolBuffer.length < 8) {
            brainBoolBuffer += char;
          } else if (currentKey === 'navigation' && navigationBoolBuffer.length < 8) {
            navigationBoolBuffer += char;
          } else if (currentKey === 'reasoning' && reasoningBoolBuffer.length < 8) {
            reasoningBoolBuffer += char;
          }
          continue;
        }

        if (char === '"' && currentKey === 'pipMode') {
          pipModeBuffer = '';
          inString = true;
          continue;
        }

        if (char === '"' && currentKey === 'brainAim') {
          hasTopLevelBrainAimString = true;
          topLevelBrainAimNull = false;
          brainAimBuffer = '';
          inString = true;
          continue;
        }

        if (char === 'n' && currentKey === 'brainAim' && !hasTopLevelBrainAimString) {
          topLevelBrainAimNull = true;
          continue;
        }

        if (char === '"' && currentKey === 'navigationAim') {
          hasTopLevelNavigationAimString = true;
          topLevelNavigationAimNull = false;
          navigationAimBuffer = '';
          inString = true;
          continue;
        }

        if (char === 'n' && currentKey === 'navigationAim' && !hasTopLevelNavigationAimString) {
          topLevelNavigationAimNull = true;
          continue;
        }

        if (char === '"' && currentKey === 'dispatcherAim') {
          hasTopLevelDispatcherAimString = true;
          topLevelDispatcherAimNull = false;
          dispatcherAimBuffer = '';
          inString = true;
          continue;
        }

        if (char === 'n' && currentKey === 'dispatcherAim' && !hasTopLevelDispatcherAimString) {
          topLevelDispatcherAimNull = true;
          continue;
        }

        if (char === '"') {
          if (currentKey !== null) {
            inString = true;
          } else {
            readingKey = true;
            keyBuffer = '';
          }
          continue;
        }

        if (char === ',' && rootBraceDepth === 1) {
          currentKey = null;
          continue;
        }

        if (char === '{' && currentKey === 'stateUpdate') {
          inStateUpdate = true;
          stateUpdateBraceDepth = 1;
          stateUpdateInString = false;
          stateUpdateEscape = false;
          stateUpdateBuffer = '{';
          postChatWhitespaceCount = 0;
          continue;
        }

        if (char === '{') {
          rootBraceDepth++;
          rootBraceSeen = true;
          postChatWhitespaceCount = 0;
          continue;
        }

        if (char === '}') {
          postChatWhitespaceCount = 0;
          if (rootBraceSeen) {
            rootBraceDepth--;
            if (rootBraceDepth <= 0) {
              earlyCompleted = true;
              break;
            }
          }
          continue;
        }

        if ((speechClosed || chatClosed) && rootBraceDepth === 1 && currentKey === null) {
          if (/\s/.test(char)) {
            postChatWhitespaceCount++;
            if (postChatWhitespaceCount >= 32) {
              earlyCompleted = true;
              earlyCancelKind = 'JSON_LOOP_ABORT';
              break;
            }
          } else {
            postChatWhitespaceCount = 0;
          }
        }
      }

      if (speechPending.length > 0) {
        enqueueSpeech(speechPending);
      }
      if (chatPending.length > 0) {
        enqueueChat(chatPending);
      }
    }

    try {
      while (true) {
        if (signal?.aborted) {
          if (!earlyCompleted) {
            streamAborted = true;
          }
          void reader.cancel('Aborted');
          break;
        }

        const { done, value } = await reader.read();
        if (signal?.aborted) {
          if (!earlyCompleted) {
            streamAborted = true;
          }
          break;
        }
        if (done) {
          break;
        }

        const chunk = String(value ?? '');
        accumulatedRaw += chunk;

        if (mode === 'DETECTING') {
          const trimmed = accumulatedRaw.trimStart();
          if (trimmed.length === 0) {
            continue;
          }

          const jsonStartIndex = accumulatedRaw.indexOf('{');
          if (jsonStartIndex !== -1) {
            mode = 'JSON';
            const toProcess = accumulatedRaw.slice(jsonStartIndex);
            processJsonTokens(toProcess);
            if (earlyCompleted) {
              onComplete?.(earlyCancelKind);
              await reader.cancel(earlyCancelKind).catch(() => {});
              break;
            }
          } else if (trimmed.startsWith('`') || trimmed.startsWith('json')) {
            if (trimmed.length < 15) {
              continue;
            }
            mode = 'PASSTHROUGH';
            enqueueSpeech(accumulatedRaw);
            enqueueChat(accumulatedRaw);
          } else {
            mode = 'PASSTHROUGH';
            enqueueSpeech(accumulatedRaw);
            enqueueChat(accumulatedRaw);
          }
          continue;
        }

        if (mode === 'PASSTHROUGH') {
          enqueueSpeech(chunk);
          enqueueChat(chunk);
          continue;
        }

        if (mode === 'JSON') {
          processJsonTokens(chunk);
          if (earlyCompleted) {
            onComplete?.(earlyCancelKind);
            await reader.cancel(earlyCancelKind).catch(() => {});
            break;
          }
        }
      }
    } catch (err: unknown) {
      const errObj = err as { name?: string } | undefined;
      if (signal?.aborted || errObj?.name === 'AbortError' || err === 'Aborted') {
        if (!earlyCompleted) {
          streamAborted = true;
        }
      }
    } finally {
      closeSpeech();
      closeChat();

      let parsedStateUpdate: StreamStateUpdate = {};
      if (stateUpdateBuffer.trim().length > 0) {
        try {
          parsedStateUpdate = normalizeParsedStateUpdate(JSON.parse(stateUpdateBuffer));
        } catch {
          parsedStateUpdate = {};
        }
      }

      const topLevelBrainAim = hasTopLevelBrainAimString
        ? normalizeAimValue(brainAimBuffer)
        : topLevelBrainAimNull
          ? null
          : undefined;
      const resolvedBrainAim =
        topLevelBrainAim !== undefined ? topLevelBrainAim : parsedStateUpdate.brainAim;

      const topLevelNavAim = hasTopLevelNavigationAimString
        ? normalizeAimValue(navigationAimBuffer)
        : topLevelNavigationAimNull
          ? null
          : undefined;
      const resolvedNavigationAim =
        topLevelNavAim !== undefined ? topLevelNavAim : parsedStateUpdate.navigationAim;

      const topLevelDispatcherAim = hasTopLevelDispatcherAimString
        ? normalizeAimValue(dispatcherAimBuffer)
        : topLevelDispatcherAimNull
          ? null
          : undefined;
      const resolvedDispatcherAim =
        topLevelDispatcherAim !== undefined
          ? topLevelDispatcherAim
          : parsedStateUpdate.dispatcherAim;

      const resolvedBrain = parseBooleanFlag(brainBoolBuffer);
      const resolvedNavigation = parseBooleanFlag(navigationBoolBuffer);
      const resolvedReasoning = parseBooleanFlag(reasoningBoolBuffer);
      const resolvedPipMode = normalizePipModeValue(pipModeBuffer);

      const mergedStateUpdate: StreamStateUpdate = {
        ...parsedStateUpdate,
        ...(resolvedBrain !== undefined ? { brain: resolvedBrain } : {}),
        ...(resolvedNavigation !== undefined ? { navigation: resolvedNavigation } : {}),
        ...(resolvedReasoning !== undefined ? { reasoning: resolvedReasoning } : {}),
        ...(resolvedPipMode !== undefined ? { pipMode: resolvedPipMode } : {}),
        ...(resolvedBrainAim !== undefined ? { brainAim: resolvedBrainAim } : {}),
        ...(resolvedNavigationAim !== undefined ? { navigationAim: resolvedNavigationAim } : {}),
        ...(resolvedDispatcherAim !== undefined ? { dispatcherAim: resolvedDispatcherAim } : {}),
      };

      if (streamAborted || !expectIntent) {
        resolveIntent!(null);
      } else {
        const trimmedSpeech = accumulatedSpeech.trim();
        resolveIntent!({
          ...(trimmedSpeech.length > 0 ? { speech: trimmedSpeech } : {}),
          ...(resolvedBrain !== undefined ? { brain: resolvedBrain } : {}),
          ...(resolvedNavigation !== undefined ? { navigation: resolvedNavigation } : {}),
          ...(resolvedReasoning !== undefined ? { reasoning: resolvedReasoning } : {}),
          ...(resolvedPipMode !== undefined ? { pipMode: resolvedPipMode } : {}),
          ...(resolvedBrainAim !== undefined ? { brainAim: resolvedBrainAim } : {}),
          ...(resolvedNavigationAim !== undefined ? { navigationAim: resolvedNavigationAim } : {}),
          ...(resolvedDispatcherAim !== undefined ? { dispatcherAim: resolvedDispatcherAim } : {}),
          stateUpdate: mergedStateUpdate,
        });
      }

      resolveRaw!(accumulatedRaw);
    }
  })();

  return {
    speechStream,
    chatStream,
    intentPromise,
    fullRawTextPromise,
  };
}

/**
 * Wraps a text ReadableStream to observe all emitted chunks and invoke `onFinish(rawResponse)`
 * exactly once upon normal completion or cancellation, keeping async stream I/O inside
 * StreamTransformer Capability rather than in UCAs.
 */
export function createObservedTextStream(
  sourceStream: ReadableStream<string>,
  onFinish: (rawResponse: string) => void,
): ReadableStream<string> {
  let reader: ReadableStreamDefaultReader<string> | null = null;
  let rawResponse = '';
  let finished = false;
  const finalize = () => {
    if (!finished) {
      finished = true;
      onFinish(rawResponse);
    }
  };
  return new ReadableStream<string>({
    start() {
      reader = sourceStream.getReader();
    },
    async pull(controller) {
      if (!reader) {
        finalize();
        controller.close();
      } else {
        const { done, value } = await reader.read();
        if (done) {
          finalize();
          controller.close();
        } else {
          rawResponse += String(value ?? '');
          controller.enqueue(value);
        }
      }
    },
    async cancel(reason) {
      finalize();
      if (reader) {
        await reader.cancel(reason).catch(() => {});
      }
    },
  });
}
