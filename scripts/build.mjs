import { build, context } from 'esbuild';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, rm, writeFile, readFile, cp } from 'node:fs/promises';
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
        ...(getEnv('NHIKO_FIREBASE_APP_CHECK_DEBUG_TOKEN')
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
      defaultModel: getEnv('NHIKO_FIREBASE_MODEL') || 'gemini-3.8-flash',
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
const entry = (path) => join(root, path);

const SCOPES = ['engine', 'page', 'shard', 'offscreen'];

const app = {
  engine: entry('app/engine/index.mts'),
  pages: entry('app/pages/index.mts'),
  shards: entry('app/shards/index.mts'),
  offscreen: entry('app/offscreen/index.mts'),
};

// --------------------------------------------------
// Validation
// --------------------------------------------------

for (const scope of ['engine', 'pages', 'shards']) {
  if (!existsSync(app[scope])) {
    throw new Error(`Missing ${scope} entry: ${app[scope]}`);
  }
}

// --------------------------------------------------
// Package entries
// --------------------------------------------------

function packageEntries(group) {
  const base = entry(`packages/${group}`);

  if (!existsSync(base)) {
    return {};
  }

  const result = {};

  for (const item of readdirSync(base, { withFileTypes: true })) {
    if (!item.isDirectory()) continue;

    const packageRoot = join(base, item.name);
    const sourceRoot = join(packageRoot, 'src');

    const prefix = `packages/${group}/${item.name}`;

    // Main package entry
    const index = join(sourceRoot, 'index.mts');

    if (existsSync(index)) {
      result[`${prefix}/index`] = index;
    }

    // Package scope domain entries
    const domainEntries = [
      ['engine/index', 'engine/index.mts'],
      ['engine/offscreen', 'engine/offscreen.mts'],
      ['pages/index', 'pages/index.mts'],
      ['shard/index', 'shard/index.mts'],
    ];

    for (const [subpath, relativePath] of domainEntries) {
      const source = join(sourceRoot, relativePath);
      if (existsSync(source)) {
        result[`${prefix}/${subpath}`] = source;
      }
    }
  }

  return result;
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

const manifest = {
  manifest_version: 3,

  name: 'Nhiko',
  version: pkg.version ?? '1.0.0',

  description:
    pkg.description ??
    'Extensión de navegador con asistente de voz para buscar y comparar viviendas',

  permissions: [
    'storage',
    'unlimitedStorage',
    'tabs',
    'scripting',
    ...(hasOffscreen ? ['offscreen'] : []),
  ],

  content_security_policy: {
    extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
  },

  web_accessible_resources: [
    {
      resources: ['vendor/ort/*', 'vendor/vad/*', 'app/offscreen/workers/*'],
      matches: ['<all_urls>'],
    },
  ],

  host_permissions: ['<all_urls>'],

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

  content_scripts: [
    {
      matches: ['https://*/*'],
      js: ['app/shards/index.js'],
      run_at: 'document_idle',
    },
  ],
};

// --------------------------------------------------
// esbuild common
// --------------------------------------------------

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

    ...packageEntries('ucas'),
    ...packageEntries('capabilities'),

    'vendor/zod': 'zod',
    'vendor/uca/core': '@christian-marino-alvarez/uca-core',
    'app/offscreen/workers/semantic-turn.worker': entry('app/offscreen/workers/semantic-turn.worker.mts'),
    'app/offscreen/workers/silero-vad.worker': entry('app/offscreen/workers/silero-vad.worker.mts'),
    'app/offscreen/workers/piper-vits.worker': entry('app/offscreen/workers/piper-vits.worker.mts'),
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
// Shard build
// --------------------------------------------------

const shards = {
  ...common,

  entryPoints: {
    'app/shards/index': app.shards,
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
    for (const item of readdirSync(ortDistSrc)) {
      if (item.startsWith('ort-wasm') || item.startsWith('ort.wasm')) {
        await cp(join(ortDistSrc, item), join(ortTarget, item));
      }
    }
  }

  // Copiar runtime de Piper (phonemize WASM + datos espeak-ng) y modelo de voz local a dist/vendor/piper/
  const piperAssetsSrc = entry('packages/capabilities/piper/assets');
  if (existsSync(piperAssetsSrc)) {
    const required = [
      'piper_phonemize.wasm',
      'piper_phonemize.data',
      'nhiko.onnx',
      'nhiko.onnx.json',
      'nhiko-medium.onnx',
      'nhiko-medium.onnx.json',
    ];
    const missing = required.filter((file) => !existsSync(join(piperAssetsSrc, file)));
    if (missing.length > 0) {
      console.warn(`[build] ⚠️ Faltan recursos de Piper en ${piperAssetsSrc}: ${missing.join(', ')}`);
    }
    await cp(piperAssetsSrc, join(outdir, 'vendor/piper'), { recursive: true });
  }

  // Copiar modelo neuronal local Silero VAD v5 ONNX a dist/vendor/vad/
  const vadAssetsSrc = entry('packages/capabilities/silero-vad/assets');
  if (existsSync(vadAssetsSrc)) {
    const vadRequired = ['silero_vad.onnx'];
    const vadMissing = vadRequired.filter((file) => !existsSync(join(vadAssetsSrc, file)));
    if (vadMissing.length > 0) {
      console.warn(`[build] ⚠️ Faltan recursos de Silero VAD en ${vadAssetsSrc}: ${vadMissing.join(', ')}`);
    }
    await cp(vadAssetsSrc, join(outdir, 'vendor/vad'), { recursive: true });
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
    'app/shards/index.js',
  ];

  if (hasOffscreen) {
    required.push(
      'app/offscreen/index.js',
      'app/offscreen/index.html',
      'app/offscreen/workers/silero-vad.worker.js',
      'app/offscreen/workers/piper-vits.worker.js',
      'app/offscreen/workers/vad-capture.worklet.js',
      'vendor/vad/silero_vad.onnx'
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
}