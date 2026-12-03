# TaskPlanner Capability (`@nhiko/capability-task-planner`)

- **Kind**: Capability (`Capability<TaskPlannerBody>`)
- **ID**: `offscreen-task-planner`
- **Package**: `@nhiko/capability-task-planner`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Deterministic **0-LLM**, domain-agnostic finite task-execution governor. Schedules committed steps in dependency-safe FIFO batches via `selectNextExecutableBatch` (enforcing exclusive `mutex` executor locks plus read/write `resource` locks so independent steps run in parallel while steps sharing an executor or mutable `resource` execute strictly sequentially), accumulates step results, enforces loop-free forward progress (`idle -> executing -> completed`), supports short-circuit termination and barge-in cancellation (`persistOnCancel`), and emits aggregated completion results.

## Signal Contract (`SignalType`)
### Inputs:
- `task-planner.commit`: `{ taskId, goal, steps: [{ id, action, args, mutex?, resource?, mutates?, persistOnCancel?, delayMs? }] }`
- `task-planner.record-result`: `{ taskId, stepId, action, ok, summary, data?, mediaDataUrl?, hasPresentableOutput?, shortCircuit? }`
- `task-planner.cancel`: `{ taskId?, reason?, keepPersistent? }`

### Outputs:
- `task-planner.next-batch`: `{ taskId, goal, steps, timestamp }`
- `task-planner.completed`: `{ taskId, goal, status: 'completed' | 'short_circuited' | 'failed' | 'empty', results, timestamp }`
- `task-planner.cancelled`: `{ taskId, reason?, retainedSteps, timestamp }`

## Invariants
- 100% deterministic (0 LLM), domain-agnostic (zero knowledge of pages, DOM, or navigation).
- Supports optional `delayMs` (`0..15000` ms) on subsequent sequential batches via cancel-safe `WeakMap` timers cleared on `task-planner.commit`, `task-planner.cancel`, and `onDenervated`.
- Zero class fields (`CAPABILITY_NO_INSTANCE_FIELDS`), `Single Return`, `MAX_BRANCH_DEPTH`, `1 Handler = 1 Pulso`, `constants.mts` 0 functions (`CONSTANTS_NO_LOGIC`), `types.mts` via `z.infer`.
