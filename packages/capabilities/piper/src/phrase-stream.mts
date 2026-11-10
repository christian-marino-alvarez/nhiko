/**
 * Segmentación de texto en streaming para síntesis local.
 * Convierte deltas de texto del LLM en frases pronunciables (TransformStream<string, string>).
 */

export const MIN_PHRASE_LENGTH_CHARS = 24;
export const MAX_PHRASE_LENGTH_CHARS = 220;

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
  while ((match = pattern.exec(text)) !== null) {
    const candidate = match.index + match[0].length;
    if (candidate >= from) return candidate;
  }
  return -1;
}

/** Devuelve el índice de corte de la siguiente frase reproducible, o -1 si aún no hay una completa. */
function findCut(buffer: string): number {
  const sentenceCut = firstMatchEnd(buffer, SENTENCE_END, 1);
  if (sentenceCut > 0) return sentenceCut;
  if (buffer.length >= MIN_PHRASE_LENGTH_CHARS) {
    const clauseCut = firstMatchEnd(buffer, CLAUSE_END, MIN_PHRASE_LENGTH_CHARS);
    if (clauseCut > 0) return clauseCut;
  }
  if (buffer.length >= MAX_PHRASE_LENGTH_CHARS) {
    const space = buffer.lastIndexOf(' ', MAX_PHRASE_LENGTH_CHARS);
    return space > 0 ? space + 1 : MAX_PHRASE_LENGTH_CHARS;
  }
  return -1;
}

export function createPhraseTransformStream(): TransformStream<string, string> {
  let buffer = '';
  const emit = (raw: string, controller: TransformStreamDefaultController<string>) => {
    const phrase = sanitizeForSpeech(raw);
    if (/[\p{L}\p{N}]/u.test(phrase)) controller.enqueue(phrase);
  };
  return new TransformStream<string, string>({
    transform(chunk, controller) {
      buffer += chunk;
      let cut = findCut(buffer);
      while (cut > 0) {
        emit(buffer.slice(0, cut), controller);
        buffer = buffer.slice(cut);
        cut = findCut(buffer);
      }
    },
    flush(controller) {
      if (buffer.trim()) emit(buffer, controller);
      buffer = '';
    },
  });
}
