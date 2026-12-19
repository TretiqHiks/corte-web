/* Corté booking: markup builders shared by the landing booking section. Pure functions returning HTML strings; the views own
   state and events. Depends on booking-data.js (window.CorteBooking). */
(function () {
  'use strict';
  var B = window.CorteBooking;
  var DN = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  var DL = ['неделя', 'понеделник', 'вторник', 'сряда', 'четвъртък', 'петък', 'събота'];
  var WHATSAPP = 'https://wa.me/359896146141';
  var TEL = 'tel:+359896146141';
  var TEL_TEXT = '089\u00a0614\u00a06141';   /* never split across lines (PVIS-06) */
  /* "· 12 €" as one unbreakable piece, so a narrow line never strands the € or the dot (PUX-17, PVIS-06) */
  function eur(n) { return n + '\u00a0€'; }
  function priceTail(n) { return ' <span class="bk-price">·\u00a0' + eur(n) + '</span>'; }

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function hm(m) { return Math.floor(m / 60) + ':' + ('0' + m % 60).slice(-2); }
  function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function offset(date) { var t = B._now(); t.setHours(0, 0, 0, 0); return Math.round((date - t) / 86400000); }
  function dayShort(d) { return DN[d.getDay()] + ' ' + d.getDate() + '.' + ('0' + (d.getMonth() + 1)).slice(-2); }
  /* "днес" / "утре" / "в сряда" / "във вторник" */
  function dayWord(d) {
    var o = offset(d);
    if (o === 0) return 'днес';
    if (o === 1) return 'утре';
    var n = DL[d.getDay()];
    return (n.charAt(0) === 'в' ? 'във ' : 'в ') + n;
  }
  function firstFreeText(days) {
    var i = B.firstFreeDay(days);
    if (i < 0) return 'Няма свободни часове скоро';
    var d = days[i].date;
    return (offset(d) === 0 ? 'днес' : offset(d) === 1 ? 'утре' : dayShort(d)) + ', ' + hm(days[i].starts[0]);
  }

  var MONTHS = ['януари', 'февруари', 'март', 'април', 'май', 'юни', 'юли', 'август', 'септември', 'октомври', 'ноември', 'декември'];
  /* calendar grid: Mon-Sun columns over the booking horizon; a note only when a day is nearly full */
  function daysRow(days, sel) {
    if (!days.length) return '';
    var m0 = days[0].date.getMonth(), m1 = days[days.length - 1].date.getMonth();
    var h = '<p class="bk-mon">' + MONTHS[m0] + (m1 !== m0 ? ' – ' + MONTHS[m1] : '') + '</p><div class="bk-days" role="group" aria-label="Ден">' +
      ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'].map(function (w) { return '<span class="bk-wd" aria-hidden="true">' + w + '</span>'; }).join('');
    for (var k = (days[0].date.getDay() + 6) % 7; k > 0; k--) h += '<span aria-hidden="true"></span>';
    return h + days.map(function (d, i) {
      var n = d.starts.length, on = i === sel, today = offset(d.date) === 0;
      var say = d.closed ? 'почивка' : !n ? 'пълно' : n === 1 ? 'последен час' : n <= 3 ? 'още ' + n : '';
      var note = d.closed ? 'почивка' : !n ? 'пълно' : n <= 3 ? 'още ' + n : '';
      return '<button type="button" class="bk-day' + (d.closed ? ' is-closed' : !n ? ' is-full' : '') + (today ? ' is-today' : '') + '" data-day="' + i + '" aria-pressed="' + on + '"' +
        (d.closed ? ' disabled' : '') + ' aria-label="' + esc((today ? 'Днес, ' : '') + dayShort(d.date) + (say ? ', ' + say : '')) + '"><span>' + d.date.getDate() +
        '</span>' + (note ? '<small>' + note + '</small>' : '') + '</button>';
    }).join('') + '</div><p class="bk-closed">Нед и Пон почиваме.</p>';
  }

  function timeChips(starts, sel, closed) {
    if (!starts.length) return '<p class="bk-none">' + (closed ? 'В този ден почиваме.' : 'Този ден съм пълен.') + '</p>';
    function g(label, arr) {
      if (!arr.length) return '';
      return '<div class="bk-tgrp"><div class="bk-tgrp__l">' + label + '</div><div class="bk-times" role="group" aria-label="' + label + '">' +
        arr.map(function (m) { return '<button type="button" class="bk-time" data-time="' + m + '" aria-pressed="' + (m === sel) + '">' + hm(m) + '</button>'; }).join('') +
        '</div></div>';
    }
    return g('Сутрин', starts.filter(function (m) { return m < 780; })) + g('Следобед', starts.filter(function (m) { return m >= 780; }));
  }

  /* other barber is free earlier that day, or this one has nothing that day */
  function nudge(mine, other, otherBarber, date) {
    if (!other.length) return '';
    if (mine.length && other[0] >= mine[0]) return '';
    return '<button type="button" class="bk-nudge" data-switch="' + otherBarber.id + '"><b>' + esc(otherBarber.short) + '</b> е свободен ' +
      dayWord(date) + ' още в <b>' + hm(other[0]) + '</b> →</button>';
  }

  function summaryLine(st, svc) {
    return dayShort(st.day) + ' в ' + hm(st.start) + ' · ' + svc.name + (st.wash ? ' + измиване' : '') + ' ·\u00a0' + eur(svc.price);
  }

  /* field errors: shown on blur (phone) or after a tap on "Запази" with something missing (both) */
  function nameErr(st) { return st.tried && String(st.name || '').trim().length < 2 ? 'Напиши името си.' : ''; }
  function phoneErr(st) {
    if (B.validPhone(st.phone)) return '';
    if (st.phone && (st.phoneTouched || st.tried)) return 'Провери номера, например 0888 123 456.';
    return st.tried ? 'Напиши телефон, например 0888 123 456.' : '';
  }
  /* st: {name, phone, phoneTouched, tried, busy, error, tsAsk, day?, start?, wash}. The button stays enabled: a tap with
     something missing shows what. While busy it is aria-disabled (not disabled), so keyboard focus stays on it.
     .bk-ts-slot is where booking-a.js re-attaches the Turnstile node after every render. */
  function form(st, svc, barber) {
    var ne = nameErr(st), pe = phoneErr(st);
    var label = st.busy ? (st.tsAsk ? 'Потвърди, че не си робот' : 'Записвам…') :
      'Запази' + (st.day && st.start != null && st.start >= 0 ? ' · ' + DN[st.day.getDay()] + ' ' + hm(st.start) : '');
    var h = '<form class="bk-f" id="bk-f" novalidate><div class="bk-form">' +
      '<input class="bk-hp" id="bk-hp" name="company_fax" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<label class="bk-fl" for="bk-name">Име</label><input class="bk-inp" id="bk-name" name="name" autocomplete="given-name" enterkeyhint="next" required aria-required="true" value="' + esc(st.name) + '"' +
      (ne ? ' aria-invalid="true"' : '') + ' aria-describedby="bk-name-hint">' +
      '<p class="bk-hint" id="bk-name-hint" aria-live="polite">' + ne + '</p>' +
      '<label class="bk-fl" for="bk-phone">Телефон</label><input class="bk-inp" id="bk-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" enterkeyhint="send" required aria-required="true" value="' + esc(st.phone) + '"' +
      (pe ? ' aria-invalid="true"' : '') + ' aria-describedby="bk-hint">' +
      '<p class="bk-hint" id="bk-hint" aria-live="polite">' + pe + '</p></div>';
    /* a failed submit says so right above the button, not under it at the screen edge (PUX-15) */
    if (st.error === 'failed') h += '<p class="bk-err" role="alert" tabindex="-1">Нещо се обърка. Опитай пак, пиши ми във <a href="' + WHATSAPP + '" target="_blank" rel="noopener">WhatsApp</a> или се обади на <a href="' + TEL + '">' + TEL_TEXT + '</a>.</p>';
    if (st.error === 'robot') h += '<p class="bk-err" role="alert" tabindex="-1">Не успяхме да потвърдим, че не си робот. Опитай пак или се обади на <a href="' + TEL + '">' + TEL_TEXT + '</a> и ще те запишем.</p>';
    /* consent under the button: the button is what has to fit in the first view (PUX-07) */
    return h + '<div class="bk-ts-slot"></div>' +
      '<button type="submit" class="bk-go' + (st.busy ? ' is-busy' : '') + '" id="bk-go"' + (st.busy ? ' aria-disabled="true"' : '') + '>' + label + '</button>' +
      '<p class="bk-fine">Само за да ти напомня ден преди часа. Натискайки „Запази“, се съгласяваш с <a href="privacy.html" target="_blank" rel="noopener">политиката за поверителност</a>.</p></form>';
  }

  /* free times could not be loaded (live mode, API down): say so, never "пълно" */
  function slotsError() {
    return '<div class="bk-fail" role="alert"><p>Не успяхме да заредим свободните часове. Обади се на ' + TEL_TEXT + ' и ще те запишем.</p>' +
      '<a class="bk-call" href="' + TEL + '">Обади се: ' + TEL_TEXT + '</a>' +
      '<button type="button" class="bk-retry" data-retry>Опитай пак</button></div>';
  }
  function slotsWait() { return '<p class="bk-wait bk-loading" role="status">Зареждам свободните часове…</p>'; }

  /* last step: what was picked, as a bill; each line can jump back to its step */
  function bill(st, svc, barber) {
    function row(k, v, edit) {
      if (edit == null) return '<div class="bk-bill__row"><span>' + k + '</span><i aria-hidden="true"></i><span>' + v + '</span></div>';
      return '<button type="button" class="bk-bill__row is-edit" data-edit="' + edit + '"><span>' + k + '</span><i aria-hidden="true"></i><span>' + v +
        '</span><span class="bk-bill__e">Смени</span></button>';
    }
    /* the free wash can be switched here too, not only before picking a service (PUX-05) */
    function wash(on) {
      return '<button type="button" class="bk-bill__row is-edit bk-bill__wash" data-wash aria-pressed="' + on + '"><span>' + (on ? 'Измиване' : '+ Измиване') +
        '</span><i aria-hidden="true"></i><span>безплатно</span><span class="bk-bill__e">' + (on ? 'Махни' : 'Добави') + '</span></button>';
    }
    return '<div class="bk-bill"><button type="button" class="bk-bill__when" data-edit="2"><span class="bk-bill__wt"><b>' + dayShort(st.day) + ' · ' + hm(st.start) + '</b>' +
      '<small>При ' + esc(barber.name) + ' · ' + (svc.dur < 60 ? svc.dur + ' мин' : '1 ч') + '</small></span><span class="bk-bill__e">Смени</span></button>' +
      row(esc(svc.name), eur(svc.price), 0) + wash(st.wash) + row('Барбер', esc(barber.name), 1) +
      '<div class="bk-bill__tot"><span>Общо</span><span>' + eur(svc.price) + '</span></div><p class="bk-bill__note">Плащаш на място.</p></div>';
  }
  function formReady(st) { return String(st.name || '').trim().length >= 2 && B.validPhone(st.phone); }

  function card(bk, barber, svc) {
    var d = new Date(bk.start); d.setHours(0, 0, 0, 0);
    var m = bk.start.getHours() * 60 + bk.start.getMinutes();
    return '<div class="bk-card"><div class="bk-card__img"><img src="' + esc(barber.img) + '" alt="' + esc(barber.name) + '">' +
      '<p class="bk-card__say" tabindex="-1">„Ще те чакам ' + dayWord(d) + ' в ' + hm(m) + '.“</p></div><div class="bk-card__body">' +
      '<div class="bk-card__when">' + dayShort(d) + ' · ' + hm(m) + '</div>' +
      '<div class="bk-card__row"><span>Барбер</span><span>' + esc(barber.name) + '</span></div>' +
      '<div class="bk-card__row"><span>Услуга</span><span>' + esc(svc.name) + (bk.wash ? ' + измиване' : '') + priceTail(svc.price) + '</span></div>' +
      '<div class="bk-card__row"><span>Адрес</span><span>' + esc(B.ADDRESS) + '</span></div>' +
      '<div class="bk-card__acts"><button type="button" data-ics>В календара</button>' +
      '<a href="https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent('Corté Studio, ' + B.ADDRESS) + '" target="_blank" rel="noopener">Упътване</a></div>' +
      '<p class="bk-card__foot">Ако нещо се промени, пиши ми във <a href="' + WHATSAPP + '" target="_blank" rel="noopener">WhatsApp</a> или звънни на <a href="' + TEL + '">' + TEL_TEXT + '</a>. Плащаш на място.</p>' +
      '<button type="button" class="bk-link" data-again>Нова резервация</button></div></div>';
  }

  function rebookCard(last, barber, svc) {
    return '<div class="bk-rebook"><img src="' + esc(barber.img) + '" alt=""><div class="bk-rebook__t">Пак при ' + esc(barber.short) + ', ' +
      esc(svc.name.toLowerCase()) + (last.wash ? ' и измиване' : '') + '?<small>Като миналия път ·\u00a0' + eur(svc.price) + ' ·\u00a0' + (svc.dur < 60 ? svc.dur + '\u00a0мин' : '1\u00a0ч') + '</small>' +
      '<div class="bk-rebook__a"><button type="button" class="bk-yes" data-rebook-yes>Да</button>' +
      '<button type="button" class="bk-link" data-forget>Не си ти?</button></div></div></div>';
  }

  function downloadIcs(bk) {
    var a = document.createElement('a');
    a.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(B.icsFor(bk));
    a.download = 'corte-studio.ics';
    document.body.appendChild(a); a.click(); a.remove();
  }

  window.CorteBookingUI = {
    esc: esc, hm: hm, dayShort: dayShort, dayWord: dayWord, sameDay: sameDay, firstFreeText: firstFreeText,
    daysRow: daysRow, timeChips: timeChips, nudge: nudge, form: form, bill: bill, formReady: formReady,
    nameErr: nameErr, phoneErr: phoneErr, slotsError: slotsError, slotsWait: slotsWait,
    card: card, rebookCard: rebookCard, downloadIcs: downloadIcs, summaryLine: summaryLine,
    eur: eur, priceTail: priceTail,
    HORIZON: 14, WHATSAPP: WHATSAPP, TEL: TEL
  };
})();
