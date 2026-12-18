// Action schema and safety policy for the phone agent.
export const MAX_WAIT = Math.min(30000, Math.max(0, Number(process.env.MAX_WAIT_MS) || 5000));

export const KEYCODES = Object.freeze({ Back: 'KEYCODE_BACK', Home: 'KEYCODE_HOME', Recents: 'KEYCODE_APP_SWITCH', Enter: 'KEYCODE_ENTER', Backspace: 'KEYCODE_DEL', Tab: 'KEYCODE_TAB' });

// Apps the agent may operate. Anything else is blocked unless listed in ALLOWED_APPS.
export const DEFAULT_APPS = Object.freeze([
  'com.google.android.apps.nexuslauncher', 'com.android.systemui', 'com.android.settings',
  'com.google.android.deskclock', 'com.google.android.calendar', 'com.google.android.contacts',
  'com.google.android.apps.messaging', 'com.google.android.dialer', 'com.android.chrome',
  'com.google.android.youtube', 'com.google.android.apps.maps', 'com.google.android.permissioncontroller',
]);
export function allowedApps(env = process.env) {
  const extra = (env.ALLOWED_APPS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (extra.some(p => !PACKAGE.test(p))) throw Error('ALLOWED_APPS contains an invalid package name.');
  return new Set(env.ALLOWED_APPS_ONLY === 'true' ? extra : [...DEFAULT_APPS, ...extra]);
}

// Touching something with one of these words needs the user's approval first.
const SENSITIVE = /\b(send|sent|call|dial|pay|payment|buy|purchase|order|checkout|check out|subscribe|delete|remove|erase|reset|uninstall|post|publish|share|transfer|confirm|accept|allow|grant|sign in|log in|login|sign out|log out|factory|format)\b/i;
export function isSensitiveTarget(label) { return SENSITIVE.test(label || ''); }

export class PolicyBlock extends Error { constructor(message) { super(message); this.name = 'PolicyBlock'; } }

const PACKAGE = /^[a-zA-Z][\w]*(\.[a-zA-Z][\w]*)+$/;
const fields = {
  tap: ['element', 'x', 'y'], long_press: ['element', 'x', 'y'], type: ['text', 'element', 'submit'], scroll: ['direction', 'element'],
  key: ['key'], open_app: ['package'], wait: ['ms'], set_alarm: ['time'], set_timer: ['seconds'], ask_user: ['question'], done: ['summary'],
};

// "8:00 AM" -> {hour: 8, minute: 0} on the 24-hour clock Android expects.
export function parseClock(time) {
  const m = typeof time === 'string' && time.match(/^(1[0-2]|[1-9]):([0-5]\d) (AM|PM)$/);
  if (!m) throw Error('Invalid alarm time. Use a time like 8:00 AM.');
  return { hour: Number(m[1]) % 12 + (m[3] === 'PM' ? 12 : 0), minute: Number(m[2]) };
}

// ctx (optional): {width, height, elementIds:Set} of the current screen, to bound coordinates and element ids.
export function validate(a, ctx = {}) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) throw Error('Action must be a JSON object.');
  if (typeof a.description !== 'string' || !a.description.trim() || a.description.length > 500) throw Error('Action requires a short description.');
  if (!fields[a.action]) throw Error(`Unknown action "${String(a.action).slice(0, 40)}".`);
  const extra = Object.keys(a).filter(k => !['action', 'description', 'sensitive', ...fields[a.action]].includes(k));
  if (extra.length) throw Error(`Unexpected fields for ${a.action}: ${extra.join(', ')}.`);
  if ('sensitive' in a && typeof a.sensitive !== 'boolean') throw Error('sensitive must be true or false.');
  const hasElement = a.element !== undefined && a.element !== null;
  if (hasElement && !Number.isInteger(a.element)) throw Error('element must be an element id number.');
  if (hasElement && ctx.elementIds && !ctx.elementIds.has(a.element)) throw Error(`Element ${a.element} is not in the current element list.`);
  if (a.action === 'tap' || a.action === 'long_press') {
    const hasXY = a.x !== undefined || a.y !== undefined;
    if (hasElement === hasXY) throw Error(`${a.action} requires either element or x and y, not both.`);
    if (hasXY) {
      if (![a.x, a.y].every(Number.isFinite)) throw Error('Coordinates must be numbers.');
      if (a.x < 0 || a.y < 0 || (ctx.width && a.x >= ctx.width) || (ctx.height && a.y >= ctx.height)) throw Error('Coordinates are outside the screen.');
    }
  }
  if (a.action === 'type') {
    if (typeof a.text !== 'string' || !a.text.length || a.text.length > 500) throw Error('Invalid text.');
    if (!/^[\x20-\x7e]+$/.test(a.text) || a.text.includes('%s')) throw Error('Text must be plain ASCII on one line (no %s).');
    if ('submit' in a && typeof a.submit !== 'boolean') throw Error('submit must be true or false.');
  }
  if (a.action === 'scroll' && !['up', 'down', 'left', 'right'].includes(a.direction)) throw Error('scroll direction must be up, down, left or right.');
  if (a.action === 'key' && !Object.hasOwn(KEYCODES, a.key)) throw Error(`Unsupported key. Use one of: ${Object.keys(KEYCODES).join(', ')}.`);
  if (a.action === 'open_app' && (typeof a.package !== 'string' || a.package.length > 150 || !PACKAGE.test(a.package))) throw Error('open_app requires a valid package name.');
  if (a.action === 'set_alarm') parseClock(a.time);
  if (a.action === 'set_timer' && (!Number.isInteger(a.seconds) || a.seconds < 1 || a.seconds > 86400)) throw Error('Timer must be 1 second to 24 hours.');
  if (a.action === 'wait' && (!Number.isInteger(a.ms) || a.ms < 0 || a.ms > MAX_WAIT)) throw Error(`Wait must be 0–${MAX_WAIT} ms.`);
  if (a.action === 'ask_user' && (typeof a.question !== 'string' || !a.question.trim() || a.question.length > 1000)) throw Error('Invalid question.');
  if (a.action === 'done' && (typeof a.summary !== 'string' || !a.summary.trim() || a.summary.length > 2000)) throw Error('Invalid summary.');
  return a;
}
