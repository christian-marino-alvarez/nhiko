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

### 1.6 Prompts Abstractos y Cero Locuciones Hardcodeadas (`ASSISTANT_ABSTRACT_PROMPTS_NO_HARDCODED_SPEECH`)
- **Máxima abstracción en prompts conversacionales**: Toda locución del asistente (saludos, bienvenida tras `runtime.updated` o recarga en desarrollo, apertura/recuperación de sesión PiP, comentarios de navegación o preguntas de continuidad) **DEBE** generarse mediante **prompts abstractos y agnósticos de idioma** alimentados con el estado real (`requirements`, `navigationSession` y su histórico, `sessionSummary`), **nunca** mediante frases conversacionales hardcodeadas ni flujos deterministas de texto fijo.
- **Recuperación tras actualización o recarga**: Ante `runtime.updated` o reinstalación/recarga en desarrollo con configuración previa completada, el asistente **no debe volver a presentarse** ni disparar locuciones hardcodeadas de carga; debe saludar brevemente, revisar los datos guardados y el histórico de navegación (`navigationSession.history`) y preguntar de forma natural si el usuario desea retomar la búsqueda/sesión anterior o empezar una nueva.
- **Única excepción permitida**: Fallbacks mínimos de emergencia cuando no exista ningún modelo LLM disponible (p. ej. pérdida total de conexión o fallo irrecuperable de inferencia).

### 1.7 Interfaz Nativa de Extension Pages (`PAGES_UI_MUST_USE_MATERIAL_CSS_WEBCOMPONENT`)
- **Stack obligatorio de UI en Extension Pages**: Toda vista de interfaz dentro de Extension Pages (`app/pages`, `app/workspace`) **DEBE** implementarse como una **UCA** bajo la autoría de `interaction-specialist`, componiendo `@nhiko/capability-css` (`style.mount`, `style.apply`), `@nhiko/capability-material` (`material.query`, `material.resolve`), `@nhiko/capability-web-component` (`component.render`, `component.update`, `component.event`) y las UCAs UI Material 3 existentes (`Card`, `Picture`, `Heading`, `Paragraph`, `Action`). Queda estrictamente prohibido construir vistas de Extension Pages como Capabilities monolíticas con `innerHTML` directo o CSS `:root` duplicado.
- **Excepciones acotadas válidas**:
  - Drawers Shadow DOM inyectados en pestañas web de terceros (`EngineSidePanel` / `drawer-script.mts`).
  - La ventana flotante aislada `DocumentPip` (`@nhiko/capability-document-pip`).
  - Capabilities hoja puras de I/O de navegador sin renderizado DOM (`LocalEngines`, `Bookmarks`, `Storage`, `Media`).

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
   - **`ON_DISPOSITION_UPDATE`**: los métodos decorados con `@onDisposition*` tienen **prohibido** llamar a `this.updateDisposition(...)`; su único propósito es evaluar la transición declarada y emitir **1 solo `this.pulse(...)`**.
   - **Uso obligatorio de decoradores y primitivas nativas (`UCA_NATIVE_DECORATORS_AND_TOOLS`)**: antes de inventar contadores artificiales (`*EventId`) o buses paralelos, todo componente **DEBE** revisar, cumplir y aprovechar las herramientas nativas de `@christian-marino-alvarez/uca-core`:
     - **Decoradores oficiales**: `@onDispositionChanged`, `@onDispositionEqual`, `@onDispositionPresent`, `@onDispositionAbsent`, `@onDispositionGreater`, `@onDispositionLess`, `@onDispositionBetween`, `@onDispositionUp`, `@onDispositionDown` (incluyendo múltiples decoradores independientes sobre la misma clave cuando haya más de un pulso causal).
     - Preferir transiciones semánticas (`@onDispositionPresent`, `@onDispositionEqual`, `@onDispositionAbsent`) frente a contadores numéricos sintéticos siempre que el propio estado porte el cambio.
     - **Introspección y utilidades nativas**: usar `DispositionSignal.GET` → `DispositionSignal.PROVIDE`, `this.extractPayload(...)`, `this.addToCatalog(...)` y contratos Zod en `disposition.inputs`/`outputs` como fuente única de verdad.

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

---

## 6. Minimalismo, Fronteras de Dominio y Anti-Overengineering (`NO_OVERENGINEERING`)

El diseño del workspace debe mantenerse fiel a la simplicidad original de `uca-core`: **componentes pequeños, contratos ortogonales y cero lógica cruzada entre dominios**.

### 6.1 Regla Anti-Overengineering y Anti-Sobre-Métodos (`NO_OVERENGINEERING`)
- **Mínimos métodos y mínimos helpers**: prohibido crear wrappers triviales, cadenas de fallbacks heurísticos, parsers/builders especulativos o código muerto para casos hipotéticos.
- **Mínimas herramientas WebMCP ortogonales**: exponer solo las primitivas atómicas del dominio real; evitar herramientas solapadas, pipelines ad-hoc o parámetros compensatorios.
- **Un dominio = un paquete**: si un bloque de lógica pertenece a la percepción DOM, la navegación o los datos de usuario, **no puede** residir dentro de la UCA orquestadora ni duplicarse en otro componente.

### 6.2 Frontera estricta de `Brain` (`BRAIN_PURE_REASONER`)
- `Brain` (`packages/ucas/brain`) es **exclusivamente una UCA de razonamiento**: reacciona a los resultados devueltos por las Capabilities para construir contexto y tomar decisiones complejas o componer llamadas a herramientas.
- **Prohibido en `Brain`**:
  - Leer, recortar, reinterpretar o transformar estructuras internas del DOM / `PageMap` (`buttons`, `inputs`, `links`, selectores CSS).
  - Validar o reescribir selectores DOM antes de ejecutar o guardar acciones.
  - Ejecutar o decidir mecánicas de pestañas/ventanas (`chrome.tabs` / `chrome.windows`), apertura de ventanas o reglas de dominio de `UserData` / `Navigation` / `InteractionPage`.

### 6.3 Frontera estricta de Ejecutores Deterministas (`CAPABILITY_PURE_API_EXECUTOR`)
Toda Capability primitiva o **UCA ejecutora determinista (`UCA como Capability`)** —`InteractionPage`, `Navigation`, `UserData`— es un **ejecutor determinista sin poder de decisión ni razonamiento**, que solo reacciona a estímulos, expone su API (puertos `disposition.inputs` + WebMCP vía proyección de esquema) y devuelve resultados estructurados:
- **`InteractionPage`** (`packages/capabilities/interaction-page`, **Capability primitiva**): únicamente interactúa con el DOM de una página web y responde a estímulos (`read_page`, click, rellenar, scroll, listar controles), devolviendo exactamente lo leído/ejecutado. **Cero** lógica de decisión ni scoring conversacional.
- **`Navigation`** (`packages/ucas/navigation`, **UCA ejecutora determinista** sobre `Tabs`, `Windows`, `Storage` y `Communication`): únicamente reacciona a estímulos de navegación y expone APIs deterministas (`navigate`, `open_tab`, `close_tab`, `go_back`, etc.) más persistencia de la sesión de navegación (histórico y página/pestaña activa) para consulta de la UCA. **Prohibido** razonar búsquedas, construir URLs de buscador por heurística o guardar interpretaciones LLM en la sesión.
- **`UserData`** (`packages/ucas/user-data`, **UCA ejecutora determinista** sobre `Storage` y `Communication`): únicamente expone APIs CRUD deterministas (`get`, `query`, `save`, `delete`) para leer, consultar, crear, modificar o eliminar colecciones de datos de usuario en `Storage`. **Prohibido** decidir qué datos son válidos mediante heurísticas NLP/grounding, construir prompts LLM o disparar efectos secundarios en otros dominios (como abrir paneles laterales).
