import assert from 'node:assert/strict';
import test from 'node:test';
import type { SpeechRecognitionSegmentEvent } from '@nhiko/capability-speech-recognition/types';
import { EchoCancelTransformer, type CleanSegmentEvent } from '../src/pipeline.mts';

interface EchoCancelHarness {
  readonly echoCancel: EchoCancelTransformer;
  readonly pushSegment: (
    segment: Extract<SpeechRecognitionSegmentEvent, { kind: 'segment' }>,
  ) => Promise<CleanSegmentEvent>;
}

function createHarness(): EchoCancelHarness {
  const echoCancel = new EchoCancelTransformer();
  const stream = new TransformStream<SpeechRecognitionSegmentEvent, CleanSegmentEvent>(echoCancel);
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();

  async function pushSegment(
    segment: Extract<SpeechRecognitionSegmentEvent, { kind: 'segment' }>,
  ): Promise<CleanSegmentEvent> {
    const readPromise = reader.read();
    await writer.write(segment);
    const readResult = await readPromise;
    assert.ok(readResult.value, 'Expected transformed CleanSegmentEvent');
    return readResult.value;
  }

  return { echoCancel, pushSegment };
}

test('garbled TTS echo with TTS words plus misheard words does not trigger bargeIn or stop speaking', async () => {
  const { echoCancel, pushSegment } = createHarness();
  echoCancel.recordSpokenPhrase('estoy buscando pisos disponibles en madrid');
  echoCancel.beginAssistantSpeech();

  const threeMisheardResult = await pushSegment({
    kind: 'segment',
    final: 'estoy buscando casas nuevas raras',
    interim: '',
    hasFinal: true,
    timestamp: 1000,
  });

  assert.equal(threeMisheardResult.kind, 'clean');
  assert.equal(threeMisheardResult.bargeIn, false);
  assert.equal(threeMisheardResult.final, '');
  assert.equal(threeMisheardResult.interim, '');
  assert.equal(echoCancel.isSpeaking(), true);

  const fourMisheardWithOverlapResult = await pushSegment({
    kind: 'segment',
    final: 'estoy buscando casas nuevas raras ahora',
    interim: '',
    hasFinal: true,
    timestamp: 1100,
  });

  assert.equal(fourMisheardWithOverlapResult.kind, 'clean');
  assert.equal(fourMisheardWithOverlapResult.bargeIn, false);
  assert.equal(fourMisheardWithOverlapResult.final, '');
  assert.equal(echoCancel.isSpeaking(), true);
});

test('independent speech of >= 4 words with zero TTS overlap triggers fallback bargeIn', async () => {
  const { echoCancel, pushSegment } = createHarness();
  echoCancel.recordSpokenPhrase('estoy buscando pisos disponibles en madrid');
  echoCancel.beginAssistantSpeech();

  const result = await pushSegment({
    kind: 'segment',
    final: 'cambia la busqueda hacia barcelona',
    interim: '',
    hasFinal: true,
    timestamp: 2000,
  });

  assert.equal(result.kind, 'clean');
  assert.equal(result.bargeIn, true);
  assert.equal(result.hasFinal, true);
  assert.equal(result.final, 'cambia la busqueda hacia barcelona');
  assert.equal(echoCancel.isSpeaking(), false);
});

test('post-TTS short user reply of 2-3 words is preserved and not dropped by isPostTtsResidualEcho', async () => {
  const { echoCancel, pushSegment } = createHarness();
  echoCancel.recordSpokenPhrase('perfecto quieres que busque pisos en madrid ahora mismo');
  echoCancel.beginAssistantSpeech();
  echoCancel.setAssistantSpeaking(false);

  const threeWordReply = await pushSegment({
    kind: 'segment',
    final: 'pisos en madrid',
    interim: '',
    hasFinal: true,
    timestamp: 3000,
  });

  assert.equal(threeWordReply.kind, 'clean');
  assert.equal(threeWordReply.hasFinal, true);
  assert.equal(threeWordReply.final, 'pisos en madrid');

  const twoWordReply = await pushSegment({
    kind: 'segment',
    final: 'ahora mismo',
    interim: '',
    hasFinal: true,
    timestamp: 3050,
  });

  assert.equal(twoWordReply.kind, 'clean');
  assert.equal(twoWordReply.hasFinal, true);
  assert.equal(twoWordReply.final, 'ahora mismo');
});
