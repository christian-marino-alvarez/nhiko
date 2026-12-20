import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as CommunicationSignalType } from '@nhiko/capability-communication/engine';
import {
  INTERACTION_PAGE_RUNTIME_INSPECT_VIEWPORT_CHANNEL,
  INTERACTION_PAGE_SENSITIVE_AUTOCOMPLETE_TOKENS,
  INTERACTION_PAGE_SENSITIVE_INPUT_TYPES,
  INTERACTION_PAGE_STORAGE_EVENTS,
  INTERACTION_PAGE_TOOL_NAMES,
  SignalType,
} from '../src/constants.mts';
import { EngineInteractionPage } from '../src/engine/index.mts';
import { fillAtPayloadSchema, viewportInspectedResultSchema } from '../src/schema.mts';
import {
  buildPageControls,
  inspectLiveViewportSnapshot,
  isSensitiveFormField,
  registerRuntimeInspectViewportListener,
} from '../src/shards/index.mts';
import type { ViewportInspectedResult } from '../src/types.mts';

interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

function makeRect(left: number, top: number, width: number, height: number): RectBox {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  };
}

class MockInspectElement {
  public tagName: string;
  public rect: RectBox;
  public style = { display: 'block', visibility: 'visible', opacity: '1', position: 'static' };
  public textContent: string;
  public innerText: string;
  public value: string;
  public disabled = false;
  public checked = false;
  public selected = false;
  public children: MockInspectElement[] = [];
  public parentElement: MockInspectElement | null = null;
  public shadowRoot: null = null;
  private attrs = new Map<string, string>();

  public constructor(
    tagName: string,
    options?: {
      attrs?: Record<string, string>;
      rect?: RectBox;
      text?: string;
      value?: string;
    },
  ) {
    this.tagName = tagName.toUpperCase();
    this.rect = options?.rect ?? makeRect(20, 20, 180, 36);
    this.textContent = options?.text ?? '';
    this.innerText = options?.text ?? '';
    this.value = options?.value ?? '';
    if (options?.attrs) {
      for (const [k, v] of Object.entries(options.attrs)) {
        this.attrs.set(k, v);
      }
    }
  }

  public append(...nodes: MockInspectElement[]): void {
    for (const node of nodes) {
      node.parentElement = this;
      this.children.push(node);
    }
  }

  public getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }

  public setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }

  public hasAttribute(name: string): boolean {
    return this.attrs.has(name);
  }

  public getBoundingClientRect(): RectBox {
    return this.rect;
  }

  public matches(selector: string): boolean {
    const parts = selector
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.some((part) => {
      if (part === 'a[href]') {
        return this.tagName === 'A' && this.hasAttribute('href');
      }
      if (part.startsWith('[') && part.endsWith(']')) {
        const inner = part.slice(1, -1);
        const eqIdx = inner.indexOf('=');
        if (eqIdx === -1) {
          return this.hasAttribute(inner);
        }
        const attr = inner.slice(0, eqIdx).trim();
        const val = inner.slice(eqIdx + 1).trim().replace(/^"|"$/g, '');
        return this.getAttribute(attr) === val;
      }
      return this.tagName.toLowerCase() === part.toLowerCase();
    });
  }

  public closest(selector: string): MockInspectElement | null {
    let cursor: MockInspectElement | null = this.parentElement;
    while (cursor) {
      if (cursor.matches(selector)) {
        return cursor;
      }
      cursor = cursor.parentElement;
    }
    return null;
  }

  public querySelector(selector: string): MockInspectElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  public querySelectorAll(selector: string): MockInspectElement[] {
    const out: MockInspectElement[] = [];
    const walk = (nodes: MockInspectElement[]): void => {
      for (const node of nodes) {
        if (selector === '*' || node.matches(selector)) {
          out.push(node);
        }
        walk(node.children);
      }
    };
    walk(this.children);
    return out;
  }
}

function setupShardDomEnv(options?: {
  href?: string;
  title?: string;
  elements?: MockInspectElement[];
}): {
  registeredListeners: Array<
    (message: unknown, sender: unknown, sendResponse: (res?: unknown) => void) => boolean
  >;
  cleanup: () => void;
} {
  const g = globalThis as Record<string, unknown>;
  const savedKeys = [
    'window',
    'document',
    'chrome',
    'Element',
    'HTMLElement',
    'Node',
    'Range',
  ] as const;
  const saved = new Map<string, unknown>(savedKeys.map((k) => [k, g[k]]));

  const html = new MockInspectElement('html');
  const body = new MockInspectElement('body');
  html.append(body);
  for (const el of options?.elements ?? []) {
    body.append(el);
  }

  const registeredListeners: Array<
    (message: unknown, sender: unknown, sendResponse: (res?: unknown) => void) => boolean
  > = [];

  g.Element = MockInspectElement;
  g.HTMLElement = MockInspectElement;
  g.Node = MockInspectElement;
  g.Range = class {};
  g.window = {
    innerWidth: 1280,
    innerHeight: 800,
    scrollX: 0,
    scrollY: 0,
    location: {
      protocol: 'https:',
      href: options?.href ?? 'https://portal.example/contact',
    },
    getComputedStyle: (el: MockInspectElement) => el.style,
  };
  g.document = {
    title: options?.title ?? 'Contact Form',
    documentElement: html,
    body,
    querySelectorAll: (selector: string) => html.querySelectorAll(selector),
    createTreeWalker: () => ({ nextNode: () => null }),
    createRange: () => ({ selectNodeContents: () => {}, getBoundingClientRect: () => makeRect(0, 0, 0, 0) }),
  };
  g.chrome = {
    runtime: {
      id: 'test-ext',
      onMessage: {
        addListener: (
          fn: (message: unknown, sender: unknown, sendResponse: (res?: unknown) => void) => boolean,
        ) => {
          registeredListeners.push(fn);
        },
        removeListener: () => {},
      },
    },
  };

  return {
    registeredListeners,
    cleanup: () => {
      for (const key of savedKeys) {
        const prev = saved.get(key);
        if (prev === undefined) {
          delete g[key];
        } else {
          g[key] = prev;
        }
      }
    },
  };
}

test('isSensitiveFormField flags HTML5 email, tel, password, and autocomplete tokens in pageControls without masking email/tel labels', () => {
  const emailInput = new MockInspectElement('input', {
    attrs: { type: 'email', 'aria-label': 'Email address' },
    value: 'user@example.com',
    rect: makeRect(20, 40, 220, 32),
  });
  const telInput = new MockInspectElement('input', {
    attrs: { type: 'tel', 'aria-label': 'Phone number' },
    value: '+34600000000',
    rect: makeRect(20, 84, 220, 32),
  });
  const passwordInput = new MockInspectElement('input', {
    attrs: { type: 'password', 'aria-label': 'Secret password' },
    value: 'hunter2',
    rect: makeRect(20, 128, 220, 32),
  });
  const streetInput = new MockInspectElement('input', {
    attrs: { type: 'text', autocomplete: 'shipping street-address', 'aria-label': 'Street' },
    rect: makeRect(20, 172, 220, 32),
  });
  const ccInput = new MockInspectElement('input', {
    attrs: { type: 'text', autocomplete: 'cc-number', 'aria-label': 'Card number' },
    value: '4111111111111111',
    rect: makeRect(20, 216, 220, 32),
  });
  const cityInput = new MockInspectElement('input', {
    attrs: { type: 'text', 'aria-label': 'City filter' },
    value: 'Madrid',
    rect: makeRect(20, 260, 220, 32),
  });

  const env = setupShardDomEnv({
    elements: [emailInput, telInput, passwordInput, streetInput, ccInput, cityInput],
  });
  try {
    assert.deepEqual(INTERACTION_PAGE_SENSITIVE_INPUT_TYPES, ['password', 'email', 'tel']);
    assert.ok(INTERACTION_PAGE_SENSITIVE_AUTOCOMPLETE_TOKENS.includes('one-time-code'));
    assert.ok(INTERACTION_PAGE_SENSITIVE_AUTOCOMPLETE_TOKENS.includes('postal-code'));

    assert.equal(isSensitiveFormField(emailInput as unknown as Element), true);
    assert.equal(isSensitiveFormField(telInput as unknown as Element), true);
    assert.equal(isSensitiveFormField(passwordInput as unknown as Element), true);
    assert.equal(isSensitiveFormField(streetInput as unknown as Element), true);
    assert.equal(isSensitiveFormField(ccInput as unknown as Element), true);
    assert.equal(isSensitiveFormField(cityInput as unknown as Element), false);

    const pageControls = buildPageControls();
    assert.ok(pageControls);
    const byKindOrLabel = (label: string) =>
      pageControls.controls.find((ctrl) => ctrl.label === label);

    const emailCtrl = byKindOrLabel('Email address');
    assert.equal(emailCtrl?.sensitive, true);
    assert.equal(emailCtrl?.value, 'user@example.com');

    const telCtrl = byKindOrLabel('Phone number');
    assert.equal(telCtrl?.sensitive, true);
    assert.equal(telCtrl?.value, '+34600000000');

    const streetCtrl = byKindOrLabel('Street');
    assert.equal(streetCtrl?.sensitive, true);

    const passwordCtrl = pageControls.controls.find((ctrl) => ctrl.kind === 'password');
    assert.equal(passwordCtrl?.sensitive, true);
    assert.equal(passwordCtrl?.label, 'password');
    assert.equal(passwordCtrl?.value, undefined);

    const ccCtrl = pageControls.controls.find(
      (ctrl) => ctrl.kind === 'text' && ctrl.label === 'protected',
    );
    assert.equal(ccCtrl?.sensitive, true);
    assert.equal(ccCtrl?.value, undefined);

    const cityCtrl = byKindOrLabel('City filter');
    assert.equal(cityCtrl?.sensitive, undefined);

    const parsedFill = fillAtPayloadSchema.safeParse({
      eid: 'eid_1',
      value: 'user@example.com',
      sensitive: true,
    });
    assert.equal(parsedFill.success, true);
  } finally {
    env.cleanup();
  }
});

test('shard inspectLiveViewportSnapshot and registerRuntimeInspectViewportListener serve live viewportMap/pageControls/outline once', () => {
  const heading = new MockInspectElement('h1', {
    text: 'Contact Agent',
    rect: makeRect(20, 20, 400, 40),
  });
  const emailInput = new MockInspectElement('input', {
    attrs: { type: 'email', 'aria-label': 'Email' },
    rect: makeRect(20, 80, 240, 36),
  });
  const submitBtn = new MockInspectElement('button', {
    text: 'Send',
    rect: makeRect(20, 140, 120, 36),
  });

  const env = setupShardDomEnv({
    href: 'https://portal.example/listing/123',
    title: 'Listing 123',
    elements: [heading, emailInput, submitBtn],
  });
  try {
    registerRuntimeInspectViewportListener();
    registerRuntimeInspectViewportListener();
    assert.equal(env.registeredListeners.length, 1);

    const listener = env.registeredListeners[0];
    let ignoredResponse: unknown = undefined;
    const ignoredRet = listener(
      { channel: 'other:channel' },
      {},
      (res) => {
        ignoredResponse = res;
      },
    );
    assert.equal(ignoredRet, false);
    assert.equal(ignoredResponse, undefined);

    let capturedResponse: Record<string, unknown> | undefined;
    const ret = listener(
      { channel: INTERACTION_PAGE_RUNTIME_INSPECT_VIEWPORT_CHANNEL },
      {},
      (res) => {
        capturedResponse = res as Record<string, unknown>;
      },
    );
    assert.equal(ret, false);
    assert.ok(capturedResponse);
    assert.equal(capturedResponse.ok, true);
    assert.equal(capturedResponse.url, 'https://portal.example/listing/123');
    assert.equal(capturedResponse.title, 'Listing 123');
    assert.ok(capturedResponse.pageControls);
    assert.ok(capturedResponse.viewportMap);
    assert.ok(capturedResponse.outline);

    const directSnapshot = inspectLiveViewportSnapshot();
    assert.equal(directSnapshot.ok, true);
    assert.ok(directSnapshot.viewportMap);
  } finally {
    env.cleanup();
  }
});

test('EngineInteractionPage handles inspect-viewport roundtrip with retry, ok:false fallback, and excludes inspect-viewport from tools catalog', async () => {
  const g = globalThis as Record<string, unknown>;
  const prevChrome = g.chrome;

  let activeTab: { id: number; url: string; title: string; active: boolean } | undefined = {
    id: 77,
    url: 'https://portal.example/apartments',
    title: 'Apartments',
    active: true,
  };
  let sendAttempts = 0;
  let ensureObserverCalls = 0;
  let throwTwice = false;

  g.chrome = {
    tabs: {
      get: async (tabId: number) => {
        if (!activeTab || activeTab.id !== tabId) {
          throw new Error('No tab');
        }
        return activeTab;
      },
      query: async () => (activeTab ? [activeTab] : []),
      sendMessage: async (tabId: number, msg: { channel?: string }) => {
        assert.equal(msg.channel, INTERACTION_PAGE_RUNTIME_INSPECT_VIEWPORT_CHANNEL);
        sendAttempts += 1;
        if (sendAttempts === 1 || throwTwice) {
          throw new Error('Could not establish connection. Receiving end does not exist.');
        }
        return {
          ok: true,
          url: activeTab?.url ?? '',
          title: activeTab?.title ?? '',
          viewportMap: {
            controls: [{ tag: 'button', text: 'Filter', x: 100, y: 80 }],
            textExcerpt: 'Apartments in Madrid center',
            hasMedia: true,
          },
          pageControls: {
            controls: [
              {
                eid: 'eid_1',
                kind: 'email',
                label: 'Email',
                docY: 120,
                inViewport: true,
                actionCategory: 'form_fill',
                sensitive: true,
              },
            ],
          },
          outline: {
            scrollHeight: 1600,
            viewportHeight: 800,
            sections: [{ heading: 'Results', docY: 10, yPct: 1 }],
          },
        };
      },
    },
    scripting: {
      executeScript: async (details: { files?: string[] }) => {
        if (details.files) {
          ensureObserverCalls += 1;
        }
        return [];
      },
    },
    runtime: {
      id: 'test-ext',
      onMessage: { addListener: () => {}, removeListener: () => {} },
    },
  };

  try {
    const engine = new EngineInteractionPage();
    const pulsed: Array<{ signal: string; payload: unknown }> = [];
    const patches: Array<Record<string, unknown>> = [];

    (engine as unknown as { pulse: (signal: string, payload: unknown) => void }).pulse = (
      signal,
      payload,
    ) => {
      pulsed.push({ signal, payload });
    };
    (
      engine as unknown as { updateDisposition: (patch: Record<string, unknown>) => void }
    ).updateDisposition = (patch) => {
      patches.push(patch);
      if (patch.pendingInspectViewport) {
        (
          engine as unknown as {
            onInspectViewportPresent: (payload: { requestId: string; tabId?: number }) => void;
          }
        ).onInspectViewportPresent(patch.pendingInspectViewport as { requestId: string; tabId?: number });
      }
      if (patch.pendingViewportInspected) {
        const res = patch.pendingViewportInspected as ViewportInspectedResult;
        (
          engine as unknown as {
            onViewportInspectedPresent: (r: ViewportInspectedResult) => void;
          }
        ).onViewportInspectedPresent(res);
        (
          engine as unknown as {
            onViewportInspectedPublishToStore: (r: ViewportInspectedResult) => void;
          }
        ).onViewportInspectedPublishToStore(res);
      }
    };

    // 1. Verify tools catalog contains ONLY the 5 LLM tools (never inspect-viewport)
    const catalog = (
      engine as unknown as {
        buildToolsCatalog: () => {
          tools: Array<{
            name: string;
            signal: string;
            inputSchema: { properties?: Record<string, { description?: string }> };
          }>;
        };
      }
    ).buildToolsCatalog();
    assert.deepEqual(
      catalog.tools.map((t) => t.name),
      [...INTERACTION_PAGE_TOOL_NAMES],
    );
    assert.equal(
      catalog.tools.some((t) => t.signal === SignalType.INSPECT_VIEWPORT),
      false,
    );
    const fillTool = catalog.tools.find((t) => t.name === 'page.fill_at');
    assert.ok(fillTool?.inputSchema.properties?.sensitive);

    // 2. Roundtrip via Communication (@onStorageChanged -> pendingInspectViewport -> retry -> VIEWPORT_INSPECTED)
    const handleCommunicationChanged = (
      engine as unknown as { handleCommunicationChanged: (signal: unknown) => void }
    ).handleCommunicationChanged.bind(engine);
    handleCommunicationChanged({
      signal: CommunicationSignalType.CHANGED,
      value: {
        event: INTERACTION_PAGE_STORAGE_EVENTS.INSPECT_VIEWPORT,
        key: INTERACTION_PAGE_STORAGE_EVENTS.INSPECT_VIEWPORT,
        value: { requestId: 'insp_1', tabId: 77 },
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 40));

    assert.equal(sendAttempts, 2);
    assert.equal(ensureObserverCalls, 1);

    const directPulse = pulsed.find((p) => p.signal === SignalType.VIEWPORT_INSPECTED);
    assert.ok(directPulse);
    const parsedDirect = viewportInspectedResultSchema.safeParse(directPulse.payload);
    assert.equal(parsedDirect.success, true);
    if (parsedDirect.success) {
      assert.equal(parsedDirect.data.requestId, 'insp_1');
      assert.equal(parsedDirect.data.ok, true);
      assert.equal(parsedDirect.data.tabId, 77);
      assert.equal(parsedDirect.data.pageControls?.controls[0]?.sensitive, true);
      assert.equal(parsedDirect.data.viewportMap?.hasMedia, true);
    }

    const storagePulse = pulsed.find(
      (p) =>
        p.signal === CommunicationSignalType.SET &&
        (p.payload as { event?: string })?.event ===
          INTERACTION_PAGE_STORAGE_EVENTS.VIEWPORT_INSPECTED,
    );
    assert.ok(storagePulse);

    // Verify transient pending slots cleared on updateDisposition patches
    const inspectedPatch = patches.find((p) => Boolean(p.pendingViewportInspected));
    assert.equal(inspectedPatch?.pendingInspectViewport, null);
    assert.equal(inspectedPatch?.pendingResult, null);
    assert.equal(inspectedPatch?.pendingEvent, null);

    // 3. Direct SignalType.INSPECT_VIEWPORT fallback ok:false on non-http tab
    pulsed.length = 0;
    activeTab = { id: 88, url: 'chrome://settings', title: 'Settings', active: true };
    const handleInspectViewport = (
      engine as unknown as { handleInspectViewport: (signal: unknown) => void }
    ).handleInspectViewport.bind(engine);
    handleInspectViewport({
      signal: SignalType.INSPECT_VIEWPORT,
      value: { requestId: 'insp_non_http', tabId: 88 },
    });

    await new Promise((resolve) => setTimeout(resolve, 40));
    const nonHttpPulse = pulsed.find((p) => p.signal === SignalType.VIEWPORT_INSPECTED);
    assert.ok(nonHttpPulse);
    assert.equal((nonHttpPulse.payload as ViewportInspectedResult).requestId, 'insp_non_http');
    assert.equal((nonHttpPulse.payload as ViewportInspectedResult).ok, false);

    // 4. Fallback ok:false when sendMessage fails even after ensureTabObserver retry
    pulsed.length = 0;
    sendAttempts = 0;
    throwTwice = true;
    activeTab = { id: 77, url: 'https://portal.example/apartments', title: 'Apartments', active: true };
    handleInspectViewport({
      signal: SignalType.INSPECT_VIEWPORT,
      value: { requestId: 'insp_fail_retry', tabId: 77 },
    });

    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(sendAttempts, 2);
    const failedPulse = pulsed.find((p) => p.signal === SignalType.VIEWPORT_INSPECTED);
    assert.ok(failedPulse);
    assert.equal((failedPulse.payload as ViewportInspectedResult).requestId, 'insp_fail_retry');
    assert.equal((failedPulse.payload as ViewportInspectedResult).ok, false);
  } finally {
    if (prevChrome === undefined) {
      delete g.chrome;
    } else {
      g.chrome = prevChrome;
    }
  }
});
