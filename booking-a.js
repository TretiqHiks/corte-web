/* Corté booking, view A: the landing-page section (index-hero-v2.html).

   One question at a time: service -> barber -> day and time -> name and
   phone -> "Запази при …". Single choices advance on their own; answered
   questions fold into lines at the top and can be tapped to change. The
   barber pick plays his black-and-white clip (97 WebP frames on a canvas,
   24 fps x 1.3) and holds the last frame. Spec:
   knowledge-vault/Projects/corte-website/booking-section-design.md */
(function () {
  'use strict';
  var root = document.getElementById('bk-a');
  if (!root || !window.CorteBooking || !window.CorteBookingUI) return;
  var B = window.CorteBooking, U = window.CorteBookingUI, esc = U.esc;

  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FPS = 24 * 2.6, FRAMES = 97, ADVANCE = 250, AFTER_CLIP = 300;
  var HEADS = [
    'Какво ще правим <em>днес?</em>', 'При кого <em>отиваш?</em>', 'Кога ти е <em>удобно?</em>', 'Как да те <em>запиша?</em>'
  ];

  var SERVICES = [], BARBERS = [];
  var slotCache = {};                 /* barberId|dur -> days[] */
  var frames = {};                    /* barberId -> Image[] */
  var pos = {};                       /* barberId -> current frame (float, 0 .. FRAMES-1) */
  var anims = {};                     /* barberId -> { dir, raf, t } while his clip runs (dir +1 fwd, -1 back) */
  var timer = null;                   /* pending auto-advance */
  var T0 = Date.now();                /* fill time, sent with the booking */

  /* ---------- Cloudflare Turnstile (live only) ----------
     Rendered once into #bk-ts, outside the re-rendered root. Managed mode with
     appearance "interaction-only": nobody sees it unless Cloudflare wants a click. */
  var TS_KEY = '0x4AAAAAAG0YFtZvtZH2AAj9', ts = { id: null, token: '', loading: false };
  function tsStart() {
    if (!B.LIVE || ts.loading) return;
    ts.loading = true;
    window.corteTsReady = function () {
      var box = document.getElementById('bk-ts');
      if (!box || !window.turnstile) return;
      ts.id = window.turnstile.render(box, {
        sitekey: TS_KEY, appearance: 'interaction-only', language: 'bg',
        callback: function (t) { ts.token = t; },
        'expired-callback': function () { ts.token = ''; },
        'error-callback': function () { ts.token = ''; }
      });
    };
    var s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=corteTsReady&render=explicit';
    s.async = true; s.defer = true;
    document.head.appendChild(s);
  }
  /* the token, waiting up to 15 s for it */
  function tsToken() {
    if (!B.LIVE) return Promise.resolve('');
    tsStart();
    return new Promise(function (done) {
      var t0 = Date.now();
      (function poll() {
        if (ts.token || Date.now() - t0 > 15000) return done(ts.token);
        setTimeout(poll, 150);
      })();
    });
  }
  function tsUsed() { ts.token = ''; if (ts.id != null && window.turnstile) window.turnstile.reset(ts.id); }
  var st;

  var live = document.createElement('p');
  live.className = 'bk-sr'; live.setAttribute('aria-live', 'polite');
  root.parentNode.insertBefore(live, root.nextSibling);

  function fresh() {
    var mem = B.memory.load();
    return { step: 0, serviceId: null, wash: false, barberId: null, dayIdx: -1, start: -1,
      name: mem ? mem.name : '', phone: mem ? mem.phone : '', phoneTouched: false,
      busy: false, error: null, line: '', done: null, rebook: mem };
  }
  function svc() { return B.service(st.serviceId); }
  function bar(id) { return B.barber(id || st.barberId); }
  function other() { return BARBERS.filter(function (b) { return b.id !== st.barberId; })[0]; }
  function dur() { return svc() ? svc().dur : 30; }
  function slots(id) { return slotCache[(id || st.barberId) + '|' + dur()]; }
  function today() { var t = B._now(); t.setHours(0, 0, 0, 0); return t; }
  function loadSlots(force) {
    var jobs = BARBERS.map(function (b) {
      var k = b.id + '|' + dur();
      if (slotCache[k] && !force) return Promise.resolve();
      return B.getSlots(b.id, today(), U.HORIZON, dur()).then(function (d) { slotCache[k] = d; });
    });
    return Promise.all(jobs);
  }
  function nextStep() { return !st.serviceId ? 0 : !st.barberId ? 1 : st.start < 0 ? 2 : 3; }
  /* drop a time that no longer fits, then keep the chosen day only if it still has room, else first free day */
  function fitDayAndTime() {
    var d = slots();
    if (!d) return;
    if (st.start >= 0 && (!d[st.dayIdx] || d[st.dayIdx].starts.indexOf(st.start) === -1)) st.start = -1;
    if (st.dayIdx < 0 || !d[st.dayIdx] || !d[st.dayIdx].starts.length) st.dayIdx = Math.max(0, B.firstFreeDay(d));
  }

  /* ---------- frames ---------- */
  function loadFrames(id) {
    if (frames[id]) return frames[id];
    var a = [];
    for (var i = 1; i <= FRAMES; i++) {
      var im = new Image(); im.decoding = 'async';
      im.src = 'https://corte-studio.b-cdn.net/assets/barber-clips/' + id + '/f_' + ('00' + i).slice(-3) + '.webp';
      a.push(im);
    }
    return (frames[id] = a);
  }
  function canvasFor(id) { return root.querySelector('.bk-bar[data-barber="' + id + '"] canvas'); }
  function draw(cv, im) {
    if (!cv || !im) return;
    if (im.complete && im.naturalWidth) cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
    else im.addEventListener('load', function () { if (cv.isConnected) cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); }, { once: true });
  }
  /* Each barber's clip has its own playhead. Picking a barber runs his clip
     forward from wherever it is; the barber you left runs backward from
     wherever he is. Picking someone mid-rewind carries on from that frame. */
  function frameOf(id) { return Math.round(pos[id] || 0); }
  function cancelAnim(id) { var c = anims[id]; if (c) { cancelAnimationFrame(c.raf); clearTimeout(c.t); delete anims[id]; } }
  /* stop every clip, jumping each to where it was heading (no callbacks) */
  function stopClip() {
    Object.keys(anims).forEach(function (id) { pos[id] = anims[id].dir > 0 ? FRAMES - 1 : 0; cancelAnim(id); });
  }
  function runClip(id, dir, done) {
    cancelAnim(id);
    var end = dir > 0 ? FRAMES - 1 : 0, a = loadFrames(id);
    if (pos[id] == null) pos[id] = 0;
    if (REDUCED) {
      pos[id] = end; draw(canvasFor(id), a[end]);
      if (done) anims[id] = { dir: dir, raf: 0, t: setTimeout(function () { delete anims[id]; done(); }, 400) };
      return;
    }
    var c = anims[id] = { dir: dir, raf: 0, t: 0 }, last = performance.now();
    (function tick(now) {
      if (anims[id] !== c) return;
      pos[id] = Math.min(FRAMES - 1, Math.max(0, pos[id] + dir * (now - last) / 1000 * FPS));
      last = now;
      draw(canvasFor(id), a[frameOf(id)]);
      if (pos[id] !== end) { c.raf = requestAnimationFrame(tick); return; }
      delete anims[id];
      if (done) done();
    })(last);
  }

  /* ---------- render ---------- */
  function doneLines() {
    var h = '', s = svc();
    if (st.step === 3) return '';   /* the bill on the last step shows all of it */
    if (st.step > 0 && s) h += '<button type="button" class="bk-dl" data-edit="0"><span class="bk-dl__k">Услуга</span><span class="bk-dl__v">' +
      esc(s.name) + (st.wash ? ' + измиване' : '') + ' · ' + s.price + ' €</span><span class="bk-dl__e">Смени</span></button>';
    if ((st.step > 1 || st.step === 0) && st.barberId) h += '<button type="button" class="bk-dl" data-edit="1"><span class="bk-dl__k">Барбер</span><img src="' + esc(bar().img) + '" alt=""><span class="bk-dl__v">' +
      esc(bar().name) + '</span><span class="bk-dl__e">Смени</span></button>';
    if (st.step > 2 && st.start >= 0) h += '<button type="button" class="bk-dl" data-edit="2"><span class="bk-dl__k">Кога</span><span class="bk-dl__v">' +
      U.dayShort(slots()[st.dayIdx].date) + ', ' + U.hm(st.start) + '</span><span class="bk-dl__e">Смени</span></button>';
    return h ? '<div class="bk-done">' + h + '</div>' : '';
  }

  function stepHTML() {
    var h = '';
    if (st.step === 0) {
      if (st.rebook && !st.serviceId) {
        var rs = B.service(st.rebook.serviceId), rb = B.barber(st.rebook.barberId);
        h += U.rebookCard(st.rebook, rb, rs) + '<p class="bk-or">Или избери друго</p>';
      }
      h += '<div class="bk-svc">' + SERVICES.map(function (s) {
        return '<button type="button" class="bk-svc__row" data-service="' + s.id + '" aria-pressed="' + (st.serviceId === s.id) + '"><span class="bk-svc__n">' +
          esc(s.name) + (s.note ? '<small>' + esc(s.note) + '</small>' : '') + '</span><span class="bk-svc__d">' +
          (s.dur < 60 ? s.dur + ' мин' : '1 ч') + '</span><span class="bk-svc__p">' + s.price + ' €</span></button>';
      }).join('') + '</div><button type="button" class="bk-wash" data-wash aria-pressed="' + st.wash + '"><i aria-hidden="true">' +
        (st.wash ? '✓' : '') + '</i> Добави измиване, по желание</button>';
    } else if (st.step === 1) {
      h += '<div class="bk-bars">' + BARBERS.map(function (b) {
        var on = st.barberId === b.id;
        return '<button type="button" class="bk-bar' + (st.barberId && !on ? ' is-off' : '') + '" data-barber="' + b.id + '" aria-pressed="' + on + '">' +
          '<span class="bk-bar__f"><canvas width="560" height="752" aria-hidden="true"></canvas></span><span class="bk-bar__n">' + esc(b.name) +
          '</span><span class="bk-bar__s">Първи свободен час<b>' + (slots(b.id) ? U.firstFreeText(slots(b.id)) : '<i class="bk-wait">…</i>') + '</b></span></button>';
      }).join('') + '</div><p class="bk-say">' + (st.barberId ? '„' + esc(bar().hello) + '“' : '') + '</p>';
    } else if (st.step === 2) {
      var d = slots(), day = d[st.dayIdx], od = slots(other().id);
      if (st.line) h += '<p class="bk-line">' + esc(st.line) + '</p>';
      h += U.daysRow(d, st.dayIdx) + U.timeChips(day.starts, st.start, day.closed) + U.nudge(day.starts, od[st.dayIdx].starts, other(), day.date);
    } else {
      var s3 = { name: st.name, phone: st.phone, phoneTouched: st.phoneTouched, busy: st.busy, error: st.error, day: slots()[st.dayIdx].date, start: st.start, wash: st.wash };
      h += U.bill(s3, svc(), bar()) + U.form(s3, svc(), bar(), U.formReady(st));
    }
    return h;
  }

  function render(animate, focus) {
    if (st.done) {
      root.innerHTML = U.card(st.done, bar(st.done.barberId), B.service(st.done.serviceId));
      var say = root.querySelector('.bk-card__say');
      if (say) say.focus({ preventScroll: true });
      live.textContent = 'Записан си. ' + say.textContent;
      return;
    }
    root.innerHTML = '<div class="bk-prog" aria-hidden="true">' + [0, 1, 2, 3].map(function (i) { return '<i class="' + (i <= st.step ? 'on' : '') + '"></i>'; }).join('') + '</div>' +
      doneLines() + '<div class="' + (animate && !REDUCED ? 'bk-in' : '') + (st.step === 3 ? ' bk-final' : '') + '">' +
      '<h3 class="bk-h" tabindex="-1">' + HEADS[st.step] + '</h3>' + stepHTML() + '</div>';
    if (st.step === 1) {
      BARBERS.forEach(function (b) {
        var a = loadFrames(b.id);
        if (anims[b.id]) return;                       /* a running clip draws itself */
        draw(canvasFor(b.id), a[frameOf(b.id)]);
      });
    }
    if (focus) {
      var hd = root.querySelector('.bk-h');
      hd.focus({ preventScroll: true });
      live.textContent = 'Стъпка ' + (st.step + 1) + ' от 4. ' + hd.textContent;
      var top = root.getBoundingClientRect().top;
      if (top < 0) window.scrollBy(0, top - 90);
    }
  }
  function go(step) { clearTimeout(timer); st.step = step; if (step >= 2) tsStart(); render(true, true); }
  function later(fn, ms) { clearTimeout(timer); timer = setTimeout(fn, ms); }

  /* ---------- actions ---------- */
  function chooseService(id) {
    st.serviceId = id;
    render(false);
    BARBERS.forEach(function (b) { loadFrames(b.id); });
    var ready = loadSlots().then(function () {
      fitDayAndTime();
      if (st.step === 1 && st.serviceId === id) render(false);
    });
    /* barber step can show at once (its times fill in when they arrive); the calendar and bill need the times first */
    if (nextStep() <= 1) later(function () { go(nextStep()); }, ADVANCE);
    else ready.then(function () { if (st.serviceId === id) later(function () { go(nextStep()); }, ADVANCE); });
  }
  function chooseBarber(id, withClip) {
    var changed = st.barberId !== id, prev = st.barberId;
    st.barberId = id; st.line = '';
    if (changed) { st.start = -1; }
    fitDayAndTime();
    if (st.step !== 1) go(1);
    else render(false);
    if (!withClip) {
      stopClip(); pos[id] = FRAMES - 1; if (prev && changed) pos[prev] = 0;
      render(false); later(function () { loadSlots().then(function () { fitDayAndTime(); go(nextStep()); }); }, ADVANCE); return;
    }
    clearTimeout(timer);
    if (prev && changed) runClip(prev, -1);             /* the one you left rewinds from where he is */
    runClip(id, 1, function () { later(function () { loadSlots().then(function () { if (st.barberId !== id) return; fitDayAndTime(); go(nextStep()); }); }, AFTER_CLIP); });
  }
  function submit() {
    if (st.busy || !U.formReady(st) || st.start < 0) return;
    st.busy = true; st.error = null; render(false);
    var day = slots()[st.dayIdx].date, start = new Date(day); start.setMinutes(st.start);
    var hp = (document.getElementById('bk-hp') || {}).value || '';
    tsToken().then(function (token) {
      return B.submitBooking({ serviceId: st.serviceId, wash: st.wash, barberId: st.barberId, start: start, name: st.name.trim(), phone: st.phone.trim(),
        ts: token, hp: hp, elapsed: Date.now() - T0 });
    })
      .then(function (r) {
        tsUsed();
        st.busy = false;
        if (r.ok) {
          B.memory.save({ serviceId: st.serviceId, wash: st.wash, barberId: st.barberId, name: st.name.trim(), phone: st.phone.trim() });
          st.done = r.booking; slotCache = {}; render(true); return;
        }
        if (r.reason === 'taken') {
          var lost = U.hm(st.start);
          slotCache = {};
          loadSlots(true).then(function () {
            st.start = -1; fitDayAndTime();
            st.line = 'Някой току-що взе ' + lost + '. Ето какво ми остава.';
            go(2);
          });
          return;
        }
        st.error = 'failed'; render(false);
      });
  }
  function reset() { stopClip(); pos = {}; clearTimeout(timer); st = fresh(); render(true, false); }

  root.addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (!t || !root.contains(t)) return;
    var a = t.dataset;
    if ('again' in a) return reset();
    if ('ics' in a) return U.downloadIcs(st.done);
    if ('edit' in a) { stopClip(); return go(+a.edit); }
    if ('forget' in a) { B.memory.clear(); st.rebook = null; st.name = ''; st.phone = ''; return render(false); }
    if ('rebookYes' in a) {
      st.serviceId = st.rebook.serviceId; st.wash = st.rebook.wash; st.barberId = st.rebook.barberId; stopClip(); pos[st.barberId] = FRAMES - 1;
      return loadSlots().then(function () { fitDayAndTime(); go(nextStep()); });
    }
    if ('wash' in a) { st.wash = !st.wash; return render(false); }
    if (a.service) return chooseService(a.service);
    if (a.barber) {
      if (anims[a.barber] && anims[a.barber].dir > 0) return;   /* his clip is already playing forward */
      return chooseBarber(a.barber, true);
    }
    if (a.switch) { st.step = 1; return chooseBarber(a.switch, true); }
    if (a.day) { clearTimeout(timer); st.dayIdx = +a.day; st.start = -1; st.line = ''; return render(false); }
    if (a.time) { st.start = +a.time; st.line = ''; render(false); return later(function () { if (st.step === 2 && st.start >= 0) go(3); }, ADVANCE); }
    if (t.id === 'bk-go') return submit();
  });
  root.addEventListener('input', function (e) {
    if (e.target.id === 'bk-name') st.name = e.target.value;
    else if (e.target.id === 'bk-phone') { st.phone = e.target.value; if (st.phoneTouched) hint(); }
    else return;
    var g = document.getElementById('bk-go');
    if (g && !st.busy) g.disabled = !U.formReady(st);
  });
  root.addEventListener('focusout', function (e) {
    if (e.target.id === 'bk-phone' && st.phone) { st.phoneTouched = true; hint(); }
  });
  function hint() {
    var bad = st.phone && !B.validPhone(st.phone), inp = document.getElementById('bk-phone'), h = document.getElementById('bk-hint');
    if (!inp || !h) return;
    h.textContent = bad ? 'Провери номера.' : '';
    if (bad) { inp.setAttribute('aria-invalid', 'true'); inp.setAttribute('aria-describedby', 'bk-hint'); } else inp.removeAttribute('aria-invalid');
  }

  /* team-card "Запази час": that barber chosen, his last frame, no clip */
  document.addEventListener('click', function (e) {
    var l = e.target.closest('[data-book-barber]');
    if (!l || !st || st.done) return;
    var id = l.getAttribute('data-book-barber');
    stopClip(); pos = {}; st.barberId = id; st.start = -1; pos[id] = FRAMES - 1; loadFrames(id);
    if (st.rebook && st.rebook.barberId !== id) st.rebook = null;
    if (st.serviceId) loadSlots().then(function () { fitDayAndTime(); go(nextStep()); });
    else go(0);
  });

  Promise.all([B.getServices(), B.getBarbers()]).then(function (r) {
    SERVICES = r[0]; BARBERS = r[1];
    st = fresh();
    render(false, false);
    /* warm the clips shortly before the section scrolls into view */
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (en) {
        if (!en[0].isIntersecting) return;
        io.disconnect();
        BARBERS.forEach(function (b) { loadFrames(b.id); });
        /* and the free times for a haircut, the usual pick, so the barber step is instant */
        BARBERS.forEach(function (b) {
          var k = b.id + '|30';
          if (!slotCache[k]) B.getSlots(b.id, today(), U.HORIZON, 30).then(function (d) { if (!slotCache[k]) slotCache[k] = d; });
        });
      }, { rootMargin: '800px 0px' });
      io.observe(root);
    }
  });
})();
