/* Appearance: follows the system setting until the visitor picks one. Loaded in <head> before the stylesheet so nothing flashes.
   The choice is kept in localStorage only when it differs from the system setting, and is never sent anywhere. */
(function () {
  'use strict';
  var root = document.documentElement, KEY = 'fm-theme';
  var sys = window.matchMedia('(prefers-color-scheme: dark)');
  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}
  if (saved === 'dark' || saved === 'light') { root.setAttribute('data-theme', saved); }
  root.classList.add('js');

  function now() { return root.getAttribute('data-theme') || (sys.matches ? 'dark' : 'light'); }
  function sync() {
    var dark = now() === 'dark';
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      b.hidden = false;
      b.querySelector('.vh').textContent = dark ? b.dataset.toLight : b.dataset.toDark;
    });
    document.querySelectorAll('meta[name=theme-color]').forEach(function (m) {
      m.content = root.hasAttribute('data-theme') ? (dark ? '#20222B' : '#F3F4F6') : (/dark/.test(m.media) ? '#20222B' : '#F3F4F6');
    });
  }
  function apply(t) {
    if (t === (sys.matches ? 'dark' : 'light')) {
      root.removeAttribute('data-theme');
      try { localStorage.removeItem(KEY); } catch (e) {}
    } else {
      root.setAttribute('data-theme', t);
      try { localStorage.setItem(KEY, t); } catch (e) {}
    }
    sync();
    window.dispatchEvent(new Event('fm-theme'));
  }
  sys.addEventListener('change', function () { sync(); window.dispatchEvent(new Event('fm-theme')); });

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-theme-toggle]');
    if (!b) { return; }
    var next = now() === 'dark' ? 'light' : 'dark';
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || calm) { apply(next); return; }
    /* the new look opens as a circle from the button */
    var r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    var far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.classList.add('theme-switch');
    var vt = document.startViewTransition(function () { apply(next); });
    vt.ready.then(function () {
      root.animate({ clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + far + 'px at ' + x + 'px ' + y + 'px)'] },
        { duration: 620, easing: 'cubic-bezier(.32, .72, 0, 1)', pseudoElement: '::view-transition-new(root)' });
    }).catch(function () {});
    vt.finished.then(function () { root.classList.remove('theme-switch'); });
  });
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', sync); } else { sync(); }
})();
