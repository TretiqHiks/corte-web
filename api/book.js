/* POST /api/book  { serviceId, wash, barberId, date:'YYYY-MM-DD', minute, name, phone }
   -> { ok: true, recordId } | { ok: false, reason: 'taken' | 'failed' } */
'use strict';
const A = require('./_altegio');

/* 08x... / +359 8x... -> 3598x...; other "+" numbers -> digits only */
function intlPhone(p) {
  const s = String(p || '').replace(/[\s\-()]/g, '');
  if (/^08[789]\d{7}$/.test(s)) return '359' + s.slice(1);
  if (/^\+\d{8,15}$/.test(s)) return s.slice(1);
  return null;
}

/* Europe/Sofia offset for a local date+time, e.g. "+02:00" (winter) / "+03:00" (summer) */
function sofiaOffset(date, minute) {
  const guess = new Date(`${date}T${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}:00Z`);
  const part = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Sofia', timeZoneName: 'longOffset' })
    .formatToParts(guess).find((x) => x.type === 'timeZoneName');
  const m = /GMT([+-]\d{2}):?(\d{2})?/.exec(part ? part.value : '');
  return m ? `${m[1]}:${m[2] || '00'}` : '+02:00';
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

module.exports = async (req, res) => {
  if (A.cors(req, res)) return;
  if (req.method !== 'POST') return A.send(res, 405, { ok: false, reason: 'failed' });

  let b;
  try { b = await readBody(req); } catch (e) { return A.send(res, 400, { ok: false, reason: 'failed' }); }
  const service = A.SERVICES[b.serviceId], staff = A.BARBERS[b.barberId];
  const phone = intlPhone(b.phone), name = String(b.name || '').trim().slice(0, 80);
  const minute = Number(b.minute);
  if (!service || !staff || !phone || name.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ||
      !Number.isInteger(minute) || minute < 0 || minute >= 1440) {
    return A.send(res, 400, { ok: false, reason: 'failed' });
  }
  const hhmm = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

  try {
    const r = await A.call(`/book_record/${A.LOC()}`, {
      method: 'POST',
      body: {
        phone,
        fullname: name,
        email: '',
        comment: b.wash ? '+ Измиване' : '',
        appointments: [{ id: 1, services: [service], staff_id: staff, datetime: `${b.date}T${hhmm}:00${sofiaOffset(b.date, minute)}` }]
      }
    });
    if (r.status === 200 || r.status === 201) {
      const list = Array.isArray(r.json) ? r.json : Array.isArray(r.json.data) ? r.json.data : [];
      const rec = list[0];
      return A.send(res, 200, { ok: true, recordId: rec && rec.record_id });
    }
    const text = JSON.stringify(r.json || {});
    /* A 422 for a lost slot comes back without the documented 433 code
       ("The service is not available at the selected time"), so re-check
       that day: if the time is no longer free, it was taken. */
    if (r.status === 422) {
      const t = await A.call(`/book_times/${A.LOC()}/${staff}/${b.date}?service_ids[]=${service}`);
      const free = (t.json && t.json.data || []).some((s) => s.time === `${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, '0')}`);
      if (t.status === 200 && !free) return A.send(res, 200, { ok: false, reason: 'taken' });
    }
    console.error('book', r.status, text.slice(0, 400));
    return A.send(res, 200, { ok: false, reason: 'failed' });
  } catch (e) {
    console.error('book', e.message);
    return A.send(res, 200, { ok: false, reason: 'failed' });
  }
};
