// Turns a short voice recording into text with whisper.cpp on this computer. Nothing is sent to the internet.
// The text goes back to the task box, so the user can read and correct it before the agent plans anything.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const MAX_AUDIO_BYTES = 2 * 1024 * 1024; // About 60 seconds of 16 kHz mono audio.
export const LANGUAGES = Object.freeze(['en', 'ms', 'id', 'auto']);

export function voiceConfig(env = process.env) {
  const program = env.WHISPER_PATH || (process.platform === 'win32' ? 'tools/whisper/whisper-cli.exe' : 'tools/whisper/whisper-cli');
  const model = env.WHISPER_MODEL || 'models/ggml-base.bin';
  return { program, model, ready: existsSync(program) && existsSync(model) };
}

// Only 16 kHz, mono, 16-bit WAV is accepted. The page converts the recording to this format.
export function checkWav(audio) {
  if (audio.length > MAX_AUDIO_BYTES) throw Error('The recording is too long. Keep it under 60 seconds.');
  const ok = audio.length > 44 && audio.toString('latin1', 0, 4) === 'RIFF' && audio.toString('latin1', 8, 16) === 'WAVEfmt '
    && audio.readUInt16LE(20) === 1 && audio.readUInt16LE(22) === 1 && audio.readUInt32LE(24) === 16000 && audio.readUInt16LE(34) === 16;
  if (!ok) throw Error('Unsupported recording format.');
  if (audio.length < 44 + 16000) throw Error('The recording is too short. Hold on for at least half a second.');
}

// Whisper writes notes such as [BLANK_AUDIO] or (music) when nobody speaks.
export function cleanTranscript(text) {
  return text.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function transcribe(audio, language = 'en', config = voiceConfig()) {
  if (!config.ready) throw Error('Voice is not set up. Run npm run local:setup.');
  if (!LANGUAGES.includes(language)) throw Error('Unsupported language.');
  checkWav(audio);
  const dir = await mkdtemp(join(tmpdir(), 'umip7-voice-'));
  try {
    const file = join(dir, 'task.wav');
    await writeFile(file, audio, { mode: 0o600 });
    const text = await new Promise((resolve, reject) => execFile(config.program, ['-m', config.model, '-f', file, '-l', language, '-nt', '-np'], { timeout: 60000, windowsHide: true, encoding: 'utf8' },
      (error, stdout) => error ? reject(Error('Voice recognition failed. Type the task instead.')) : resolve(cleanTranscript(stdout))));
    if (!text) throw Error('I did not hear any words. Try again, or type the task.');
    return text;
  } finally { await rm(dir, { recursive: true, force: true }); }
}
