import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outdir = join(root, 'dist-site');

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

const envArg = process.argv.find((arg) => arg.startsWith('--env-file='));
const customEnvPath = envArg ? envArg.slice('--env-file='.length) : process.env.NHIKO_ENV_FILE;
const resolvedEnvPath = customEnvPath ? resolve(root, customEnvPath) : join(root, '.env');
const fileEnv = await loadEnvVars(resolvedEnvPath);
const getEnv = (name) => process.env[name] ?? fileEnv[name] ?? '';

const serveMode = process.argv.includes('--serve');
const extensionId = getEnv('NHIKO_EXTENSION_ID').trim();
const chromeStoreUrl =
  getEnv('NHIKO_CHROME_WEB_STORE_URL').trim() ||
  'https://chromewebstore.google.com/';

const firebaseApiKey = getEnv('NHIKO_FIREBASE_API_KEY').trim();
const firebaseProjectId = getEnv('NHIKO_FIREBASE_PROJECT_ID').trim();
const firebaseAppId = getEnv('NHIKO_FIREBASE_APP_ID').trim();
const hasFirebaseSiteConfig = Boolean(firebaseApiKey && firebaseProjectId && firebaseAppId);

const firebaseSiteConfig = hasFirebaseSiteConfig
  ? {
      apiKey: firebaseApiKey,
      ...(getEnv('NHIKO_FIREBASE_AUTH_DOMAIN').trim()
        ? { authDomain: getEnv('NHIKO_FIREBASE_AUTH_DOMAIN').trim() }
        : {}),
      projectId: firebaseProjectId,
      ...(getEnv('NHIKO_FIREBASE_STORAGE_BUCKET').trim()
        ? { storageBucket: getEnv('NHIKO_FIREBASE_STORAGE_BUCKET').trim() }
        : {}),
      ...(getEnv('NHIKO_FIREBASE_MESSAGING_SENDER_ID').trim()
        ? { messagingSenderId: getEnv('NHIKO_FIREBASE_MESSAGING_SENDER_ID').trim() }
        : {}),
      appId: firebaseAppId,
      ...(getEnv('NHIKO_FIREBASE_MEASUREMENT_ID').trim()
        ? { measurementId: getEnv('NHIKO_FIREBASE_MEASUREMENT_ID').trim() }
        : {}),
    }
  : null;

const minFetchRaw = Number.parseInt(getEnv('NHIKO_REMOTE_CONFIG_MIN_FETCH_MS'), 10);
const siteFlagDefaults = {
  siteEnabled: getEnv('NHIKO_SITE_ENABLED_DEFAULT').trim().toLowerCase() === 'true',
  betaGateEnabled: getEnv('NHIKO_SITE_BETA_GATE_DEFAULT').trim().toLowerCase() === 'true',
  minFetchIntervalMs:
    Number.isFinite(minFetchRaw) && minFetchRaw >= 0
      ? minFetchRaw
      : serveMode
        ? 0
        : 60000,
  launchBadge: getEnv('NHIKO_SITE_LAUNCH_BADGE_DEFAULT').trim(),
  launchDate: getEnv('NHIKO_SITE_LAUNCH_DATE_DEFAULT').trim(),
  launchCtaUrl: getEnv('NHIKO_SITE_LAUNCH_CTA_URL_DEFAULT').trim(),
  allowPreviewParam:
    serveMode ||
    getEnv('NHIKO_SITE_ALLOW_PREVIEW_PARAM').trim().toLowerCase() === 'true',
};

function buildHtmlDocument(options) {
  const { title, description, lang, siteJsVersion } = options;
  const scriptSrc = siteJsVersion ? `/assets/site.js?v=${siteJsVersion}` : '/assets/site.js';
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <link rel="icon" type="image/svg+xml" href="/icons/logo.svg">
  <link rel="apple-touch-icon" href="/icons/icon-128.png">
  <style>
    html, body {
      margin: 0;
      padding: 0;
      min-height: 100%;
      background-color: #FAF8F5;
      background-image:
        radial-gradient(circle at 18% 16%, rgba(200, 155, 94, 0.20) 0%, transparent 48%),
        radial-gradient(circle at 84% 82%, rgba(245, 158, 11, 0.14) 0%, transparent 52%),
        linear-gradient(160deg, #FDFBF7 0%, #FAF5EC 52%, #F3E9D8 100%);
      color: #14213D;
      font-family: "Sora", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .nhiko-boot-shell {
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 14px;
      text-align: center;
      padding: 24px;
    }
    .nhiko-boot-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 8px 16px;
      border-radius: 999px;
      background: linear-gradient(135deg, #FFFDF9 0%, #FBF3E4 100%);
      border: 1px solid rgba(200, 155, 94, 0.34);
      font-size: 13px;
      font-weight: 600;
      color: #14213D;
    }
  </style>
</head>
<body>
  <div id="app">
    <div class="nhiko-boot-shell">
      <img src="/icons/logo.svg" alt="Nhiko" width="56" height="56">
      <div class="nhiko-boot-pill">Nhiko</div>
    </div>
  </div>
  <script type="module" src="${scriptSrc}"></script>
</body>
</html>
`;
}

await rm(outdir, { recursive: true, force: true });
await mkdir(join(outdir, 'assets'), { recursive: true });
await mkdir(join(outdir, 'icons'), { recursive: true });
await mkdir(join(outdir, 'privacy'), { recursive: true });

await build({
  absWorkingDir: root,
  entryPoints: [join(root, 'site', 'index.mts')],
  outfile: join(outdir, 'assets', 'site.js'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['chrome120', 'safari16', 'firefox120'],
  minify: !serveMode,
  sourcemap: serveMode,
  define: {
    __NHIKO_EXTENSION_ID__: JSON.stringify(extensionId),
    __NHIKO_CHROME_STORE_URL__: JSON.stringify(chromeStoreUrl),
    __NHIKO_FIREBASE_SITE_CONFIG__: JSON.stringify(firebaseSiteConfig),
    __NHIKO_SITE_FLAG_DEFAULTS__: JSON.stringify(siteFlagDefaults),
  },
});

await build({
  absWorkingDir: root,
  entryPoints: [join(root, 'site', 'worker', 'beta-gate.mts')],
  outfile: join(outdir, '_worker.js'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  minify: !serveMode,
});

const siteJsBytes = await readFile(join(outdir, 'assets', 'site.js'));
const siteJsHash = createHash('sha256').update(siteJsBytes).digest('hex').slice(0, 10);

for (const iconFile of ['logo.svg', 'icon-32.png', 'icon-128.png']) {
  const srcPath = join(root, 'app', 'icons', iconFile);
  if (existsSync(srcPath)) {
    await cp(srcPath, join(outdir, 'icons', iconFile));
  }
}

await writeFile(
  join(outdir, 'index.html'),
  buildHtmlDocument({
    lang: 'es',
    siteJsVersion: siteJsHash,
    title: 'Nhiko — Tu asesor de confianza desde el primer piso hasta el notario',
    description:
      'Nhiko te acompaña en tu ordenador y en tu móvil para buscar vivienda, comparar tus pisos favoritos y entender hipotecas, arras y notaría sin tecnicismos.',
  }),
);

await writeFile(
  join(outdir, 'privacy', 'index.html'),
  buildHtmlDocument({
    lang: 'es',
    siteJsVersion: siteJsHash,
    title: 'Nhiko — Privacidad y Seguridad',
    description:
      'Tus pisos, citas y promociones se guardan únicamente en tu dispositivo. Solo verificamos tu correo y nombre con tu cuenta de Google para proteger el acceso.',
  }),
);

await writeFile(
  join(outdir, '_headers'),
  `/*
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin-allow-popups
  Content-Security-Policy: default-src 'self'; script-src 'self' https://apis.google.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firebaseremoteconfig.googleapis.com https://firebaseinstallations.googleapis.com https://www.googleapis.com; frame-src 'self' https://*.firebaseapp.com https://accounts.google.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests

/
  Cache-Control: public, max-age=0, must-revalidate

/privacy
  Cache-Control: public, max-age=0, must-revalidate

/assets/*
  Cache-Control: public, max-age=300, must-revalidate

/icons/*
  Cache-Control: public, max-age=86400
`,
);

await writeFile(
  join(outdir, '_redirects'),
  `/privacy /privacy/index.html 200
/* /index.html 200
`,
);

console.log('[build-site] ✅ Web oficial generada en dist-site/ (Cloudflare Pages ready)');

if (serveMode) {
  const mimeTypes = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.css': 'text/css; charset=utf-8',
  };
  const port = 4173;
  const server = http.createServer(async (req, res) => {
    const rawPath = (req.url || '/').split('?')[0];
    let reqUrl;
    try {
      reqUrl = decodeURIComponent(rawPath);
    } catch {
      res.writeHead(400);
      res.end('Bad request');
      return;
    }
    if (reqUrl.startsWith('/api/beta/')) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ authorized: false }));
      return;
    }
    const normalizedRel = reqUrl === '/' ? 'index.html' : reqUrl.replace(/^\/+/, '');
    let filePath = resolve(outdir, normalizedRel);
    if (filePath !== outdir && !filePath.startsWith(`${outdir}${sep}`)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (reqUrl === '/privacy' || reqUrl === '/privacy/') {
      filePath = join(outdir, 'privacy', 'index.html');
    }
    if (!existsSync(filePath)) {
      filePath = join(outdir, 'index.html');
    }
    try {
      const content = await readFile(filePath);
      const mime = mimeTypes[extname(filePath)] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime });
      res.end(content);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`[build-site] 🌐 Previsualización local activa en http://127.0.0.1:${port}`);
  });
}
