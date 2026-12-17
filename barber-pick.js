/* Barber step: animated black-and-white portraits (index-hero-v2.html only).

   The embedded booking wizard in script.js re-renders its stage with
   innerHTML on every change. This script watches the stage and, whenever the
   barber step is showing, replaces the plain barber list with two framed
   cards. Each card is still a [data-act="barber"] button with the wizard's
   own index, so selection, the summary and "Напред" keep working through
   script.js untouched. The "any barber" option (index 0) is dropped.

   On selecting a barber his recognition clip (Seedance 2.5 draft, 97 frames,
   24 fps) plays once on a canvas, 30% faster than recorded, and holds its
   last frame. Coming back to the step shows the held frame without replaying. */
(function () {
  'use strict';
  var stage = document.getElementById('book-stage');
  if (!stage) return;

  var FPS = 24 * 1.3;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var BARBERS = [
    { i: 1, id: 'gyoko', name: 'Гьокай', hello: 'Знаех си. Да те оправим.', count: 97 },
    { i: 2, id: 'aleks', name: 'Александър', hello: 'Добре дошъл. Сядай, аз ще се погрижа.', count: 97 }
  ];

  /* frames load once and are shared across re-renders */
  var frames = {};
  function load(b) {
    if (frames[b.id]) return frames[b.id];
    var arr = [];
    for (var k = 0; k < b.count; k++) {
      var im = new Image(), n = String(k + 1);
      while (n.length < 3) n = '0' + n;
      im.decoding = 'async';
      im.src = 'assets/barber-clips/' + b.id + '/f_' + n + '.webp';
      arr.push(im);
    }
    frames[b.id] = arr;
    return arr;
  }

  /* playback state survives the wizard's re-renders */
  var playing = null;           /* { id, start } while a clip runs */
  var played = {};              /* id -> true once a clip has finished */
  var lastSel = -1;
  var raf = null;

  function draw(cv, im) {
    if (!cv || !im || !im.complete || !im.naturalWidth) return false;
    cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
    return true;
  }
  /* first frame as soon as it decodes, even if the card was built earlier */
  function drawWhenReady(cv, im) {
    if (!draw(cv, im)) im.addEventListener('load', function () { if (cv.isConnected) draw(cv, im); }, { once: true });
  }

  function tick(now) {
    if (!playing) return;
    var b = BARBERS.filter(function (x) { return x.id === playing.id; })[0];
    var arr = frames[b.id];
    var i = Math.min(arr.length - 1, Math.max(0, Math.floor((now - playing.start) / 1000 * FPS)));
    var cv = stage.querySelector('.bpick__card[data-id="' + b.id + '"] canvas');
    draw(cv, arr[i]);
    if (i >= arr.length - 1) { played[b.id] = true; playing = null; return; }
    raf = requestAnimationFrame(tick);
  }

  function enhance() {
    var opts = stage.querySelector('.book__opts');
    if (!opts || !opts.querySelector('[data-act="barber"]') || stage.querySelector('.bpick')) return;

    var selEl = opts.querySelector('[data-act="barber"].is-sel');
    var sel = selEl ? +selEl.getAttribute('data-i') : -1;

    var h = stage.querySelector('.book__h');
    if (h) h.innerHTML = 'При кого <em class="script">отиваш?</em>';

    var wrap = document.createElement('div');
    wrap.className = 'bpick' + (sel > 0 ? ' has-sel' : '');
    var hello = document.createElement('p');
    hello.className = 'bpick__hello';
    var cards = document.createElement('div');
    cards.className = 'bpick__row';

    BARBERS.forEach(function (b) {
      var on = sel === b.i;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bpick__card' + (on ? ' is-sel' : '') + (sel > 0 && !on ? ' is-off' : '');
      btn.setAttribute('data-act', 'barber');
      btn.setAttribute('data-i', String(b.i));
      btn.setAttribute('data-id', b.id);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.innerHTML = '<span class="bpick__frame"><canvas width="560" height="752"></canvas></span>' +
        '<span class="bpick__name">' + b.name + '</span><span class="bpick__role">Основател и барбер</span>';
      cards.appendChild(btn);
      if (on) hello.textContent = '„' + b.hello + '“';

      var arr = load(b), cv = btn.querySelector('canvas');
      if (on && (reduced || played[b.id]) && !(playing && playing.id === b.id)) drawWhenReady(cv, arr[arr.length - 1]);
      else drawWhenReady(cv, arr[0]);
    });

    wrap.appendChild(cards);
    wrap.appendChild(hello);
    opts.replaceWith(wrap);

    /* a new selection starts that barber's clip from the top */
    if (sel > 0 && sel !== lastSel && !reduced) {
      var b = BARBERS.filter(function (x) { return x.i === sel; })[0];
      if (b) {
        cancelAnimationFrame(raf);
        played[b.id] = false;
        playing = { id: b.id, start: performance.now() };
        raf = requestAnimationFrame(tick);
      }
    } else if (playing) {
      raf = requestAnimationFrame(tick);   /* keep a running clip going on the new canvas */
    }
    lastSel = sel;
    requestAnimationFrame(function () { wrap.classList.add('is-in'); });
  }

  new MutationObserver(enhance).observe(stage, { childList: true });
  enhance();
})();
