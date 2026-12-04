# ExtensionBridge (`@nhiko/capability-extension-bridge`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `extension-bridge`
- **Package**: `@nhiko/capability-extension-bridge`
- **Scopes**: Pages (`./pages`), `./constants`, `./schema`, `./types`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/pages/index.mts`
- **AIM**: Detectar la plataforma del visitante (`desktop` | `ios` | `android`), dominio/idioma (`nhiko.com`/`nhiko.app` → `es`, `nhiko.uk` → `en`), ruta (`/privacy`) y consultar o disparar actualizaciones de la extensión Nhiko vía `chrome.runtime.sendMessage(extensionId)`.

## Signal Contract (`SignalType`)
### Inputs
- `extension-bridge.probe` (`handleProbe`): Detecta plataforma, dominio y consulta estado de la extensión.
- `extension-bridge.check-update` (`handleCheckUpdate`): Consulta `nhiko.check-update` (`requestUpdateCheck()`).
- `extension-bridge.apply-update` (`handleApplyUpdate`): Envía `nhiko.apply-update` (`chrome.runtime.reload()`).
- `extension-bridge.open-app` (`handleOpenApp`): Envía `nhiko.open-app` para enfocar/abrir Nhiko en Chrome.

### Outputs
- `extension-bridge.status`: `{ platform, extensionState, currentVersion?, availableVersion?, domain, language, initialView, extensionConfigured }`
- `extension-bridge.reloading`: `{ reloading: boolean, targetVersion?: string }`
- `extension-bridge.opened`: `{ opened: boolean }`
- `extension-bridge.error`: `{ operation: string, message: string }`

## Mandatory Invariants
- Zero mutable class fields (`CAPABILITY_NO_INSTANCE_FIELDS`), `Single Return`, `1 Handler = 1 Pulso` (`NO_MIX_UPDATE_AND_PULSE`), static `constants.mts`/`schema.mts`/`types.mts`.
- Emite `extension-bridge.status` automáticamente tras `onInnervated()` vía `queueMicrotask`.
- Cuando `chrome.runtime` no está disponible (p. ej. Safari, móvil o sin `NHIKO_EXTENSION_ID`) responde de forma segura con `extensionState: 'not_installed'`.
