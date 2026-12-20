/* Fedmode site v3: progressive enhancement only. No cookies, no third-party requests (theme.js keeps the appearance choice).
   Source: 05_website/_build/src/site.js (copied by build.py). Without this file every page still works:
   the menu button is a link to the footer navigation, the waitlist form falls back to mailto,
   the film play button links to the mp4 and all content is visible.
   Motion engine: same set-up as AirviewTR (lib/motion/engine.ts): GSAP + ScrollTrigger, Lenis driven by the
   GSAP ticker ({lerp: 0.1, wheelMultiplier: 1, autoRaf: false}), loaded after first paint, never under
   prefers-reduced-motion, Lenis only on a fine pointer with hover. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduce = mqReduce.matches;
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var lenis = null, ST = null;
  var hdr = doc.querySelector('[data-hdr]');

  /* ------------------------------------------------------------ scroll lock (menu, film) */
  var locks = 0;
  function lockScroll() {
    locks += 1;
    if (locks === 1) { if (lenis) { lenis.stop(); } root.classList.add('is-locked'); }
  }
  function unlockScroll() {
    locks = Math.max(0, locks - 1);
    if (locks === 0) { root.classList.remove('is-locked'); if (lenis) { lenis.start(); } }
  }
  function headerOffset() { return -((hdr ? hdr.offsetHeight : 84) + 16); }

  /* ------------------------------------------------------------ waitlist form */
  var form = doc.querySelector('[data-waitlist]');
  if (form) {
    var msg = form.querySelector('.form-msg');
    var say = function (text, cls) { msg.className = 'form-msg ' + cls; msg.textContent = text; };
    form.addEventListener('submit', function (e) {
      var action = form.getAttribute('data-endpoint') || '';
      var email = form.elements.email.value.trim();
      var t = form.dataset;
      if (form.elements.website && form.elements.website.value) { e.preventDefault(); return; }
      if (action.charAt(0) === '[' || action === '') {
        /* Endpoint not configured yet: hand the request to the mail app */
        e.preventDefault();
        if (!form.checkValidity()) { form.reportValidity(); return; }
        var body = encodeURIComponent(t.mailBody + '\n' + email);
        window.location.href = 'mailto:' + t.mail + '?subject=' + encodeURIComponent(t.mailSubject) + '&body=' + body;
        say(t.msgMail, 'ok');
        return;
      }
      if (!window.fetch || !window.FormData) { return; }
      e.preventDefault();
      if (!form.checkValidity()) { form.reportValidity(); return; }
      var btn = form.querySelector('button[type=submit]');
      btn.disabled = true;
      var fd = new FormData(form); fd.delete('subject'); fd.delete('body');
      fetch(action, { method: 'POST', body: fd, headers: { Accept: 'application/json' } })
        .then(function (r) { if (!r.ok) { throw new Error('http ' + r.status); } form.reset(); say(t.msgOk, 'ok'); })
        .catch(function () { say(t.msgErr, 'err'); })
        .then(function () { btn.disabled = false; });
    });
  }

  /* ------------------------------------------------------------ header condenses after the first 40px (no scroll listener) */
  var sentinel = doc.querySelector('.hdr-sentinel');
  if (hdr && sentinel && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { hdr.classList.toggle('is-condensed', !en[0].isIntersecting); }).observe(sentinel);
  }

  /* ------------------------------------------------------------ full-screen menu (below 1120px) */
  var menu = doc.getElementById('site-menu');
  var toggle = doc.querySelector('[data-menu-open]');
  var fallback = doc.querySelector('.menu-fallback');
  if (menu && toggle) {
    toggle.hidden = false;
    if (fallback) { fallback.hidden = true; }
    var closeBtn = menu.querySelector('[data-menu-close]');
    var outside = [hdr, doc.getElementById('main'), doc.querySelector('.ftr'), doc.querySelector('.skip')];
    var isOpen = false, closeTimer = null;
    var focusables = function () {
      return Array.prototype.filter.call(menu.querySelectorAll('a[href], button:not([disabled])'), function (el) { return el.offsetParent !== null || el === closeBtn; });
    };
    var setInert = function (on) { outside.forEach(function (el) { if (el) { if (on) { el.setAttribute('inert', ''); } else { el.removeAttribute('inert'); } } }); };
    var openMenu = function () {
      if (isOpen) { return; }
      isOpen = true;
      clearTimeout(closeTimer);
      menu.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      lockScroll();
      setInert(true);
      void menu.offsetWidth; /* commit the closed state so the entrance transition runs */
      root.classList.add('menu-open');
      closeBtn.focus();
    };
    var closeMenu = function (restore) {
      if (!isOpen) { return; }
      isOpen = false;
      root.classList.remove('menu-open');
      toggle.setAttribute('aria-expanded', 'false');
      setInert(false);
      unlockScroll();
      closeTimer = setTimeout(function () { menu.hidden = true; }, reduce ? 0 : 520);
      if (restore !== false) { toggle.focus(); }
    };
    toggle.addEventListener('click', openMenu);
    closeBtn.addEventListener('click', function () { closeMenu(); });
    menu.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); closeMenu(); return; }
      if (e.key !== 'Tab') { return; }
      var f = focusables(); if (!f.length) { return; }
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    menu.addEventListener('click', function (e) {
      var a = e.target.closest('a[href]');
      if (!a) { return; }
      var url = new URL(a.href, location.href);
      if (url.pathname === location.pathname && url.hash) { e.preventDefault(); closeMenu(false); scrollToHash(url.hash); }
      else { closeMenu(false); }
    });
    window.matchMedia('(min-width: 1120px)').addEventListener('change', function (m) { if (m.matches) { closeMenu(false); } });
  }

  /* ------------------------------------------------------------ same-page anchors (Lenis when running, native otherwise) */
  var jumpTarget = null, jumpAt = 0;
  function scrollToHash(hash) {
    var id = decodeURIComponent(hash.slice(1));
    var target = id ? doc.getElementById(id) : null;
    if (!target) { return; }
    if (lenis) {
      lenis.scrollTo(target, { offset: headerOffset(), duration: 1, easing: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; } });
    } else {
      target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      jumpTarget = target; jumpAt = Date.now();
    }
    if (history.replaceState) { history.replaceState(null, '', '#' + id); }
    var focusEl = target.matches('form, section, div, main') ? (target.querySelector('input, h2, h3') || target) : target;
    if (!focusEl.hasAttribute('tabindex') && !/^(INPUT|A|BUTTON|TEXTAREA|SELECT)$/.test(focusEl.tagName)) { focusEl.setAttribute('tabindex', '-1'); }
    focusEl.focus({ preventScroll: true });
  }
  doc.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) { return; }
    var a = e.target.closest('a[href*="#"]');
    if (!a || a.closest('.menu') || a.hasAttribute('data-film-jump') || a.hasAttribute('data-film-open')) { return; }
    var url = new URL(a.href, location.href);
    if (url.origin !== location.origin || url.pathname !== location.pathname || !url.hash || url.hash === '#') { return; }
    if (!doc.getElementById(decodeURIComponent(url.hash.slice(1)))) { return; }
    e.preventDefault();
    scrollToHash(url.hash);
  });

  /* ------------------------------------------------------------ film: muted teaser loop + full film in a modal dialog */
  var tallMQ = window.matchMedia('(max-width: 767px) and (orientation: portrait)');
  doc.querySelectorAll('[data-film]').forEach(function (film) {
    var loop = film.querySelector('.film-loop');
    var pauseBtn = film.querySelector('[data-film-pause]');
    var openLink = film.querySelector('[data-film-open]');
    var dlg = film.querySelector('[data-film-dialog]');
    var full = dlg ? dlg.querySelector('.film-full') : null;
    var closeBtn = dlg ? dlg.querySelector('[data-film-close]') : null;
    var userPaused = false, visible = false, loopSrc = '';

    /* teaser: only while visible, never under reduced motion; the source follows the frame shape */
    var syncLoop = function () {
      if (!loop || reduce) { return; }
      var want = tallMQ.matches ? film.dataset.tall : film.dataset.wide;
      if (visible && !userPaused) {
        if (loopSrc !== want) { loopSrc = want; loop.src = want; loop.classList.remove('is-on'); }
        var p = loop.play(); if (p && p.catch) { p.catch(function () {}); }
        if (pauseBtn) { pauseBtn.classList.add('is-on'); }
      } else if (loopSrc) { loop.pause(); }
    };
    if (loop && !reduce) {
      loop.addEventListener('playing', function () { loop.classList.add('is-on'); });
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (en) { visible = en[0].isIntersecting; syncLoop(); }, { threshold: 0.3 }).observe(film);
      }
      tallMQ.addEventListener('change', syncLoop);
    }
    if (pauseBtn && loop) {
      pauseBtn.addEventListener('click', function () {
        userPaused = !userPaused;
        pauseBtn.textContent = userPaused ? pauseBtn.dataset.on : pauseBtn.dataset.off;
        if (userPaused) { loop.pause(); loop.classList.remove('is-on'); } else { syncLoop(); }
      });
    }

    if (!dlg || !full || typeof dlg.showModal !== 'function') { return; } /* no dialog support: the link opens the mp4 */
    var opener = null;
    var openFilm = function (from) {
      opener = from || openLink;
      var tall = tallMQ.matches;
      var src = tall ? full.dataset.tall : full.dataset.wide;
      dlg.classList.toggle('is-tall', tall);
      full.poster = tall ? full.dataset.posterTall : full.dataset.posterWide;
      if (full.getAttribute('src') !== src) { full.src = src; }
      if (loop) { loop.pause(); }
      lockScroll();
      dlg.showModal();
      var p = full.play(); if (p && p.catch) { p.catch(function () {}); }
      closeBtn.focus();
    };
    openLink.addEventListener('click', function (e) { e.preventDefault(); openFilm(openLink); });
    var frameEl = film.querySelector('[data-film-frame]'); /* pointer shortcut; the labelled control sits in the bar below */
    if (frameEl) { frameEl.classList.add('is-openable'); frameEl.addEventListener('click', function () { openFilm(openLink); }); }
    doc.querySelectorAll('[data-film-jump]').forEach(function (j) {
      j.addEventListener('click', function (e) { e.preventDefault(); openFilm(j); });
    });
    closeBtn.addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.classList.contains('film-dlg-in')) { dlg.close(); } });
    dlg.addEventListener('close', function () {
      full.pause();
      unlockScroll();
      syncLoop();
      if (opener) { opener.focus(); }
    });
  });

  /* ------------------------------------------------------------ motion engine (after first paint) */
  if (reduce) { return; }
  var booted = false;
  var events = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'];
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = doc.createElement('script'); s.src = src; s.async = false;
      s.onload = resolve; s.onerror = reject; doc.head.appendChild(s);
    });
  }
  function boot() {
    if (booted) { return; }
    booted = true;
    events.forEach(function (ev) { window.removeEventListener(ev, boot, { passive: true }); });
    var chain = loadScript('/assets/vendor/gsap.min.js').then(function () { return loadScript('/assets/vendor/ScrollTrigger.min.js'); });
    if (fine) { chain = chain.then(function () { return loadScript('/assets/vendor/lenis.min.js'); }); }
    chain.then(init).catch(function () {});
  }
  function init() {
    var gsap = window.gsap; ST = window.ScrollTrigger;
    if (!gsap || !ST) { return; }
    gsap.registerPlugin(ST);
    if (fine && window.Lenis) {
      lenis = new window.Lenis({ lerp: 0.1, wheelMultiplier: 1, autoRaf: false });
      lenis.on('scroll', ST.update);
      gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
      gsap.ticker.lagSmoothing(0);
      if (locks > 0) { lenis.stop(); }
    }
    root.classList.add('js-motion');

    /* reveals: only for elements still below the fold, so nothing that is already on screen blinks */
    var vh = window.innerHeight;
    var pending = Array.prototype.filter.call(doc.querySelectorAll('[data-reveal]'), function (el) { return el.getBoundingClientRect().top > vh * 0.92; });
    if (pending.length) {
      gsap.set(pending, { opacity: 0, y: 20 });
      ST.batch(pending, {
        start: 'top 88%', once: true, interval: 0.1,
        onEnter: function (batch) { gsap.to(batch, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: 0.075, overwrite: true, clearProps: 'transform' }); }
      });
    }

    if (fine) {
      /* the film frame settles to full size as it enters: draws the eye to the film */
      doc.querySelectorAll('.film-frame').forEach(function (frame) {
        if (frame.getBoundingClientRect().top < vh) { return; }
        gsap.fromTo(frame, { scale: 0.95 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: frame, start: 'top bottom', end: 'top 35%', scrub: true } });
      });
    }
    /* the sheet below recedes while the next one slides over it: shows that they are layers of one day */
    var sheets = gsap.utils.toArray('[data-sheet]');
    if (window.matchMedia('(min-width: 900px) and (min-height: 620px)').matches) {
      sheets.forEach(function (sh, i) {
        if (i === sheets.length - 1) { return; }
        gsap.to(sh.querySelector('.sheet-in'), { scale: 0.9, opacity: 0.25, ease: 'none', scrollTrigger: { trigger: sheets[i + 1], start: 'top bottom', end: 'top top', scrub: true } });
      });
    }
    /* the plate turns as you scroll: the same gesture as in the app */
    doc.querySelectorAll('[data-spin]').forEach(function (el) {
      gsap.fromTo(el, { rotation: -50 }, { rotation: 46, ease: 'none', scrollTrigger: { trigger: el.closest('article'), start: 'top bottom', end: 'bottom top', scrub: 0.6 } });
    });
    /* steps are counted while the number comes in */
    doc.querySelectorAll('[data-count]').forEach(function (el) {
      var to = parseInt(el.dataset.count, 10), loc = root.lang === 'en' ? 'en-US' : 'tr-TR', o = { v: 0 };
      if (el.getBoundingClientRect().top < vh) { return; }
      gsap.to(o, { v: to, ease: 'none', onUpdate: function () { el.textContent = Math.round(o.v).toLocaleString(loc); },
        scrollTrigger: { trigger: el.closest('[data-sheet]') || el, start: 'top 75%', end: 'top 8%', scrub: 0.4 } });
    });
    /* the first ScrollTrigger refresh cancels a native smooth scroll that the same tap started: resume it */
    if (!lenis) {
      ST.addEventListener('refresh', function () {
        if (jumpTarget && Date.now() - jumpAt < 2500) { var el = jumpTarget; requestAnimationFrame(function () { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }); }
      });
    }
    doc.addEventListener('toggle', function () { if (lenis) { lenis.resize(); } ST.refresh(); }, true);
    if (doc.fonts && doc.fonts.ready) { doc.fonts.ready.then(function () { ST.refresh(); }); }
  }
  if (fine) {
    var idle = window.requestIdleCallback || function (cb) { return setTimeout(cb, 1500); };
    idle(boot, { timeout: 2500 });
  }
  events.forEach(function (ev) { window.addEventListener(ev, boot, { passive: true, once: true }); });
})();
