  /* ---------- Графики: JSON с малины, рисование на устройстве юзера (SVG)
     Line Chart по гайду chart-домена: линия 2px, fill 20%, маркеры
     min/max, прямые подписи серий; исправлен маппинг payload.mode ---------- */
  function initCharts() {
    var box = document.getElementById('charts');
    if (!box) return;
    var bodies = box.querySelectorAll('.chart-body[data-chart]');
    if (!bodies.length) return;

    var demo = box.getAttribute('data-demo') === '1';
    var PERIOD_SEC = 60;
    var nextRefresh = Date.now() + PERIOD_SEC * 1000;
    var lastRefresh = Date.now();
    var countdownEl = document.getElementById('charts-countdown');
    var updatedEl = document.getElementById('charts-updated');
    var refreshBtn = document.getElementById('charts-refresh');
    var cache = {};   // url-key -> payload

    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function timeNow() {
      var d = new Date();
      return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    }
    function cssVar(name) {
      return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    }
    function palette() {
      return {
        primary: cssVar('--primary') || '#15803D',
        secondary: cssVar('--secondary') || '#22C55E',
        muted: cssVar('--muted-foreground') || '#64748B',
        line: cssVar('--line') || '#BBF7D0',
        ink: cssVar('--color-ink') || '#14532D',
        gold: cssVar('--accent') || '#A16207'
      };
    }

    function refresh() {
      var bust = Date.now();
      Array.prototype.forEach.call(bodies, function (body) {
        var mode = body.getAttribute('data-chart');
        fetch('/admin/chart/data/' + mode + '?v=' + bust + (demo ? '&demo=1' : ''), { credentials: 'same-origin' })
          .then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
          })
          .then(function (payload) {
            if (!payload || payload.ok !== true) throw new Error('bad payload');
            cache[mode] = payload;
            drawChart(body, mode, payload);
          })
          .catch(function () {
            body.innerHTML = '<div class="chart-loading">Не удалось загрузить данные</div>';
          });
      });
      nextRefresh = bust + PERIOD_SEC * 1000;
      lastRefresh = bust;
      if (updatedEl) updatedEl.textContent = 'обновлено в ' + timeNow();
    }
    function tick() {
      var left = Math.max(0, Math.round((nextRefresh - Date.now()) / 1000));
      if (countdownEl) countdownEl.textContent = left;
      if (left <= 0) refresh();
    }

    /* Часы замера -> локальная метка «ДД.ММ ЧЧ:ММ» из сырого ts UTC */
    function localLabel(tsUtc) {
      var s = String(tsUtc).replace('T', ' ');
      var d = new Date(s + 'Z');
      if (isNaN(d)) return s.slice(5, 16);
      function p(n) { return (n < 10 ? '0' : '') + n; }
      return p(d.getDate()) + '.' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    }

    /* Рисование: inline SVG (гайд chart: линия 2px, fill 20%, сетка 1px,
       маркеры min/max, прямое значение последней точки) */
    function drawChart(body, mode, payload) {
      var realMode = payload.mode || mode;   // ФИКС: '7d' -> 'weekly' и т.п.
      var rows = payload.rows || [];
      var P = palette();

      var labels = [], values = [], values2 = null, unit = '°C', line2Style = '';
      if (realMode === 'ref') {
        rows.forEach(function (r) {
          labels.push(r[0]);
          values.push(r[1]);
          values2 = values2 || [];
          values2.push(r[2]);
        });
      } else if (realMode === 'weekly' || realMode === 'monthly') {
        rows.forEach(function (r) { labels.push(r[0]); values.push(r[1]); });
        if (realMode === 'weekly') { values2 = rows.map(function (r) { return r[2]; }); line2Style = 'dashed'; }
      } else if (realMode === 'dew') {
        rows.forEach(function (r) { labels.push(r[0]); values.push(r[1]); });
        unit = '°C';
      } else { // daily, pres24, forecast: [d, h, value, ...]
        rows.forEach(function (r, i) {
          labels.push(r[4] ? localLabel(r[4]) : (r[0] + ' ' + r[1]));
          values.push(r[2]);
        });
        if (realMode === 'pres24') unit = ' мм';
      }

      if (!values.length) {
        body.innerHTML = '<div class="chart-loading">Нет данных за период</div>';
        return;
      }

      var colors = {
        line: P.primary,
        ref: P.muted,
        fill: 'rgba(21, 128, 61, .14)',
        grid: cssVar('--line') || '#BBF7D0',
        ink: P.ink || cssVar('--ink') || '#14532D',
        muted: P.muted || cssVar('--muted-foreground') || '#64748B'
      };

      var W = Math.max(body.clientWidth || 320, 260), H = 220;
      var padL = 12, padR = 54, padT = 20, padB = 30;
      var iw = W - padL - padR, ih = H - padT - padB;

      var valid = values.filter(function (v) { return v !== null && v === v; });
      if (!valid.length) {
        body.innerHTML = '<div class="chart-loading">Нет данных за период</div>';
        return;
      }
      var mn = Math.min.apply(null, valid), mx = Math.max.apply(null, valid);
      if (mx - mn < 0.5) { mn -= 0.5; mx += 0.5; }
      var padv = (mx - mn) * 0.15;
      mn -= padv; mx += padv;
      function x(i) { return padL + iw * (values.length > 1 ? i / (values.length - 1) : 0.5); }
      function y(v) { return padT + ih * (1 - (v - mn) / (mx - mn)); }

      var parts = [];
      [0.05, 0.37, 0.69, 0.95].forEach(function (g) {
        var gy = (padT + ih * g).toFixed(1);
        parts.push('<line class="gl" x1="' + padL + '" x2="' + (padL + iw) + '" y1="' + gy + '" y2="' + gy + '"/>');
      });

      function path(valsArr) {
        var d = '', pen = false;
        valsArr.forEach(function (v, i) {
          if (v === null || v !== v) { pen = false; return; }
          d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1) + ' ';
          pen = true;
        });
        return d;
      }
      // fill 20% opacity под основной линией
      if (realMode !== 'ref' && realMode !== 'pres24') {
        var area = path(values);
        var firstX = values.findIndex(function (v) { return v !== null && v === v; });
        var lastIdx = -1;
        for (var q = values.length - 1; q >= 0; q--) { if (values[q] !== null && values[q] === values[q]) { lastIdx = q; break; } }
        if (firstX !== -1 && lastIdx > firstX) {
          area += 'L' + x(lastIdx).toFixed(1) + ' ' + (padT + ih).toFixed(1) + ' L' + x(firstX).toFixed(1) + ' ' + (padT + ih).toFixed(1) + ' Z';
          parts.push('<path d="' + area + '" fill="' + colors.line + '" fill-opacity="0.14" stroke="none"/>');
        }
      }

      if (values2 && realMode === 'ref') {
        parts.push('<path d="' + path(values2) + '" fill="none" stroke="' + colors.ref + '" stroke-width="1.5" stroke-dasharray="5 4"/>');
      }
      parts.push('<path d="' + path(values) + '" fill="none" stroke="' + colors.line + '" stroke-width="2" stroke-linejoin="round"/>');

      // маркеры min/max по значениям основного ряда
      var vmin = valid.reduce(function (a, b) { return b < a ? b : a; });
      var vmax = valid.reduce(function (a, b) { return b > a ? b : a; });
      var iMin = values.indexOf(vmin), iMax = values.indexOf(vmax);
      parts.push('<circle cx="' + x(iMin).toFixed(1) + '" cy="' + y(vmin).toFixed(1) + '" r="4" fill="' + colors.ink + '"/>');
      parts.push('<circle cx="' + x(iMax).toFixed(1) + '" cy="' + y(vmax).toFixed(1) + '" r="4" fill="' + colors.line + '"/>');
      parts.push('<text class="t-ink" x="' + Math.min(x(iMax) + 8, padL + iw - 4).toFixed(1) + '" y="' + (y(vmax) - 10).toFixed(1) + '">▲ ' + vmax + unit + '</text>');
      parts.push('<text x="' + Math.min(x(iMin) + 8, padL + iw - 4).toFixed(1) + '" y="' + (y(vmin) + 18).toFixed(1) + '">▼ ' + vmin + unit + '</text>');

      // последняя точка значением у правого края
      var li = values.length - 1, lv = values[li];
      if (lv !== null && lv === lv) {
        parts.push('<text class="t-ink" x="' + (padL + iw + 6) + '" y="' + (y(lv) + 4).toFixed(1) + '">' + lv + unit + '</text>');
      }

      // подписи X: первая / середина / последняя
      var xt = [0, Math.floor((values.length - 1) / 2), values.length - 1]
        .filter(function (v, i, a) { return a.indexOf(v) === i; });
      xt.forEach(function (i, k) {
        var anchor = k === 0 ? 'start' : (k === xt.length - 1 ? 'end' : 'middle');
        parts.push('<text x="' + x(i).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="' + anchor + '">' + labels[i] + '</text>');
      });

      body.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="График ' + realMode + '">' + parts.join('') + '</svg>';
    }

    function rawTs(rows, i) {
      return rows[i] && rows[i][4] !== undefined ? String(rows[i][4]).replace(' ', 'T') + 'Z' : '';
    }

    function redrawAll() {
      Object.keys(cache).forEach(function (m) {
        var body = box.querySelector('.chart-body[data-chart="' + m + '"]');
        if (body) drawChart(body, m, cache[m]);
      });
    }
    document.addEventListener('charts:redraw', redrawAll);
    var rt; window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () { document.dispatchEvent(new Event('charts:redraw')); }, 150);
    });

    if (refreshBtn) refreshBtn.addEventListener('click', refresh);
    if (updatedEl) updatedEl.textContent = 'обновлено в ' + timeNow();
    setInterval(tick, 1000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && Date.now() - lastRefresh > 30 * 1000) refresh();
    });
    refresh();
  }