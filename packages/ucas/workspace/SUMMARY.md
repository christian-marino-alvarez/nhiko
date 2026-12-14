# Workspace UCA (`@nhiko/uca-workspace`)

- **Kind**: UCA (`Uca<WorkspaceBody>`)
- **ID**: `workspace` (`WorkspaceUca`)
- **Package**: `@nhiko/uca-workspace`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/styles.mts`, `src/helpers.mts`, `src/event-helpers.mts`, `src/patch-helpers.mts`, `src/render-properties.mts`, `src/render-appointments.mts`, `src/render-history.mts`, `src/render-privacy.mts`, `src/renderer.mts`, `src/pages/index.mts`
- **Scopes**: Pages (`./pages`), Shared (`./constants`, `./schema`, `./types`, `./helpers`, `./renderer`, `./styles`) — no `src/index.mts`
- **AIM**: Orchestrate Nhiko's full-tab Workspace UI inside `#workspace-root` across 5 tabs (`Mis pisos`, `Citas`, `Historial de navegación`, `Datos personales`, `Datos sensibles`) using Nhiko's authentic Pages UI stack (`Css`, `Material`, `WebComponent`, `Picture`, `Heading`, `Paragraph`) with zero direct DOM, Chrome API, or async/timer access.
- **Catalogs**:
  - `Css` (`@nhiko/capability-css/pages`)
  - `Material` (`@nhiko/capability-material/pages`)
  - `WebComponent` (`@nhiko/capability-web-component/pages`)
  - `Picture` (`@nhiko/uca-picture/pages`)
  - `Heading` (`@nhiko/uca-heading/pages`)
  - `Paragraph` (`@nhiko/uca-paragraph/pages`)

## Signal Contract (`SignalType`)
### Inputs:
- `workspace.render`: `{ storageEntries, bookmarksState?, enginesStatus?, initialTab?, initialPropertyId?, language? }` (`enginesStatus` includes `logsCount`)
- `workspace.hash-changed`: `{ tab?, propertyId? }`
- `workspace.toast-show`: `{ message }`
- Catalog child lifecycle & interaction inputs: `style.{mounted,applied,error}`, `material.{provided,error}`, `component.{rendered,updated,event,error}`, `picture.{created,error}`, `heading.{created,error}`, `paragraph.{created,error}`

### Outputs:
- `workspace.rendered`: `{ tab, propertyCount, timestamp }`
- `workspace.property-action`: `{ type: 'rate' | 'remove' | 'add-note' | 'delete-note', propertyId, rating?, noteId?, noteTag?, noteText?, timestamp }`
- `workspace.appointment-action`: `{ type: 'create' | 'toggle-completed' | 'delete', appointmentId?, propertyId?, propertyTitle?, date?, time?, contact?, address?, notes?, completed?, timestamp }`
- `workspace.history-action`: `{ type: 'delete-entry' | 'clear-all', entryId?, url?, timestamp }`
- `workspace.profile-action`: `{ type: 'update-name' | 'remove-requirement-chip' | 'clear-requirements', name?, requirementField?, requirementValue?, timestamp }`
- `workspace.storage-action`: `{ type: 'delete-key' | 'wipe-all', key?, includeEmbeddings?, includeCacheModels?, includeBookmarks?, timestamp }`
- `workspace.bookmarks-action`: `{ type: 'request-permission' | 'sync-all', timestamp }`
- `workspace.utility-action`: `{ type: 'copy-text' | 'download-json' | 'inspect-engines' | 'replace-hash' | 'download-logs' | 'clear-logs', text?, filename?, rawJson?, hash?, toastMessage?, timestamp }`
- Catalog child commands: `style.{mount,apply}`, `material.query`, `component.{render,update}`, `picture.render`, `heading.render`, `paragraph.render`

## Invariants
- **2-Tier Hybrid M3 Composition**: Tier 1 mounts M3 root tokens (`style.mount`), viewport spatial model (`material.query`), scoped CSS (`style.apply` on `workspace-styles` without `:root` overrides), `#workspace-shell`, brand `Picture` (`workspace-logo` with official geometric `nh` squircle SVG), brand `Heading` (`workspace-title`), brand `Paragraph` (`workspace-subtitle`), and initial delegated `WebComponent` slots (`workspace-nav-slot`, `workspace-content-slot`). Tier 2 performs incremental `component.update` cycles with `delegate: true`, `preserveFocus: true`, and `[data-form-scope]` extraction (`note`, `appointment`, `profile`). Personal Data tab renders the 5-engine transparency map plus the Diagnostic Logs card (`enginesStatus.logsCount`, `download-logs` → `logs.txt`, and conditional `clear-logs` when `logsCount > 0`).
- **Pure CSS Auto-Fading Toasts**: `workspace.toast-show` increments `toastId` and records `toastExpiresAt` (`+2600 ms`) in disposition, triggering content `component.update` alternating `.nh-toast-anim-a` / `.nh-toast-anim-b` (`nh-toast-fade-a` / `nh-toast-fade-b` `2.6s ease-out forwards` to `opacity: 0; pointer-events: none`). Expired toasts are pruned (`toastMessage: null`, `toastExpiresAt: undefined`) on subsequent render/event/hash updates so they never replay, and `[data-action="dismiss-toast"]` clears them immediately inside `WorkspaceUca` (zero `workspace.toast-clear` signal, zero `setTimeout`).
- **Strict UCA Purity**: Empty child disposition body (`{} as WorkspaceBody`), zero class instance fields (`UCA_NO_INSTANCE_FIELDS`), zero direct DOM/Chrome/async/timer calls, `1 Handler = 1 Pulso` (`NO_MIX_UPDATE_AND_PULSE`, `ON_DISPOSITION_UPDATE`), zero `*EventId` counters (`@onDispositionEqual` on `bootPhase` + `@onDispositionPresent` on semantic `pending*` slots), `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`, zero inline `style="..."`, `CONSTANTS_NO_LOGIC`, `SCHEMA_NO_LOGIC`, `TYPES_NO_LOGIC`, and language-agnostic portal derivation via `@nhiko/capability-side-panel/helpers`.
