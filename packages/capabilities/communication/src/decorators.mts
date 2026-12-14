import type { Signal } from '@christian-marino-alvarez/uca-core';
import type { ChangedPayload } from './types.mts';

type StorageChangedHandler = (signal: Signal) => void | Promise<void>;

interface StorageHandlerEntry {
  methodKey?: string | symbol;
  handler: StorageChangedHandler;
}

const STORAGE_HANDLERS_BY_OWNER = new WeakMap<
  object,
  Map<string, Array<StorageHandlerEntry>>
>();

function resolveStorageEventName(rawSignal: Signal): string | undefined {
  const payload = (rawSignal?.value ?? {}) as ChangedPayload & { key?: string };
  const eventName = payload?.event ?? payload?.key;
  let resolved: string | undefined = undefined;
  if (typeof eventName === 'string' && eventName.length > 0) {
    resolved = eventName;
  }
  return resolved;
}

function registerStorageHandler(
  owner: object,
  targetEvent: string,
  handler: StorageChangedHandler,
  methodKey?: string | symbol,
): void {
  let handlersByEvent = STORAGE_HANDLERS_BY_OWNER.get(owner);
  if (!handlersByEvent) {
    handlersByEvent = new Map<string, Array<StorageHandlerEntry>>();
    STORAGE_HANDLERS_BY_OWNER.set(owner, handlersByEvent);
  }
  let entries = handlersByEvent.get(targetEvent);
  if (!entries) {
    entries = [];
    handlersByEvent.set(targetEvent, entries);
  }
  const existingIndex = entries.findIndex(
    (entry) =>
      entry.handler === handler ||
      (methodKey !== undefined && entry.methodKey === methodKey),
  );
  if (existingIndex >= 0) {
    entries[existingIndex] = { methodKey, handler };
  } else {
    entries.push({ methodKey, handler });
  }
}

function recordCollectedEntry(
  entry: StorageHandlerEntry,
  seenMethodKeys: Set<string | symbol>,
  seenHandlers: Set<StorageChangedHandler>,
  collected: Array<StorageChangedHandler>,
): void {
  if (entry.methodKey !== undefined) {
    seenMethodKeys.add(entry.methodKey);
  }
  seenHandlers.add(entry.handler);
  collected.push(entry.handler);
}

function collectRegistryEntries(
  entries: Array<StorageHandlerEntry>,
  seenMethodKeys: Set<string | symbol>,
  seenHandlers: Set<StorageChangedHandler>,
  collected: Array<StorageChangedHandler>,
): void {
  for (const entry of entries) {
    const isShadowedByMethodKey =
      entry.methodKey !== undefined && seenMethodKeys.has(entry.methodKey);
    const isDuplicateHandler = seenHandlers.has(entry.handler);
    const shouldSkip = isShadowedByMethodKey || isDuplicateHandler;
    if (!shouldSkip) {
      recordCollectedEntry(entry, seenMethodKeys, seenHandlers, collected);
    }
  }
}

function resolveStorageHandlers(
  owner: object,
  eventName: string,
): Array<StorageChangedHandler> {
  const collected: Array<StorageChangedHandler> = [];
  const seenMethodKeys = new Set<string | symbol>();
  const seenHandlers = new Set<StorageChangedHandler>();
  let cursor: object | null = owner;

  while (cursor && cursor !== Object.prototype) {
    const registry = STORAGE_HANDLERS_BY_OWNER.get(cursor);
    const entries = registry?.get(eventName);
    if (entries) {
      collectRegistryEntries(entries, seenMethodKeys, seenHandlers, collected);
    }
    cursor = Object.getPrototypeOf(cursor);
  }

  return collected;
}

function unwrapAndInvokeStorageHandler<T>(
  owner: unknown,
  originalMethod: (signal: Signal<T>) => void | Promise<void>,
  rawSignal: Signal,
  targetEvent: string,
): void | Promise<void> {
  let result: void | Promise<void> = undefined;
  const eventName = resolveStorageEventName(rawSignal);
  if (eventName === targetEvent) {
    const payload = (rawSignal?.value ?? {}) as ChangedPayload;
    const unwrappedSignal: Signal<T> = {
      ...rawSignal,
      value: payload.value as T,
    };
    result = originalMethod.call(owner, unwrappedSignal);
  }
  return result;
}

/**
 * Dispatches an incoming `communication.changed` signal to every `@onStorageChanged(event)`
 * handler registered on `owner` or its prototype chain matching `payload.event ?? payload.key`.
 */
export function dispatchStorageChanged(owner: object, rawSignal: Signal): void {
  const eventName = resolveStorageEventName(rawSignal);
  if (eventName) {
    const handlers = resolveStorageHandlers(owner, eventName);
    for (const handler of handlers) {
      handler.call(owner, rawSignal);
    }
  }
}

/**
 * Method decorator that filters `CommunicationSignalType.CHANGED` signals by event name
 * (`payload.event ?? payload.key`), unwraps the stored value (`payload.value`) directly
 * into `signal.value`, and auto-registers the handler in a module-level `WeakMap` for
 * `dispatchStorageChanged(this, signal)`.
 *
 * It preserves the exact `Signal<T>` contract required by `Port.handler` / `SignalHandler`
 * in UCA static dispositions, allowing handlers to consume `signal.value` directly
 * with full type safety.
 *
 * Supports both Stage 3 standard decorators and legacy experimental decorators.
 *
 * @param targetEvent The event / key in storage to filter for (e.g. `BrowserSignalType.ONLINE`).
 *
 * @example
 * ```typescript
 * \@onStorageChanged<{ online?: boolean }>(BrowserSignalType.ONLINE)
 * private handleOnlineChanged(signal: Signal<{ online?: boolean }>): void {
 *   this.updateBody({ online: signal.value.online });
 * }
 * ```
 */
export function onStorageChanged<T = unknown>(targetEvent: string) {
  return function (
    target: any,
    contextOrKey: any,
    descriptor?: TypedPropertyDescriptor<any>,
  ): any {
    let decoratorResult: any = target;
    const isStage3 = Boolean(
      contextOrKey && typeof contextOrKey === 'object' && 'kind' in contextOrKey,
    );

    if (isStage3) {
      const originalMethod = target;
      const methodKey = contextOrKey.name as string | symbol | undefined;
      const wrappedMethod = function (this: unknown, rawSignal: Signal): void | Promise<void> {
        return unwrapAndInvokeStorageHandler<T>(this, originalMethod, rawSignal, targetEvent);
      };
      contextOrKey.addInitializer(function (this: object) {
        registerStorageHandler(this, targetEvent, wrappedMethod, methodKey);
      });
      decoratorResult = wrappedMethod;
    } else if (descriptor && typeof descriptor === 'object' && descriptor.value) {
      const originalMethod = descriptor.value;
      const methodKey =
        typeof contextOrKey === 'string' || typeof contextOrKey === 'symbol'
          ? contextOrKey
          : undefined;
      const wrappedMethod = function (this: unknown, rawSignal: Signal): void | Promise<void> {
        return unwrapAndInvokeStorageHandler<T>(this, originalMethod, rawSignal, targetEvent);
      };
      descriptor.value = wrappedMethod;
      registerStorageHandler(target, targetEvent, wrappedMethod, methodKey);
      decoratorResult = descriptor;
    }

    return decoratorResult;
  };
}
