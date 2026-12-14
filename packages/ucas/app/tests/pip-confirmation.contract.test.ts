import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as CommunicationSignalType } from '@nhiko/capability-communication/pages';
import { SignalType as DocumentPipSignalType } from '@nhiko/capability-document-pip/constants';
import { ExploreUca } from '@nhiko/uca-explore/pages';
import { exploreUpdatePayloadSchema } from '@nhiko/uca-explore/schema';
import { SignalType as ExploreSignalType } from '@nhiko/uca-explore/types';
import { PageAppUca } from '../src/pages/index.mjs';
import { pageBodySchema } from '../src/schema.mjs';
import type { PageBody } from '../src/types.mjs';

function createMockChrome(): void {
  const g = globalThis as unknown as { chrome?: unknown };
  if (!g.chrome) {
    g.chrome = {
      storage: {
        local: {
          get: async () => ({}),
          set: async () => {},
          onChanged: { addListener: () => {}, removeListener: () => {} },
        },
        session: {
          get: async () => ({}),
          set: async () => {},
          onChanged: { addListener: () => {}, removeListener: () => {} },
        },
        onChanged: { addListener: () => {}, removeListener: () => {} },
      },
      runtime: {
        sendMessage: async () => undefined,
        onMessage: { addListener: () => {}, removeListener: () => {} },
      },
    };
  }
}

function emitBusSignal(
  bus: EventTarget,
  property: string,
  value: unknown,
  source = 'test-source',
): void {
  bus.dispatchEvent(
    new CustomEvent(property, {
      detail: { source, property, value, timestamp: Date.now() },
      bubbles: true,
    }),
  );
}

function listenBusSignal<T = unknown>(
  bus: EventTarget,
  property: string,
  handler: (value: T) => void,
): void {
  bus.addEventListener(property, (event) => {
    const detail = (event as CustomEvent<{ value?: T }>).detail;
    if (detail && 'value' in detail) {
      handler(detail.value as T);
    }
  });
}

test('ExploreUca schema and handleUpdate forward full pendingConfirmation fields and null clear intact to document-pip.update', () => {
  const activeConfirmation = {
    taskId: 'task_1',
    confirmationId: 'conf_1',
    title: 'Eliminar piso guardado',
    summary: 'Se eliminará el piso de Chamberí.',
    summaries: ['Eliminar piso de Chamberí'],
    category: 'filters' as const,
    origin: 'https://www.idealista.com',
    rememberable: true,
    rememberVoiceCommand: 'Confirmo eliminar y recordar en este sitio',
    voiceCommand: 'Confirmo eliminar piso',
    expiresAt: 1_900_000_000_000,
  };

  assert.equal(
    exploreUpdatePayloadSchema.safeParse({ pendingConfirmation: activeConfirmation }).success,
    true,
  );
  assert.equal(exploreUpdatePayloadSchema.safeParse({ pendingConfirmation: null }).success, true);
  assert.equal(
    exploreUpdatePayloadSchema.safeParse({
      pendingConfirmation: { taskId: 't', confirmationId: 'c', summary: 'missing title & cmd' },
    }).success,
    false,
  );

  const bus = new EventTarget();
  const explore = new ExploreUca();
  const pipUpdates: Array<Record<string, unknown>> = [];
  const exploreEvents: Array<Record<string, unknown>> = [];
  listenBusSignal<Record<string, unknown>>(bus, DocumentPipSignalType.UPDATE, (val) => {
    pipUpdates.push(val);
  });
  listenBusSignal<Record<string, unknown>>(bus, ExploreSignalType.EVENT, (val) => {
    exploreEvents.push(val);
  });

  explore.innervate(bus);
  (explore as unknown as { updateDisposition: (p: Record<string, unknown>) => void }).updateDisposition({
    isPipActive: true,
    language: 'es',
  });

  emitBusSignal(bus, ExploreSignalType.UPDATE, {
    pendingConfirmation: activeConfirmation,
    language: 'es',
  });
  assert.equal(pipUpdates.length, 1);
  assert.deepEqual(pipUpdates[0]?.pendingConfirmation, activeConfirmation);

  emitBusSignal(
    bus,
    DocumentPipSignalType.EVENT,
    {
      type: 'confirm-action',
      taskId: 'task_1',
      confirmationId: 'conf_1',
      approved: true,
      rememberForSite: true,
      timestamp: 123,
    },
    'explore:document-pip',
  );
  assert.equal(exploreEvents.length, 1);
  assert.equal(exploreEvents[0]?.rememberForSite, true);

  emitBusSignal(bus, ExploreSignalType.UPDATE, {
    pendingConfirmation: null,
  });
  assert.equal(pipUpdates.length, 2);
  assert.equal(pipUpdates[1]?.pendingConfirmation, null);

  explore.denervate();
});

test('PageAppUca forwards brain.confirmation-required with title/voiceCommand/expiresAt, clears on cleared=true, and publishes source=pip on confirm-action', () => {
  createMockChrome();
  const parsedBody = pageBodySchema.safeParse({
    pendingConfirmationResponse: {
      taskId: 'task_2',
      confirmationId: 'conf_2',
      approved: true,
      rememberForSite: true,
      source: 'pip',
      timestamp: 100,
    },
  });
  assert.equal(parsedBody.success, true);

  const app = new PageAppUca();
  let state: PageBody = {
    language: 'es',
    step: 'explore',
    isExploring: true,
    isPipOpen: true,
  };
  const pulsed: Array<{ signal: string; value: unknown }> = [];
  Object.defineProperty(app, 'body', {
    get: () => state,
    configurable: true,
  });
  (app as unknown as { updateDisposition: (patch: Partial<PageBody>) => void }).updateDisposition = (
    patch,
  ) => {
    state = { ...state, ...patch };
  };
  (app as unknown as { pulse: (signal: string, value: unknown) => void }).pulse = (
    signal,
    value,
  ) => {
    pulsed.push({ signal, value });
  };

  // Incomplete payload without title/voiceCommand is ignored
  (
    app as unknown as {
      handleBrainConfirmationRequired: (sig: { value: unknown }) => void;
    }
  ).handleBrainConfirmationRequired({
    value: {
      event: 'brain.confirmation-required',
      value: { taskId: 'task_2', confirmationId: 'conf_2', summary: 'old shape' },
    },
  });
  assert.equal(state.pendingExploreUpdate, undefined);

  // Full payload with empty summary and expiresAt is forwarded intact
  const expiresAt = Date.now() + 30_000;
  (
    app as unknown as {
      handleBrainConfirmationRequired: (sig: { value: unknown }) => void;
    }
  ).handleBrainConfirmationRequired({
    value: {
      event: 'brain.confirmation-required',
      value: {
        taskId: 'task_2',
        confirmationId: 'conf_2',
        title: 'Enviar formulario',
        summary: '',
        summaries: ['Aplicar filtros de precio'],
        category: 'filters',
        origin: 'https://www.idealista.com',
        rememberable: true,
        rememberVoiceCommand: 'Confirmo y recordar en este sitio',
        voiceCommand: 'Confirmo enviar formulario',
        expiresAt,
      },
    },
  });
  assert.deepEqual(state.pendingExploreUpdate, {
    pendingConfirmation: {
      taskId: 'task_2',
      confirmationId: 'conf_2',
      title: 'Enviar formulario',
      summary: '',
      summaries: ['Aplicar filtros de precio'],
      category: 'filters',
      origin: 'https://www.idealista.com',
      rememberable: true,
      rememberVoiceCommand: 'Confirmo y recordar en este sitio',
      voiceCommand: 'Confirmo enviar formulario',
      expiresAt,
    },
    language: 'es',
  });

  // Cleared=true dispatches pendingExploreUpdate { pendingConfirmation: null }
  (
    app as unknown as {
      handleBrainConfirmationRequired: (sig: { value: unknown }) => void;
    }
  ).handleBrainConfirmationRequired({
    value: {
      event: 'brain.confirmation-required',
      value: { cleared: true, taskId: 'task_2', confirmationId: 'conf_2' },
    },
  });
  assert.deepEqual(state.pendingExploreUpdate, { pendingConfirmation: null });

  // Explore confirm-action sets source: 'pip' + rememberForSite + clears pendingConfirmation: null
  (app as unknown as { handleExploreEvent: (sig: { value: unknown }) => void }).handleExploreEvent({
    value: {
      type: 'confirm-action',
      taskId: 'task_2',
      confirmationId: 'conf_2',
      approved: true,
      rememberForSite: true,
    },
  });
  assert.equal(state.pendingConfirmationResponse?.taskId, 'task_2');
  assert.equal(state.pendingConfirmationResponse?.confirmationId, 'conf_2');
  assert.equal(state.pendingConfirmationResponse?.approved, true);
  assert.equal(state.pendingConfirmationResponse?.rememberForSite, true);
  assert.equal(state.pendingConfirmationResponse?.source, 'pip');
  assert.deepEqual(state.pendingExploreUpdate, { pendingConfirmation: null });

  // Verify decorator publishes exact brain.confirmation-response envelope with source: 'pip' and rememberForSite
  (
    app as unknown as {
      onPendingConfirmationResponse: (p: NonNullable<PageBody['pendingConfirmationResponse']>) => void;
    }
  ).onPendingConfirmationResponse(state.pendingConfirmationResponse!);
  assert.equal(pulsed.length, 1);
  assert.equal(pulsed[0]?.signal, CommunicationSignalType.SET);
  const commPayload = pulsed[0]?.value as {
    event: string;
    value: {
      taskId: string;
      confirmationId: string;
      approved: boolean;
      rememberForSite?: boolean;
      source: string;
    };
  };
  assert.equal(commPayload.event, 'brain.confirmation-response');
  assert.equal(commPayload.value.source, 'pip');
  assert.equal(commPayload.value.approved, true);
  assert.equal(commPayload.value.rememberForSite, true);
});
