import type { ContextSlot } from './types.mts';

/**
 * Evaluates required and optional context slots against freshness limits.
 */
export function evaluateContextSlots(
  slots: ContextSlot[],
  now: number,
): { missingKeys: string[]; context: Record<string, unknown> } {
  const missingKeys: string[] = [];
  const context: Record<string, unknown> = {};

  for (const slot of slots) {
    const hasValue = slot.value !== undefined && slot.value !== null;
    const isStale =
      typeof slot.maxAgeMs === 'number' &&
      slot.maxAgeMs > 0 &&
      (typeof slot.updatedAt !== 'number' || now - slot.updatedAt > slot.maxAgeMs);

    if (hasValue && (!isStale || slot.required !== true)) {
      context[slot.key] = slot.value;
    }

    if (slot.required === true && (!hasValue || isStale)) {
      missingKeys.push(slot.key);
    }
  }

  return { missingKeys, context };
}
