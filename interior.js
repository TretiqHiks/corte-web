/* ==========================================================================
   CORTÉ STUDIO / SHARED INTERIOR CHROME, behaviour.
   Loaded AFTER script.js on every interior route. Never on the landing.

   Three jobs, all opt-in per page:
     1. Inject the icon sprite so no interior page has to carry 500 lines of
        inline <symbol>. Contains every symbol index.html defines plus the
        fourteen lucide glyphs the interior tree adds.
     2. Wire the interior header's back button (it is history.back(), not a
        link, exactly as the source has it).
     3. Run the portfolio lightbox, if the page mounts one.

   IT ADDS ALMOST NO SCROLL WORK. The landing's rAF loop in script.js owns
   the progress bar, the cursor and Lenis. The only scroll listener here
   toggles the header's .is-scrolled class (2b).

   NOTE ON THE INTRO LOADER: script.js dereferences #intro without a null
   guard, so every interior page must keep an empty <div class="intro"
   id="intro"></div> stub. Interior pages must NOT load gsap; with
   window.gsap absent script.js takes its safe branch, hides the stub and
   marks the intro done. See INTERIOR-CONTRACT.md.
   ========================================================================== */
(function () {
  'use strict';

  var html = document.documentElement;

  /* ------------------------------------------------------------------
     1. ICON SPRITE
     ------------------------------------------------------------------ */
  var SPRITE = [
    /* --- carried from index.html so interior pages need no inline sprite --- */
    '<symbol id="i-arrow-right" viewBox="0 0 24 24"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></symbol>',
    '<symbol id="i-arrow-left" viewBox="0 0 24 24"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></symbol>',
    '<symbol id="i-arrow-up" viewBox="0 0 24 24"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></symbol>',
    '<symbol id="i-arrow-up-right" viewBox="0 0 24 24"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></symbol>',
    '<symbol id="i-plus" viewBox="0 0 24 24"><path d="M5 12h14"/><path d="M12 5v14"/></symbol>',
    '<symbol id="i-minus" viewBox="0 0 24 24"><path d="M5 12h14"/></symbol>',
    '<symbol id="i-check" viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></symbol>',
    '<symbol id="i-circle-check" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></symbol>',
    '<symbol id="i-star" viewBox="0 0 24 24"><path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/></symbol>',
    '<symbol id="i-phone" viewBox="0 0 24 24"><path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/></symbol>',
    '<symbol id="i-message-circle" viewBox="0 0 24 24"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></symbol>',
    '<symbol id="i-loader" viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></symbol>',
    '<symbol id="i-map-pin" viewBox="0 0 24 24"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></symbol>',
    '<symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></symbol>',
    '<symbol id="i-shield-check" viewBox="0 0 24 24"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></symbol>',
    '<symbol id="i-instagram" viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.6" r=".7" fill="currentColor" stroke="none"/></symbol>',
    /* --- added by the interior tree. lucide geometry, current at build time --- */
    '<symbol id="i-scissors" viewBox="0 0 24 24"><circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/></symbol>',
    '<symbol id="i-crown" viewBox="0 0 24 24"><path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/></symbol>',
    '<symbol id="i-house" viewBox="0 0 24 24"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></symbol>',
    '<symbol id="i-sparkles" viewBox="0 0 24 24"><path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"/><path d="M20 2v4"/><path d="M22 4h-4"/><circle cx="4" cy="20" r="2"/></symbol>',
    '<symbol id="i-lock" viewBox="0 0 24 24"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></symbol>',
    '<symbol id="i-x" viewBox="0 0 24 24"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></symbol>',
    '<symbol id="i-chevron-left" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></symbol>',
    '<symbol id="i-chevron-right" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></symbol>',
    '<symbol id="i-chevron-down" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol>',
    '<symbol id="i-graduation-cap" viewBox="0 0 24 24"><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/></symbol>',
    '<symbol id="i-trending-up" viewBox="0 0 24 24"><path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/></symbol>',
    '<symbol id="i-award" viewBox="0 0 24 24"><path d="m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526"/><circle cx="12" cy="8" r="6"/></symbol>',
    '<symbol id="i-handshake" viewBox="0 0 24 24"><path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/></symbol>',
    '<symbol id="i-search" viewBox="0 0 24 24"><path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/></symbol>'
  ].join('');

  if (!document.getElementById('corte-icons')) {
    var host = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    host.setAttribute('id', 'corte-icons');
    host.setAttribute('width', '0');
    host.setAttribute('height', '0');
    host.setAttribute('aria-hidden', 'true');
    host.setAttribute('focusable', 'false');
    host.setAttribute('style', 'position:absolute');
    host.innerHTML = SPRITE;
    document.body.insertBefore(host, document.body.firstChild);

    /* Any <use> parsed before the symbols existed keeps an unresolved
       reference in some engines. Re-writing the attribute forces the
       shadow tree to rebuild, so icons never come up blank. */
    var uses = document.querySelectorAll('use');
    for (var u = 0; u < uses.length; u++) {
      var h = uses[u].getAttribute('href') || uses[u].getAttribute('xlink:href');
      if (!h) continue;
      uses[u].setAttribute('href', h);
    }
  }

  /* ------------------------------------------------------------------
     2. INTERIOR HEADER BACK BUTTON
     The source uses router.back(). Falling back to the home document
     keeps it useful when the page was opened directly.
     ------------------------------------------------------------------ */
  var backs = document.querySelectorAll('[data-ihead-back]');
  for (var b = 0; b < backs.length; b++) {
    backs[b].addEventListener('click', function () {
      if (window.history.length > 1) window.history.back();
      else window.location.href = this.getAttribute('data-ihead-back') || 'index.html';
    });
  }

  /* 2b. Once the page has scrolled past 40px the header takes the peek-bar
     ground, so the controls stop floating over the photographs. One passive
     listener, a class toggle only. */
  var ihead = document.querySelector('.ihead');
  if (ihead) {
    var iheadTick = false;
    var iheadSync = function () {
      iheadTick = false;
      ihead.classList.toggle('is-scrolled', window.scrollY > 40);
    };
    window.addEventListener('scroll', function () {
      if (!iheadTick) { iheadTick = true; requestAnimationFrame(iheadSync); }
    }, { passive: true });
    iheadSync();
  }

  /* ------------------------------------------------------------------
     3. LIGHTBOX
     Opt-in: mounts only if the page contains #lightbox.
     Items are any [data-lightbox-item] that is currently laid out, so the
     desktop and mobile portfolio trees each feed their own index list
     without the hidden tree polluting it.
     ------------------------------------------------------------------ */
  var box = document.getElementById('lightbox');
  if (box) {
    var frame  = box.querySelector('[data-lightbox-frame]');
    var cap    = box.querySelector('[data-lightbox-cap]');
    var prevEl = box.querySelector('[data-lightbox-prev]');
    var nextEl = box.querySelector('[data-lightbox-next]');
    var closeEl= box.querySelector('[data-lightbox-close]');
    var items = [], idx = -1, opener = null;

    function collect() {
      var all = document.querySelectorAll('[data-lightbox-item]');
      items = [];
      for (var i = 0; i < all.length; i++) {
        if (all[i].offsetParent !== null) items.push(all[i]);
      }
    }

    function paint(swap) {
      var src = items[idx];
      if (!src) return;
      var media = src.querySelector('img, .plate');
      function put() {
        frame.innerHTML = '';
        if (media) {
          var clone = media.cloneNode(true);
          clone.removeAttribute('style');
          frame.appendChild(clone);
        }
        cap.innerHTML = '<b>Стил:</b> ' + (src.getAttribute('data-lb-caption') || '');
      }
      if (swap) {
        frame.classList.add('is-swapping');
        setTimeout(function () { put(); frame.classList.remove('is-swapping'); }, 250);
      } else {
        put();
      }
    }

    function lockScroll(on) {
      html.classList.toggle('lenis-stopped', on);
      html.style.overflow = on ? 'hidden' : '';
    }

    function open(i) {
      collect();
      if (!items.length) return;
      idx = i;
      opener = document.activeElement;
      box.hidden = false;
      paint(false);
      requestAnimationFrame(function () { box.classList.add('is-open'); });
      lockScroll(true);
      if (closeEl) closeEl.focus();
    }
    function close() {
      box.classList.remove('is-open');
      lockScroll(false);
      setTimeout(function () {
        if (!box.classList.contains('is-open')) box.hidden = true;
      }, 260);
      if (opener && opener.focus) opener.focus();
      opener = null;
    }
    function step(d) {
      if (!items.length) return;
      idx = (idx + d + items.length) % items.length;
      paint(true);
    }

    document.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-lightbox-item]') : null;
      if (!t) return;
      collect();
      var i = items.indexOf(t);
      if (i < 0) return;
      e.preventDefault();
      open(i);
    });

    if (closeEl) closeEl.addEventListener('click', close);
    if (prevEl)  prevEl.addEventListener('click', function () { step(-1); });
    if (nextEl)  nextEl.addEventListener('click', function () { step(1); });
    box.addEventListener('click', function (e) {
      if (e.target === box) close();
    });

    document.addEventListener('keydown', function (e) {
      if (box.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      else if (e.key === 'Tab') {
        var f = box.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }
})();
