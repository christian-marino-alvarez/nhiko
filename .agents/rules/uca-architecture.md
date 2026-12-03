---
trigger: always_on
---

# Arquitectura UCA de Nhiko (`@christian-marino-alvarez/uca-core`)

Estas reglas definen la taxonomía ontológica, los dominios de ejecución, la comunicación interna/externa y las invariantes estructurales de toda la arquitectura de Nhiko.

---

## 1. Taxonomía Ontológica (3 Niveles)

### 1.1 Capability Primitiva (`packages/capabilities/*`, `extends Capability<Body>`)
- **Rol**: hoja atómica mecánica o adaptador puro hacia APIs nativas del navegador (`chrome.tabs`, `chrome.windows`, `chrome.storage`, `chrome.scripting`, DOM, Web Audio, Web Speech, Document PiP, `LanguageModel`, Firebase AI, Web Workers) o motores deterministas 0-LLM (`TaskContext`, `TaskPlanner`, `TaskInterpreter`, `SessionMemory`).
- **Reglas estrictas**:
  - **Sin `catalog()`**: una Capability primitiva es nodo terminal; **si un componente cataloga otra Capability (incluida `Communication`) o UCA, ES ontológicamente una UCA, nunca una Capability**.
  - **Fachada delgada (Thin Facade)**: encapsula únicamente la mecánica de su API/algoritmo sin lógica de orquestación ni control conversacional de alto nivel.
  - **Único lugar permitido para I/O asíncrono**: solo las Capabilities pueden usar `async`/`await`, `Promise`, `setTimeout`/`setInterval`, `queueMicrotask`, Web Streams/Workers o APIs directas `chrome.*` y DOM.
  - **Arranque**: si requiere autodetección inicial, usar `protected override onInnervated(): void` (emitiendo su señal inicial con `queueMicrotask` cuando dependa de hermanas ya inervadas).
  - **Estado**: estado reactivo en `disposition.aim.body`; referencias vivas no serializables en `WeakMap` de módulo (`CAPABILITY_NO_INSTANCE_FIELDS`).

### 1.2 UCA (`packages/ucas/*`, `extends Uca<Body>`)
- **Rol**: Unidad Cognitiva Autónoma / órgano de dominio que orquesta Capabilities y/o sub-UCAs mediante señales reactivas declarativas (`disposition`).
- **Reglas estrictas**:
  - Declara sus dependencias explícitamente en `protected override catalog(): Cooky` vía `this.addToCatalog(...)`.
  - **Cero acceso directo** a `chrome.*`, `browser.*`, DOM (`document`/`window`), `LanguageModel`, `async`/`await`, `Promise` o timers (`UCA_NO_DIRECT_CHROME_API`, `UCA_NO_ASYNC_OR_TIMER`).
  - **Cero `handleInnervated()` y cero `DispositionSignal.INNERVATED`** en `reactTo` / `inputs` (`UCA_NO_HANDLE_INNERVATED`). El cableado al inervarte lo gestiona internamente `uca-core`.
  - **Body vacío en UCAs hijas (`UCA_CHILD_NON_EMPTY_BODY`)**: salvo las UCAs raíz (`AppUca`, `PageAppUca`, `AssistantUca`, `OffscreenAssistantUca`), toda UCA debe declarar `disposition.aim.body: {} as Body` para evitar resets por `syncCatalog()`.
  - En `handleUpdated()`, distinguir actualizaciones propias (`!source || source === this.id`) de sincronizaciones de un padre (`source: parent.id`).

### 1.3 UCA como Capability (Composición Jerárquica)
- Cualquier UCA puede ser catalogada dentro de `catalog(): Cooky` de una UCA superior, actuando para el padre como una **Capability compuesta de alto nivel** accesible exclusivamente por contrato de señales:
  - Ejemplo Offscreen: `OffscreenAssistantUca` cataloga `OffscreenLlmUca`, `OffscreenHearingUca`, `OffscreenVoiceUca`, `OffscreenBrainUca`; a su vez `OffscreenBrainUca` cataloga `OffscreenLlmUca`, `OffscreenDispatcherUca` y `OffscreenNavigationUca`.
  - Ejemplo Pages: `PageAppUca` cataloga `OnboardingUca`, `SetupUca`, `ExploreUca`, `PagesAssistantUca`; y las UCAs de vista catalogan UCAs Web (`Card`, `Picture`, `Heading`, `Paragraph`, `Action`).
- **Encapsulación absoluta**: el padre **nunca** accede a estado interno, métodos privados ni sub-capabilities internas de una UCA catalogada como capability; solo le envía señales declaradas en `inputs` y reacciona a sus `outputs`.

### 1.4 Invariantes de Orquestación N-Pasos y Dedupe Agnóstico
- **Secuencias y paralelismo por metadatos estructurales**: `OffscreenBrainUca` y `TaskPlanner` nunca deben depender de casos especiales ni nombres de UI concretos (carruseles, pestañas o comandos por idioma). Deduplicar únicamente llamadas idempotentes declaradas (`save_*`, `navigate`, `search`), preservando el orden exacto y la repetibilidad de pasos iterativos o secuenciales (`delayMs` / `BRAIN_SEQUENTIAL_VISUAL_STEP_DELAY_MS` entre acciones DOM visuales).
- **Invalidación de dedupe agnóstica de herramienta**: Al recibir `navigation.page-changed` con `source === 'assisted'` y `url`, `OffscreenBrainUca` debe invalidar `recentAutoSummarizedPageKeys` y `lastAutoSummarizedPageKey` para esa URL canónica, garantizando resumen en navegaciones explícitas sin reactivar reemisiones pasivas ni acoplarse a tool names.

### 1.5 Invariantes de Pipeline de Voz Half-Duplex (`Hearing` / `SemanticTurn` / `Assistant`)
- **Reset completo en barge-in**: `HearingUca.handleVadBargeIn` debe emitir `silero-vad.set-mode { ttsActive: false }` además de actualizar su estado local, para devolver al Worker ONNX el umbral normal de escucha.
- **Aceleración reactiva post-TTS**: Si `SemanticTurn.handleVadSpeechStart` detecta fonación humana mientras existe un `resumeTimer` pendiente tras TTS (`isWebSpeechSuspended`), debe cancelarlo al instante y emitir `semantic-turn.resume-ready` sin agotar la espera de reverberación.
- **Protección de respuestas cortas**:
  - `EchoCancelTransformer` post-TTS solo descarta eco residual si el texto tiene `>= 4` palabras y coincide con la última locución emitida (nunca frases cortas de 2–3 palabras).
  - `OffscreenAssistantUca.isTrailingSttEcho` solo filtra repeticiones dentro de `2000 ms` cuando `status === 'thinking'` (turno aún sin respuesta del asistente).
  - `createHearingLlmPromptTransform` debe usar `chunk.accumulated` como respaldo en `isFinal` si `delta` llega vacío tras un reset de turno.

---

## 2. Dominios de Ejecución (Scopes MV3)

- **Prohibido `src/index.mts` genérico**: toda UCA o Capability separa sus puntos de entrada por ámbito de ejecución y los exporta explícitamente en `package.json`:
  - `./engine` (`src/engine/index.mts`): Service Worker.
  - `./engine/offscreen` (`src/engine/offscreen.mts`): Offscreen Document.
  - `./pages` (`src/pages/index.mts`): Extension Pages / Document PiP.
  - `./shards` (`src/shards/index.mts`): Content Scripts inyectados en pestañas web.
  - Compartidos puros: `./constants`, `./schema`, `./types`.

---

## 3. Comunicación dentro del Mismo Dominio (Mismo Ámbito / Árbol de Inervación)

Cuando dos componentes viven en el **mismo ámbito de ejecución y árbol de inervación** (p. ej. `OffscreenBrainUca` ↔ `OffscreenDispatcherUca` ↔ `OffscreenNavigationUca`, o `PageAppUca` ↔ `SetupUca`):

1. **Canal único (`uca-core` signal bus)**:
   - Emisor pulsa `this.pulse(SignalType.*, payload)` hacia una señal declarada en `disposition.outputs`.
   - Receptor declara exactamente la misma señal en `disposition.reactTo` **y** en `disposition.inputs` con su método `handler` (`UCA_REACTTO_INPUTS_MISMATCH`).
2. **Prohibido Handler-Router (Handlers independientes por señal)**:
   - Un handler **no debe** actuar como router discriminando internamente múltiples dominios con `if`/`switch` sobre `tool` o `domain`.
   - Cada dominio con lógica diferenciada debe emitir **su propia señal semántica** y tener **su propio handler independiente** en `disposition.inputs`:
     - ✅ `dispatcher.user-data.completed` → `handleUserDataCompleted`
     - ✅ `dispatcher.completed` → `handleDispatcherCompleted`
     - ✅ `navigation.completed` → `handleNavigationCompleted`
     - ❌ Un único `handleDispatcherCompleted` ramificando lógica de `UserData`, `Navigation` e `InteractionPage`.
3. **Causalidad Reactiva Estricta**:
   - **`1 Handler = 1 Pulso` (`MULTI_PULSE`)**: ningún método o handler puede emitir más de un `this.pulse(...)` en una misma ruta de ejecución.
   - **`NO_MIX_UPDATE_AND_PULSE`**: ningún método puede llamar a `this.updateDisposition(...)` y `this.pulse(...)` en la misma ruta. Los handlers de entrada actualizan el estado vía `this.updateDisposition(...)` (o reenvían 1 pulso directo sin mutar estado).
   - **`ON_DISPOSITION_UPDATE`**: los métodos decorados con `@onDisposition*` tienen **prohibido** llamar a `this.updateDisposition(...)`; su único propósito es validar condiciones/contadores (`*EventId`) y emitir **1 solo `this.pulse(...)`**.
   - **Decoradores oficiales (`@christian-marino-alvarez/uca-core`)**: `@onDispositionChanged`, `@onDispositionEqual`, `@onDispositionPresent`, `@onDispositionAbsent`, `@onDispositionGreater`, `@onDispositionLess`, `@onDispositionBetween`, `@onDispositionUp`, `@onDispositionDown`.

---

## 4. Comunicación entre Dominios Distintos (Cross-Domain / Cross-Context)

Cuando dos componentes pertenecen a **contextos MV3 distintos** (`Engine` Service Worker ↔ `Offscreen` ↔ `Pages` ↔ `Shards`) o a **árboles desacoplados que no se inervan directamente** (p. ej. `EngineUserDataUca` / `EngineInteractionPage` / `EngineSidePanel` ↔ `OffscreenDispatcherUca`):

1. **Prohibido mensajería ad-hoc**: nunca usar `chrome.runtime.sendMessage`, `window.postMessage` ni suscripciones manuales `Communication.addSignalListener`.
2. **Puente obligatorio `@nhiko/capability-communication` (`Communication`)**:
   - Ambas partes catalogan `Communication` (si es Capability que necesita puente cross-context, debe promoverse a UCA para poder catalogarla).
   - **Emisor**: actualiza estado (`pending*` + `*EventId`) con `this.updateDisposition(...)` y desde `@onDispositionChanged` emite `this.pulse(CommunicationSignalType.SET, { event, value })` sobre Chrome Session Storage (`TRUSTED_AND_UNTRUSTED_CONTEXTS`).
   - **Receptor**: incluye `CommunicationSignalType.CHANGED` en `reactTo`/`inputs` y delega en métodos decorados con `@onStorageChanged(EVENT)` (desde `@nhiko/capability-communication/decorators`), que desenvuelven el evento y ejecutan su propio `this.updateDisposition(...)`.
   - **Lectura bajo demanda**: usar `CommunicationSignalType.GET` y procesar el snapshot en el evento correspondiente.
3. **Descubrimiento dinámico de herramientas entre dominios**:
   - Cada dueño de dominio (`EngineNavigationUca`, `EngineUserDataUca`, `EngineInteractionPage`, `EngineSidePanel`) publica su catálogo `*.tools` vía `Communication`. Los consumidores (`OffscreenBrainUca`) hidratan `domainTools` dinámicamente sin duplicar listas de tools.
4. **Persistencia durable compartida**:
   - Toda lectura/escritura persistente en `chrome.storage.local` pasa exclusivamente por `@nhiko/capability-storage` (`storage.get`, `storage.set`, `storage.changed` con cola FIFO), nunca invocando `chrome.storage` desde UCAs.
5. **Excepción declarada: Sibling Communication Bridge en Capabilities hoja**:
   - Una Capability hoja (`packages/capabilities/*`) que ya actúa como nodo terminal en Service Worker u Offscreen (`EngineInteractionPage`, `EngineSidePanel`, `OffscreenPromptApi`) **tiene prohibido catalogar `@nhiko/capability-communication`** (pues catalogar otra Capability la convertiría ontológicamente en UCA).
   - Cuando necesite reaccionar directamente a eventos cross-domain (`chrome.storage.session`), utiliza exclusivamente la convención `@onStorageChanged` + adaptador de sesión en `src/engine/`, mientras el registro y coordinación cross-domain de alto nivel sigue gobernado por sus UCAs padre (`AppUca`, `OffscreenAssistantUca`).

---

## 5. Contratos y Protocolo `SUMMARY-FIRST`

- Todo paquete bajo `packages/ucas/*` y `packages/capabilities/*` **debe** tener su `SUMMARY.md` actualizado y estar enlazado en [SUMMARIES.md](file:///Users/milos/Documents/workspace/nhiko/SUMMARIES.md) (`MISSING_SUMMARY_MD`, `MISSING_IN_MASTER_SUMMARIES`).
- Antes de leer o modificar archivos `.mts`, consultar primero `SUMMARIES.md` y el `SUMMARY.md` del paquete afectado para conocer el contrato exacto sin acoplarse a detalles internos de otros dominios.
- Siempre que cambien `inputs`, `outputs` o invariantes de una UCA o Capability, actualizar su `SUMMARY.md` y `SUMMARIES.md` en el mismo cambio.
