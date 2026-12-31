/* مِبيان — رسم بياني عربي بدون إنترنت. لا طلبات شبكة، ولا مكتبات خارجية. */
(function () {
  'use strict';

  var K_DATA = 'mibyan-data';
  var K_THEME = 'mibyan-theme';
  var PALETTE = ['#14513F', '#8a6a12', '#1d4ed8', '#a12b4a', '#2f7d6b', '#7a4bb5', '#b45f06', '#3d6b8f'];
  var SAMPLE = 'يناير, ١٢٠\nفبراير, ٩٥\nمارس, ١٤٠\nأبريل, ٨٠';

  var el = {
    data: document.getElementById('data'),
    chart: document.getElementById('chart-box'),
    msg: document.getElementById('msg'),
    theme: document.getElementById('theme'),
    ico: document.getElementById('theme-ico'),
    sample: document.getElementById('sample'),
    clear: document.getElementById('clear'),
    png: document.getElementById('png'),
    svg: document.getElementById('svg'),
    segs: Array.prototype.slice.call(document.querySelectorAll('.seg-btn'))
  };

  var kind = 'bar';
  var last = { rows: [], svg: '' };

  /* ---------- أرقام ---------- */
  function toArabicDigits(s) {
    return String(s).replace(/[0-9]/g, function (d) {
      return '٠١٢٣٤٥٦٧٨٩'.charAt(Number(d));
    });
  }
  function normDigits(s) {
    return String(s).replace(/[٠-٩]/g, function (d) {
      return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    }).replace(/[۰-۹]/g, function (d) {
      return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
    });
  }
  function ar(n) { return toArabicDigits(n); }
  function fmt(n) {
    var v = Math.round(n * 100) / 100;
    var s = String(v);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return toArabicDigits(s);
  }

  /* ---------- تحليل المدخلات ---------- */
  function parse(text) {
    var rows = [], seen = {}, errors = [];
    String(text).split(/\r?\n/).forEach(function (line, i) {
      var raw = line.trim();
      if (!raw) return;
      var m = raw.match(/^(.*?)[\s]*[,،\t;|–—-][\s]*(.+)$/);
      var name, val;
      if (m) {
        name = m[1].trim();
        val = normDigits(m[2]).replace(/[٬\s]/g, '').replace('٫', '.').replace(',', '.');
      } else {
        var parts = raw.split(/\s+/);
        if (parts.length < 2) { errors.push('السطر ' + ar(i + 1) + ': محتاج اسم وقيمة'); return; }
        val = normDigits(parts.pop()).replace(/[٬\s]/g, '').replace('٫', '.').replace(',', '.');
        name = parts.join(' ');
      }
      var num = Number(val);
      if (!isFinite(num)) { errors.push('السطر ' + ar(i + 1) + ': «' + raw + '» مش رقم'); return; }
      if (!name) name = 'بند ' + ar(rows.length + 1);
      if (seen[name] !== undefined) { rows[seen[name]].v += num; }
      else { seen[name] = rows.length; rows.push({ n: name, v: num }); }
    });
    if (rows.length === 0) errors.push('مفيش صفوف صالحة — اكتب سطر بالشكل: الاسم, ١٢٣');
    return { rows: rows, errors: errors };
  }

  /* ---------- رسم SVG ---------- */
  /* المقاس بيتحسب من عرض الصندوق نفسه، عشان النص يترسم بالبكسل الحقيقى
     مش مصغّر: الـSVG بـviewBox ٦٤٠ على موبايل ٣٩٠ كان بيصغّر خط ١٢px لـ٦px. */
  var W = 640, H = 380, PAD = 44;
  function sizeToBox() {
    var cw = Math.floor((el.chart.clientWidth || 340) - 16);
    if (cw < 240) cw = 240;
    W = cw;
    H = Math.round(Math.min(460, Math.max(300, cw * 0.82)));
    PAD = cw < 400 ? 40 : 46;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function cut(s, n) {
    s = String(s);
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }
  /* خلفية الرسم بيضاء دايمًا (فى الوضعين)، فلون النص ثابت غامق — ما يتغيّرش مع الثيم. */
  function ink() { return '#1a2521'; }
  function line() { return getComputedStyle(document.body).getPropertyValue('--line').trim() || '#d9d4c6'; }

  function frame(inner, label) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(label) + '">' +
      '<rect width="' + W + '" height="' + H + '" fill="#ffffff"/>' +
      '<g font-family="Segoe UI, Tahoma, Noto Naskh Arabic, Arial, sans-serif" direction="rtl">' + inner + '</g></svg>';
  }

  function niceMax(v) {
    if (v <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10));
    var n = v / p;
    var step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
    return step * p;
  }

  function axes(max) {
    var out = '', i, y, val;
    var top = PAD, bottom = H - PAD - 18;
    for (i = 0; i <= 4; i++) {
      val = max * i / 4;
      y = bottom - (bottom - top) * i / 4;
      out += '<line x1="' + PAD + '" y1="' + y.toFixed(1) + '" x2="' + (W - PAD) + '" y2="' + y.toFixed(1) + '" stroke="' + line() + '" stroke-width="1"/>';
      out += '<text x="' + (W - PAD + 6) + '" y="' + (y + 4).toFixed(1) + '" font-size="13" fill="#3a4740" text-anchor="end">' + fmt(val) + '</text>';
    }
    return out;
  }

  function chartBar(rows) {
    var max = niceMax(Math.max.apply(null, rows.map(function (r) { return Math.max(r.v, 0); })));
    var top = PAD, bottom = H - PAD - 18, plotH = bottom - top;
    var n = rows.length, slot = (W - 2 * PAD - 40) / n, bw = Math.min(56, slot * 0.62);
    var s = axes(max);
    rows.forEach(function (r, i) {
      var h = max ? Math.max(0, r.v) / max * plotH : 0;
      var x = PAD + 20 + slot * i + (slot - bw) / 2;
      s += '<rect x="' + x.toFixed(1) + '" y="' + (bottom - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="4" fill="' + PALETTE[i % PALETTE.length] + '"/>';
      s += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (bottom - h - 6).toFixed(1) + '" font-size="13.5" font-weight="700" fill="' + ink() + '" text-anchor="middle">' + fmt(r.v) + '</text>';
      s += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (bottom + 16) + '" font-size="13" fill="#3a4740" text-anchor="middle">' + esc(cut(r.n, 9)) + '</text>';
    });
    return s;
  }

  function chartLine(rows) {
    var max = niceMax(Math.max.apply(null, rows.map(function (r) { return Math.max(r.v, 0); })));
    var top = PAD, bottom = H - PAD - 18, plotH = bottom - top;
    var n = rows.length, slot = (W - 2 * PAD - 40) / Math.max(1, n - 1 || 1);
    var s = axes(max), pts = [];
    rows.forEach(function (r, i) {
      var x = PAD + 20 + slot * i;
      var y = bottom - (max ? Math.max(0, r.v) / max * plotH : 0);
      pts.push(x.toFixed(1) + ',' + y.toFixed(1));
      s += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4" fill="' + PALETTE[0] + '"/>';
      s += '<text x="' + x.toFixed(1) + '" y="' + (y - 10).toFixed(1) + '" font-size="13.5" font-weight="700" fill="' + ink() + '" text-anchor="middle">' + fmt(r.v) + '</text>';
      s += '<text x="' + x.toFixed(1) + '" y="' + (bottom + 16) + '" font-size="13" fill="#3a4740" text-anchor="middle">' + esc(cut(r.n, 9)) + '</text>';
    });
    if (pts.length > 1) {
      s += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + PALETTE[0] + '" stroke-width="2.5" stroke-linejoin="round"/>';
    }
    return s;
  }

  function chartHbar(rows) {
    var max = niceMax(Math.max.apply(null, rows.map(function (r) { return Math.max(r.v, 0); })));
    var n = rows.length, top = PAD, rowH = Math.min(48, (H - 2 * PAD) / n);
    var labelW = 110, plotW = W - 2 * PAD - labelW;
    var s = '';
    rows.forEach(function (r, i) {
      var y = top + i * rowH, h = Math.min(22, rowH * 0.55);
      var w = max ? Math.max(0, r.v) / max * plotW : 0;
      s += '<text x="' + (W - PAD) + '" y="' + (y + h / 2 + 4).toFixed(1) + '" font-size="13" fill="#3a4740" text-anchor="end">' + esc(cut(r.n, 14)) + '</text>';
      s += '<rect x="' + (W - PAD - labelW - w).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="4" fill="' + PALETTE[i % PALETTE.length] + '"/>';
      s += '<text x="' + (W - PAD - labelW + 8) + '" y="' + (y + h / 2 + 4).toFixed(1) + '" font-size="13.5" font-weight="700" fill="' + ink() + '" text-anchor="start">' + fmt(r.v) + '</text>';
    });
    return s;
  }

  function chartPie(rows) {
    var total = rows.reduce(function (a, r) { return a + Math.max(0, r.v); }, 0);
    if (!total) return '<text x="' + (W / 2) + '" y="' + (H / 2) + '" font-size="13" fill="#3a4740" text-anchor="middle">كل القيم صفر — مفيش دايرة تترسم</text>';
    var narrow = W < 430;
    /* على الشاشة الضيقة: دايرة فوق ومفتاح تحت. على الواسعة: دايرة يمين ومفتاح شمال. */
    var R = narrow ? Math.min(W * 0.30, H * 0.30) : Math.min(W * 0.20, H * 0.36);
    var r0 = R * 0.52;
    var cx = narrow ? W / 2 : W - (W * 0.30);
    var cy = narrow ? (H * 0.34) : (H / 2);
    var a0 = -Math.PI / 2;
    var s = '';
    rows.forEach(function (row, i) {
      var frac = Math.max(0, row.v) / total, a1 = a0 + frac * Math.PI * 2;
      var large = frac > 0.5 ? 1 : 0;
      var x0 = cx + R * Math.cos(a0), y0 = cy + R * Math.sin(a0);
      var x1 = cx + R * Math.cos(a1), y1 = cy + R * Math.sin(a1);
      var xi1 = cx + r0 * Math.cos(a1), yi1 = cy + r0 * Math.sin(a1);
      var xi0 = cx + r0 * Math.cos(a0), yi0 = cy + r0 * Math.sin(a0);
      if (frac > 0.999) {
        s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="' + PALETTE[i % PALETTE.length] + '"/>' +
             '<circle cx="' + cx + '" cy="' + cy + '" r="' + r0 + '" fill="#ffffff"/>';
      } else if (frac > 0) {
        s += '<path d="M' + x0.toFixed(1) + ' ' + y0.toFixed(1) +
             ' A' + R + ' ' + R + ' 0 ' + large + ' 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
             ' L' + xi1.toFixed(1) + ' ' + yi1.toFixed(1) +
             ' A' + r0 + ' ' + r0 + ' 0 ' + large + ' 0 ' + xi0.toFixed(1) + ' ' + yi0.toFixed(1) + ' Z" fill="' +
             PALETTE[i % PALETTE.length] + '"/>';
      }
      a0 = a1;
    });
    /* المفتاح: سطر لكل بند، جوه حدود الرسم فى الحالتين */
    var lh = narrow ? 22 : 26;
    var top = narrow ? (cy + R + 18) : (H / 2 - (rows.length * lh) / 2 + 8);
    rows.forEach(function (row, i) {
      var ly = top + i * lh;
      /* المفتاح بـdirection:ltr عشان موضع النص يبقى محسوب بالبكسل، والنص العربى
         نفسه بيتعرض صح بالـbidi جوه الصندوق */
      if (narrow) {
        var chipX = W - 22;
        s += '<rect x="' + chipX + '" y="' + (ly - 10) + '" width="12" height="12" rx="3" fill="' + PALETTE[i % PALETTE.length] + '"/>';
        s += '<text x="' + (chipX - 6) + '" y="' + ly + '" font-size="13" fill="' + ink() + '" text-anchor="end" direction="ltr">' + esc(cut(row.n, 12)) + ' — ' + fmt(row.v) + '</text>';
      } else {
        var lx = W * 0.44;
        s += '<rect x="' + (lx - 18) + '" y="' + (ly - 10) + '" width="12" height="12" rx="3" fill="' + PALETTE[i % PALETTE.length] + '"/>';
        s += '<text x="' + lx + '" y="' + ly + '" font-size="13" fill="' + ink() + '" text-anchor="start" direction="ltr">' + esc(cut(row.n, 12)) + ' — ' + fmt(row.v) + '</text>';
      }
    });
    return s;
  }

  function render() {
    sizeToBox();
    var parsed = parse(el.data.value);
    el.msg.className = 'msg' + (parsed.errors.length ? ' bad' : '');
    el.msg.textContent = parsed.errors.length ? parsed.errors[0] : '';
    if (!parsed.rows.length) { el.chart.innerHTML = ''; last = { rows: [], svg: '' }; return; }
    last.rows = parsed.rows;
    var inner = kind === 'bar' ? chartBar(parsed.rows)
      : kind === 'line' ? chartLine(parsed.rows)
      : kind === 'hbar' ? chartHbar(parsed.rows)
      : chartPie(parsed.rows);
    var label = 'رسم ' + ({ bar: 'أعمدة', line: 'خط', pie: 'دائري', hbar: 'أشرطة' })[kind] + ': ' +
      parsed.rows.map(function (r) { return r.n + ' ' + fmt(r.v); }).join('، ');
    last.svg = frame(inner, label);
    el.chart.innerHTML = last.svg;
    el.chart.setAttribute('aria-label', label);
  }

  /* ---------- حفظ واسترجاع ---------- */
  function save() {
    try { localStorage.setItem(K_DATA, el.data.value); } catch (e) { console.warn('تعذّر حفظ البيانات محليًا:', e); }
  }
  function load() {
    try { return localStorage.getItem(K_DATA); } catch (e) { console.warn('تعذّر قراءة البيانات المحفوظة:', e); return null; }
  }

  /* ---------- التنزيل ---------- */
  function download(name, blob) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function downloadSVG() {
    if (!last.svg) { el.msg.className = 'msg bad'; el.msg.textContent = 'مفيش رسم ينزل — اكتب بيانات أول.'; return; }
    download('mibyan.svg', new Blob([last.svg], { type: 'image/svg+xml;charset=utf-8' }));
  }

  function downloadPNG() {
    if (!last.svg) { el.msg.className = 'msg bad'; el.msg.textContent = 'مفيش رسم ينزل — اكتب بيانات أول.'; return; }
    var img = new Image();
    var url = URL.createObjectURL(new Blob([last.svg], { type: 'image/svg+xml;charset=utf-8' }));
    img.onload = function () {
      var scale = 2;
      var cv = document.createElement('canvas');
      cv.width = W * scale; cv.height = H * scale;
      var ctx = cv.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      cv.toBlob(function (b) {
        if (b) download('mibyan.png', b);
        else { el.msg.className = 'msg bad'; el.msg.textContent = 'تعذّر تكوين الصورة.'; }
      }, 'image/png');
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      el.msg.className = 'msg bad';
      el.msg.textContent = 'تعذّر تحويل الرسم لصورة — جرّب تنزيل SVG.';
    };
    img.src = url;
  }

  /* ---------- الوضع الليلي ---------- */
  function paintTheme() {
    var dark = document.documentElement.dataset.theme === 'dark';
    el.ico.textContent = dark ? '☀' : '◐';
    el.theme.setAttribute('aria-pressed', dark ? 'true' : 'false');
  }
  function toggleTheme() {
    var dark = document.documentElement.dataset.theme === 'dark';
    var next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(K_THEME, next); } catch (e) { console.warn('تعذّر حفظ الوضع:', e); }
    paintTheme();
    render();
  }

  /* ---------- الأحداث ---------- */
  el.data.addEventListener('input', function () { save(); render(); });
  el.segs.forEach(function (b) {
    b.addEventListener('click', function () {
      kind = b.getAttribute('data-kind');
      el.segs.forEach(function (o) { o.classList.toggle('is-on', o === b); });
      render();
    });
  });
  el.sample.addEventListener('click', function () { el.data.value = SAMPLE; save(); render(); });
  el.clear.addEventListener('click', function () { el.data.value = ''; save(); render(); el.data.focus(); });
  el.png.addEventListener('click', downloadPNG);
  el.svg.addEventListener('click', downloadSVG);
  el.theme.addEventListener('click', toggleTheme);
  window.addEventListener('resize', function () { /* الرسم SVG بيتمدد بالـCSS */ });

  /* ---------- بداية ---------- */
  /* ?kind=bar|line|pie|hbar بيفتح على نوع معيّن — مفيد للمشاركة وللفحص الآلى */
  try {
    var qk = new URLSearchParams(location.search).get('kind');
    if (qk && ['bar', 'line', 'pie', 'hbar'].indexOf(qk) >= 0) {
      kind = qk;
      el.segs.forEach(function (o) { o.classList.toggle('is-on', o.getAttribute('data-kind') === qk); });
    }
  } catch (e) { console.warn('تعذّر قراءة نوع الرسم من الرابط:', e); }

  var saved = load();
  el.data.value = saved === null ? SAMPLE : saved;
  paintTheme();
  render();
})();
