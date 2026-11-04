#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path, { dirname, relative, resolve } from 'node:path';
import * as vite from 'vite';
import viteNodeResolveModule from '@rollup/plugin-node-resolve';
import viteCommonjsModule from '@rollup/plugin-commonjs';

const viteNodeResolve =
  viteNodeResolveModule.default || viteNodeResolveModule;
const viteCommonjs =
  viteCommonjsModule.default || viteCommonjsModule;

const VENDOR_EXCLUDE_PREFIXES = [
  '@nhiko/',
  '@extensio/uca',
  '@uca/',
  './',
  '../',
  '/',
  'src/',
];

const OFFSCREEN_HTML_CONTENT = [
  '<!doctype html>',
  '<html>',
  '  <head>',
  '    <meta charset="utf-8" />',
  '    <meta name="viewport" content="width=device-width, initial-scale=1" />',
  '    <title>Nhiko Offscreen Context</title>',
  '  </head>',
  '  <body>',
  '    <script type="module" src="./context-loader.mjs"></script>',
  '  </body>',
  '</html>',
  '',
].join('\n');

const CONTEXT_LOADER_CONTENT = [
  "const CHANNEL_LOAD_CONTEXT = 'channel::load-context';",
  'const loadedPaths = new Set();',
  'const runtime =',
  "  (typeof chrome !== 'undefined' && chrome.runtime) ||",
  "  (typeof browser !== 'undefined' && browser.runtime) ||",
  '  null;',
  '',
  'async function loadContextModule(modulePath) {',
  '  if (modulePath && !loadedPaths.has(modulePath)) {',
  '    loadedPaths.add(modulePath);',
  '    try {',
  '      await import(modulePath);',
  '    } catch (err) {',
  '      loadedPaths.delete(modulePath);',
  "      console.error('[Nhiko Offscreen] Could not import context module:', modulePath, err);",
  '    }',
  '  }',
  '}',
  '',
  "loadContextModule('./context.mjs');",
  '',
  'if (runtime?.onMessage) {',
  '  runtime.onMessage.addListener((message, _sender, sendResponse) => {',
  '    const { channel = "" } = message || {};',
  '    let handled = false;',
  '    if (channel === CHANNEL_LOAD_CONTEXT) {',
  '      const { command, payload } = message.data || {};',
  "      if (command === 'load-context') {",
  '        const paths = Array.isArray(payload?.paths)',
  '          ? payload.paths',
  '          : payload?.path',
  '            ? [payload.path]',
  '            : [];',
  '        Promise.all(paths.map((p) => loadContextModule(p))).then(() => {',
  "          if (typeof sendResponse === 'function') {",
  "            sendResponse({ status: 'loaded', paths });",
  '          }',
  '        });',
  '        handled = true;',
  '      }',
  '    }',
  '    return handled;',
  '  });',
  '}',
  '',
  'if (runtime?.sendMessage) {',
  '  Promise.resolve(',
  '    runtime.sendMessage({',
  '      channel: CHANNEL_LOAD_CONTEXT,',
  "      data: { command: 'ready' },",
  '    }),',
  '  )',
  '    .then(async (response) => {',
  '      const paths = response?.data?.payload?.paths;',
  '      if (Array.isArray(paths)) {',
  '        await Promise.all(paths.map((p) => loadContextModule(p)));',
  '      }',
  '    })',
  '    .catch(() => {});',
  '}',
  '',
].join('\n');

function readJsonFile(filePath) {
  let parsed = null;
  try {
    const abs = resolve(filePath);
    if (fs.existsSync(abs)) {
      parsed = JSON.parse(fs.readFileSync(abs, 'utf-8'));
    }
  } catch {
    parsed = null;
  }
  return parsed;
}

function findWorkspaceRoot(startDir) {
  let current = startDir;
  let found = startDir;
  while (current !== dirname(current)) {
    const pkgPath = resolve(current, 'package.json');
    if (fs.existsSync(pkgPath)) {
      const pkg = readJsonFile(pkgPath);
      if (Array.isArray(pkg?.workspaces)) {
        found = current;
        break;
      }
    }
    current = dirname(current);
  }
  return found;
}

function findUcaPackageDirs(startDir) {
  const workspaceRoot = findWorkspaceRoot(startDir);
  const ucasGroupDir = resolve(workspaceRoot, 'packages', 'ucas');
  const dirs = [];
  if (fs.existsSync(ucasGroupDir)) {
    for (const entry of fs.readdirSync(ucasGroupDir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        dirs.push(resolve(ucasGroupDir, entry.name));
      }
    }
  }
  return dirs;
}

function findCapabilityPackageDirs(startDir) {
  const workspaceRoot = findWorkspaceRoot(startDir);
  const capGroupDir = resolve(workspaceRoot, 'packages', 'capabilities');
  const dirs = [];
  if (fs.existsSync(capGroupDir)) {
    for (const entry of fs.readdirSync(capGroupDir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        dirs.push(resolve(capGroupDir, entry.name));
      }
    }
  }
  return dirs;
}

function inspectUcaPackage(pkgDir) {
  const entryPath = resolve(pkgDir, 'src', 'index.mts');
  let inspection = null;
  if (fs.existsSync(entryPath)) {
    const code = fs.readFileSync(entryPath, 'utf-8');
    const classMatch = code.match(/export\s+class\s+(\w+)\s+extends\s+Uca\b/);
    if (classMatch) {
      inspection = {
        className: classMatch[1],
        entryPath,
        hasCommunication:
          /capability-communication\b|\bcatalogCommunication\b/.test(code),
        hasEngine: /capability-engine\b|\bcatalogEngine\b/.test(code),
        hasMemory: /capability-memory\b|\bcatalogMemory\b/.test(code),
        hasPage: /capability-page\b|\bcatalogPage\b/.test(code),
        hasShard: /capability-shard\b|\bcatalogShard\b/.test(code),
        pkgDir,
        ucaName: path.basename(pkgDir),
      };
    }
  }
  return inspection;
}

function inspectAllWorkspaceCapabilities(startDir) {
  const ucaDirs = findUcaPackageDirs(startDir);
  const capDirs = findCapabilityPackageDirs(startDir);
  let usesEngine = false;
  let usesPage = false;
  let usesShard = false;
  let usesStorage = false;

  for (const dir of ucaDirs) {
    const info = inspectUcaPackage(dir);
    if (info) {
      if (info.hasEngine) usesEngine = true;
      if (info.hasPage) usesPage = true;
      if (info.hasShard) usesShard = true;
      if (info.hasCommunication || info.hasMemory) usesStorage = true;
    }
  }

  for (const dir of capDirs) {
    const capName = path.basename(dir);
    if (capName === 'communication' || capName === 'memory') {
      usesStorage = true;
    }
  }

  return {
    usesEngine,
    usesPage,
    usesShard,
    usesStorage,
  };
}

function readPackageExports(pkgDir) {
  const pkg = readJsonFile(resolve(pkgDir, 'package.json'));
  const entryPoints = [];
  if (pkg?.exports) {
    const exportsField = pkg.exports;
    if (typeof exportsField === 'string') {
      entryPoints.push(resolve(pkgDir, exportsField));
    } else if (typeof exportsField === 'object') {
      for (const key of Object.keys(exportsField)) {
        const exportEntry = exportsField[key];
        if (typeof exportEntry === 'string') {
          entryPoints.push(resolve(pkgDir, exportEntry));
        } else if (exportEntry && typeof exportEntry === 'object') {
          const target = exportEntry.import || exportEntry.default;
          if (typeof target === 'string') {
            entryPoints.push(resolve(pkgDir, target));
          }
        }
      }
    }
  }
  return entryPoints.filter((file) => fs.existsSync(file));
}

function getWorkspaceEntryPoints(cwd) {
  const entries = new Set(readPackageExports(cwd));
  for (const ucaDir of findUcaPackageDirs(cwd)) {
    if (resolve(ucaDir) !== resolve(cwd)) {
      const mainEntry = resolve(ucaDir, 'src', 'index.mts');
      if (fs.existsSync(mainEntry)) {
        entries.add(mainEntry);
      }
    }
  }
  return Array.from(entries).filter((file) => !file.endsWith('.d.mts'));
}

function collectManifestImages(manifest) {
  const imagePaths = [];
  const pushIcons = (iconField) => {
    if (typeof iconField === 'string') {
      imagePaths.push(iconField);
    } else if (iconField && typeof iconField === 'object') {
      imagePaths.push(...Object.values(iconField));
    }
  };
  pushIcons(manifest.icons);
  pushIcons(manifest.action?.default_icon);
  return Array.from(new Set(imagePaths.filter((p) => typeof p === 'string')));
}

function copyManifestImages(manifest, outDir, rootDir) {
  const images = collectManifestImages(manifest);
  for (const rel of images) {
    const cleanRel = rel.replace(/^([/\\])+/g, '');
    const candidates = [
      resolve(rootDir, cleanRel),
      resolve(rootDir, 'src', cleanRel),
    ];
    const srcAbs = candidates.find((c) => fs.existsSync(c));
    if (srcAbs) {
      const destAbs = resolve(outDir, cleanRel);
      fs.mkdirSync(dirname(destAbs), { recursive: true });
      fs.copyFileSync(srcAbs, destAbs);
    }
  }
}

function buildExtensionManifest(cwd, outDir, targetBrowser) {
  const manifestCandidates = [
    resolve(cwd, 'src', 'manifest.json'),
    resolve(cwd, 'manifest.json'),
  ];
  const manifestSourcePath = manifestCandidates.find((p) => fs.existsSync(p));
  const baseManifest = manifestSourcePath
    ? readJsonFile(manifestSourcePath) || {}
    : {};
  const capabilitiesUsed = inspectAllWorkspaceCapabilities(cwd);

  const permissions = new Set(
    Array.isArray(baseManifest.permissions) ? baseManifest.permissions : [],
  );
  if (capabilitiesUsed.usesStorage) {
    permissions.add('storage');
  }
  if (capabilitiesUsed.usesEngine) {
    permissions.add('offscreen');
    permissions.add('tabs');
  } else if (capabilitiesUsed.usesPage) {
    permissions.add('tabs');
  }

  const manifest = {
    ...baseManifest,
    permissions: Array.from(permissions),
  };

  if (capabilitiesUsed.usesEngine) {
    manifest.background = {
      service_worker: 'engine/index.mjs',
      type: 'module',
      ...(baseManifest.background || {}),
    };
    manifest.background.service_worker = manifest.background.service_worker
      .replace(/^src\//, '')
      .replace(/\.m?ts$/, '.mjs');
  }

  if (Array.isArray(manifest.content_scripts)) {
    manifest.content_scripts = manifest.content_scripts.map((cs) => ({
      ...cs,
      ...(Array.isArray(cs.js) && {
        js: cs.js.map((s) =>
          s.replace(/^src\//, '').replace(/\.m?ts$/, '.mjs'),
        ),
      }),
    }));
  }

  if (!manifest.content_security_policy) {
    manifest.content_security_policy = {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    };
  }

  if (
    (targetBrowser === 'safari' || targetBrowser === 'firefox') &&
    manifest.background?.service_worker
  ) {
    manifest.background.scripts = [manifest.background.service_worker];
    delete manifest.background.service_worker;
    delete manifest.background.type;
  }

  fs.mkdirSync(outDir, { recursive: true });
  copyManifestImages(manifest, outDir, cwd);
  fs.writeFileSync(
    resolve(outDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2),
    'utf-8',
  );
}

function emitEngineAndOffscreenArtifacts(cwd, outDir) {
  const rootUca = inspectUcaPackage(cwd);
  if (rootUca?.hasEngine) {
    const engineDir = resolve(outDir, 'engine');
    fs.mkdirSync(engineDir, { recursive: true });
    const entryContent = [
      `import { ${rootUca.className} } from '../index.mjs';`,
      `const uca = new ${rootUca.className}();`,
      'uca.innervate();',
      'export { uca };',
      '',
    ].join('\n');

    fs.writeFileSync(resolve(engineDir, 'index.mjs'), entryContent, 'utf-8');
    fs.writeFileSync(resolve(engineDir, 'context.mjs'), entryContent, 'utf-8');
    fs.writeFileSync(
      resolve(engineDir, 'offscreen.html'),
      OFFSCREEN_HTML_CONTENT,
      'utf-8',
    );
    fs.writeFileSync(
      resolve(engineDir, 'context-loader.mjs'),
      CONTEXT_LOADER_CONTENT,
      'utf-8',
    );
  }
}

async function compileStandaloneScript({
  input,
  root,
  outDir,
  format = 'es',
  outFileName,
}) {
  await vite.build({
    root,
    logLevel: 'warn',
    esbuild: {
      target: 'es2022',
      tsconfigRaw: {
        compilerOptions: { experimentalDecorators: false },
      },
    },
    build: {
      outDir,
      emptyOutDir: false,
      lib: {
        entry: input,
        name: 'NhikoBundle',
        formats: [format],
        fileName: () =>
          outFileName ??
          path.basename(input).replace(/\.(tsx|ts|mts|jsx|js)$/, '.mjs'),
      },
      rollupOptions: {
        external: () => false,
        plugins: [
          viteNodeResolve({
            browser: true,
            preferBuiltins: false,
            extensions: ['.mts', '.ts', '.mjs', '.js'],
          }),
          viteCommonjs(),
        ],
      },
    },
  });
}

async function emitSurfacePages(cwd, outDir) {
  const rootUca = inspectUcaPackage(cwd);
  const candidateDirs = [cwd, ...findUcaPackageDirs(cwd)];
  const visitedDirs = new Set();

  for (const pkgDir of candidateDirs) {
    const absDir = resolve(pkgDir);
    if (!visitedDirs.has(absDir)) {
      visitedDirs.add(absDir);
      const ucaInfo = inspectUcaPackage(absDir);
      if (ucaInfo?.hasPage) {
        const isRootPkg = absDir === resolve(cwd);
        const pageName = isRootPkg ? 'main' : ucaInfo.ucaName;
        const pageOutDir = resolve(outDir, 'surface', 'pages', pageName);
        fs.mkdirSync(pageOutDir, { recursive: true });

        const rootCode = rootUca
          ? fs.readFileSync(rootUca.entryPath, 'utf-8')
          : '';
        const shouldMountRootUca =
          rootUca && rootCode.includes(ucaInfo.className);
        const targetClassName = shouldMountRootUca
          ? rootUca.className
          : ucaInfo.className;
        const targetEntryPath = (
          shouldMountRootUca ? rootUca.entryPath : ucaInfo.entryPath
        ).replace(/\\/g, '/');

        const syntheticScript = resolve(pageOutDir, 'index.mts');
        fs.writeFileSync(
          syntheticScript,
          [
            `import { ${targetClassName} } from '${targetEntryPath}';`,
            `const uca = new ${targetClassName}();`,
            'uca.innervate();',
            'export { uca };',
            '',
          ].join('\n'),
          'utf-8',
        );

        await compileStandaloneScript({
          format: 'es',
          input: syntheticScript,
          outDir: pageOutDir,
          outFileName: 'index.mjs',
          root: cwd,
        });

        if (fs.existsSync(syntheticScript)) {
          fs.unlinkSync(syntheticScript);
        }

        const syntheticHtml = resolve(pageOutDir, 'index.html');
        fs.writeFileSync(
          syntheticHtml,
          [
            '<!doctype html>',
            '<html lang="es" style="background-color: #FAF8F5; color-scheme: light;">',
            '  <head>',
            '    <meta charset="UTF-8" />',
            `    <title>${ucaInfo.className}</title>`,
            '    <style>html, body { margin: 0; width: 100%; height: 100dvh; overflow: hidden; background-color: #FAF8F5; color: #14213D; }</style>',
            '  </head>',
            '  <body>',
            `    <div id="${pageName}-root"></div>`,
            '    <script type="module" src="./index.mjs"></script>',
            '  </body>',
            '</html>',
            '',
          ].join('\n'),
          'utf-8',
        );
      }
    }
  }
}

async function emitSurfaceShards(cwd, outDir) {
  const manifestPath = resolve(outDir, 'manifest.json');
  const manifest = readJsonFile(manifestPath);
  const rootUca = inspectUcaPackage(cwd);
  if (Array.isArray(manifest?.content_scripts)) {
    for (const cs of manifest.content_scripts) {
      for (const jsRel of cs.js || []) {
        const shardName = path.basename(jsRel, path.extname(jsRel));
        const shardOutDir = dirname(resolve(outDir, jsRel));
        const shardOutName = path.basename(jsRel);

        let targetUca = null;
        if (
          (shardName === 'main' || shardName === path.basename(cwd)) &&
          rootUca?.hasShard
        ) {
          targetUca = rootUca;
        } else {
          for (const dir of findUcaPackageDirs(cwd)) {
            if (path.basename(dir) === shardName) {
              const info = inspectUcaPackage(dir);
              if (info?.hasShard) {
                targetUca = info;
              }
            }
          }
        }

        if (targetUca) {
          fs.mkdirSync(shardOutDir, { recursive: true });
          const syntheticShard = resolve(
            shardOutDir,
            `__synthetic_${shardName}.mts`,
          );
          const normalizedEntry = targetUca.entryPath.replace(/\\/g, '/');
          fs.writeFileSync(
            syntheticShard,
            [
              `import { ${targetUca.className} } from '${normalizedEntry}';`,
              `const uca = new ${targetUca.className}();`,
              'uca.innervate();',
              '',
            ].join('\n'),
            'utf-8',
          );

          await compileStandaloneScript({
            format: 'iife',
            input: syntheticShard,
            outDir: shardOutDir,
            outFileName: shardOutName,
            root: cwd,
          });

          if (fs.existsSync(syntheticShard)) {
            fs.unlinkSync(syntheticShard);
          }
        }
      }
    }
  }
}

function getAllMjsFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...getAllMjsFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.mjs')) {
      files.push(fullPath);
    }
  }
  return files;
}

function extractBareImports(code) {
  const results = [];
  const importRegex =
    /import\s+((?:[\w*\s{},]*)\s+from\s+)?["']([^\.\/][^"']*)["']/g;
  const exportRegex =
    /export\s+{([^}]+)}\s+from\s+["']([^\.\/][^"']*)["']/g;
  let match;

  while ((match = importRegex.exec(code))) {
    const [, specifiers, mod] = match;
    const imports = [];
    if (specifiers) {
      const cleaned = specifiers.replace(/from\s+$/, '').trim();
      const namedMatch = cleaned.match(/{([^}]*)}/);
      if (namedMatch) {
        namedMatch[1].split(',').forEach((k) => {
          const key = k.trim().split(' as ')[0];
          if (key) imports.push(key);
        });
      }
    }
    results.push({ imports, module: mod });
  }

  while ((match = exportRegex.exec(code))) {
    const [, specifiers, mod] = match;
    const imports = specifiers
      .split(',')
      .map((k) => k.trim().split(' as ')[0])
      .filter(Boolean);
    results.push({ imports, module: mod });
  }

  return results;
}

function isVendorExcluded(mod) {
  return VENDOR_EXCLUDE_PREFIXES.some((p) => mod.startsWith(p));
}

function getBareImportModuleName(mod) {
  let name = mod.split('/')[0];
  if (mod.startsWith('@')) {
    const parts = mod.split('/');
    name = parts.length >= 2 ? `${parts[0]}/${parts[1]}` : mod;
  }
  return name;
}

async function generateVendorModules(distPath, cwd) {
  const mjsFiles = getAllMjsFiles(distPath);
  const vendorImportsMap = new Map();

  for (const file of mjsFiles) {
    const code = fs.readFileSync(file, 'utf-8');
    const bareImports = extractBareImports(code);
    for (const bareImport of bareImports) {
      if (!isVendorExcluded(bareImport.module)) {
        const moduleName = getBareImportModuleName(bareImport.module);
        const prev = vendorImportsMap.get(moduleName) || [];
        vendorImportsMap.set(moduleName, [
          ...prev,
          { ...bareImport, importer: file },
        ]);
      }
    }
  }

  for (const [moduleName, entries] of vendorImportsMap.entries()) {
    const vendorDir = resolve(distPath, 'node-modules', moduleName);
    const vendorFile = resolve(vendorDir, 'index.mts');
    fs.mkdirSync(vendorDir, { recursive: true });

    const importMap = new Map();
    for (const entry of entries) {
      if (!importMap.has(entry.module)) {
        importMap.set(entry.module, new Set());
      }
      const set = importMap.get(entry.module);
      for (const imp of entry.imports) {
        set.add(imp);
      }
    }

    let content = '';
    for (const [modName, impSet] of importMap.entries()) {
      const impList = Array.from(impSet).join(', ');
      if (!impList) {
        content += `export * from '${modName}';\n`;
      } else {
        content += `import { ${impList} } from '${modName}';\nexport { ${impList} };\n`;
      }
    }

    fs.writeFileSync(vendorFile, content, 'utf-8');
    await compileStandaloneScript({
      format: 'es',
      input: vendorFile,
      outDir: vendorDir,
      outFileName: 'index.mjs',
      root: cwd,
    });
    if (fs.existsSync(vendorFile)) {
      fs.unlinkSync(vendorFile);
    }

    for (const { module: rawMod, importer } of entries) {
      const importerDir = dirname(importer);
      const rawRelative = relative(importerDir, vendorDir).replace(/\\/g, '/');
      const relPath = rawRelative.startsWith('.')
        ? rawRelative
        : `./${rawRelative}`;
      const code = fs.readFileSync(importer, 'utf-8');
      const regex = new RegExp(`(['"])${rawMod}\\1`, 'g');
      fs.writeFileSync(
        importer,
        code.replace(regex, `'${relPath}/index.mjs'`),
        'utf-8',
      );
    }
  }
}

async function buildMainModuleGraph(input, root, outDir) {
  const tsconfigPath = resolve(root, 'tsconfig.json');
  const tsconfigRaw = fs.existsSync(tsconfigPath)
    ? readJsonFile(tsconfigPath) || {}
    : {};

  await vite.build({
    root,
    logLevel: 'info',
    esbuild: {
      target: 'es2022',
      tsconfigRaw,
    },
    build: {
      cssCodeSplit: true,
      ssr: false,
      ssrManifest: false,
      target: 'esnext',
      minify: false,
      modulePreload: false,
      emptyOutDir: false,
      rollupOptions: {
        input,
        preserveEntrySignatures: 'strict',
        external: (id) => {
          const isInternal =
            id.startsWith('./') ||
            id.startsWith('../') ||
            id.startsWith('src/') ||
            id.startsWith('/') ||
            /^[A-Za-z]:[\\/]/.test(id) ||
            id.startsWith('@nhiko/') ||
            id.startsWith('@extensio/uca') ||
            id.startsWith('@uca/');
          return !isInternal;
        },
        output: {
          entryFileNames: (chunk) => {
            const rawFacade = chunk.facadeModuleId
              ? chunk.facadeModuleId.split('?')[0].replace(/\\/g, '/')
              : '';
            const normalizedRootSrc = resolve(root, 'src').replace(/\\/g, '/');
            const stripExt = (p) => p.replace(/\.(m?[jt]sx?|c[jt]s)$/, '');
            let outputName = '';

            if (rawFacade) {
              if (rawFacade.startsWith(`${normalizedRootSrc}/`)) {
                const rel = stripExt(
                  rawFacade.slice(normalizedRootSrc.length + 1),
                );
                outputName = `${rel}.mjs`;
              } else {
                const ucaMatch = rawFacade.match(
                  /\/packages\/ucas\/([^/]+)\/src\/(.+)$/,
                );
                const capMatch = rawFacade.match(
                  /\/packages\/capabilities\/([^/]+)\/src\/(.+)$/,
                );
                const ucaSpecMatch = rawFacade.match(
                  /\/uca-specification\/(?:dist|src)\/(.+)$/,
                );

                if (ucaMatch) {
                  outputName = `ucas/${ucaMatch[1]}/${stripExt(ucaMatch[2])}.mjs`;
                } else if (capMatch) {
                  outputName = `capabilities/${capMatch[1]}/${stripExt(capMatch[2])}.mjs`;
                } else if (ucaSpecMatch) {
                  outputName = `node-modules/@extensio/uca/${stripExt(ucaSpecMatch[1])}.mjs`;
                }
              }
            }

            if (!outputName) {
              const sanitized = chunk.name
                .replace(/\\/g, '/')
                .replace(/^(\.\.\/)+/g, '')
                .replace(/\/(\.\.\/)+/g, '/')
                .replace('_virtual', 'node-modules')
                .replace('node_modules', 'node-modules')
                .replace('/packages/', '/');
              outputName = `${sanitized}.mjs`;
            }

            return outputName;
          },
          dir: outDir,
          preserveModules: true,
          preserveModulesRoot: 'src',
          format: 'es',
        },
      },
      lib: {
        formats: ['es'],
        entry: input,
      },
    },
  });
}

async function launchChromeWithExtension(distPath) {
  const platform = os.platform();
  let executable = '';

  if (platform === 'darwin') {
    const candidates = [
      '/Applications/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ];
    executable = candidates.find((p) => fs.existsSync(p)) || '';
  } else if (platform === 'linux') {
    executable = 'chromium';
  }

  if (executable) {
    const tmpProfile = path.join(
      os.tmpdir(),
      `nhiko-chrome-profile-${Date.now()}`,
    );
    fs.mkdirSync(tmpProfile, { recursive: true });
    const args = [
      `--disable-extensions-except=${distPath}`,
      `--load-extension=${distPath}`,
      `--user-data-dir=${tmpProfile}`,
      '--no-first-run',
      'https://example.com',
    ];
    const child = spawn(executable, args, {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
  }
}

async function runBuild({ cwd, browsers, shouldLaunch }) {
  for (const targetBrowser of browsers) {
    const distPath = resolve(cwd, `dist/${targetBrowser}`);
    console.log(`[nhiko-cli] Building UCA extension for ${targetBrowser}...`);

    if (fs.existsSync(distPath)) {
      fs.rmSync(distPath, { force: true, recursive: true });
    }
    fs.mkdirSync(distPath, { recursive: true });

    buildExtensionManifest(cwd, distPath, targetBrowser);

    const entryPoints = getWorkspaceEntryPoints(cwd);
    await buildMainModuleGraph(entryPoints, cwd, distPath);

    emitEngineAndOffscreenArtifacts(cwd, distPath);
    await emitSurfacePages(cwd, distPath);
    await emitSurfaceShards(cwd, distPath);
    await generateVendorModules(distPath, cwd);

    console.log(`[nhiko-cli] Build completed in ${distPath}`);

    if (shouldLaunch && targetBrowser === 'chrome') {
      await launchChromeWithExtension(distPath);
    }
  }
}

async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'build';
  const noLaunch = args.includes('--no-launch');
  const browsersIdx = args.indexOf('--browsers');
  const browsersArg =
    browsersIdx !== -1 && args[browsersIdx + 1]
      ? args[browsersIdx + 1]
      : 'chrome';
  const browsers = browsersArg
    .split(',')
    .map((b) => b.trim())
    .filter(Boolean);

  const shouldLaunch = command === 'dev' ? true : !noLaunch;
  await runBuild({
    browsers,
    cwd: process.cwd(),
    shouldLaunch,
  });
}

main().catch((err) => {
  console.error('[nhiko-cli] Build failed:', err);
  process.exit(1);
});

