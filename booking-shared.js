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

  function daysRow(days, sel) {
    return '<div class="bk-days" role="group" aria-label="Ден">' + days.map(function (d, i) {
      var n = d.starts.length, on = i === sel;
      var small = d.closed ? 'почивка' : n ? n + ' своб.' : 'пълно';
      return '<button type="button" class="bk-day" data-day="' + i + '" aria-pressed="' + on + '"' + (d.closed ? ' disabled' : '') +
        ' aria-label="' + esc(dayShort(d.date) + ', ' + small) + '"><b>' + (offset(d.date) === 0 ? 'Днес' : DN[d.date.getDay()]) +
        '</b><span>' + d.date.getDate() + '</span><small>' + small + '</small></button>';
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
      '<label class="bk-sr" for="bk-name">Име</label><input class="bk-inp" id="bk-name" autocomplete="given-name" placeholder="Име" value="' + esc(st.name) + '">' +
      '<label class="bk-sr" for="bk-phone">Телефон</label><input class="bk-inp" id="bk-phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="Телефон" value="' + esc(st.phone) + '"' +
      (badPhone ? ' aria-invalid="true" aria-describedby="bk-hint"' : '') + '>' +
      '<p class="bk-hint" id="bk-hint">' + (badPhone ? 'Провери номера.' : '') + '</p></div>' +
      '<p class="bk-fine">Само за да ти напомня ден преди часа. Натискайки „Запази“, се съгласяваш с <a href="gizlilik.html" target="_blank" rel="noopener">политиката за поверителност</a>.</p>' +
      '<button type="button" class="bk-go' + (st.busy ? ' is-busy' : '') + '" id="bk-go"' + (ready && !st.busy ? '' : ' disabled') + '>' +
      (st.busy ? 'Записвам…' : 'Запази' + (barber ? ' при ' + esc(barber.short) : '')) +
      (svc && st.start != null && st.start >= 0 ? '<small>' + esc(summaryLine(st, svc)) + '</small>' : '') + '</button>';
    if (st.error === 'failed') h += '<p class="bk-err" role="alert">Нещо се обърка. Опитай пак или ми пиши във <a href="' + WHATSAPP + '" target="_blank" rel="noopener">WhatsApp</a>.</p>';
    return h;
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
    daysRow: daysRow, timeChips: timeChips, nudge: nudge, form: form, formReady: formReady,
    card: card, rebookCard: rebookCard, downloadIcs: downloadIcs, summaryLine: summaryLine,
    HORIZON: 14, WHATSAPP: WHATSAPP
  };
})();
