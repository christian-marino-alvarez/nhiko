/**
 * Segmentación de texto en streaming para síntesis local.
 * Convierte deltas de texto del LLM en frases pronunciables (TransformStream<string, string>).
 */

import { resolveLocaleTextAdapter } from './constants.mts';

export const FIRST_PHRASE_CLAUSE_MIN_CHARS = 24;
export const MIN_PHRASE_LENGTH_CHARS = 90;
export const MAX_PHRASE_LENGTH_CHARS = 240;
export const MIN_SENTENCE_CHARS = 18;
export const MAX_MICRO_OPENER_WORDS = 3;
export const MAX_MICRO_OPENER_CHARS = 28;

const SENTENCE_END = /[.!?]+["»)]?\s+|\n+/g;
const CLAUSE_END = /[,;:—–]\s+/g;
const TRAILING_INCOMPLETE_WORDS =
  /\b(?:el|la|los|las|un|una|unos|unas|de|del|al|con|en|por|para|que|y|e|o|u|a|su|sus|mi|mis)\s*$/i;
const LEADING_MICRO_SENTENCE =
  /^((?:[^.!?\n¿¡]+,\s+)*)¡?([\p{L}\p{N}][^.!?\n¿¡,;:]{0,27}?)[.!]+["»)]?\s+(?=[¡¿\p{L}\p{N}])/u;

/**
 * Enlaza micro-oraciones declarativas o exclamativas iniciales (1–3 palabras y <= 28 caracteres,
 * sin interrogación) con la oración siguiente mediante coma prosódica, evitando tensores VITS
 * huérfanos de 1 palabra sin recurrir a listas fijas de vocabulario.
 */
function bridgeLeadingMicroSentences(text: string): string {
  let current = text;
  for (let pass = 0; pass < 3; pass += 1) {
    const match = LEADING_MICRO_SENTENCE.exec(current);
    if (!match) break;
    const prefix = match[1] ?? '';
    const clause = match[2].trim();
    const wordCount = clause.split(/\s+/).length;
    if (wordCount > MAX_MICRO_OPENER_WORDS || clause.length > MAX_MICRO_OPENER_CHARS) {
      break;
    }
    current = `${prefix}${clause}, ${current.slice(match[0].length)}`;
  }
  return current;
}

/** Comprueba si el fragmento tiene signos de interrogación o exclamación abiertos sin cerrar. */
function hasUnclosedExpressivePunctuation(slice: string): boolean {
  const openQ = (slice.match(/¿/g) ?? []).length;
  const closeQ = (slice.match(/\?/g) ?? []).length;
  if (openQ > closeQ) return true;
  const openE = (slice.match(/¡/g) ?? []).length;
  const closeE = (slice.match(/!/g) ?? []).length;
  return openE > closeE;
}

/** Limpia emojis, Markdown y notas entre paréntesis para que el TTS solo pronuncie texto natural. */
export function sanitizeForSpeech(text: string, lang?: string): string {
  const adapter = resolveLocaleTextAdapter(lang);
  let cleaned = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\([^)]*\)|\[[^\]]*\]|\{[^}]*\}/g, ' ')
    .replace(/[*_#~>|]+/g, ' ')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    // Convertir puntos suspensivos y rayas de inciso a comas prosódicas (eSpeak ignora '…' y pega las palabras)
    .replace(/(?:…|\.{2,})\s*(?=[¡¿A-ZÁÉÍÓÚÑÀ-ÖØ-öø-ÿ])/gu, '. ')
    .replace(/…|\.{2,}/g, ', ')
    // Convertir dos puntos y puntos y comas a comas para evitar que eSpeak vocalice "dos puntos" o "punto y coma"
    .replace(/[:;]/g, ', ')
    // Convertir rayas, guiones y barras a comas prosódicas o espacios para evitar que eSpeak vocalice "guion", "menos" o "barra"
    .replace(/\s*[-—–]\s*/g, ', ')
    .replace(/[-—–/\\()\[\]{}]/g, ' ')
    // Eliminar comillas angulares, tipográficas o caracteres residuales que confundan al fonetizador
    .replace(/[«»“”"']/g, '')
    .replace(/\bNhiko\b/gi, 'Niko');

  if (adapter.stripLanguageSpecificArtifacts) {
    cleaned = adapter.stripLanguageSpecificArtifacts(cleaned);
  }
  if (adapter.normalizeUnits) {
    cleaned = adapter.normalizeUnits(cleaned);
  }

  cleaned = cleaned
    // Purgar palabras residuales de puntuación ("punto", "coma") al final de cláusulas o frases fruto de contaminación de prompt
    .replace(/\s+\b(?:punto|coma)\b(?=\s*[.!?]?$)/gi, '')
    // Normalizar espacios antes de signos de puntuación y colapsar signos duplicados (ej. ', ,')
    .replace(/\s+([,?.!])/g, '$1')
    .replace(/,\s*,+/g, ',')
    .replace(/([.!?]),+/g, '$1')
    // Asegurar espacio semántico tras comas, exclamaciones y preguntas si van seguidos de texto
    .replace(/([,!?])(?=[^\s\d])/g, '$1 ')
    // Asegurar espacio tras punto si va seguido de texto (no número ni URL)
    .replace(/\.([^\s\d.])/g, '. $1')
    // Normalizar grafías y diacríticos no estándar en lenguas romances a sus caracteres base legibles por fonetizador
    .normalize('NFD')
    .replace(/[\u0302\u030c\u030a\u030b\u0327\u0328]/g, '') // circunflejo, carón, anillo, etc.
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();

  return bridgeLeadingMicroSentences(cleaned);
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
function findCut(buffer: string, isFirstPhrase: boolean): CutResult {
  const sentenceCut = firstMatchEnd(buffer, SENTENCE_END, 1);
  const minSentenceChars = isFirstPhrase ? MIN_SENTENCE_CHARS : 28;
  const minClauseChars = isFirstPhrase
    ? FIRST_PHRASE_CLAUSE_MIN_CHARS
    : MIN_PHRASE_LENGTH_CHARS;

  // 1. Prioridad para la primera frase de un turno: Si la oración completa es larga (> 65 chars),
  // preferir cortar en la primera pausa sintáctica (coma, dos puntos) para emitir el primer bloque de audio
  // en < 400 ms y evitar cualquier bache acústico con el lead-in previo.
  if (isFirstPhrase && (sentenceCut > 65 || sentenceCut === -1)) {
    CLAUSE_END.lastIndex = 0;
    const firstClauseMatch = CLAUSE_END.exec(buffer);
    if (firstClauseMatch !== null) {
      const candidate = firstClauseMatch.index + firstClauseMatch[0].length;
      if (
        candidate >= FIRST_PHRASE_CLAUSE_MIN_CHARS &&
        candidate <= 75 &&
        !hasUnclosedExpressivePunctuation(buffer.slice(0, candidate))
      ) {
        return { cut: candidate, isWatchdog: false };
      }
    }
  }

  // 2. Prioridad: Final de oración completo
  if (sentenceCut > 0) {
    if (sentenceCut >= minSentenceChars) {
      return { cut: sentenceCut, isWatchdog: false };
    }
    // Es una microfrase (ej: "¡Hola!", "Entendido.", "¡Perfecto!"):
    // buscamos si hay una siguiente oración disponible para no emitir una palabra huérfana aislada sin contexto.
    const nextSentenceCut = firstMatchEnd(buffer, SENTENCE_END, minSentenceChars);
    if (nextSentenceCut > 0) {
      return { cut: nextSentenceCut, isWatchdog: false };
    }
  }

  // 3. Si no hay fin de oración, buscar la última pausa sintáctica válida dentro del rango
  if (buffer.length >= minClauseChars) {
    let lastValidClause = -1;
    CLAUSE_END.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = CLAUSE_END.exec(buffer)) !== null) {
      const candidate = match.index + match[0].length;
      if (candidate >= minClauseChars && candidate <= MAX_PHRASE_LENGTH_CHARS) {
        lastValidClause = candidate;
      }
    }

    if (lastValidClause > 0 && !hasUnclosedExpressivePunctuation(buffer.slice(0, lastValidClause))) {
      return { cut: lastValidClause, isWatchdog: false };
    }
  }

  // 3. Mecanismo de seguridad (Watchdog) si se alcanza el límite de 240 caracteres
  if (buffer.length >= MAX_PHRASE_LENGTH_CHARS) {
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
      return { cut: earlyClause, isWatchdog: false };
    }

    // Buscar el último espacio antes del límite
    let space = buffer.lastIndexOf(' ', MAX_PHRASE_LENGTH_CHARS);
    if (space > 0) {
      // Evitar cortar justo después de preposiciones, artículos o conjunciones huérfanas
      const candidateSlice = buffer.slice(0, space);
      const incompleteMatch = candidateSlice.match(TRAILING_INCOMPLETE_WORDS);
      if (incompleteMatch && incompleteMatch.index !== undefined && incompleteMatch.index > 30) {
        space = incompleteMatch.index;
      }
      return { cut: space + 1, isWatchdog: true };
    }

    return { cut: MAX_PHRASE_LENGTH_CHARS, isWatchdog: true };
  }

  return { cut: -1, isWatchdog: false };
}

export interface PhraseStreamCallbacks {
  readonly onFirstChunk?: () => void;
  readonly onFirstPhrase?: () => void;
}

export function createPhraseTransformStream(
  lang?: string,
  callbacks?: PhraseStreamCallbacks,
): TransformStream<string, string> {
  let buffer = '';
  let emittedCount = 0;
  let receivedFirstChunk = false;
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
    const phrase = sanitizeForSpeech(textToProcess, lang);
    if (/[\p{L}\p{N}]/u.test(phrase)) {
      if (emittedCount === 0) {
        callbacks?.onFirstPhrase?.();
      }
      emittedCount += 1;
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
      let cutResult = findCut(buffer, emittedCount === 0);
      while (cutResult.cut > 0) {
        emit(buffer.slice(0, cutResult.cut), controller, cutResult.isWatchdog);
        buffer = buffer.slice(cutResult.cut);
        cutResult = findCut(buffer, emittedCount === 0);
      }
    },
    flush(controller) {
      if (buffer.trim()) emit(buffer, controller, false);
      buffer = '';
    },
  });
}
