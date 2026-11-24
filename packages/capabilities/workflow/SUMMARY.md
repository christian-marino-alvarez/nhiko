# Workflow Capability (`@nhiko/capability-workflow`)

- **Kind**: Capability (`Capability<WorkflowBody>`)
- **ID**: `workflow`
- **Package**: `@nhiko/capability-workflow`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Pure gated workflow state machine (`WorkflowState -> WorkflowState`) across the 5 canonical states (`speech | navigate | interaction | analyze | results`) modeled on the simplified `agentic-workflow` key:value + reference contract (`{ current, input, objective, mandatorySteps, gates: { success, fail }, tools: Record<name, description>, output, outputSpec, transitionTo }`, zero `gatesMet`, zero `missing?`/`enums?` root fields, zero inline examples), exposing external `WORKFLOW_ENUMS` (`formatEnumsForPrompt`) so Zod enum fields render by enum type name (`WorkflowState`, `[WorkflowState]`), chaining `output(A) -> input(B)` across transitions, validating configurable `SPEECH_MINIMUM_REQUIREMENTS` deterministically into `input.missing` via `evaluateSpeechMinimumRequirements`, and providing Zod/JSON-Schema compact prompt formatters (`formatZodSchemaDescriptionsForPrompt`, `formatJsonSchemaTemplateForPrompt`).

## Signal Contract (`SignalType`)
### Inputs:
- `workflow.configure` (`WorkflowState`)
- `workflow.transition` (`WorkflowState`)
- `workflow.reset` (`{ language?, input? }`)

### Outputs:
- `workflow.state` (`WorkflowState`)
- `workflow.error` (`{ operation, message }`)

## States, Deterministic Validator (`validateWorkflowTransition`) & State-Scoped WebMCP Tools
- **`speech`** → `transitionTo: ['navigate']`: Tools `save_requirements`, `get_requirements` (`user-data.call`). Validator gate: `evaluateSpeechMinimumRequirements(input.requirements).complete` (`input.missing` absent).
- **`navigate`** → `transitionTo: ['interaction', 'analyze']`: Tools `DEFAULT_NAVIGATION_TOOLS` (`navigation.call`) + transversal `save_requirements`, `get_requirements` (`user-data.call`). Validator gate for `interaction`/`analyze`: active loaded web page (`activePageTitle`).
- **`interaction`** → `transitionTo: ['navigate', 'analyze']`: Tools `DEFAULT_PAGE_INTERACTION_TOOLS` (`page-interaction.call`) + transversal `save_requirements`, `get_requirements` (`user-data.call`). Validator gate for `analyze`: active loaded web page (`activePageTitle`).
- **`analyze`** → `transitionTo: ['results']`: Tools `inspect_page` (`page-interaction.call`) + `query_properties`, `get_requirements`, `query_advisor_knowledge`, `query_appointments`, `query_favorite_pages` (`user-data.call`). Validator gate: `updateSource === 'system'`.
- **`results`** → `transitionTo: ['navigate', 'interaction']`: Tools `build_user_report`, `save_property`, `save_appointment`, `save_favorite_page`, `save_user_data`, `save_requirements`, `get_requirements` (`user-data.call`). Returning to `speech` is reserved for explicit `workflow.reset` (new search from scratch).

## Invariants
- Zero class fields (`UCA_NO_INSTANCE_FIELDS`), `1 Handler = 1 Pulso` (`stateEventId`, `errorEventId`), `Single Return`, zero functions in `constants.mts` (`CONSTANTS_NO_LOGIC`), and 100% English source code (`CODE_IN_ENGLISH`).
