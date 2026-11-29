# Nhiko

**Nhiko** es una extensión de navegador construida mediante arquitectura **UCA (Unitary Cognitive Architecture)** bajo `@christian-marino-alvarez/uca-core@0.1.5` y TypeScript en Google Chrome Manifest V3.

## Arquitectura

- **Engine** (`app/engine`): Service Worker de ciclo de vida, almacenamiento, navegación, interacción en página bajo demanda y panel lateral.
- **Offscreen** (`app/offscreen`): Documento offscreen con asistente conversacional de voz (Sistema 1/2, Firebase AI Logic + Gemini Nano, Piper VITS, Silero VAD y Web Speech).
- **Pages** (`app/pages`): Interfaz web reactiva (Onboarding, Setup, Explore + Document PiP) con diseño Material Design 3.
- **Side Panel** (`app/sidepanel`): Panel lateral de pisos guardados con puntuación de ajuste a requisitos y valoración por estrellas.

## Comandos

- `npm run build`: Ejecuta el validador UCA (`scripts/check-uca.mjs`) y compila los bundles hacia `dist/`.
- `npm run dev`: Modo observador para desarrollo continuo.
- `npm run check:uca`: Valida reglas arquitectónicas UCA sobre los archivos `.mts`.

