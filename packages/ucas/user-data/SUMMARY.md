# UserData UCA (`@nhiko/uca-user-data`)

- **Kind**: UCA (`Uca<UserDataBody>`)
- **ID**: `user-data` / `engine-user-data` (Engine) / `pages-user-data` (Pages)
- **Package**: `@nhiko/uca-user-data`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/base.mts`, `src/engine/index.mts`
- **Scopes**: Engine (`./engine`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - En Engine: `Communication` (`@nhiko/capability-communication/engine`) + `EngineStorage` (`@nhiko/capability-storage/engine`)
- **AIM**: Escritor autoritativo determinista en `chrome.storage.local` (`unlimitedStorage`) vía señales reactivas de `Storage` (`storage.get` / `storage.set` con cola FIFO, `0` `async`/`await` en UCA y `body: {}` inmune a `syncCatalog()`) y motor RAG local (`< 1 ms`, `0 ms` GPU, cero LLM propio) de los datos inmobiliarios del usuario (**pisos**, **citas**, **requisitos**, **perfil de contacto**, **páginas favoritas** y **base de conocimiento técnico/hipotecario**), exponiendo el catálogo canónico `DEFAULT_USER_DATA_TOOLS`, las definiciones mínimas `MINIMUM_REQUIREMENT_DEFINITIONS` / `evaluateMinimumRequirements`, y los helpers puros de grounding/resumen (`sanitizeGroundedSaveRequirementsArgs` con soporte de miles separados por espacio `300 000`, comparadores estrictos `más de N` / `menos de N`, grounding de `zones` contra el texto literal del usuario y descarte de `operation`/`replace` en confirmaciones puras sin verbos de compra/alquiler/inversión, y `summarizeUserDataResultPayload`) consumidos por `OffscreenAssistantUca`, `OffscreenBrainUca` y `OffscreenDispatcherUca`.

## Almacenamiento Particionado en `chrome.storage.local`
- `nhiko:user-data:requirements`, `nhiko:user-data:profile`, `nhiko:user-data:properties:index`, `nhiko:user-data:properties:detail:<id>`, `nhiko:user-data:appointments`, `nhiko:user-data:favorite-pages`, `nhiko:user-data:advisor-knowledge`.

## Catálogo Canónico de Herramientas (`DEFAULT_USER_DATA_TOOLS` / `USER_DATA_ENUMS.UserDataToolName`)
OWNER único de las 12 herramientas del dominio `userData` con descriptores estándar WebMCP `{ name, description, inputSchema, annotations }`:
1. `save_requirements`, `save_user_data`, `get_requirements`
2. `save_property` (con soporte de `hasGarage`, valoración manual `rating` 1..5, `notes` y cálculo automático de `matchScore`/`matchStars` vía `@nhiko/capability-side-panel/scoring`, abriendo automáticamente el panel lateral de pisos guardados), `query_properties` (más `user-data.ingest-listings` preservando `rating`/`matchScore`/`matchStars`/`notes` previos)
3. `save_appointment`, `query_appointments`
4. `save_favorite_page`, `query_favorite_pages`
5. `build_user_report`
6. `query_advisor_knowledge`, `save_advisor_knowledge`

## Signal Contract (`SignalType`)
- **Inputs**:
  - Engine/Base: `user-data.save-requirements`, `user-data.save-user-data`, `user-data.get-requirements`, `user-data.save-property`, `user-data.ingest-listings`, `user-data.query-properties`, `user-data.save-appointment`, `user-data.query-appointments`, `user-data.save-favorite-page`, `user-data.query-favorite-pages`, `user-data.build-report`, `user-data.query-advisor-knowledge`, `user-data.save-advisor-knowledge`, `user-data.call`, `communication.changed`
- **Outputs**: `user-data.result`, `user-data.snapshot`, `user-data.error`, `communication.set` (including `user-data.tools` published on `EngineUserDataUca.onReady()` via `buildUserDataToolsCatalog()`)
- **Invariants**: Código y enums canónicos 100% en inglés, resúmenes de usuario localizados al idioma de la sesión (`formatRequirementsSummary`), cero variables de clase, `Single Return`, `1 Handler = 1 Pulso` estricto y `constants.mts` 100% libre de funciones.
