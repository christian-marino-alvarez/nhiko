import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBrainPlanPrompt,
  hasValidBrainActionHash,
  mapBrainActionToTaskStep,
  parseBrainAnalysisResponse,
} from '../src/helpers.mjs';
import { brainTurnPayloadSchema } from '../src/schema.mjs';
import { fillAtPayloadSchema } from '../../../capabilities/interaction-page/src/schema.mjs';
import { userDataDeleteInputSchema } from '../../user-data/src/schema.mjs';

test('hasValidBrainActionHash validates non-empty token and future expiry', () => {
  const now = 1_700_000_000_000;
  assert.equal(hasValidBrainActionHash('ah_turn1_abc', now + 30_000, now), true);
  assert.equal(hasValidBrainActionHash('ah_turn1_abc', now, now), false);
  assert.equal(hasValidBrainActionHash('ah_turn1_abc', now - 1, now), false);
  assert.equal(hasValidBrainActionHash('', now + 30_000, now), false);
  assert.equal(hasValidBrainActionHash(null, now + 30_000, now), false);
  assert.equal(hasValidBrainActionHash('ah_turn1_abc', null, now), false);
  assert.equal(hasValidBrainActionHash('ah_turn1_abc', Number.NaN, now), false);
});

test('buildBrainPlanPrompt never leaks actionHash or actionHashExpiresAt to LLM prompt', () => {
  const secretHash = 'ah_super_secret_nonce_99999';
  const parsedTurn = brainTurnPayloadSchema.parse({
    turnId: 'turn-1',
    language: 'es',
    userMessage: 'Busca pisos en Madrid',
    assistantSpeech: 'Voy a buscar pisos en Madrid.',
    actionHash: secretHash,
    actionHashExpiresAt: Date.now() + 45_000,
    timestamp: Date.now(),
  });
  const prompt = buildBrainPlanPrompt({ turn: parsedTurn });
  assert.equal(prompt.includes(secretHash), false);
  assert.equal(prompt.includes('actionHash'), false);
  assert.equal(prompt.includes('Busca pisos en Madrid'), true);
});

test('mapBrainActionToTaskStep flags delete_user_data and submit forms as requiresConfirmation', () => {
  const deleteStep = mapBrainActionToTaskStep(
    { tool: 'delete_user_data', args: { collection: 'requirements' } },
    0,
    'task-1',
  );
  assert.equal(deleteStep.requiresConfirmation, true);
  assert.ok(deleteStep.confirmationSummary?.includes('delete_user_data'));

  const submitFillStep = mapBrainActionToTaskStep(
    { tool: 'page.fill_at', args: { x: 400, y: 200, value: 'Madrid', submit: true } },
    0,
    'task-1',
  );
  assert.equal(submitFillStep.requiresConfirmation, true);

  const nonSubmitFillStep = mapBrainActionToTaskStep(
    { tool: 'page.fill_at', args: { x: 400, y: 200, value: 'Madrid', submit: false } },
    0,
    'task-1',
  );
  assert.equal(nonSubmitFillStep.requiresConfirmation, undefined);

  const searchStep = mapBrainActionToTaskStep(
    { tool: 'search', args: { query: 'pisos madrid' } },
    0,
    'task-1',
  );
  assert.equal(searchStep.requiresConfirmation, undefined);
});

test('executor schemas enforce closed collection allowlist and confirmed default false', () => {
  const validDelete = userDataDeleteInputSchema.parse({ collection: 'requirements' });
  assert.equal(validDelete.confirmed, false);

  const invalidCollection = userDataDeleteInputSchema.safeParse({
    collection: 'arbitrary_secret_key',
    confirmed: true,
  });
  assert.equal(invalidCollection.success, false);

  const parsedFill = fillAtPayloadSchema.parse({ x: 350, y: 220, value: 'Ana', submit: true });
  assert.equal(parsedFill.confirmed, false);
});

test('parseBrainAnalysisResponse extracts normalized visual elements and buildBrainPlanPrompt injects them', () => {
  const raw = JSON.stringify({
    spoken: 'Veo varios pisos en Madrid.',
    facts: 'Listado con 3 pisos y botón de filtros.',
    elements: [
      { label: 'Filtros', kind: 'button', x: 820, y: 140 },
      { label: 'Invalid out of range', kind: 'button', x: 1500, y: 100 },
    ],
  });
  const parsed = parseBrainAnalysisResponse(raw);
  assert.equal(parsed.spoken, 'Veo varios pisos en Madrid.');
  assert.equal(parsed.elements.length, 1);
  assert.deepEqual(parsed.elements[0], { label: 'Filtros', kind: 'button', x: 820, y: 140 });

  const turn = brainTurnPayloadSchema.parse({
    turnId: 'turn-2',
    userMessage: 'Abre los filtros',
    timestamp: Date.now(),
  });
  const prompt = buildBrainPlanPrompt({ turn, visualElements: parsed.elements });
  assert.equal(prompt.includes('visualElements'), true);
  assert.equal(prompt.includes('Filtros'), true);
});
