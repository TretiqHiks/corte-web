// Local harness: runs the Vercel functions against the real Altegio API.
// Usage: node --env-file=<altegio.env> tests/api-local.mjs slots gyoko cut 2026-12-19 7
//        node --env-file=<altegio.env> tests/api-local.mjs book <json>
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

function fakeRes() {
  const r = { headers: {}, statusCode: 200, body: '' };
  r.setHeader = (k, v) => { r.headers[k] = v; };
  r.end = (b) => { r.body = b || ''; r.done(); };
  r.wait = new Promise((ok) => { r.done = ok; });
  return r;
}

const [cmd, ...a] = process.argv.slice(2);
const res = fakeRes();
if (cmd === 'slots') {
  const [barber, service, from, days] = a;
  require('../api/slots.js')({ method: 'GET', headers: {}, query: { barber, service, from, days } }, res);
} else if (cmd === 'book') {
  require('../api/book.js')({ method: 'POST', headers: { origin: process.env.ORIGIN || 'https://corte-web.vercel.app', 'x-forwarded-for': '203.0.113.9' }, body: JSON.parse(a[0]) }, res);
}
await res.wait;
console.log(res.statusCode, res.headers['Cache-Control'] || '', res.body);
