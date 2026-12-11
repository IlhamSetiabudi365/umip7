import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Agent } from '../src/agent.js';
import { validate, allowedApps, isSensitiveTarget, PolicyBlock, MAX_WAIT } from '../src/policy.js';
import { setTimeout as delay } from 'node:timers/promises';

const done = { action: 'done', description: 'Finish', summary: 'Alarm set for 7:30.' };
const screen = () => ({ image: 'abc', mime: 'image/png', width: 1080, height: 2400, app: 'com.android.settings', elements: [{ id: 1, label: 'Display', type: 'TextView', x: 100, y: 200 }, { id: 2, label: 'Send', type: 'Button', x: 900, y: 2200 }] });
function setup(actions, options = {}) {
  let observations = 0, executions = [], connections = 0, closed = false;
  const device = {
    serial: 'emulator-test', last: null,
    async connect() { connections++; },
    async observe() { observations++; this.last = screen(); return this.last; },
    async execute(a, signal) { if (options.block) throw new PolicyBlock(options.block); executions.push(a); if (a.action === 'wait') await delay(a.ms, undefined, { signal }); return a.element ? { x: 1, y: 2 } : null; },
    sensitiveReason(a) { return a.element === 2 ? 'Send' : null; },
    async close() { closed = true; },
  };
  let index = 0;
  const model = { ready: () => true, interpret: async () => 'Open Clock and set an alarm.', next: async () => actions[Math.min(index++, actions.length - 1)] };
  const logDir = mkdtempSync(join(tmpdir(), 'umip7-test-'));
  const { block, ...rest } = options;
  const agent = new Agent({ model, deviceFactory: () => device, logDir, ...rest });
  return { agent, device, counts: () => ({ observations, executions, connections, closed }) };
}
async function waitFor(agent, status) { for (let i = 0; i < 100 && agent.state.status !== status; i++) await delay(5); assert.equal(agent.state.status, status); }

test('validation accepts the phone actions and rejects malformed ones', () => {
  for (const a of [{ action: 'tap', description: 'x', element: 3 }, { action: 'tap', description: 'x', x: 10, y: 10 }, { action: 'type', description: 'x', text: 'hello world', submit: true }, { action: 'scroll', description: 'x', direction: 'down' }, { action: 'key', description: 'x', key: 'Back' }, { action: 'open_app', description: 'x', package: 'com.android.settings' }, { action: 'tap', description: 'x', element: 2, sensitive: true }, done]) assert.equal(validate(a), a);
  const ctx = { width: 1080, height: 2400, elementIds: new Set([1, 2]) };
  for (const a of [
    { action: 'tap', description: 'x', element: 3, x: 1, y: 1 }, { action: 'tap', description: 'x' }, { action: 'tap', description: 'x', x: 1080, y: 5 },
    { action: 'tap', description: 'x', element: 9 }, { action: 'tap', description: 'x', element: '1' }, { action: 'type', description: 'x', text: 'héllo' },
    { action: 'type', description: 'x', text: 'a\nb' }, { action: 'type', description: 'x', text: '100%s' }, { action: 'scroll', description: 'x', direction: 'sideways' },
    { action: 'key', description: 'x', key: 'Power' }, { action: 'open_app', description: 'x', package: 'com.x; rm -rf /' }, { action: 'wait', description: 'x', ms: MAX_WAIT + 1 },
    { action: 'navigate', description: 'x', url: 'https://example.com' }, { action: 'type', description: 'x', text: 'x', script: 'evil' }, { action: 'tap', description: '', element: 1 },
  ]) assert.throws(() => validate(a, ctx), undefined, JSON.stringify(a));
});
test('allowlist defaults and extensions; sensitive words', () => {
  const apps = allowedApps({ ALLOWED_APPS: 'com.example.notes' });
  assert.ok(apps.has('com.android.settings') && apps.has('com.example.notes') && !apps.has('com.google.android.gm'));
  assert.deepEqual([...allowedApps({ ALLOWED_APPS: 'com.a.b', ALLOWED_APPS_ONLY: 'true' })], ['com.a.b']);
  assert.throws(() => allowedApps({ ALLOWED_APPS: 'not a package' }));
  for (const w of ['Send', 'Call', 'Delete contact', 'Buy now', 'Allow', 'Sign in']) assert.ok(isSensitiveTarget(w), w);
  for (const w of ['Display', 'Alarm', 'Sender settings', 'Dark theme']) assert.ok(!isSensitiveTarget(w), w);
});
test('no phone actions before explicit confirmation; cancel is reversible', async () => {
  const { agent, counts } = setup([done]); await agent.prepare('Set an alarm');
  assert.equal(agent.state.status, 'awaiting_confirmation'); assert.equal(counts().connections, 0);
  agent.cancel(); assert.equal(agent.state.status, 'greeting'); assert.equal(agent.busy, false);
});
test('actions run, each followed by a fresh observation, then a summary', async () => {
  const { agent, counts } = setup([{ action: 'tap', description: 'Open Display', element: 1 }, { action: 'key', description: 'Go back', key: 'Back' }, done]);
  await agent.prepare('Turn on dark mode'); await agent.run();
  assert.equal(agent.state.status, 'finished'); assert.equal(agent.state.report.summary, done.summary);
  assert.equal(counts().executions.length, 2); assert.equal(counts().observations, 3); assert.equal(counts().closed, true);
  assert.ok(readFileSync(join(agent.logDir, agent.session + '.jsonl'), 'utf8').includes('Task finished.'));
});
test('sensitive targets wait for approval; deny skips the action', async () => {
  const { agent, counts } = setup([{ action: 'tap', description: 'Tap Send', element: 2 }, done]);
  await agent.prepare('Send a message'); const run = agent.run(); await waitFor(agent, 'waiting_user');
  assert.equal(agent.state.approval, true); assert.equal(counts().executions.length, 0);
  agent.answer('Deny'); await run; assert.equal(agent.state.status, 'finished'); assert.equal(counts().executions.length, 0);
  assert.ok(agent.state.logs.some(l => l.description === 'You denied this step.'));
});
test('model-flagged sensitive actions run only after Allow', async () => {
  const { agent, counts } = setup([{ action: 'tap', description: 'Place call', element: 1, sensitive: true }, done]);
  await agent.prepare('Call Mom'); const run = agent.run(); await waitFor(agent, 'waiting_user');
  agent.answer('Allow'); await run; assert.equal(agent.state.status, 'finished'); assert.equal(counts().executions.length, 1);
});
test('policy blocks are reported to the model instead of crashing the task', async () => {
  const { agent } = setup([{ action: 'open_app', description: 'Open Gmail', package: 'com.google.android.gm' }, done], { block: 'not on the app allowlist' });
  await agent.prepare('Check mail'); await agent.run();
  assert.equal(agent.state.status, 'finished'); assert.ok(agent.state.logs.some(l => l.status === 'blocked'));
});
test('ask_user pauses and resumes with a fresh observation', async () => {
  const { agent, counts } = setup([{ action: 'ask_user', description: 'Need a name', question: 'Which contact?' }, done]);
  await agent.prepare('Message someone'); const run = agent.run(); await waitFor(agent, 'waiting_user');
  assert.equal(agent.state.approval, false); agent.answer('Rina'); await run;
  assert.equal(agent.state.status, 'finished'); assert.equal(counts().observations, 2);
});
test('Stop interrupts a wait and prevents further actions', async () => {
  const { agent, counts } = setup([{ action: 'wait', description: 'Wait', ms: 5000 }, done]);
  await agent.prepare('Do something'); const run = agent.run(); await delay(20); agent.stop(); await run;
  assert.equal(agent.state.status, 'stopped'); assert.equal(agent.state.report, null); assert.equal(counts().executions.length, 1); assert.equal(counts().closed, true);
});
test('timeout interrupts a user pause', async () => {
  const { agent } = setup([{ action: 'ask_user', description: 'Need help', question: 'Help?' }], { timeout: 25 });
  await agent.prepare('Do something'); await agent.run();
  assert.equal(agent.state.status, 'stopped'); assert.match(agent.state.logs.at(-1).description, /timeout/);
});
test('step cap stops a nonterminating task', async () => {
  const { agent } = setup([{ action: 'scroll', description: 'Scroll', direction: 'down' }], { maxSteps: 2 });
  await agent.prepare('Do something'); await agent.run();
  assert.equal(agent.state.status, 'error'); assert.match(agent.state.logs.at(-1).description, /Step limit/);
});
test('interpretation failure releases the busy state', async () => {
  const { agent, counts } = setup([done]); agent.model.interpret = async () => { throw Error('Model unavailable'); };
  await agent.prepare('Do something'); assert.equal(agent.state.status, 'error'); assert.equal(agent.busy, false); assert.equal(counts().connections, 0);
});
test('invalid model actions are never executed and get one correction', async () => {
  const { agent, counts } = setup([{ action: 'tap', description: 'Tap missing element', element: 42 }, done]);
  await agent.prepare('Do something'); await agent.run();
  assert.equal(agent.state.status, 'finished'); assert.equal(counts().executions.length, 0); assert.ok(agent.state.logs.some(l => l.status === 'retry'));
});
