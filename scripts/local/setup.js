// Downloads the free, open-source models and programs for offline use, and checks every file's SHA-256.
// Files go to models/ and tools/, which Git ignores. Needs Windows with WSL (to pack llama.cpp for the emulator).
// Usage: npm run local:setup            (0.8B model, llama.cpp, Whisper: about 720 MB)
//        npm run local:setup -- --2b    (also the larger 2B model: 1.3 GB more)
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const LLAMA = 'https://github.com/ggml-org/llama.cpp/releases/download/b13435';
const FILES = [
  { path: 'models/Qwen3.5-0.8B-Q4_K_M.gguf', url: 'https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/main/Qwen3.5-0.8B-Q4_K_M.gguf', sha: 'bd258782e35f7f458f8aced1adc053e6e92e89bc735ba3be89d38a06121dc517', size: '533 MB' },
  { path: 'models/ggml-base.bin', url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin', sha: '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe', size: '148 MB' },
  { path: 'tools/downloads/llama-b13435-bin-ubuntu-x64.tar.gz', url: `${LLAMA}/llama-b13435-bin-ubuntu-x64.tar.gz`, sha: '019514439e3397a7c83686c3529132bfe75787e6fd9893214a1416b84763f045', size: '25 MB' },
  { path: 'tools/downloads/whisper-bin-x64.zip', url: 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip', sha: 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b', size: '9 MB' },
];
if (process.argv.includes('--2b')) FILES.push({ path: 'models/Qwen3.5-2B-Q4_K_M.gguf', url: 'https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/main/Qwen3.5-2B-Q4_K_M.gguf', sha: 'aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223', size: '1.28 GB' });

async function sha256(path) { const hash = createHash('sha256'); await pipeline(createReadStream(path), hash); return hash.digest('hex'); }

async function fetchFile({ path, url, sha, size }) {
  if (existsSync(path) && await sha256(path) === sha) return console.log(`OK       ${path}`);
  console.log(`Download ${path} (${size})…`);
  const response = await fetch(url);
  if (!response.ok) throw Error(`Download failed (HTTP ${response.status}): ${url}`);
  const part = `${path}.part`;
  await pipeline(Readable.fromWeb(response.body), createWriteStream(part));
  if (await sha256(part) !== sha) { rmSync(part); throw Error(`${path}: the checksum does not match, so the file was removed.`); }
  renameSync(part, path);
}

try {
  if (process.platform !== 'win32') throw Error('Run this from Windows PowerShell, not from inside WSL.');
  for (const dir of ['models', 'tools/downloads', 'tools/whisper']) mkdirSync(dir, { recursive: true });
  for (const file of FILES) await fetchFile(file);
  // Windows' own tar opens zip files. The tar that comes with Git does not.
  execFileSync(join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', 'tools/downloads/whisper-bin-x64.zip', '-C', 'tools/whisper', '--strip-components', '1']);
  console.log('Packing llama.cpp for the emulator (uses WSL)…');
  execFileSync('wsl', ['--cd', process.cwd(), '--', 'bash', 'scripts/local/pack-runtime.sh', 'tools/downloads/llama-b13435-bin-ubuntu-x64.tar.gz', 'tools/llama-emulator'], { stdio: ['ignore', 'ignore', 'inherit'] });
  console.log('\nReady. Next: npm run local:avd, npm run emu, npm run local:model, npm start');
} catch (e) { console.error(e.message); process.exitCode = 1; }
