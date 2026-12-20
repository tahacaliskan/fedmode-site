/* Fedmode site v3: the parts you can play with. Loaded only on pages that have a [data-play] element.
   Ball pit (same idea as the app: one ball is one minute), day builder, plate game, "which has more", screen time
   calculator and the live app in a frame. No cookies, no third party; only the daily plate page (data-daily, on
   fedmode.app) keeps today's guesses in the browser. Every game works with the keyboard;
   with reduced motion the balls are placed at once instead of falling. */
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

  /* ------------------------------------------------------------ ball pit (position based, settles and then sleeps) */
  function Pit(canvas, opt) {
    var me = this, ctx = canvas.getContext('2d'), w = 0, h = 0, dpr = 1, balls = [], raf = 0, last = 0, still = 0;
    var ptr = null, seen = false, queue = [];
    var G = 2600, SUB = 2, IT = 5;
    this.balls = balls;

    function radius() { return Math.max(opt.min || 7, Math.min(typeof opt.max === 'function' ? opt.max(w) : opt.max || 30, Math.sqrt((opt.fill || 0.6) * w * h * 0.82 / (Math.PI * opt.room)))); }
    function size() {
      var r = canvas.getBoundingClientRect();
      if (!r.width || (Math.abs(r.width - w) < 1 && Math.abs(r.height - h) < 1)) { return; }
      var first = !w, ow = w;
      w = r.width; h = r.height; dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      me.r = radius();
      if (!first) { balls.forEach(function (b) { b.x = b.x / ow * w; b.r = me.r * b.k; }); }
      wake();
    }
    function wall() { return opt.block ? opt.block(w, h) : null; }
    function step(dt) {
      var i, j, b, a, n = balls.length, it, cell = me.r * 2.4, box = wall();
      for (i = 0; i < n; i++) { b = balls[i]; b.px = b.x; b.py = b.y; b.vy += G * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
      for (it = 0; it < IT; it++) {
        var grid = {};
        for (i = 0; i < n; i++) {
          b = balls[i];
          var cx = Math.floor(b.x / cell), cy = Math.floor(b.y / cell);
          for (var gx = cx - 1; gx <= cx + 1; gx++) { for (var gy = cy - 1; gy <= cy + 1; gy++) {
            var list = grid[gx + ',' + gy]; if (!list) { continue; }
            for (j = 0; j < list.length; j++) {
              a = list[j];
              var dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r, d2 = dx * dx + dy * dy;
              if (d2 >= min * min) { continue; }
              var d = Math.sqrt(d2) || 0.01, push = (min - d) / d * 0.5;
              if (d2 === 0) { dx = 0.01; }
              b.x += dx * push; b.y += dy * push; a.x -= dx * push; a.y -= dy * push;
            }
          } }
          (grid[cx + ',' + cy] = grid[cx + ',' + cy] || []).push(b);
        }
        for (i = 0; i < n; i++) {
          b = balls[i];
          if (ptr) {
            var qx = b.x - ptr.x, qy = b.y - ptr.y, qd = Math.sqrt(qx * qx + qy * qy) || 1, qm = b.r + ptr.r;
            if (qd < qm) { b.x += qx / qd * (qm - qd); b.y += qy / qd * (qm - qd); }
          }
          if (box) { /* a round-cornered block (the phone) that balls roll off */
            var nx = Math.max(box.x + box.c, Math.min(b.x, box.x + box.w - box.c)), ny = Math.max(box.y + box.c, b.y);
            var bx = b.x - nx, by = b.y - ny, bd = Math.sqrt(bx * bx + by * by), bm = b.r + box.c;
            if (bd < bm) {
              if (bd < 0.01) { b.y = box.y - b.r; } else { b.x = nx + bx / bd * bm; b.y = ny + by / bd * bm; }
            }
          }
          if (b.x < b.r) { b.x = b.r; } else if (b.x > w - b.r) { b.x = w - b.r; }
          if (b.y > h - b.r) { b.y = h - b.r; }
        }
      }
      var top = 0;
      for (i = 0; i < n; i++) {
        b = balls[i];
        b.vx = (b.x - b.px) / dt * 0.985; b.vy = (b.y - b.py) / dt * 0.985;
        var v = Math.abs(b.vx) + Math.abs(b.vy); if (v > top) { top = v; }
      }
      return top;
    }
    function paint() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      balls.forEach(function (b) {
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.97 * (b.pop || 1), 0, 6.2832); ctx.fillStyle = me.colours[b.c]; ctx.fill();
      });
    }
    function frame(t) {
      raf = 0;
      if (!seen || !w) { return; }
      var dt = Math.min(0.032, (t - last) / 1000 || 0.016); last = t;
      if (queue.length) {
        var k = Math.max(1, Math.round(queue.length / 14));
        while (k-- && queue.length) { drop(queue.shift(), false); }
        still = 0;
      }
      var top = 0;
      for (var s = 0; s < SUB; s++) { top = step(dt / SUB); }
      paint();
      still = top < 26 && !ptr ? still + 1 : 0;
      if (still < 24) { raf = requestAnimationFrame(frame); }
    }
    function wake() { still = 0; if (!raf && seen) { last = performance.now(); raf = requestAnimationFrame(frame); } }
    function settle() { for (var i = 0; i < 260; i++) { step(0.012); } paint(); }
    function drop(c) {
      var k = 0.93 + Math.random() * 0.12, r = me.r * k;
      balls.push({ c: c, k: k, r: r, x: r + Math.random() * (w - 2 * r), y: -r - Math.random() * h * 0.7, vx: (Math.random() - 0.5) * 120, vy: 0 });
    }
    /** Brings the pile to exactly these counts: {walk: 5, water: 10}. */
    this.set = function (want) {
      var add = [];
      Object.keys(me.colours).forEach(function (c) {
        var have = balls.filter(function (b) { return b.c === c; }).length + queue.filter(function (q) { return q === c; }).length, n = want[c] || 0;
        while (have > n) {
          var q = queue.lastIndexOf(c);
          if (q >= 0) { queue.splice(q, 1); } else {
            var best = -1, y = 1e9;
            balls.forEach(function (b, i) { if (b.c === c && b.y < y) { y = b.y; best = i; } });
            balls.splice(best, 1);
          }
          have--;
        }
        while (have < n) { add.push(c); have++; }
      });
      for (var i = add.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = add[i]; add[i] = add[j]; add[j] = t; }
      queue = queue.concat(add);
      if (reduce && w) { while (queue.length) { drop(queue.shift()); } settle(); } else { wake(); }
    };
    this.tint = function () {
      me.colours = { base: css(opt.base || '--ball-base'), walk: css('--volt'), water: '#22B8E8', sleep: '#9C8CFF', food: '#FF6A55', mind: '#FFB020' };
      if (w) { paint(); }
    };
    this.tint();
    size();
    if ('ResizeObserver' in window) { new ResizeObserver(function () { size(); if (reduce) { settle(); } }).observe(canvas); }
    new IntersectionObserver(function (e) { seen = e[0].isIntersecting; if (seen && !reduce) { wake(); } }, { rootMargin: '80px' }).observe(canvas);
    var host = opt.host || canvas;
    if (!reduce) {
      host.addEventListener('pointermove', function (e) {
        var r = canvas.getBoundingClientRect();
        ptr = { x: e.clientX - r.left, y: e.clientY - r.top, r: opt.push || 46 };
        if (ptr.y > -60 && ptr.y < h + 60) { wake(); } else { ptr = null; }
      }, { passive: true });
      ['pointerleave', 'pointerup', 'pointercancel'].forEach(function (n) { host.addEventListener(n, function () { ptr = null; }); });
    }
    pits.push(this);
  }
  var pits = [];
  window.addEventListener('fm-theme', function () { pits.forEach(function (p) { p.tint(); }); });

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

  /* ------------------------------------------------------------ hero: the minutes of the phone, as balls around it */
  $$('[data-play=hero]').forEach(function (box) {
    var canvas = $('canvas', box), phone = $('.phone', box);
    var pit = new Pit(canvas, {
      room: 59, fill: 0.3, min: 10, max: function (w) { return w < 800 ? 15 : 31; }, host: box, push: 52,
      block: function (w) {
        if (w < 800) { return null; } /* narrow screens: the pile lies in front of the phone */
        var c = canvas.getBoundingClientRect(), p = phone.getBoundingClientRect();
        return { x: p.left - c.left, y: p.top - c.top, w: p.width, c: Math.min(40, p.width / 5) };
      }
    });
    pit.set({ base: 30, walk: 14, water: 5, sleep: 10 });
  });

  /* ------------------------------------------------------------ day builder */
  $$('[data-play=day]').forEach(function (box) {
    var out = $('[data-total]', box), steps = $('[data-steps]', box), stepsOut = $('[data-steps-out]', box), gain = $('[data-steps-min]', box);
    var foodNote = $('[data-food-note]', box), sr = $('[data-total-sr]', box), CAP = 180;
    var pit = new Pit($('canvas', box), { room: 140, fill: 0.8, min: 5, max: 27, base: '--ball-base-ink', push: 40 });
    function sum() {
      var c = { base: 30, walk: 0, water: 0, sleep: 0, food: 0, mind: 0 };
      var n = parseInt(steps.value, 10), m = Math.min(30, Math.floor(n / 400));
      c.walk += m;
      $$('input[data-min]:checked', box).forEach(function (i) { if (c[i.dataset.src] !== undefined) { c[i.dataset.src] += parseInt(i.dataset.min, 10); } });
      var total = Object.keys(c).reduce(function (a, k) { return a + c[k]; }, 0);
      stepsOut.textContent = fmt(n); gain.textContent = '+' + m;
      steps.style.setProperty('--p', (n / steps.max * 100) + '%');
      steps.setAttribute('aria-valuetext', fmt(n));
      roll(out, Math.min(CAP, total)); sr.textContent = Math.min(CAP, total) + ' ' + W.day_unit;
      pit.set(c);
    }
    box.addEventListener('input', function (e) {
      if (e.target.dataset.src === 'none') { foodNote.hidden = !e.target.checked; }
      sum();
    });
    sum();
  });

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
      msg.textContent = (TRIES - guesses.length) + ' ' + W.tries;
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
          if (s.over) { finish(s.won); } else { msg.textContent = (TRIES - guesses.length) + ' ' + W.tries; }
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
