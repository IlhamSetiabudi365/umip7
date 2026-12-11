import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { parseCsv } from '../src/report-csv.js';
import { buildReport, weekStart } from '../src/report-grade.js';
import { heuristicReview, readReview } from '../src/report-review.js';
import { createHandler } from '../src/report-server.js';

const sample = readFileSync(new URL('../data/sample-weekly-log.csv', import.meta.url), 'utf8');
const card = (r, name) => r.cards.find(c => c.member === name);

test('csv parser handles quotes, commas, CRLF and BOM', () => {
  const rows = parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n');
  assert.deepEqual(rows, [{ a: 'x, y', b: 'say "hi"' }]);
});

test('weeks start on Monday', () => {
  assert.equal(weekStart('2026-12-05'), '2026-11-30');
  assert.equal(weekStart('2026-11-30'), '2026-11-30');
  assert.equal(weekStart('nope'), null);
});

test('bad rows are skipped and reported', () => {
  const r = buildReport('date,member\n2026-11-02,A\nbad,B\n2026-11-03,\n');
  assert.equal(r.cards.length, 1);
  assert.equal(r.problems.length, 2);
  assert.equal(buildReport('date,member\n').error, 'No usable rows found.');
});

test('warning ladder escalates and ends in a termination consideration meeting', () => {
  const labels = ['2026-11-16', '2026-11-23', '2026-11-30'].map(w => card(buildReport(sample, { week: w }), 'Citra').warning.label);
  assert.deepEqual(labels, ['1st warning', '2nd warning', 'Termination consideration meeting']);
});

test('onboarding immunity, proof-backed exceptions and strong weeks', () => {
  const w = buildReport(sample, { week: '2026-11-16' });
  assert.equal(card(w, 'Dimas').status, 'immune');
  assert.equal(card(w, 'Dimas').warning, null);
  assert.equal(card(w, 'Fajar').status, 'excused');
  assert.equal(card(w, 'Aisha').score, 100);
});

test('a university exception without proof is not excused', () => {
  const csv = 'date,member,join_date,exception\n2026-11-02,Z,2026-01-01,university\n';
  const c = buildReport(csv).cards[0];
  assert.equal(c.status, 'below_minimum');
  assert.match(c.note, /needs proof/);
});

test('weeks with no rows count as zero, not skipped', () => {
  const csv = 'date,member,join_date,meeting,screenshots,tasks_planned,tasks_completed,status,issues,proof_urls\n2026-11-02,A,2026-01-01,1,2,1,1,s,i,http://x/a http://x/b\n2026-11-16,A,2026-01-01,1,2,1,1,s,i,http://x/a http://x/b\n';
  const r = buildReport(csv, { week: '2026-11-09' });
  assert.equal(card(r, 'A').score, 0);
});

test('heuristic review flags repeated and unproven work', () => {
  const eka = card(buildReport(sample, { week: '2026-11-30' }), 'Eka');
  const rv = heuristicReview(eka);
  assert.ok(rv.flags.includes('completions without proof'));
  assert.ok(rv.quality < 100);
});

test('review results are validated and unknown keys dropped', async () => {
  await assert.rejects(readReview('../etc/passwd', new Set()), /Invalid review id/);
  assert.equal(await readReview('0123456789abcdef', new Set()), null);
});

async function request(path, { method = 'GET', body, headers = {} } = {}) {
  const handler = createHandler({ token: 't', port: 4320 });
  const req = Readable.from(body ? [JSON.stringify(body)] : []);
  Object.assign(req, { url: path, method, headers: { host: '127.0.0.1:4320', ...headers } });
  const res = { status: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, writeHead(s, h = {}) { this.status = s; Object.assign(this.headers, h); }, end(v) { this.body = v; } };
  await handler(req, res);
  return res;
}

test('server serves the page and sample, and guards mutations', async () => {
  assert.match((await request('/')).body.toString(), /Weekly report cards/);
  assert.match((await request('/api/sample')).body.toString(), /^date,member/);
  assert.equal((await request('/api/state', { headers: { host: 'evil.example' } })).status, 403);
  assert.equal((await request('/api/generate', { method: 'POST', body: { csv: sample }, headers: { origin: 'http://127.0.0.1:4320' } })).status, 403);
  const ok = { origin: 'http://127.0.0.1:4320', 'x-umip7-token': 't' };
  assert.equal((await request('/api/generate', { method: 'POST', body: { csv: '' }, headers: ok })).status, 400);
});
