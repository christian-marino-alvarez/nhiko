import assert from 'node:assert/strict';
import test from 'node:test';
import { createPhraseTransformStream } from '../src/phrase-stream.mjs';

async function streamTokens(
  tokens: readonly string[],
  lang = 'es',
): Promise<{
  duringTransform: string[];
  allPhrases: string[];
}> {
  const duringTransform: string[] = [];
  const allPhrases: string[] = [];
  let closed = false;

  const transform = createPhraseTransformStream(lang);
  const sink = new WritableStream<string>({
    write(phrase) {
      allPhrases.push(phrase);
      if (!closed) {
        duringTransform.push(phrase);
      }
    },
  });

  const pipePromise = transform.readable.pipeTo(sink);
  const writer = transform.writable.getWriter();

  for (const token of tokens) {
    await writer.write(token);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }

  closed = true;
  await writer.close();
  await pipePromise;

  return { duringTransform, allPhrases };
}

test('unpunctuated >110-char declarative sentence emits first phrase during transform before flush with continuative comma', async () => {
  const tokens = [
    'Te ',
    'ayudo ',
    'a ',
    'buscar ',
    'pisos ',
    'luminosos ',
    'de ',
    'tres ',
    'habitaciones ',
    'con ',
    'terraza ',
    'en ',
    'el ',
    'centro ',
    'histórico ',
    'de ',
    'Madrid ',
    'para ',
    'entrar ',
    'a ',
    'vivir ',
    'este ',
    'mismo ',
    'mes',
  ];
  const { duringTransform, allPhrases } = await streamTokens(tokens, 'es');

  assert.equal(duringTransform.length >= 1, true);
  assert.equal(duringTransform[0].endsWith(','), true);
  assert.equal(/\bde,$/.test(duringTransform[0]), false);
  assert.equal(/\ba,$/.test(duringTransform[0]), false);
  assert.equal(/\bel,$/.test(duringTransform[0]), false);
  assert.equal(/\ben,$/.test(duringTransform[0]), false);
  assert.equal(allPhrases.length, 2);
  assert.equal(allPhrases.join(' ').includes('Madrid'), true);
  assert.equal(allPhrases.join(' ').includes('mes'), true);
});

test('clause with a comma at >= 28 chars emits immediately while short < 28-char comma clauses do not split prematurely', async () => {
  const tokens = [
    'Hola, ',
    'estoy buscando ahora mismo',
    ', ',
    'dime qué zona prefieres para empezar.',
  ];
  const { duringTransform, allPhrases } = await streamTokens(tokens, 'es');

  assert.equal(duringTransform.length >= 1, true);
  assert.equal(duringTransform[0], 'Hola, estoy buscando ahora mismo,');
  assert.equal(allPhrases.length, 2);
});

test('unclosed question is not split mid-question while ¿ is unclosed', async () => {
  const tokens = [
    '¿Quieres ',
    'que ',
    'busque ',
    'pisos ',
    'luminosos ',
    'de ',
    'tres ',
    'habitaciones ',
    'con ',
    'terraza ',
    'en ',
    'el ',
    'centro ',
    'de ',
    'Madrid ',
    'para ',
    'entrar ',
    'a ',
    'vivir ',
    'este ',
    'mes',
    '?',
  ];
  const { duringTransform, allPhrases } = await streamTokens(tokens, 'es');

  assert.equal(duringTransform.length, 1);
  assert.equal(duringTransform[0].startsWith('¿'), true);
  assert.equal(duringTransform[0].endsWith('?'), true);
  assert.equal(allPhrases.length, 1);
});

test('short micro-opener bridges cleanly when followed by another sentence', async () => {
  const tokens = ['Hola. ', 'Ya tengo varias opciones listas para ti.'];
  const { allPhrases } = await streamTokens(tokens, 'es');

  assert.equal(allPhrases.length, 1);
  assert.equal(allPhrases[0], 'Hola, Ya tengo varias opciones listas para ti.');
});
