import test from 'node:test';
import assert from 'node:assert/strict';
import { checkWav, cleanTranscript, transcribe } from '../src/voice.js';

function wav({ rate = 16000, channels = 1, seconds = 1 } = {}) {
  const b = Buffer.alloc(44 + rate * 2 * seconds); b.write('RIFF', 0); b.write('WAVEfmt ', 8); b.writeUInt16LE(1, 20); b.writeUInt16LE(channels, 22); b.writeUInt32LE(rate, 24); b.writeUInt16LE(16, 34); return b;
}
test('only short 16 kHz mono WAV recordings are accepted', () => {
  checkWav(wav());
  for (const bad of [wav({ rate: 44100 }), wav({ channels: 2 }), wav({ seconds: 0 }), wav({ seconds: 90 }), Buffer.from('hello')]) assert.throws(() => checkWav(bad));
});
test('silence markers are removed from the text', () => {
  assert.equal(cleanTranscript(' [BLANK_AUDIO]\n'), ''); assert.equal(cleanTranscript('\n (music) Set an alarm\n for 8 AM. '), 'Set an alarm for 8 AM.');
});
test('voice refuses to run when it is not set up or the language is unknown', async () => {
  await assert.rejects(transcribe(wav(), 'en', { ready: false }), /not set up/);
  await assert.rejects(transcribe(wav(), 'en; rm', { ready: true, program: 'x', model: 'y' }), /Unsupported language/);
});
