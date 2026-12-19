/* Corté booking data layer (test pages only).

   The ONLY place the booking UI gets data from. Today it runs on sample
   data with simulated availability; the real backend replaces this file
   and nothing else. Every data call is async so a network backend drops in
   without touching the views.

   Interface:
     getServices()                               -> Promise<[{id,name,dur,price,note}]>
     getBarbers()                                -> Promise<[{id,name,short,hello,img}]>
     getSlots(barberId, fromDate, days, durMin, fresh)
                                                 -> Promise<[{date, closed, starts:[min]}]>
                                                    rejects when the times could not be loaded (live mode);
                                                    fresh = true skips the edge cache
     submitBooking({serviceId,wash,barberId,start,name,phone})
                                                 -> Promise<{ok:true,booking}|{ok:false,reason:'taken'|'failed'}>
   Sync helpers: normPhone, validPhone, firstFreeDay, memory.{load,save,clear}, icsFor.

   LIVE mode (hosted over http(s), not localhost, no ?demo): getSlots and
   submitBooking go to the Altegio proxy (/api/slots, /api/book on Vercel;
   see api/_altegio.js). Elsewhere (file://, localhost, node tests, ?demo)
   they run on sample data with simulated availability.
   Demo flag: ?fail=taken | ?fail=failed makes the next submit fail once (demo mode). */
(function (root) {
  'use strict';

  var SERVICES = [
    { id: 'cut', name: 'Подстрижка', dur: 30, price: 12 },
    { id: 'beard', name: 'Брада', dur: 15, price: 5 },
    { id: 'combo', name: 'Комбо', dur: 60, price: 15, note: 'подстрижка + брада' }
  ];
  var BARBERS = [
    { id: 'gyoko', name: 'Гьокай', short: 'Гьоко', hello: 'Знаех си. Да те оправим.', img: 'https://corte-studio.b-cdn.net/assets/barber-clips/gyoko/f_097.webp' },
    { id: 'aleks', name: 'Александър', short: 'Алекс', hello: 'Добре дошъл. Сядай, аз ще се погрижа.', img: 'https://corte-studio.b-cdn.net/assets/barber-clips/aleks/f_097.webp' }
  ];
  var ADDRESS = 'ул. „Рафаил Попов“ 20, Шумен';
  var OPEN = 540;                                   /* 09:00, demo data mirrors Altegio: Tue-Sat 09-18 */
  function closeAt(wd) { return wd === 0 || wd === 1 ? 0 : 1080; } /* Sun + Mon closed, else 18:00 */
  var BUSY = { gyoko: 0.45, aleks: 0.53 }, BUSY_TODAY = 0.7;
  var MEM_KEY = 'corte.booking.last';

  var api = { _now: function () { return new Date(); }, _delay: 500 };
  var booked = {};                                  /* "barber|iso|min" -> true, bookings made this session */
  var failNext = null, LIVE = false, API_BASE = '';
  var PROXY_HOST = 'https://corte-web.vercel.app';
  try {
    var m = root.location && /[?&]fail=(taken|failed)/.exec(root.location.search);
    if (m) failNext = m[1];
    var loc = root.location;
    if (loc && /^https?:$/.test(loc.protocol) && !/^(localhost|127\.0\.0\.1)$/.test(loc.hostname) &&
        !/[?&]demo\b/.test(loc.search) && !failNext) {
      LIVE = true;
      API_BASE = /\.vercel\.app$/.test(loc.hostname) ? '' : PROXY_HOST;
    }
  } catch (e) { /* not in a browser */ }

  function later(v) { return new Promise(function (res) { setTimeout(function () { res(v); }, 0); }); }
  function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function midnight(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  /* stable pseudo-random in [0,1) from a string */
  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return ((h >>> 0) % 10000) / 10000;
  }
  function isBusy(barberId, date, min, isToday) {
    if (booked[barberId + '|' + iso(date) + '|' + min]) return true;
    return hash(barberId + '|' + iso(date) + '|' + min) < (isToday ? BUSY_TODAY : BUSY[barberId]);
  }
  function startsFor(barberId, date, durMin) {
    var wd = date.getDay(), close = closeAt(wd), out = [];
    if (!close) return out;
    var now = api._now(), today = iso(now) === iso(date), nowMin = now.getHours() * 60 + now.getMinutes();
    var need = Math.max(1, Math.ceil(durMin / 30));  /* half-hours the service occupies */
    for (var m = OPEN; m + need * 30 <= close; m += 30) {
      if (today && m <= nowMin) continue;
      var free = true;
      for (var k = 0; k < need; k++) if (isBusy(barberId, date, m + k * 30, today)) { free = false; break; }
      if (free) out.push(m);
    }
    return out;
  }
  function service(id) { return SERVICES.filter(function (s) { return s.id === id; })[0]; }
  function barber(id) { return BARBERS.filter(function (b) { return b.id === id; })[0]; }

  api.getServices = function () { return later(SERVICES.map(function (s) { return Object.assign({}, s); })); };
  api.getBarbers = function () { return later(BARBERS.map(function (b) { return Object.assign({}, b); })); };
  var DUR_SERVICE = { 30: 'cut', 15: 'beard', 60: 'combo' };
  function fromIso(x) { var p = x.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }

  /* Upstream down: reject. No fake empty days, so the UI never says "пълно" about times it could not load;
     it shows the error state with the phone number and a retry instead. */
  function liveSlots(barberId, fromDate, days, durMin, fresh) {
    var d0 = midnight(fromDate);
    var url = API_BASE + '/api/slots?barber=' + encodeURIComponent(barberId) + '&service=' + (DUR_SERVICE[durMin] || 'cut') +
      '&from=' + iso(d0) + '&days=' + days + (fresh ? '&fresh=' + Date.now() : '');
    return fetch(url, fresh ? { cache: 'no-store' } : undefined)
      .then(function (r) { if (!r.ok) throw new Error('slots ' + r.status); return r.json(); })
      .then(function (j) {
        if (!j || !Array.isArray(j.days)) throw new Error('slots: bad body');
        return j.days.map(function (d) { return { date: fromIso(d.date), closed: !!d.closed, starts: d.starts || [] }; });
      });
  }
  function liveSubmit(req) {
    var s = service(req.serviceId), b = barber(req.barberId);
    if (!s || !b || !(req.start instanceof Date)) return later({ ok: false, reason: 'failed' });
    var body = { serviceId: s.id, wash: !!req.wash, barberId: b.id, date: iso(req.start),
      minute: req.start.getHours() * 60 + req.start.getMinutes(), name: req.name, phone: req.phone,
      ts: req.ts || '', hp: req.hp || '', elapsed: req.elapsed || 0 };
    return fetch(API_BASE + '/api/book', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && j.ok) return { ok: true, booking: { serviceId: s.id, wash: !!req.wash, barberId: b.id, start: new Date(req.start), name: req.name, phone: req.phone } };
        return { ok: false, reason: j && j.reason === 'taken' ? 'taken' : 'failed' };
      })
      .catch(function () { return { ok: false, reason: 'failed' }; });
  }

  api.getSlots = function (barberId, fromDate, days, durMin, fresh) {
    if (LIVE) return liveSlots(barberId, fromDate, days, durMin, fresh);
    var out = [], d0 = midnight(fromDate);
    for (var i = 0; i < days; i++) {
      var d = new Date(d0); d.setDate(d0.getDate() + i);
      out.push({ date: d, closed: !closeAt(d.getDay()), starts: startsFor(barberId, d, durMin) });
    }
    return later(out);
  };
  api.submitBooking = function (req) {
    if (LIVE) return liveSubmit(req);
    return new Promise(function (res) {
      setTimeout(function () {
        if (failNext) { var r = failNext; failNext = null; return res({ ok: false, reason: r }); }
        var s = service(req.serviceId), b = barber(req.barberId);
        if (!s || !b || !(req.start instanceof Date)) return res({ ok: false, reason: 'failed' });
        var day = midnight(req.start), min = req.start.getHours() * 60 + req.start.getMinutes();
        if (startsFor(b.id, day, s.dur).indexOf(min) === -1) return res({ ok: false, reason: 'taken' });
        for (var k = 0; k < Math.max(1, Math.ceil(s.dur / 30)); k++) booked[b.id + '|' + iso(day) + '|' + (min + k * 30)] = true;
        res({ ok: true, booking: { serviceId: s.id, wash: !!req.wash, barberId: b.id, start: new Date(req.start), name: req.name, phone: req.phone } });
      }, api._delay);
    });
  };

  api.firstFreeDay = function (days) {
    for (var i = 0; i < days.length; i++) if (days[i].starts && days[i].starts.length) return i;
    return -1;
  };
  /* strip spaces, dashes, brackets; a leading international "00" becomes "+" (00359 888 ... from saved contacts) */
  api.normPhone = function (p) {
    var s = String(p || '').replace(/[\s\-().]/g, '');
    return /^00[1-9]/.test(s) ? '+' + s.slice(2) : s;
  };
  api.validPhone = function (p) {
    var s = api.normPhone(p);
    return /^08[789]\d{7}$/.test(s) || /^\+3598[789]\d{7}$/.test(s) || (/^\+\d{8,15}$/.test(s) && s.indexOf('+359') !== 0);
  };

  /* last booking on this device, for the rebook card */
  api.memory = {
    load: function () {
      try {
        var v = JSON.parse(root.localStorage.getItem(MEM_KEY));
        if (!v || !service(v.serviceId) || !barber(v.barberId)) return null;
        return { serviceId: v.serviceId, wash: !!v.wash, barberId: v.barberId, name: String(v.name || ''), phone: String(v.phone || '') };
      } catch (e) { return null; }
    },
    save: function (v) {
      try { root.localStorage.setItem(MEM_KEY, JSON.stringify({ serviceId: v.serviceId, wash: !!v.wash, barberId: v.barberId, name: v.name, phone: v.phone })); } catch (e) { /* private mode */ }
    },
    clear: function () { try { root.localStorage.removeItem(MEM_KEY); } catch (e) { /* ignore */ } }
  };

  api.icsFor = function (bk) {
    var s = service(bk.serviceId), b = barber(bk.barberId);
    var pad = function (n) { return ('0' + n).slice(-2); };
    var stamp = function (d) { return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + '00Z'; };
    var esc = function (t) { return String(t).replace(/([,;\\])/g, '\\$1'); };
    var end = new Date(bk.start.getTime() + s.dur * 60000);
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Corte Studio//BG', 'BEGIN:VEVENT',
      'UID:' + bk.start.getTime() + '-' + b.id + '@corte',
      'DTSTAMP:' + stamp(new Date()),
      'DTSTART:' + stamp(bk.start), 'DTEND:' + stamp(end),
      'SUMMARY:' + esc(s.name + (bk.wash ? ' + измиване' : '') + ' при ' + b.short + ' · Corté'),
      'LOCATION:' + esc(ADDRESS), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  };
  api.ADDRESS = ADDRESS;
  api.LIVE = LIVE;
  api.service = service;
  api.barber = barber;

  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CorteBooking = api;
})(typeof window !== 'undefined' ? window : globalThis);
