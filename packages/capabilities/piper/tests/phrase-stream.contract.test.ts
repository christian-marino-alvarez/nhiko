import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_VITS_LENGTH_SCALE,
  DEFAULT_VITS_NOISE_SCALE,
  DEFAULT_VITS_NOISE_W,
  NEURAL_VOICE_BY_SUBTAG,
  PROSODY_LONG_CLAUSE_MIN_CHARS,
  PROSODY_PAUSE_BEFORE_QUESTION_SEC,
  PROSODY_PAUSE_LONG_CLAUSE_SEC,
  PROSODY_PAUSE_SENTENCE_SEC,
  PROSODY_PAUSE_SHORT_CLAUSE_SEC,
} from '../src/constants.mjs';
import {
  createPhraseTransformStream,
  FIRST_PHRASE_CLAUSE_MIN_CHARS,
  FIRST_PHRASE_MAX_CHARS,
  resolveInterPhrasePauseSec,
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

test('unpunctuated >170-char declarative sentence emits first phrase during transform before flush with continuative comma', async () => {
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
    'mes ',
    'con ',
    'ascensor, ',
    'garaje ',
    'y ',
    'mucha ',
    'luz ',
    'natural',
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
  assert.equal(allPhrases.join(' ').includes('natural'), true);
});

test('110-char declarative regression sentence emits as 1 unbroken phrase without mid-sentence watchdog split', async () => {
  const tokens = [
    'Entendido, ',
    'vamos ',
    'a ',
    'buscar ',
    'esos ',
    'pisos ',
    'de ',
    'tres ',
    'habitaciones ',
    'con ',
    'garaje ',
    'y ',
    'terraza ',
    'sin ',
    'pasar ',
    'por ',
    'la ',
    'zona ',
    'de ',
    'Azeta.',
  ];
  const { allPhrases } = await streamTokens(tokens, 'es');

  assert.equal(allPhrases.length, 1);
  assert.equal(
    allPhrases[0],
    'Entendido, vamos a buscar esos pisos de tres habitaciones con garaje y terraza sin pasar por la zona de Azeta.',
  );
});

test('clause with a comma at >= 90 chars emits immediately while short < 90-char comma clauses do not split prematurely', async () => {
  assert.equal(FIRST_PHRASE_CLAUSE_MIN_CHARS, 90);
  assert.equal(FIRST_PHRASE_MAX_CHARS, 170);

  const shortSentence = await streamTokens(
    ['Hola, ', 'estoy buscando opciones ahora', ', ', 'dime qué zona prefieres para empezar.'],
    'es',
  );
  assert.equal(shortSentence.allPhrases.length, 1);
  assert.equal(
    shortSentence.allPhrases[0],
    'Hola, estoy buscando opciones ahora, dime qué zona prefieres para empezar.',
  );

  const longClauseTokens = [
    'Estoy ',
    'revisando ',
    'ahora ',
    'mismo ',
    'varios ',
    'pisos ',
    'luminosos ',
    'con ',
    'terraza ',
    'amplia ',
    'en ',
    'el ',
    'centro ',
    'de ',
    'Madrid',
    ', ',
    'dime ',
    'qué ',
    'zona ',
    'prefieres ',
    'para ',
    'empezar.',
  ];
  const longClause = await streamTokens(longClauseTokens, 'es');
  assert.equal(longClause.duringTransform.length >= 1, true);
  assert.equal(
    longClause.duringTransform[0],
    'Estoy revisando ahora mismo varios pisos luminosos con terraza amplia en el centro de Madrid,',
  );
  assert.equal(longClause.allPhrases.length, 2);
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
    'Te busco pisos luminosos con terraza amplia y buena orientación en el centro histórico de Madrid',
    ', ',
    'dos habitaciones y dos baños.',
  ];
  const { duringTransform, allPhrases } = await streamTokens(tokens, 'es');

  assert.equal(duringTransform.length >= 1, true);
  assert.equal(allPhrases.length, 2);
  assert.equal(
    allPhrases[0],
    'Te busco pisos luminosos con terraza amplia y buena orientación en el centro histórico de Madrid,',
  );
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
    'para ',
    'entrar ',
    'a ',
    'vivir ',
    'esta ',
    'misma ',
    'semana ',
    'sin ',
    'ningún ',
    'problema',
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

test('resolveInterPhrasePauseSec scales clause pauses by length while preserving sentence and question pauses', () => {
  assert.equal(PROSODY_PAUSE_SHORT_CLAUSE_SEC, 0.08);
  assert.equal(PROSODY_PAUSE_LONG_CLAUSE_SEC, 0.13);
  assert.equal(PROSODY_LONG_CLAUSE_MIN_CHARS, 75);
  assert.equal(PROSODY_PAUSE_SENTENCE_SEC, 0.26);
  assert.equal(PROSODY_PAUSE_BEFORE_QUESTION_SEC, 0.3);
  assert.equal(
    resolveInterPhrasePauseSec('Te busco pisos en Madrid,', 'dos habitaciones y dos baños.'),
    PROSODY_PAUSE_SHORT_CLAUSE_SEC,
  );
  assert.equal(
    resolveInterPhrasePauseSec(
      'Estoy revisando pisos luminosos con terraza amplia y buena orientación en el centro,',
      'todos con ascensor y garaje.',
    ),
    PROSODY_PAUSE_LONG_CLAUSE_SEC,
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

test('Google Colab Cell 16 VITS scales [0.52, 1.03, 0.62] are preserved without v2 allophone filter or short-scale overrides', () => {
  assert.equal(DEFAULT_VITS_NOISE_SCALE, 0.52);
  assert.equal(DEFAULT_VITS_LENGTH_SCALE, 1.03);
  assert.equal(DEFAULT_VITS_NOISE_W, 0.62);

  const esVoice = NEURAL_VOICE_BY_SUBTAG.es;
  assert.equal(esVoice.noiseScale, 0.52);
  assert.equal(esVoice.lengthScale, 1.03);
  assert.equal(esVoice.noiseW, 0.62);
  assert.equal('applyAllophoneMap' in esVoice, false);
  assert.equal('shortPhonemeThreshold' in esVoice, false);
  assert.equal('shortNoiseScale' in esVoice, false);
  assert.equal('shortLengthScale' in esVoice, false);
  assert.equal('shortNoiseW' in esVoice, false);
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

test('sanitizeForSpeech smooths leading vocative double-comma isolation around proper nouns', () => {
  assert.equal(
    sanitizeForSpeech('Hola, Carlos, ¿qué tal?', 'es'),
    'Hola Carlos, ¿qué tal?',
  );
  assert.equal(
    sanitizeForSpeech('Gracias, María, te busco pisos en Madrid.', 'es'),
    'Gracias María, te busco pisos en Madrid.',
  );
  assert.equal(
    sanitizeForSpeech('Hola, te busco pisos en Madrid.', 'es'),
    'Hola, te busco pisos en Madrid.',
  );
});

test('sanitizeForSpeech normalizes standalone ALL-CAPS words (>= 4 chars) to Title Case after unitRules', () => {
  assert.equal(
    sanitizeForSpeech('En IDEALISTA, FOTOCASA y AEDAS hay pisos del MIVAU.', 'es'),
    'En Idealista, Fotocasa y Aedas hay pisos del Ministerio de Vivienda.',
  );
  assert.equal(
    sanitizeForSpeech('El precio son 1200 EUR en ESPAÑA.', 'es'),
    'El precio son 1200 EUR en España.',
  );
});

test('bridgeLeadingMicroSentences skips bridging when next sentence starts with an isolated proper noun and comma', () => {
  assert.equal(
    sanitizeForSpeech('Hola. Carlos, ya tengo varias opciones listas.', 'es'),
    'Hola. Carlos, ya tengo varias opciones listas.',
  );
  assert.equal(
    sanitizeForSpeech('De acuerdo perfectamente. Ya tengo varias opciones listas.', 'es'),
    'De acuerdo perfectamente. Ya tengo varias opciones listas.',
  );
});

test('flush strips dangling trailing commas, colons, and dashes without emitting empty or punctuation-only chunks', async () => {
  const dangling = await streamTokens(['Te busco pisos en Madrid, , — '], 'es');
  assert.deepEqual(dangling.allPhrases, ['Te busco pisos en Madrid.']);

  const punctuationOnly = await streamTokens([', ; — '], 'es');
  assert.deepEqual(punctuationOnly.allPhrases, []);
});
