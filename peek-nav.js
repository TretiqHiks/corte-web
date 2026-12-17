/* Scroll-up navigation bar: hidden while scrolling down or inside the
   hero, shown as soon as the visitor scrolls up. */
(function () {
  var bar = document.getElementById('peek');
  if (!bar) return;
  var hero = document.querySelector('.hero');
  var lastY = window.scrollY, ticking = false;
  function update() {
    ticking = false;
    var y = window.scrollY, dy = y - lastY;
    var heroEnd = hero ? hero.offsetHeight * 0.6 : 400;
    if (y < heroEnd) bar.classList.remove('is-on');
    else if (dy < -4) bar.classList.add('is-on');
    else if (dy > 4) bar.classList.remove('is-on');
    if (Math.abs(dy) > 4) lastY = y;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  var top = bar.querySelector('[data-peek-top]');
  if (top) top.addEventListener('click', function (e) {
    e.preventDefault();
    var t = document.getElementById('totop');
    if (t) t.click(); else window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
