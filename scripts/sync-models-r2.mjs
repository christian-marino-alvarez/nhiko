import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const stageRoot = join(root, '.cache', 'nhiko-models');
const args = process.argv.slice(2);

function readFlagValue(flag, fallback) {
  const idx = args.indexOf(flag);
  if (idx >= 0 && args[idx + 1] && !args[idx + 1].startsWith('--')) {
    return args[idx + 1];
  }
  return fallback;
}

const bucketName = readFlagValue('--bucket', 'nhiko-models');
const stageOnly = args.includes('--stage-only');
const dryRun = args.includes('--dry-run');
const skipHf = args.includes('--skip-hf');

const LOCAL_ASSET_ENTRIES = [
  {
    key: 'piper/nhiko-r.onnx',
    src: join(root, 'packages/capabilities/piper/assets/nhiko-r.onnx'),
  },
  {
    key: 'piper/nhiko.onnx-r.json',
    src: join(root, 'packages/capabilities/piper/assets/nhiko.onnx-r.json'),
  },
  {
    key: 'piper/piper_phonemize.wasm',
    src: join(root, 'packages/capabilities/piper/assets/piper_phonemize.wasm'),
  },
  {
    key: 'piper/piper_phonemize.data',
    src: join(root, 'packages/capabilities/piper/assets/piper_phonemize.data'),
  },
  {
    key: 'vad/silero_vad.onnx',
    src: join(root, 'packages/capabilities/silero-vad/assets/silero_vad.onnx'),
  },
  {
    key: 'runtime/ort-transformers/ort-wasm-simd-threaded.jsep.wasm',
    src: existsSync(
      join(
        root,
        'node_modules/@huggingface/transformers/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm',
      ),
    )
      ? join(
          root,
          'node_modules/@huggingface/transformers/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm',
        )
      : join(root, 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm'),
  },
];

const HF_MODEL_SPECS = [
  {
    repoId: 'onnx-community/embeddinggemma-300m-ONNX',
    modelFiles: [/^model_q4\.onnx(?:_data.*)?$/],
  },
  {
    repoId: 'Xenova/multilingual-e5-small',
    modelFiles: [/^model_quantized\.onnx(?:_data.*)?$/],
  },
];

const ROOT_CONFIG_FILES = new Set([
  'config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'special_tokens_map.json',
  'README.md',
  'LICENSE',
]);

function resolveContentType(key) {
  if (key.endsWith('.json')) return 'application/json';
  if (key.endsWith('.wasm')) return 'application/wasm';
  if (key.endsWith('.md')) return 'text/markdown; charset=utf-8';
  if (key.endsWith('.txt') || key.endsWith('/LICENSE')) return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

function formatMb(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function computeSha256(filePath) {
  const buf = await readFile(filePath);
  return createHash('sha256').update(buf).digest('hex');
}

async function stageLocalAssets() {
  const entries = [];
  for (const item of LOCAL_ASSET_ENTRIES) {
    if (!existsSync(item.src)) {
      throw new Error(`Missing local model asset: ${item.src}`);
    }
    const info = await stat(item.src);
    const dest = join(stageRoot, item.key);
    if (!dryRun) {
      await mkdir(dirname(dest), { recursive: true });
      await copyFile(item.src, dest);
    }
    entries.push({
      key: item.key,
      localPath: dryRun ? item.src : dest,
      bytes: info.size,
      contentType: resolveContentType(item.key),
    });
  }
  return entries;
}

async function fetchHfTree(repoId, subpath = '') {
  const suffix = subpath ? `/${subpath}` : '';
  const url = `https://huggingface.co/api/models/${repoId}/tree/main${suffix}`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Hugging Face API failed (${resp.status}) for ${url}`);
  }
  return await resp.json();
}

function shouldIncludeRootHfFile(name) {
  return ROOT_CONFIG_FILES.has(name) || /^LICENSE/i.test(name);
}

async function downloadToFile(url, destPath) {
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Download failed (${resp.status}): ${url}`);
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  await mkdir(dirname(destPath), { recursive: true });
  await writeFile(destPath, buf);
  return buf.byteLength;
}

async function stageHfModels() {
  const entries = [];
  for (const spec of HF_MODEL_SPECS) {
    const rootTree = await fetchHfTree(spec.repoId);
    const selected = [];
    for (const node of rootTree) {
      if (node.type === 'file' && shouldIncludeRootHfFile(node.path)) {
        selected.push({ path: node.path, size: Number(node.size ?? 0) });
      }
    }
    const hasOnnxDir = rootTree.some((node) => node.type === 'directory' && node.path === 'onnx');
    if (hasOnnxDir) {
      const onnxTree = await fetchHfTree(spec.repoId, 'onnx');
      for (const node of onnxTree) {
        const baseName = String(node.path).replace(/^onnx\//, '');
        if (node.type === 'file' && spec.modelFiles.some((re) => re.test(baseName))) {
          selected.push({ path: node.path, size: Number(node.size ?? 0) });
        }
      }
    }
    for (const file of selected) {
      const key = `${spec.repoId}/resolve/main/${file.path}`;
      const url = `https://huggingface.co/${key}`;
      const dest = join(stageRoot, key);
      let bytes = file.size;
      if (!dryRun) {
        if (existsSync(dest)) {
          const existing = await stat(dest);
          if (bytes > 0 && existing.size === bytes) {
            bytes = existing.size;
          } else {
            bytes = await downloadToFile(url, dest);
          }
        } else {
          bytes = await downloadToFile(url, dest);
        }
      }
      entries.push({
        key,
        localPath: dest,
        bytes,
        contentType: resolveContentType(key),
      });
    }
  }
  return entries;
}

function uploadToR2(bucket, entry) {
  execFileSync(
    'npx',
    [
      'wrangler',
      'r2',
      'object',
      'put',
      `${bucket}/${entry.key}`,
      '--file',
      entry.localPath,
      '--content-type',
      entry.contentType,
      '--cache-control',
      'public, max-age=31536000, immutable',
      '--remote',
    ],
    { stdio: 'inherit' },
  );
}

async function main() {
  const localEntries = await stageLocalAssets();
  const hfEntries = skipHf ? [] : await stageHfModels();
  const allEntries = [...localEntries, ...hfEntries];
  const totalBytes = allEntries.reduce((acc, item) => acc + item.bytes, 0);

  console.log(`\nNhiko R2 Models Sync (${allEntries.length} files, ${formatMb(totalBytes)} total) -> bucket "${bucketName}"`);
  for (const item of allEntries) {
    console.log(`  - ${item.key} (${formatMb(item.bytes)}, ${item.contentType})`);
  }

  if (dryRun) {
    console.log('\n[dry-run] No files written or uploaded.');
    return;
  }

  const manifestFiles = [];
  for (const item of allEntries) {
    const sha256 = await computeSha256(item.localPath);
    manifestFiles.push({
      key: item.key,
      bytes: item.bytes,
      sha256,
      contentType: item.contentType,
    });
  }

  const manifestPath = join(stageRoot, 'manifest.json');
  await mkdir(stageRoot, { recursive: true });
  await writeFile(
    manifestPath,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        bucket: bucketName,
        totalBytes,
        files: manifestFiles,
      },
      null,
      2,
    )}\n`,
  );
  console.log(`\nStaged locally at ${stageRoot}`);

  if (stageOnly) {
    console.log('[stage-only] Skipping R2 upload.');
    return;
  }

  for (const item of allEntries) {
    console.log(`Uploading ${item.key}...`);
    uploadToR2(bucketName, item);
  }
  uploadToR2(bucketName, {
    key: 'manifest.json',
    localPath: manifestPath,
    contentType: 'application/json',
  });
  console.log(`\nUploaded all ${allEntries.length + 1} objects to R2 bucket "${bucketName}".`);
}

await main();
