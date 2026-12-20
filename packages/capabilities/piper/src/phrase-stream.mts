/**
 * Segmentación de texto en streaming para síntesis local.
 * Convierte deltas de texto del LLM en frases pronunciables (TransformStream<string, string>).
 */

import {
  LOCALE_TEXT_RULES,
  PROSODY_LONG_CLAUSE_MIN_CHARS,
  PROSODY_PAUSE_BEFORE_QUESTION_SEC,
  PROSODY_PAUSE_LONG_CLAUSE_SEC,
  PROSODY_PAUSE_SENTENCE_SEC,
  PROSODY_PAUSE_SHORT_CLAUSE_SEC,
  type LocaleTextRules,
} from './constants.mts';

export const FIRST_PHRASE_CLAUSE_MIN_CHARS = 90;
export const FIRST_PHRASE_MAX_CHARS = 170;
export const MIN_PHRASE_LENGTH_CHARS = 110;
export const MAX_PHRASE_LENGTH_CHARS = 200;
export const MIN_SENTENCE_CHARS = 18;
export const MAX_MICRO_OPENER_WORDS = 2;
export const MAX_MICRO_OPENER_CHARS = 18;
export const MIN_FIRST_PHRASE_TAIL_CHARS = 18;

const SENTENCE_END = /[.!?]+["»)]?\s+|\n+/g;
const TERMINAL_SENTENCE_END = /[.!?]+["»)]?\s*$/;
const CLAUSE_END = /[,;:—–]\s+/g;

function resolveClausePauseSec(prev: string): number {
  let clausePauseSec = PROSODY_PAUSE_SHORT_CLAUSE_SEC;
  if (prev.length >= PROSODY_LONG_CLAUSE_MIN_CHARS) {
    clausePauseSec = PROSODY_PAUSE_LONG_CLAUSE_SEC;
  }
  return clausePauseSec;
}

function resolveNonEmptyInterPhrasePauseSec(prev: string, next: string): number {
  const isQuestion = next.startsWith('¿') || next.endsWith('?');
  const isSentenceEnd = /[.!?]["»)]?$/.test(prev);
  let pauseSec = resolveClausePauseSec(prev);
  if (isQuestion) {
    pauseSec = PROSODY_PAUSE_BEFORE_QUESTION_SEC;
  } else if (isSentenceEnd) {
    pauseSec = PROSODY_PAUSE_SENTENCE_SEC;
  }
  return pauseSec;
}

/**
 * Calcula la pausa respiratoria natural (en segundos) que debe insertarse en AudioContext
 * entre dos segmentos consecutivos según su puntuación prosódica y longitud de cláusula.
 * El primer segmento (sin frase previa) siempre inicia con 0 s para no añadir latencia al TTFA.
 */
export function resolveInterPhrasePauseSec(prevText: string | undefined, nextText: string): number {
  const prev = prevText?.trim() ?? '';
  const next = nextText.trim();
  let pauseSec = 0;

  if (prev.length > 0 && next.length > 0) {
    pauseSec = resolveNonEmptyInterPhrasePauseSec(prev, next);
  }

  return pauseSec;
}
const UNIVERSAL_TRAILING_NUMBER = /\b\d+(?:[.,]\d+)?\s*$/;
const LEADING_MICRO_SENTENCE =
  /^((?:[^.!?\n¿¡]+,\s+)*)¡?([\p{L}\p{N}][^.!?\n¿¡,;:]{0,17}?)[.!]+["»)]?\s+(?=[¡¿\p{L}\p{N}])/u;
const LEADING_ISOLATED_PROPER_NOUN = /^\p{Lu}[\p{L}'-]{1,20},\s+/u;
const VOCATIVE_DOUBLE_COMMA = /^([\p{L}]{1,16}),\s+(\p{Lu}[\p{L}'-]{1,20}),\s+/u;
const STANDALONE_ALL_CAPS_WORD = /(?<![\p{L}\p{N}])(\p{Lu}{4,})(?![\p{L}\p{N}])/gu;

/**
 * Enlaza micro-oraciones declarativas o exclamativas iniciales (1–2 palabras y <= 18 caracteres,
 * sin interrogación) con la oración siguiente mediante coma prosódica, evitando tensores VITS
 * huérfanos de 1 palabra sin crear ritmos de doble coma ante nombres propios aislados.
 */
function bridgeLeadingMicroSentences(text: string): string {
  let current = text;
  for (let pass = 0; pass < 3; pass += 1) {
    const match = LEADING_MICRO_SENTENCE.exec(current);
    if (!match) {
      break;
    }
    const prefix = match[1] ?? '';
    const clause = match[2].trim();
    const rest = current.slice(match[0].length);
    const wordCount = clause.split(/\s+/).length;
    const exceedsLimit = wordCount > MAX_MICRO_OPENER_WORDS || clause.length > MAX_MICRO_OPENER_CHARS;
    if (exceedsLimit || LEADING_ISOLATED_PROPER_NOUN.test(rest)) {
      break;
    }
    current = `${prefix}${clause}, ${rest}`;
  }
  return current;
}

function smoothVocativeDoubleComma(text: string): string {
  const smoothed = text.replace(VOCATIVE_DOUBLE_COMMA, '$1 $2, ');
  return smoothed;
}

function normalizeUppercaseWords(text: string): string {
  const normalized = text.replace(
    STANDALONE_ALL_CAPS_WORD,
    (word: string) => `${word.slice(0, 1)}${word.slice(1).toLowerCase()}`,
  );
  return normalized;
}

/** Comprueba si el fragmento tiene signos de interrogación o exclamación abiertos sin cerrar. */
function hasUnclosedExpressivePunctuation(slice: string): boolean {
  const openQ = (slice.match(/¿/g) ?? []).length;
  const closeQ = (slice.match(/\?/g) ?? []).length;
  const openE = (slice.match(/¡/g) ?? []).length;
  const closeE = (slice.match(/!/g) ?? []).length;
  return openQ > closeQ || openE > closeE;
}

function resolveLocaleTextRules(lang?: string): LocaleTextRules {
  const subtag = lang ? lang.toLowerCase().split(/[-_]/)[0] : 'es';
  return LOCALE_TEXT_RULES[subtag] ?? LOCALE_TEXT_RULES['es'];
}

function applyLocaleTextRules(text: string, rules: LocaleTextRules): string {
  let result = text;
  for (const [pattern, replacement] of rules.artifactRules) {
    result = result.replace(pattern, replacement);
  }
  for (const [pattern, replacement] of rules.unitRules) {
    result = result.replace(pattern, replacement);
  }
  if (rules.accentRules) {
    for (const [pattern, upper, lower] of rules.accentRules) {
      result = result.replace(pattern, (m, plural = '') => {
        const isCap = m[0] === m[0].toUpperCase() && m[0] !== m[0].toLowerCase();
        return `${isCap ? upper : lower}${plural}`;
      });
    }
  }
  return result;
}

/**
 * Elimina signos de apertura '¡' huérfanos sin cierre '!' en el mismo segmento oracional
 * para evitar exclamaciones truncadas o mezcladas con interrogaciones.
 */
function stripOrphanOpeningExclamations(text: string): string {
  const cleaned = text.replace(/¡([^!\n]*?)(?=[.?\n]|$)/g, '$1');
  return cleaned;
}

const SPANISH_QUESTION_STARTER =
  /^(?:o|y|te|le|nos|os|me|se|prefieres|quieres|buscas|necesitas|tienes|vas|podemos|vamos|abrimos|miramos|filtramos|buscamos|revisamos|comparamos|entramos|seguimos|cambiamos|hay|es|son|est[aá]s?|qu[eé]|cu[aá]l(?:es)?|c[oó]mo|d[oó]nde|cu[aá]nt[oa]s?|por\s+qu[eé]|para\s+qu[eé]|a\s+qu[eé])\b/i;

/**
 * Restaura el signo de apertura '¿' en preguntas españolas que terminan en '?' sin '¿'
 * para que espeak-ng y Piper VITS apliquen la curva entonativa interrogativa completa.
 */
function restoreSpanishOpeningQuestionMarks(text: string): string {
  const restored = text.replace(/(^|[.!]\s+)([^.!?\n]+?\?)/g, (_full, prefix: string, body: string) => {
    let segment = body;
    if (!body.includes('¿')) {
      const trimmedBody = body.trimStart();
      if (SPANISH_QUESTION_STARTER.test(trimmedBody)) {
        segment = `¿${trimmedBody}`;
      } else {
        const lastComma = trimmedBody.lastIndexOf(', ');
        if (lastComma >= 0 && lastComma + 2 < trimmedBody.length) {
          segment = `${trimmedBody.slice(0, lastComma + 2)}¿${trimmedBody.slice(lastComma + 2)}`;
        } else {
          segment = `¿${trimmedBody}`;
        }
      }
    }
    return `${prefix}${segment}`;
  });
  return restored;
}

/** Limpia emojis, Markdown y notas entre paréntesis para que el TTS solo pronuncie texto natural. */
export function sanitizeForSpeech(
  text: string,
  lang?: string,
  isContinuation: boolean = false,
): string {
  const rules = resolveLocaleTextRules(lang);
  let cleaned = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\([^)]*\)|\[[^\]]*\]|\{[^}]*\}/g, ' ')
    .replace(/[*_#~>|]+/g, ' ')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    // Eliminar caracteres CJK/Hangul espurios (p. ej. tokens residuales de modelos locales)
    .replace(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu, '')
    // Convertir puntos suspensivos y rayas de inciso a comas prosódicas (eSpeak ignora '…' y pega las palabras)
    .replace(/(?:…|\.{2,})\s*(?=[¡¿A-ZÁÉÍÓÚÑÀ-ÖØ-öø-ÿ])/gu, '. ')
    .replace(/…|\.{2,}/g, ', ')
    .replace(/\s*[—–]\s*/g, ', ')
    // Eliminar comillas angulares, tipográficas o caracteres residuales que confundan al fonetizador
    .replace(/[«»“”"']/g, '')
    .replace(/\bNhiko\b/gi, 'Niko');

  cleaned = smoothVocativeDoubleComma(cleaned);
  cleaned = applyLocaleTextRules(cleaned, rules);
  cleaned = normalizeUppercaseWords(cleaned);

  cleaned = cleaned
    // Normalizar espacios antes de signos de puntuación y colapsar signos duplicados (ej. ', ,')
    .replace(/\s+([,;:?.!])/g, '$1')
    .replace(/,\s*,+/g, ',')
    .replace(/([.!?]),+/g, '$1')
    // Asegurar espacio semántico tras comas, puntos y comas, dos puntos, exclamaciones y preguntas si van seguidos de texto
    .replace(/([,;:!?])(?=[^\s\d])/g, '$1 ')
    // Asegurar espacio tras punto si va seguido de texto (no número ni URL)
    .replace(/\.([^\s\d.])/g, '. $1')
    // Normalizar grafías y diacríticos no estándar en lenguas romances a sus caracteres base legibles por fonetizador
    .normalize('NFD')
    .replace(/[\u0302\u030c\u030a\u030b\u0327\u0328]/g, '') // circunflejo, carón, anillo, etc.
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();

  if (!isContinuation) {
    // Re-capitalize leading letter when artifactRules strips a leading interjection
    cleaned = cleaned.replace(/^\p{Ll}/u, (ch) => ch.toUpperCase());
  }

  if (rules.lang === 'es') {
    cleaned = stripOrphanOpeningExclamations(cleaned);
    cleaned = restoreSpanishOpeningQuestionMarks(cleaned);
  }

  const finalOutput = isContinuation ? cleaned : bridgeLeadingMicroSentences(cleaned);
  return finalOutput;
}

function firstMatchEnd(text: string, pattern: RegExp, from: number): number {
  pattern.lastIndex = 0;
  let match: RegExpExecArray | null;
  let result = -1;
  while ((match = pattern.exec(text)) !== null) {
    const candidate = match.index + match[0].length;
    if (candidate >= from) {
      result = candidate;
      break;
    }
  }
  return result;
}

interface CutResult {
  cut: number;
  isWatchdog: boolean;
}

/**
 * Devuelve el índice de corte de la siguiente frase reproducible, o -1 si aún no hay una completa.
 *
 * Estrategia de segmentación prosódica adaptativa:
 * 1. PRIORIDAD 1: Final de oración (. ! ? \n). Preserva la curva entonativa natural y cadencia de Piper VITS.
 * 2. PRIORIDAD 2: Pausa sintáctica (coma, punto y coma, dos puntos, raya). Busca la última pausa válida dentro
 *    del rango para no fragmentar oraciones en trozos diminutos, respetando signos abiertos (¿, ¡).
 * 3. PRIORIDAD 3: Esperar tokens en streaming. El prefetch concurrente de audio en segundo plano cubre la
 *    latencia de generación del LLM en frases intermedias.
 * 4. PRIORIDAD 4 (SEGURIDAD / WATCHDOG): Límite de caracteres (MAX_PHRASE_LENGTH_CHARS = 240). Solo actúa como
 *    válvula de escape ante texto patológico sin puntuación, evitando partir palabras o sintagmas indivisibles
 *    y previniendo cadencias terminales espurias mediante enlace prosódico.
 */
function findCut(
  buffer: string,
  isFirstPhrase: boolean,
  trailingIncompletePattern: RegExp,
): CutResult {
  let result: CutResult = { cut: -1, isWatchdog: false };
  const sentenceCut = firstMatchEnd(buffer, SENTENCE_END, 1);
  const minSentenceChars = isFirstPhrase ? MIN_SENTENCE_CHARS : 28;
  const baseMaxSentenceCut = isFirstPhrase
    ? Math.max(FIRST_PHRASE_MAX_CHARS + 36, MIN_PHRASE_LENGTH_CHARS)
    : MAX_PHRASE_LENGTH_CHARS;
  const maxSentenceCut = /[¿¡]/.test(buffer) ? MAX_PHRASE_LENGTH_CHARS : baseMaxSentenceCut;
  const minClauseChars = isFirstPhrase
    ? FIRST_PHRASE_CLAUSE_MIN_CHARS
    : MIN_PHRASE_LENGTH_CHARS;

  // 1. Prioridad: Final de oración completo dentro del presupuesto de latencia VITS
  if (sentenceCut > 0 && sentenceCut <= maxSentenceCut) {
    if (sentenceCut >= minSentenceChars) {
      result = { cut: sentenceCut, isWatchdog: false };
    } else {
      // Es una microfrase (ej: "¡Hola!", "Entendido.", "¡Perfecto!"):
      // buscamos si hay una siguiente oración disponible para no emitir una palabra huérfana aislada sin contexto.
      const nextSentenceCut = firstMatchEnd(buffer, SENTENCE_END, minSentenceChars);
      if (nextSentenceCut > 0 && nextSentenceCut <= maxSentenceCut) {
        result = { cut: nextSentenceCut, isWatchdog: false };
      }
    }
  } else if (
    sentenceCut < 0 &&
    buffer.length >= minSentenceChars &&
    buffer.length <= maxSentenceCut &&
    TERMINAL_SENTENCE_END.test(buffer) &&
    !hasUnclosedExpressivePunctuation(buffer)
  ) {
    result = { cut: buffer.length, isWatchdog: false };
  }

  // 2. Si no hay fin de oración, buscar pausa sintáctica válida dentro del rango
  if (result.cut < 0 && buffer.length >= minClauseChars) {
    let selectedClause = -1;
    CLAUSE_END.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = CLAUSE_END.exec(buffer)) !== null) {
      const candidate = match.index + match[0].length;
      if (candidate >= minClauseChars && candidate <= MAX_PHRASE_LENGTH_CHARS) {
        if (isFirstPhrase) {
          if (selectedClause < 0 && !hasUnclosedExpressivePunctuation(buffer.slice(0, candidate))) {
            selectedClause = candidate;
          }
        } else {
          selectedClause = candidate;
        }
      }
    }

    if (selectedClause > 0 && !hasUnclosedExpressivePunctuation(buffer.slice(0, selectedClause))) {
      result = { cut: selectedClause, isWatchdog: false };
    }
  }

  // 2b. Límite temprano para la primera frase sin puntuación para acotar TTFA y tamaño de tensor VITS
  if (result.cut < 0 && isFirstPhrase && buffer.length >= FIRST_PHRASE_MAX_CHARS) {
    const space = buffer.lastIndexOf(' ', FIRST_PHRASE_MAX_CHARS);
    if (space > MIN_SENTENCE_CHARS) {
      const candidateSlice = buffer.slice(0, space);
      if (!hasUnclosedExpressivePunctuation(candidateSlice)) {
        let cutIndex = space + 1;
        const incompleteMatch = candidateSlice.match(trailingIncompletePattern);
        if (incompleteMatch && incompleteMatch.index !== undefined && incompleteMatch.index > MIN_SENTENCE_CHARS) {
          cutIndex = incompleteMatch.index;
        }
        const remainingTailChars = buffer.slice(cutIndex).trim().length;
        if (buffer.length >= maxSentenceCut || remainingTailChars >= MIN_FIRST_PHRASE_TAIL_CHARS) {
          result = { cut: cutIndex, isWatchdog: true };
        }
      }
    }
  }

  // 3. Mecanismo de seguridad (Watchdog) si se alcanza el límite de 240 caracteres
  if (result.cut < 0 && buffer.length >= MAX_PHRASE_LENGTH_CHARS) {
    // Si hubo alguna cláusula temprana previa que quedó por debajo de minClauseChars, preferirla antes que cortar por espacio
    let earlyClause = -1;
    CLAUSE_END.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = CLAUSE_END.exec(buffer)) !== null) {
      const candidate = match.index + match[0].length;
      if (candidate <= MAX_PHRASE_LENGTH_CHARS) {
        earlyClause = candidate;
      }
    }
    if (earlyClause > 20 && !hasUnclosedExpressivePunctuation(buffer.slice(0, earlyClause))) {
      result = { cut: earlyClause, isWatchdog: false };
    } else {
      // Buscar el último espacio antes del límite
      const space = buffer.lastIndexOf(' ', MAX_PHRASE_LENGTH_CHARS);
      if (space > 0) {
        // Evitar cortar justo después de preposiciones, artículos, conjunciones o números huérfanos
        let cutIndex = space + 1;
        const candidateSlice = buffer.slice(0, space);
        const incompleteMatch = candidateSlice.match(trailingIncompletePattern);
        if (incompleteMatch && incompleteMatch.index !== undefined && incompleteMatch.index > 30) {
          cutIndex = incompleteMatch.index;
        }
        result = { cut: cutIndex, isWatchdog: true };
      } else {
        result = { cut: MAX_PHRASE_LENGTH_CHARS, isWatchdog: true };
      }
    }
  }

  return result;
}

export interface PhraseStreamCallbacks {
  readonly onFirstChunk?: () => void;
  readonly onFirstPhrase?: () => void;
}

function cleanFlushTail(raw: string): string {
  let result = '';
  const stripped = raw.replace(/[,;:—–\s]+$/u, '').trim();
  if (/[\p{L}\p{N}]/u.test(stripped)) {
    result = /[.!?]["»)]?$/.test(stripped) ? stripped : `${stripped}.`;
  }
  return result;
}

export function createPhraseTransformStream(
  lang?: string,
  callbacks?: PhraseStreamCallbacks,
): TransformStream<string, string> {
  const trailingIncompletePattern =
    resolveLocaleTextRules(lang).trailingIncompletePattern ?? UNIVERSAL_TRAILING_NUMBER;
  let buffer = '';
  let emittedCount = 0;
  let receivedFirstChunk = false;
  let previousEndedSentence = true;
  const emit = (raw: string, controller: TransformStreamDefaultController<string>, isWatchdog = false) => {
    let textToProcess = raw;
    // Si el fragmento fue forzado por el mecanismo de seguridad y no termina en signo de puntuación,
    // inyectamos una coma prosódica para que Piper entone una pausa continuativa en vez de caída terminal descendente.
    if (isWatchdog) {
      const trimmed = textToProcess.trim();
      if (trimmed && !/[.!?¿¡,;:—–]$/.test(trimmed)) {
        textToProcess = `${trimmed}, `;
      }
    }
    const isContinuation = !previousEndedSentence;
    const phrase = sanitizeForSpeech(textToProcess, lang, isContinuation);
    if (/[\p{L}\p{N}]/u.test(phrase)) {
      if (emittedCount === 0) {
        callbacks?.onFirstPhrase?.();
      }
      emittedCount += 1;
      previousEndedSentence = TERMINAL_SENTENCE_END.test(phrase);
      controller.enqueue(phrase);
    }
  };
  return new TransformStream<string, string>({
    transform(chunk, controller) {
      if (!receivedFirstChunk && chunk.length > 0) {
        receivedFirstChunk = true;
        callbacks?.onFirstChunk?.();
      }
      buffer += chunk;
      let cutResult = findCut(buffer, emittedCount === 0, trailingIncompletePattern);
      while (cutResult.cut > 0) {
        emit(buffer.slice(0, cutResult.cut), controller, cutResult.isWatchdog);
        buffer = buffer.slice(cutResult.cut);
        cutResult = findCut(buffer, emittedCount === 0, trailingIncompletePattern);
      }
    },
    flush(controller) {
      const normalizedTail = cleanFlushTail(buffer);
      if (normalizedTail) {
        emit(normalizedTail, controller, false);
      }
      buffer = '';
    },
  });
}
