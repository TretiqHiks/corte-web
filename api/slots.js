/* GET /api/slots?barber=gyoko&service=cut&from=YYYY-MM-DD&days=14
   -> { days: [{ date: 'YYYY-MM-DD', closed, starts: [minutesFromMidnight, ...] }] }
   Free start times in the shop's local time (Europe/Sofia).
   Edge-cached for 30 s so a busy page does not hit Altegio's rate limit.
   &fresh=<anything> (sent after a "taken" booking) skips the cache: no-store. */
'use strict';
const A = require('./_altegio');

function addDays(iso, n) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

module.exports = async (req, res) => {
  if (A.cors(req, res)) return;
  const q = req.query || {};
  const staff = A.BARBERS[q.barber], service = A.SERVICES[q.service];
  const from = /^\d{4}-\d{2}-\d{2}$/.test(q.from || '') ? q.from : null;
  const days = Math.min(Math.max(parseInt(q.days, 10) || 14, 1), 21);
  if (!staff || !service || !from) return A.send(res, 400, { error: 'bad request' });

  try {
    const to = addDays(from, days - 1);
    const dates = await A.call(`/book_dates/${A.LOC()}?staff_id=${staff}&service_ids[]=${service}&date_from=${from}&date_to=${to}`);
    if (dates.status !== 200 || !dates.json.success) throw new Error('book_dates ' + dates.status);
    const bookable = new Set((dates.json.data && dates.json.data.booking_dates) || []);
    const working = new Set((dates.json.data && dates.json.data.working_dates) || []);

    const list = Array.from({ length: days }, (_, i) => addDays(from, i));
    const out = await A.pool(list, 4, async (date) => {
      const closed = !working.has(date) && !bookable.has(date);
      if (!bookable.has(date)) return { date, closed, starts: [] };
      const t = await A.call(`/book_times/${A.LOC()}/${staff}/${date}?service_ids[]=${service}`);
      if (t.status !== 200 || !t.json.success) throw new Error('book_times ' + t.status);
      const starts = (t.json.data || []).map((s) => {
        const [h, m] = String(s.time).split(':').map(Number);
        return h * 60 + m;
      }).filter((m) => Number.isFinite(m) && m % 30 === 0) /* site uses a fixed half-hour grid; Altegio's flexible grid adds e.g. 17:45 after a 15-min booking */
        .sort((a, b) => a - b);
      return { date, closed: false, starts };
    });
    A.send(res, 200, { days: out }, q.fresh ? 'no-store' : 'public, s-maxage=30, stale-while-revalidate=300');
  } catch (e) {
    console.error('slots', e.message);
    A.send(res, 502, { error: 'upstream' });
  }
};
