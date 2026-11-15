export interface ParsedStreamAction {
  name: string;
  args: Record<string, unknown>;
  callId?: string;
  /** @deprecated Alias de compatibilidad hacia atrás */
  tool?: string;
  /** @deprecated Alias de compatibilidad hacia atrás */
  params?: Record<string, unknown>;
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
  fullRawTextPromise: Promise<string>;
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
export function createJsonStreamDemux(
  sourceStream: ReadableStream<string>,
  signal?: AbortSignal,
): StreamDemuxResult {
  let speechController: ReadableStreamDefaultController<string> | null = null;
  let chatController: ReadableStreamDefaultController<string> | null = null;
  let speechClosed = false;
  let chatClosed = false;

  let resolveActions: (actions: ParsedStreamAction[]) => void;
  const actionsPromise = new Promise<ParsedStreamAction[]>((resolve) => {
    resolveActions = resolve;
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
    let currentKey: 'speech' | 'chat' | 'actions' | 'other' | null = null;
    let inString = false;
    let escapeActive = false;
    let unicodeBuffer = '';
    let readingUnicode = false;

    // Buffers para JSON
    let keyBuffer = '';
    let readingKey = false;
    let actionsBuffer = '';
    let inActions = false;
    let actionsBracketDepth = 0;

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
          console.log(`[JsonDemux] 🗣️ Speech encolado (${sanitized.length} chars): "${sanitized.slice(0, 80)}"`);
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
          void reader.cancel('Aborted');
          break;
        }

        const { done, value } = await reader.read();
        if (done || signal?.aborted) {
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
        }
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError' && !signal?.aborted) {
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

      resolveRaw!(accumulatedRaw);
    }

    function processJsonTokens(tokens: string) {
      let speechPending = '';
      let chatPending = '';

      for (let i = 0; i < tokens.length; i++) {
        const char = tokens[i];

        if (readingKey) {
          if (char === '"') {
            readingKey = false;
            const normKey = keyBuffer.trim().toLowerCase();
            if (normKey === 'speech' || normKey === 'speak') currentKey = 'speech';
            else if (normKey === 'chat') currentKey = 'chat';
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
          if (char === '[') {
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

        if (inString) {
          if (escapeActive) {
            if (readingUnicode) {
              unicodeBuffer += char;
              if (unicodeBuffer.length === 4) {
                const code = parseInt(unicodeBuffer, 16);
                const unescaped = isNaN(code) ? '' : String.fromCharCode(code);
                if (currentKey === 'speech') speechPending += unescaped;
                else if (currentKey === 'chat') chatPending += unescaped;
                readingUnicode = false;
                unicodeBuffer = '';
                escapeActive = false;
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

              if (currentKey === 'speech') speechPending += unescaped;
              else if (currentKey === 'chat') chatPending += unescaped;
              escapeActive = false;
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
            }
            continue;
          }

          // Carácter ordinario dentro del string
          if (currentKey === 'speech') {
            speechPending += char;
          } else if (currentKey === 'chat') {
            chatPending += char;
          }
          continue;
        }

        // Fuera de strings
        if (char === '"') {
          if (currentKey === 'speech' || currentKey === 'chat') {
            // Inicio del valor string del campo
            inString = true;
          } else {
            // Inicio de una clave
            readingKey = true;
            keyBuffer = '';
          }
          continue;
        }

        if (char === '[' && currentKey === 'actions') {
          inActions = true;
          actionsBracketDepth = 1;
          actionsBuffer = '[';
          continue;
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
    fullRawTextPromise,
  };
}

