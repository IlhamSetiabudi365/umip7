// Android device driver over ADB: screenshots, UI element list, and touch/key input.
// Works with the Windows SDK's adb.exe from WSL, or a Linux adb on PATH.
import { execFile } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { KEYCODES, PolicyBlock, isSensitiveTarget, parseClock } from './policy.js';

const CLOCK = 'com.google.android.deskclock';
const MAX_ELEMENTS = 90;
const SETTLE_MS = Math.max(0, Number(process.env.SETTLE_MS) || 900);

export function findAdb(env = process.env) {
  if (env.ADB_PATH) return env.ADB_PATH;
  if (process.platform === 'win32' && env.LOCALAPPDATA) {
    const p = join(env.LOCALAPPDATA, 'Android', 'Sdk', 'platform-tools', 'adb.exe');
    if (existsSync(p)) return p;
  }
  try {
    for (const user of readdirSync('/mnt/c/Users')) {
      const p = `/mnt/c/Users/${user}/AppData/Local/Android/Sdk/platform-tools/adb.exe`;
      if (existsSync(p)) return p;
    }
  } catch {}
  return 'adb';
}

// Quote one argument for the device's /system/bin/sh.
export function shQuote(s) { return `'${String(s).replace(/'/g, `'\\''`)}'`; }

const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return m ? m[1].replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#10;/g, ' ').replace(/&amp;/g, '&') : '';
};

// Parse `uiautomator dump` XML into a flat list of visible, useful elements.
// Clickable containers without their own text borrow the text of their descendants.
export function parseUiDump(xml, width = Infinity, height = Infinity) {
  const nodes = [], stack = [];
  for (const m of xml.matchAll(/<node\b[^>]*?(\/?)>|<\/node>/g)) {
    if (m[0] === '</node>') { stack.pop(); continue; }
    const tag = m[0];
    const b = attr(tag, 'bounds').match(/\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/);
    const n = {
      text: attr(tag, 'text').trim(), desc: attr(tag, 'content-desc').trim(), resource: attr(tag, 'resource-id'),
      cls: attr(tag, 'class').split('.').pop(), pkg: attr(tag, 'package'),
      clickable: attr(tag, 'clickable') === 'true', longClickable: attr(tag, 'long-clickable') === 'true',
      scrollable: attr(tag, 'scrollable') === 'true', checkable: attr(tag, 'checkable') === 'true',
      checked: attr(tag, 'checked') === 'true', enabled: attr(tag, 'enabled') !== 'false',
      focused: attr(tag, 'focused') === 'true', password: attr(tag, 'password') === 'true',
      editable: /EditText|AutoCompleteTextView/.test(attr(tag, 'class')),
      bounds: b ? b.slice(1).map(Number) : null, parent: stack.at(-1) ?? null, childText: [],
    };
    const index = nodes.push(n) - 1;
    const own = n.text || n.desc;
    if (own) for (let p = n.parent; p !== null; p = nodes[p].parent) { if (nodes[p].childText.length < 4) nodes[p].childText.push(own); }
    if (m[1] !== '/') stack.push(index);
  }
  const out = [];
  for (const n of nodes) {
    if (!n.bounds) continue;
    let [x1, y1, x2, y2] = n.bounds;
    x1 = Math.max(0, x1); y1 = Math.max(0, y1); x2 = Math.min(width, x2); y2 = Math.min(height, y2);
    if (x2 - x1 < 4 || y2 - y1 < 4) continue;
    const interactive = n.clickable || n.longClickable || n.scrollable || n.checkable || n.editable;
    const label = (n.text || n.desc || (interactive ? n.childText.join(' · ') : '')).replace(/\s+/g, ' ').trim().slice(0, 100);
    if (!interactive && !label) continue;
    if (!interactive && n.parent !== null && nodes[n.parent].clickable && (nodes[n.parent].text || nodes[n.parent].desc || nodes[n.parent].childText.includes(label))) continue;
    out.push({
      id: out.length + 1, label, type: n.cls, x: Math.round((x1 + x2) / 2), y: Math.round((y1 + y2) / 2), bounds: [x1, y1, x2, y2],
      ...(n.resource ? { resource: n.resource.split('/').pop().slice(0, 60) } : {}),
      ...(n.clickable ? { clickable: true } : {}), ...(n.longClickable ? { longClickable: true } : {}),
      ...(n.scrollable ? { scrollable: true } : {}), ...(n.editable ? { editable: true } : {}),
      ...(n.checkable ? { checked: n.checked } : {}), ...(n.focused ? { focused: true } : {}),
      ...(n.password ? { password: true } : {}), ...(!n.enabled ? { disabled: true } : {}),
    });
    if (out.length >= MAX_ELEMENTS) break;
  }
  return { elements: out, app: nodes.find(n => n.pkg && n.pkg !== 'com.android.systemui')?.pkg || nodes[0]?.pkg || '' };
}

export class AdbDevice {
  constructor(onEvent = () => {}, { adb = findAdb(), serial = process.env.ANDROID_SERIAL || '', allowedApps } = {}) {
    Object.assign(this, { onEvent, adb, serial, allowedApps });
    this.last = null;
  }

  run(args, { signal, binary = false, timeout = 20000 } = {}) {
    const full = [...(this.serial ? ['-s', this.serial] : []), ...args];
    return new Promise((resolve, reject) => {
      execFile(this.adb, full, { signal, timeout, encoding: binary ? 'buffer' : 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true }, (err, stdout, stderr) => {
        if (err) {
          if (signal?.aborted) return reject(signal.reason ?? err);
          const detail = String(stderr || err.message).replace(/\r/g, '').trim().split('\n').at(-1);
          return reject(Error(err.code === 'ENOENT' ? 'adb not found. Set ADB_PATH in .env.' : `adb ${args[0]} failed: ${detail}`));
        }
        resolve(binary ? stdout : String(stdout).replace(/\r/g, ''));
      });
    });
  }
  shell(command, opts) { return this.run(['shell', command], opts); }

  async connect(signal) {
    const list = (await this.run(['devices'], { signal })).split('\n').slice(1).map(l => l.trim().split(/\s+/)).filter(p => p[1] === 'device');
    if (!list.length) throw Error('No Android device or emulator connected. Start the emulator (npm run emu), then retry.');
    if (!this.serial) this.serial = list[0][0];
    else if (!list.some(p => p[0] === this.serial)) throw Error(`Device ${this.serial} is not connected.`);
    if ((await this.shell('getprop sys.boot_completed', { signal })).trim() !== '1') throw Error('The emulator is still booting. Wait for the home screen, then retry.');
    const wm = await this.shell('wm size', { signal });
    const size = wm.match(/Override size: (\d+)x(\d+)/) || wm.match(/(\d+)x(\d+)/);
    if (!size) throw Error('Cannot read the screen size.');
    [this.width, this.height] = [Number(size[1]), Number(size[2])];
    await this.shell('input keyevent KEYCODE_WAKEUP', { signal });
    await this.shell('wm dismiss-keyguard', { signal }).catch(() => {});
    // "Show taps" makes the agent's touches visible on the device: its on-screen cursor for now.
    this.showTouches = (await this.shell('settings get system show_touches', { signal })).trim();
    if (this.showTouches !== '1') await this.shell('settings put system show_touches 1', { signal });
    this.onEvent('connected', this.serial);
  }

  async observe(signal) {
    // Android may show "App isn't responding" while a model uses the same CPU. Choose Wait and look again.
    for (let i = 0; i < 3; i++) {
      const view = await this.capture(signal);
      const wait = view.app === 'android' && view.elements.some(e => /isn.t responding/i.test(e.label)) && view.elements.find(e => e.clickable && e.label === 'Wait');
      if (!wait) break;
      await this.shell(`input tap ${wait.x} ${wait.y}`, { signal }); await delay(3000, undefined, { signal });
    }
    return this.last;
  }

  async capture(signal) {
    signal?.throwIfAborted();
    const [png, dump] = await Promise.all([
      this.run(['exec-out', 'screencap', '-p'], { signal, binary: true }),
      this.shell('uiautomator dump /sdcard/umip7_ui.xml >/dev/null 2>&1 && cat /sdcard/umip7_ui.xml', { signal, timeout: 15000 }).catch(e => { signal?.throwIfAborted(); return ''; }),
    ]);
    if (png.length < 100 || png.readUInt32BE(0) !== 0x89504e47) throw Error('Screenshot failed.');
    const { elements, app } = dump.includes('<hierarchy') ? parseUiDump(dump, this.width, this.height) : { elements: [], app: '' };
    this.last = { image: png.toString('base64'), mime: 'image/png', width: this.width, height: this.height, app, elements, elementsAvailable: dump.includes('<hierarchy') };
    return this.last;
  }

  element(id) {
    const e = this.last?.elements.find(el => el.id === id);
    if (!e) throw new PolicyBlock(`Element ${id} is not on the current screen.`);
    return e;
  }
  target(a) {
    if (Number.isInteger(a.element)) { const e = this.element(a.element); return { x: e.x, y: e.y, element: e }; }
    return { x: Math.round(a.x), y: Math.round(a.y), element: null };
  }
  checkApp() {
    const app = this.last?.app;
    if (this.allowedApps && app && !this.allowedApps.has(app)) throw new PolicyBlock(`The current app (${app}) is not on the allowlist. Use Back or Home, or open an allowed app.`);
  }

  // Returns {x,y} of the touch point when the action touched the screen, so the UI can mark it.
  async execute(a, signal) {
    signal.throwIfAborted();
    let point = null;
    if (['tap', 'long_press', 'type', 'scroll'].includes(a.action)) this.checkApp();
    if (a.action === 'tap' || a.action === 'long_press') {
      const t = this.target(a); point = t;
      await this.shell(a.action === 'tap' ? `input tap ${t.x} ${t.y}` : `input swipe ${t.x} ${t.y} ${t.x} ${t.y} 800`, { signal });
    } else if (a.action === 'type') {
      if (Number.isInteger(a.element)) {
        const t = this.target(a); point = t;
        if (t.element.password) throw new PolicyBlock('The agent never types into password fields. Ask the user instead.');
        await this.shell(`input tap ${t.x} ${t.y}`, { signal }); await delay(400, undefined, { signal });
      } else if (this.last?.elements.some(e => e.focused && e.password)) throw new PolicyBlock('The agent never types into password fields. Ask the user instead.');
      // `input text` reads %s as a space; quote the rest for the device shell.
      await this.shell(`input text ${shQuote(a.text.replace(/ /g, '%s'))}`, { signal });
      if (a.submit) await this.shell('input keyevent KEYCODE_ENTER', { signal });
    } else if (a.action === 'scroll') {
      const [x1, y1, x2, y2] = Number.isInteger(a.element) ? this.element(a.element).bounds : [0, Math.round(this.height * 0.15), this.width, Math.round(this.height * 0.85)];
      const cx = Math.round((x1 + x2) / 2), cy = Math.round((y1 + y2) / 2), dx = Math.round((x2 - x1) * 0.3), dy = Math.round((y2 - y1) * 0.3);
      // "down" reveals content further down, so the finger moves up.
      const [fx, fy, tx, ty] = { down: [cx, cy + dy, cx, cy - dy], up: [cx, cy - dy, cx, cy + dy], right: [cx + dx, cy, cx - dx, cy], left: [cx - dx, cy, cx + dx, cy] }[a.direction];
      point = { x: fx, y: fy };
      await this.shell(`input swipe ${fx} ${fy} ${tx} ${ty} 350`, { signal });
    } else if (a.action === 'key') {
      await this.shell(`input keyevent ${KEYCODES[a.key]}`, { signal });
    } else if (a.action === 'open_app') {
      if (this.allowedApps && !this.allowedApps.has(a.package)) throw new PolicyBlock(`${a.package} is not on the app allowlist.`);
      const out = await this.shell(`monkey -p ${shQuote(a.package)} -c android.intent.category.LAUNCHER 1`, { signal });
      if (/No activities found|monkey aborted|Error/i.test(out)) throw new PolicyBlock(`Cannot open ${a.package}: it is not installed or has no launcher screen.`);
    } else if (a.action === 'set_alarm' || a.action === 'set_timer') {
      await this.clockIntent(a, signal);
    } else if (a.action === 'wait') {
      await delay(a.ms, undefined, { signal });
    }
    signal.throwIfAborted();
    if (a.action !== 'wait') await delay(a.action === 'open_app' ? SETTLE_MS * 2 : SETTLE_MS, undefined, { signal });
    return point;
  }

  // Alarms and timers go through Android's documented Clock intents instead of the on-screen dial.
  async clockIntent(a, signal) {
    if (this.allowedApps && !this.allowedApps.has(CLOCK)) throw new PolicyBlock('The Clock app is not on the app allowlist.');
    const extra = 'android.intent.extra.alarm';
    let set, show;
    if (a.action === 'set_alarm') {
      const { hour, minute } = parseClock(a.time);
      set = `SET_ALARM --ei ${extra}.HOUR ${hour} --ei ${extra}.MINUTES ${minute}`; show = 'SHOW_ALARMS';
    } else { set = `SET_TIMER --ei ${extra}.LENGTH ${a.seconds}`; show = 'SHOW_TIMERS'; }
    const out = await this.shell(`am start -W -p ${CLOCK} -a android.intent.action.${set} --ez ${extra}.SKIP_UI true`, { signal, timeout: 30000 });
    if (!/Status: ok/.test(out)) throw new PolicyBlock(`Android did not accept the ${a.action === 'set_alarm' ? 'alarm' : 'timer'}.`);
    // Android must really hold the new alarm or timer before the agent may report success.
    const expected = a.action === 'set_alarm' ? new RegExp(`triggerTime=\\S+ ${String(parseClock(a.time).hour).padStart(2, '0')}:${String(parseClock(a.time).minute).padStart(2, '0')}:00`) : /TIMER/i;
    let found = false;
    for (let i = 0; i < 10 && !found; i++) {
      const pending = (await this.shell('dumpsys alarm', { signal })).split(/(?=\b(?:RTC|ELAPSED)(?:_WAKEUP)? #\d+)/).filter(b => b.split('\n')[0].includes(CLOCK));
      found = pending.some(b => expected.test(b));
      if (!found) await delay(500, undefined, { signal });
    }
    if (!found) throw new PolicyBlock(`Android did not confirm the ${a.action === 'set_alarm' ? 'alarm' : 'timer'}.`);
    await this.shell(`am start -W -p ${CLOCK} -a android.intent.action.${show}`, { signal, timeout: 30000 });
  }

  // Label of what an action would touch, used to decide whether the user must approve it.
  sensitiveReason(a) {
    if (!['tap', 'long_press'].includes(a.action) && !(a.action === 'type' && a.submit)) return null;
    let label = '';
    if (Number.isInteger(a.element)) { const e = this.last?.elements.find(el => el.id === a.element); label = e ? `${e.label} ${e.resource || ''}` : ''; }
    return isSensitiveTarget(label) ? label.trim() : null;
  }

  async close() {
    if (this.showTouches !== undefined && this.showTouches !== '1') await this.shell(`settings put system show_touches ${this.showTouches === 'null' ? 0 : Number(this.showTouches) || 0}`).catch(() => {});
    this.showTouches = undefined;
  }
}
