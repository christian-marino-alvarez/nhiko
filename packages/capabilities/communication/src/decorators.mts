import type { Signal } from '@christian-marino-alvarez/uca-core';
import type { ChangedPayload } from './types.mts';

/**
 * Method decorator that filters `CommunicationSignalType.CHANGED` signals by event name
 * and unwraps the stored value (`payload.value`) directly into `signal.value`.
 *
 * It also seamlessly supports direct UCA signal dispatches matching `targetEvent`
 * (`rawSignal.signal === targetEvent`), allowing handlers to act as direct handlers for both
 * local UCA signals and distributed storage changes.
 *
 * It preserves the exact `Signal<T>` contract required by `Port.handler` / `SignalHandler`
 * in UCA static dispositions, allowing handlers to consume `signal.value` directly
 * with full type safety.
 *
 * Supports both TypeScript Stage 3 standard decorators and legacy experimental decorators.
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
    // Stage 3 Decorator: contextOrKey is ClassMethodDecoratorContext
    if (contextOrKey && typeof contextOrKey === 'object' && 'kind' in contextOrKey) {
      const originalMethod = target;
      return function (this: unknown, rawSignal: Signal): void | Promise<void> {
        const payload = (rawSignal?.value ?? {}) as ChangedPayload;
        if (payload?.event === targetEvent || (rawSignal as any)?.signal === targetEvent) {
          const unwrappedSignal: Signal<T> =
            payload?.event === targetEvent
              ? {
                  ...rawSignal,
                  value: payload.value as T,
                }
              : (rawSignal as Signal<T>);
          return originalMethod.call(this, unwrappedSignal);
        }
      };
    }

    // Stage 2 (Legacy / experimentalDecorators) Decorator
    if (descriptor && typeof descriptor === 'object' && descriptor.value) {
      const originalMethod = descriptor.value;
      descriptor.value = function (this: unknown, rawSignal: Signal): void | Promise<void> {
        const payload = (rawSignal?.value ?? {}) as ChangedPayload;
        if (payload?.event === targetEvent || (rawSignal as any)?.signal === targetEvent) {
          const unwrappedSignal: Signal<T> =
            payload?.event === targetEvent
              ? {
                  ...rawSignal,
                  value: payload.value as T,
                }
              : (rawSignal as Signal<T>);
          return originalMethod.call(this, unwrappedSignal);
        }
      };
      return descriptor;
    }

    return target;
  };
}
