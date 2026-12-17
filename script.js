/* ==========================================================================
   CORTÉ STUDIO / landing page rebuilt from the teardown in
   specs/alpatros.md.

   The source runs Motion for ~95% of its animation, GSAP 3.15.0 for the
   intro loader only, and Lenis for smooth scroll. This port keeps GSAP for
   the loader (the chained -= / += offsets and power4.inOut are what sell
   it) and Lenis at the exact source config, and re-implements the Motion
   work in CSS transitions plus one rAF scroll layer. ScrollTrigger is not
   used: the rail and the two sticky-behind-stream sections need a measured
   pixel height written back onto the section, which is plain arithmetic,
   and a second scroll authority would only fight Lenis.
   ========================================================================== */
(function () {
  'use strict';

  var html = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var mqDesk = window.matchMedia('(min-width: 768px)');
  var mqFine = window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 768px)');

  /* ------------------------------------------------------------------
     0.4 SMOOTH SCROLL. Source config, verbatim.
     ------------------------------------------------------------------ */
  var lenis = null;
  if (window.Lenis && !reduced) {
    lenis = new window.Lenis({ lerp: 0.09, smoothWheel: true, wheelMultiplier: 1 });
  }
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);

  /* the single rAF loop: Lenis first, then every scroll-linked reader */
  var scrollTasks = [];
  function onScrollTick(fn) { scrollTasks.push(fn); fn(); }
  function raf(t) {
    if (lenis) lenis.raf(t);
    for (var i = 0; i < scrollTasks.length; i++) scrollTasks[i]();
    requestAnimationFrame(raf);
  }
  requestAnimationFrame(raf);

  /* ------------------------------------------------------------------
     0.7 ROUTE TRANSITION
     ------------------------------------------------------------------ */
  var curtain = document.querySelector('.route-curtain');
  var content = document.querySelector('.route-content');
  requestAnimationFrame(function () {
    curtain.classList.add('is-gone');
    content.classList.add('is-in');
  });

  /* ------------------------------------------------------------------
     0.1 FOOTER REVEAL. margin-bottom on the scrolling content equals the
     measured height of the fixed footer sitting underneath it.
     ------------------------------------------------------------------ */
  var page = document.getElementById('page');
  var foot = document.getElementById('foot');
  if (page && foot && window.ResizeObserver) {
    var ro = new ResizeObserver(function () {
      page.style.marginBottom = foot.offsetHeight + 'px';
    });
    ro.observe(foot);
  }

  /* ------------------------------------------------------------------
     0.6 ENTRANCE WORDMARK. Once per session, landing page only.

     Ported from the Hagi's site intro (hagis/script.js, App.playIntro).
     Each CORTE letter is revealed by a clip-path wipe from inset(100% 0 0 0)
     to inset(0), eased 1 - (1-p)^3, with a 0.1em rise, on the Lottie's own
     layer in-points: frames 3, 7, 11, 14, 19 of an in 3 / out 36 range
     normalise to 0, 0.1212, 0.2424, 0.3333, 0.4848, each letter running 0.42.
     One progress tween drives it: duration 1.5, ease power1.in. The substamp
     text comes up on the source's 0.62 -> 1 ramp; the source's two hairline
     rules are not ported, because the heading this resolves into has none.

     The source's ending (fly up, scale 1.5, delete the plate) is replaced by
     a positional handoff. The flying element is a clone of the real hero
     <h1>, so it carries the heading's own classes, type and proportions, and
     a uniform scale keeps every internal proportion right. The flight is a
     live FLIP: every frame it re-reads the resting heading's rect and
     interpolates position, size and scale towards it, so a late font swap, a
     resize or a reflow cannot leave it off its mark. At progress 1 the
     clone's box IS the heading's box; the real <h1> is switched on and the
     overlay removed in the same tick, so the red E never doubles.
     ------------------------------------------------------------------ */
  var intro = document.getElementById('intro');
  var heroRoot = document.querySelector('.hero');
  var introDone = false;

  function releaseHero() {
    if (heroRoot) heroRoot.classList.add('hero-ready');
  }
  function endIntro() {
    if (introDone) return;
    introDone = true;
    if (intro) {
      intro.classList.remove('is-live');
      if (intro.parentNode) intro.parentNode.removeChild(intro);
    }
    html.style.overflow = '';
    if (lenis) lenis.start();
  }

  /* The entrance plays on every load, by client instruction. The former
     once-per-session gate and its ?intro=play override are both gone. */
  var alreadyPlayed = false;

  /* the hero ships two separate trees; only one of them is laid out */
  var heroTitle = null;
  if (heroRoot) {
    var candidates = heroRoot.querySelectorAll('.hero__title');
    for (var ci = 0; ci < candidates.length; ci++) {
      if (candidates[ci].getClientRects().length) { heroTitle = candidates[ci]; break; }
    }
  }

  if (reduced || alreadyPlayed || !window.gsap || !intro || !heroTitle) {
    /* Interior routes land here too: they carry the #intro stub and no GSAP,
       and they have no .hero, so nothing below this ever runs for them. */
    if (intro) intro.style.display = 'none';
    introDone = true;
    if (reduced) releaseHero();                 /* at rest on first paint */
    else requestAnimationFrame(releaseHero);
  } else {
    var gsap = window.gsap;
    intro.classList.add('is-live');
    html.style.overflow = 'hidden';
    if (lenis) lenis.stop();
    heroRoot.classList.add('is-handoff');

    var flip = heroTitle.cloneNode(true);
    flip.removeAttribute('id');
    flip.removeAttribute('aria-label');
    flip.setAttribute('aria-hidden', 'true');
    flip.classList.add('intro__flip');
    Array.prototype.forEach.call(flip.querySelectorAll('[data-hero]'), function (el) {
      el.removeAttribute('data-hero');
    });

    /* split the wordmark so each letter can carry its own wipe */
    var flipWord = flip.querySelector('.hero__word');
    var flipSub = flip.querySelector('.hero__sub');
    var letters = [];
    if (flipWord) {
      var glyphs = ['C', 'O', 'R', 'T', 'É'];
      flipWord.textContent = '';
      for (var gi = 0; gi < glyphs.length; gi++) {
        var span = document.createElement('span');
        span.className = gi === 4 ? 'il wordmark__accent' : 'il';
        span.textContent = glyphs[gi];
        flipWord.appendChild(span);
        letters.push(span);
      }
    }
    if (flipSub) flipSub.style.opacity = '0';

    var starts = [0, 0.1212, 0.2424, 0.3333, 0.4848];
    var letterDur = 0.42;

    function renderWord(t) {
      for (var i = 0; i < letters.length; i++) {
        var p = clamp((t - (starts[i] || 0)) / letterDur, 0, 1);
        var e = 1 - Math.pow(1 - p, 3);
        var l = letters[i];
        if (p >= 1) {
          /* drop the clip entirely at rest: the letter must be the heading's
             letter, not a clipped copy of it */
          l.style.clipPath = 'none';
          l.style.webkitClipPath = 'none';
          l.style.transform = 'none';
        } else {
          var ins = 'inset(' + ((1 - e) * 100).toFixed(3) + '% 0 0 0)';
          l.style.clipPath = ins;
          l.style.webkitClipPath = ins;
          l.style.transform = 'translateY(' + ((1 - e) * 0.1).toFixed(4) + 'em)';
        }
      }
      if (flipSub) flipSub.style.opacity = clamp((t - 0.62) / 0.38, 0, 1);
    }

    /* The mark enters at the source's own entrance size. The Hagi's intro
       lockup is 5.5vw of the viewport on desktop and 14vw on mobile, against
       a hero word of 16vw / 26vw here, so the mark reads at 0.344 / 0.538 of
       its resting size and grows into the heading. */
    function entryScale() { return mqDesk.matches ? 5.5 / 16 : 14 / 26; }

    var flight = { v: 0 };
    function placeFlip() {
      var r = heroTitle.getBoundingClientRect();
      var p = flight.v;
      var s0 = entryScale();
      var s = s0 + (1 - s0) * p;
      var x0 = (window.innerWidth - r.width * s0) / 2;
      var y0 = (window.innerHeight - r.height * s0) / 2;
      var x = x0 + (r.left - x0) * p;
      var y = y0 + (r.top - y0) * p;
      flip.style.width = r.width + 'px';
      flip.style.transform =
        'translate3d(' + x.toFixed(3) + 'px,' + y.toFixed(3) + 'px,0) scale(' + s.toFixed(6) + ')';
    }

    intro.appendChild(flip);
    renderWord(0);
    placeFlip();

    var ground = document.getElementById('intro-ground');
    var state = { progress: 0 };

    function land() {
      renderWord(1);
      flight.v = 1;
      placeFlip();
      /* one tick: the heading appears exactly where the clone is, the clone
         and its plate leave the document */
      heroRoot.classList.remove('is-handoff');
      heroRoot.classList.add('is-landed');
      releaseHero();
      endIntro();
    }

    var introTl = gsap.timeline({ onComplete: land });
    introTl.to(state, {
      progress: 1, duration: 1.5, ease: 'power1.in',
      onUpdate: function () { renderWord(state.progress); }
    }, 0);
    introTl.to(flight, {
      v: 1, duration: 2.5, ease: 'expo.inOut',
      onUpdate: placeFlip
    }, 1.0);
    if (ground) introTl.to(ground, { autoAlpha: 0, duration: 1.7, ease: 'power2.inOut' }, 1.05);

    window.addEventListener('resize', function () { if (!introDone) placeFlip(); });
  }

  /* ------------------------------------------------------------------
     HERO POINTER PARALLAX. y and rotateX from pointer position.
     ------------------------------------------------------------------ */
  var tilt = document.getElementById('hero-tilt');
  if (tilt && !reduced && mqFine.matches) {
    window.addEventListener('pointermove', function (e) {
      /* the entrance wordmark is flying at the heading's resting box; letting
         the tilt move that box under it would fight the handoff */
      if (!introDone) return;
      var p = e.clientY / window.innerHeight - 0.5;
      tilt.style.transform = 'translateY(' + (-p * 28) + 'px) rotateX(' + (-p * 6) + 'deg)';
    }, { passive: true });
  }

  /* ------------------------------------------------------------------
     0.3 CUSTOM CURSOR
     ------------------------------------------------------------------ */
  if (mqFine.matches && !reduced) {
    html.classList.add('cursor-hidden');
    var cur = document.getElementById('cursor');
    var curLabel = document.getElementById('cursor-label');
    var px = -100, py = -100, lastEl = null;

    function applyTarget(el) {
      if (el === lastEl) return;
      lastEl = el;
      var labelled = el && el.closest ? el.closest('[data-cursor]') : null;
      var invert = el && el.closest ? el.closest('[data-cursor-invert]') : null;
      var interactive = el && el.closest ? el.closest('a, button, [role="button"]') : null;
      cur.classList.toggle('is-label', !!labelled);
      cur.classList.toggle('is-hover', !labelled && !!interactive);
      cur.classList.toggle('is-invert', !!invert);
      if (labelled) curLabel.textContent = labelled.getAttribute('data-cursor');
    }

    window.addEventListener('pointermove', function (e) {
      px = e.clientX; py = e.clientY;
      cur.style.setProperty('--cx', px + 'px');
      cur.style.setProperty('--cy', py + 'px');
      applyTarget(e.target);
    }, { passive: true });

    /* re-resolve under a stationary pointer while the page moves */
    onScrollTick(function () {
      if (px < 0) return;
      applyTarget(document.elementFromPoint(px, py));
    });
  }

  /* ------------------------------------------------------------------
     0.5 SCROLL PROGRESS + BACK TO TOP
     ------------------------------------------------------------------ */
  var bar = document.getElementById('progress');
  var totop = document.getElementById('totop');
  onScrollTick(function () {
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var p = max > 0 ? clamp(window.scrollY / max, 0, 1) : 0;
    bar.style.transform = 'scaleX(' + p + ')';
    totop.classList.toggle('is-on', window.scrollY > 0.9 * window.innerHeight);
  });
  totop.addEventListener('click', function () {
    if (lenis) lenis.scrollTo(0, { duration: 1.1 });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  /* ------------------------------------------------------------------
     0.8 FULLSCREEN MENU OVERLAY
     ------------------------------------------------------------------ */
  var menu = document.getElementById('menu-overlay');
  var menuImg = document.getElementById('menu-img');
  var openers = document.querySelectorAll('[data-menu-open]');

  /* A real modal (2026-12-17, mirrors script-v2.js): while the menu is open
     everything behind it is inert, focus starts on the close button, Tab
     stays inside, and on close focus goes back to the opener. */
  var menuBehind = ['.route-content', '#peek', '#totop'];
  var menuOpener = null;
  function setBehindInert(on) {
    menuBehind.forEach(function (sel) {
      var el = document.querySelector(sel);
      if (!el) return;
      if (on) el.setAttribute('inert', ''); else el.removeAttribute('inert');
    });
  }
  function openMenu(e) {
    menuOpener = (e && e.currentTarget) || document.activeElement;
    menu.hidden = false;
    requestAnimationFrame(function () { menu.classList.add('is-open'); });
    for (var i = 0; i < openers.length; i++) openers[i].setAttribute('aria-expanded', 'true');
    if (lenis) lenis.stop();
    html.style.overflow = 'hidden';
    setBehindInert(true);
    var c = menu.querySelector('.menuov__close');
    if (c) c.focus({ preventScroll: true });
  }
  function closeMenu(returnFocus) {
    menu.classList.remove('is-open');
    for (var i = 0; i < openers.length; i++) openers[i].setAttribute('aria-expanded', 'false');
    if (lenis && introDone) lenis.start();
    html.style.overflow = '';
    setBehindInert(false);
    if (returnFocus !== false && menuOpener && menuOpener.focus) menuOpener.focus({ preventScroll: true });
    menuOpener = null;
    setTimeout(function () { if (!menu.classList.contains('is-open')) menu.hidden = true; }, 600);
  }
  for (var oi = 0; oi < openers.length; oi++) openers[oi].addEventListener('click', openMenu);
  var closer = menu.querySelector('[data-menu-close]');
  if (closer) closer.addEventListener('click', function () { closeMenu(); });
  document.addEventListener('keydown', function (e) {
    if (!menu.classList.contains('is-open')) return;
    if (e.key === 'Escape') { closeMenu(); return; }
    if (e.key === 'Tab') {
      var f = menu.querySelectorAll('a[href], button:not([disabled])');
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  menu.querySelectorAll('[data-menu-link]').forEach(function (a) {
    a.addEventListener('click', function () { closeMenu(); });
  });
  menu.querySelectorAll('[data-menu-img]').forEach(function (a) {
    a.addEventListener('mouseenter', function () {
      var src = a.getAttribute('data-menu-img');
      if (!menuImg || menuImg.getAttribute('src') === src) return;
      menuImg.classList.add('is-swapping');
      setTimeout(function () {
        menuImg.setAttribute('src', src);
        menuImg.classList.remove('is-swapping');
      }, 180);
    });
  });

  /* ------------------------------------------------------------------
     ENTRANCE REVEALS
     ------------------------------------------------------------------ */
  document.querySelectorAll('[data-stagger]').forEach(function (wrapEl) {
    var step = parseFloat(wrapEl.getAttribute('data-stagger')) || 0.1;
    var base = parseFloat(wrapEl.getAttribute('data-stagger-delay')) || 0;
    var kids = wrapEl.querySelectorAll('[data-reveal]');
    for (var i = 0; i < kids.length; i++) {
      if (!kids[i].style.getPropertyValue('--d')) {
        kids[i].style.setProperty('--d', (base + i * step).toFixed(3) + 's');
      }
    }
  });

  var revealIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) {
        en.target.classList.add('is-in');
        revealIO.unobserve(en.target);
      }
    });
  }, { rootMargin: '0px 0px -80px 0px', threshold: 0 });
  document.querySelectorAll('[data-reveal]').forEach(function (el) { revealIO.observe(el); });

  /* ------------------------------------------------------------------
     S02 COUNTERS. 1.6s, cubic ease-out, rAF.
     ------------------------------------------------------------------ */
  var countIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      countIO.unobserve(en.target);
      var el = en.target;
      var target = parseFloat(el.getAttribute('data-count-to'));
      var pre = el.getAttribute('data-count-prefix') || '';
      var suf = el.getAttribute('data-count-suffix') || '';
      var t0 = performance.now();
      (function step(now) {
        var t = clamp((now - t0) / 1600, 0, 1);
        var e = 1 - Math.pow(1 - t, 3);
        el.textContent = pre + Math.round(target * e) + suf;
        if (t < 1) requestAnimationFrame(step);
      })(t0);
    });
  }, { rootMargin: '0px 0px -80px 0px' });
  document.querySelectorAll('[data-count-to]').forEach(function (el) { countIO.observe(el); });

  /* ------------------------------------------------------------------
     S05a PINNED HORIZONTAL TEAM RAIL.

     The section's own height is 100vh + railWidth, where railWidth is
     scrollWidth - innerWidth measured at runtime. It is re-measured on
     resize and again after document.fonts.ready, because the display face
     loading late changes the track width. Get this wrong and the rail
     either stops short or overshoots into blank space.
     ------------------------------------------------------------------ */
  var railSection = document.getElementById('rail-section');
  var railTrack = document.getElementById('rail-track');
  var railBar = document.getElementById('rail-bar');
  var railWidth = 0;

  function measureRail() {
    if (!railSection || !railTrack) return;
    if (!mqDesk.matches || reduced) {
      railSection.style.height = '';
      railTrack.style.transform = '';
      railWidth = 0;
      return;
    }
    railTrack.style.transform = 'translate3d(0,0,0)';
    railWidth = Math.max(0, railTrack.scrollWidth - window.innerWidth);
    railSection.style.height = (window.innerHeight + railWidth) + 'px';
    updateRail();
  }
  function updateRail() {
    if (!railSection || !railWidth) return;
    var top = railSection.getBoundingClientRect().top;
    var p = clamp(-top / railWidth, 0, 1);
    railTrack.style.transform = 'translate3d(' + (-p * railWidth) + 'px,0,0)';
    railBar.style.transform = 'scaleX(' + p + ')';
  }
  measureRail();
  onScrollTick(updateRail);
  window.addEventListener('resize', measureRail);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { measureRail(); measureAll(); });
  }
  window.addEventListener('load', function () { measureRail(); measureAll(); });

  /* ------------------------------------------------------------------
     S05b MOBILE TEAM. Sticky title opacity ramp + nearest-card active.
     ------------------------------------------------------------------ */
  var mteam = document.getElementById('mteam');
  var mtitle = document.getElementById('mteam-title');
  var mindex = document.getElementById('mteam-index');
  var msent = document.getElementById('mteam-sentinel');
  var mcards = mteam ? mteam.querySelectorAll('.mcard') : [];
  var mActive = -1;

  onScrollTick(function () {
    if (!mteam || mqDesk.matches) return;
    var vh = window.innerHeight;
    var secTop = mteam.getBoundingClientRect().top;

    /* sticky title fades 1 -> 0.1 */
    var tp = clamp((-secTop - 0.3 * vh) / (0.6 * vh), 0, 1);
    mtitle.style.opacity = String(1 - tp * 0.9);

    /* whole block fades out against the tail sentinel */
    var sTop = msent.getBoundingClientRect().top;
    var fp = clamp((vh - sTop) / (vh * 0.5), 0, 1);
    mteam.style.opacity = String(1 - fp);

    /* nearest card centre to the viewport centre */
    var mid = vh / 2, best = -1, bestD = Infinity;
    for (var i = 0; i < mcards.length; i++) {
      var r = mcards[i].getBoundingClientRect();
      var d = Math.abs(r.top + r.height / 2 - mid);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best !== mActive && best > -1) {
      if (mActive > -1) mcards[mActive].classList.remove('is-active');
      mcards[best].classList.add('is-active');
      mActive = best;
      mindex.textContent = ('0' + (best + 1)).slice(-2);
    }
  });

  /* ------------------------------------------------------------------
     S09 REVIEWS. Wrapper fades against its tail sentinel.
     ------------------------------------------------------------------ */
  var revFade = document.getElementById('rev-fade');
  var revSent = document.getElementById('rev-sentinel');
  onScrollTick(function () {
    if (!revFade || !revSent) return;
    var vh = window.innerHeight;
    var t = revSent.getBoundingClientRect().top;
    var p = clamp((vh - t) / (vh * 0.5), 0, 1);
    revFade.style.opacity = String(1 - p);
  });

  /* ------------------------------------------------------------------
     S06 MOBILE PORTFOLIO. Two counter-parallax columns.
     ------------------------------------------------------------------ */
  var workMob = document.getElementById('work-mob');
  var workCols = workMob ? workMob.querySelectorAll('[data-parallax]') : [];
  onScrollTick(function () {
    if (!workMob || mqDesk.matches || reduced) return;
    var vh = window.innerHeight;
    var r = workMob.getBoundingClientRect();
    var p = clamp((vh - r.top) / (vh + r.height), 0, 1);
    for (var i = 0; i < workCols.length; i++) {
      var amp = parseFloat(workCols[i].getAttribute('data-parallax'));
      workCols[i].style.transform = 'translate3d(0,' + (amp - p * amp * 2) + 'px,0)';
    }
  });

  /* ------------------------------------------------------------------
     S07 SERVICES ACCORDION. One row open at a time, reset to 0 whenever
     the section re-enters view.
     ------------------------------------------------------------------ */
  var acc = document.getElementById('acc');
  if (acc) {
    var accItems = acc.querySelectorAll('.acc__item');
    function openAcc(idx) {
      for (var i = 0; i < accItems.length; i++) {
        var on = i === idx;
        accItems[i].classList.toggle('is-open', on);
        var btn = accItems[i].querySelector('.acc__head');
        btn.setAttribute('aria-expanded', on ? 'true' : 'false');
        btn.setAttribute('data-cursor', on ? 'Затвори' : 'Отвори');
      }
    }
    accItems.forEach(function (item, i) {
      item.querySelector('.acc__head').addEventListener('click', function () {
        openAcc(item.classList.contains('is-open') ? -1 : i);
      });
      var body = item.querySelector('.acc__body');
      body.addEventListener('click', function (e) {
        if (e.target.closest('a')) return;
        openAcc(-1);
      });
    });
    new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) openAcc(0); });
    }, { threshold: 0.25 }).observe(document.getElementById('menu-section'));
  }

  /* ------------------------------------------------------------------
     S11 FAQ. One item open at a time.
     ------------------------------------------------------------------ */
  var faq = document.getElementById('faq');
  if (faq) {
    var faqItems = faq.querySelectorAll('.faq__item');
    faqItems.forEach(function (item, i) {
      item.querySelector('.faq__q').addEventListener('click', function () {
        var willOpen = !item.classList.contains('is-open');
        faqItems.forEach(function (it) {
          it.classList.remove('is-open');
          it.querySelector('.faq__q').setAttribute('aria-expanded', 'false');
        });
        if (willOpen) {
          item.classList.add('is-open');
          item.querySelector('.faq__q').setAttribute('aria-expanded', 'true');
        }
      });
    });
  }

  /* The S14 contact form was removed by client instruction. Its controller
     went with it; the map below is the only thing left in that section. */

  /* ------------------------------------------------------------------
     S14 MAP. The Google Maps iframe is replaced by a hand-built street
     plan drawn in the Corté ground ramp: no API key, no third-party
     frame, and it carries the same visual weight in the 4:5 panel.
     The plan is invented. It is not centred on any real coordinates and
     carries no real street names; the labels are placeholders pending
     the client's real address.
     The marker is the only red on this screen: an active location is a
     live state. It is deliberately not animated, because the brand
     forbids looping the red glow.
     ------------------------------------------------------------------ */
  function buildMap() {
    var W = 400, H = 500, s = [];
    s.push('<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid slice" role="presentation">');
    s.push('<rect width="' + W + '" height="' + H + '" fill="#080706"/>');

    /* blocks: the streets are the void showing between them */
    var xs = [-10, 62, 134, 206, 278, 350], ys = [-10, 58, 126, 194, 262, 330, 398, 466];
    var g = 9;
    for (var r = 0; r < ys.length - 1; r++) {
      for (var c = 0; c < xs.length - 1; c++) {
        var bx = xs[c] + g, by = ys[r] + g;
        var bw = xs[c + 1] - xs[c] - g, bh = ys[r + 1] - ys[r] - g;
        var tone = (r + c) % 3 === 0 ? '#1C1816' : '#14110F';
        s.push('<rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh + '" fill="' + tone + '"/>');
      }
    }
    /* a park, and a boulevard cutting the grid on the diagonal */
    s.push('<rect x="215" y="135" width="63" height="59" fill="#25201D"/>');
    s.push('<path d="M-20 430 L 420 80" stroke="#322B27" stroke-width="13" fill="none"/>');
    s.push('<path d="M-20 430 L 420 80" stroke="#443B35" stroke-width="1" stroke-dasharray="6 8" fill="none"/>');
    s.push('<path d="M0 262 H400" stroke="#322B27" stroke-width="11" fill="none"/>');
    s.push('<path d="M206 0 V500" stroke="#322B27" stroke-width="11" fill="none"/>');

    /* street labels: placeholders, no real street names */
    var lbl = 'font-family=\'JetBrains Mono, monospace\' font-size="7" letter-spacing="1.2" fill="#726D71"';
    s.push('<text x="12" y="258" ' + lbl + '>УЛИЦА ПРЕДСТОИ</text>');
    s.push('<text x="212" y="60" ' + lbl + ' transform="rotate(90 212 60)">АЛЕЯ ПРЕДСТОИ</text>');
    s.push('<text x="228" y="170" ' + lbl + '>ПАРК</text>');
    s.push('<text x="250" y="392" ' + lbl + ' transform="rotate(-38.5 250 392)">БУЛЕВАРД ПРЕДСТОИ</text>');

    /* the marker */
    s.push('<circle cx="150" cy="318" r="26" fill="rgba(197,15,30,0.10)"/>');
    s.push('<circle cx="150" cy="318" r="15" fill="rgba(197,15,30,0.18)"/>');
    s.push('<path d="M150 304 v22" stroke="#A60308" stroke-width="2"/>');
    s.push('<circle cx="150" cy="302" r="6" fill="#EE000A"/>');
    s.push('<circle cx="150" cy="326" r="2" fill="#A60308"/>');
    s.push('<text x="150" y="352" text-anchor="middle" font-family=\'JetBrains Mono, monospace\' font-size="9" letter-spacing="2.4" fill="#EDEAE1">CORTÉ STUDIO</text>');
    s.push('<text x="150" y="366" text-anchor="middle" font-family=\'JetBrains Mono, monospace\' font-size="7" letter-spacing="1.6" fill="#84837F">ЛОКАЦИЯТА ПРЕДСТОИ</text>');

    /* scale bar */
    s.push('<path d="M20 478 h44" stroke="#84837F" stroke-width="1"/>');
    s.push('<path d="M20 474 v8 M64 474 v8" stroke="#84837F" stroke-width="1"/>');
    s.push('<text x="70" y="481" font-family=\'JetBrains Mono, monospace\' font-size="7" fill="#84837F">100 М</text>');
    s.push('</svg>');
    return s.join('');
  }
  ['map-desk', 'map-mob'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.innerHTML = buildMap();
  });

  /* ------------------------------------------------------------------
     S10 EMBEDDED BOOKING WIZARD. Six steps, entirely client side.
     ------------------------------------------------------------------ */
  /* Prices are in lev. The figures the Latin build carried belonged to a
     price list in another currency and do not transfer: the numbers below
     are set for this market, not converted. Priced-on-request stays null. */
  var SERVICES = [
    { n: 'Коса, брада и измиване', p: 70, d: 'Подстрижка, оформяне на брада и измиване, пълна грижа в едно посещение.' },
    { n: 'Подстрижка', p: 55, d: 'Персонална подстрижка и стилизиране, скроени по лицето ти.' },
    { n: 'Оформяне на брада', p: 30, d: 'Оформяне на брадата с чист, остър финиш с бръснач.' },
    { n: 'Черно боядисване', p: 45, d: 'Естествено изглеждащо черно за коса или брада.' },
    { n: 'Боядисване, начална цена', p: null, d: 'Професионално боядисване; цената зависи от цвета и дължината.' },
    { n: 'Маска за лице', p: 20, d: 'Почистваща и възстановяваща маска за кожата.' },
    { n: 'Терапия за лице', p: 70, d: 'Пълна процедура с почистване, ексфолиация и хидратация.' },
    { n: 'Кола маска за лице', p: 25, d: 'Бърза и гладка епилация в областта на лицето.' },
    { n: 'Плитки', p: null, d: 'Плитки по поръчка, съобразени със стила ти.' }
  ];
  /* Barber names are invented, matched to the source names character for
     character so the horizontal rail measures identically. */
  var BARBERS = [
    { n: 'Свободен барбер', d: 'Ще те поеме първият свободен майстор в този час.', img: null },
    { n: 'Гьокай', d: 'Основател и барбер', img: 'assets/barber-01.jpg' },
    { n: 'Александър', d: 'Основател и барбер', img: 'assets/barber-02.jpg' }
  ];
  var SLOTS = ['11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00'];
  var DAYNAMES = ['нед', 'пон', 'вто', 'сря', 'чет', 'пет', 'съб'];
  var STEPS = ['Услуга', 'Барбер', 'Дата', 'Час', 'Данни', 'Обобщение'];

  /* Lev, formatted bg-BG: space thousands separator, symbol trailing the
     figure. The previous locale tag and currency sign left with the previous
     price list, which was denominated in another currency entirely. */
  var money = function (v) { return v.toLocaleString('bg-BG') + ' лв.'; };
  var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); };

  var stage = document.getElementById('book-stage');
  var stepEls = document.querySelectorAll('#book-steps .book__step');
  var nextBtn = document.getElementById('book-next');
  var backBtn = document.getElementById('book-back');
  var sumBox = document.getElementById('book-sum');
  var mobSumBox = document.getElementById('book-mobsum-body');
  var mobSumVal = document.getElementById('book-mobsum-val');
  var mobSum = document.getElementById('book-mobsum');

  var S = { step: 0, services: [], barber: -1, date: null, time: null, name: '', phone: '', note: '', consent: false, otp: false, done: false };
  var days = [];
  (function () {
    var d = new Date(); d.setHours(0, 0, 0, 0);
    for (var i = 0; i < 7; i++) {
      var x = new Date(d.getTime() + (i + 1) * 86400000);
      days.push({ date: x, closed: x.getDay() === 0 });
    }
  })();

  function fmtDate(d) { return DAYNAMES[d.getDay()] + ' ' + d.getDate() + '.' + ('0' + (d.getMonth() + 1)).slice(-2); }

  function total() {
    var t = 0, wa = false;
    S.services.forEach(function (i) { if (SERVICES[i].p == null) wa = true; else t += SERVICES[i].p; });
    return { t: t, wa: wa };
  }

  function renderSummary() {
    var rows = [];
    if (S.services.length) rows.push(['Услуга', S.services.map(function (i) { return SERVICES[i].n; }).join(', ')]);
    if (S.barber > -1) rows.push(['Барбер', BARBERS[S.barber].n]);
    if (S.date) rows.push(['Дата', fmtDate(S.date)]);
    if (S.time) rows.push(['Час', S.time]);
    if (S.name) rows.push(['Име и фамилия', S.name]);
    if (S.phone) rows.push(['Телефон', S.phone]);
    if (S.note) rows.push(['Бележка', S.note]);
    var h = '';
    if (!rows.length) {
      h = '<p class="book__empty">Още няма избор.</p>';
      mobSumVal.textContent = 'Още няма избор';
    } else {
      rows.forEach(function (r) {
        h += '<div class="book__sumrow"><span class="book__sumk">' + esc(r[0]) + '</span><span class="book__sumv">' + esc(r[1]) + '</span></div>';
      });
      var tt = total();
      if (S.services.length) {
        h += '<div class="book__sumrow book__sumtotal"><span class="book__sumk">Общо</span><span class="book__sumv">' +
          (tt.t ? money(tt.t) : '') + (tt.wa ? (tt.t ? ' + ' : '') + 'по WhatsApp' : '') + '</span></div>';
      }
      mobSumVal.textContent = rows.length + ' избрани';
    }
    sumBox.innerHTML = h;
    mobSumBox.innerHTML = h;
  }

  function canAdvance() {
    if (S.done) return true;
    switch (S.step) {
      case 0: return S.services.length > 0;
      case 1: return S.barber > -1;
      case 2: return !!S.date;
      case 3: return !!S.time;
      case 4: return !!(S.name && S.phone && S.consent && S.otp);
      case 5: return true;
    }
    return false;
  }

  function paintChrome() {
    for (var i = 0; i < stepEls.length; i++) {
      stepEls[i].classList.toggle('is-done', i < S.step);
      stepEls[i].classList.toggle('is-now', i === S.step);
    }
    nextBtn.disabled = !canAdvance();
    nextBtn.firstChild.nodeValue = S.step === 5 ? 'Потвърди часа ' : 'Напред ';
    nextBtn.style.display = S.done ? 'none' : '';
    backBtn.classList.toggle('is-on', S.step > 0 && !S.done);
    renderSummary();
  }

  function render() {
    var h = '';
    if (S.done) {
      h = '<div class="book__ok"><h3>Часът ти е потвърден</h3>' +
        '<p class="book__note">' + esc(fmtDate(S.date) + ', ' + S.time + ', при ' + BARBERS[S.barber].n) + '</p>' +
        '<div class="priv__ctarow" style="justify-content:center;margin-top:20px">' +
        '<button type="button" class="pill pill--outline pill--xs" data-act="ics">Добави в календара</button>' +
        '<button type="button" class="pill pill--outline pill--xs" data-act="new">Нова резервация</button></div>' +
        '<p class="book__note"><a class="form__link" href="#randevu">Управлявай резервацията</a></p></div>';
    } else if (S.step === 0) {
      h = '<h2 class="book__h">Избери услуга</h2><p class="book__hint">Можеш да избереш повече от една услуга.</p><div class="book__opts">';
      SERVICES.forEach(function (s, i) {
        var sel = S.services.indexOf(i) > -1;
        h += '<button type="button" class="book__opt' + (sel ? ' is-sel' : '') + '" data-act="svc" data-i="' + i + '">' +
          '<span class="book__optrow"><span class="book__optname">' + esc(s.n) + '</span>' +
          (s.p == null
            ? '<span class="book__optwa"><svg class="ico ico--14"><use href="#i-message-circle"/></svg> по WhatsApp</span>'
            : '<span class="book__optprice">' + money(s.p) + '</span>') +
          '</span><span class="book__optdesc">' + esc(s.d) + '</span>' +
          '<span class="book__check"><svg class="ico ico--12"><use href="#i-check"/></svg></span></button>';
      });
      h += '</div>';
    } else if (S.step === 1) {
      h = '<h2 class="book__h">Избери барбер</h2><div class="book__opts">';
      BARBERS.forEach(function (b, i) {
        h += '<button type="button" class="book__opt' + (S.barber === i ? ' is-sel' : '') + '" data-act="barber" data-i="' + i + '">' +
          '<span class="book__optwho">' +
          (b.img ? '<span class="book__av"><img src="' + b.img + '" alt=""></span>' : '') +
          '<span><span class="book__optname">' + esc(b.n) + '</span><span class="book__optdesc" style="padding-right:0">' + esc(b.d) + '</span></span></span>' +
          '<span class="book__check"><svg class="ico ico--12"><use href="#i-check"/></svg></span></button>';
      });
      h += '</div>';
    } else if (S.step === 2) {
      h = '<h2 class="book__h">Избери ден</h2><div class="book__days">';
      days.forEach(function (d, i) {
        var sel = S.date && S.date.getTime() === d.date.getTime();
        h += '<button type="button" class="book__day' + (sel ? ' is-sel' : '') + '"' + (d.closed ? ' disabled' : '') +
          ' data-act="day" data-i="' + i + '"><span class="book__dayname">' + DAYNAMES[d.date.getDay()] + '</span>' +
          '<span class="book__daynum">' + d.date.getDate() + '</span></button>';
      });
      h += '</div>';
    } else if (S.step === 3) {
      h = '<h2 class="book__h">Избери час</h2>';
      var full = [2, 5];
      h += '<div class="book__slots">';
      SLOTS.forEach(function (t, i) {
        var busy = full.indexOf(i) > -1;
        h += '<button type="button" class="book__slot' + (S.time === t ? ' is-sel' : '') + '"' + (busy ? ' disabled' : '') +
          ' data-act="slot" data-t="' + t + '">' + t + (busy ? '<span class="book__slotfull">Заето</span>' : '') + '</button>';
      });
      h += '</div>';
    } else if (S.step === 4) {
      h = '<h2 class="book__h">Твоите данни</h2>' +
        '<div class="form" style="margin-top:0">' +
        '<div class="form__field"><label class="form__label" for="b-name">Име и фамилия</label><input class="form__input" id="b-name" value="' + esc(S.name) + '"></div>' +
        '<div class="form__field"><label class="form__label" for="b-phone">Телефон</label><input class="form__input" id="b-phone" inputmode="tel" value="' + esc(S.phone) + '"></div>' +
        '<div class="form__field"><label class="form__label" for="b-note">Бележка (по избор)</label><input class="form__input" id="b-note" value="' + esc(S.note) + '"></div>' +
        '<div class="form__consent"><input type="checkbox" class="consent-check" id="b-consent"' + (S.consent ? ' checked' : '') + '>' +
        '<label for="b-consent" class="form__consent-text">Прочетох <a href="gizlilik.html" class="form__link" target="_blank" rel="noopener">Политиката за поверителност</a> и се съгласявам данните ми да бъдат обработени за целите на резервацията.</label></div>';
      if (S.name && S.phone && S.consent) {
        h += '<div style="border-top:1px solid var(--corte-hairline);padding-top:16px">' +
          '<h2 class="book__h" style="margin-bottom:8px">Потвърди телефона си</h2>' +
          '<p class="book__hint" style="margin-top:0">Въведи 4-цифрения код, който изпратихме на ' + esc(S.phone) + ' в WhatsApp.</p>' +
          '<div style="display:flex;gap:12px;align-items:center">' +
          '<input class="form__input" id="b-otp" inputmode="numeric" maxlength="4" placeholder="0000" style="max-width:120px;font-family:var(--corte-font-mono);letter-spacing:8px">' +
          '<button type="button" class="pill pill--outline pill--xs" data-act="otp">Потвърди</button>' +
          (S.otp ? '<span class="book__optwa" style="color:var(--corte-text-secondary)"><svg class="ico ico--14"><use href="#i-circle-check"/></svg> Потвърден</span>' : '') +
          '</div><p class="book__err" id="b-otperr"></p></div>';
      }
      h += '</div>';
    } else if (S.step === 5) {
      h = '<h2 class="book__h">Обобщение</h2><div class="book__sumbody" id="b-sumcopy"></div>' +
        '<p class="book__note">Всеки час е с продължителност 60 минути. Онлайн не се плаща нищо, плащаш на място.</p>';
    }
    stage.innerHTML = h;
    if (S.step === 5 && !S.done) document.getElementById('b-sumcopy').innerHTML = sumBox.innerHTML;
    paintChrome();
  }

  function swap(fn) {
    stage.classList.add('is-swapping');
    setTimeout(function () { fn(); render(); stage.classList.remove('is-swapping'); }, 180);
  }

  if (stage) {
    /* the source shows a spinner while /api/booking-data is in flight */
    setTimeout(function () { render(); }, 450);

    stage.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var act = b.getAttribute('data-act');
      if (act === 'svc') {
        var i = +b.getAttribute('data-i');
        var k = S.services.indexOf(i);
        if (k > -1) S.services.splice(k, 1); else S.services.push(i);
        render();
      } else if (act === 'barber') { S.barber = +b.getAttribute('data-i'); render(); }
      else if (act === 'day') { S.date = days[+b.getAttribute('data-i')].date; render(); }
      else if (act === 'slot') { S.time = b.getAttribute('data-t'); render(); }
      else if (act === 'otp') {
        var v = (document.getElementById('b-otp').value || '').trim();
        if (/^\d{4}$/.test(v)) { S.otp = true; render(); }
        else document.getElementById('b-otperr').textContent = 'Въведи 4-цифрения код.';
      } else if (act === 'new') {
        S = { step: 0, services: [], barber: -1, date: null, time: null, name: '', phone: '', note: '', consent: false, otp: false, done: false };
        render();
      } else if (act === 'ics') {
        var dt = new Date(S.date);
        dt.setHours(+S.time.slice(0, 2), 0, 0, 0);
        var pad = function (n) { return ('0' + n).slice(-2); };
        var stamp = function (d) { return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + '00Z'; };
        var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'SUMMARY:Час в Corté Studio',
          'DTSTART:' + stamp(dt), 'DTEND:' + stamp(new Date(dt.getTime() + 3600000)),
          'LOCATION:Corté Studio', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
        var a = document.createElement('a');
        a.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics);
        a.download = 'corte-studio.ics';
        a.click();
      }
    });

    stage.addEventListener('input', function (e) {
      var id = e.target.id;
      if (id === 'b-name') S.name = e.target.value;
      else if (id === 'b-phone') S.phone = e.target.value;
      else if (id === 'b-note') S.note = e.target.value;
      else return;
      if ((id === 'b-name' || id === 'b-phone') && S.name && S.phone && S.consent && !S.otp) { render(); return; }
      paintChrome();
    });
    stage.addEventListener('change', function (e) {
      if (e.target.id !== 'b-consent') return;
      S.consent = e.target.checked;
      render();
    });

    nextBtn.addEventListener('click', function () {
      if (!canAdvance()) return;
      if (S.step === 5) { S.done = true; swap(function () {}); return; }
      swap(function () { S.step = Math.min(5, S.step + 1); });
    });
    backBtn.addEventListener('click', function () {
      swap(function () { S.step = Math.max(0, S.step - 1); });
    });
    mobSum.querySelector('.book__mobsum-head').addEventListener('click', function () {
      var on = mobSum.classList.toggle('is-open');
      this.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
  }

  /* ------------------------------------------------------------------
     Inert links, anchor scrolling through Lenis, late re-measure.
     ------------------------------------------------------------------ */
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a');
    if (!a) return;
    if (a.hasAttribute('data-inert')) { e.preventDefault(); return; }
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) !== '#' || href === '#') return;
    var target = document.querySelector(href);
    if (!target) { e.preventDefault(); return; }
    e.preventDefault();
    if (lenis) lenis.scrollTo(target, { duration: 1.1, offset: 0 });
    else target.scrollIntoView();
  });

  function measureAll() {
    if (page && foot) page.style.marginBottom = foot.offsetHeight + 'px';
  }
  measureAll();
  window.addEventListener('resize', measureAll);
})();
