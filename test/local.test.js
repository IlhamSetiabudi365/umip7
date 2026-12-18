import test from 'node:test';
import assert from 'node:assert/strict';
import { findTimes, findDuration } from '../src/local/time.js';
import { compactMessages, compactSchema, remainingTask, wantedSwitch, expand, visibleElements, MAX_ELEMENTS } from '../src/local/compact.js';
import { parseClock, validate } from '../src/policy.js';
import { modelConfig } from '../src/model-config.js';

test('clock times come from the user\'s words in English, Malay and Indonesian', () => {
  for (const [text, expected] of [
    ['Set an alarm for 8 AM', ['8:00 AM']], ['set alarm 8pm', ['8:00 PM']], ['alarm at 19:45', ['7:45 PM']], ['alarm at 07:05', ['7:05 AM']],
    ['Wake me up at 6:30 tomorrow morning', ['6:30 AM']], ['alarm for 12:15 at noon', ['12:15 AM', '12:15 PM']], ['alarm at 12 am', ['12:00 AM']],
    ['Pasang alarm jam 8 pagi', ['8:00 AM']], ['Pasang alarm jam 8 malam', ['8:00 PM']], ['set penggera pukul 7.30 pagi', ['7:30 AM']],
    ['alarm for half past seven in the evening', ['7:30 PM']], ['alarm at quarter to eight am', ['7:45 AM']], ['alarm at 8', ['8:00 AM', '8:00 PM']],
    ['alarm for 8 a.m.', ['8:00 AM']], ['alarm at midnight', ['12:00 AM']], ['Set an alarm', []], ['Start a 5 minute timer', []], ['timer for 5 minutes', []], ['alarm at 7 am and 8 am', ['7:00 AM', '8:00 AM']], ['alarm at 27:80', []],
  ]) assert.deepEqual(findTimes(text), expected, text);
});
test('durations are added up', () => {
  for (const [text, expected] of [['Start a 5 minute timer', 300], ['Timer for 90 seconds', 90], ['1 minute and 30 seconds', 90], ['timer lima menit', 300], ['2 hours', 7200], ['alarm at 8 am', 0], ['5-minute timer', 300]]) assert.equal(findDuration(text), expected, text);
});
test('alarm times convert to the 24-hour clock', () => {
  assert.deepEqual(parseClock('8:00 AM'), { hour: 8, minute: 0 }); assert.deepEqual(parseClock('12:05 AM'), { hour: 0, minute: 5 }); assert.deepEqual(parseClock('12:30 PM'), { hour: 12, minute: 30 });
  for (const bad of ['08:00', '13:00 PM', '8 AM', '', null, "8:00 AM'; reboot"]) assert.throws(() => parseClock(bad));
  assert.throws(() => validate({ action: 'set_timer', description: 'x', seconds: 0 })); assert.ok(validate({ action: 'set_timer', description: 'x', seconds: 300 }));
});
const element = (id, extra) => ({ id, label: `Item ${id}`, type: 'View', x: 1, y: 1, ...extra });
const observation = { app: 'com.android.settings', elements: [element(1, { clickable: true }), element(2, { checked: false, label: 'Dark theme' }), element(3), element(4, { editable: true, password: true }), ...Array.from({ length: 60 }, (_, i) => element(i + 5, { clickable: true }))] };
const actions = schema => (schema.oneOf || [schema]).map(f => f.properties.action.const);
test('the model can only tap listed elements and never sees password fields', () => {
  const ids = visibleElements(observation).map(e => e.id);
  assert.equal(ids.length, MAX_ELEMENTS); assert.ok(!ids.includes(3) && !ids.includes(4));
  assert.deepEqual(compactSchema('Open Display', observation).oneOf.find(f => f.properties.action.const === 'tap').properties.element.enum, ids);
});
test('alarm and timer are offered only for times the user said, and only once', () => {
  assert.deepEqual(compactSchema('alarm at 8 am', observation).oneOf[0].properties.time.enum, ['8:00 AM']);
  assert.ok(!actions(compactSchema('Set an alarm', observation)).includes('set_alarm'));
  assert.ok(!actions(compactSchema('alarm at 8 am', observation, [{ action: { action: 'set_alarm', time: '8:00 AM' }, result: 'executed' }])).includes('set_alarm'));
  assert.ok(actions(compactSchema('Set an alarm', observation, [{ action: { action: 'ask_user' }, reply: '9 pm' }])).includes('set_alarm'));
});
const ran = (action) => ({ action, result: 'executed' });
test('the task ends once every requested alarm or timer is set', () => {
  const eight = ran({ action: 'set_alarm', time: '8:00 AM' });
  for (const task of ['Set an alarm for 8 AM', 'Wake me up at 8 in the morning', 'alarm at 8']) assert.deepEqual(actions(compactSchema(task, observation, [eight])), ['done'], task);
  assert.deepEqual(compactSchema('alarm at 8 am and 9 am', observation, [eight]).oneOf[0].properties.time.enum, ['9:00 AM']);
  assert.ok(actions(compactSchema('alarm at 8 am and turn on dark mode', observation, [eight])).includes('tap'));
  assert.deepEqual(actions(compactSchema('timer 1 minute and 30 seconds', observation, [ran({ action: 'set_timer', seconds: 90 })])), ['done']);
});
test('a combined request continues with the part that is still open', () => {
  const done = [ran({ action: 'set_alarm', time: '7:00 AM' })];
  assert.equal(remainingTask('Set an alarm for 7 AM and turn on dark mode', done), 'turn on dark mode');
  assert.equal(remainingTask('Set an alarm for 7 AM and turn on dark mode', []), 'Set an alarm for 7 AM and turn on dark mode');
  assert.equal(remainingTask('Set an alarm for 7 AM', done), 'Set an alarm for 7 AM');
});
test('asking for one setting never offers other switches', () => {
  const clock = { app: 'com.google.android.deskclock', elements: [element(1, { clickable: true }), element(2, { clickable: true, checked: true, label: '7:00 AM alarm' })] };
  const tappable = task => compactSchema(task, clock).oneOf.find(f => f.properties.action.const === 'tap').properties.element.enum;
  assert.deepEqual(tappable('turn on dark mode'), [1]); assert.deepEqual(tappable('turn off the 7:00 AM alarm'), [1, 2]);
});
test('opening an app ends when it is in front, and it is not offered again', () => {
  const opened = [ran({ action: 'open_app', description: 'Open Settings.' })];
  assert.deepEqual(actions(compactSchema('Open Settings', observation, opened)), ['done']);
  assert.ok(actions(compactSchema('Open Settings and tap Display', observation, opened)).includes('tap'));
  assert.ok(!compactSchema('Turn on dark mode', observation).oneOf.find(f => f.properties.action.const === 'open_app').properties.app.enum.includes('Settings'));
});
test('a setting is finished only when its switch shows the wanted state', () => {
  const on = { ...observation, elements: observation.elements.map(e => e.id === 2 ? { ...e, checked: true } : e) };
  assert.ok(!actions(compactSchema('Turn on dark mode', observation)).includes('done'));
  assert.ok(actions(compactSchema('Turn on dark mode', on)).includes('done')); assert.ok(!actions(compactSchema('Turn off dark mode', on)).includes('done'));
  assert.ok(!compactSchema('Turn on dark mode', on).oneOf.find(f => f.properties.action.const === 'tap').properties.element.enum.includes(2));
  assert.equal(wantedSwitch('Open Settings', observation), null); assert.equal(wantedSwitch('Turn on bluetooth', observation).element, undefined);
  assert.equal(expand({ action: 'tap', element: 2 }, observation).description, 'Switch "Dark theme" on.');
});
test('the report lists only steps that ran and admits failure', () => {
  const tap = { action: { action: 'tap', description: 'Tap "Display".' }, result: 'executed' }, blocked = { action: { action: 'scroll', description: 'Scroll down.' }, result: 'blocked: x' };
  assert.equal(expand({ action: 'done' }, observation, { task: 'Open Display', history: [tap, blocked] }).summary, 'Done: Tap "Display".');
  assert.match(expand({ action: 'done' }, observation, { task: 'Turn on dark mode', history: [tap] }).summary, /could not finish/);
  assert.match(expand({ action: 'done' }, observation, { task: 'Open Display', history: [] }).summary, /Nothing was changed/);
});
test('compact actions expand to valid agent actions', () => {
  const ctx = { elementIds: new Set(observation.elements.map(e => e.id)) };
  for (const a of [{ action: 'open_app', app: 'Settings' }, { action: 'tap', element: 2 }, { action: 'set_alarm', time: '8:00 AM' }, { action: 'done' }]) assert.ok(validate(expand(a, observation), ctx));
  assert.equal(expand({ action: 'tap', element: 2 }, observation).description, 'Switch "Dark theme" on.');
});
test('the small profile sends text only and is never used with the cloud router', () => {
  const text = JSON.stringify(compactMessages('Turn on dark mode', observation, []));
  assert.ok(!text.includes('image_url') && text.includes('Dark theme [switch off]') && text.length < 4000);
  assert.equal(modelConfig({ LLM_PROVIDER: 'local', LLM_MODEL: 'm', LLM_PROFILE: 'small' }).profile, 'small');
  assert.equal(modelConfig({ LLM_PROVIDER: 'openrouter', LLM_PROFILE: 'small' }).profile, 'full');
});
