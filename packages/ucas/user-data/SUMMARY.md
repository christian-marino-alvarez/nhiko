# UserData UCA (`@nhiko/uca-user-data`)

- **Kind**: UCA (`Uca<UserDataBody>`)
- **ID**: `user-data` / `engine-user-data` (Engine) / `offscreen-user-data` (Offscreen) / `pages-user-data` (Pages)
- **Package**: `@nhiko/uca-user-data`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/base.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`, `src/index.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**: `Communication` (`@nhiko/capability-communication`) + `Storage` (`@nhiko/capability-storage`)
- **AIM**: Recolectar, estructurar, persistir en `chrome.storage.local` (`unlimitedStorage`) y consultar en modo RAG determinista (`< 1 ms`, `0 ms` GPU) los datos inmobiliarios del usuario: **pisos**, **citas**, **requisitos** y **páginas favoritas**.

## Almacenamiento Particionado en `chrome.storage.local`
- `nhiko:user-data:requirements`: Objeto estructurado `UserRequirements` (`operation`, `propertyTypes`, `zones`, `minPrice`, `maxPrice`, `minRooms`, `minBathrooms`, `minAreaM2`, `mustHave`, `dealBreakers`, `lifestyleNotes`).
- `nhiko:user-data:profile`: Perfil y datos de contacto del usuario `UserProfile` (`name`, `phone`, `email`, `notes`, `updatedAt`).
- `nhiko:user-data:properties:index`: Tabla plana compacta `UserPropertySummary[]` (`id`, `url`, `title`, `portal`, `zone`, `price`, `rooms`, `bathrooms`, `areaM2`, `floor`, `hasElevator`, `hasTerrace`, `isExterior`, `status`: `'seen' | 'favorite' | 'comparing' | 'visited' | 'discarded'`).
- `nhiko:user-data:properties:detail:<id>`: Carga *lazy* por clave de fichas completas (`description`, `detailsText`, `pros`, `cons`, `notes`, `contactName`, `contactPhone`, `agency`).
- `nhiko:user-data:appointments`: Agenda estructurada `UserAppointment[]` (`propertyTitle`, `date`, `time`, `address`, `zone`, `agency`, `contactName`, `contactPhone`, `status`: `'scheduled' | 'completed' | 'cancelled'`, `notes`).
- `nhiko:user-data:favorite-pages`: Marcadores y búsquedas favoritas `UserFavoritePage[]` (`url`, `title`, `portal`, `category`, `tags`, `notes`).
- `nhiko:user-data:advisor-knowledge`: Base RAG técnica, tasación, hipotecas, Euríbor, macroeconomía y fuentes oficiales (`DEFAULT_ADVISOR_KNOWLEDGE`: Banco de España, INE, Catastro, Registradores, checklist de fontanería/electricidad/fachada/ITE/ascensor/altura/servicios y reglas de tasación ECO/805/2003).

## Catálogo Canónico de Herramientas (`DEFAULT_USER_DATA_TOOLS`)
OWNER único de las herramientas del dominio `userData` con descriptores estándar WebMCP `{ name, description, inputSchema, annotations }` (12 herramientas en `es` / `en`):
1. `save_requirements` / `save_user_data` / `get_requirements`
2. `save_property` / `query_properties` (además de `user-data.ingest-listings` para indexar listados visibles en `0 ms` de GPU)
3. `save_appointment` / `query_appointments`
4. `save_favorite_page` / `query_favorite_pages`
5. `build_user_report` (informe cruzado determinista de requisitos, candidatos, citas y favoritos)
6. `query_advisor_knowledge` / `save_advisor_knowledge` (RAG determinista de tasación, inspección técnica, hipotecas, Euríbor, macroeconomía y fuentes oficiales)

## Signal Contract (`SignalType`)
- **Inputs**: `user-data.save-requirements`, `user-data.save-user-data`, `user-data.get-requirements`, `user-data.save-property`, `user-data.ingest-listings`, `user-data.query-properties`, `user-data.save-appointment`, `user-data.query-appointments`, `user-data.save-favorite-page`, `user-data.query-favorite-pages`, `user-data.build-report`, `user-data.query-advisor-knowledge`, `user-data.save-advisor-knowledge`, `user-data.call`, `communication.changed`
- **Outputs**: `user-data.result`, `user-data.snapshot`, `user-data.error`, `communication.set`
- **Invariants**: Código y enums canónicos 100% en inglés (`operation`: `'buy' | 'rent' | 'new_build' | 'investment'`, `buildingType`: `'new_build' | 'resale' | 'indifferent'`, `constructionPhase`: `'off_plan' | 'under_construction' | 'key_ready'`, `condition`: `'renovated' | 'good' | 'needs_renovation'`), resúmenes de usuario localizados al idioma de la sesión (`formatRequirementsSummary(req, language)` vía tabla pura `USER_REQUIREMENTS_LABELS_BY_LANGUAGE`), cero variables de clase, Single Return, 1 Handler = 1 Pulso estricto (`resultEventId`, `snapshotEventId`, `errorEventId`) y `constants.mts` 100% libre de funciones.
