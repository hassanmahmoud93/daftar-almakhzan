/* دفتر المخزن — تطبيق بسيط لصاحب محل صغير
   البيانات كلها على الجهاز (localStorage) — يشتغل من غير نت. */
(function () {
  'use strict';

  var KEY = 'daftar_makhzan_v1';
  var WA = '201004449616';
  var WA_TEXT = 'السلام عليكم، شفت أبليكشن «دفتر المخزن» وعايز نسخة باسم شركتي.';

  var state = load();
  var ui = { tab: 'home', filter: 'all', search: '' };

  /* ---------- تخزين ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return { items: [], moves: [], v: 1 };
      var s = JSON.parse(raw);
      s.items = Array.isArray(s.items) ? s.items : [];
      s.moves = Array.isArray(s.moves) ? s.moves : [];
      return s;
    } catch (e) {
      return { items: [], moves: [], v: 1 };
    }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { toast('مش قادر أحفظ على الجهاز'); }
  }

  /* ---------- أدوات ---------- */
  function num(v) { var n = parseFloat(String(v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function money(n) {
    var v = Math.round((n + Number.EPSILON) * 100) / 100;
    return v.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج.م';
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function el(html) { var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function when(ts) {
    var d = new Date(ts), now = new Date();
    var sameDay = d.toDateString() === now.toDateString();
    var t = d.toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' });
    if (sameDay) return 'النهاردة ' + t;
    return d.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short' }) + ' — ' + t;
  }
  var toastTimer;
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add('hidden'); }, 2600);
  }

  /* ---------- حسابات ---------- */
  function itemById(id) {
    for (var i = 0; i < state.items.length; i++) if (state.items[i].id === id) return state.items[i];
    return null;
  }
  function stats() {
    var stockValue = 0, sellValue = 0, low = [];
    state.items.forEach(function (it) {
      stockValue += it.qty * it.buy;
      sellValue += it.qty * it.sell;
      if (it.qty <= 0) low.push(it);
      else if (it.qty <= (it.min || 0)) low.push(it);
    });
    var realProfit = 0, todaySales = 0, today = new Date().toDateString();
    state.moves.forEach(function (m) {
      if (m.type !== 'sell') return;
      realProfit += (m.price - m.cost) * m.qty;
      if (new Date(m.ts).toDateString() === today) todaySales += m.price * m.qty;
    });
    return {
      stockValue: stockValue, sellValue: sellValue, expected: sellValue - stockValue,
      realProfit: realProfit, todaySales: todaySales, low: low
    };
  }

  /* ---------- رسم ---------- */
  function render() {
    var s = stats();
    document.getElementById('stockValue').textContent = money(s.stockValue);
    document.getElementById('realProfit').textContent = money(s.realProfit);
    document.getElementById('todaySales').textContent = money(s.todaySales);
    var exp = document.getElementById('expProfit');
    if (exp) exp.textContent = 'لو بعت الباقي كله: +' + money(s.expected);
    document.getElementById('itemsCount').textContent = state.items.length;
    document.getElementById('lowCount').textContent = s.low.length;
    document.getElementById('movesCount').textContent = state.moves.length;

    // النواقص
    var lowList = document.getElementById('lowList');
    lowList.innerHTML = '';
    document.getElementById('lowHint').textContent = s.low.length ? s.low.length + ' صنف' : '';
    if (!s.low.length) {
      lowList.appendChild(el('<li><span class="grow muted">تمام — كل الأصناف موجودة.</span></li>'));
    } else {
      s.low.slice(0, 8).forEach(function (it) {
        var li = el('<li><div class="grow"><span class="name">' + esc(it.name) + '</span>' +
          '<span class="sub">' + (it.qty <= 0 ? 'خلص تمامًا' : 'فاضل ' + it.qty + ' بس') + '</span></div></li>');
        var b = el('<button class="btn buy small">اشتريت</button>');
        b.addEventListener('click', function () { buySheet(it.id); });
        li.appendChild(b);
        lowList.appendChild(li);
      });
    }

    // آخر الحركات
    var rec = document.getElementById('recentMoves');
    rec.innerHTML = '';
    var last = state.moves.slice(0, 4);
    if (!last.length) rec.appendChild(el('<li><span class="grow muted">مفيش حركة لسه.</span></li>'));
    last.forEach(function (m) { rec.appendChild(moveRow(m)); });

    renderItems();
    renderMoves();
  }

  function renderItems() {
    var list = document.getElementById('itemsList');
    var empty = document.getElementById('itemsEmpty');
    list.innerHTML = '';
    var q = ui.search.trim();
    var items = state.items.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); });
    if (q) items = items.filter(function (it) { return it.name.indexOf(q) !== -1; });
    empty.classList.toggle('hidden', state.items.length > 0);
    if (state.items.length && !items.length) {
      list.appendChild(el('<li><span class="grow muted">مفيش صنف بالاسم ده.</span></li>'));
    }
    items.forEach(function (it) {
      var cls = it.qty <= 0 ? 'out' : (it.qty <= (it.min || 0) ? 'low' : '');
      var li = el(
        '<li>' +
        '<div class="item-top">' +
          '<div class="grow">' +
            '<span class="name">' + esc(it.name) + '</span>' +
            '<div class="item-prices">شراء ' + money(it.buy) + ' · بيع ' + money(it.sell) + '</div>' +
          '</div>' +
          '<span class="qty-chip ' + cls + '">' + it.qty + ' قطعة</span>' +
          '<button class="kebab" aria-label="خيارات">⋯</button>' +
        '</div>' +
        '<div class="item-actions">' +
          '<button class="btn sell">بيع</button>' +
          '<button class="btn buy">شراء</button>' +
        '</div>' +
        '</li>'
      );
      li.querySelector('.btn.sell').addEventListener('click', function () { quickSell(it.id); });
      li.querySelector('.btn.buy').addEventListener('click', function () { quickBuy(it.id); });
      li.querySelector('.kebab').addEventListener('click', function () { itemSheet(it.id); });
      list.appendChild(li);
    });
  }

  function moveRow(m) {
    var isSell = m.type === 'sell';
    return el(
      '<li>' +
        '<div class="grow">' +
          '<span class="name">' + esc(m.name) + ' <span class="badge ' + (isSell ? 'sell' : 'buy') + '">' + (isSell ? 'بيع' : 'شراء') + '</span></span>' +
          '<span class="sub">' + m.qty + ' × ' + money(m.price) + ' · ' + when(m.ts) + '</span>' +
        '</div>' +
        '<span class="amount ' + (isSell ? 'sell' : 'buy') + '">' + (isSell ? '+' : '−') + money(m.price * m.qty) + '</span>' +
      '</li>'
    );
  }

  function renderMoves() {
    var list = document.getElementById('movesList');
    var empty = document.getElementById('movesEmpty');
    list.innerHTML = '';
    var moves = state.moves.filter(function (m) {
      return ui.filter === 'all' ? true : m.type === ui.filter;
    });
    empty.classList.toggle('hidden', moves.length > 0);
    moves.slice(0, 200).forEach(function (m) { list.appendChild(moveRow(m)); });
  }

  /* ---------- حركات ---------- */
  function quickSell(id) {
    var it = itemById(id);
    if (!it) return;
    if (it.qty <= 0) {
      toast('«' + it.name + '» خلص — سجّل شراء الأول');
      return;
    }
    it.qty -= 1;
    state.moves.unshift({
      id: uid(), ts: Date.now(), type: 'sell', itemId: it.id, name: it.name,
      qty: 1, price: it.sell, cost: it.buy
    });
    save(); render();
    toast('اتسجل بيع «' + it.name + '» — فاضل ' + it.qty);
  }

  function quickBuy(id) {
    var it = itemById(id);
    if (!it) return;
    it.qty += 1;
    state.moves.unshift({
      id: uid(), ts: Date.now(), type: 'buy', itemId: it.id, name: it.name,
      qty: 1, price: it.buy, cost: it.buy
    });
    save(); render();
    toast('اتسجل شراء «' + it.name + '» — بقى ' + it.qty);
  }

  function applyMove(it, type, qty, price, updatePrice) {
    if (type === 'sell') {
      if (qty > it.qty) { toast('الكمية الموجودة ' + it.qty + ' بس'); return false; }
      it.qty -= qty;
      state.moves.unshift({
        id: uid(), ts: Date.now(), type: 'sell', itemId: it.id, name: it.name,
        qty: qty, price: price, cost: it.buy
      });
      if (updatePrice && price > 0) it.sell = price;
      toast('اتسجل بيع ' + qty + ' — فاضل ' + it.qty);
    } else {
      it.qty += qty;
      state.moves.unshift({
        id: uid(), ts: Date.now(), type: 'buy', itemId: it.id, name: it.name,
        qty: qty, price: price, cost: price
      });
      if (updatePrice && price > 0) it.buy = price;
      toast('اتسجل شراء ' + qty + ' — بقى ' + it.qty);
    }
    save(); render();
    return true;
  }

  /* ---------- شيتات ---------- */
  var wrap = document.getElementById('sheetWrap');
  var sheet = document.getElementById('sheet');
  function openSheet(html) {
    sheet.innerHTML = html;
    wrap.classList.remove('hidden');
    var first = sheet.querySelector('input');
    if (first) setTimeout(function () { first.focus(); }, 120);
  }
  function closeSheet() { wrap.classList.add('hidden'); sheet.innerHTML = ''; }
  wrap.addEventListener('click', function (e) { if (e.target === wrap) closeSheet(); });

  function itemSheet(id) {
    var it = id ? itemById(id) : null;
    var isNew = !it;
    var d = it || { name: '', buy: '', sell: '', qty: '', min: 3 };
    openSheet(
      '<button class="sheet-close" data-x>×</button>' +
      '<h3>' + (isNew ? 'صنف جديد' : 'تعديل الصنف') + '</h3>' +
      '<div class="field"><label>اسم الصنف</label><input id="f-name" value="' + esc(d.name) + '" placeholder="مثال: شاي العروسة 250 جم"></div>' +
      '<div class="row2">' +
        '<div class="field"><label>سعر الشراء</label><input id="f-buy" inputmode="decimal" value="' + (d.buy === '' ? '' : d.buy) + '" placeholder="0"></div>' +
        '<div class="field"><label>سعر البيع</label><input id="f-sell" inputmode="decimal" value="' + (d.sell === '' ? '' : d.sell) + '" placeholder="0"></div>' +
      '</div>' +
      '<div class="row2">' +
        '<div class="field"><label>الكمية</label><input id="f-qty" inputmode="numeric" value="' + (d.qty === '' ? '' : d.qty) + '" placeholder="0"></div>' +
        '<div class="field"><label>تنبيه عند (أقل من)</label><input id="f-min" inputmode="numeric" value="' + (d.min === '' ? '' : d.min) + '" placeholder="3"></div>' +
      '</div>' +
      '<p class="hint">الكمية اللي هتدخلها هي الكمية الحالية في المحل.</p>' +
      (isNew ? '' :
        '<div class="sheet-actions" style="margin-bottom:10px">' +
          '<button class="btn sell" id="f-sellqty">بيع كمية</button>' +
          '<button class="btn buy" id="f-buyqty">شراء كمية</button>' +
        '</div>') +
      '<div class="sheet-actions">' +
        '<button class="btn primary" id="f-save">' + (isNew ? 'أضف الصنف' : 'احفظ') + '</button>' +
        (isNew ? '' : '<button class="btn danger" id="f-del">حذف</button>') +
      '</div>'
    );
    sheet.querySelector('[data-x]').addEventListener('click', closeSheet);
    sheet.querySelector('#f-save').addEventListener('click', function () {
      var name = sheet.querySelector('#f-name').value.trim();
      if (!name) { toast('اكتب اسم الصنف'); return; }
      var buy = num(sheet.querySelector('#f-buy').value);
      var sell = num(sheet.querySelector('#f-sell').value);
      var qty = Math.round(num(sheet.querySelector('#f-qty').value));
      var min = Math.round(num(sheet.querySelector('#f-min').value));
      if (isNew) {
        state.items.push({ id: uid(), name: name, buy: buy, sell: sell, qty: qty, min: min, createdAt: Date.now() });
        state.moves.unshift({
          id: uid(), ts: Date.now(), type: 'buy', itemId: state.items[state.items.length - 1].id,
          name: name, qty: qty, price: buy, cost: buy, note: 'رصيد افتتاحي'
        });
        toast('اتضاف «' + name + '»');
      } else {
        it.name = name; it.buy = buy; it.sell = sell; it.qty = qty; it.min = min;
        toast('اتحفظ');
      }
      save(); render(); closeSheet();
    });
    var sq = sheet.querySelector('#f-sellqty');
    if (sq) sq.addEventListener('click', function () { closeSheet(); sellSheet(it.id); });
    var bq = sheet.querySelector('#f-buyqty');
    if (bq) bq.addEventListener('click', function () { closeSheet(); buySheet(it.id); });
    var del = sheet.querySelector('#f-del');
    if (del) del.addEventListener('click', function () {
      if (!confirm('تحذف «' + it.name + '»؟ الحركات القديمة هتفضل في السجل.')) return;
      state.items = state.items.filter(function (x) { return x.id !== it.id; });
      save(); render(); closeSheet();
      toast('اتحذف');
    });
  }

  function buySheet(id) {
    var it = itemById(id);
    if (!it) return;
    openSheet(
      '<button class="sheet-close" data-x>×</button>' +
      '<h3>شراء — ' + esc(it.name) + '</h3>' +
      '<div class="field"><label>الكمية اللي اشتريتها</label>' +
        '<div class="stepper"><button data-step="-1">−</button><input id="q-qty" inputmode="numeric" value="1"><button data-step="1">+</button></div>' +
      '</div>' +
      '<div class="field"><label>سعر الشراء للقطعة</label><input id="q-price" inputmode="decimal" value="' + it.buy + '"></div>' +
      '<p class="hint">سعر الشراء الحالي للصنف ' + money(it.buy) + ' — لو غيّرته هيتحدّث للصنف كله.</p>' +
      '<div class="sheet-actions"><button class="btn primary" id="q-ok">سجّل الشراء</button></div>'
    );
    bindStepper();
    sheet.querySelector('[data-x]').addEventListener('click', closeSheet);
    sheet.querySelector('#q-ok').addEventListener('click', function () {
      var qty = Math.round(num(sheet.querySelector('#q-qty').value));
      var price = num(sheet.querySelector('#q-price').value);
      if (qty <= 0) { toast('الكمية لازم تكون أكبر من صفر'); return; }
      var changed = Math.abs(price - it.buy) > 0.0001;
      applyMove(it, 'buy', qty, price, changed);
      closeSheet();
    });
  }

  function sellSheet(id) {
    var it = itemById(id);
    if (!it) return;
    openSheet(
      '<button class="sheet-close" data-x>×</button>' +
      '<h3>بيع — ' + esc(it.name) + '</h3>' +
      '<div class="field"><label>الكمية</label>' +
        '<div class="stepper"><button data-step="-1">−</button><input id="q-qty" inputmode="numeric" value="1"><button data-step="1">+</button></div>' +
      '</div>' +
      '<div class="field"><label>سعر البيع للقطعة</label><input id="q-price" inputmode="decimal" value="' + it.sell + '"></div>' +
      '<div class="summary">المتاح: <b>' + it.qty + '</b> · الربح في القطعة: <b>' + money(it.sell - it.buy) + '</b></div>' +
      '<div class="sheet-actions"><button class="btn sell" id="q-ok">سجّل البيع</button></div>'
    );
    bindStepper();
    sheet.querySelector('[data-x]').addEventListener('click', closeSheet);
    sheet.querySelector('#q-ok').addEventListener('click', function () {
      var qty = Math.round(num(sheet.querySelector('#q-qty').value));
      var price = num(sheet.querySelector('#q-price').value);
      if (qty <= 0) { toast('الكمية لازم تكون أكبر من صفر'); return; }
      if (applyMove(it, 'sell', qty, price, false)) closeSheet();
    });
  }

  function bindStepper() {
    Array.prototype.forEach.call(sheet.querySelectorAll('[data-step]'), function (b) {
      b.addEventListener('click', function () {
        var inp = sheet.querySelector('#q-qty');
        var v = Math.round(num(inp.value)) + parseInt(b.getAttribute('data-step'), 10);
        inp.value = Math.max(1, v);
      });
    });
  }

  function backupSheet() {
    openSheet(
      '<button class="sheet-close" data-x>×</button>' +
      '<h3>نسخة احتياطية</h3>' +
      '<p class="muted">البيانات متخزنة على الموبايل بس. نزّل نسخة كل فترة، أو انقلها لموبايل تاني.</p>' +
      '<div class="sheet-actions" style="margin-top:12px">' +
        '<button class="btn primary" id="b-out">نزّل نسخة</button>' +
        '<button class="btn ghost" id="b-in">استرجع نسخة</button>' +
      '</div>' +
      '<input type="file" id="b-file" accept="application/json,.json" class="hidden">' +
      '<p class="hint" style="margin-top:12px">الاسترجاع بيستبدل البيانات الحالية كلها.</p>'
    );
    sheet.querySelector('[data-x]').addEventListener('click', closeSheet);
    sheet.querySelector('#b-out').addEventListener('click', function () {
      var data = JSON.stringify(state, null, 2);
      var blob = new Blob([data], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'daftar-makhzan-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
      toast('النسخة اتنزلت');
    });
    sheet.querySelector('#b-in').addEventListener('click', function () {
      sheet.querySelector('#b-file').click();
    });
    sheet.querySelector('#b-file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var s = JSON.parse(r.result);
          if (!s || !Array.isArray(s.items)) throw new Error('bad');
          state = s;
          state.moves = Array.isArray(state.moves) ? state.moves : [];
          save(); render(); closeSheet();
          toast('اتسترجعت البيانات');
        } catch (err) { toast('الملف مش صالح'); }
      };
      r.readAsText(f);
    });
  }

  /* ---------- تنقّل ---------- */
  function goTab(name) {
    ui.tab = name;
    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
      t.classList.toggle('active', t.id === 'tab-' + name);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.tab-btn'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === name);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  document.querySelectorAll('.tab-btn').forEach(function (b) {
    b.addEventListener('click', function () { goTab(b.getAttribute('data-tab')); });
  });
  document.querySelectorAll('[data-goto]').forEach(function (b) {
    b.addEventListener('click', function () { goTab(b.getAttribute('data-goto')); });
  });
  document.getElementById('addBtn').addEventListener('click', function () { itemSheet(null); });
  document.getElementById('search').addEventListener('input', function (e) {
    ui.search = e.target.value; renderItems();
  });
  document.getElementById('backupBtn').addEventListener('click', backupSheet);
  document.querySelectorAll('#moveFilter .seg-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      ui.filter = b.getAttribute('data-filter');
      document.querySelectorAll('#moveFilter .seg-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
      renderMoves();
    });
  });

  var waLink = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(WA_TEXT);
  document.getElementById('waTop').href = waLink;
  document.getElementById('waBottom').href = waLink;

  /* ---------- تشغيل ---------- */
  render();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
})();
