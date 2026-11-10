/**
 * Segmentación de texto en streaming para síntesis local.
 * Convierte deltas de texto del LLM en frases pronunciables (TransformStream<string, string>).
 */

export const FIRST_PHRASE_CLAUSE_MIN_CHARS = 44;
export const MIN_PHRASE_LENGTH_CHARS = 110;
export const MAX_PHRASE_LENGTH_CHARS = 240;

const SENTENCE_END = /[.!?…]+["»)]?\s+|\n+/g;
const CLAUSE_END = /[,;:]\s+/g;

/** Limpia emojis, Markdown y notas entre paréntesis para que el TTS solo pronuncie texto natural. */
export function sanitizeForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\([^)]*\)|\[[^\]]*\]|\{[^}]*\}/g, ' ')
    .replace(/[*_#~>|]+/g, ' ')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    // Normalizar grafías y diacríticos no estándar en lenguas romances a sus caracteres base legibles por fonetizador
    .normalize('NFD')
    .replace(/[\u0302\u030c\u030a\u030b\u0327\u0328]/g, '') // circunflejo, carón, anillo, etc.
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim();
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
  const sentenceCut = firstMatchEnd(buffer, SENTENCE_END, 1);
  const minClauseChars = isFirstPhrase
    ? FIRST_PHRASE_CLAUSE_MIN_CHARS
    : MIN_PHRASE_LENGTH_CHARS;

  if (sentenceCut > 0) {
    cutIndex = sentenceCut;
  } else if (buffer.length >= minClauseChars) {
    const clauseCut = firstMatchEnd(buffer, CLAUSE_END, minClauseChars);
    if (clauseCut > 0) {
      cutIndex = clauseCut;
    }
  }

  if (cutIndex < 0 && buffer.length >= MAX_PHRASE_LENGTH_CHARS) {
    const space = buffer.lastIndexOf(' ', MAX_PHRASE_LENGTH_CHARS);
    cutIndex = space > 0 ? space + 1 : MAX_PHRASE_LENGTH_CHARS;
  }

  return cutIndex;
}

export function createPhraseTransformStream(): TransformStream<string, string> {
  let buffer = '';
  let emittedCount = 0;
  const emit = (raw: string, controller: TransformStreamDefaultController<string>) => {
    const phrase = sanitizeForSpeech(raw);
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
