/* ============================================================
   Фон сайта: 3D-облако точек из реальных замеров станции.
   Vantage — «the thing itself, rendered as measured points»:
   каждая точка = замер, цвет по высоте (значению), sweep-плоскость
   периодически освещает поле, lime — текущее показание.
   Рендер на устройстве юзера, canvas 2d, без зависимостей.
   ============================================================ */
(function () {
  'use strict';

  var canvas = document.getElementById('bg-cloud');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var W = 0, H = 0;
  var pts = [];              // точки облака
  var meta = { temp: null }; // текущее показание для callout (не используется тут)
  var rotY = 0, tiltX = -0.22, tiltTarget = -0.22;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var running = true;
  var hasData = false;
  var palette = null;

  function cssVar(n) {
    return getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  }
  function paletteRefresh() {
    function rgb(v) {
      // oklch(...) из токенов парсим грубо: L, C, H -> приближение в sRGB
      var m = v.match(/oklch\(([\d.]+)%\s+([\d.]+)\s+([\d.]+)\)/);
      if (!m) return [128, 128, 128];
      var L = parseFloat(m[1]) / 100, C = parseFloat(m[2]), Hdeg = parseFloat(m[3]);
      // oklch -> oklab
      var h = Hdeg * Math.PI / 180;
      var a = C * Math.cos(h), b = C * Math.sin(h);
      var l_ = L + 0.3963377774 * a + 0.2158037573 * b;
      var m_ = L - 0.1055613458 * a - 0.0638541728 * b;
      var s_ = L - 0.0894841775 * a - 1.2914855480 * b;
      l_ = l_ * l_ * l_; m_ = m_ * m_ * m_; s_ = s_ * s_ * s_;
      var rr = 4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_;
      var gg = -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_;
      var bb = -0.0041960863 * l_ - 0.7034186147 * m_ + 1.7076147010 * s_;
      function gamma(u) {
        u = Math.min(1, Math.max(0, u));
        return u >= 0.0031308 ? 1.055 * Math.pow(u, 1 / 2.4) - 0.055 : 12.92 * u;
      }
      return [
        Math.round(gamma(rr) * 255),
        Math.round(gamma(gg) * 255),
        Math.round(gamma(bb) * 255)
      ];
    }
    palette = {
      lo: rgb(cssVar('--point-lo') || 'oklch(42% 0.04 245)'),
      mid: rgb(cssVar('--point-mid') || 'oklch(70% 0.04 232)'),
      hi: rgb(cssVar('--point-hi') || 'oklch(96% 0.02 215)'),
      lime: rgb(cssVar('--color-accent') || 'oklch(89% 0.19 126)')
    };
  }

  function mix(c1, c2, t) {
    return [
      Math.round(c1[0] + (c2[0] - c1[0]) * t),
      Math.round(c1[1] + (c2[1] - c1[1]) * t),
      Math.round(c1[2] + (c2[2] - c1[2]) * t)
    ];
  }

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* Данные: /admin/pointcloud -> { ok, points: [[метка, температура], ...] } */
  function loadData() {
    fetch('/admin/pointcloud', { credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || d.ok !== true || !d.points || d.points.length < 4) { buildIdle(); return; }
        paletteRefresh();
        var temps = d.points.map(function (p) { return p[1]; });
        var mn = Math.min.apply(null, temps), mx = Math.max.apply(null, temps);
        var span = (mx - mn) || 1;
        pts = [];
        var rows = 5;
        d.points.forEach(function (p, i) {
          var v = (p[1] - mn) / span;                 // нормализация 0..1
          for (var r = 0; r < rows; r++) {
            pts.push({
              x: (i / (d.points.length - 1) - 0.5) * 2.4,
              y: (v - 0.5) * 1.15,
              z: (r / (rows - 1) - 0.5) * 1.3,
              v: v,
              j: (Math.random() - 0.5) * 0.05,        // инструментальный разброс точки
              tw: Math.random() * Math.PI * 2
            });
          }
        });
        hasData = true;
      })
      .catch(function () { buildIdle(); });
  }

  /* Нет данных — редкое тихое поле, чтобы фон не был пустым */
  function buildIdle() {
    paletteRefresh();
    pts = [];
    hasData = false;
    for (var i = 0; i < 240; i++) {
      pts.push({
        x: (Math.random() - 0.5) * 2.6,
        y: (Math.random() - 0.5) * 1.1,
        z: (Math.random() - 0.5) * 1.3,
        v: Math.random(),
        j: 0,
        tw: Math.random() * Math.PI * 2
      });
    }
  }

  function draw(now) {
    ctx.clearRect(0, 0, W, H);
    var cx = W / 2, cy = H * 0.46;
    var scale = Math.min(W, H) * 0.34;
    var sweepX = ((now / 7000) % 1.3 - 0.15) * W;   // плоскость проходит слева направо
    var cos = Math.cos(rotY), sin = Math.sin(rotY);
    var list = [];
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i];
      var rx = p.x * cos - p.z * sin;
      var rz = p.x * sin + p.z * cos;
      var persp = 2.6 / (2.6 + rz + 1.3);
      var tilt = tiltX;
      var sx = cx + rx * persp * scale;
      var sy = cy + (p.y + p.j) * persp * scale * 0.9 + tilt * rx * scale * 0.35;
      if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
      list.push({ sx: sx, sy: sy, persp: persp, v: p.v, rz: rz, tw: p.tw });
    }
    list.sort(function (a, b) { return a.persp - b.persp; });
    for (var k = 0; k < list.length; k++) {
      var q = list[k];
      var t = q.v;
      var col = t < 0.5 ? mix(palette.lo, palette.mid, t / 0.5) : mix(palette.mid, palette.hi, (t - 0.5) / 0.5);
      var boost = Math.exp(-Math.pow(q.sx - sweepX, 2) / (2 * 70 * 70));
      if (boost > 0.02) col = mix(col, palette.hi, Math.min(1, boost));
      var a = (0.25 + 0.55 * q.persp) * (0.8 + 0.2 * Math.sin(now / 900 + q.tw));
      var r = (0.8 + 1.5 * q.persp) * (1 + boost * 1.4);
      ctx.fillStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + a.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(q.sx, q.sy, r, 0, 6.2832);
      ctx.fill();
    }
    if (hasData && !reduced) {
      // текущее показание — lime: «найдено, живое»
      var last = pts[pts.length - pts.length % 1 - 1] || null;
      if (last) {
        var rx2 = last.x * cos - last.z * sin;
        var rz2 = last.x * sin + last.z * cos;
        var pp = 2.6 / (2.6 + rz2 + 1.3);
        var lx = cx + rx2 * pp * scale, ly = cy + last.y * pp * scale * 0.9 + tilt * rx2 * scale * 0.35;
        ctx.fillStyle = 'rgba(' + palette.lime[0] + ',' + palette.lime[1] + ',' + palette.lime[2] + ',0.95)';
        ctx.beginPath();
        ctx.arc(lx, ly, 2.6, 0, 6.2832);
        ctx.fill();
        ctx.strokeStyle = 'rgba(' + palette.lime[0] + ',' + palette.lime[1] + ',' + palette.lime[2] + ',0.35)';
        ctx.beginPath();
        ctx.arc(lx, ly, 6 + Math.sin(now / 500) * 1.5, 0, 6.2832);
        ctx.stroke();
      }
    }
  }

  function frame(now) {
    if (!running) return;
    if (!reduced) rotY = (now / 120000) * Math.PI * 2;   // оборот за две минуты
    tiltX += (tiltTarget - tiltX) * 0.04;
    draw(now);
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', function () { resize(); if (reduced) draw(performance.now()); });
  window.addEventListener('pointermove', function (e) {
    tiltTarget = -0.22 + (e.clientY / window.innerHeight - 0.5) * 0.12;
  });
  document.addEventListener('visibilitychange', function () {
    running = !document.hidden;
    if (running) requestAnimationFrame(frame);
  });
  document.addEventListener('theme:changed', function () { paletteRefresh(); if (reduced) draw(performance.now()); });

  resize();
  paletteRefresh();
  buildIdle();
  requestAnimationFrame(frame);
  loadData();
  setInterval(loadData, 10 * 60 * 1000);   // данные облака — раз в 10 минут
})();
