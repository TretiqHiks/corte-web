/* Clipper scroll-progress: the clipper's position on the right-edge track is
   the page scroll progress. Hair below it, a clean shaved line above it.
   While the page is scrolling it buzzes and drops a few clipped hairs. */
(function () {
  var bar = document.createElement('div');
  bar.className = 'clipbar'; bar.setAttribute('aria-hidden', 'true');
  bar.innerHTML =
    '<div class="clipbar__hair"></div><div class="clipbar__shaved"></div>' +
    '<div class="clipbar__tool"><svg viewBox="0 0 26 60">' +
      '<defs><linearGradient id="cb-chrome" x1="0" x2="1">' +
        '<stop offset="0" stop-color="#5f5b55"/><stop offset=".35" stop-color="#e9e6e0"/>' +
        '<stop offset=".6" stop-color="#a8a49c"/><stop offset="1" stop-color="#4e4a45"/></linearGradient>' +
      '<linearGradient id="cb-steel" x1="0" x2="1"><stop offset="0" stop-color="#3b3834"/>' +
        '<stop offset=".5" stop-color="#9c978f"/><stop offset="1" stop-color="#3b3834"/></linearGradient></defs>' +
      /* cord stub, body, grip grooves, power switch */
      '<path d="M13 0 V5" stroke="#3a3632" stroke-width="2.4" stroke-linecap="round"/>' +
      '<path d="M7 4 H19 Q23 4 23 9 L22 42 Q22 46 18 46 H8 Q4 46 4 42 L3 9 Q3 4 7 4 Z" fill="url(#cb-chrome)"/>' +
      '<path d="M8 26 H18 M8 29 H18 M8 32 H18 M8 35 H18" stroke="rgba(20,17,15,.35)" stroke-width=".8"/>' +
      '<rect x="10.5" y="11" width="5" height="8" rx="2.5" fill="#2a2724"/>' +
      '<rect x="11.5" y="12" width="3" height="3.4" rx="1.5" fill="#a60308"/>' +
      /* blade + teeth (pointing down, toward the hair) */
      '<rect x="2.5" y="46" width="21" height="6" rx="1" fill="url(#cb-steel)"/>' +
      '<path d="M3 52 L4.5 57 L6 52 L7.5 57 L9 52 L10.5 57 L12 52 L13.5 57 L15 52 L16.5 57 L18 52 L19.5 57 L21 52 L22.5 57 L23 52 Z" fill="#cfcbc3"/>' +
    '</svg></div>';
  document.body.appendChild(bar);

  var hair = bar.querySelector('.clipbar__hair'), shaved = bar.querySelector('.clipbar__shaved'), tool = bar.querySelector('.clipbar__tool');
  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lastY = window.scrollY, idle = 0, ticking = false, lastBit = 0;

  function bit(y) {
    if (REDUCED || !bar.animate) return;
    var now = performance.now(); if (now - lastBit < 45) return; lastBit = now;
    var b = document.createElement('i'); b.className = 'clipbar__bit'; b.style.top = y + 'px';
    bar.appendChild(b);
    var dx = -8 - Math.random() * 18, dy = 10 + Math.random() * 26, r = (Math.random() * 200 - 100);
    b.animate([{ transform: 'translate(0,0) rotate(0deg)', opacity: .9 },
               { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(' + r + 'deg)', opacity: 0 }],
              { duration: 650 + Math.random() * 300, easing: 'cubic-bezier(.2,.6,.4,1)' }).onfinish = function () { b.remove(); };
  }

  function update() {
    ticking = false;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    var track = bar.clientHeight, th = tool.offsetHeight;
    var y = p * (track - th);
    tool.style.transform = 'translateY(' + y + 'px)';
    shaved.style.height = y + 'px';
    hair.style.top = (y + th - 4) + 'px';
    bar.classList.toggle('is-on', window.scrollY > 0.6 * window.innerHeight);
    if (Math.abs(window.scrollY - lastY) > 1) {
      bar.classList.add('is-buzz');
      if (window.scrollY > lastY) bit(y + th - 2);   /* only cutting on the way down */
      clearTimeout(idle); idle = setTimeout(function () { bar.classList.remove('is-buzz'); }, 160);
    }
    lastY = window.scrollY;
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener('resize', update);
  update();
})();
