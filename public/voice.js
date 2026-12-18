// Voice input for the task box: record, convert to 16 kHz mono WAV, send to the local server, show the text.
const RATE = 16000, MAX_SECONDS = 60;

function wav(samples) {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return view.buffer;
}
async function toWav(blob) {
  const context = new AudioContext();
  try {
    const audio = await context.decodeAudioData(await blob.arrayBuffer());
    const offline = new OfflineAudioContext(1, Math.ceil(audio.duration * RATE), RATE);
    const source = offline.createBufferSource(); source.buffer = audio; source.connect(offline.destination); source.start();
    return wav((await offline.startRendering()).getChannelData(0));
  } finally { await context.close(); }
}

// onState gets 'idle', 'recording' or 'transcribing'.
export function createVoice({ getToken, onText, onError, onState }) {
  let recorder = null, timer = null, state = 'idle';
  const set = s => { state = s; onState(s); };
  async function send(chunks, type, language) {
    set('transcribing');
    try {
      const body = await toWav(new Blob(chunks, { type }));
      const r = await fetch(`/api/transcribe?language=${language}`, { method: 'POST', headers: { 'Content-Type': 'audio/wav', 'X-UMIP7-Token': getToken() }, body });
      const result = await r.json();
      if (!r.ok) throw Error(result.error || 'Voice recognition failed.');
      onText(result.text);
    } catch (e) { onError(e.message); } finally { set('idle'); }
  }
  return {
    async toggle(language) {
      if (state === 'recording') return recorder.stop();
      if (state !== 'idle') return;
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return onError('The microphone is not available. Allow it in the browser, or type the task.'); }
      const chunks = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = e => chunks.push(e.data);
      recorder.onstop = () => { clearTimeout(timer); stream.getTracks().forEach(t => t.stop()); void send(chunks, recorder.mimeType, language); };
      recorder.start(); set('recording');
      timer = setTimeout(() => recorder.state === 'recording' && recorder.stop(), MAX_SECONDS * 1000);
    },
  };
}
