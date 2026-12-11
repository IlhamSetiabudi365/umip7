const $ = id => document.getElementById(id);
let token = '', csv = '', report = null, pollTimer = null, reviews = {};

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const safeUrl = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };
const fail = msg => { $('error').textContent = msg; $('error').hidden = !msg; };

async function api(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-UMIP7-Token': token }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error(data.error || `Request failed (${r.status})`), { problems: data.problems });
  return data;
}

function setCsv(text, label) {
  csv = text; fail(''); $('source').textContent = label; $('generate').disabled = !text.trim();
  $('week').replaceChildren(); $('week').disabled = true; report = null; render();
}

$('file').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  if (f.size > 1024 * 1024) return fail('File is over the 1 MB limit.');
  setCsv(await f.text(), `Loaded ${f.name}`);
});
$('sample').addEventListener('click', async () => setCsv(await (await fetch('/api/sample')).text(), 'Loaded the built-in sample data (fictional names).'));
$('generate').addEventListener('click', () => generate($('week').value || undefined));
$('week').addEventListener('change', () => generate($('week').value));
$('print').addEventListener('click', () => window.print());
$('download').addEventListener('click', downloadCsv);

async function generate(week) {
  fail(''); clearTimeout(pollTimer); reviews = {}; $('generate').disabled = true;
  try {
    report = await api('/api/generate', { csv, week });
    const problems = $('problems'); problems.replaceChildren(...report.problems.map(p => el('li', '', p))); problems.hidden = !report.problems.length;
    $('week').replaceChildren(...report.weeks.map(w => { const o = el('option', '', 'Week of ' + w); o.value = w; o.selected = w === report.week; return o; }));
    $('week').disabled = false; $('print').disabled = false; $('download').disabled = false;
    render(); poll(report.reviewId, 0);
  } catch (e) { fail(e.message); if (e.problems) { $('problems').replaceChildren(...e.problems.map(p => el('li', '', p))); $('problems').hidden = false; } }
  finally { $('generate').disabled = !csv.trim(); }
}

function banner(state, detail, done) {
  $('review-banner').hidden = false; $('review-banner').classList.toggle('done', !!done);
  $('review-state').textContent = state; $('review-detail').textContent = detail;
}

async function poll(id, n) {
  const keys = report.cards.map(c => c.key);
  banner('Quality review pending', `Request ${id} is waiting in .runtime/review-queue/. Ask Claude Code to run it; shown quality scores are a rule-based placeholder until then.`);
  try {
    const r = await api('/api/review', { id, keys });
    if (r.status === 'done') { reviews = r.reviews; banner('Quality review complete', `${Object.keys(r.reviews).length} of ${keys.length} cards reviewed by the Haiku agent.`, true); return render(); }
  } catch (e) { banner('Quality review problem', e.message); return; }
  if (report?.reviewId === id) pollTimer = setTimeout(() => poll(id, n + 1), n < 20 ? 3000 : 10000);
}

function render() {
  const root = $('cards'); root.replaceChildren();
  if (!report) return;
  for (const c of report.cards) {
    const card = el('article', 'card');
    const head = el('div', 'card-head');
    const who = el('div'); who.append(el('h2', '', c.member), el('div', 'meta', `Week of ${c.weekStart} to ${c.weekEnd}` + (c.joinDate ? ` · joined ${c.joinDate}` : '')));
    const sc = el('div', 'score'); sc.append(el('b', '', String(c.score)), document.createElement('br'), el('span', 'band ' + c.band.split(' ')[0], c.band));
    head.append(who, sc); card.append(head);

    const label = { ok: 'On track', below_minimum: 'Below minimum', excused: 'Excused', immune: 'Immune' }[c.status];
    const st = el('div', 'status ' + c.status, label + (c.note ? ` · ${c.note}` : '') + (c.warning ? ` · ${c.warning.label} (${c.warning.count})` : ''));
    card.append(st);

    for (const k of c.components) {
      const row = el('div', 'comp'); const bar = el('div', 'bar'); const fill = el('i');
      fill.style.setProperty('width', Math.round(k.ratio * 100) + '%'); bar.append(fill);
      row.append(el('span', '', k.label), bar, el('span', '', `${k.actual}/${k.target} · ${k.points}`)); card.append(row);
    }

    const rv = reviews[c.key] || c.review;
    const box = el('div', 'review'); box.append(el('h3', '', `Quality review: ${rv.quality}/100`));
    for (const f of rv.flags) box.append(el('span', 'tag flag', f));
    if (rv.feedback) box.append(el('p', '', rv.feedback));
    box.append(el('div', 'src', rv.source === 'haiku' ? 'Reviewed by Haiku agent. Advisory only: it does not change the grade or warnings.' : 'Placeholder from simple text checks. Not yet reviewed by the agent.'));
    card.append(box);

    const trend = el('div', 'trend');
    for (const h of c.history) { const b = el('div', h.weekStart === c.weekStart ? 'cur' : ''); b.style.setProperty('height', Math.max(2, h.score) + '%'); b.title = `${h.weekStart}: ${h.score}`; trend.append(b); }
    card.append(trend);

    const proof = el('div', 'proof');
    for (const u of c.proof) { const href = safeUrl(u); if (href) { const a = el('a', '', u); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; proof.append(a); } }
    card.append(proof); root.append(card);
  }
}

function downloadCsv() {
  const esc = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
  const head = ['member', 'week_start', 'score', 'band', 'status', 'warning', 'quality', 'quality_source', 'flags'];
  const lines = report.cards.map(c => { const rv = reviews[c.key] || c.review; return [c.member, c.weekStart, c.score, c.band, c.status, c.warning?.label || '', rv.quality, rv.source, rv.flags.join('; ')].map(esc).join(','); });
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([[head.join(','), ...lines].join('\n') + '\n'], { type: 'text/csv' }));
  a.download = `grades-${report.week}.csv`; a.click(); URL.revokeObjectURL(a.href);
}

token = (await (await fetch('/api/state')).json()).token;
