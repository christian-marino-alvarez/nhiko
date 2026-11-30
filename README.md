# Nhiko — Hybrid AI Voice Real-Estate Advisor (Chrome MV3)

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE)
[![Chrome Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
[![Firebase AI Logic](https://img.shields.io/badge/Firebase%20AI%20Logic-Hybrid%20Inference-FFCA28?logo=firebase&logoColor=black)](https://firebase.google.com/docs/ai-logic)
[![UCA Core](https://img.shields.io/badge/Architecture-UCA%200.1.5-14213D)](SUMMARIES.md)

**Nhiko** is a hands-free, voice-first real-estate advisor Chrome Extension (Manifest V3) built for the **Google #BuildHybridAI 2026 Hackathon**. It pairs **Firebase AI Logic Hybrid Inference** (on-device **Gemini Nano** + cloud **Gemini Flash**) with **100% local neural speech synthesis** (a custom-trained Piper VITS ONNX voice), **100% local acoustic VAD barge-in** (Silero VAD v5), and **local sub-millisecond RAG property scoring** — all floating alongside real-estate portals inside a **Document Picture-in-Picture** window and a synchronized **Chrome Side Panel**.

---

## Why Nhiko? (Problem & Value Proposition)

Searching for a home across real-estate portals (Idealista, Fotocasa, Pisos.com, Habitaclia, developer sites, Google Search) is fragmented, repetitive, and visually exhausting. Users juggle dozens of tabs, re-enter the same filters repeatedly, struggle to compare prices per square meter or mortgage payments, and lose track of shortlisted listings.

Nhiko acts as a calm, conversational advisor directly inside the browser:
- **Hands-free voice navigation & DOM interaction**: Searches the web, opens listings, clicks in-page filters/expanders using deterministic `[data-nhiko-id]` page maps, reads listing details, and navigates history (`back`/`forward` with session-history fallback).
- **Real-time preference memory & local RAG**: Extracts structured housing criteria (operation, zones, budget ceiling, bedrooms, bathrooms, must-haves, deal-breakers) into `chrome.storage.local` and scores saved properties deterministically (`0–100%`, `1–5 ★`) in a live **Side Panel** drawer.
- **Privacy-first hybrid execution**: Keeps microphone calibration, voice activity detection, neural TTS synthesis, and personal saved listings **100% on-device**, while using **Firebase AI Logic Hybrid Inference** to combine fast cloud Gemini reasoning/tool-calling with seamless on-device Gemini Nano fallback.

---

## Firebase AI Logic Hybrid Inference Architecture

Nhiko actively imports and executes the official **`firebase@^13.4.0` (`firebase/ai`)** SDK inside [`packages/capabilities/firebase-ai/`](packages/capabilities/firebase-ai/SUMMARY.md) and orchestrates hybrid routing through [`packages/ucas/llm/`](packages/ucas/llm/SUMMARY.md).

```mermaid
flowchart TD
    User["User Voice + Browser Tabs"] --> Hearing["OffscreenHearingUca\n(100% Local Silero VAD v5 WASM + Barge-in)"]
    Hearing --> Assistant["OffscreenAssistantUca — System 1\n(Conversational Voice Stream)"]
    Assistant -->|"Setup: LOCAL_FIRST"| Nano["Chrome Built-in AI\n(On-Device Gemini Nano)"]
    Assistant -->|"Explore: PREFER_IN_CLOUD\nHybridParams"| FirebaseAI["@nhiko/capability-firebase-ai\n(Firebase AI Logic SDK)"]
    Assistant -->|"Async turn handoff"| Brain["OffscreenBrainUca — System 2\n(Unified Planner, Page Analyzer & Reasoning)"]
    Brain -->|"Tools: ONLY_IN_CLOUD\nAnalysis/Reasoning: PREFER_IN_CLOUD"| FirebaseAI
    FirebaseAI -->|"Online (inCloudParams)"| Cloud["Gemini 3.5 Flash-Lite / 3.8 Flash\n(Firebase AI Logic + Auth + App Check)"]
    FirebaseAI -->|"Offline / Fallback (onDeviceParams)"| Nano
    Brain --> Dispatcher["OffscreenDispatcherUca (0-LLM)\nUserData RAG • InteractionPage • SidePanel"]
    Brain --> Navigation["OffscreenNavigationUca (0-LLM)\nChrome Tabs • Windows • NavigationSession"]
    Assistant --> Voice["OffscreenVoiceUca\n(100% Local Piper VITS ONNX Worker — nhiko-medium.onnx)"]
```

### How Hybrid Routing Works at Runtime

| Workload | Component | Firebase AI Logic Mode / Driver | On-Device & Offline Behavior |
| :--- | :--- | :--- | :--- |
| **Private Setup & Mic Check** | `OffscreenAssistantUca` → `OffscreenLlmUca` | `LOCAL_FIRST` (`PromptApi` / Gemini Nano) | Runs **100% on-device** with zero cloud traffic |
| **Live Explore Voice Stream** | `OffscreenAssistantUca` → `FirebaseAi` | `InferenceMode.PREFER_IN_CLOUD` (`HybridParams`: `inCloudParams` + `onDeviceParams` + JSON `responseConstraint`) | Automatically falls back to **on-device Gemini Nano** via Firebase AI Logic when offline or if cloud errors |
| **Multi-Tool Action Planning** | `OffscreenBrainUca` → `FirebaseAi` | `InferenceMode.ONLY_IN_CLOUD` (native `functionDeclarations` over 30+ WebMCP tools) | Automatically forces `ONLY_IN_CLOUD` when `tools` are attached (since Chrome `ChromeAdapterImpl` lacks native function calling) |
| **Page Analysis & Reasoning** | `OffscreenBrainUca` → `FirebaseAi` | `InferenceMode.PREFER_IN_CLOUD` (`HybridParams`, `thinkingLevel: MINIMAL / LOW`) | Automatic on-device fallback via `HybridParams` |
| **Neural Voice TTS** | `OffscreenVoiceUca` → `Piper` | **100% Local** ONNX Runtime WASM SIMD Worker (`nhiko-medium.onnx`, 61 MB) | Zero network calls; automatic local-only OS Web Speech fallback (`localOnly: true`) |
| **Acoustic VAD & Barge-in** | `OffscreenHearingUca` → `SileroVad` | **100% Local** ONNX WASM (`silero_vad.onnx`, 2.2 MB) | Zero network calls (~128–250 ms acoustic interruption) |
| **Saved Listings & Scoring** | `EngineUserDataUca` + `EngineSidePanel` | **100% Local** `chrome.storage.local` + deterministic match scoring (`< 1 ms`) | Fully functional offline |

### Key Firebase AI Logic Implementation Details (MV3-Safe)

Inspect the implementation directly in:
- [`packages/capabilities/firebase-ai/src/runtime.mts`](packages/capabilities/firebase-ai/src/runtime.mts) — `getAI()`, `getGenerativeModel()` with `HybridParams` (`inCloudParams` + `onDeviceParams`), streaming `ReadableStream<string>` adaptation, `8 s` start / `6 s` idle chunk watchdogs, 1x automatic transient retry, and caller-abort suppression on barge-in.
- [`packages/capabilities/firebase-ai/src/helpers.mts`](packages/capabilities/firebase-ai/src/helpers.mts) — WebMCP-to-Gemini `FunctionDeclaration` conversion (`toGeminiFunctionDeclarations`), Gemini 3.x `thinkingConfig` normalization (`resolveModelThinkingLevel`), and `HybridParams` payload construction.
- [`packages/ucas/llm/src/engine/index.mts`](packages/ucas/llm/src/engine/index.mts) — Intent-based routing (`resolveFirebaseMode`), compact sliding-window `cloudHistory`, and local/cloud failover.
- **Strict Chrome Manifest V3 Compliance**:
  - Uses `firebase/auth/web-extension` with `initializeAuth` + `inMemoryPersistence` (avoiding IndexedDB polling timeouts in Offscreen/Service Worker contexts).
  - Uses Firebase App Check `CustomProvider` / debug token mode (never loading remote `gstatic.com` or reCAPTCHA scripts; adheres to `script-src 'self' 'wasm-unsafe-eval'`).
  - Logs explicit runtime telemetry in DevTools (`⚡ on-device` vs `☁️ in-cloud`, latency in `ms`, and `usageMetadata` including `cachedContentTokenCount`).

---

## Architecture: UCA (Artificial Cognitive Unit)

Nhiko is structured as a TypeScript monorepo of **42 workspace packages** (**25 Capabilities** + **17 UCAs**) powered by [`@christian-marino-alvarez/uca-core@0.1.5`](https://github.com/christian-marino-alvarez/uca-specification) (vendored locally in [`vendor/uca-core-0.1.5.tgz`](vendor/uca-core-0.1.5.tgz) for reproducible builds):

- **`app/engine`** (Service Worker): Lifecycle, `EngineNavigationUca`, `EngineInteractionPage` (DOM scripting & `PageMap` extraction), `EngineUserDataUca` (local RAG), and `EngineSidePanel`.
- **`app/offscreen`** (Offscreen Document): `OffscreenAssistantUca` (System 1), `OffscreenBrainUca` (System 2), `OffscreenLlmUca`, `OffscreenFirebaseAi`, `OffscreenPromptApi`, `OffscreenVoiceUca` (`Piper` Worker + `WebSpeech`), `OffscreenHearingUca` (`SileroVad` Worker + `SemanticTurn` + `SpeechRecognition`), and `OffscreenSessionMemory`.
- **`app/pages`** (Extension Pages): Material Design 3 onboarding, 3-step mic/voice setup, and **Document Picture-in-Picture** (`DocumentPip`) floating voice UI.
- **`app/sidepanel`** (Chrome Side Panel): Synchronized saved-properties view with deterministic criteria fit badges and 1–5 star ratings.

Every `.mts` source file is statically verified at build time by [`scripts/check-uca.mjs`](scripts/check-uca.mjs) under **14 strict AST rules** (zero mutable class fields, single return, 1 handler = 1 pulse, pure `constants.mts`, Zod `z.infer` contracts). See [`SUMMARIES.md`](SUMMARIES.md) for the complete catalog of all 42 packages.

### Custom On-Device Neural Voice (Piper VITS)

Nhiko ships with its own custom fine-tuned Spanish baritone voice model ([`packages/capabilities/piper/assets/nhiko-medium.onnx`](packages/capabilities/piper/assets/nhiko-medium.onnx), 300 epochs, VITS Medium) executing completely inside an isolated Web Worker (`app/offscreen/workers/piper-vits.worker.js`) over ONNX Runtime Web WASM SIMD. Reproducible training notebooks are included in [`train_nhiko_piper.ipynb`](train_nhiko_piper.ipynb) and [`train_nhiko_piper_kaggle.ipynb`](train_nhiko_piper_kaggle.ipynb).

---

## Setup, Build & Testing Instructions

### Prerequisites

- **Node.js** `>= 20` and **npm** `>= 10`
- **Google Chrome** `>= 138` (Desktop)
- *(For on-device Gemini Nano testing)* Enable Chrome Built-in AI Prompt API:
  1. Open `chrome://flags/#prompt-api-for-gemini-nano` → **Enabled**
  2. Open `chrome://flags/#optimization-guide-on-device-model` → **Enabled BypassPerfRequirement**
  3. Relaunch Chrome and verify model status in `chrome://on-device-internals`
- *(For Firebase AI Logic cloud + hybrid routing)* A Firebase project with **Firebase AI Logic** (Gemini Developer API) and **Anonymous Authentication** enabled (works on the Firebase Spark free tier).

### 1. Clone & Install

```bash
git clone https://github.com/christian-marino-alvarez/nhiko.git
cd nhiko
npm install
```

### 2. Configure Environment (`.env`)

Copy the example environment file:

```bash
cp .env.example .env
```

- **Option A — Full Hybrid Inference (Recommended for Judges)**: Fill in your Firebase Web App credentials in `.env`:
  ```env
  NHIKO_FIREBASE_API_KEY=<your-firebase-api-key>
  NHIKO_FIREBASE_AUTH_DOMAIN=<your-project>.firebaseapp.com
  NHIKO_FIREBASE_PROJECT_ID=<your-project-id>
  NHIKO_FIREBASE_STORAGE_BUCKET=<your-project>.firebasestorage.app
  NHIKO_FIREBASE_MESSAGING_SENDER_ID=<your-sender-id>
  NHIKO_FIREBASE_APP_ID=<your-app-id>

  NHIKO_FIREBASE_BACKEND=google-ai
  NHIKO_FIREBASE_APP_CHECK_MODE=none
  NHIKO_FIREBASE_MODEL=gemini-3.8-flash
  NHIKO_FIREBASE_FAST_MODEL=gemini-3.5-flash-lite
  NHIKO_FIREBASE_INFERENCE_MODE=prefer_in_cloud
  ```
  *(If you enforce Firebase App Check on your project, set `NHIKO_FIREBASE_APP_CHECK_MODE=debug` with `NHIKO_FIREBASE_APP_CHECK_DEBUG_TOKEN`, or `custom` with `NHIKO_FIREBASE_APP_CHECK_ENDPOINT`.)*
- **Option B — 100% On-Device Mode (Zero Cloud Credentials)**: Leave `.env` unset or empty. Nhiko automatically runs locally using Chrome Built-in AI (`LanguageModel` / Gemini Nano) alongside local Piper VITS and Silero VAD.

### 3. Validate & Build

```bash
npx tsc --noEmit
npm run build
```

`npm run build` runs the strict 14-rule UCA architectural linter (`node scripts/check-uca.mjs --strict-all`) across all `.mts` files, bundles the Chrome extension into `dist/`, and automatically packages a loadable production archive at `nhiko-v1.0.0.zip` (with `manifest.json` at the root and sourcemaps excluded).

### 4. Load the Extension in Chrome

1. Navigate to `chrome://extensions` in Google Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select the generated `dist/` directory.
4. Click the **Nhiko** icon in the Chrome toolbar to launch the onboarding and setup flow.

### 5. Testing Hybrid Inference (On-Device ↔ Cloud)

1. **Setup Phase (On-Device)**: Complete the 3-step setup (model readiness, microphone permission, voice check). Nhiko greets and guides you locally via **Gemini Nano** + local **Piper VITS** voice.
2. **Inspect Live Hybrid Telemetry**: In `chrome://extensions`, click **Inspect views: `app/offscreen/index.html`** on the Nhiko card to open the Offscreen DevTools console.
3. **Explore Mode (Online Cloud + Local Audio)**:
   - Click **Comenzar a explorar** (*Start exploring*) to launch the floating **Document Picture-in-Picture** window.
   - Speak naturally (e.g., *"Busco pisos de obra nueva en Bilbao de tres habitaciones con terraza"*).
   - Observe in the Offscreen console:
     - `[FirebaseAi] ☁️ in-cloud stream completado (model: gemini-3.5-flash-lite, mode: prefer_in_cloud, source: in_cloud, ...)` for System 1 voice replies.
     - `[FirebaseAi] ☁️ in-cloud infer completada (..., mode: only_in_cloud, ...)` for System 2 parallel WebMCP tool calls (`save_requirements` + `search` / `page_click`).
     - `[Piper] ⚡ Inferencia VITS [Worker]` confirming 100% local neural voice synthesis.
   - Ask Nhiko to save a listing (*"Guarda este piso"*) and inspect the automatic match score (`0–100%` + `★`) in the **Side Panel**.
4. **Offline / Hybrid Fallback Verification**:
   - In the Offscreen DevTools **Network** tab, switch throttling to **Offline** (or disconnect Wi-Fi) and speak to Nhiko.
   - Observe Firebase AI Logic (`HybridParams`) / `OffscreenLlmUca` seamlessly falling back to **on-device Gemini Nano** (`⚡ on-device`) while **Piper VITS** and **Silero VAD** continue running 100% locally with zero network dependency.

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run build` | Runs `check-uca.mjs --strict-all` (14 AST rules) and builds the MV3 extension into `dist/` |
| `npm run dev` | Runs `esbuild` in watch mode for continuous development |
| `npm run check:uca` | Runs the strict UCA architectural validator across all `.mts` packages |
| `npx tsc --noEmit` | Runs full workspace TypeScript typechecking |
| `npm run clean` | Removes the `dist/` build directory |

---

## Repository Layout

```text
nhiko/
├── app/                          # MV3 entrypoints (engine, offscreen, pages, sidepanel)
├── packages/
│   ├── capabilities/             # 25 leaf Capabilities (firebase-ai, prompt-api, piper, silero-vad, interaction-page, side-panel, ...)
│   └── ucas/                     # 17 orchestrator UCAs (app, assistant, brain, llm, navigation, dispatcher, user-data, voice, hearing, ...)
├── scripts/                      # esbuild bundler (build.mjs) & strict UCA AST linter (check-uca.mjs)
├── vendor/                       # Vendored @christian-marino-alvarez/uca-core tarball
├── .env.example                  # Firebase AI Logic hybrid configuration template
├── SUMMARIES.md                  # Master architectural contract catalog of all 42 packages
├── train_nhiko_piper.ipynb       # Custom Piper VITS voice fine-tuning notebook (Colab)
├── train_nhiko_piper_kaggle.ipynb# Custom Piper VITS voice fine-tuning notebook (Kaggle)
└── LICENSE                       # GNU AGPL-3.0 License
```

---

## License

This project is open-source and licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0-only)** — Copyright (C) 2026 Christian Mariño Álvarez. See the [LICENSE](LICENSE) file for details.
