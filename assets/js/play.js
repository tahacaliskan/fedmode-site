/* Fedmode site v4: the parts you can play with. Loaded only on pages that have a [data-play] element.
   Plate game, "which has more", screen time
   calculator and the live app in a frame. No cookies, no third party; only the daily plate page (data-daily, on
   fedmode.app) keeps today's guesses in the browser. Every game works with the keyboard. */
(function () {
  'use strict';
  var doc = document;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var en = doc.documentElement.lang === 'en';
  var W = JSON.parse((doc.getElementById('play-words') || { textContent: '{}' }).textContent);
  var fmt = function (n) { return Math.round(n).toLocaleString(en ? 'en-US' : 'tr-TR'); };
  var $ = function (sel, el) { return (el || doc).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || doc).querySelectorAll(sel)); };
  var css = function (name) { return getComputedStyle(doc.documentElement).getPropertyValue(name).trim(); };

  function roll(el, to) { /* number that counts to its new value */
    var from = parseInt(el.dataset.v || '0', 10), t0 = performance.now();
    el.dataset.v = to; cancelAnimationFrame(el._r);
    if (reduce) { el.textContent = fmt(to); return; }
    (function f(t) {
      var k = Math.min(1, (t - t0) / 420); k = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(from + (to - from) * k);
      if (k < 1) { el._r = requestAnimationFrame(f); }
    })(t0);
  }

  /* ------------------------------------------------------------ plates: data shared with the app */
  var plates = null;
  function load() {
    plates = plates || fetch('/assets/data/plates.json').then(function (r) { return r.json(); });
    return plates;
  }
  function share(text, btn) {
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) { navigator.share({ text: text }).catch(function () {}); return; }
    var old = btn.textContent;
    navigator.clipboard.writeText(text).then(function () { btn.textContent = W.copied; setTimeout(function () { btn.textContent = old; }, 1600); }, function () {});
  }

  /* same rules as lib/screens/plate_game.dart */
  $$('[data-play=plate]').forEach(function (box) {
    var img = $('[data-dish]', box), dial = $('[data-dial]', box), range = $('input[type=range]', box), val = $('[data-value]', box);
    var go = $('[data-guess]', box), log = $('[data-log]', box), msg = $('[data-msg]', box), end = $('[data-end]', box), ask = $('[data-ask]', box);
    var TRIES = 4, MIN = 50, MAX = 1200, list, index, day, dish, guesses, angle;
    function left() { var n = TRIES - guesses.length; return n + ' ' + (n === 1 && W.tries1 ? W.tries1 : W.tries); }
    /* daily page: one plate a day, the same one as in the app; a reload does not give a second chance */
    var daily = box.hasAttribute('data-daily'), KEY = 'fm-plate';
    function saved() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
    function save(won) {
      var s = saved();
      if (s.day !== day) { s = { day: day, run: s.day === day - 1 && s.won ? s.run || 0 : 0 }; }
      s.g = guesses; s.won = won === true; s.over = won !== undefined;
      if (won === true) { s.run = (s.run || 0) + 1; } else if (won === false) { s.run = 0; }
      try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
      return s;
    }
    function showRun(n) { var el = $('[data-run]', box); if (el) { el.hidden = n < 2; el.textContent = W.run.replace('{n}', n); } }
    var hit = function (g) { return Math.abs(g - dish.kcal) <= Math.max(20, dish.kcal * 0.1); };
    var heat = function (g) { return hit(g) ? 2 : Math.abs(g - dish.kcal) <= dish.kcal * 0.3 ? 1 : 0; };
    function setValue(v, fromDial) {
      v = Math.max(MIN, Math.min(MAX, Math.round(v / 10) * 10));
      range.value = v; val.textContent = fmt(v);
      range.style.setProperty('--p', ((v - MIN) / (MAX - MIN) * 100) + '%');
      range.setAttribute('aria-valuetext', fmt(v) + ' ' + W.kcal);
      if (!fromDial) { angle = (v - 400) * 0.9; }
      dial.style.setProperty('--turn', angle + 'deg');
    }
    function start() {
      dish = list[index]; guesses = [];
      img.src = '/assets/plates/' + dish.id + '.webp'; img.alt = '';
      log.textContent = ''; msg.textContent = ''; end.hidden = true; ask.hidden = false; go.disabled = false;
      box.classList.remove('is-won', 'is-over');
      setValue(400);
    }
    function finish(won) {
      ask.hidden = true; end.hidden = false;
      box.classList.add('is-over'); box.classList.toggle('is-won', won);
      $('[data-result]', end).textContent = won ? W.won : W.lost;
      $('[data-name]', end).textContent = dish[en ? 'en' : 'tr'] + ', ' + dish[en ? 'portionEn' : 'portionTr'];
      $('[data-fact]', end).textContent = dish[en ? 'factEn' : 'factTr'];
      roll($('[data-kcal]', end), dish.kcal);
    }
    function mark(g) {
      var k = heat(g), li = doc.createElement('li'); li.className = 'h' + k;
      li.textContent = fmt(g) + (k === 2 ? '' : ' ' + (g < dish.kcal ? W.more : W.less));
      log.appendChild(li); return k;
    }
    go.addEventListener('click', function () {
      var g = parseInt(range.value, 10), k = mark(g), over;
      guesses.push(g); over = k === 2 || guesses.length >= TRIES;
      if (daily) { showRun(save(over ? k === 2 : undefined).run); }
      if (over) { finish(k === 2); $('[data-share]', end).focus({ preventScroll: true }); return; }
      msg.textContent = left();
    });
    range.addEventListener('input', function () { setValue(parseInt(range.value, 10)); });
    if ($('[data-next]', box)) { $('[data-next]', box).addEventListener('click', function () { index = (index + 5) % list.length; day = null; start(); range.focus({ preventScroll: true }); }); }
    $('[data-share]', box).addEventListener('click', function (e) {
      var dots = guesses.map(function (g) { return ['🟠', '🟡', '🟢'][heat(g)]; }).join('');
      var s = (hit(guesses[guesses.length - 1]) ? guesses.length : 'X') + '/' + TRIES;
      share(W.share_tpl.replace('{n}', day === null ? '' : day).replace('  ', ' ').replace('{s}', s).replace('{d}', dots), e.currentTarget.querySelector('span') || e.currentTarget);
    });
    /* turning the plate turns the number */
    var lastA = null;
    var at = function (e) { var r = dial.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI; };
    dial.addEventListener('pointerdown', function (e) { if (ask.hidden) { return; } lastA = at(e); dial.setPointerCapture(e.pointerId); dial.classList.add('is-held'); e.preventDefault(); });
    dial.addEventListener('pointermove', function (e) {
      if (lastA === null) { return; }
      var a = at(e), d = a - lastA; if (d > 180) { d -= 360; } if (d < -180) { d += 360; }
      lastA = a;
      var want = 400 + (angle + d) / 0.9;
      if (want < MIN || want > MAX) { return; }
      angle += d; setValue(want, true);
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { dial.addEventListener(n, function () { lastA = null; dial.classList.remove('is-held'); }); });
    var boot = function () {
      load().then(function (d) {
        list = d.dishes;
        var now = new Date();
        day = Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2026, 11, 8)) / 864e5);
        index = (((day * 7 + 3) % list.length) + list.length) % list.length;
        start(); box.classList.add('is-ready');
        var s = daily ? saved() : {};
        if (s.day === day && s.g) {
          guesses = s.g; guesses.forEach(mark); showRun(s.run);
          if (s.over) { finish(s.won); } else { msg.textContent = left(); }
        }
      }).catch(function () {});
    };
    new IntersectionObserver(function (e, o) { if (e[0].isIntersecting) { o.disconnect(); boot(); } }, { rootMargin: '600px' }).observe(box);
  });

  /* ------------------------------------------------------------ which has more */
  $$('[data-play=duel]').forEach(function (box) {
    var q = $('[data-q]', box), btns = $$('[data-side]', box), score = $('[data-score]', box), say = $('[data-say]', box), next = $('[data-next]', box);
    var kinds = ['kcal', 'protein', 'fat', 'fiber'], list, pair, kind, n = 0, turn = 0, used = [];
    function deal() {
      var a, b, tries = 0;
      kind = kinds[turn % kinds.length]; turn++;
      do {
        a = list[Math.floor(Math.random() * list.length)]; b = list[Math.floor(Math.random() * list.length)]; tries++;
      } while ((a === b || Math.abs(a[kind] - b[kind]) < Math.max(3, Math.max(a[kind], b[kind]) * 0.22) || used.indexOf(a.id + b.id) >= 0) && tries < 400);
      used.push(a.id + b.id);
      pair = [a, b]; q.textContent = W.duel_q[kind]; say.textContent = ''; next.hidden = true;
      btns.forEach(function (el, i) {
        el.disabled = false; el.className = 'duel-side';
        $('img', el).src = '/assets/plates/' + pair[i].id + '.webp';
        $('[data-name]', el).textContent = pair[i][en ? 'en' : 'tr'];
        $('[data-num]', el).textContent = '';
      });
    }
    btns.forEach(function (el, i) {
      el.addEventListener('click', function () {
        var best = pair[0][kind] > pair[1][kind] ? 0 : 1, right = i === best;
        btns.forEach(function (x, j) {
          x.disabled = true; x.classList.add(j === best ? 'is-best' : 'is-less');
          $('[data-num]', x).textContent = fmt(pair[j][kind]) + ' ' + (kind === 'kcal' ? W.kcal : W.g);
        });
        n = right ? n + 1 : 0; score.textContent = n;
        say.textContent = right ? W.duel_right : W.duel_wrong;
        next.hidden = false; next.focus({ preventScroll: true });
      });
    });
    next.addEventListener('click', deal);
    new IntersectionObserver(function (e, o) {
      if (e[0].isIntersecting) { o.disconnect(); load().then(function (d) { list = d.dishes; deal(); box.classList.add('is-ready'); }).catch(function () {}); }
    }, { rootMargin: '600px' }).observe(box);
  });

  /* ------------------------------------------------------------ how many days a year */
  $$('[data-play=calc]').forEach(function (box) {
    var range = $('input[type=range]', box), dayOut = $('[data-daily]', box), days = $('[data-days]', box), back = $('[data-back]', box), dots = $('[data-year]', box);
    for (var i = 0; i < 365; i++) { dots.appendChild(doc.createElement('i')); }
    function upd() {
      var m = parseInt(range.value, 10), d = Math.round(m * 365 / 1440), save = Math.round((m - 60) * 365 / 1440);
      var txt = (m >= 60 ? Math.floor(m / 60) + ' ' + W.cal_h + ' ' : '') + (m % 60 ? (m % 60) + ' ' + W.cal_m : '');
      dayOut.textContent = txt.trim(); range.setAttribute('aria-valuetext', txt.trim());
      range.style.setProperty('--p', ((m - range.min) / (range.max - range.min) * 100) + '%');
      roll(days, d);
      back.textContent = m > 60 ? W.cal_back.replace('{d}', save) : W.cal_low;
      for (var k = 0; k < 365; k++) { dots.children[k].className = k < d ? 'on' : ''; }
    }
    range.addEventListener('input', upd); upd();
  });

  /* ------------------------------------------------------------ the real app in a frame, only after a tap */
  $$('[data-play=app]').forEach(function (box) {
    var btn = $('[data-open-app]', box), slot = $('[data-slot]', box);
    btn.addEventListener('click', function () {
      var f = doc.createElement('iframe');
      f.src = box.dataset.src; f.title = 'Fedmode'; f.setAttribute('allow', 'clipboard-write; web-share');
      box.classList.add('is-loading');
      f.addEventListener('load', function () { setTimeout(function () { box.classList.add('is-on'); }, 900); });
      slot.appendChild(f);
    });
  });
})();
