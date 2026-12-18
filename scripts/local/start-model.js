// Copies the model and llama.cpp into the running emulator, starts the model server there,
// and makes it reachable from this computer at http://127.0.0.1:8080 through adb.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { basename } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { AdbDevice } from '../../src/device-adb.js';

const PORT = 8080;
const DIR = '/data/local/tmp/umip7';
const RUNTIME = 'tools/llama-emulator';
const model = process.env.LOCAL_MODEL_FILE || 'models/Qwen3.5-0.8B-Q4_K_M.gguf';
const file = basename(model);

async function healthy() {
  try { return (await fetch(`http://127.0.0.1:${PORT}/health`, { signal: AbortSignal.timeout(2000) })).ok; } catch { return false; }
}

const device = new AdbDevice();
try {
  for (const p of [model, `${RUNTIME}/llama-server`]) if (!existsSync(p)) throw Error(`${p} is missing. Run npm run local:setup first.`);
  const abi = (await device.shell('getprop ro.product.cpu.abi')).trim();
  if (abi !== 'x86_64') throw Error(`This runtime is for an x86_64 emulator, but the connected device is ${abi}.`);

  const remote = new Map((await device.shell(`mkdir -p ${DIR}/runtime && cd ${DIR} && stat -c '%n %s' * runtime/* 2>/dev/null || true`)).split('\n').map(l => l.split(' ')).filter(p => p.length === 2));
  const changed = readdirSync(RUNTIME).some(f => remote.get(`runtime/${f}`) !== String(statSync(`${RUNTIME}/${f}`).size));
  if (changed) { console.log('Copying llama.cpp into the emulator…'); await device.run(['push', `${RUNTIME}/.`, `${DIR}/runtime/`], { timeout: 120000 }); }
  if (remote.get(file) !== String(statSync(model).size)) { console.log(`Copying ${file} into the emulator…`); await device.run(['push', model, `${DIR}/${file}`], { timeout: 600000 }); }

  console.log(`Starting ${file} inside the emulator…`);
  await device.shell("pkill -f '[l]lama-server' || true");
  // Low priority, so Android itself stays responsive while the model is thinking.
  const server = `nice -n 10 ./ld-linux-x86-64.so.2 --library-path ${DIR}/runtime ./llama-server -m ../${file} --host 127.0.0.1 --port ${PORT} -c 4096 -np 1 -t 4 --no-webui --offline`;
  await device.shell(`cd ${DIR}/runtime && chmod 755 ld-linux-x86-64.so.2 llama-server && (nohup ${server} > ../server.log 2>&1 &)`);
  await device.run(['forward', `tcp:${PORT}`, `tcp:${PORT}`]);

  const started = Date.now();
  while (!(await healthy())) {
    if (Date.now() - started > 120000) throw Error(`The model server did not start. Last log lines:\n${await device.shell(`tail -n 15 ${DIR}/server.log`)}`);
    await delay(1000);
  }
  const memory = await device.shell("ps -A -o RSS,ARGS | grep '[l]lama-server' | head -1; grep -E 'MemTotal|MemAvailable' /proc/meminfo");
  console.log(`Model ready after ${Math.round((Date.now() - started) / 1000)} s, running inside the emulator.`);
  const gb = kb => (Number(kb) / 1048576).toFixed(2);
  console.log(`RAM: model ${gb(memory.trim().split(/\s+/)[0])} GB, free ${gb(memory.match(/MemAvailable:\s+(\d+)/)[1])} of ${gb(memory.match(/MemTotal:\s+(\d+)/)[1])} GB.`);
} catch (e) { console.error(e.message); process.exitCode = 1; }
