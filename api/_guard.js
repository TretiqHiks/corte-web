/* Abuse guards for POST /api/book: origin, honeypot, fill time, Turnstile, rate limits.
   Rate limits live in this function instance's memory, so they are best-effort
   (a cold start or a second instance starts fresh). Turnstile is the main gate. */
'use strict';

const SITE_HOSTS = ['corte-web.vercel.app'];
const ALLOWED_ORIGINS = SITE_HOSTS.map((h) => 'https://' + h);

function clientIp(req) {
  const xf = String(req.headers['x-forwarded-for'] || '');
  return (xf.split(',')[0] || req.headers['x-real-ip'] || '').trim() || 'unknown';
}

function originOk(req) {
  const o = req.headers.origin;
  if (o) return ALLOWED_ORIGINS.includes(o);
  const ref = String(req.headers.referer || '');
  return ALLOWED_ORIGINS.some((a) => ref.startsWith(a + '/'));
}

/* sliding-window counters: key -> [timestamps] */
const hits = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) { hits.set(key, list); return true; }
  list.push(now); hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > 864e5) hits.delete(k);
  return false;
}

async function turnstileOk(token, ip) {
  const secret = process.env.TURNSTILE_SECRET;
  if (!secret) { console.warn('guard: TURNSTILE_SECRET not set, skipping bot check'); return true; }
  if (!token || typeof token !== 'string' || token.length > 2048) return false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret, response: token, remoteip: ip })
    });
    const j = await r.json();
    return !!(j.success && SITE_HOSTS.includes(j.hostname));
  } catch (e) {
    console.error('guard: siteverify', e.message);
    return false;
  }
}

/* Returns null when the request may go on, else a short reason for the log. */
async function check(req, b, phone) {
  if (!originOk(req)) return 'origin';
  if (b.hp) return 'honeypot';
  const elapsed = Number(b.elapsed);
  if (!Number.isFinite(elapsed) || elapsed < 2500) return 'too-fast';
  const ip = clientIp(req);
  if (limited('ip:' + ip, 6, 10 * 60e3)) return 'ip-limit';
  if (limited('ph:' + phone, 4, 24 * 3600e3)) return 'phone-limit';
  if (!(await turnstileOk(b.ts, ip))) return 'turnstile';
  return null;
}

module.exports = { check, clientIp, ALLOWED_ORIGINS };
