export interface PageObserveEventsScriptArgs {
  messageType: string;
  scrollDebounceMs: number;
  scrollMinDeltaPx: number;
  clickDebounceMs: number;
}

export interface PageClickAtScriptArgs {
  x: number;
  y: number;
  label?: string;
  assistedGuardMs: number;
}

export interface PageFillAtScriptArgs {
  x: number;
  y: number;
  value: string;
  clearFirst: boolean;
  submit: boolean;
  assistedGuardMs: number;
}

export interface PageScrollScriptArgs {
  direction: 'up' | 'down' | 'top' | 'bottom';
  amount: number;
  behavior: ScrollBehavior;
  settleMs: number;
  assistedGuardMs: number;
}

export interface PagePressKeyScriptArgs {
  key: string;
  repeat: number;
  assistedGuardMs: number;
}

export function pageObserveEventsScript(
  args: PageObserveEventsScriptArgs,
): Record<string, unknown> {
  const win = window as unknown as Record<string, unknown>;
  const alreadyInstalled = Boolean(win.__nhikoPageObserverInstalled);
  if (!alreadyInstalled) {
    win.__nhikoPageObserverInstalled = true;
    const messageType = args.messageType;
    const scrollDebounceMs = args.scrollDebounceMs;
    const scrollMinDeltaPx = args.scrollMinDeltaPx;
    const clickDebounceMs = args.clickDebounceMs;
    let lastCommittedScrollY = Math.round(window.scrollY || 0);
    let scrollTimer: ReturnType<typeof setTimeout> | null = null;
    let clickTimer: ReturnType<typeof setTimeout> | null = null;

    const emitPageEvent = (
      kind: 'load' | 'scroll' | 'click' | 'error',
      extra?: { direction?: 'up' | 'down'; message?: string },
    ): void => {
      const runtime = (
        globalThis as unknown as {
          chrome?: { runtime?: { sendMessage?: (message: unknown) => Promise<unknown> } };
        }
      ).chrome?.runtime;
      const guardedUntil =
        typeof win.__nhikoAssistedActionUntil === 'number' ? win.__nhikoAssistedActionUntil : 0;
      const source = Date.now() < guardedUntil ? 'assisted' : 'user';
      const maxScrollX = Math.max(
        0,
        Math.round((document.documentElement?.scrollWidth || 0) - window.innerWidth),
      );
      const maxScrollY = Math.max(
        0,
        Math.round((document.documentElement?.scrollHeight || 0) - window.innerHeight),
      );
      const payload = {
        kind,
        url: window.location.href,
        title: document.title || '',
        viewport: {
          width: Math.round(window.innerWidth || 0),
          height: Math.round(window.innerHeight || 0),
        },
        scrollX: Math.round(window.scrollX || 0),
        scrollY: Math.round(window.scrollY || 0),
        maxScrollX,
        maxScrollY,
        ...(extra?.direction ? { direction: extra.direction } : {}),
        ...(extra?.message ? { message: extra.message } : {}),
        source,
        timestamp: Date.now(),
      };
      void runtime?.sendMessage?.({ type: messageType, payload })?.catch(() => undefined);
    };

    const handleScrollTick = (): void => {
      scrollTimer = null;
      const currentY = Math.round(window.scrollY || 0);
      const deltaY = currentY - lastCommittedScrollY;
      if (Math.abs(deltaY) >= scrollMinDeltaPx) {
        lastCommittedScrollY = currentY;
        const direction = deltaY >= 0 ? 'down' : 'up';
        emitPageEvent('scroll', { direction });
      }
    };

    window.addEventListener(
      'scroll',
      () => {
        if (scrollTimer !== null) {
          clearTimeout(scrollTimer);
        }
        scrollTimer = setTimeout(handleScrollTick, scrollDebounceMs);
      },
      { passive: true },
    );

    document.addEventListener(
      'click',
      () => {
        if (clickTimer !== null) {
          clearTimeout(clickTimer);
        }
        clickTimer = setTimeout(() => {
          clickTimer = null;
          emitPageEvent('click');
        }, clickDebounceMs);
      },
      { capture: true, passive: true },
    );

    window.addEventListener('load', () => {
      emitPageEvent('load');
    });

    window.addEventListener('pageshow', (event: PageTransitionEvent) => {
      if (event.persisted) {
        emitPageEvent('load');
      }
    });

    window.addEventListener('error', (event: ErrorEvent) => {
      const message = typeof event.message === 'string' ? event.message.slice(0, 180) : 'Page error';
      emitPageEvent('error', { message });
    });

    emitPageEvent('load');
  }

  return {
    observing: true,
    alreadyInstalled,
    url: window.location.href,
    title: document.title || '',
    viewport: {
      width: Math.round(window.innerWidth || 0),
      height: Math.round(window.innerHeight || 0),
    },
    scrollX: Math.round(window.scrollX || 0),
    scrollY: Math.round(window.scrollY || 0),
    maxScrollX: Math.max(
      0,
      Math.round((document.documentElement?.scrollWidth || 0) - window.innerWidth),
    ),
    maxScrollY: Math.max(
      0,
      Math.round((document.documentElement?.scrollHeight || 0) - window.innerHeight),
    ),
    timestamp: Date.now(),
  };
}

export function pageClickAtScript(args: PageClickAtScriptArgs): Record<string, unknown> {
  const win = window as unknown as Record<string, unknown>;
  const clampedX = Math.max(0, Math.min(1000, args.x));
  const clampedY = Math.max(0, Math.min(1000, args.y));
  const px = Math.round((clampedX / 1000) * window.innerWidth);
  const py = Math.round((clampedY / 1000) * window.innerHeight);

  let hit: Element | null = document.elementFromPoint(px, py);
  for (let depth = 0; depth < 8 && hit?.shadowRoot; depth += 1) {
    const inner = hit.shadowRoot.elementFromPoint(px, py);
    if (inner && inner !== hit) {
      hit = inner;
    }
  }

  const interactiveSelector =
    'a,button,input,select,textarea,label,[role="button"],[role="link"],[role="tab"],[role="option"],[role="menuitem"],[role="checkbox"],[role="radio"]';
  const resolved = (hit?.closest(interactiveSelector) ?? hit) as HTMLElement | null;
  let clicked = false;
  let tag = '';
  let text = '';

  if (resolved) {
    win.__nhikoAssistedActionUntil = Date.now() + args.assistedGuardMs;
    tag = resolved.tagName.toLowerCase();
    text = (resolved.innerText || resolved.textContent || resolved.getAttribute('aria-label') || '')
      .trim()
      .slice(0, 120);
    resolved.focus?.({ preventScroll: true });
    resolved.click();
    clicked = true;
  }

  return {
    clicked,
    tag,
    text,
    ...(args.label ? { label: args.label } : {}),
    x: clampedX,
    y: clampedY,
    px,
    py,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}

export function pageFillAtScript(args: PageFillAtScriptArgs): Record<string, unknown> {
  const win = window as unknown as Record<string, unknown>;
  const clampedX = Math.max(0, Math.min(1000, args.x));
  const clampedY = Math.max(0, Math.min(1000, args.y));
  const px = Math.round((clampedX / 1000) * window.innerWidth);
  const py = Math.round((clampedY / 1000) * window.innerHeight);

  let hit: Element | null = document.elementFromPoint(px, py);
  for (let depth = 0; depth < 8 && hit?.shadowRoot; depth += 1) {
    const inner = hit.shadowRoot.elementFromPoint(px, py);
    if (inner && inner !== hit) {
      hit = inner;
    }
  }

  const fieldSelector =
    'input,textarea,select,[contenteditable="true"],[role="textbox"],[role="combobox"],[role="searchbox"]';
  const resolved = (hit?.closest(fieldSelector) ?? hit) as HTMLElement | null;
  const inputType = (resolved?.getAttribute('type') || '').toLowerCase();
  const autoComplete = (resolved?.getAttribute('autocomplete') || '').toLowerCase();
  const isSensitive =
    inputType === 'password' ||
    autoComplete.startsWith('cc-') ||
    autoComplete === 'current-password' ||
    autoComplete === 'new-password';

  let filled = false;
  let blocked = false;
  let reason = '';
  let submitted = false;
  let tag = '';

  if (isSensitive) {
    blocked = true;
    reason = 'Blocked sensitive password or payment field.';
  } else if (resolved) {
    win.__nhikoAssistedActionUntil = Date.now() + args.assistedGuardMs;
    tag = resolved.tagName.toLowerCase();
    resolved.focus?.({ preventScroll: true });
    const nextValue = args.clearFirst
      ? args.value
      : `${(resolved as HTMLInputElement).value ?? resolved.textContent ?? ''}${args.value}`;

    const isTextControl = tag === 'input' || tag === 'textarea';
    const proto = tag === 'textarea' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const descriptor = isTextControl ? Object.getOwnPropertyDescriptor(proto, 'value') : undefined;
    if (descriptor?.set) {
      descriptor.set.call(resolved, nextValue);
    } else if (isTextControl) {
      (resolved as HTMLInputElement).value = nextValue;
    } else {
      resolved.textContent = nextValue;
    }

    const inputEvent = new Event('input', { bubbles: true });
    const changeEvent = new Event('change', { bubbles: true });
    resolved.dispatchEvent(inputEvent);
    resolved.dispatchEvent(changeEvent);
    filled = true;

    if (args.submit) {
      const form = resolved.closest('form');
      if (form) {
        form.requestSubmit();
      } else {
        const enterDown = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
        resolved.dispatchEvent(enterDown);
      }
      submitted = true;
    }
  }

  return {
    filled,
    ...(blocked ? { blocked, reason } : {}),
    submitted,
    tag,
    x: clampedX,
    y: clampedY,
    px,
    py,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}

export async function pageScrollScript(args: PageScrollScriptArgs): Promise<Record<string, unknown>> {
  const win = window as unknown as Record<string, unknown>;
  win.__nhikoAssistedActionUntil = Date.now() + args.assistedGuardMs;
  const maxScrollY = Math.max(
    0,
    Math.round((document.documentElement?.scrollHeight || 0) - window.innerHeight),
  );
  const currentY = Math.round(window.scrollY || 0);
  let targetY = currentY + args.amount;
  switch (args.direction) {
    case 'top':
      targetY = 0;
      break;
    case 'bottom':
      targetY = maxScrollY;
      break;
    case 'up':
      targetY = Math.max(0, currentY - args.amount);
      break;
    default:
      targetY = Math.min(maxScrollY, currentY + args.amount);
      break;
  }

  window.scrollTo({ top: targetY, behavior: args.behavior });
  await new Promise<void>((resolve) => {
    setTimeout(resolve, args.settleMs);
  });

  const maxScrollX = Math.max(
    0,
    Math.round((document.documentElement?.scrollWidth || 0) - window.innerWidth),
  );
  return {
    scrolled: true,
    direction: args.direction,
    viewport: {
      width: Math.round(window.innerWidth || 0),
      height: Math.round(window.innerHeight || 0),
    },
    scrollX: Math.round(window.scrollX || 0),
    scrollY: Math.round(window.scrollY || 0),
    maxScrollX,
    maxScrollY,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}

export function pagePressKeyScript(args: PagePressKeyScriptArgs): Record<string, unknown> {
  const win = window as unknown as Record<string, unknown>;
  win.__nhikoAssistedActionUntil = Date.now() + args.assistedGuardMs;
  const target = (document.activeElement as HTMLElement | null) ?? document.body;
  for (let i = 0; i < args.repeat; i += 1) {
    const down = new KeyboardEvent('keydown', { key: args.key, bubbles: true, cancelable: true });
    const up = new KeyboardEvent('keyup', { key: args.key, bubbles: true, cancelable: true });
    target.dispatchEvent(down);
    target.dispatchEvent(up);
  }

  return {
    pressed: true,
    key: args.key,
    repeat: args.repeat,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}
