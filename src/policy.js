export const WIDTH = 1100, HEIGHT = 760;
export const MAX_WAIT = Math.min(30000, Math.max(0, Number(process.env.MAX_WAIT_MS) || 5000));
export function allowed(url) {
  try { const u = new URL(url); return u.protocol === 'https:' && ['google.com', 'www.google.com'].includes(u.hostname) && !u.username && !u.password && !u.port; } catch { return false; }
}
export function sourceUrl(url) {
  try { const u = new URL(url); return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password; } catch { return false; }
}
export function validate(a) {
  if (!a || typeof a !== 'object' || typeof a.description !== 'string' || !a.description.trim() || a.description.length > 500) throw Error('Action requires a short description.');
  const fields = {move:['x','y'],click:['x','y','button'],scroll:['dx','dy'],type:['text'],key:['key'],navigate:['url'],wait:['ms'],done:['summary','sources'],ask_user:['question']};
  if (!fields[a.action] || Object.keys(a).some(k => !['action','description',...fields[a.action]].includes(k))) throw Error('Unknown action or unexpected fields.');
  if (['move','click'].includes(a.action) && (![a.x,a.y].every(Number.isFinite) || a.x < 0 || a.y < 0 || a.x >= WIDTH || a.y >= HEIGHT)) throw Error('Coordinates are outside the viewport.');
  if (a.action === 'click' && !['left','right','middle'].includes(a.button)) throw Error('Invalid mouse button.');
  if (a.action === 'scroll' && (![a.dx,a.dy].every(Number.isFinite) || Math.abs(a.dx)>1500 || Math.abs(a.dy)>1500)) throw Error('Invalid scroll distance.');
  if (a.action === 'type' && (typeof a.text !== 'string' || a.text.length > 2000)) throw Error('Invalid text.');
  if (a.action === 'key' && !['Enter','Tab','Escape','Backspace','ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(a.key)) throw Error('Unsupported key.');
  if (a.action === 'navigate' && !allowed(a.url)) throw Error('Only https://google.com and https://www.google.com are allowed.');
  if (a.action === 'wait' && (!Number.isInteger(a.ms) || a.ms < 0 || a.ms > MAX_WAIT)) throw Error('Wait exceeds configured limit.');
  if (a.action === 'ask_user' && (typeof a.question !== 'string' || !a.question.trim() || a.question.length>1000)) throw Error('Invalid question.');
  if (a.action === 'done') {
    if (typeof a.summary !== 'string' || !a.summary.trim() || a.summary.length>2000 || !Array.isArray(a.sources) || a.sources.length>3 || a.sources.some(s=>!s || typeof s.title!=='string' || s.title.length>200 || !sourceUrl(s.url))) throw Error('Invalid findings report.');
  }
  return a;
}
