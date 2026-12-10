# TaskPlanner Capability (`@nhiko/capability-task-planner`)

- **Kind**: Capability (`Capability<TaskPlannerBody>`)
- **ID**: `offscreen-task-planner`
- **Package**: `@nhiko/capability-task-planner`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Deterministic **0-LLM**, domain-agnostic finite task-execution governor. Schedules committed steps in dependency-safe FIFO batches via `selectNextExecutableBatch` (enforcing exclusive `mutex` executor locks plus read/write `resource` locks so independent steps run in parallel while steps sharing an executor or mutable `resource` execute strictly sequentially), accumulates step results, enforces loop-free forward progress (`idle -> executing -> completed`), supports short-circuit termination and barge-in cancellation (`persistOnCancel`), and emits aggregated completion results.

## Signal Contract (`SignalType`)
### Inputs:
- `task-planner.commit`: `{ taskId, goal, steps: [{ id, action, args, mutex?, resource?, mutates?, persistOnCancel?, delayMs?, requiresConfirmation?, confirmationTitle?, confirmationSummary? }] }`
- `task-planner.record-result`: `{ taskId, stepId, action, ok, summary, data?, hasPresentableOutput? }`
- `task-planner.cancel`: `{ taskId?, reason?, keepPersistent? }`
- `task-planner.confirm`: `{ taskId, confirmationId }` (approves awaiting batch and injects `confirmed: true` into confirmed step args)
- `task-planner.reject`: `{ taskId, confirmationId, reason? }`

### Outputs:
- `task-planner.next-batch`: `{ taskId, goal, steps, timestamp }`
- `task-planner.confirmation-required`: `{ taskId, confirmationId, goal, steps, title, summary, expiresAt, timestamp }`
- `task-planner.completed`: `{ taskId, goal, status: 'completed' | 'short_circuited' | 'failed' | 'empty', results, timestamp }`
- `task-planner.cancelled`: `{ taskId, reason?, retainedSteps, timestamp }`

## Invariants
- 100% deterministic (0 LLM), domain-agnostic (zero knowledge of pages, DOM, or navigation).
- Supports deterministic confirmation gate (`awaiting_confirmation` phase, 60 s cancel-safe `WeakMap` expiry timer `TASK_PLANNER_CONFIRMATION_TIMEOUT_MS = 60_000`, `title` resolved from `confirmationTitle -> confirmationSummary -> action`, zero coupling to `Assistant`) and uniform `delayMs` (`0..15000` ms) across initial (`commit`), subsequent (`record-result`), and confirmed (`confirm`) batches via cancel-safe `WeakMap` timers cleared on `task-planner.commit`, `task-planner.cancel`, and `public override denervate(): void` (calling `super.denervate()` after clearing both `pendingBatchTimer` and `pendingConfirmationTimer`); when `cancel` sets `keepPersistent: true` with `persistOnCancel` steps, preserves `phase: 'executing'` and `pendingSteps: retainedSteps` consistently with `retainedSteps`.
- Zero class fields (`CAPABILITY_NO_INSTANCE_FIELDS`), `Single Return`, `MAX_BRANCH_DEPTH`, `1 Handler = 1 Pulso`, `constants.mts` 0 functions (`CONSTANTS_NO_LOGIC`), `types.mts` via `z.infer`.
