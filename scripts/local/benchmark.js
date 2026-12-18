// Runs each test task several times and checks the result in Android itself, not in the model's own report.
// Usage: npm run local:bench -- [runs per task] [task id] [--offline] [--extra]
// The four main tasks were used while tuning the agent. --extra runs other tasks, to see how well it generalises.
// Only runs on the UMIP7 test emulator, because it clears the Clock app between runs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { Agent } from '../../src/agent.js';
import { AdbDevice } from '../../src/device-adb.js';

const CLOCK = 'com.google.android.deskclock';
const device = new AdbDevice();
const sh = command => device.shell(command, { timeout: 30000 });
const pendingClock = async () => (await sh('dumpsys alarm')).split(/(?=\b(?:RTC|ELAPSED)_WAKEUP #\d+)/).filter(b => b.split('\n')[0].includes(CLOCK)).join('\n');

const TASKS = [
  { id: 'alarm', task: 'Set an alarm for 8 AM', target: 5, check: async () => /triggerTime=\S+ 08:00:00/.test(await pendingClock()) },
  { id: 'timer', task: 'Start a 5 minute timer', target: 4, check: async () => /TIMER|timer/.test(await pendingClock()) },
  { id: 'settings', task: 'Open Settings', target: 4, check: async () => /mCurrentFocus=.*com\.android\.settings/.test(await sh('dumpsys window | grep mCurrentFocus')) },
  { id: 'darkmode', task: 'Turn on dark mode', target: 3, check: async () => /yes/.test(await sh('cmd uimode night')) },
];
const alarmAt = time => async () => new RegExp(`triggerTime=\\S+ ${time}:00`).test(await pendingClock());
const setting = (table, key, value) => async () => (await sh(`settings get ${table} ${key}`)).trim() === value;
const EXTRA = [
  { id: 'alarm-morning', task: 'Wake me up at 6:45 in the morning', check: alarmAt('06:45') },
  { id: 'alarm-malay', task: 'Pasang alarm jam 9 malam', check: alarmAt('21:00') },
  { id: 'timer-10', task: 'Set a timer for 10 minutes', check: TASKS[1].check },
  { id: 'calendar', task: 'Open the Calendar app', check: async () => /mCurrentFocus=.*calendar/.test(await sh('dumpsys window | grep mCurrentFocus')) },
  { id: 'bluetooth-off', task: 'Turn off Bluetooth', before: 'svc bluetooth enable', check: setting('global', 'bluetooth_on', '0') },
  { id: 'rotate-on', task: 'Turn on auto-rotate screen', before: 'settings put system accelerometer_rotation 0', check: setting('system', 'accelerometer_rotation', '1') },
  { id: 'battery-percent', task: 'Turn on battery percentage', before: 'settings put system status_bar_show_battery_percent 0', check: setting('system', 'status_bar_show_battery_percent', '1') },
  { id: 'two-steps', task: 'Set an alarm for 7 AM and turn on dark mode', check: async () => await alarmAt('07:00')() && /yes/.test(await sh('cmd uimode night')) },
  { id: 'contact', task: 'Add a contact named Rina', before: 'pm clear com.google.android.contacts', check: async () => /Rina/.test(await sh('content query --uri content://com.android.contacts/contacts --projection display_name')) },
];

async function reset(t) {
  if (t.before) await sh(t.before);
  await sh(`pm clear ${CLOCK}; pm grant ${CLOCK} android.permission.POST_NOTIFICATIONS; am force-stop com.android.settings; cmd uimode night no; input keyevent KEYCODE_HOME`);
  await delay(1500);
}
async function runOnce(t) {
  await reset(t);
  if (await t.check()) throw Error(`${t.id}: the result was already present before the run.`);
  const agent = new Agent(), started = Date.now();
  await agent.prepare(t.task);
  if (agent.state.status === 'awaiting_confirmation') {
    // Nobody is there to answer, so a question ends the run as a failure.
    agent.on('state', s => { if (s.status === 'waiting_user') setImmediate(() => agent.stop('The agent asked a question during an unattended test.')); });
    await agent.run();
  }
  const s = agent.state, seconds = Math.round((Date.now() - started) / 100) / 10;
  const correct = await t.check();
  return { task: t.id, pass: correct && s.status === 'finished', correct, status: s.status, steps: s.step, seconds, plan: s.plan, summary: s.report?.summary || s.logs.at(-1)?.description, actions: s.logs.filter(l => l.status === 'done' && l.action).map(l => l.description) };
}

const args = process.argv.slice(2), offline = args.includes('--offline'), plain = args.filter(a => !a.startsWith('--'));
const runs = Number(plain[0]) || 5, only = plain[1];
try {
  await device.connect(AbortSignal.timeout(60000));
  const avd = (await sh('getprop ro.boot.qemu.avd_name')).trim();
  if (avd !== 'UMIP7_Local_4GB') throw Error(`This test clears Clock data, so it only runs on the UMIP7_Local_4GB emulator (connected: ${avd || 'another device'}).`);
  if (offline) { await sh('cmd connectivity airplane-mode enable; svc wifi disable; svc data disable'); await delay(3000); }
  const network = (await sh('ping -c 1 -W 3 8.8.8.8 >/dev/null 2>&1 && echo online || echo offline')).trim();
  if (offline && network !== 'offline') throw Error('The emulator still has internet.');
  console.log(`Emulator network: ${network}. Model: ${process.env.LLM_MODEL} at ${process.env.LLM_BASE_URL}. ${runs} runs per task.\n`);
  const results = [], chosen = (args.includes('--extra') ? EXTRA : TASKS).filter(t => !only || t.id === only);
  for (const t of chosen) for (let i = 1; i <= runs; i++) {
    const r = await runOnce(t); results.push(r);
    console.log(`${r.pass ? 'PASS' : 'FAIL'} ${t.id} ${i}/${runs}  ${r.seconds}s  ${r.steps} steps  [${r.actions.join(' | ')}]  ${r.status}: ${r.summary}`);
  }
  console.log('\n| Task | Passed | Target | Median time |\n| --- | --- | --- | --- |');
  for (const t of chosen) {
    const rows = results.filter(r => r.task === t.id); if (!rows.length) continue;
    const times = rows.map(r => r.seconds).sort((a, b) => a - b);
    console.log(`| ${t.task} | ${rows.filter(r => r.pass).length}/${rows.length} | ${t.target ? `${t.target}/5` : '-'} | ${times[Math.floor(times.length / 2)]} s |`);
  }
  mkdirSync('.runtime', { recursive: true });
  const file = `.runtime/benchmark-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  writeFileSync(file, JSON.stringify({ date: new Date().toISOString(), model: process.env.LLM_MODEL, network, runs, results }, null, 2));
  console.log(`\nDetails: ${file}`);
} catch (e) { console.error(e.message); process.exitCode = 1; } finally {
  if (offline) await sh('cmd connectivity airplane-mode disable; svc wifi enable; svc data enable').catch(() => {});
  await device.close().catch(() => {});
}
