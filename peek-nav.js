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

/* Phones: the floating "Запази час" pill (owner decision 2026-12-19, phone
   audit PUX-02). It shows once the hero has scrolled away, whichever way the
   visitor scrolls, and hides while the booking section or the footer is on
   screen (so it never covers the booking UI) and while the menu is open.
   Whether it can show at all (phones only) is decided in CSS. */
(function () {
  var fab = document.getElementById('bookfab');
  if (!fab) return;
  var hero = document.querySelector('.hero');
  var book = document.getElementById('booking');
  var contact = document.getElementById('contact');   /* has its own call/WhatsApp/map; the pill would cover the address */
  var page = document.getElementById('page');
  var menu = document.getElementById('menu-overlay');
  var reveal = null;   /* built by big-snip.js, which loads after this file */
  var ticking = false;
  function update() {
    ticking = false;
    var vh = window.innerHeight;
    var past = hero ? hero.getBoundingClientRect().bottom < vh * 0.15 : window.scrollY > vh;
    var br = book ? book.getBoundingClientRect() : null;
    var inBook = br ? br.top < vh && br.bottom > 0 : false;
    var cr = contact ? contact.getBoundingClientRect() : null;
    var inContact = cr ? cr.top < vh * 0.85 && cr.bottom > 0 : false;
    var footIn = page ? page.getBoundingClientRect().bottom < vh - 1 : false;
    /* the cut's own "Сядай. / Запази час" is showing: one booking button is enough */
    if (!reveal) reveal = document.querySelector('.bigsnip__reveal');
    var rv = reveal ? parseFloat(reveal.style.opacity || '0') > 0.05 && reveal.getBoundingClientRect().bottom > 0 : false;
    var menuOpen = menu ? !menu.hidden && menu.classList.contains('is-open') : false;
    fab.classList.toggle('is-on', past && !inBook && !inContact && !footIn && !menuOpen && !rv);
  }
  function req() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  window.addEventListener('scroll', req, { passive: true });
  window.addEventListener('resize', req);
  if (menu && window.MutationObserver) new MutationObserver(req).observe(menu, { attributes: true, attributeFilter: ['class', 'hidden'] });
  update();
})();
