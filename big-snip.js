/* One big scissor cut, scroll-driven. Progress p runs 0..1 while the pinned
   block is on screen:
   0.00-0.28  shears slide in, wide open
   0.28-0.60  they cut along the line, closing as you scroll
   0.60       snap shut: flash + short vibration
   0.66-0.95  the screen splits, top half up, bottom half down, shears leave
   0.85-0.97  "Сядай." and the booking pill fade in behind the split */
(function () {
  var target = document.getElementById('booking');
  if (!target) return;
  var el = document.createElement('div');
  el.className = 'bigsnip';
  el.innerHTML =
    '<div class="bigsnip__pin">' +
      '<div class="bigsnip__reveal"><b aria-hidden="true">Сядай.</b><a class="pill pill--primary bigsnip__cta" href="#booking">Запази час <svg class="ico" aria-hidden="true"><use href="#i-arrow-down"/></svg></a></div>' +
      '<div class="bigsnip__half bigsnip__half--t" aria-hidden="true"><div class="bigsnip__word"><span>Под<i>-</i></span><span>стрижка?</span></div></div>' +
      '<div class="bigsnip__half bigsnip__half--b" aria-hidden="true"><div class="bigsnip__word"><span>Под<i>-</i></span><span>стрижка?</span></div></div>' +
      '<div class="bigsnip__line" aria-hidden="true"></div>' +
      '<div class="bigsnip__sc" aria-hidden="true"><img src="https://corte-studio.b-cdn.net/assets/scissors/shear-half.webp" alt=""><img class="is-b" src="https://corte-studio.b-cdn.net/assets/scissors/shear-half.webp" alt=""></div>' +
      '<div class="bigsnip__flash" aria-hidden="true"></div>' +
    '</div>';
  target.parentNode.insertBefore(el, target);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var q = function (s) { return el.querySelector(s); };
  var top = q('.bigsnip__half--t'), bot = q('.bigsnip__half--b'), line = q('.bigsnip__line'),
      sc = q('.bigsnip__sc'), imgs = sc.querySelectorAll('img'), rev = q('.bigsnip__reveal'), flash = q('.bigsnip__flash'), cta = q('.bigsnip__cta');
  var PX = 0.4987, PY = 0.6062, OPEN = 24, snapped = false, ticking = false;

  function seg(p, a, b) { return Math.min(1, Math.max(0, (p - a) / (b - a))); }
  function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  /* Phones cut vertically: the shears come down from the top as you scroll
     down, the cut runs top to bottom and the screen opens left / right.
     Wider screens cut horizontally, left to right, and open up / down. */
  function update() {
    ticking = false;
    var r = el.getBoundingClientRect(), vh = window.innerHeight, vw = window.innerWidth;
    var V = vw < 768;
    el.classList.toggle('is-v', V);
    OPEN = V ? 18 : 24;
    /* Phones pin for only ~10svh (owner decision 2026-12-19: 110svh, no
       dead scroll before booking), so the cut starts while the block is
       still coming up: from its top a quarter up the screen to the end of
       the pin. */
    var p = V
      ? Math.min(1, Math.max(0, (vh * 0.75 - r.top) / (vh * 0.75 + r.height - vh)))
      : Math.min(1, Math.max(0, -r.top / (r.height - vh)));
    var w = sc.offsetWidth, h = sc.offsetHeight, blade = w * 0.5;
    var L = V ? vh : vw;                                        /* length of the cut */
    var e1 = ease(seg(p, 0, .28)), e2 = seg(p, .28, .60), e3 = ease(seg(p, .66, .95));

    var a = -w * 0.55 + e1 * (L * 0.18 + w * 0.55);           /* pivot: comes in from the start edge */
    a += e2 * L * 0.3;                                          /* ...then forward while cutting */
    var ang = p < .6 ? OPEN - Math.pow(e2, 1.6) * (OPEN - 4) : 0;
    a += e3 * (L + w);                                          /* leaves past the far edge */

    /* the shears turn about their pivot screw, so placing the pivot is enough */
    sc.style.transform = V
      ? 'translate(' + (vw / 2 - PX * w) + 'px,' + (a - PY * h) + 'px) rotate(90deg)'
      : 'translate(' + (a - PX * w) + 'px,' + (-PY * h) + 'px)';
    sc.style.opacity = 1 - seg(p, .8, .95);
    imgs[0].style.transform = 'rotate(' + (-ang) + 'deg)';
    imgs[1].style.transform = 'rotate(' + ang + 'deg) scaleY(-1)';

    /* where the blades cross = how far the cut has gone */
    var cut = (p >= .6 ? L : Math.max(0, a + blade * (1 - ang / OPEN) * 0.95)) + 'px';
    line.style.width = V ? '' : cut;
    line.style.height = V ? cut : '';
    line.style.opacity = 1 - e3;

    /* vertical halves travel further: they are narrow and the reveal sits
       between them; past 100% so no sliver of the cut word stays at the
       screen edges (phone audit PVIS-03) */
    var t = V ? 'translateX(' : 'translateY(', far = V ? 104 : 52;
    top.style.transform = t + (-e3 * far) + '%)';
    bot.style.transform = t + (e3 * far) + '%)';
    /* the reveal stays hidden through the messy in-between frames of the
       split and only fades in once the halves are nearly clear */
    var e4 = ease(seg(p, .85, .97));
    rev.style.opacity = e4; rev.style.transform = 'scale(' + (.92 + .08 * e4) + ')';
    /* the button only takes clicks / focus once the split has opened it up */
    var open = e4 > .6;
    rev.style.pointerEvents = open ? 'auto' : 'none';
    if (open) cta.removeAttribute('tabindex'); else cta.setAttribute('tabindex', '-1');

    if (p >= .6 && !snapped) {
      snapped = true;
      if (navigator.vibrate) navigator.vibrate(35);
      if (flash.animate) flash.animate([{ opacity: .55 }, { opacity: 0 }], { duration: 260, easing: 'ease-out' });
      if (sc.animate) sc.animate([{ scale: '1.04' }, { scale: '1' }], { duration: 220, easing: 'ease-out' });
    } else if (p < .58) snapped = false;
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener('resize', update);
  update();
})();
