import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

function fresh(now) {
  delete require.cache[require.resolve('../booking-data.js')];
  const B = require('../booking-data.js');
  if (now) B._now = () => new Date(now);
  return B;
}
// 2026-11-16 is a Monday
const MON = '2026-11-16T08:00:00';
const day = (s) => { const d = new Date(s); d.setHours(0, 0, 0, 0); return d; };

test('hours', async () => {
  const B = fresh(MON);
  const days = await B.getSlots('gyoko', day('2026-11-16'), 7, 30); // Mon..Sun
  // Tue-Sat 09:00-18:00; Sunday and Monday closed
  for (const i of [0, 6]) {
    assert.equal(days[i].closed, true);
    assert.deepEqual(days[i].starts, []);
  }
  assert.equal(days[6].date.getDay(), 0);
  const sat = days[5];
  assert.equal(sat.closed, false);
  assert.ok(sat.starts.length > 0 && sat.starts.every((m) => m >= 9 * 60 && m <= 17 * 60 + 30));
  const combo = await B.getSlots('gyoko', day('2026-11-16'), 7, 60);
  combo.forEach((d) => assert.ok(d.starts.every((m) => m >= 540 && m <= 17 * 60)));
});

test('combo needs two halves', async () => {
  const B = fresh(MON);
  for (const id of ['gyoko', 'aleks']) {
    const half = await B.getSlots(id, day('2026-11-17'), 6, 30);
    const full = await B.getSlots(id, day('2026-11-17'), 6, 60);
    full.forEach((d, i) => d.starts.forEach((m) => {
      assert.ok(half[i].starts.includes(m) && half[i].starts.includes(m + 30), id + ' ' + i + ' ' + m);
    }));
  }
});

test('today future only', async () => {
  const B = fresh('2026-11-16T14:10:00');
  const [d0] = await B.getSlots('gyoko', day('2026-11-16'), 1, 30);
  assert.ok(d0.starts.every((m) => m > 14 * 60 + 10));
});

test('deterministic', async () => {
  const B = fresh(MON);
  const a = await B.getSlots('aleks', day('2026-11-18'), 3, 30);
  const b = await B.getSlots('aleks', day('2026-11-18'), 3, 30);
  assert.deepEqual(a.map((d) => d.starts), b.map((d) => d.starts));
});

test('firstFreeDay', () => {
  const B = fresh(MON);
  assert.equal(B.firstFreeDay([{ starts: [] }, { starts: [600] }]), 1);
  assert.equal(B.firstFreeDay([{ starts: [] }, { starts: [] }]), -1);
});

test('validPhone', () => {
  const B = fresh(MON);
  ['0888 123 456', '+359 88 812 3456', '+44 7700 900123', '(089) 614-6141'].forEach((p) => assert.equal(B.validPhone(p), true, p));
  ['123', '0288123456', 'abc', ''].forEach((p) => assert.equal(B.validPhone(p), false, p));
  /* PUX-19: international "00" prefix, as saved in contacts */
  ['00359888123456', '00359 888 123 456', '0044 7700 900123'].forEach((p) => assert.equal(B.validPhone(p), true, p));
  ['0035928123456', '00'].forEach((p) => assert.equal(B.validPhone(p), false, p));
  assert.equal(B.normPhone('00359 888 123 456'), '+359888123456');
  assert.equal(B.normPhone('0888 123 456'), '0888123456');
});

test('memory', () => {
  const store = { 'corte.booking.last': '{bad json' };
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; }
  };
  const B = fresh(MON);
  assert.equal(B.memory.load(), null);
  const v = { serviceId: 'cut', wash: true, barberId: 'aleks', name: 'Иван', phone: '0888123456' };
  B.memory.save(v);
  assert.deepEqual(B.memory.load(), v);
  store['corte.booking.last'] = JSON.stringify({ serviceId: 'nope', barberId: 'gyoko' });
  assert.equal(B.memory.load(), null, 'unknown ids rejected');
  B.memory.clear();
  assert.equal(B.memory.load(), null);
  delete globalThis.localStorage;
});

test('submitBooking', async () => {
  const B = fresh(MON);
  B._delay = 0;
  const [d] = await B.getSlots('gyoko', day('2026-11-17'), 1, 30);
  const free = new Date(d.date); free.setMinutes(d.starts[0]);
  const ok = await B.submitBooking({ serviceId: 'cut', wash: false, barberId: 'gyoko', start: free, name: 'Иван', phone: '0888123456' });
  assert.equal(ok.ok, true);
  assert.equal(ok.booking.barberId, 'gyoko');
  let busy = 600; while (d.starts.includes(busy)) busy += 30;
  const bad = new Date(d.date); bad.setMinutes(busy);
  const r = await B.submitBooking({ serviceId: 'cut', wash: false, barberId: 'gyoko', start: bad, name: 'Иван', phone: '0888123456' });
  assert.deepEqual(r, { ok: false, reason: 'taken' });
});

test('icsFor', () => {
  const B = fresh(MON);
  const start = new Date('2026-11-17T10:00:00');
  const ics = B.icsFor({ serviceId: 'combo', barberId: 'aleks', start, wash: false });
  assert.match(ics, /DTSTART:\d{8}T\d{6}Z/);
  const st = ics.match(/DTSTART:(\d{8}T\d{4})/)[1], en = ics.match(/DTEND:(\d{8}T\d{4})/)[1];
  const toMs = (s) => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(9, 11), +s.slice(11, 13));
  assert.equal(toMs(en) - toMs(st), 60 * 60000);
  assert.ok(ics.includes('LOCATION:ул. „Рафаил Попов“ 20\\, Шумен'));
});
