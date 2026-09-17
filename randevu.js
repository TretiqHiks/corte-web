/* ==========================================================================
   CORTÉ STUDIO / BOOKING FUNNEL CONTROLLER
   Drives randevu.html and the three per-barber routes. Loaded after
   script.js and interior.js; adds no scroll listeners and no rAF loop.

   WHY THIS FILE EXISTS AT ALL, given the landing wizard is already ported:

   1. script.js's wizard is hard-wired to six steps with Barber at index 1.
      The per-barber routes are five steps with the barber pre-bound and no
      way to change it, which that controller cannot express.
   2. The funnel needs its own role strings anyway, because step 1 is
      pre-bound on the per-barber routes. script.js's BARBERS array once
      carried the source's misspelling, "Professionel", six times; that was
      corrected at source in the consolidation pass, so the two arrays now
      agree. Nothing here writes back to script.js.

   script.js's booking block is disarmed on these pages simply by not
   shipping an element with id="book-stage": the whole block is guarded by
   `if (stage)`. Every id below is namespaced bp- so the two can never meet.

   State machine, class names, swap timing and summary rendering are a port
   of the landing controller, not a rewrite.
   ========================================================================== */
(function () {
  'use strict';

  var root = document.getElementById('bookpage');
  var stage = document.getElementById('bp-stage');
  if (!root || !stage) return;

  /* ------------------------------------------------------------------
     DATA. Prices and copy from the service table; names are the invented
     set already fixed by the landing rail, at matched character counts.
     Role strings match script.js's corrected BARBERS array. See the
     header note.
     ------------------------------------------------------------------ */
  /* Prices are in lev. The figures the Latin build carried belonged to a
     price list in another currency and do not transfer: the numbers below
     are set for this market, not converted. Priced-on-request stays null. */
  var SERVICES = [
    { n: 'Коса, брада и измиване', p: 70, d: 'Подстрижка, оформяне на брада и измиване, пълна грижа в едно посещение.' },
    { n: 'Подстрижка', p: 55, d: 'Персонална подстрижка и стилизиране, скроени по лицето ти.' },
    { n: 'Оформяне на брада', p: 30, d: 'Оформяне на брадата с чист, остър финиш с бръснач.' },
    { n: 'Черно боядисване', p: 45, d: 'Естествено изглеждащо черно за коса или брада.' },
    { n: 'Боядисване, начална цена', p: null, d: 'Професионално боядисване; цената зависи от цвета и дължината.' },
    { n: 'Маска за лице', p: 20, d: 'Почистваща и възстановяваща маска за кожата.' },
    { n: 'Терапия за лице', p: 70, d: 'Пълна процедура с почистване, ексфолиация и хидратация.' },
    { n: 'Кола маска за лице', p: 25, d: 'Бърза и гладка епилация в областта на лицето.' },
    { n: 'Плитки', p: null, d: 'Плитки по поръчка, съобразени със стила ти.' }
  ];

  var BARBERS = [
    { n: 'Свободен барбер', d: 'Ще те поеме първият свободен майстор в този час.', img: null },
    { n: 'К.Ведрилов', d: 'Основател и професионален барбер', img: 'assets/team-01.jpeg' },
    { n: 'Я.Боев', d: 'Професионален барбер', img: 'assets/team-02.jpeg' },
    { n: 'Р.Мирев', d: 'Професионален барбер', img: 'assets/team-03.jpg' },
    { n: 'Г.Живов', d: 'Професионален барбер', img: 'assets/team-04.jpeg' },
    { n: 'В.Палчев', d: 'Професионален барбер', img: 'assets/team-05.jpeg' },
    { n: 'Т.Керев', d: 'Професионален барбер', img: 'assets/team-06.jpeg' }
  ];

  var SLOTS = ['11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'];
  var DAY_SHORT = ['нед', 'пон', 'вто', 'сря', 'чет', 'пет', 'съб'];
  var DAY_LONG = ['неделя', 'понеделник', 'вторник', 'сряда', 'четвъртък', 'петък', 'събота'];
  var MON_SHORT = ['яну', 'фев', 'мар', 'апр', 'май', 'юни', 'юли', 'авг', 'сеп', 'окт', 'ное', 'дек'];
  var MON_LONG = ['януари', 'февруари', 'март', 'април', 'май', 'юни', 'юли',
    'август', 'септември', 'октомври', 'ноември', 'декември'];

  /* ------------------------------------------------------------------
     ROUTE CONFIG. data-barber holds the pre-bound barber's display name
     on the six /randevu/{slug} routes and is absent on /randevu.
     ------------------------------------------------------------------ */
  var lockedName = root.getAttribute('data-barber') || '';
  var lockedIndex = -1;
  if (lockedName) {
    for (var q = 0; q < BARBERS.length; q++) {
      if (BARBERS[q].n === lockedName) { lockedIndex = q; break; }
    }
  }
  var locked = lockedIndex > -1;

  /* Steps as keys, so the five-step and six-step routes share one machine
     and the step bar divides itself. Never hard-code a segment width. */
  var STEPS = locked
    ? ['service', 'date', 'time', 'details', 'summary']
    : ['service', 'barber', 'date', 'time', 'details', 'summary'];
  var LAST = STEPS.length - 1;

  /* The route slug is the document's own filename. It used to be folded out
     of the barber's display name through a Latin character map; that map went
     with the Latin names, and the shipped filenames are fixed by the site's
     link graph and do not translate, so folding a slug out of a Cyrillic
     display name would only invent a value that matches nothing. */
  var docFile = (location.pathname.split('/').pop() || '').replace(/\.html?$/i, '');
  root.setAttribute('data-slug', docFile || (locked ? 'randevu-barber' : 'randevu'));

  /* ------------------------------------------------------------------
     HELPERS
     ------------------------------------------------------------------ */
  var esc = function (t) {
    return String(t).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  };
  /* Lev. The thousands separator is written by hand so the format does not
     drift with the visitor's locale: bg-BG groups with a space, and the
     symbol trails the figure. */
  var money = function (v) {
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0') + ' лв.';
  };
  function fmtLong(d) {
    return d.getDate() + ' ' + MON_LONG[d.getMonth()] + ' ' + d.getFullYear() + ', ' + DAY_LONG[d.getDay()];
  }
  function endOf(t) {
    return ('0' + (parseInt(t.slice(0, 2), 10) + 1)).slice(-2) + ':00';
  }

  /* Fourteen days, today plus thirteen. Sundays are closed. Availability is
     deterministic so the page renders identically on every load. */
  var days = [];
  (function () {
    var d = new Date(); d.setHours(0, 0, 0, 0);
    for (var i = 0; i < 14; i++) {
      var x = new Date(d.getTime() + i * 86400000);
      days.push({ date: x, closed: x.getDay() === 0, i: i });
    }
  })();
  function isFull(dayIdx, slotIdx) { return ((dayIdx + 2) * (slotIdx + 3)) % 6 === 0; }
  function openCount(dayIdx) {
    var n = 0;
    for (var s = 0; s < SLOTS.length; s++) if (!isFull(dayIdx, s)) n++;
    return n;
  }

  /* ------------------------------------------------------------------
     STATE
     ------------------------------------------------------------------ */
  var S = {
    step: 0, services: [], barber: locked ? lockedIndex : -1,
    date: null, time: null, name: '', phone: '', note: '',
    consent: false, otp: false, done: false
  };

  var stepEls = document.querySelectorAll('#bp-steps .book__step');
  var nextBtn = document.getElementById('bp-next');
  var nextLabel = document.getElementById('bp-next-label');
  var backBtn = document.getElementById('bp-back');
  var sumBox = document.getElementById('bp-sum');
  var mobSum = document.getElementById('bp-mobsum');
  var mobSumBox = document.getElementById('bp-mobsum-body');
  var mobSumVal = document.getElementById('bp-mobsum-val');

  /* ------------------------------------------------------------------
     SUMMARY
     ------------------------------------------------------------------ */
  function total() {
    var t = 0, wa = false;
    S.services.forEach(function (i) { if (SERVICES[i].p == null) wa = true; else t += SERVICES[i].p; });
    return { t: t, wa: wa };
  }

  function summaryRows() {
    var rows = [];
    if (S.services.length) rows.push(['Услуга', S.services.map(function (i) { return SERVICES[i].n; }).join(', ')]);
    if (S.barber > -1) rows.push(['Барбер', BARBERS[S.barber].n]);
    if (S.date) rows.push(['Дата', fmtLong(S.date)]);
    if (S.time) rows.push(['Час', S.time + ' – ' + endOf(S.time)]);
    if (S.name) rows.push(['Име и фамилия', S.name]);
    if (S.phone) rows.push(['Телефон', '+00 ' + S.phone]);
    if (S.note) rows.push(['Бележка', S.note]);
    return rows;
  }

  function renderSummary() {
    var rows = summaryRows();
    var h = '';
    if (!rows.length) {
      h = '<p class="book__empty">Още няма избор.</p>';
      mobSumVal.textContent = 'Още няма избор';
    } else {
      rows.forEach(function (r) {
        h += '<div class="book__sumrow"><span class="book__sumk">' + esc(r[0]) +
          '</span><span class="book__sumv">' + esc(r[1]) + '</span></div>';
      });
      var tt = total();
      if (S.services.length) {
        h += '<div class="book__sumrow book__sumtotal"><span class="book__sumk">Общо</span><span class="book__sumv">' +
          (tt.t ? money(tt.t) : '') + (tt.wa ? (tt.t ? ' + ' : '') + 'по WhatsApp' : '') + '</span></div>';
      }
      /* one row is the pre-bound barber, so the collapsed bar names them */
      mobSumVal.textContent = rows.length === 1 ? rows[0][1] : rows.length + ' избрани';
    }
    sumBox.innerHTML = h;
    mobSumBox.innerHTML = h;
  }

  /* ------------------------------------------------------------------
     GATING
     ------------------------------------------------------------------ */
  function canAdvance() {
    if (S.done) return true;
    switch (STEPS[S.step]) {
      case 'service': return S.services.length > 0;
      case 'barber': return S.barber > -1;
      case 'date': return !!S.date;
      case 'time': return !!S.time;
      case 'details': return !!(S.name && S.phone && S.consent && S.otp);
      case 'summary': return true;
    }
    return false;
  }

  function paintChrome() {
    for (var i = 0; i < stepEls.length; i++) {
      stepEls[i].classList.toggle('is-done', i < S.step);
      stepEls[i].classList.toggle('is-now', i === S.step);
    }
    nextBtn.disabled = !canAdvance();
    nextLabel.textContent = STEPS[S.step] === 'summary' ? 'Потвърди часа' : 'Напред';
    nextBtn.style.display = S.done ? 'none' : '';
    backBtn.classList.toggle('is-on', S.step > 0 && !S.done);
    renderSummary();
  }

  /* ------------------------------------------------------------------
     STEP RENDERERS
     ------------------------------------------------------------------ */
  function viewService() {
    var h = '<h2 class="book__h">Избери услуга</h2>' +
      '<p class="book__hint">Можеш да избереш повече от една услуга.</p><div class="book__opts">';
    SERVICES.forEach(function (s, i) {
      var sel = S.services.indexOf(i) > -1;
      h += '<button type="button" class="book__opt' + (sel ? ' is-sel' : '') + '" data-act="svc" data-i="' + i + '">' +
        '<span class="book__optrow"><span class="book__optname">' + esc(s.n) + '</span>' +
        (s.p == null
          /* the WhatsApp badge keeps the platform green and its position,
             and carries no number: nothing here dials anyone */
          ? '<span class="book__optwa"><svg class="ico ico--14"><use href="#i-message-circle"/></svg> по WhatsApp</span>'
          : '<span class="book__optprice">' + money(s.p) + '</span>') +
        '</span><span class="book__optdesc">' + esc(s.d) + '</span>' +
        '<span class="book__check"><svg class="ico ico--12"><use href="#i-check"/></svg></span></button>';
    });
    return h + '</div>';
  }

  function viewBarber() {
    var h = '<h2 class="book__h">Избери барбер</h2><div class="book__opts">';
    BARBERS.forEach(function (b, i) {
      h += '<button type="button" class="book__opt' + (S.barber === i ? ' is-sel' : '') + '" data-act="barber" data-i="' + i + '">' +
        '<span class="book__optwho">' +
        (b.img ? '<span class="book__av"><img src="' + b.img + '" width="56" height="56" alt=""></span>' : '') +
        '<span><span class="book__optname">' + esc(b.n) + '</span>' +
        '<span class="book__optdesc" style="padding-right:0">' + esc(b.d) + '</span></span></span>' +
        '<span class="book__check"><svg class="ico ico--12"><use href="#i-check"/></svg></span></button>';
    });
    return h + '</div>';
  }

  function viewDate() {
    var h = '<h2 class="book__h">Избери дата</h2>' +
      '<div class="book__days book__days--strip" data-lenis-prevent-horizontal="true">';
    days.forEach(function (d, i) {
      var sel = S.date && S.date.getTime() === d.date.getTime();
      var open = !d.closed && openCount(i) > 0;
      h += '<button type="button" class="book__day' + (sel ? ' is-sel' : '') + '"' +
        (d.closed ? ' disabled' : '') + ' data-act="day" data-i="' + i + '">' +
        '<span class="book__dayname">' + DAY_SHORT[d.date.getDay()] + '</span>' +
        '<span class="book__daynum">' + d.date.getDate() + '</span>' +
        '<span class="book__daymon">' + MON_SHORT[d.date.getMonth()] + '</span>' +
        (open ? '<span class="book__daydot" aria-hidden="true"></span>' : '') +
        '</button>';
    });
    return h + '</div>';
  }

  function viewTime() {
    var h = '<h2 class="book__h">Избери час</h2>';
    var di = 0;
    for (var k = 0; k < days.length; k++) {
      if (S.date && days[k].date.getTime() === S.date.getTime()) { di = k; break; }
    }
    if (openCount(di) === 0) {
      return h + '<p class="book__empty">Няма свободни часове за този ден. Избери друг ден.</p>';
    }
    h += '<div class="book__slots book__slots--grid">';
    SLOTS.forEach(function (t, i) {
      if (isFull(di, i)) {
        /* unavailable slots are divs, not disabled buttons: they stay out
           of the tab order and their affordance is the strikethrough */
        h += '<div class="book__slot--off" title="Заето" aria-disabled="true">' + t + '</div>';
      } else {
        h += '<button type="button" class="book__slot' + (S.time === t ? ' is-sel' : '') +
          '" data-act="slot" data-t="' + t + '">' + t + '</button>';
      }
    });
    return h + '</div>';
  }

  function viewDetails() {
    /* Boxed inputs, not the landing contact form's bottom-rule family.
       Placeholders carry no city, district, country or dial format. */
    var h = '<h2 class="book__h">Твоите данни</h2><div class="fform">' +
      '<label class="ffield"><span class="finput__label">Име и фамилия</span>' +
      '<input class="finput" id="bp-name" name="name" autocomplete="name" placeholder="Твоето име и фамилия" value="' + esc(S.name) + '"></label>' +

      '<label class="ffield"><span class="finput__label">Телефон</span>' +
      '<span class="phone">' +
      /* the dial-code control keeps its position and its picker affordance;
         the code itself is an inert placeholder, and no flag is rendered */
      '<button type="button" class="phone__cc" id="bp-cc" aria-label="Избери код на държава" aria-expanded="false">' +
      '<span>+00</span><svg class="ico ico--14"><use href="#i-chevron-down"/></svg></button>' +
      '<input class="phone__num" id="bp-phone" inputmode="tel" maxlength="13" autocomplete="tel-national" placeholder="000 000 00 00" value="' + esc(S.phone) + '">' +
      '</span>' +
      /* hidden sibling holding the combined value, as the source ships */
      '<input type="hidden" id="bp-phone-full" value="' + esc(S.phone ? '+00' + S.phone.replace(/\D/g, '') : '') + '"></label>' +

      '<label class="ffield"><span class="finput__label">Бележка (по избор)</span>' +
      '<textarea class="finput finput--area" id="bp-note" name="note" rows="2" placeholder="Има ли нещо, което искаш да добавиш?">' + esc(S.note) + '</textarea></label>' +

      '<span class="book__consent"><input type="checkbox" class="consent-check" id="bp-consent"' + (S.consent ? ' checked' : '') + '>' +
      '<label for="bp-consent" class="form__consent-text">Прочетох ' +
      '<a href="gizlilik.html" class="form__link" target="_blank" rel="noopener">Политиката за поверителност</a>' +
      ' и се съгласявам данните ми да бъдат обработени за целите на резервацията.</label></span>';

    if (S.name && S.phone && S.consent) {
      h += '<div class="book__otp"><h2 class="book__h" style="margin-bottom:8px">Потвърди телефона си</h2>' +
        '<p class="book__hint" style="margin-top:0">Въведи 4-цифрения код, който изпратихме на +00 ' + esc(S.phone) + ' в WhatsApp.</p>' +
        '<div class="book__otprow">' +
        '<input class="finput book__otpin" id="bp-otp" inputmode="numeric" maxlength="4" placeholder="0000">' +
        '<button type="button" class="pill pill--outline pill--xs" data-act="otp">Потвърди</button>' +
        (S.otp ? '<span class="book__optwa" style="color:var(--corte-text-secondary)"><svg class="ico ico--14"><use href="#i-circle-check"/></svg> Потвърден</span>' : '') +
        '</div><p class="book__err" id="bp-otperr"></p></div>';
    }
    return h + '</div>';
  }

  function viewSummary() {
    return '<h2 class="book__h">Обобщение</h2><div class="book__sumbody" id="bp-sumcopy"></div>' +
      '<p class="book__note">Всеки час е с продължителност 60 минути. Онлайн не се плаща нищо, плащаш на място.</p>';
  }

  function viewDone() {
    return '<div class="book__ok"><h3>Часът ти е потвърден</h3>' +
      '<p class="book__note">' + esc(fmtLong(S.date) + ', ' + S.time + ' – ' + endOf(S.time) + ', при ' + BARBERS[S.barber].n) + '</p>' +
      '<div class="book__actions-row">' +
      '<button type="button" class="pill pill--outline pill--xs" data-act="ics">Добави в календара</button>' +
      '<button type="button" class="pill pill--outline pill--xs" data-act="new">Нова резервация</button></div>' +
      '<p class="book__note"><a class="form__link" href="randevu-sorgula.html">Управлявай резервацията</a></p></div>';
  }

  function render() {
    var h;
    if (S.done) h = viewDone();
    else {
      switch (STEPS[S.step]) {
        case 'service': h = viewService(); break;
        case 'barber': h = viewBarber(); break;
        case 'date': h = viewDate(); break;
        case 'time': h = viewTime(); break;
        case 'details': h = viewDetails(); break;
        default: h = viewSummary();
      }
    }
    stage.innerHTML = h;
    paintChrome();
    if (!S.done && STEPS[S.step] === 'summary') {
      document.getElementById('bp-sumcopy').innerHTML = sumBox.innerHTML;
    }
  }

  function swap(fn) {
    stage.classList.add('is-swapping');
    setTimeout(function () { fn(); render(); stage.classList.remove('is-swapping'); }, 180);
  }

  /* ------------------------------------------------------------------
     WIRING
     ------------------------------------------------------------------ */
  /* the source spins while GET /api/booking-data is in flight */
  setTimeout(render, 450);

  stage.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var act = b.getAttribute('data-act');
    if (act === 'svc') {
      var i = +b.getAttribute('data-i');
      var k = S.services.indexOf(i);
      if (k > -1) S.services.splice(k, 1); else S.services.push(i);
      render();
    } else if (act === 'barber') {
      S.barber = +b.getAttribute('data-i'); render();
    } else if (act === 'day') {
      S.date = days[+b.getAttribute('data-i')].date; S.time = null; render();
    } else if (act === 'slot') {
      S.time = b.getAttribute('data-t'); render();
    } else if (act === 'otp') {
      var v = (document.getElementById('bp-otp').value || '').trim();
      if (/^\d{4}$/.test(v)) { S.otp = true; render(); }
      else document.getElementById('bp-otperr').textContent = 'Въведи 4-цифрения код.';
    } else if (act === 'new') {
      S = {
        step: 0, services: [], barber: locked ? lockedIndex : -1,
        date: null, time: null, name: '', phone: '', note: '',
        consent: false, otp: false, done: false
      };
      render();
    } else if (act === 'ics') {
      var dt = new Date(S.date);
      dt.setHours(+S.time.slice(0, 2), 0, 0, 0);
      var pad = function (n) { return ('0' + n).slice(-2); };
      var stamp = function (d) {
        return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' +
          pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + '00Z';
      };
      var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'SUMMARY:Час в Corté Studio',
        'DTSTART:' + stamp(dt), 'DTEND:' + stamp(new Date(dt.getTime() + 3600000)),
        'LOCATION:Corté Studio', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      var a = document.createElement('a');
      a.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics);
      a.download = 'corte-studio.ics';
      a.click();
    }
  });

  /* the dial-code button is a picker affordance only: it rotates its
     chevron and opens nothing, because no country is asserted anywhere */
  stage.addEventListener('click', function (e) {
    var cc = e.target.closest('#bp-cc');
    if (!cc) return;
    var on = cc.classList.toggle('is-open');
    cc.setAttribute('aria-expanded', on ? 'true' : 'false');
  });

  stage.addEventListener('input', function (e) {
    var id = e.target.id;
    if (id === 'bp-name') S.name = e.target.value;
    else if (id === 'bp-phone') {
      S.phone = e.target.value;
      var full = document.getElementById('bp-phone-full');
      if (full) full.value = S.phone ? '+00' + S.phone.replace(/\D/g, '') : '';
    } else if (id === 'bp-note') S.note = e.target.value;
    else return;
    if ((id === 'bp-name' || id === 'bp-phone') && S.name && S.phone && S.consent && !S.otp) { render(); return; }
    paintChrome();
  });

  stage.addEventListener('change', function (e) {
    if (e.target.id !== 'bp-consent') return;
    S.consent = e.target.checked;
    render();
  });

  nextBtn.addEventListener('click', function () {
    if (!canAdvance()) return;
    if (STEPS[S.step] === 'summary') { S.done = true; swap(function () { }); return; }
    swap(function () { S.step = Math.min(LAST, S.step + 1); });
  });
  backBtn.addEventListener('click', function () {
    swap(function () { S.step = Math.max(0, S.step - 1); });
  });

  mobSum.querySelector('.book__mobsum-head').addEventListener('click', function () {
    var on = mobSum.classList.toggle('is-open');
    this.setAttribute('aria-expanded', on ? 'true' : 'false');
  });

  /* first paint: the step bar and the aside are painted before the fetch
     spinner resolves. The aside is prefilled on the barber routes. */
  paintChrome();
})();
