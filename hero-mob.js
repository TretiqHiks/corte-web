/* Mobile hero video, synced to the CORTÉ intro.
   The spotlights in the clip switch on about 1.0 s into it. script-v2.js
   fires 'corte:hero-rise' when the heading starts lifting (1.0 s into the
   intro); starting the clip on that cue lands the lights-on moment as the
   heading rises. When there is no intro (it was skipped), start at once.
   With reduced motion the clip never plays and the lit last frame shows. */
(function () {
  var v = document.querySelector('.hero__mobvid');
  if (!v) return;
  var LAST = 'https://corte-studio.b-cdn.net/assets/hero-mob/hero-mob-last.jpg';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    v.poster = LAST;
    v.removeAttribute('preload');
    return;
  }
  /* No playable source (codec unsupported, clip failed to load): show the
     lit last frame instead of the dark first one (phone audit PVIS-14).
     A blocked autoplay (iOS Low Power Mode) is handled in start(). */
  function lit() { v.poster = LAST; }
  var srcs = v.querySelectorAll('source');
  if (srcs.length) srcs[srcs.length - 1].addEventListener('error', lit);
  v.addEventListener('error', lit);
  if (v.preload !== 'none' && v.networkState === 3) lit();   /* failed before this ran */
  var started = false;
  function start() {
    if (started || !v.offsetWidth) return;   /* desktop layout: not shown */
    started = true;
    var p = v.play();
    if (p && p.catch) p.catch(function () { v.poster = LAST; });
  }
  document.addEventListener('corte:hero-rise', start);
  /* the cue already fired (no intro) before this script loaded */
  var intro = document.getElementById('intro');
  if (!intro || intro.style.display === 'none') start();
  setTimeout(start, 6000);                    /* safety net */
})();
