/* ============================================================
   «Солигорск» v3 — клиентский JS (vanilla, без зависимостей).
   Подключён в <head> без defer: тема применяется до отрисовки.
   ============================================================ */
(function () {
  'use strict';

  var rootEl = document.documentElement;
  var THEME_KEY = 'soligorsk-theme';

  /* ---------- Тема ---------- */
  function systemDark() {
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  }
  function storedTheme() {
    try {
      var v = localStorage.getItem(THEME_KEY);
      return (v === 'light' || v === 'dark') ? v : null;
    } catch (e) { return null; }
  }
  var theme = storedTheme() || (systemDark() ? 'dark' : 'light');
  if (theme === 'dark') rootEl.setAttribute('data-theme', 'dark');

  function onReady(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn);
    } else { fn(); }
  }

  onReady(function () {
    initThemeToggle();
    initPasswordToggle();
    initConfirmations();
    initTableFilters();
    initSorting();
    initCharts();
    initCharCounters();
    initSlashFocus();
    initCopyButtons();
    initChartLightbox();
    initDataExtremes();
    initOmCurrent();
  });

  function initThemeToggle() {
    var btn = document.getElementById('theme-toggle');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var dark = rootEl.getAttribute('data-theme') === 'dark';
      if (dark) { rootEl.removeAttribute('data-theme'); }
      else { rootEl.setAttribute('data-theme', 'dark'); }
      try { localStorage.setItem(THEME_KEY, dark ? 'light' : 'dark'); } catch (e) {}
    });
  }

  function initPasswordToggle() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-toggle-password]'), function (btn) {
      btn.addEventListener('click', function () {
        var wrap = btn.closest('.password-wrap');
        var input = wrap ? wrap.querySelector('input') : null;
        if (!input) return;
        var show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        wrap.classList.toggle('pw-visible', show);
        btn.setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль');
      });
    });
  }

  /* ---------- Копирование (кнопки data-copy) ---------- */
  function initCopyButtons() {
    document.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-copy]') : null;
      if (!btn) return;
      e.preventDefault();
      var text = btn.getAttribute('data-copy');
      function done() {
        btn.classList.add('copied');
        var old = btn.getAttribute('title');
        btn.setAttribute('title', 'Скопировано: ' + text);
        setTimeout(function () { btn.classList.remove('copied'); btn.setAttribute('title', old); }, 1200);
      }
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (err) {}
        ta.remove();
        done();
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else { fallback(); }
    });
  }

  /* ---------- Lightbox графиков ---------- */
  function initChartLightbox() {
    var box = document.getElementById('charts');
    if (!box) return;
    var overlay = null;
    function close() {
      if (overlay) { overlay.remove(); overlay = null; }
      document.removeEventListener('keydown', onKey);
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    box.addEventListener('click', function (e) {
      var img = e.target.closest ? e.target.closest('.chart img') : null;
      if (!img) return;
      overlay = document.createElement('div');
      overlay.className = 'lightbox';
      var big = document.createElement('img');
      big.src = img.src;
      big.alt = img.alt;
      var cap = document.createElement('div');
      cap.className = 'lightbox-cap';
      var fig = img.closest('figure');
      var capEl = fig ? fig.querySelector('figcaption') : null;
      cap.textContent = capEl ? capEl.textContent : '';
      overlay.appendChild(big);
      if (cap.textContent) overlay.appendChild(cap);
      overlay.addEventListener('click', close);
      document.body.appendChild(overlay);
      document.addEventListener('keydown', onKey);
    });
  }

  /* ---------- Модальные подтверждения ---------- */
  var modalBackdrop = null, modalText = null, modalYes = null, modalNo = null;
  var modalCb = null, lastFocus = null, approvedForm = null;

  function ensureModal() {
    if (modalBackdrop) return;
    modalBackdrop = document.createElement('div');
    modalBackdrop.className = 'modal-backdrop';
    modalBackdrop.hidden = true;
    modalBackdrop.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
        '<h3 class="modal-title" id="modal-title">Подтверждение</h3>' +
        '<p class="modal-text"></p>' +
        '<div class="modal-actions">' +
          '<button type="button" class="btn modal-no">Отмена</button>' +
          '<button type="button" class="btn btn-danger modal-yes">Подтвердить</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modalBackdrop);
    modalText = modalBackdrop.querySelector('.modal-text');
    modalNo = modalBackdrop.querySelector('.modal-no');
    modalYes = modalBackdrop.querySelector('.modal-yes');
    modalNo.addEventListener('click', closeModal);
    modalYes.addEventListener('click', function () {
      var cb = modalCb;
      closeModal();
      if (cb) cb();
    });
    modalBackdrop.addEventListener('mousedown', function (e) {
      if (e.target === modalBackdrop) closeModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modalBackdrop && !modalBackdrop.hidden) closeModal();
    });
  }

  function openConfirm(text, cb) {
    ensureModal();
    modalText.textContent = text;
    modalCb = cb;
    lastFocus = document.activeElement;
    modalBackdrop.hidden = false;
    document.body.classList.add('modal-open');
    modalNo.focus();
  }

  function closeModal() {
    if (!modalBackdrop) return;
    modalBackdrop.hidden = true;
    document.body.classList.remove('modal-open');
    modalCb = null;
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  function initConfirmations() {
    document.addEventListener('submit', function (e) {
      var form = e.target;
      if (!form || !form.getAttribute) return;
      var msg = form.getAttribute('data-confirm');
      if (!msg) return;
      if (approvedForm === form) { approvedForm = null; return; }
      e.preventDefault();
      openConfirm(msg, function () {
        approvedForm = form;
        try {
          if (typeof form.requestSubmit === 'function') { form.requestSubmit(); }
          else { form.submit(); }
        } catch (err) { form.submit(); }
        setTimeout(function () { if (approvedForm === form) approvedForm = null; }, 0);
      });
    });
    document.addEventListener('click', function (e) {
      var t = e.target;
      var link = (t && t.closest) ? t.closest('a[data-confirm]') : null;
      if (!link) return;
      e.preventDefault();
      openConfirm(link.getAttribute('data-confirm'), function () {
        window.location.href = link.href;
      });
    });
  }

  /* ---------- Живой фильтр + чипы ---------- */
  function initTableFilters() {
    var state = {};

    function getState(id) {
      if (!state[id]) state[id] = { q: '', cat: 'all' };
      return state[id];
    }
    function realRows(tbody) {
      return Array.prototype.filter.call(tbody.querySelectorAll('tr'), function (tr) {
        return !tr.classList.contains('filter-empty') && !tr.classList.contains('empty-row');
      });
    }
    function rowSearchText(tr) {
      if (tr._searchText == null) {
        var parts = [];
        Array.prototype.forEach.call(tr.children, function (cell) {
          if (!cell.classList.contains('no-filter')) parts.push(cell.textContent);
        });
        tr._searchText = parts.join(' ').replace(/\s+/g, ' ').trim().toLowerCase();
      }
      return tr._searchText;
    }
    function apply(id) {
      var tbody = document.getElementById(id);
      if (!tbody) return;
      var st = getState(id);
      var rows = realRows(tbody);
      var shown = 0;
      rows.forEach(function (tr) {
        var okQ = !st.q || rowSearchText(tr).indexOf(st.q) !== -1;
        var okC = st.cat === 'all' || tr.getAttribute('data-cat') === st.cat;
        var vis = okQ && okC;
        tr.hidden = !vis;
        if (vis) shown++;
      });
      var emptyRow = tbody.querySelector('.filter-empty');
      if (emptyRow) emptyRow.hidden = !(rows.length > 0 && shown === 0);
      var counter = document.querySelector('[data-filter-count="' + id + '"]');
      if (counter) {
        var filtered = !!(st.q || st.cat !== 'all');
        counter.textContent = filtered
          ? ('показано ' + shown + ' из ' + rows.length)
          : ('всего ' + rows.length);
      }
      document.dispatchEvent(new Event('table:refresh'));
    }

    Array.prototype.forEach.call(document.querySelectorAll('[data-filter-for]'), function (input) {
      var id = input.getAttribute('data-filter-for');
      getState(id);
      input.addEventListener('input', function () {
        getState(id).q = input.value.trim().toLowerCase();
        apply(id);
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-chips-for]'), function (wrap) {
      var id = wrap.getAttribute('data-chips-for');
      getState(id);
      wrap.addEventListener('click', function (e) {
        var chip = e.target.closest ? e.target.closest('[data-cat]') : null;
        if (!chip || !wrap.contains(chip)) return;
        getState(id).cat = chip.getAttribute('data-cat');
        Array.prototype.forEach.call(wrap.querySelectorAll('[data-cat]'), function (b) {
          b.classList.toggle('active', b === chip);
        });
        apply(id);
      });
    });
    Object.keys(state).forEach(apply);
  }

  /* ---------- Сортировка ---------- */
  function initSorting() {
    Array.prototype.forEach.call(document.querySelectorAll('table.sortable'), function (table) {
      var tbody = table.tBodies && table.tBodies[0];
      if (!tbody) return;
      var ths = table.querySelectorAll('th[data-sort]');
      Array.prototype.forEach.call(ths, function (th) {
        th.addEventListener('click', function () {
          var idx = th.cellIndex;
          var type = th.getAttribute('data-sort');
          var dir = th.classList.contains('sort-asc') ? -1 : 1;
          Array.prototype.forEach.call(ths, function (o) {
            o.classList.remove('sort-asc', 'sort-desc');
            o.removeAttribute('aria-sort');
          });
          th.classList.add(dir === 1 ? 'sort-asc' : 'sort-desc');
          th.setAttribute('aria-sort', dir === 1 ? 'ascending' : 'descending');

          var rows = Array.prototype.filter.call(tbody.querySelectorAll('tr'), function (tr) {
            return !tr.classList.contains('filter-empty') && !tr.classList.contains('empty-row');
          });
          function key(tr) {
            var cell = tr.children[idx];
            var raw = cell ? cell.textContent.trim() : '';
            if (type === 'num') {
              var v = parseFloat(raw.replace(',', '.'));
              return isNaN(v) ? null : v;
            }
            return raw.toLowerCase();
          }
          rows.sort(function (a, b) {
            var ka = key(a), kb = key(b);
            var aEmpty = ka === null || ka === '';
            var bEmpty = kb === null || kb === '';
            if (aEmpty && bEmpty) return 0;
            if (aEmpty) return 1;
            if (bEmpty) return -1;
            if (type === 'num') return (ka - kb) * dir;
            return ka < kb ? -dir : (ka > kb ? dir : 0);
          });
          var frag = document.createDocumentFragment();
          rows.forEach(function (r) { frag.appendChild(r); });
          var emptyRow = tbody.querySelector('.filter-empty');
          var emptyDataRow = tbody.querySelector('.empty-row');
          tbody.appendChild(frag);
          if (emptyDataRow) tbody.appendChild(emptyDataRow);
          if (emptyRow) tbody.appendChild(emptyRow);
          document.dispatchEvent(new Event('table:refresh'));
        });
      });
    });
  }

  /* ---------- Графики: JSON с малины, рисование на устройстве юзера (SVG).
     Малина отдаёт только данные, рендер происходит в браузере.
     Цвета — переменные «инженерной бумаги»: линия = сигнальный акцент ---------- */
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
    var cache = {};   // mode -> последний payload (для перерисовки при смене темы)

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
        line: cssVar('--accent') || '#d5481f',
        ref: cssVar('--cool') || '#2b6ea3',
        grid: cssVar('--line') || '#e3e1d7',
        ink: cssVar('--ink') || '#191813',
        muted: cssVar('--muted') || '#6d6a5d'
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
          .catch(function (err) {
            var why = (err && err.message) ? err.message : 'ошибка';
            body.innerHTML = '<div class="chart-loading">Не удалось загрузить данные (' + why + ')</div>';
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

    /* UTC-час из БД -> локальная метка «ДД.ММ ЧЧ:ММ» */
    function localLabel(tsUtc) {
      var s = String(tsUtc).replace('T', ' ');
      var d = new Date(s + 'Z');
      if (isNaN(d)) return s.slice(5, 16);
      function p(n) { return (n < 10 ? '0' : '') + n; }
      return p(d.getDate()) + '.' + p(d.getMonth() + 1) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    }

    /* Рисование: inline SVG (линия 2px акцент, сетка 1px, маркеры min/max,
       значение последней точки у правого края) */
    function drawChart(body, mode, payload) {
      var rows = payload.rows || [];
      var realMode = payload.mode || mode;   // ФИКС: '7d' -> 'weekly' и т.п.
      var P = palette();
      var labels = [], values = [], values2 = null, unit = '°C';

      function r1(v) { return Math.round(v * 10) / 10; }
      if (realMode === 'ref') {
        rows.forEach(function (r) {
          labels.push(r[0]);
          values.push(r[1] === null ? null : r1(r[1]));
          values2 = values2 || [];
          values2.push(r[2] === null ? null : r1(r[2]));
        });
      } else if (realMode === 'weekly' || realMode === 'monthly') {
        rows.forEach(function (r) { labels.push(r[0]); values.push(r[1] === null ? null : r1(r[1])); });
        if (realMode === 'weekly') { values2 = rows.map(function (r) { return r[2] === null ? null : r1(r[2]); }); }
      } else if (realMode === 'dew') {
        rows.forEach(function (r) { labels.push(r[0]); values.push(r[1] === null ? null : r1(r[1])); });
      } else { // daily, pres24, forecast: [d, h, value, ts?]
        rows.forEach(function (r, i) {
          labels.push(r[4] ? localLabel(r[4]) : (r[0] + ' ' + r[1]));
          values.push(r[2] === null ? null : r1(r[2]));
        });
        if (realMode === 'pres24') unit = ' мм';
      }

      if (!values.length) {
        body.innerHTML = '<div class="chart-loading">Нет данных за период</div>';
        return;
      }

      var colors = {
        line: P.line,
        ref: P.ref,
        grid: P.grid,
        ink: P.ink,
        muted: P.muted
      };

      var W = Math.max(body.clientWidth || 320, 260), H = 210;
      var padL = 12, padR = 54, padT = 20, padB = 30;
      var iw = W - padL - padR, ih = H - padT - padB;

      var vals = values.filter(function (v) { return v !== null && v === v; });
      if (!vals.length) {
        body.innerHTML = '<div class="chart-loading">Нет данных за период</div>';
        return;
      }
      var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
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
      // мягкий градиент под линией: цвет линии 16% -> прозрачный (без «грязи» на тёмном)
      var gradId = 'grad-' + mode;
      parts.push('<defs><linearGradient id="' + gradId + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="' + colors.line + '" stop-opacity="0.16"/>' +
        '<stop offset="1" stop-color="' + colors.line + '" stop-opacity="0"/></linearGradient></defs>');
      if (realMode !== 'ref' && realMode !== 'pres24') {
        var area = path(values);
        var firstX = values.findIndex(function (v) { return v !== null && v === v; });
        var lastIdx = -1;
        for (var q = values.length - 1; q >= 0; q--) { if (values[q] !== null && values[q] === values[q]) { lastIdx = q; break; } }
        if (firstX !== -1 && lastIdx > firstX) {
          area += 'L' + x(lastIdx).toFixed(1) + ' ' + (padT + ih).toFixed(1) + ' L' + x(firstX).toFixed(1) + ' ' + (padT + ih).toFixed(1) + ' Z';
          parts.push('<path d="' + area + '" fill="url(#' + gradId + ')" stroke="none"/>');
        }
      }

      if (values2 && realMode === 'ref') {
        parts.push('<path d="' + path(values2) + '" fill="none" stroke="' + colors.ref + '" stroke-width="1.5" stroke-dasharray="5 4"/>');
      }
      parts.push('<path d="' + path(values) + '" fill="none" stroke="' + colors.line + '" stroke-width="2" stroke-linejoin="round"/>');

      var vmin = vals.reduce(function (a, b) { return b < a ? b : a; });
      var vmax = vals.reduce(function (a, b) { return b > a ? b : a; });
      var iMin = values.indexOf(vmin), iMax = values.indexOf(vmax);
      parts.push('<circle cx="' + x(iMin).toFixed(1) + '" cy="' + y(vmin).toFixed(1) + '" r="4" fill="' + colors.ink + '"/>');
      parts.push('<circle cx="' + x(iMax).toFixed(1) + '" cy="' + y(vmax).toFixed(1) + '" r="4" fill="' + colors.line + '"/>');
      parts.push('<text class="t-ink" x="' + Math.min(x(iMax) + 8, padL + iw - 4).toFixed(1) + '" y="' + (y(vmax) - 10).toFixed(1) + '">▲ ' + vmax.toFixed(1) + unit + '</text>');
      parts.push('<text x="' + Math.min(x(iMin) + 8, padL + iw - 4).toFixed(1) + '" y="' + (y(vmin) + 18).toFixed(1) + '">▼ ' + vmin.toFixed(1) + unit + '</text>');

      var li = values.length - 1, lv = values[li];
      // подпись последней точки — если она не дублирует min/max рядом
      if (lv !== null && lv === lv && li !== iMax && li !== iMin) {
        parts.push('<text class="t-ink" x="' + (padL + iw + 6) + '" y="' + (y(lv) + 4).toFixed(1) + '">' + lv.toFixed(1) + unit + '</text>');
      }

      var xt = [0, Math.floor((values.length - 1) / 2), values.length - 1]
        .filter(function (v, i, a) { return a.indexOf(v) === i; });
      xt.forEach(function (i, k) {
        var anchor = k === 0 ? 'start' : (k === xt.length - 1 ? 'end' : 'middle');
        parts.push('<text x="' + x(i).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="' + anchor + '">' + labels[i] + '</text>');
      });

      body.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="График">' + parts.join('') + '</svg>';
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

  /* ---------- Счётчики символов ---------- */
  function initCharCounters() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-char-for]'), function (counter) {
      var el = document.getElementById(counter.getAttribute('data-char-for'));
      if (!el) return;
      var max = parseInt(el.getAttribute('maxlength'), 10) || 0;
      function update() {
        var len = el.value.length;
        counter.textContent = max ? (len + ' / ' + max) : String(len);
        counter.classList.toggle('near-limit', !!max && len > max * 0.9);
      }
      el.addEventListener('input', update);
      update();
    });
  }

  /* ---------- «/» — фокус на поиск ---------- */
  function initSlashFocus() {
    document.addEventListener('keydown', function (e) {
      if (e.key !== '/' || e.ctrlKey || e.altKey || e.metaKey) return;
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      var input = document.querySelector('.filter-input');
      if (input && !input.hidden) {
        e.preventDefault();
        input.focus();
      }
    });
  }

  /* ---------- max/min температуры среди видимых строк ---------- */
  function initDataExtremes() {
    var tbody = document.getElementById('data-tbody');
    if (!tbody) return;
    function update() {
      Array.prototype.forEach.call(tbody.querySelectorAll('.t-min, .t-max'), function (td) {
        td.classList.remove('t-min', 't-max');
      });
      var rows = Array.prototype.filter.call(tbody.querySelectorAll('tr'), function (tr) {
        return !tr.classList.contains('filter-empty') && !tr.classList.contains('empty-row') && !tr.hidden;
      });
      if (rows.length < 2) return;
      var hi = null, lo = null;
      rows.forEach(function (tr) {
        var td = tr.children[2];
        if (!td) return;
        var v = parseFloat((td.textContent || '').replace(',', '.'));
        if (isNaN(v)) return;
        td._extVal = v;
        if (!lo || v < lo._extVal) lo = td;
        if (!hi || v > hi._extVal) hi = td;
      });
      if (lo && hi && lo !== hi) {
        lo.classList.add('t-min');
        hi.classList.add('t-max');
      }
    }
    document.addEventListener('table:refresh', update);
    update();
  }

  /* ---------- Текущая официальная погода (Open-Meteo) по кнопке ---------- */
  function initOmCurrent() {
    var btn = document.getElementById('om-fetch');
    var body = document.getElementById('om-body');
    if (!btn || !body) return;

    function kv(k, v) {
      return '<div class="om-k">' + k + '</div><div class="om-v mono">' + v + '</div>';
    }
    function fmt(v, suffix) {
      return (v === null || v === undefined) ? '—' : v + (suffix || '');
    }
    function render(d) {
      var html = '<div class="om-grid">'
        + kv('Погода', d.weather)
        + kv('Температура', fmt(d.temp, ' °C'))
        + kv('Ощущается', fmt(d.feels, ' °C'))
        + kv('Влажность', fmt(d.hum, ' %'))
        + kv('Давление', fmt(d.pressure_mm, ' мм'))
        + kv('Ветер', (d.wind_ms === null || d.wind_ms === undefined)
             ? '—' : fmt(d.wind_ms, ' м/с') + ', ' + d.wind_dir)
        + kv('Облачность', fmt(d.cloud, ' %'))
        + kv('Осадки за час', fmt(d.precip, ' мм'))
        + '</div>';
      if (d.station_temp !== null && d.station_temp !== undefined) {
        html += '<div class="om-station">Станция сейчас: <strong class="mono">'
              + d.station_temp + ' °C</strong></div>';
        if (d.temp !== null && d.temp !== undefined) {
          var avg = ((d.station_temp + d.temp) / 2).toFixed(1);
          html += '<div class="om-station">Для показа (усреднённая): <strong class="mono">'
                + avg + ' °C</strong></div>';
        }
      }
      html += '<p class="hint">Наблюдение Open-Meteo на ' + (d.obs_local || '—')
            + ' (местн.) · данные кэшируются 10 минут</p>';
      body.innerHTML = html;
    }

    function load() {
      btn.disabled = true;
      body.innerHTML = '<p class="hint">Загрузка…</p>';
      fetch('/admin/openmeteo/current')
        .then(function (r) { return r.json(); })
        .then(function (d) {
          btn.disabled = false;
          btn.textContent = 'Обновить';
          if (!d.ok) throw new Error(d.error || 'ошибка');
          render(d);
        })
        .catch(function (e) {
          btn.disabled = false;
          btn.textContent = 'Повторить';
          body.innerHTML = '<p class="hint warn-text">Не удалось получить данные: '
            + (e.message || 'сеть') + '</p>';
        });
    }
    btn.addEventListener('click', load);
  }
})();
