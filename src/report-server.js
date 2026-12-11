import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { buildReport } from './report-grade.js';
import { heuristicReview, itemKey, queueReview, readReview } from './report-review.js';

const FILES = {
  '/': ['report.html', 'text/html'],
  '/report.js': ['report.js', 'text/javascript'],
  '/report.css': ['report.css', 'text/css'],
};
const SAMPLE = new URL('../data/sample-weekly-log.csv', import.meta.url);
const MAX_BODY = 1024 * 1024;

/** Public shape of a report: no raw rows, with the provisional heuristic review attached. */
function publicReport(report, reviewId) {
  return {
    weeks: report.weeks, week: report.week, rubric: report.rubric, problems: report.problems, reviewId,
    cards: report.cards.map(({ rows, prevStatuses, history, ...c }) => ({
      ...c, history, key: itemKey(c), review: heuristicReview({ rows, prevStatuses, ...c }),
    })),
  };
}

export function createHandler({ token, port }) {
  return async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) { res.writeHead(403); return res.end('Invalid host'); }
    const origin = `http://${req.headers.host}`;
    const url = new URL(req.url, origin);
    const json = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    try {
      if (req.method === 'GET' && FILES[url.pathname]) {
        const [file, type] = FILES[url.pathname];
        res.setHeader('Content-Type', type + '; charset=utf-8');
        return res.end(await readFile(new URL('../public/' + file, import.meta.url)));
      }
      if (req.method === 'GET' && url.pathname === '/api/state') return json(200, { token });
      if (req.method === 'GET' && url.pathname === '/api/sample') { res.setHeader('Content-Type', 'text/csv; charset=utf-8'); return res.end(await readFile(SAMPLE)); }
      if (req.method === 'POST' && url.pathname.startsWith('/api/')) {
        if (req.headers.origin !== origin || req.headers['x-umip7-token'] !== token) { res.writeHead(403); return res.end('Invalid request origin or token.'); }
        let body = '';
        for await (const chunk of req) { body += chunk; if (Buffer.byteLength(body) > MAX_BODY) throw Error('Upload too large (1 MB limit).'); }
        const data = JSON.parse(body || '{}');
        if (url.pathname === '/api/generate') {
          if (typeof data.csv !== 'string' || !data.csv.trim()) throw Error('Upload a CSV first.');
          const report = buildReport(data.csv, { week: typeof data.week === 'string' ? data.week : undefined });
          if (report.error) return json(400, { error: report.error, problems: report.problems });
          return json(200, publicReport(report, await queueReview(report)));
        }
        if (url.pathname === '/api/review') {
          const keys = new Set(Array.isArray(data.keys) ? data.keys.filter(k => typeof k === 'string').slice(0, 500) : []);
          const reviews = await readReview(data.id, keys);
          return json(200, reviews ? { status: 'done', reviews } : { status: 'pending' });
        }
        res.writeHead(404); return res.end();
      }
      res.writeHead(404); res.end('Not found');
    } catch (e) { json(400, { error: e.message }); }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.REPORT_PORT) || 4320, host = '127.0.0.1';
  const server = http.createServer(createHandler({ token: randomBytes(24).toString('hex'), port }));
  server.on('error', e => { console.error(`Cannot start report generator: ${e.code} on ${host}:${port}. Set REPORT_PORT in .env if in use.`); process.exitCode = 1; });
  server.listen(port, host, () => console.log(`Report card generator: http://${host}:${port}\nQuality reviews are queued in .runtime/review-queue/ (no model API is called by this app).`));
}
