/* Shared Altegio client for the booking proxy (Vercel Node functions).
   Files starting with "_" are not routes.

   Auth: Developer Hub app installed on the location -> client_credentials
   installation token (1 h, no refresh). Env: ALTEGIO_CLIENT_ID,
   ALTEGIO_CLIENT_SECRET, ALTEGIO_LOCATION_ID. Secrets never reach the browser. */
'use strict';

const API = 'https://api.alteg.io';
const LOC = () => process.env.ALTEGIO_LOCATION_ID;

/* Site ids -> Altegio ids. The site keeps its own labels (any language). */
const SERVICES = { cut: 14054527, beard: 14054550, combo: 14054551 };
const BARBERS = { gyoko: 3155104, aleks: 3155109 };
const DUR_TO_SERVICE = { 30: 'cut', 15: 'beard', 60: 'combo' };

const ALLOWED_ORIGINS = [
  'https://corte-web.vercel.app',
  'https://corte-studio.b-cdn.net'
];

let token = null, tokenExp = 0;

async function getToken() {
  if (token && Date.now() < tokenExp - 60000) return token;
  const id = process.env.ALTEGIO_CLIENT_ID, secret = process.env.ALTEGIO_CLIENT_SECRET;
  if (!id || !secret || !LOC()) throw new Error('altegio env missing');
  const r = await fetch(API + '/oauth/token', {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(id + ':' + secret).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({ grant_type: 'client_credentials', location_id: LOC(), resource: API })
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error('altegio token ' + r.status + ' ' + (j.error || ''));
  token = j.access_token;
  tokenExp = Date.now() + (j.expires_in || 3600) * 1000;
  return token;
}

/* One v1 call. Retries once on 429 (limit is 5 req/s per IP). */
async function call(path, opts = {}, retry = true) {
  const t = await getToken();
  const r = await fetch(API + '/api/v1' + path, {
    method: opts.method || 'GET',
    headers: {
      Accept: 'application/vnd.api.v2+json',
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + t
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  if (r.status === 429 && retry) { await new Promise((ok) => setTimeout(ok, 1100)); return call(path, opts, false); }
  if (r.status === 401 && retry) { token = null; return call(path, opts, false); }
  const j = await r.json().catch(() => ({}));
  return { status: r.status, json: j };
}

/* Run async jobs with a small concurrency cap. */
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  async function worker() { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  return out;
}

function cors(req, res) {
  const o = req.headers.origin;
  if (o && ALLOWED_ORIGINS.includes(o)) {
    res.setHeader('Access-Control-Allow-Origin', o);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return true; }
  return false;
}

function send(res, status, body, cache) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache || 'no-store');
  res.end(JSON.stringify(body));
}

module.exports = { SERVICES, BARBERS, DUR_TO_SERVICE, LOC, call, pool, cors, send };
