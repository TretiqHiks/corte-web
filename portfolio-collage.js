/* Portfolio collage: entrance, parallax drift and colour-on-centre (touch).
   Each item / word has data-speed: how far it drifts against the scroll
   (fraction of its distance from the viewport centre). Desktop hover colour
   is pure CSS; on touch screens the photo nearest the middle of the screen
   goes to colour (.is-live). */
(function () {
  var root = document.querySelector('.pcoll');
  if (!root) return;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var touch = !window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var items = [].slice.call(root.querySelectorAll('.pcoll__item'));
  var movers = [].slice.call(root.querySelectorAll('[data-speed]'));
  root.classList.add('js');

  /* entrance, once */
  if ('IntersectionObserver' in window && !reduced) {
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target;
        setTimeout(function () { el.classList.add('is-in'); }, (+el.getAttribute('data-i') % 2) * 120);
        io.unobserve(el);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('is-in'); });
  }

  var ticking = false;
  function frame() {
    ticking = false;
    var vh = window.innerHeight, mid = vh / 2, best = null, bestD = Infinity;
    if (!reduced) {
      for (var i = 0; i < movers.length; i++) {
        var el = movers[i], r = el.getBoundingClientRect();
        if (r.bottom < -vh || r.top > vh * 2) continue;
        /* layout position without the current drift */
        var py = parseFloat(el.style.getPropertyValue('--py')) || 0;
        var c = r.top - py + r.height / 2 - mid;
        /* small drift only, so nothing slides into the next block; less again on phones */
        var k = el.classList.contains('pcoll__item') ? 0 : (touch ? 0.12 : 0.25);
        el.style.setProperty('--py', (-c * k * parseFloat(el.getAttribute('data-speed'))).toFixed(1) + 'px');
      }
    }
    if (touch) {
      for (var j = 0; j < items.length; j++) {
        var b = items[j].getBoundingClientRect();
        var d = Math.abs(b.top + b.height / 2 - mid);
        if (b.bottom > 0 && b.top < vh && d < bestD) { bestD = d; best = items[j]; }
      }
      items.forEach(function (el) { el.classList.toggle('is-live', el === best && bestD < vh * 0.3); });
    }
  }
  function req() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  window.addEventListener('scroll', req, { passive: true });
  window.addEventListener('resize', req);
  req();
})();
