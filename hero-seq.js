/* Hero frame-sequence player (index-hero-v2.html only).
   Plays assets/hero-seq/f_001..f_158.webp (24 fps) once on a canvas behind
   the desktop hero, then holds the last frame.

   Timing is tied to the entrance wordmark in script.js: its dark plate starts
   fading at ~1.05 s and the word lands at ~3.5 s. Playback starts at
   START_AT so the barbers step into the light while the plate clears and the
   word settles between them. Override for testing with ?seqStart=<seconds>. */
(function () {
  'use strict';
  var canvas = document.getElementById('hero-seq');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');

  var COUNT = 158;
  var FPS = 24;
  var params = new URLSearchParams(location.search);
  /* The clip holds dark for ~2.8 s and the spotlights hit at about frame 68.
     Skip the first FIRST frames of that hold, and start so frame LIGHT_FRAME
     lands at LIGHT_AT seconds after load, when the wordmark settles. */
  var FIRST = params.has('seqFirst') ? parseInt(params.get('seqFirst'), 10) : 24;
  var LIGHT_FRAME = 68;
  var LIGHT_AT = params.has('lightAt') ? parseFloat(params.get('lightAt')) : 3.2;
  var START_AT = Math.max(0, LIGHT_AT - (LIGHT_FRAME - FIRST) / FPS);
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var frames = new Array(COUNT);
  var loaded = 0;
  var current = -1;
  var t0 = performance.now();

  function src(i) {
    var n = String(i + 1);
    while (n.length < 3) n = '0' + n;
    return 'https://corte-studio.b-cdn.net/assets/hero-seq/f_' + n + '.webp';
  }

  /* cover-fit, centred, at device pixel ratio */
  function size() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (current >= 0) draw(current, true);
  }

  function draw(i, force) {
    var img = frames[i];
    if (!img || !img.complete || !img.naturalWidth) return false;
    if (i === current && !force) return true;
    var cw = canvas.width, ch = canvas.height;
    var s = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
    var dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    ctx.drawImage(img, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
    current = i;
    return true;
  }

  function play() {
    var start = null;
    function tick(now) {
      if (start === null) { start = now; window.__seqStartedAt = (now - t0) / 1000; }
      var i = Math.min(COUNT - 1, FIRST + Math.floor((now - start) / 1000 * FPS));
      /* never skip back; if a frame is late, hold the last one drawn */
      if (!draw(i) && current < 0) draw(FIRST);
      if (i < COUNT - 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function onAllLoaded() {
    if (reduced) { draw(COUNT - 1, true); return; }
    var wait = Math.max(0, START_AT * 1000 - (performance.now() - t0));
    setTimeout(play, wait);
  }

  /* Perf: the canvas lives in the desktop tree, which is display:none below
     768px. Loading and drawing 158 full-HD frames there cost phones ~7 s of
     main-thread image decoding for nothing, so nothing loads until the
     desktop layout is actually shown. If it only appears later (rotate,
     resize) the intro is long over and the clip would already be on its
     last frame, so then only that frame is fetched and drawn. */
  var mqDesk = window.matchMedia('(min-width: 768px)');
  var PLAY_END = (START_AT + (COUNT - FIRST) / FPS) * 1000;

  function loadAll() {
    for (var i = 0; i < COUNT; i++) {
      var img = new Image();
      img.decoding = 'async';
      img.onload = img.onerror = (function (idx) {
        return function () {
          loaded++;
          if (idx === FIRST) draw(FIRST, true);
          if (loaded === COUNT) onAllLoaded();
        };
      })(i);
      img.src = src(i);
      frames[i] = img;
    }
  }

  function loadLast() {
    var img = new Image();
    img.decoding = 'async';
    img.onload = function () { draw(COUNT - 1, true); };
    img.src = src(COUNT - 1);
    frames[COUNT - 1] = img;
  }

  var started = false;
  function activate() {
    if (started || !mqDesk.matches) return;
    started = true;
    size();
    if (performance.now() - t0 > PLAY_END) loadLast(); else loadAll();
  }

  activate();
  if (!started) {
    if (mqDesk.addEventListener) mqDesk.addEventListener('change', activate);
    else if (mqDesk.addListener) mqDesk.addListener(activate);
  }
  window.addEventListener('resize', size);
})();
