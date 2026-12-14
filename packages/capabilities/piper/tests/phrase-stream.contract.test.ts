import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NUMERIC_VITS_SCALES,
  PROSODY_PAUSE_BEFORE_QUESTION_SEC,
  PROSODY_PAUSE_CLAUSE_SEC,
  PROSODY_PAUSE_SENTENCE_SEC,
  QUESTION_VITS_SCALES,
} from '../src/constants.mjs';
import {
  createPhraseTransformStream,
  resolveInterPhrasePauseSec,
  resolvePhraseVitsScales,
  sanitizeForSpeech,
} from '../src/phrase-stream.mjs';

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

test('comma-split continuation preserves lowercase leading letter on second chunk', async () => {
  const tokens = [
    'Te busco pisos luminosos en Madrid',
    ', ',
    'dos habitaciones y dos baños.',
  ];
  const { duringTransform, allPhrases } = await streamTokens(tokens, 'es');

  assert.equal(duringTransform.length >= 1, true);
  assert.equal(allPhrases.length, 2);
  assert.equal(allPhrases[0], 'Te busco pisos luminosos en Madrid,');
  assert.equal(allPhrases[1], 'dos habitaciones y dos baños.');
});

test('watchdog-split continuation preserves lowercase leading letter on second chunk', async () => {
  const tokens = [
    'Estoy ',
    'revisando ',
    'ahora ',
    'mismo ',
    'todos ',
    'los ',
    'pisos ',
    'luminosos ',
    'disponibles ',
    'con ',
    'terraza ',
    'amplia ',
    'en ',
    'el ',
    'barrio ',
    'de ',
    'Chamberí ',
    'que ',
    'encajan ',
    'contigo ',
    'hoy',
  ];
  const { duringTransform, allPhrases } = await streamTokens(tokens, 'es');

  assert.equal(duringTransform.length >= 1, true);
  assert.equal(allPhrases.length, 2);
  assert.equal(allPhrases[0].endsWith(','), true);
  assert.equal(/^\p{Ll}/u.test(allPhrases[1]), true);
});

test('sentence-end resets continuation state so subsequent lowercase sentence capitalizes', async () => {
  const tokens = [
    'Ya encontré varias opciones en Madrid. ',
    'quieres que abra la primera ahora mismo.',
  ];
  const { allPhrases } = await streamTokens(tokens, 'es');

  assert.equal(allPhrases.length, 2);
  assert.equal(allPhrases[0], 'Ya encontré varias opciones en Madrid.');
  assert.equal(allPhrases[1], 'Quieres que abra la primera ahora mismo.');
});

test('resolveInterPhrasePauseSec uses calibrated v3 clause, sentence, and before-question pauses', () => {
  assert.equal(PROSODY_PAUSE_CLAUSE_SEC, 0.1);
  assert.equal(PROSODY_PAUSE_SENTENCE_SEC, 0.26);
  assert.equal(PROSODY_PAUSE_BEFORE_QUESTION_SEC, 0.3);
  assert.equal(
    resolveInterPhrasePauseSec('Te busco pisos en Madrid,', 'dos habitaciones y dos baños.'),
    PROSODY_PAUSE_CLAUSE_SEC,
  );
  assert.equal(
    resolveInterPhrasePauseSec('Te busco pisos en Madrid.', 'Quiero verlos ahora.'),
    PROSODY_PAUSE_SENTENCE_SEC,
  );
  assert.equal(
    resolveInterPhrasePauseSec('Te busco pisos en Madrid.', '¿Qué zona prefieres?'),
    PROSODY_PAUSE_BEFORE_QUESTION_SEC,
  );
});

test('resolvePhraseVitsScales applies calibrated v3 lengthScales for questions, numeric phrases, and declarative text', () => {
  const baseScales: readonly [number, number, number] = [0.55, 1.11, 0.66];

  const questionScales = resolvePhraseVitsScales('¿Qué zona prefieres para buscar?', baseScales);
  assert.deepEqual(questionScales, QUESTION_VITS_SCALES);
  assert.deepEqual(questionScales, [0.56, 1.08, 0.70]);
  assert.equal(questionScales[1], 1.08);

  const numericScales = resolvePhraseVitsScales(
    'El alquiler es de 1.250 euros al mes con 85 metros cuadrados.',
    baseScales,
  );
  assert.deepEqual(numericScales, NUMERIC_VITS_SCALES);
  assert.deepEqual(numericScales, [0.52, 1.15, 0.60]);
  assert.equal(numericScales[1], 1.15);

  const declarativeScales = resolvePhraseVitsScales(
    'Estoy revisando opciones luminosas con terraza en el centro.',
    baseScales,
  );
  assert.deepEqual(declarativeScales, baseScales);
});

test('sanitizeForSpeech strips orphan opening ¡ without ! while preserving balanced ¡...!', () => {
  assert.equal(
    sanitizeForSpeech('¡Perfecto, ya tenemos acceso al micrófono.', 'es'),
    'Perfecto, ya tenemos acceso al micrófono.',
  );
  assert.equal(
    sanitizeForSpeech('¡Hola, qué tal?', 'es'),
    'Hola, ¿qué tal?',
  );
  assert.equal(
    sanitizeForSpeech('¡Qué tal?', 'es'),
    '¿Qué tal?',
  );
  assert.equal(
    sanitizeForSpeech('¡Hola! Ya tengo todo listo.', 'es', true),
    '¡Hola! Ya tengo todo listo.',
  );
  assert.equal(
    sanitizeForSpeech('¡Qué alegría verte por aquí! Ya tengo todo listo.', 'es'),
    '¡Qué alegría verte por aquí! Ya tengo todo listo.',
  );
});
