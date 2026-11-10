/**
 * Segmentación de texto en streaming para síntesis local.
 * Convierte deltas de texto del LLM en frases pronunciables (TransformStream<string, string>).
 */

import { resolveLocaleTextAdapter } from './constants.mts';

export const FIRST_PHRASE_CLAUSE_MIN_CHARS = 24;
export const MIN_PHRASE_LENGTH_CHARS = 100;
export const MAX_PHRASE_LENGTH_CHARS = 240;
export const MIN_SENTENCE_CHARS = 18;
export const MAX_MICRO_OPENER_WORDS = 3;
export const MAX_MICRO_OPENER_CHARS = 28;

const SENTENCE_END = /[.!?]+["»)]?\s+|\n+/g;
const CLAUSE_END = /[,;:]\s+/g;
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
    .replace(/\s*[—–]\s*/g, ', ')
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

/**
 * Devuelve el índice de corte de la siguiente frase reproducible, o -1 si aún no hay una completa.
 * Prioriza oraciones completas para preservar la curva melódica natural de eSpeak/VITS a través de las comas,
 * permitiendo corte temprano en cláusula solo en la primera frase (baja latencia inicial) o frases muy largas.
 */
function findCut(buffer: string, isFirstPhrase: boolean): number {
  let cutIndex = -1;
  const firstSentenceCut = firstMatchEnd(buffer, SENTENCE_END, 1);
  const minSentenceChars = isFirstPhrase ? MIN_SENTENCE_CHARS : 32;
  const minClauseChars = isFirstPhrase
    ? FIRST_PHRASE_CLAUSE_MIN_CHARS
    : MIN_PHRASE_LENGTH_CHARS;

  if (firstSentenceCut > 0) {
    if (firstSentenceCut >= minSentenceChars) {
      cutIndex = firstSentenceCut;
    } else {
      // Es una microfrase (ej: "¡Hola!", "Entendido.", "¡Perfecto!"):
      // buscamos si hay una siguiente oración o cláusula para no emitir una palabra huérfana aislada sin contexto.
      const nextSentenceCut = firstMatchEnd(buffer, SENTENCE_END, minSentenceChars);
      if (nextSentenceCut > 0) {
        cutIndex = nextSentenceCut;
      }
    }
  }

  if (cutIndex < 0 && buffer.length >= minClauseChars) {
    const clauseCut = firstMatchEnd(buffer, CLAUSE_END, minClauseChars);
    // Preservar íntegra la curva de entonación interrogativa/exclamativa si hay '¿' o '¡' abierto
    if (clauseCut > 0 && !hasUnclosedExpressivePunctuation(buffer.slice(0, clauseCut))) {
      cutIndex = clauseCut;
    }
  }

  if (cutIndex < 0 && buffer.length >= MAX_PHRASE_LENGTH_CHARS) {
    const space = buffer.lastIndexOf(' ', MAX_PHRASE_LENGTH_CHARS);
    cutIndex = space > 0 ? space + 1 : MAX_PHRASE_LENGTH_CHARS;
  }

  return cutIndex;
}

export function createPhraseTransformStream(lang?: string): TransformStream<string, string> {
  let buffer = '';
  let emittedCount = 0;
  const emit = (raw: string, controller: TransformStreamDefaultController<string>) => {
    const phrase = sanitizeForSpeech(raw, lang);
    if (/[\p{L}\p{N}]/u.test(phrase)) {
      emittedCount += 1;
      controller.enqueue(phrase);
    }
  };
  return new TransformStream<string, string>({
    transform(chunk, controller) {
      buffer += chunk;
      let cut = findCut(buffer, emittedCount === 0);
      while (cut > 0) {
        emit(buffer.slice(0, cut), controller);
        buffer = buffer.slice(cut);
        cut = findCut(buffer, emittedCount === 0);
      }
    },
    flush(controller) {
      if (buffer.trim()) emit(buffer, controller);
      buffer = '';
    },
  });
}
