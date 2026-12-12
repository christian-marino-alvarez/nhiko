import { build, context } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, rm, stat, writeFile, readFile, cp } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outdir = join(root, 'dist');

async function loadEnvVars(envPath) {
  const vars = {};
  if (!existsSync(envPath)) {
    return vars;
  }
  const raw = await readFile(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    vars[key] = val;
  }
  return vars;
}

const fileEnv = await loadEnvVars(join(root, '.env'));
const getEnv = (name) => process.env[name] ?? fileEnv[name] ?? '';

const firebaseApiKey = getEnv('NHIKO_FIREBASE_API_KEY');
const firebaseProjectId = getEnv('NHIKO_FIREBASE_PROJECT_ID');
const firebaseAppId = getEnv('NHIKO_FIREBASE_APP_ID');
const hasFirebaseBuildConfig = Boolean(firebaseApiKey && firebaseProjectId && firebaseAppId);
const modelsBaseUrl = getEnv('NHIKO_MODELS_BASE_URL').trim().replace(/\/+$/, '');
const bundleLocalModels = !modelsBaseUrl || getEnv('NHIKO_BUNDLE_LOCAL_MODELS') === 'true';

const firebaseBuildConfig = hasFirebaseBuildConfig
  ? {
    firebaseConfig: {
      apiKey: firebaseApiKey,
      ...(getEnv('NHIKO_FIREBASE_AUTH_DOMAIN')
        ? { authDomain: getEnv('NHIKO_FIREBASE_AUTH_DOMAIN') }
        : {}),
      projectId: firebaseProjectId,
      ...(getEnv('NHIKO_FIREBASE_STORAGE_BUCKET')
        ? { storageBucket: getEnv('NHIKO_FIREBASE_STORAGE_BUCKET') }
        : {}),
      ...(getEnv('NHIKO_FIREBASE_MESSAGING_SENDER_ID')
        ? { messagingSenderId: getEnv('NHIKO_FIREBASE_MESSAGING_SENDER_ID') }
        : {}),
      appId: firebaseAppId,
      ...(getEnv('NHIKO_FIREBASE_MEASUREMENT_ID')
        ? { measurementId: getEnv('NHIKO_FIREBASE_MEASUREMENT_ID') }
        : {}),
    },
    backend:
      getEnv('NHIKO_FIREBASE_BACKEND') === 'agent-platform' ? 'agent-platform' : 'google-ai',
    appCheck: {
      mode: ['none', 'debug', 'custom'].includes(getEnv('NHIKO_FIREBASE_APP_CHECK_MODE'))
        ? getEnv('NHIKO_FIREBASE_APP_CHECK_MODE')
        : 'none',
      ...(getEnv('NHIKO_FIREBASE_APP_CHECK_MODE') === 'debug' && getEnv('NHIKO_FIREBASE_APP_CHECK_DEBUG_TOKEN')
        ? {
          debugToken:
            getEnv('NHIKO_FIREBASE_APP_CHECK_DEBUG_TOKEN') === 'true'
              ? true
              : getEnv('NHIKO_FIREBASE_APP_CHECK_DEBUG_TOKEN'),
        }
        : {}),
      ...(getEnv('NHIKO_FIREBASE_APP_CHECK_ENDPOINT')
        ? { tokenEndpoint: getEnv('NHIKO_FIREBASE_APP_CHECK_ENDPOINT') }
        : {}),
    },
    defaultModel: getEnv('NHIKO_FIREBASE_MODEL') || 'gemini-3.5-flash',
    fastModel: getEnv('NHIKO_FIREBASE_FAST_MODEL') || 'gemini-3.5-flash-lite',
    defaultMode: [
      'prefer_on_device',
      'only_on_device',
      'only_in_cloud',
      'prefer_in_cloud',
    ].includes(getEnv('NHIKO_FIREBASE_INFERENCE_MODE'))
      ? getEnv('NHIKO_FIREBASE_INFERENCE_MODE')
      : 'prefer_in_cloud',
  }
  : null;

const watch = process.argv.includes('--watch');
const skipZip = process.argv.includes('--no-zip');
const entry = (path) => join(root, path);

const app = {
  engine: entry('app/engine/index.mts'),
  pages: entry('app/pages/index.mts'),
  offscreen: entry('app/offscreen/index.mts'),
  sidepanel: entry('app/sidepanel/index.mts'),
  workspace: entry('app/workspace/index.mts'),
};

// --------------------------------------------------
// Validation
// --------------------------------------------------

for (const scope of ['engine', 'pages']) {
  if (!existsSync(app[scope])) {
    throw new Error(`Missing ${scope} entry: ${app[scope]}`);
  }
}

// --------------------------------------------------
// Offscreen Reasons Collection
// --------------------------------------------------

async function collectOffscreenReasons() {
  const capabilitiesDir = entry('packages/capabilities');
  if (!existsSync(capabilitiesDir)) {
    return [];
  }

  const reasons = new Set();
  const pattern = /__OFFSCREEN_REASONS__[\s\S]*?=\s*\[([\s\S]*?)\]/;
  const reasonItemPattern = /['"`]([A-Z_]+)['"`]|(?:OffscreenReason\.)([A-Z_]+)/g;

  for (const item of readdirSync(capabilitiesDir, { withFileTypes: true })) {
    if (!item.isDirectory()) continue;
    const pkgSrc = join(capabilitiesDir, item.name, 'src');
    if (!existsSync(pkgSrc)) continue;

    // Scan constants.mts, types.mts, and index.mts for __OFFSCREEN_REASONS__
    for (const filename of ['constants.mts', 'types.mts', 'index.mts']) {
      const filePath = join(pkgSrc, filename);
      if (existsSync(filePath)) {
        const content = await readFile(filePath, 'utf8');
        const match = content.match(pattern);
        if (match && match[1]) {
          let itemMatch;
          while ((itemMatch = reasonItemPattern.exec(match[1])) !== null) {
            const found = itemMatch[1] || itemMatch[2];
            if (found) {
              reasons.add(found);
            }
          }
        }
      }
    }
  }

  return Array.from(reasons);
}

const offscreenReasons = await collectOffscreenReasons();
const hasOffscreenReasons = offscreenReasons.length > 0;

// --------------------------------------------------
// Manifest
// --------------------------------------------------

const pkg = JSON.parse(
  await readFile(entry('package.json'), 'utf8')
);

const hasAppOffscreen = existsSync(app.offscreen);
const hasOffscreen = hasAppOffscreen || hasOffscreenReasons;
const hasSidePanel = existsSync(app.sidepanel);
const hasWorkspace = existsSync(app.workspace);

const extensionKey = getEnv('NHIKO_EXTENSION_KEY').trim();

const isDevConnectable = watch || getEnv('NHIKO_DEV_CONNECTABLE') === 'true';

const externallyConnectableMatches = [
  'https://nhiko.com/*',
  'https://www.nhiko.com/*',
  'https://beta.nhiko.com/*',
  'https://nhiko.app/*',
  'https://www.nhiko.app/*',
  'https://beta.nhiko.app/*',
  'https://nhiko.uk/*',
  'https://www.nhiko.uk/*',
  'https://beta.nhiko.uk/*',
  ...(isDevConnectable ? ['http://localhost/*', 'http://127.0.0.1/*'] : []),
];

const manifest = {
  manifest_version: 3,
  minimum_chrome_version: '116',

  name: 'Nhiko',
  version: pkg.version ?? '1.0.0',
  ...(extensionKey ? { key: extensionKey } : {}),

  description:
    pkg.description ??
    'Extensión de navegador con asistente de voz para buscar y comparar viviendas',

  permissions: [
    'storage',
    'unlimitedStorage',
    'tabs',
    'search',
    'scripting',
    ...(hasSidePanel ? ['sidePanel'] : []),
    ...(hasOffscreen ? ['offscreen'] : []),
  ],

  optional_permissions: ['bookmarks'],

  ...(hasSidePanel
    ? {
      side_panel: {
        default_path: 'app/sidepanel/index.html',
      },
    }
    : {}),

  content_security_policy: {
    extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
  },

  web_accessible_resources: [
    {
      resources: ['vendor/ort/*', 'vendor/ort-transformers/*', 'vendor/vad/*', 'app/offscreen/workers/*'],
      matches: ['<all_urls>'],
    },
  ],

  content_scripts: [
    {
      matches: ['http://*/*', 'https://*/*'],
      js: ['app/shards/page-events.js'],
      run_at: 'document_start',
      all_frames: false,
    },
  ],

  host_permissions: ['<all_urls>'],

  externally_connectable: {
    matches: externallyConnectableMatches,
  },

  background: {
    service_worker: 'app/engine/index.js',
    type: 'module',
  },

  icons: {
    '16': 'icons/icon-16.png',
    '32': 'icons/icon-32.png',
    '48': 'icons/icon-48.png',
    '128': 'icons/icon-128.png',
  },

  action: {
    default_title: 'Nhiko',
    default_icon: {
      '16': 'icons/icon-16.png',
      '32': 'icons/icon-32.png',
      '48': 'icons/icon-48.png',
      '128': 'icons/icon-128.png',
    },
  },
};

// --------------------------------------------------
// esbuild common
// --------------------------------------------------

const trackingBuildConfig = {
  ...(getEnv('NHIKO_TRACKING_ENDPOINT') ? { endpoint: getEnv('NHIKO_TRACKING_ENDPOINT') } : {}),
  ...(getEnv('NHIKO_TRACKING_TOKEN_MV3') ? { token: getEnv('NHIKO_TRACKING_TOKEN_MV3') } : {}),
  debugMode: getEnv('NHIKO_TRACKING_DEBUG_MODE') === 'true',
  appVersion: getEnv('NHIKO_APP_VERSION') || '1.0.0',
};

const common = {
  absWorkingDir: root,

  bundle: true,
  platform: 'browser',

  target: ['chrome120'],

  external: ['fs', 'path'],

  define: {
    __ALL_OFFSCREEN_REASONS__: JSON.stringify(offscreenReasons),
    __NHIKO_FIREBASE_BUILD_CONFIG__: JSON.stringify(firebaseBuildConfig),
    __NHIKO_FIREBASE_ENABLED__: JSON.stringify(hasFirebaseBuildConfig),
    __NHIKO_TRACKING_BUILD_CONFIG__: JSON.stringify(trackingBuildConfig),
    __NHIKO_MODELS_BASE_URL__: JSON.stringify(modelsBaseUrl),
  },

  sourcemap: true,
  minify: false,

  logLevel: 'info',
  legalComments: 'none',
};

// --------------------------------------------------
// Modular build
// --------------------------------------------------

const modular = {
  ...common,

  entryPoints: {
    'app/pages/index': app.pages,

    ...(hasAppOffscreen
      ? { 'app/offscreen/index': app.offscreen }
      : {}),

    ...(hasSidePanel
      ? { 'app/sidepanel/index': app.sidepanel }
      : {}),

    ...(hasWorkspace
      ? { 'app/workspace/index': app.workspace }
      : {}),

    'app/offscreen/workers/semantic-turn.worker': entry('app/offscreen/workers/semantic-turn.worker.mts'),
    'app/offscreen/workers/silero-vad.worker': entry('app/offscreen/workers/silero-vad.worker.mts'),
    'app/offscreen/workers/piper-vits.worker': entry('app/offscreen/workers/piper-vits.worker.mts'),
    'app/offscreen/workers/embeddings.worker': entry('app/offscreen/workers/embeddings.worker.mts'),
  },

  outdir,

  format: 'esm',
  splitting: true,

  entryNames: '[dir]/[name]',
  chunkNames: 'vendor/chunks/[name]-[hash]',

  outExtension: {
    '.js': '.js',
  },
};

// --------------------------------------------------
// Engine build
// --------------------------------------------------

const engine = {
  ...common,

  entryPoints: {
    'app/engine/index': app.engine,
  },

  outdir,

  format: 'esm',
  splitting: false,

  entryNames: '[dir]/[name]',
};

// --------------------------------------------------
// Content Script Shards build (self-contained IIFE)
// --------------------------------------------------

const shards = {
  ...common,

  entryPoints: {
    'app/shards/page-events': entry('app/shards/page-events.mts'),
  },

  outdir,

  format: 'iife',
  splitting: false,

  entryNames: '[dir]/[name]',
};

// --------------------------------------------------
// AudioWorklets build (self-contained ESM, no chunks)
// --------------------------------------------------

const worklets = {
  ...common,

  entryPoints: {
    'app/offscreen/workers/vad-capture.worklet': entry('app/offscreen/workers/vad-capture.worklet.mts'),
  },

  outdir,

  format: 'esm',
  splitting: false,

  entryNames: '[dir]/[name]',
};

// --------------------------------------------------
// Assets
// --------------------------------------------------

async function assets() {
  await mkdir(join(outdir, 'app/pages'), {
    recursive: true,
  });

  await writeFile(
    join(outdir, 'manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n'
  );

  const iconsSrc = entry('app/icons');
  if (existsSync(iconsSrc)) {
    await cp(iconsSrc, join(outdir, 'icons'), { recursive: true });
  }

  // Copiar binarios WASM de ONNX Runtime Web a dist/vendor/ort/
  const ortDistSrc = entry('node_modules/onnxruntime-web/dist');
  if (existsSync(ortDistSrc)) {
    const ortTarget = join(outdir, 'vendor/ort');
    await mkdir(ortTarget, { recursive: true });
    // Workers import 'onnxruntime-web/wasm' with numThreads=1 & proxy=false, which exclusively loads
    // the standard SIMD WASM runtime (jsep/jspi/asyncify variants are compiled out in ort.wasm.mjs).
    const ortRequired = ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'];
    for (const item of ortRequired) {
      const srcPath = join(ortDistSrc, item);
      if (existsSync(srcPath)) {
        await cp(srcPath, join(ortTarget, item));
      } else {
        console.warn(`[build] ⚠️ Falta binario ORT requerido: ${srcPath}`);
      }
    }
  }

  // ORT JSEP glue (.mjs local por MV3 script-src 'self'; .wasm remoto si NHIKO_MODELS_BASE_URL está activo)
  const ortTransformersTarget = join(outdir, 'vendor/ort-transformers');
  await rm(ortTransformersTarget, { recursive: true, force: true });
  await mkdir(ortTransformersTarget, { recursive: true });
  const ortTransformersDist = [
    entry('node_modules/@huggingface/transformers/node_modules/onnxruntime-web/dist'),
    entry('node_modules/onnxruntime-web/dist'),
  ].find((candidate) => existsSync(join(candidate, 'ort-wasm-simd-threaded.jsep.mjs')));
  if (ortTransformersDist) {
    await cp(
      join(ortTransformersDist, 'ort-wasm-simd-threaded.jsep.mjs'),
      join(ortTransformersTarget, 'ort-wasm-simd-threaded.jsep.mjs'),
    );
    if (bundleLocalModels) {
      const wasmPath = join(ortTransformersDist, 'ort-wasm-simd-threaded.jsep.wasm');
      if (existsSync(wasmPath)) {
        await cp(wasmPath, join(ortTransformersTarget, 'ort-wasm-simd-threaded.jsep.wasm'));
      }
    }
  } else {
    console.warn('[build] ⚠️ Falta ort-wasm-simd-threaded.jsep.mjs para Embeddings/Transformers.js');
  }

  const piperOutDir = join(outdir, 'vendor/piper');
  const vadOutDir = join(outdir, 'vendor/vad');
  await rm(piperOutDir, { recursive: true, force: true });
  await rm(vadOutDir, { recursive: true, force: true });

  if (bundleLocalModels) {
    // Copiar runtime de Piper (phonemize WASM + datos espeak-ng) y modelo de voz local a dist/vendor/piper/
    const piperAssetsSrc = entry('packages/capabilities/piper/assets');
    if (existsSync(piperAssetsSrc)) {
      const required = [
        'piper_phonemize.wasm',
        'piper_phonemize.data',
        'nhiko-r.onnx',
        'nhiko.onnx-r.json',
      ];
      const missing = required.filter((file) => !existsSync(join(piperAssetsSrc, file)));
      if (missing.length > 0) {
        console.warn(`[build] ⚠️ Faltan recursos de Piper en ${piperAssetsSrc}: ${missing.join(', ')}`);
      }
      await mkdir(piperOutDir, { recursive: true });
      for (const file of required) {
        const srcFile = join(piperAssetsSrc, file);
        if (existsSync(srcFile)) {
          await cp(srcFile, join(piperOutDir, file));
        }
      }
    }

    // Copiar modelo neuronal local Silero VAD v5 ONNX a dist/vendor/vad/
    const vadAssetsSrc = entry('packages/capabilities/silero-vad/assets');
    if (existsSync(vadAssetsSrc)) {
      const vadRequired = ['silero_vad.onnx'];
      const vadMissing = vadRequired.filter((file) => !existsSync(join(vadAssetsSrc, file)));
      if (vadMissing.length > 0) {
        console.warn(`[build] ⚠️ Faltan recursos de Silero VAD en ${vadAssetsSrc}: ${vadMissing.join(', ')}`);
      }
      await cp(vadAssetsSrc, vadOutDir, { recursive: true });
    }
  } else {
    console.log(
      `[build] 🌐 Modelos remotos habilitados desde ${modelsBaseUrl} (Piper/VAD/ORT-JSEP excluidos del paquete).`,
    );
  }

  await writeFile(
    join(outdir, 'app/pages/index.html'),
    `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Nhiko</title>
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      background-color: #f7f9fc;
      font-family: Roboto, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    #app {
      width: 100%;
      max-width: 560px;
      padding: 24px;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      justify-content: center;
    }
  </style>
</head>
<body>
  <div id="app"></div>
  <script type="module" src="./index.js"></script>
</body>
</html>
`
  );

  if (hasSidePanel) {
    await mkdir(join(outdir, 'app/sidepanel'), {
      recursive: true,
    });

    await writeFile(
      join(outdir, 'app/sidepanel/index.html'),
      `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Nhiko — Pisos guardados</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      height: 100%;
      background: #faf8f5;
      color: #14213d;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .shell {
      display: flex;
      flex-direction: column;
      min-height: 100vh;
    }
    .header {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 14px 16px;
      background: #ffffff;
      border-bottom: 1px solid rgba(20, 33, 61, 0.08);
    }
    .open-workspace-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 6px 11px;
      border-radius: 999px;
      border: 1px solid rgba(20, 33, 61, 0.16);
      background: #faf8f5;
      color: #14213d;
      font-size: 11.5px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
    }
    .open-workspace-btn:hover {
      background: #14213d;
      border-color: #14213d;
      color: #faf8f5;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .logo {
      width: 32px;
      height: 32px;
      border-radius: 9px;
      background: #faf8f5;
      border: 1px solid rgba(20, 33, 61, 0.12);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 14px;
      color: #14213d;
      letter-spacing: -0.04em;
    }
    .logo span { color: #c89b5e; }
    .title-row {
      display: flex;
      align-items: center;
      gap: 7px;
    }
    .title {
      font-size: 15px;
      font-weight: 700;
      color: #14213d;
    }
    .count-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 20px;
      height: 20px;
      padding: 0 6px;
      border-radius: 999px;
      background: #14213d;
      color: #faf8f5;
      font-size: 11px;
      font-weight: 700;
    }
    .subtitle {
      font-size: 11px;
      color: rgba(20, 33, 61, 0.62);
      margin-top: 2px;
    }
    .req-strip {
      padding: 10px 16px;
      background: rgba(255, 255, 255, 0.85);
      border-bottom: 1px solid rgba(20, 33, 61, 0.08);
    }
    .req-title {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: rgba(20, 33, 61, 0.56);
      margin-bottom: 6px;
    }
    .req-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .req-chip {
      padding: 3px 8px;
      border-radius: 999px;
      background: #faf8f5;
      border: 1px solid rgba(20, 33, 61, 0.12);
      font-size: 11px;
      font-weight: 500;
      color: #14213d;
    }
    .list {
      flex: 1;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .empty {
      margin: auto;
      text-align: center;
      padding: 40px 20px;
      color: rgba(20, 33, 61, 0.68);
    }
    .empty-star {
      font-size: 32px;
      color: #c89b5e;
      margin-bottom: 8px;
    }
    .empty-title {
      font-size: 14px;
      font-weight: 700;
      color: #14213d;
      margin-bottom: 6px;
    }
    .empty-hint {
      font-size: 12px;
      line-height: 1.45;
    }
    .card {
      background: #ffffff;
      border: 1px solid rgba(20, 33, 61, 0.10);
      border-radius: 14px;
      padding: 13px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      box-shadow: 0 2px 8px rgba(20, 33, 61, 0.04);
      transition: border-color 0.2s ease, box-shadow 0.2s ease;
    }
    .card.highlighted {
      border-color: #c89b5e;
      box-shadow: 0 0 0 2px rgba(200, 155, 94, 0.22), 0 4px 12px rgba(20, 33, 61, 0.08);
    }
    .card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .badges {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .status-badge {
      padding: 2px 8px;
      border-radius: 999px;
      background: rgba(20, 33, 61, 0.07);
      color: #14213d;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.03em;
    }
    .new-badge {
      padding: 2px 7px;
      border-radius: 999px;
      background: #c89b5e;
      color: #ffffff;
      font-size: 10px;
      font-weight: 700;
    }
    .bookmark-badge {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(200, 155, 94, 0.14);
      border: 1px solid rgba(200, 155, 94, 0.34);
      color: #8a6227;
      font-size: 10px;
      font-weight: 700;
    }
    .price-pill {
      font-size: 14px;
      font-weight: 800;
      color: #14213d;
      white-space: nowrap;
    }
    .card-title {
      font-size: 13px;
      font-weight: 700;
      line-height: 1.35;
      color: #14213d;
    }
    .card-title a {
      color: inherit;
      text-decoration: none;
    }
    .card-title a:hover {
      text-decoration: underline;
    }
    .meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      color: rgba(20, 33, 61, 0.62);
    }
    .origin-link {
      display: inline-flex;
      align-items: center;
      padding: 1px 7px;
      border-radius: 999px;
      background: #faf8f5;
      border: 1px solid rgba(20, 33, 61, 0.12);
      color: #14213d;
      font-size: 10.5px;
      font-weight: 600;
      text-decoration: none;
      transition: border-color 0.15s ease, color 0.15s ease;
    }
    .origin-link:hover {
      border-color: #c89b5e;
      color: #8a6227;
    }
    .specs {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .spec-chip {
      padding: 2px 7px;
      border-radius: 6px;
      background: #faf8f5;
      border: 1px solid rgba(20, 33, 61, 0.08);
      font-size: 11px;
      color: #14213d;
    }
    .rating-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 9px;
      border-radius: 10px;
      background: #faf8f5;
      border: 1px solid rgba(20, 33, 61, 0.07);
    }
    .stars {
      display: inline-flex;
      align-items: center;
      gap: 2px;
    }
    .star-btn {
      border: none;
      background: transparent;
      cursor: pointer;
      font-size: 17px;
      line-height: 1;
      color: rgba(20, 33, 61, 0.22);
      padding: 1px;
      transition: transform 0.12s ease, color 0.15s ease;
    }
    .star-btn:hover {
      transform: scale(1.18);
      color: #c89b5e;
    }
    .star-btn.filled {
      color: #c89b5e;
    }
    .score-group {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .match-pill {
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
    }
    .match-high {
      background: #e8f5e9;
      color: #1b5e20;
    }
    .match-mid {
      background: #fdf6ec;
      color: #9a6b24;
    }
    .match-low {
      background: #ffebee;
      color: #b71c1c;
    }
    .mode-tag {
      font-size: 10px;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 6px;
      background: rgba(20, 33, 61, 0.07);
      color: rgba(20, 33, 61, 0.7);
    }
    .mode-tag.manual {
      background: rgba(200, 155, 94, 0.18);
      color: #8a6227;
    }
    .reset-btn {
      border: 1px solid rgba(20, 33, 61, 0.14);
      background: #ffffff;
      color: #14213d;
      width: 22px;
      height: 22px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 12px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .reset-btn:hover {
      background: #f2ece2;
    }
    .criteria-row {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .crit {
      font-size: 10.5px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 999px;
    }
    .crit-match {
      background: rgba(27, 94, 32, 0.09);
      color: #1b5e20;
    }
    .crit-partial {
      background: rgba(200, 155, 94, 0.16);
      color: #8a6227;
    }
    .crit-miss {
      background: rgba(183, 28, 28, 0.09);
      color: #b71c1c;
    }
    .notes {
      font-size: 11.5px;
      line-height: 1.4;
      color: rgba(20, 33, 61, 0.76);
      background: rgba(20, 33, 61, 0.03);
      border-left: 2px solid #c89b5e;
      padding: 6px 8px;
      border-radius: 0 6px 6px 0;
    }
    .card-actions {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px;
      padding-top: 4px;
      border-top: 1px solid rgba(20, 33, 61, 0.06);
    }
    .notes-btn {
      border: 1px solid rgba(20, 33, 61, 0.14);
      background: #faf8f5;
      color: #14213d;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      padding: 3px 8px;
      border-radius: 999px;
      transition: border-color 0.15s ease, background-color 0.15s ease;
    }
    .notes-btn:hover {
      border-color: #c89b5e;
      background: rgba(200, 155, 94, 0.12);
    }
    .link-btn {
      font-size: 12px;
      font-weight: 700;
      color: #14213d;
      text-decoration: none;
    }
    .link-btn:hover {
      color: #c89b5e;
      text-decoration: underline;
    }
    .remove-btn {
      border: none;
      background: transparent;
      color: rgba(183, 28, 28, 0.76);
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      padding: 3px 6px;
      border-radius: 6px;
    }
    .remove-btn:hover {
      background: rgba(183, 28, 28, 0.08);
      color: #b71c1c;
    }
  </style>
</head>
<body>
  <div id="sidepanel-root"></div>
  <script type="module" src="./index.js"></script>
</body>
</html>
`
    );
  }

  if (hasWorkspace) {
    await mkdir(join(outdir, 'app/workspace'), {
      recursive: true,
    });

    await writeFile(
      join(outdir, 'app/workspace/index.html'),
      `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Nhiko — Workspace</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      min-height: 100%;
      background: #FAF8F5;
      color: #14213D;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    #workspace-root {
      flex: 1;
      min-height: 0;
      width: 100%;
      display: flex;
      flex-direction: column;
    }
  </style>
</head>
<body>
  <div id="workspace-root"></div>
  <script type="module" src="./index.js"></script>
</body>
</html>
`
    );
  }

  if (hasOffscreen) {
    await mkdir(join(outdir, 'app/offscreen'), {
      recursive: true,
    });

    await writeFile(
      join(outdir, 'app/offscreen/index.html'),
      `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>Nhiko Offscreen</title>
</head>
<body>
  <script type="module" src="./index.js"></script>
</body>
</html>
`
    );

    if (!hasAppOffscreen) {
      await writeFile(
        join(outdir, 'app/offscreen/index.js'),
        `import { OffscreenBrowser } from '../../packages/capabilities/browser/engine/offscreen.js';

console.log('[Nhiko:Offscreen] Offscreen runtime document initialized');
const offscreenBrowser = new OffscreenBrowser();
offscreenBrowser.innervate();
`
      );
    }
  }
}

// --------------------------------------------------
// Output validation
// --------------------------------------------------

function validateBuild() {
  const required = [
    'manifest.json',
    'icons/icon-16.png',
    'icons/icon-32.png',
    'icons/icon-48.png',
    'icons/icon-128.png',
    'app/engine/index.js',
    'app/pages/index.js',
    'app/pages/index.html',
    'app/shards/page-events.js',
  ];

  if (hasSidePanel) {
    required.push(
      'app/sidepanel/index.js',
      'app/sidepanel/index.html',
    );
  }

  if (hasWorkspace) {
    required.push(
      'app/workspace/index.js',
      'app/workspace/index.html',
    );
  }

  if (hasOffscreen) {
    required.push(
      'app/offscreen/index.js',
      'app/offscreen/index.html',
      'app/offscreen/workers/silero-vad.worker.js',
      'app/offscreen/workers/piper-vits.worker.js',
      'app/offscreen/workers/embeddings.worker.js',
      'app/offscreen/workers/vad-capture.worklet.js',
      'vendor/ort-transformers/ort-wasm-simd-threaded.jsep.mjs',
      ...(bundleLocalModels ? ['vendor/vad/silero_vad.onnx'] : []),
    );
  }

  const missing = required.filter(
    (file) => !existsSync(join(outdir, file))
  );

  if (missing.length > 0) {
    throw new Error(
      `Incomplete Nhiko build. Missing:\n${missing.join('\n')}`
    );
  }

  console.log('Nhiko: build validated successfully.');
}

// --------------------------------------------------
// Package extension ZIP (ready for Chrome Web Store / unpacked distribution)
// --------------------------------------------------

async function packageExtensionZip() {
  const zipFilename = `nhiko-v${manifest.version}.zip`;
  const zipPath = join(root, zipFilename);

  await rm(zipPath, { force: true });

  if (process.platform === 'win32') {
    const stageDir = join(root, '.nhiko-zip-stage');
    await rm(stageDir, { recursive: true, force: true });
    try {
      await cp(outdir, stageDir, {
        recursive: true,
        filter: (src) => !src.endsWith('.map') && !src.endsWith('.DS_Store'),
      });
      execFileSync(
        'powershell',
        [
          '-NoProfile',
          '-Command',
          `Compress-Archive -Path '${stageDir}\\*' -DestinationPath '${zipPath}' -Force`,
        ],
        { stdio: 'pipe' }
      );
    } finally {
      await rm(stageDir, { recursive: true, force: true });
    }
  } else {
    execFileSync(
      'zip',
      ['-r', '-q', zipPath, '.', '-x', '*.map', '-x', '*.DS_Store', '-x', '__MACOSX/*'],
      { cwd: outdir, stdio: 'pipe' }
    );
  }

  const info = await stat(zipPath);
  const sizeMb = (info.size / (1024 * 1024)).toFixed(2);
  console.log(`Nhiko: extension ZIP packaged at ${zipPath} (${sizeMb} MB)`);

  return zipPath;
}

// --------------------------------------------------
// Build
// --------------------------------------------------

const configs = [
  modular,
  engine,
  shards,
  worklets,
];

await rm(outdir, {
  recursive: true,
  force: true,
});

await assets();

if (watch) {
  const contexts = [];

  try {
    // Initialize sequentially.
    for (const config of configs) {
      const ctx = await context(config);
      contexts.push(ctx);
    }

    // Ensure all initial outputs exist before reporting readiness.
    for (const ctx of contexts) {
      await ctx.rebuild();
    }

    validateBuild();

    for (const ctx of contexts) {
      await ctx.watch();
    }

    console.log(
      'Nhiko: watching. Load the extension from dist/.'
    );
  } catch (error) {
    await Promise.all(
      contexts.map((ctx) => ctx.dispose())
    );

    throw error;
  }

  const stop = async () => {
    await Promise.all(
      contexts.map((ctx) => ctx.dispose())
    );

    process.exit(0);
  };

  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
} else {
  // Sequential builds avoid concurrent writes to dist.
  for (const config of configs) {
    await build(config);
  }

  validateBuild();

  console.log(
    `Nhiko: extension built at ${outdir}`
  );

  if (!skipZip) {
    const appCheckDebugEmbedded = firebaseBuildConfig?.appCheck?.mode === 'debug';
    if (appCheckDebugEmbedded) {
      const staleZips = readdirSync(root).filter((name) => /^nhiko-v.+\.zip$/.test(name));
      for (const staleZip of staleZips) {
        await rm(join(root, staleZip), { force: true });
      }
      console.warn(
        '⚠️  Nhiko: ZIP NOT generated — App Check is in "debug" mode and the debug token would be published inside the extension.\n' +
        '   dist/ is built for local testing only. Set NHIKO_FIREBASE_APP_CHECK_MODE=custom (with NHIKO_FIREBASE_APP_CHECK_ENDPOINT) or "none" to package a release ZIP.'
      );
    } else {
      await packageExtensionZip();
    }
  }
}