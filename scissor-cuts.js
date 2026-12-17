/* Scissor cuts between sections: inserted before the listed sections, each
   runs once when it comes into view. */
(function () {
  var BEFORE = ['#ekibimiz', '#portfoy', '#yorumlar', '#randevu', '#sss', '#iletisim'];
  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SVG =
    '<svg viewBox="0 0 48 24" aria-hidden="true"><defs>' +
      '<linearGradient id="sn-chrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1eee8"/>' +
      '<stop offset=".5" stop-color="#9d998f"/><stop offset="1" stop-color="#55514b"/></linearGradient></defs>' +
    /* piece A: upper blade + lower ring */
    '<g class="snip__a"><path d="M19 10.6 L47 11.7 Q47.6 12 47 12.3 L19 13 Z" fill="url(#sn-chrome)"/>' +
      '<path d="M21 12.4 L12 16.5" stroke="#8f8a82" stroke-width="2.2" stroke-linecap="round"/>' +
      '<ellipse cx="7.5" cy="18" rx="5" ry="4" fill="none" stroke="#c7c3bb" stroke-width="2"/></g>' +
    /* piece B: lower blade + upper ring */
    '<g class="snip__b"><path d="M19 11 L47 11.8 Q47.6 12 47 12.2 L19 13.4 Z" fill="url(#sn-chrome)" opacity=".92"/>' +
      '<path d="M21 11.6 L12 7.5" stroke="#8f8a82" stroke-width="2.2" stroke-linecap="round"/>' +
      '<ellipse cx="7.5" cy="6" rx="5" ry="4" fill="none" stroke="#c7c3bb" stroke-width="2"/></g>' +
    '<circle cx="21" cy="12" r="1.6" fill="#a60308"/></svg>';

  var snips = [];
  BEFORE.forEach(function (sel) {
    var sec = document.querySelector(sel); if (!sec) return;
    var d = document.createElement('div'); d.className = 'snip'; d.setAttribute('aria-hidden', 'true');
    d.innerHTML = '<div class="snip__line"><div class="snip__uncut"></div><div class="snip__cut"></div></div><div class="snip__sc">' + SVG + '</div>';
    sec.parentNode.insertBefore(d, sec);
    snips.push(d);
  });

  function place(d, t, openDeg) {
    var line = d.querySelector('.snip__line'), sc = d.querySelector('.snip__sc');
    var w = line.offsetWidth, tip = sc.offsetWidth * 47 / 48;
    var x = line.offsetLeft + t * w - tip;
    sc.style.setProperty('--sx', x + 'px');
    line.style.setProperty('--cut', (t * 100) + '%');
    d.querySelector('.snip__a').style.transform = 'rotate(' + (-openDeg) + 'deg)';
    d.querySelector('.snip__b').style.transform = 'rotate(' + openDeg + 'deg)';
  }

  function run(d) {
    if (d.dataset.done) return; d.dataset.done = '1';
    if (REDUCED) { d.classList.add('is-done'); place(d, 1, 0); return; }
    d.classList.add('is-run');
    var dur = window.innerWidth < 768 ? 1400 : 2000, snipsN = window.innerWidth < 768 ? 6 : 9, t0 = performance.now();
    (function frame(now) {
      var k = Math.min(1, (now - t0) / dur);
      var t = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;    /* ease in-out */
      /* blades open and snap shut on every snip */
      var ph = (k * snipsN) % 1, open = k >= 1 ? 0 : 18 * Math.sin(Math.PI * Math.min(1, ph / .75));
      place(d, t, open);
      if (k < 1) requestAnimationFrame(frame); else { d.classList.remove('is-run'); d.classList.add('is-done'); }
    })(t0);
  }

  snips.forEach(function (d) { place(d, 0, 10); });
  if (!('IntersectionObserver' in window)) { snips.forEach(run); return; }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { run(e.target); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -30% 0px' });
  snips.forEach(function (d) { io.observe(d); });
  window.addEventListener('resize', function () { snips.forEach(function (d) { if (d.dataset.done) place(d, 1, 0); }); });
})();
