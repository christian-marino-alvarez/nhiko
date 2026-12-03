import type { TaskStep } from './types.mts';

/**
 * Selects the next mutex- and resource-compatible batch of steps for execution.
 */
export function selectNextExecutableBatch<TStep extends TaskStep>(
  steps: TStep[],
): { batch: TStep[]; remaining: TStep[] } {
  const batch: TStep[] = [];
  const claimedMutexes = new Set<string>();
  const claimedResources = new Set<string>();
  const mutatedResources = new Set<string>();

  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i];
    const mutexKey = step.mutex?.trim() || '';
    const resourceKey = step.resource?.trim() || '__default__';
    const mutates = step.mutates !== false;
    const mutexConflict = Boolean(mutexKey && claimedMutexes.has(mutexKey));
    const resourceConflict = mutates
      ? claimedResources.has(resourceKey)
      : mutatedResources.has(resourceKey);

    if (batch.length > 0 && (mutexConflict || resourceConflict)) {
      break;
    }

    batch.push(step);
    if (mutexKey) {
      claimedMutexes.add(mutexKey);
    }
    claimedResources.add(resourceKey);
    if (mutates) {
      mutatedResources.add(resourceKey);
    }
  }

  return {
    batch,
    remaining: steps.slice(batch.length),
  };
}
