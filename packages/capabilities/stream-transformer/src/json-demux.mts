export interface ParsedStreamAction {
  name: string;
  args: Record<string, unknown>;
  callId?: string;
  /** @deprecated Alias de compatibilidad hacia atrás */
  tool?: string;
  /** @deprecated Alias de compatibilidad hacia atrás */
  params?: Record<string, unknown>;
}

export type WorkflowStateName = 'analize' | 'speak' | 'navigate' | 'interaction';
export type WorkflowStateStatus = 'pending' | 'ready' | 'done' | 'blocked';

export interface ParsedWorkflowState {
  name: WorkflowStateName;
  status: WorkflowStateStatus;
  transitionAvailable: boolean;
  transition: WorkflowStateName | null;
}

export interface ParsedStreamIntent {
  domain?: 'navigation' | 'page_interaction' | 'user_data' | 'report' | 'mixed';
  purpose: string;
  context: string;
  workflowState?: WorkflowStateName;
  state?: ParsedWorkflowState;
  requirements?: Record<string, unknown>;
}

function normalizeParsedState(raw: unknown): ParsedWorkflowState | null {
  let result: ParsedWorkflowState | null = null;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const rec = raw as Record<string, unknown>;
    const validNames = new Set<WorkflowStateName>(['analize', 'speak', 'navigate', 'interaction']);
    const validStatuses = new Set<WorkflowStateStatus>(['pending', 'ready', 'done', 'blocked']);
    const name = String(rec.name ?? '').trim() as WorkflowStateName;
    const status = String(rec.status ?? '').trim() as WorkflowStateStatus;
    const rawTransition = rec.transition === null || rec.transition === undefined
      ? null
      : (String(rec.transition).trim() as WorkflowStateName);
    const hasValidTarget =
      Boolean(rawTransition && validNames.has(rawTransition) && rawTransition !== name);
    const transitionAvailable =
      typeof rec.transitionAvailable === 'boolean'
        ? rec.transitionAvailable
        : hasValidTarget;
    const validTransition =
      transitionAvailable && hasValidTarget ? rawTransition : null;
    if (validNames.has(name)) {
      result = {
        name,
        status: validStatuses.has(status) ? status : 'pending',
        transitionAvailable,
        transition: validTransition,
      };
    }
  }
  return result;
}

function normalizeParsedIntent(
  parsedState: ParsedWorkflowState | null,
  parsedRequirements?: Record<string, unknown> | null,
): ParsedStreamIntent | null {
  let result: ParsedStreamIntent | null = null;
  if (parsedState) {
    const effectiveState: WorkflowStateName = parsedState.transition ?? parsedState.name;
    result = {
      purpose: effectiveState,
      context: '',
      workflowState: effectiveState,
      state: parsedState,
      ...(parsedRequirements && Object.keys(parsedRequirements).length > 0
        ? { requirements: parsedRequirements }
        : {}),
    };
  }
  return result;
}

function normalizeParsedActions(raw: unknown): ParsedStreamAction[] {
  const normalized: ParsedStreamAction[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (entry && typeof entry === 'object') {
        const record = entry as Record<string, unknown>;
        const nestedCall = (record.functionCall ?? record.function_call) as Record<string, unknown> | undefined;
        const source = nestedCall && typeof nestedCall === 'object' ? nestedCall : record;
        const resolvedName = String(source.name ?? source.tool ?? '').trim();
        const rawArgs = source.args ?? source.arguments ?? source.params;
        const resolvedArgs: Record<string, unknown> =
          rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)
            ? (rawArgs as Record<string, unknown>)
            : {};
        if (resolvedName.length > 0) {
          normalized.push({
            name: resolvedName,
            args: resolvedArgs,
            ...(typeof record.callId === 'string' ? { callId: record.callId } : {}),
            tool: resolvedName,
            params: resolvedArgs,
          });
        }
      }
    }
  }
  return normalized;
}

export interface StreamDemuxResult {
  speechStream: ReadableStream<string>;
  chatStream: ReadableStream<string>;
  actionsPromise: Promise<ParsedStreamAction[]>;
  intentPromise: Promise<ParsedStreamIntent | null>;
  statusPromise: Promise<string | null>;
  fullRawTextPromise: Promise<string>;
}

const MAX_SPEECH_FIELD_CHARS = 900;
const MAX_CHAT_FIELD_CHARS = 1200;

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

/**
 * Demultiplexor incremental de streams JSON estructurados ({ speech, chat, actions }).
 * 
 * Separa en tiempo real:
 * - speechStream: contenido oral limpio (desescapado) para síntesis de audio (Piper VITS).
 *   Se CIERRA inmediatamente cuando se detecta el cierre del campo "speech", sin esperar al resto del JSON.
 * - chatStream: contenido visual en Markdown emitido hacia Document PiP / UI.
 * - actionsPromise: array estructurado de acciones resuelto al completarse el array "actions".
 * 
 * Fallback automático: si los primeros caracteres no son JSON (no empiezan por '{'),
 * conmuta a modo passthrough enviando el texto íntegro a speechStream y chatStream.
 */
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

  let resolveActions: (actions: ParsedStreamAction[]) => void;
  const actionsPromise = new Promise<ParsedStreamAction[]>((resolve) => {
    resolveActions = resolve;
  });

  let resolveIntent: (intent: ParsedStreamIntent | null) => void;
  const intentPromise = new Promise<ParsedStreamIntent | null>((resolve) => {
    resolveIntent = resolve;
  });

  let resolveStatus: (status: string | null) => void;
  const statusPromise = new Promise<string | null>((resolve) => {
    resolveStatus = resolve;
  });

  let resolveRaw: (raw: string) => void;
  const fullRawTextPromise = new Promise<string>((resolve) => {
    resolveRaw = resolve;
  });

  const speechStream = new ReadableStream<string>({
    start(controller) {
      speechController = controller;
    },
    cancel(_reason) {
      speechClosed = true;
    },
  });

  const chatStream = new ReadableStream<string>({
    start(controller) {
      chatController = controller;
    },
    cancel(_reason) {
      chatClosed = true;
    },
  });

  // Procesamiento asíncrono en segundo plano del sourceStream
  void (async () => {
    const reader = sourceStream.getReader();
    let accumulatedRaw = '';

    // Estado del parser
    let mode: 'DETECTING' | 'PASSTHROUGH' | 'JSON' = 'DETECTING';
    let currentKey: 'speech' | 'chat' | 'state' | 'requirements' | 'actions' | 'other' | null = null;
    let inString = false;
    let escapeActive = false;
    let unicodeBuffer = '';
    let readingUnicode = false;

    // Buffers para JSON
    let keyBuffer = '';
    let readingKey = false;
    let rootBraceDepth = 0;
    let rootBraceSeen = false;
    let postChatWhitespaceCount = 0;
    let speechChars = 0;
    let chatChars = 0;
    let speechTail = '';
    let chatTail = '';
    let earlyCompleted = false;
    let earlyCompletionReason = '';
    let earlyCancelKind: JsonDemuxCancelReason = 'JSON_COMPLETE';
    let streamAborted = Boolean(signal?.aborted);
    let actionsBuffer = '';
    let inActions = false;
    let actionsBracketDepth = 0;
    let actionsInString = false;
    let actionsEscape = false;
    let stateBuffer = '';
    let inState = false;
    let stateBraceDepth = 0;
    let stateInString = false;
    let stateEscape = false;
    let requirementsBuffer = '';
    let inRequirements = false;
    let requirementsBraceDepth = 0;
    let requirementsInString = false;
    let requirementsEscape = false;

    const closeSpeech = () => {
      if (!speechClosed && speechController) {
        console.log('[JsonDemux] 🔒 Cierre de speechStream');
        try {
          speechController.close();
        } catch {
          // Ignorar si ya estaba cerrado
        }
        speechClosed = true;
      }
    };

    const closeChat = () => {
      if (!chatClosed && chatController) {
        console.log('[JsonDemux] 🔒 Cierre de chatStream');
        try {
          chatController.close();
        } catch {
          // Ignorar si ya estaba cerrado
        }
        chatClosed = true;
      }
    };

    const stripUnexpectedScripts = (text: string): string =>
      text.replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu, '');

    const enqueueSpeech = (text: string) => {
      const sanitized = stripUnexpectedScripts(text);
      if (!speechClosed && speechController && sanitized.length > 0) {
        try {
          speechController.enqueue(sanitized);
        } catch {
          speechClosed = true;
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

    try {
      console.log('[JsonDemux] 🎬 Iniciando lectura de sourceStream...');
      while (true) {
        if (signal?.aborted) {
          console.log('[JsonDemux] ⏹️ Señal de aborto recibida durante lectura');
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
            // Aún solo espacios en blanco, seguir acumulando
            continue;
          }

          const jsonStartIndex = accumulatedRaw.indexOf('{');
          if (jsonStartIndex !== -1) {
            mode = 'JSON';
            console.log('[JsonDemux] 🔄 Modo detectado: JSON (inicio en índice', jsonStartIndex, ')');
            // Procesamos todo el acumulado desde el inicio del JSON
            const toProcess = accumulatedRaw.slice(jsonStartIndex);
            processJsonTokens(toProcess);
            if (earlyCompleted) {
              console.log(`[JsonDemux] 🛑 Cierre anticipado de lectura JSON (${earlyCompletionReason}).`);
              onComplete?.(earlyCancelKind);
              await reader.cancel(earlyCancelKind).catch(() => {});
              break;
            }
          } else if (trimmed.startsWith('`') || trimmed.startsWith('json')) {
            // Podría ser el inicio de un bloque ```json antes del {
            if (trimmed.length < 15) {
              continue; // Esperar siguientes chunks antes de descartar JSON
            }
            mode = 'PASSTHROUGH';
            console.log('[JsonDemux] 🔄 Modo detectado: PASSTHROUGH (bloque markdown sin { temprano)');
            enqueueSpeech(accumulatedRaw);
            enqueueChat(accumulatedRaw);
          } else {
            // No es JSON, conmutar a passthrough
            mode = 'PASSTHROUGH';
            console.log('[JsonDemux] 🔄 Modo detectado: PASSTHROUGH (texto plano)');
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
            console.log(`[JsonDemux] 🛑 Cierre anticipado de lectura JSON (${earlyCompletionReason}).`);
            onComplete?.(earlyCancelKind);
            await reader.cancel(earlyCancelKind).catch(() => {});
            break;
          }
        }
      }
    } catch (err: any) {
      if (signal?.aborted || err?.name === 'AbortError' || err === 'Aborted') {
        if (!earlyCompleted) {
          streamAborted = true;
        }
      } else {
        const errDetail = err instanceof Error || err?.name
          ? `${err?.name ?? 'Error'}: ${err?.message ?? String(err)}`
          : String(err);
        console.error(`[JsonDemux] ❌ Error leyendo stream de entrada en demux (${errDetail}):`, err);
      }
    } finally {
      console.log(`[JsonDemux] 🏁 Fin de stream demux (mode: ${mode}). Raw total (${accumulatedRaw.length} chars):`, accumulatedRaw || '(stream completamente vacío)');
      closeSpeech();
      closeChat();

      // Resolver actions si quedaron acumuladas
      if (actionsBuffer.trim().length > 0) {
        try {
          const parsed = JSON.parse(actionsBuffer);
          const normalizedActions = normalizeParsedActions(parsed);
          if (normalizedActions.length > 0) {
            console.log('[JsonDemux] 🎯 Acciones parseadas y normalizadas:', normalizedActions);
          }
          resolveActions!(normalizedActions);
        } catch (jsonErr) {
          console.warn('[JsonDemux] ⚠️ Fallo al parsear actionsBuffer JSON:', actionsBuffer, jsonErr);
          resolveActions!([]);
        }
      } else {
        resolveActions!([]);
      }

      let parsedState: ParsedWorkflowState | null = null;
      if (stateBuffer.trim().length > 0) {
        try {
          parsedState = normalizeParsedState(JSON.parse(stateBuffer));
        } catch {
          parsedState = null;
        }
      }
      resolveStatus!(parsedState ? (parsedState.transition ?? parsedState.name) : null);

      let parsedRequirements: Record<string, unknown> | null = null;
      if (requirementsBuffer) {
        try {
          const rawReq = JSON.parse(requirementsBuffer);
          if (rawReq && typeof rawReq === 'object' && !Array.isArray(rawReq)) {
            parsedRequirements = rawReq as Record<string, unknown>;
          }
        } catch {
          parsedRequirements = null;
        }
      }

      if (streamAborted) {
        if (parsedState) {
          console.log('[JsonDemux] 🛑 Stream abortado antes de completar JSON; descartando intent parcial.');
        }
        resolveIntent!(null);
      } else if (expectIntent && parsedState) {
        const normalizedIntent = normalizeParsedIntent(parsedState, parsedRequirements);
        if (normalizedIntent) {
          console.log('[JsonDemux] 🧭 Estado operativo resuelto:', normalizedIntent);
        }
        resolveIntent!(normalizedIntent);
      } else if (expectIntent && !streamAborted) {
        console.log(
          '[JsonDemux] ⚠️ Stream completado sin bloque "state"; emitiendo intent de respaldo determinista.',
        );
        resolveIntent!({
          purpose: 'fallback',
          context: '',
          ...(parsedRequirements ? { requirements: parsedRequirements } : {}),
        });
      } else {
        resolveIntent!(null);
      }

      resolveRaw!(accumulatedRaw);
    }

    function processJsonTokens(tokens: string) {
      let speechPending = '';
      let chatPending = '';

      const appendFieldChar = (valueChar: string): boolean => {
        let stopped = false;
        if (currentKey === 'speech') {
          speechPending += valueChar;
          speechChars += valueChar.length;
          speechTail = (speechTail + valueChar).slice(-160);
          if (speechChars >= MAX_SPEECH_FIELD_CHARS || hasInlineRepetitionLoop(speechTail)) {
            if (speechPending.length > 0) {
              enqueueSpeech(speechPending);
              speechPending = '';
            }
            closeSpeech();
            earlyCompleted = true;
            earlyCancelKind = 'JSON_LOOP_ABORT';
            earlyCompletionReason =
              speechChars >= MAX_SPEECH_FIELD_CHARS
                ? `límite de speech (${speechChars} chars)`
                : 'bucle repetitivo en speech';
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
            earlyCompletionReason =
              chatChars >= MAX_CHAT_FIELD_CHARS
                ? `límite de chat (${chatChars} chars)`
                : 'bucle repetitivo en chat';
            stopped = true;
          }
        }
        return stopped;
      };

      for (let i = 0; i < tokens.length; i++) {
        const char = tokens[i];

        if (readingKey) {
          if (char === '"') {
            readingKey = false;
            const normKey = keyBuffer.trim().toLowerCase();
            if (normKey === 'speech' || normKey === 'speak') currentKey = 'speech';
            else if (normKey === 'chat') currentKey = 'chat';
            else if (normKey === 'state') currentKey = 'state';
            else if (normKey === 'requirements') currentKey = 'requirements';
            else if (normKey === 'actions') currentKey = 'actions';
            else currentKey = 'other';
            console.log(`[JsonDemux] 🔑 Clave JSON detectada: "${normKey}" (asignada a: ${currentKey})`);
            keyBuffer = '';
          } else {
            keyBuffer += char;
          }
          continue;
        }

        if (inActions) {
          actionsBuffer += char;
          if (actionsEscape) {
            actionsEscape = false;
          } else if (actionsInString) {
            if (char === '\\') actionsEscape = true;
            else if (char === '"') actionsInString = false;
          } else if (char === '"') {
            actionsInString = true;
          } else if (char === '[') {
            actionsBracketDepth++;
          } else if (char === ']') {
            actionsBracketDepth--;
            if (actionsBracketDepth <= 0) {
              inActions = false;
              currentKey = null;
            }
          }
          continue;
        }

        if (inState) {
          stateBuffer += char;
          if (stateEscape) {
            stateEscape = false;
          } else if (stateInString) {
            if (char === '\\') stateEscape = true;
            else if (char === '"') stateInString = false;
          } else if (char === '"') {
            stateInString = true;
          } else if (char === '{') {
            stateBraceDepth++;
          } else if (char === '}') {
            stateBraceDepth--;
            if (stateBraceDepth <= 0) {
              inState = false;
              currentKey = null;
            }
          }
          continue;
        }

        if (inRequirements) {
          requirementsBuffer += char;
          if (requirementsEscape) {
            requirementsEscape = false;
          } else if (requirementsInString) {
            if (char === '\\') requirementsEscape = true;
            else if (char === '"') requirementsInString = false;
          } else if (char === '"') {
            requirementsInString = true;
          } else if (char === '{') {
            requirementsBraceDepth++;
          } else if (char === '}') {
            requirementsBraceDepth--;
            if (requirementsBraceDepth <= 0) {
              inRequirements = false;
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
            // Fin de la cadena actual
            inString = false;
            if (currentKey === 'speech') {
              if (speechPending.length > 0) {
                enqueueSpeech(speechPending);
                speechPending = '';
              }
              closeSpeech(); // 🎯 Cierre inmediato del stream de voz
              currentKey = null;
            } else if (currentKey === 'chat') {
              if (chatPending.length > 0) {
                enqueueChat(chatPending);
                chatPending = '';
              }
              closeChat(); // 🎯 Cierre del stream de chat
              currentKey = null;
              if (!expectIntent) {
                earlyCompleted = true;
                earlyCompletionReason = 'cierre tras chat (turno sin estado operativo)';
                break;
              }
            } else {
              currentKey = null;
            }
            continue;
          }

          // Carácter ordinario dentro del string
          if (appendFieldChar(char)) {
            break;
          }
          continue;
        }

        // Fuera de strings
        if (char === '"') {
          if (currentKey !== null) {
            // Inicio del valor string del campo (speech, chat, other, etc.)
            inString = true;
          } else {
            // Inicio de una clave
            readingKey = true;
            keyBuffer = '';
          }
          continue;
        }

        if (char === ',' && rootBraceDepth === 1) {
          currentKey = null;
          continue;
        }

        if (char === '[' && currentKey === 'actions') {
          inActions = true;
          actionsBracketDepth = 1;
          actionsInString = false;
          actionsEscape = false;
          actionsBuffer = '[';
          continue;
        }

        if (char === '{' && currentKey === 'state') {
          inState = true;
          stateBraceDepth = 1;
          stateInString = false;
          stateEscape = false;
          stateBuffer = '{';
          postChatWhitespaceCount = 0;
          continue;
        }

        if (char === '{' && currentKey === 'requirements') {
          inRequirements = true;
          requirementsBraceDepth = 1;
          requirementsInString = false;
          requirementsEscape = false;
          requirementsBuffer = '{';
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
              earlyCompletionReason = 'cierre JSON raíz';
              break;
            }
          }
          continue;
        }

        if (chatClosed && rootBraceDepth === 1 && currentKey === null) {
          if (/\s/.test(char)) {
            postChatWhitespaceCount++;
            if (postChatWhitespaceCount >= 32) {
              earlyCompleted = true;
              earlyCancelKind = 'JSON_LOOP_ABORT';
              earlyCompletionReason = `bucle de espacios/saltos tras chat (${postChatWhitespaceCount} chars)`;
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
  })();

  return {
    speechStream,
    chatStream,
    actionsPromise,
    intentPromise,
    statusPromise,
    fullRawTextPromise,
  };
}

