# Firebase AI (`@nhiko/capability-firebase-ai`)

- **Kind**: Capability (`Capability<FirebaseAiBody>`)
- **ID**: `firebase-ai` (Engine) / `offscreen-firebase-ai` (Offscreen)
- **Package**: `@nhiko/capability-firebase-ai`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/runtime.mts`, `src/base.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `firebase@^13.4.0`, `zod`
- **AIM**: Encapsular Firebase AI Logic (`firebase/ai`), Auth anónima compatible con Chrome MV3 (`firebase/auth/web-extension` + `inMemoryPersistence` compartida por `app.name` sin *polling* IndexedDB) y App Check seguro para MV3 (`CustomProvider` / modo debug sin reCAPTCHA remoto) para ejecutar inferencia híbrida (*on-device* + nube) y *tool calling* nativo (`functionDeclarations`) en `Offscreen` y `Engine`.

## Signal Contract (`SignalType`)
### Inputs:
- `SignalType.CONFIGURE` = `"firebase-ai.configure"` (`{ firebaseConfig, appName?, backend?: 'google-ai' | 'agent-platform', location?, appCheck?: { mode: 'none' | 'debug' | 'custom', debugToken?, tokenEndpoint?, headers?, isTokenAutoRefreshEnabled? }, auth?: { anonymous?: boolean }, useLimitedUseAppCheckTokens?, defaultModel?, fastModel?, defaultMode?, language?, requestId? }`)
- `SignalType.CHECK_AVAILABILITY` = `"firebase-ai.check-availability"` (`{ mode?, model?, language?, requestId? }`)
- `SignalType.INFER` = `"firebase-ai.infer"` (`{ prompt, systemInstruction?, history?, model?, mode?, temperature?, topK?, topP?, thinkingLevel?: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH', maxOutputTokens?, responseJsonSchema?, tools?, functionCallingMode?, allowedFunctionNames?, imageDataUrl?, language?, requestId? }`)
- `SignalType.STREAM` = `"firebase-ai.stream"` (mismo payload que `INFER`, emitiendo `ReadableStream<string>` incremental)
- `SignalType.ABORT` = `"firebase-ai.abort"` (`{ requestId?, reason? }`)
- `SignalType.DESTROY` = `"firebase-ai.destroy"` (`{ reason? }`)

### Outputs:
- `SignalType.READY` = `"firebase-ai.ready"` (`{ configured, backend, appName, uid, appCheckMode, defaultModel, defaultMode, requestId?, timestamp }`)
- `SignalType.AVAILABILITY` = `"firebase-ai.availability"` (`{ available, configured, online, onDeviceStatus, cloudReady, recommendedMode, requestId?, timestamp }`)
- `SignalType.INFERRED` = `"firebase-ai.inferred"` (`{ text, functionCalls, inferenceSource?, model, mode, usageMetadata?, requestId?, timestamp }`)
- `SignalType.STREAMED` = `"firebase-ai.streamed"` (`{ stream, streamId, model, mode, requestId?, timestamp }`)
- `SignalType.ABORTED` = `"firebase-ai.aborted"` (`{ abortedRequestIds, requestId?, reason?, timestamp }`)
- `SignalType.ERROR` = `"firebase-ai.error"` (`{ operation, message, code?, requestId?, timestamp }`)

## Implementation & Invariants
- **Cero variables de instancia en clase (`WeakMap`)**: Todas las instancias no serializables (`FirebaseApp`, `Auth`, `AppCheck`, `AI`, `AbortController`, `ReadableStream` pendientes) residen en `RUNTIME_MAP` (`WeakMap`) dentro de `src/runtime.mts`; `disposition.aim.body` (`FirebaseAiBody`) contiene únicamente estado serializable y contadores monotónicos (`availabilityEventId`, `readyEventId`, `inferredEventId`, `streamedEventId`, `abortedEventId`, `errorEventId`).
- **1 Handler = 1 Pulso y Cero `ON_DISPOSITION_UPDATE`**: Ningún handler ni runner llama a `this.pulse()`; toda emisión saliente se dispara exclusivamente en decoradores `@onDispositionChanged('<event>EventId')` dedicados que no mutan `disposition`.
- **Single Return y `CONSTANTS_NO_LOGIC`**: Todas las funciones y métodos mantienen un único punto de retorno, y `src/constants.mts` carece por completo de funciones.
- **Compatibilidad MV3 / Chrome Web Store**: Nunca importa `ReCaptchaV3Provider`, `ReCaptchaEnterpriseProvider` ni `firebase/auth` estándar; usa `firebase/auth/web-extension` (`initializeAuth` + `inMemoryPersistence` + `signInAnonymously` cacheado en `AUTH_PROMISE_BY_APP_NAME`) y `CustomProvider` en App Check con precalentamiento asíncrono no bloqueante de token (`getToken(appCheck)`), deduplicación de `firebase-ai.configure` duplicados en curso y telemetría de latencia (`ms`) + `usageMetadata` (`promptTokenCount`, `cachedContentTokenCount`, `thoughtsTokenCount`, `candidatesTokenCount`) en `executeFirebaseInfer` y `executeFirebaseStream`, evitando cargas remotas (`gstatic.com` / `_loadJS`) y timeouts de *polling* IndexedDB (`DB_TIMEOUT`).
- **Modo híbrido por defecto (`PREFER_IN_CLOUD`) y parámetros Gemini 3.x**: `defaultMode` es `prefer_in_cloud` por defecto (`HybridParams` con `inCloudParams` + `onDeviceParams` incluyendo `initialPrompts` y `responseConstraint` para fallback automático *on-device* en Chrome Gemini Nano ante fallos de red/offline), forzando automáticamente `InferenceMode.ONLY_IN_CLOUD` (`ModelParams` puro sin `onDeviceParams`) únicamente cuando existen `tools` (`functionDeclarations` nativas no soportadas por Chrome `ChromeAdapterImpl`). En modelos `gemini-3.*`, omite `temperature`/`topK`/`topP` (deprecados e ignorados en Gemini 3.x) y aplica `generationConfig.thinkingConfig = { thinkingLevel }` normalizado vía `resolveModelThinkingLevel()` (promoviendo automáticamente `MINIMAL` → `LOW` en modelos no-lite como `gemini-3.8-flash`, que solo admiten `LOW`/`MEDIUM`/`HIGH` y rechazan `MINIMAL` con HTTP 400). Registra trazas diferenciadas `⚡ on-device` vs `☁️ in-cloud` junto al modo y uso de tokens, registra errores de inferencia y streaming en consola con modelo y nivel de razonamiento antes de emitir `firebase-ai.error`, y aplica un watchdog de arranque de stream (`DEFAULT_FIREBASE_STREAM_START_TIMEOUT_MS = 8000 ms`) que aborta peticiones colgadas para habilitar el fallback automático local.
- **Adaptación automática de herramientas WebMCP**: `toGeminiFunctionDeclarations()` convierte descriptores `{ name, description, inputSchema }` (`DEFAULT_NAVIGATION_TOOLS`, `DEFAULT_DOM_TOOLS`, `DEFAULT_USER_DATA_TOOLS`) a `FunctionDeclaration` (`parameters: ObjectSchemaRequest`), limpiando palabras clave no soportadas (`additionalProperties`, `$schema`) y mapeando uniones `anyOf` con `null` a `nullable: true`.
