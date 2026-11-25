# Workflow Capability (`@nhiko/capability-workflow`)

- **Kind**: Capability (`Capability<WorkflowBody>`)
- **ID**: `workflow`
- **Package**: `@nhiko/capability-workflow`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Pure gated workflow state machine (`WorkflowState -> WorkflowState`) across the 5 canonical states (`onboarding | navigate | interaction | analyze | results`) controlled conversationally by `Assistant` (`stateUpdate: { nextState }`, zero `tools` and zero `output` exposed to Assistant LLM) and deterministically validated by `validateWorkflowTransition` / `canStartNavigatingFromOnboarding` (reporting `blockedReason` on rejections). Under `PROMPT_KEY_VALUE_REFERENCES`, exposes `ASSISTANT_WORKFLOW_ENUMS` (`WorkflowState`, `MinimumRequirement` with `min_square_meters`, `OptionalExtra`) and `[WORKFLOW_STATE]` runtime snapshots hiding `allowedTransitions` (`[]`) while `onboarding` cannot yet start navigating, omitting `tools` from Assistant prompts (resolving internal `userData` WebMCP `tools` for `OffscreenDispatcherUca`), injecting compact formatted `input.saved` alongside `input.missing`/`input.readyToSearch` without circular imports to `@nhiko/uca-user-data/schema`, and expanding full rules only on phase entry or first `onboarding:ready` transition.

## Signal Contract (`SignalType`)
### Inputs:
- `workflow.configure` (`WorkflowState`)
- `workflow.transition` (`WorkflowState`)
- `workflow.reset` (`{ language?, input? }`)

### Outputs:
- `workflow.state` (`WorkflowState`)
- `workflow.error` (`{ operation, message }`)

## States, Deterministic Validator (`validateWorkflowTransition`) & State-Scoped WebMCP Tools
- **`onboarding`** → `transitionTo: ['navigate']`: Tool `save_requirements` (`user-data.call`; saved values are already surfaced in `input.saved`). Validator gate: `canStartNavigatingFromOnboarding(input.requirements, priorGateBlocked).allowed` — complete minimums OR zone present with `<= 1` missing (or `<= 2` after `priorGateBlocked`), moving directly to `navigate` with `stateUpdate.navigationContext` populated.
- **`navigate`** → `transitionTo: ['onboarding', 'interaction', 'analyze']`: Tools `DEFAULT_NAVIGATION_TOOLS` (`navigation.call`: live `get_tabs`, `get_active_tab`, `get_windows`, `get_current_window`, `get_navigation_history`, `search`, `navigate`, `open_tab`, `close_tab`, `focus_tab`, `back`, `forward`, `reload`, `duplicate_tab`, `group_tabs`, `open_window`, `focus_window`, `close_window`) + transversal `save_requirements` (`user-data.call`). Returning to `onboarding` is always allowed without an active page when the user cancels navigation (`stateUpdate.navigationContext: 'cancel'`); `interaction`/`analyze` require an active loaded web page (`activePageTitle`).
- **`interaction`** → `transitionTo: ['navigate', 'analyze']`: Tools `DEFAULT_PAGE_INTERACTION_TOOLS` (`page-interaction.call`) + transversal `save_requirements`, `get_requirements` (`user-data.call`). Validator gate for `analyze`: active loaded web page (`activePageTitle`).
- **`analyze`** → `transitionTo: ['results', 'navigate']`: Tools `inspect_page` (`page-interaction.call`) + `query_properties`, `get_requirements`, `query_advisor_knowledge`, `query_appointments`, `query_favorite_pages` (`user-data.call`). Validator gate for `results`: `updateSource === 'system'`; returning to `navigate` is allowed for explicit user cancellation/redirection.
- **`results`** → `transitionTo: ['navigate', 'interaction']`: Tools `build_user_report`, `save_property`, `save_appointment`, `save_favorite_page`, `save_user_data`, `save_requirements`, `get_requirements` (`user-data.call`). Returning to `onboarding` is reserved for explicit `workflow.reset` (new search from scratch) or cancelling from `navigate`.

## Invariants
- Zero class fields (`UCA_NO_INSTANCE_FIELDS`), `1 Handler = 1 Pulso` (`stateEventId`, `errorEventId`), `Single Return`, zero functions in `constants.mts` (`CONSTANTS_NO_LOGIC`), and 100% English source code (`CODE_IN_ENGLISH`).
