import { readFileSync } from 'node:fs';
import { parseCsv } from './report-csv.js';

export const rubric = JSON.parse(readFileSync(new URL('./report-rubric.json', import.meta.url), 'utf8'));
const DAY = 86400000;
const isoDate = ms => new Date(ms).toISOString().slice(0, 10);
const parseDate = s => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(s + 'T00:00:00Z') : NaN);
const num = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
const clamp01 = x => Math.max(0, Math.min(1, x));

export function weekStart(dateStr) {
  const ms = parseDate(dateStr);
  if (Number.isNaN(ms)) return null;
  return isoDate(ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY); // Monday
}

/** Normalise raw CSV rows. Bad rows are skipped and listed so the UI can show them. */
export function normalizeRows(raw) {
  const rows = [], problems = [];
  raw.forEach((r, i) => {
    const line = i + 2;
    const date = r.date, member = (r.member || '').trim();
    if (Number.isNaN(parseDate(date))) return problems.push(`Line ${line}: date "${date}" is not YYYY-MM-DD.`);
    if (!member) return problems.push(`Line ${line}: member is empty.`);
    rows.push({
      date, week: weekStart(date), member,
      joinDate: Number.isNaN(parseDate(r.join_date)) ? '' : r.join_date,
      meeting: num(r.meeting), screenshots: num(r.screenshots),
      planned: num(r.tasks_planned), completed: num(r.tasks_completed),
      status: r.status || '', issues: r.issues || '',
      proof: (r.proof_urls || '').split(/[\s;|]+/).filter(Boolean),
      exception: (r.exception || '').trim().toLowerCase().replace(/^none$/, ''),
    });
  });
  return { rows, problems };
}

function gradeWeek(rows) {
  const t = rubric.targets, w = rubric.weights;
  const sum = k => rows.reduce((a, r) => a + r[k], 0);
  const planned = sum('planned'), completed = sum('completed');
  const activeDays = new Set(rows.filter(r => r.completed || r.screenshots || r.status).map(r => r.date)).size;
  const proofLinks = new Set(rows.flatMap(r => r.proof)).size;
  const hasStatus = rows.some(r => r.status), hasIssues = rows.some(r => r.issues);
  const parts = [
    ['meeting', 'Meeting', sum('meeting'), t.meeting, clamp01(sum('meeting') / t.meeting)],
    ['screenshots', 'Screenshots of work', sum('screenshots'), t.screenshots, clamp01(sum('screenshots') / t.screenshots)],
    ['tasks', 'Tasks completed', completed, planned, planned ? clamp01(completed / planned) : 0],
    ['spread', 'Spread of work (active days)', activeDays, t.activeDays, clamp01(activeDays / t.activeDays)],
    ['reporting', 'Status and issues reported', Number(hasStatus) + Number(hasIssues), 2, (Number(hasStatus) + Number(hasIssues)) / 2],
    ['proof', 'Proof of work links', proofLinks, t.proofLinks, clamp01(proofLinks / t.proofLinks)],
  ];
  const components = parts.map(([key, label, actual, target, ratio]) => ({
    key, label, actual, target, weight: w[key], ratio, points: +(ratio * w[key]).toFixed(1),
  }));
  const total = Math.round(components.reduce((a, c) => a + c.points, 0) / Object.values(w).reduce((a, b) => a + b, 0) * 100);
  return { components, score: total, proof: [...new Set(rows.flatMap(r => r.proof))] };
}

const bandOf = score => rubric.bands.find(b => score >= b.min).label;

/**
 * Grade every member for every week in the file, then walk each member's weeks in order to apply
 * immunity, exceptions and the warning ladder. The ladder uses the rule-based score only, so it is
 * explainable and never depends on a model.
 */
export function buildReport(raw, { week } = {}) {
  const { rows, problems } = normalizeRows(Array.isArray(raw) ? raw : parseCsv(raw));
  if (!rows.length) return { error: 'No usable rows found.', problems };
  const allWeeks = [];
  const first = parseDate(rows.reduce((a, r) => (r.week < a ? r.week : a), rows[0].week));
  const last = parseDate(rows.reduce((a, r) => (r.week > a ? r.week : a), rows[0].week));
  for (let ms = first; ms <= last; ms += 7 * DAY) allWeeks.push(isoDate(ms));
  const selected = week && allWeeks.includes(week) ? week : allWeeks.at(-1);

  const members = [...new Set(rows.map(r => r.member))].sort((a, b) => a.localeCompare(b));
  const cards = [];
  for (const member of members) {
    const mine = rows.filter(r => r.member === member);
    const join = mine.map(r => r.joinDate).filter(Boolean).sort()[0] || '';
    const firstActive = mine.map(r => r.week).sort()[0];
    const startsAt = join ? weekStart(join) : firstActive;
    const history = [];
    const issued = [];                 // week starts where a warning was issued
    const usedByMonth = {};            // `${month}|${type}` -> count
    for (const wk of allWeeks) {
      if (wk < startsAt || wk > selected) continue;
      const weekRows = mine.filter(r => r.week === wk);
      const g = gradeWeek(weekRows);
      const weekEnd = isoDate(parseDate(wk) + 6 * DAY);
      const exType = weekRows.map(r => r.exception).find(Boolean) || '';
      let status = g.score >= rubric.passMark ? 'ok' : 'below_minimum', note = '', warning = null;
      if (status === 'below_minimum') {
        const immune = join && parseDate(weekEnd) <= parseDate(join) + rubric.immunityDays * DAY;
        const rule = rubric.exceptions[exType];
        if (immune) { status = 'immune'; note = `Onboarding immunity (${rubric.immunityDays} days from ${join}).`; }
        else if (exType && !rule) { note = `Unknown exception "${exType}" ignored.`; }
        else if (exType) {
          const key = `${wk.slice(0, 7)}|${exType}`;
          const hasProof = weekRows.some(r => r.proof.length);
          if (rule.requiresProof && !hasProof) note = `${exType} exception needs proof; none supplied.`;
          else if ((usedByMonth[key] || 0) >= rule.perMonth) note = `${exType} exception limit (${rule.perMonth}/month) already used.`;
          else { usedByMonth[key] = (usedByMonth[key] || 0) + 1; status = 'excused'; note = `Excused: ${exType} exception.`; }
        }
        if (status === 'below_minimum') {
          issued.push(wk);
          const live = issued.filter(d => parseDate(wk) - parseDate(d) <= rubric.warnings.windowWeeks * 7 * DAY).length;
          const labels = rubric.warnings.labels;
          warning = { count: live, label: labels[Math.min(live, labels.length) - 1] };
        }
      }
      history.push({ weekStart: wk, weekEnd, ...g, band: bandOf(g.score), status, note, warning, exception: exType, rows: weekRows });
    }
    const at = history.findIndex(h => h.weekStart === selected);
    const current = history[at];
    if (current) cards.push({
      member, joinDate: join, ...current,
      prevStatuses: at > 0 ? history[at - 1].rows.map(r => r.status).filter(Boolean) : [],
      history: history.map(h => ({ weekStart: h.weekStart, score: h.score, status: h.status })),
    });
  }
  return { weeks: allWeeks, week: selected, rubric, problems, cards };
}
