import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUiDump, shQuote, AdbDevice } from '../src/device-adb.js';

const xml = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0">
<node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="com.android.settings" content-desc="" clickable="false" enabled="true" focused="false" scrollable="false" password="false" checkable="false" checked="false" long-clickable="false" bounds="[0,0][1080,2400]">
 <node index="0" text="" resource-id="com.android.settings:id/row" class="android.widget.LinearLayout" package="com.android.settings" content-desc="" clickable="true" enabled="true" focused="false" scrollable="false" password="false" checkable="false" checked="false" long-clickable="false" bounds="[0,300][1080,450]">
  <node index="0" text="Display &amp; touch" resource-id="android:id/title" class="android.widget.TextView" package="com.android.settings" content-desc="" clickable="false" enabled="true" focused="false" scrollable="false" password="false" checkable="false" checked="false" long-clickable="false" bounds="[50,320][600,380]" />
 </node>
 <node index="1" text="" resource-id="" class="android.widget.Switch" package="com.android.settings" content-desc="Dark theme" clickable="true" enabled="true" focused="false" scrollable="false" password="false" checkable="true" checked="false" long-clickable="false" bounds="[900,500][1000,560]" />
 <node index="2" text="" resource-id="" class="android.widget.EditText" package="com.android.settings" content-desc="" clickable="true" enabled="true" focused="true" scrollable="false" password="true" checkable="false" checked="false" long-clickable="false" bounds="[0,600][1080,700]" />
 <node index="3" text="Hidden" resource-id="" class="android.widget.TextView" package="com.android.settings" content-desc="" clickable="true" enabled="true" focused="false" scrollable="false" password="false" checkable="false" checked="false" long-clickable="false" bounds="[0,0][0,0]" />
</node></hierarchy>`;

test('UI dump becomes a numbered list of visible elements with labels from children', () => {
  const { elements, app } = parseUiDump(xml, 1080, 2400);
  assert.equal(app, 'com.android.settings');
  assert.deepEqual(elements.map(e => e.label), ['Display & touch', 'Dark theme', '']);
  assert.deepEqual(elements.map(e => e.id), [1, 2, 3]);
  assert.equal(elements[0].x, 540); assert.equal(elements[0].y, 375); assert.equal(elements[0].resource, 'row');
  assert.equal(elements[1].checked, false); assert.equal(elements[2].password, true); assert.equal(elements[2].editable, true);
});
test('shell quoting keeps text as one literal argument', () => {
  assert.equal(shQuote(`it's; rm -rf /`), `'it'\\''s; rm -rf /'`);
});
test('device blocks password typing and apps outside the allowlist without running adb', async () => {
  const calls = []; const d = new AdbDevice(() => {}, { adb: 'adb', allowedApps: new Set(['com.android.settings']) });
  d.shell = async c => { calls.push(c); return ''; }; d.width = 1080; d.height = 2400;
  d.last = { app: 'com.android.settings', elements: parseUiDump(xml, 1080, 2400).elements };
  const signal = new AbortController().signal;
  await assert.rejects(d.execute({ action: 'type', description: 'x', text: 'secret', element: 3 }, signal), /password/);
  await assert.rejects(d.execute({ action: 'open_app', description: 'x', package: 'com.google.android.gm' }, signal), /allowlist/);
  d.last.app = 'com.evil.app';
  await assert.rejects(d.execute({ action: 'tap', description: 'x', element: 1 }, signal), /not on the allowlist/);
  assert.deepEqual(calls, []);
  assert.equal(new AdbDevice(() => {}, { adb: 'adb' }).sensitiveReason({ action: 'tap', element: 1 }), null);
});
