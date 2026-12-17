/* Corté booking: markup builders shared by the landing booking section. Pure functions returning HTML strings; the views own
   state and events. Depends on booking-data.js (window.CorteBooking). */
(function () {
  'use strict';
  var B = window.CorteBooking;
  var DN = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  var DL = ['неделя', 'понеделник', 'вторник', 'сряда', 'четвъртък', 'петък', 'събота'];
  var WHATSAPP = 'https://wa.me/359896146141';
  var TEL = 'tel:+359896146141';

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
      var note = d.closed ? '' : !n ? 'пълно' : n === 1 ? 'последен' : n <= 3 ? 'още ' + n : '';
      return '<button type="button" class="bk-day' + (!d.closed && !n ? ' is-full' : '') + (today ? ' is-today' : '') + '" data-day="' + i + '" aria-pressed="' + on + '"' +
        (d.closed ? ' disabled' : '') + ' aria-label="' + esc((today ? 'Днес, ' : '') + dayShort(d.date) + (say ? ', ' + say : '')) + '"><span>' + d.date.getDate() +
        '</span>' + (note ? '<small>' + note + '</small>' : '') + '</button>';
    }).join('') + '</div>';
  }

  function timeChips(starts, sel, closed) {
    if (!starts.length) return '<p class="bk-none">' + (closed ? 'В неделя почиваме.' : 'Този ден съм пълен.') + '</p>';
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
    return dayShort(st.day) + ' в ' + hm(st.start) + ' · ' + svc.name + (st.wash ? ' + измиване' : '') + ' · ' + svc.price + ' €';
  }

  /* st: {name, phone, phoneTouched, busy, error, day?, start?, wash}; svc/barber may be null on B */
  function form(st, svc, barber, ready) {
    var badPhone = st.phoneTouched && st.phone && !B.validPhone(st.phone);
    var h = '<div class="bk-form">' +
      '<input class="bk-hp" id="bk-hp" name="company_fax" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<label class="bk-sr" for="bk-name">Име</label><input class="bk-inp" id="bk-name" autocomplete="given-name" placeholder="Име" value="' + esc(st.name) + '">' +
      '<label class="bk-sr" for="bk-phone">Телефон</label><input class="bk-inp" id="bk-phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="Телефон" value="' + esc(st.phone) + '"' +
      (badPhone ? ' aria-invalid="true" aria-describedby="bk-hint"' : '') + '>' +
      '<p class="bk-hint" id="bk-hint">' + (badPhone ? 'Провери номера.' : '') + '</p></div>' +
      '<p class="bk-fine">Само за да ти напомня ден преди часа. Натискайки „Запази“, се съгласяваш с <a href="privacy.html" target="_blank" rel="noopener">политиката за поверителност</a>.</p>' +
      '<button type="button" class="bk-go' + (st.busy ? ' is-busy' : '') + '" id="bk-go"' + (ready && !st.busy ? '' : ' disabled') + '>' +
      (st.busy ? 'Записвам…' : 'Запази' + (st.day && st.start != null && st.start >= 0 ? ' · ' + DN[st.day.getDay()] + ' ' + hm(st.start) : '')) + '</button>';
    if (st.error === 'failed') h += '<p class="bk-err" role="alert">Нещо се обърка. Опитай пак или ми пиши във <a href="' + WHATSAPP + '" target="_blank" rel="noopener">WhatsApp</a>.</p>';
    return h;
  }

  /* last step: what was picked, as a bill; each line can jump back to its step */
  function bill(st, svc, barber) {
    function row(k, v, edit) {
      return '<div class="bk-bill__row"><span>' + k + (edit != null ? '<button type="button" class="bk-bill__e" data-edit="' + edit + '">смени</button>' : '') +
        '</span><i aria-hidden="true"></i><span>' + v + '</span></div>';
    }
    return '<div class="bk-bill"><div class="bk-bill__when"><b>' + dayShort(st.day) + ' · ' + hm(st.start) + '</b>' +
      '<button type="button" class="bk-bill__e" data-edit="2">смени</button><small>При ' + esc(barber.name) + ' · ' + (svc.dur < 60 ? svc.dur + ' мин' : '1 ч') + '</small></div>' +
      row(esc(svc.name), svc.price + ' €', 0) + (st.wash ? row('Измиване', 'безплатно') : '') + row('Барбер', esc(barber.name), 1) +
      '<div class="bk-bill__tot"><span>Общо</span><span>' + svc.price + ' €</span></div><p class="bk-bill__note">Плащаш на място.</p></div>';
  }
  function formReady(st) { return String(st.name || '').trim().length >= 2 && B.validPhone(st.phone); }

  function card(bk, barber, svc) {
    var d = new Date(bk.start); d.setHours(0, 0, 0, 0);
    var m = bk.start.getHours() * 60 + bk.start.getMinutes();
    return '<div class="bk-card"><div class="bk-card__img"><img src="' + esc(barber.img) + '" alt="' + esc(barber.name) + '">' +
      '<p class="bk-card__say" tabindex="-1">„Ще те чакам ' + dayWord(d) + ' в ' + hm(m) + '.“</p></div><div class="bk-card__body">' +
      '<div class="bk-card__when">' + dayShort(d) + ' · ' + hm(m) + '</div>' +
      '<div class="bk-card__row"><span>Барбер</span><span>' + esc(barber.name) + '</span></div>' +
      '<div class="bk-card__row"><span>Услуга</span><span>' + esc(svc.name) + (bk.wash ? ' + измиване' : '') + ' · ' + svc.price + ' €</span></div>' +
      '<div class="bk-card__row"><span>Адрес</span><span>' + esc(B.ADDRESS) + '</span></div>' +
      '<div class="bk-card__acts"><button type="button" data-ics>В календара</button>' +
      '<a href="https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent('Corté Studio, ' + B.ADDRESS) + '" target="_blank" rel="noopener">Упътване</a></div>' +
      '<p class="bk-card__foot">Ако нещо се промени, пиши ми във <a href="' + WHATSAPP + '" target="_blank" rel="noopener">WhatsApp</a> или звънни на <a href="' + TEL + '">089 614 6141</a>. Плащаш на място.</p>' +
      '<button type="button" class="bk-link" data-again>Нова резервация</button></div></div>';
  }

  function rebookCard(last, barber, svc) {
    return '<div class="bk-rebook"><img src="' + esc(barber.img) + '" alt=""><div class="bk-rebook__t">Пак при ' + esc(barber.short) + ', ' +
      esc(svc.name.toLowerCase()) + (last.wash ? ' и измиване' : '') + '?<small>Като миналия път · ' + svc.price + ' € · ' + (svc.dur < 60 ? svc.dur + ' мин' : '1 ч') + '</small>' +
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
    card: card, rebookCard: rebookCard, downloadIcs: downloadIcs, summaryLine: summaryLine,
    HORIZON: 14, WHATSAPP: WHATSAPP
  };
})();
