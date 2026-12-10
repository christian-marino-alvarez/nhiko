import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PIP_REQUIREMENTS_LABELS_BY_LANGUAGE,
  PIP_STYLES,
  SignalType,
} from '../src/constants.mts';
import { DocumentPip } from '../src/pages/index.mts';
import { pendingConfirmationSchema, updatePayloadSchema } from '../src/schema.mts';
import type { DocumentPipEventResult } from '../src/types.mts';

function emitSignal(bus: EventTarget, property: string, payload: unknown): void {
  bus.dispatchEvent(
    new CustomEvent(property, {
      detail: {
        property,
        source: 'test-harness',
        value: payload,
        timestamp: Date.now(),
      },
      bubbles: true,
    }),
  );
}

function listenSignal<T = unknown>(bus: EventTarget, type: string): T[] {
  const received: T[] = [];
  bus.addEventListener(type, (event) => {
    const detail = (event as CustomEvent<{ value?: unknown }>).detail;
    const value = detail?.value as { data?: T } | T | undefined;
    if (value && typeof value === 'object' && 'data' in value && value.data !== undefined) {
      received.push(value.data);
    } else if (value !== undefined) {
      received.push(value as T);
    }
  });
  return received;
}

interface MockButton {
  clickHandlers: Array<() => void>;
  addEventListener: (type: string, handler: () => void) => void;
  click: () => void;
}

interface MockBanner {
  hidden: boolean;
  innerHTML: string;
}

function createMockPipWindow(): {
  pipWindow: Window;
  bodyDataset: Record<string, string>;
  banner: MockBanner;
  approveBtn: MockButton;
  rejectBtn: MockButton;
} {
  const bodyDataset: Record<string, string> = { compact: 'true', confirming: 'false' };
  const makeButton = (): MockButton => {
    const btn: MockButton = {
      clickHandlers: [],
      addEventListener: (type, handler) => {
        if (type === 'click') {
          btn.clickHandlers.push(handler);
        }
      },
      click: () => {
        const handlers = [...btn.clickHandlers];
        btn.clickHandlers = [];
        for (const handler of handlers) {
          handler();
        }
      },
    };
    return btn;
  };
  const approveBtn = makeButton();
  const rejectBtn = makeButton();
  let bannerHtml = '';
  const banner: MockBanner = {
    hidden: true,
    get innerHTML() {
      return bannerHtml;
    },
    set innerHTML(value: string) {
      bannerHtml = value;
      approveBtn.clickHandlers = [];
      rejectBtn.clickHandlers = [];
    },
  };

  const pipWindow = {
    closed: false,
    document: {
      body: { dataset: bodyDataset },
      getElementById: (id: string) => {
        if (id === 'confirm-action-banner') {
          return banner;
        }
        if (id === 'confirm-approve-btn') {
          return approveBtn;
        }
        if (id === 'confirm-reject-btn') {
          return rejectBtn;
        }
        return null;
      },
    },
  } as unknown as Window;

  return { pipWindow, bodyDataset, banner, approveBtn, rejectBtn };
}

test('DocumentPip confirmation schema, 5-language labels, and compact PIP_STYLES match contract', () => {
  const valid = pendingConfirmationSchema.safeParse({
    taskId: 'task-1',
    confirmationId: 'confirm-1',
    title: 'Enviar mensaje',
    summary: 'Formulario de contacto en idealista.com',
    voiceCommand: 'sí confirmar enviar mensaje',
    expiresAt: Date.now() + 60_000,
  });
  assert.equal(valid.success, true);

  const missingVoice = updatePayloadSchema.safeParse({
    pendingConfirmation: {
      taskId: 'task-1',
      confirmationId: 'confirm-1',
      title: 'Enviar mensaje',
      summary: 'Detalle',
    },
  });
  assert.equal(missingVoice.success, false);

  for (const lang of ['es', 'en', 'de', 'fr', 'ja']) {
    const labels = PIP_REQUIREMENTS_LABELS_BY_LANGUAGE[lang];
    assert.ok(labels.confirmActionHeading.length > 0, `heading missing for ${lang}`);
    assert.ok(labels.confirmActionVoiceLabel.length > 0, `voice label missing for ${lang}`);
    assert.ok(labels.confirmActionApproveLabel.length > 0, `approve label missing for ${lang}`);
    assert.ok(labels.confirmActionRejectLabel.length > 0, `reject label missing for ${lang}`);
  }

  assert.equal(PIP_STYLES.includes('#confirm-action-title'), true);
  assert.equal(PIP_STYLES.includes('#confirm-action-summary'), true);
  assert.equal(PIP_STYLES.includes('#confirm-action-voice-hint'), true);
  assert.equal(
    PIP_STYLES.includes('body[data-compact="true"][data-confirming="true"] .compact-conversation-line'),
    true,
  );
  assert.equal(
    PIP_STYLES.includes('body[data-compact="true"][data-confirming="true"] .confirm-action-summary'),
    true,
  );
});

test('DocumentPip renders localized confirmation banner, hides duplicate summary, and toggles dataset.confirming', () => {
  const { pipWindow, bodyDataset, banner, approveBtn } = createMockPipWindow();
  const bus = new EventTarget();
  const pip = new DocumentPip();
  const events = listenSignal<DocumentPipEventResult>(bus, SignalType.EVENT);

  try {
    pip.innervate(bus);
    pip.updateDisposition({ activePipWindow: pipWindow, isOpen: true });

    emitSignal(bus, SignalType.UPDATE, {
      language: 'fr',
      pendingConfirmation: {
        taskId: 'task-42',
        confirmationId: 'conf-42',
        title: 'Supprimer les critères',
        summary: 'Supprimer tous les critères sauvegardés',
        voiceCommand: 'oui confirmer supprimer',
      },
    });

    assert.equal(bodyDataset.confirming, 'true');
    assert.equal(banner.hidden, false);
    assert.equal(banner.innerHTML.includes('id="confirm-action-title">Supprimer les critères</div>'), true);
    assert.equal(
      banner.innerHTML.includes('id="confirm-action-summary">Supprimer tous les critères sauvegardés</div>'),
      true,
    );
    assert.equal(banner.innerHTML.includes('Ou dites exactement :'), true);
    assert.equal(banner.innerHTML.includes('“oui confirmer supprimer”'), true);
    assert.equal(banner.innerHTML.includes('>Confirmer</button>'), true);
    assert.equal(banner.innerHTML.includes('>Annuler</button>'), true);

    emitSignal(bus, SignalType.UPDATE, {
      language: 'ja',
      pendingConfirmation: {
        taskId: 'task-43',
        confirmationId: 'conf-43',
        title: '条件を削除',
        summary: '条件を削除',
        voiceCommand: 'はい 確認',
      },
    });

    assert.equal(bodyDataset.confirming, 'true');
    assert.equal(banner.innerHTML.includes('id="confirm-action-summary" hidden>'), true);
    assert.equal(banner.innerHTML.includes('または正確に言ってください:'), true);
    assert.equal(banner.innerHTML.includes('“はい 確認”'), true);
    assert.equal(banner.innerHTML.includes('>確認</button>'), true);
    assert.equal(banner.innerHTML.includes('>キャンセル</button>'), true);

    approveBtn.click();

    assert.equal(bodyDataset.confirming, 'false');
    assert.equal(banner.hidden, true);
    assert.equal(events.length, 1);
    assert.equal(events[0]?.type, 'confirm-action');
    assert.equal(events[0]?.taskId, 'task-43');
    assert.equal(events[0]?.confirmationId, 'conf-43');
    assert.equal(events[0]?.approved, true);

    emitSignal(bus, SignalType.UPDATE, {
      pendingConfirmation: {
        taskId: 'task-44',
        confirmationId: 'conf-44',
        title: 'Borrar',
        summary: '',
        voiceCommand: 'confirmar borrar',
      },
    });
    assert.equal(bodyDataset.confirming, 'true');
    assert.equal(banner.innerHTML.includes('id="confirm-action-summary" hidden>'), true);

    emitSignal(bus, SignalType.UPDATE, {
      pendingConfirmation: null,
    });
    assert.equal(bodyDataset.confirming, 'false');
    assert.equal(banner.hidden, true);
  } finally {
    pip.denervate();
  }
});
