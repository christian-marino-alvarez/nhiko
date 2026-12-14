import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType } from '../src/constants.mjs';
import { EngineInteractionPage } from '../src/engine/index.mjs';
import {
  pageClickAtScript,
  pageDragDropScript,
  pageFillAtScript,
  pagePressKeyScript,
  pageScrollScript,
} from '../src/page-scripts.mjs';

interface RecordedScriptCall {
  func: unknown;
  args: Record<string, unknown>;
}

function installChromeMock(): {
  executedCalls: RecordedScriptCall[];
  cleanup: () => void;
} {
  const g = globalThis as Record<string, unknown>;
  const prevChrome = g.chrome;
  const executedCalls: RecordedScriptCall[] = [];
  const tab = {
    id: 42,
    url: 'https://portal.example/search',
    title: 'Search Results',
    active: true,
    status: 'complete',
  };

  g.chrome = {
    tabs: {
      query: async () => [tab],
      get: async () => tab,
    },
    scripting: {
      executeScript: async (details: { func?: unknown; args?: unknown[]; files?: string[] }) => {
        if (details.files) {
          return [];
        }
        executedCalls.push({
          func: details.func,
          args: (details.args?.[0] ?? {}) as Record<string, unknown>,
        });
        return [
          {
            result: {
              ok: true,
              clicked: true,
              filled: true,
              scrolled: true,
              dragged: true,
              pressed: true,
              url: tab.url,
              title: tab.title,
            },
          },
        ];
      },
    },
    runtime: {
      id: 'test-ext',
      onMessage: { addListener: () => {}, removeListener: () => {} },
    },
  };

  return {
    executedCalls,
    cleanup: () => {
      if (prevChrome === undefined) {
        delete g.chrome;
      } else {
        g.chrome = prevChrome;
      }
    },
  };
}

function attachDispositionSpy(engine: EngineInteractionPage): Array<Record<string, unknown>> {
  const updates: Array<Record<string, unknown>> = [];
  (
    engine as unknown as { updateDisposition: (patch: Record<string, unknown>) => void }
  ).updateDisposition = (patch) => {
    updates.push(patch);
  };
  return updates;
}

test('EngineInteractionPage strips null/undefined entries on click-at, fill-at, scroll, drag-drop, and press-key without schema null bloat', async () => {
  const mock = installChromeMock();
  try {
    const engine = new EngineInteractionPage();
    const updates = attachDispositionSpy(engine);

    const handleClickAt = (
      engine as unknown as {
        handleClickAt: (signal: { signal: string; value: unknown }) => void;
      }
    ).handleClickAt.bind(engine);
    const handleFillAt = (
      engine as unknown as {
        handleFillAt: (signal: { signal: string; value: unknown }) => void;
      }
    ).handleFillAt.bind(engine);
    const handleScroll = (
      engine as unknown as {
        handleScroll: (signal: { signal: string; value: unknown }) => void;
      }
    ).handleScroll.bind(engine);
    const handleDragDrop = (
      engine as unknown as {
        handleDragDrop: (signal: { signal: string; value: unknown }) => void;
      }
    ).handleDragDrop.bind(engine);
    const handlePressKey = (
      engine as unknown as {
        handlePressKey: (signal: { signal: string; value: unknown }) => void;
      }
    ).handlePressKey.bind(engine);

    // 1. click-at with null optional metadata + valid (x, y)
    handleClickAt({
      signal: SignalType.CLICK_AT,
      value: {
        callId: 'c_null_1',
        x: 480,
        y: 320,
        eid: null,
        group: null,
        label: null,
        actionCategory: null,
        confirmed: null,
        actionHash: null,
      },
    });

    // 2. fill-at with null optional metadata + valid (x, y) and value
    handleFillAt({
      signal: SignalType.FILL_AT,
      value: {
        callId: 'f_null_1',
        x: 220,
        y: 180,
        value: 'Madrid',
        eid: null,
        group: null,
        label: null,
        actionCategory: null,
        clearFirst: undefined,
        submit: null,
      },
    });

    // 3. scroll down with null optional fields, plus scroll 'to' with (x, y) and null targetY/eid
    handleScroll({
      signal: SignalType.SCROLL,
      value: {
        callId: 's_null_down',
        direction: 'down',
        eid: null,
        targetY: null,
        amount: null,
        x: null,
        y: null,
        behavior: null,
      },
    });
    handleScroll({
      signal: SignalType.SCROLL,
      value: {
        callId: 's_null_to',
        direction: 'to',
        x: 500,
        y: 620,
        eid: null,
        targetY: null,
        amount: null,
      },
    });

    // 4. drag-drop and press-key with null optional fields
    handleDragDrop({
      signal: SignalType.DRAG_DROP,
      value: {
        callId: 'd_null_1',
        fromX: 100,
        fromY: 200,
        toX: 300,
        toY: 200,
        label: null,
        steps: null,
        actionHash: null,
      },
    });
    handlePressKey({
      signal: SignalType.PRESS_KEY,
      value: {
        callId: 'k_null_1',
        key: 'Escape',
        repeat: null,
        actionHash: null,
      },
    });

    await new Promise((resolve) => setTimeout(resolve, 240));

    assert.equal(
      updates.some((patch) => Boolean(patch.pendingError)),
      false,
      'Valid payloads with null optional keys must not emit interaction.page.error',
    );
    assert.equal(mock.executedCalls.length, 6);

    const clickCall = mock.executedCalls.find((c) => c.func === pageClickAtScript);
    assert.ok(clickCall);
    assert.equal(clickCall.args.x, 480);
    assert.equal(clickCall.args.y, 320);
    assert.equal('eid' in clickCall.args, false);
    assert.equal('group' in clickCall.args, false);
    assert.equal('label' in clickCall.args, false);

    const fillCall = mock.executedCalls.find((c) => c.func === pageFillAtScript);
    assert.ok(fillCall);
    assert.equal(fillCall.args.x, 220);
    assert.equal(fillCall.args.y, 180);
    assert.equal(fillCall.args.value, 'Madrid');
    assert.equal('eid' in fillCall.args, false);

    const scrollCalls = mock.executedCalls.filter((c) => c.func === pageScrollScript);
    assert.equal(scrollCalls.length, 2);
    assert.equal(scrollCalls[0].args.direction, 'down');
    assert.equal(scrollCalls[1].args.direction, 'to');
    assert.equal(scrollCalls[1].args.x, 500);
    assert.equal(scrollCalls[1].args.y, 620);
    assert.equal('targetY' in scrollCalls[1].args, false);

    const dragCall = mock.executedCalls.find((c) => c.func === pageDragDropScript);
    assert.ok(dragCall);
    assert.equal(dragCall.args.fromX, 100);

    const keyCall = mock.executedCalls.find((c) => c.func === pagePressKeyScript);
    assert.ok(keyCall);
    assert.equal(keyCall.args.key, 'Escape');

    const resultPatches = updates.filter((patch) => Boolean(patch.pendingResult));
    assert.equal(resultPatches.length, 6);

    // 5. Verify stripNullEntries helper edge cases & that missing-target / non-object payloads fail cleanly
    const stripNullEntries = (
      engine as unknown as {
        stripNullEntries: (raw: unknown) => Record<string, unknown>;
      }
    ).stripNullEntries.bind(engine);
    assert.deepEqual(stripNullEntries(null), {});
    assert.deepEqual(stripNullEntries(undefined), {});
    assert.deepEqual(stripNullEntries(['a', 'b']), {});
    assert.deepEqual(stripNullEntries('primitive'), {});
    assert.deepEqual(
      stripNullEntries({ x: 0, y: false, label: '', eid: null, group: undefined }),
      { x: 0, y: false, label: '' },
    );

    updates.length = 0;
    handleClickAt({
      signal: SignalType.CLICK_AT,
      value: { callId: 'c_missing', eid: null, label: null, group: null, actionCategory: null },
    });
    assert.equal(updates.length, 1);
    assert.ok(updates[0].pendingError);

    updates.length = 0;
    handleClickAt({
      signal: SignalType.CLICK_AT,
      value: ['not', 'an', 'object'],
    });
    assert.equal(updates.length, 1);
    assert.ok(updates[0].pendingError);

    updates.length = 0;
    handlePressKey({
      signal: SignalType.PRESS_KEY,
      value: null,
    });
    assert.equal(updates.length, 1);
    assert.ok(updates[0].pendingError);

    // 6. Verify public JSON Schema stays free of null unions
    const catalog = (
      engine as unknown as {
        buildToolsCatalog: () => {
          tools: Array<{
            name: string;
            inputSchema: { properties?: Record<string, { type?: unknown; anyOf?: unknown }> };
          }>;
        };
      }
    ).buildToolsCatalog();
    const clickTool = catalog.tools.find((t) => t.name === 'page.click_at');
    assert.equal(clickTool?.inputSchema.properties?.eid?.type, 'string');
    assert.equal(clickTool?.inputSchema.properties?.eid?.anyOf, undefined);
  } finally {
    mock.cleanup();
  }
});
