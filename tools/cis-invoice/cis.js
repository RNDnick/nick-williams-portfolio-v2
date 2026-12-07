(function () {
  'use strict';

  var BUSINESS_KEY = 'nw-cis-invoice-business-v1';
  var INVOICES_KEY = 'nw-cis-invoice-saved-v1';

  // ---- Rules -------------------------------------------------------------

  var CIS = {
    none:  { label: 'No CIS deduction (customer isn\'t a CIS contractor)', rate: 0 },
    reg:   { label: 'Registered for CIS: 20%', rate: 20 },
    unreg: { label: 'Not registered for CIS: 30%', rate: 30 },
    gross: { label: 'Gross payment status: 0%', rate: 0 }
  };

  var VAT = {
    none: { label: 'Not VAT registered', rate: 0 },
    std:  { label: 'Standard rate 20%', rate: 20 },
    red:  { label: 'Reduced rate 5%', rate: 5 },
    zero: { label: 'Zero rated 0%', rate: 0 },
    rc20: { label: 'Domestic reverse charge (standard rate, 20%)', rate: 20, reverse: true },
    rc5:  { label: 'Domestic reverse charge (reduced rate, 5%)', rate: 5, reverse: true }
  };

  var TYPES = {
    labour:      'Labour',
    materials:   'Materials (you paid for)',
    plant:       'Plant hire',
    consumables: 'Fuel & consumables'
  };

  function roundMoney(n) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }

  /**
   * The whole calculation, kept free of the page so it's easy to test.
   * CIS is charged on labour only. VAT is worked out on the whole invoice,
   * except under the reverse charge, where the VAT is shown but not added.
   */
  function compute(inv) {
    var labour = 0;
    var other = 0;
    inv.lines.forEach(function (l) {
      var amount = roundMoney((Number(l.qty) || 0) * (Number(l.unitPrice) || 0));
      if (l.type === 'labour') labour += amount; else other += amount;
    });
    labour = roundMoney(labour);
    other = roundMoney(other);
    var subtotal = roundMoney(labour + other);

    var vat = VAT[inv.vat] || VAT.none;
    var vatRaw = roundMoney(subtotal * vat.rate / 100);
    var vatAdded = vat.reverse ? 0 : vatRaw;
    var reverseVat = vat.reverse ? vatRaw : 0;
    var total = roundMoney(subtotal + vatAdded);

    var cis = CIS[inv.cis] || CIS.none;
    var cisAmount = roundMoney(labour * cis.rate / 100);

    return {
      labour: labour, other: other, subtotal: subtotal,
      vatRate: vat.rate, vatAdded: vatAdded, reverseVat: reverseVat, reverse: !!vat.reverse,
      total: total, cisRate: cis.rate, cisAmount: cisAmount,
      net: roundMoney(total - cisAmount)
    };
  }

  // ---- Small helpers ------------------------------------------------------

  var $ = function (id) { return document.getElementById(id); };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function newId() { return 'i-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8); }

  function pad(n) { return String(n).padStart(2, '0'); }
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return dateKey(new Date()); }

  function addDays(key, days) {
    var d = new Date(key + 'T00:00:00');
    if (isNaN(d.getTime())) d = new Date();
    d.setDate(d.getDate() + days);
    return dateKey(d);
  }

  function fmtDate(key) {
    var d = new Date(key + 'T00:00:00');
    return isNaN(d.getTime()) ? (key || '') : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function fmtMoney(n) {
    var v = roundMoney(n);
    return (v < 0 ? '-£' : '£') + Math.abs(v).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  /** The UK tax year runs 6 April to 5 April. Returns the starting year, e.g. 2026 for 2026/27. */
  function taxYearStart(key) {
    var d = new Date(key + 'T00:00:00');
    if (isNaN(d.getTime())) d = new Date();
    var y = d.getFullYear();
    var beforeApril6 = d.getMonth() < 3 || (d.getMonth() === 3 && d.getDate() < 6);
    return beforeApril6 ? y - 1 : y;
  }
  function taxYearLabel(start) { return start + '/' + pad((start + 1) % 100); }

  // ---- Saved data ----------------------------------------------------------

  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage full or blocked */ }
  }

  var business = readJSON(BUSINESS_KEY, {});
  var saved = readJSON(INVOICES_KEY, []);
  if (!Array.isArray(saved)) saved = [];
  var nextNumber = Number(business.nextNumber) || 1;

  function autoNumber() { return 'INV-' + String(nextNumber).padStart(4, '0'); }

  // ---- Form elements -------------------------------------------------------

  var f = {
    bizName: $('biz-name'), bizAddress: $('biz-address'), bizUtr: $('biz-utr'), bizVat: $('biz-vat'), bizPayment: $('biz-payment'),
    custName: $('cust-name'), custAddress: $('cust-address'), jobRef: $('job-ref'),
    number: $('inv-number'), date: $('inv-date'), terms: $('inv-terms'),
    vat: $('vat-mode'), cis: $('cis-status'), notes: $('inv-notes')
  };
  var linesBox = $('inv-lines');
  var preview = $('inv-preview');
  var hintsBox = $('cis-hints');
  var editLabel = $('edit-label');

  var lines = [];
  var editingId = null; // id of the saved invoice being edited, or null for a new one

  function fillSelect(select, map) {
    Object.keys(map).forEach(function (key) {
      var o = el('option', '', typeof map[key] === 'string' ? map[key] : map[key].label);
      o.value = key;
      select.appendChild(o);
    });
  }
  fillSelect(f.vat, VAT);
  fillSelect(f.cis, CIS);

  // ---- Line rows -----------------------------------------------------------

  function createLineRow(item) {
    var row = el('div', 'inv-line');
    row.setAttribute('data-id', item.id);

    var desc = el('input');
    desc.type = 'text';
    desc.placeholder = 'Description';
    desc.setAttribute('aria-label', 'Description');
    desc.value = item.description;
    desc.className = 'inv-line-desc';
    desc.addEventListener('input', function () { item.description = desc.value; renderAll(); });

    var type = el('select', 'inv-line-type');
    type.setAttribute('aria-label', 'Type of work');
    Object.keys(TYPES).forEach(function (k) {
      var o = el('option', '', TYPES[k]);
      o.value = k;
      type.appendChild(o);
    });
    type.value = item.type;
    type.addEventListener('change', function () { item.type = type.value; renderAll(); });

    var qty = el('input', 'inv-line-qty');
    qty.type = 'number'; qty.min = '0'; qty.step = '0.5';
    qty.setAttribute('aria-label', 'Quantity');
    qty.value = String(item.qty);
    qty.addEventListener('input', function () { item.qty = Number(qty.value) || 0; updateAmount(); renderAll(); });

    var price = el('input', 'inv-line-price');
    price.type = 'number'; price.min = '0'; price.step = '0.01';
    price.setAttribute('aria-label', 'Unit price in pounds');
    price.value = String(item.unitPrice);
    price.addEventListener('input', function () { item.unitPrice = Number(price.value) || 0; updateAmount(); renderAll(); });

    var amount = el('div', 'inv-line-amount');
    function updateAmount() { amount.textContent = fmtMoney((item.qty || 0) * (item.unitPrice || 0)); }
    updateAmount();

    var remove = el('button', 'quote-line-remove', '×');
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Remove line');
    remove.addEventListener('click', function () {
      lines = lines.filter(function (l) { return l.id !== item.id; });
      row.remove();
      renderAll();
    });

    [desc, type, qty, price, amount, remove].forEach(function (n) { row.appendChild(n); });
    return row;
  }

  function addLine(type, description) {
    var item = { id: newId(), description: description || '', type: type || 'labour', qty: 1, unitPrice: 0 };
    lines.push(item);
    linesBox.appendChild(createLineRow(item));
    renderAll();
    return item;
  }

  function rebuildLines() {
    linesBox.textContent = '';
    lines.forEach(function (item) { linesBox.appendChild(createLineRow(item)); });
  }

  // ---- Current invoice <-> form --------------------------------------------

  function currentInvoice() {
    return {
      number: f.number.value.trim(), date: f.date.value || today(), terms: Number(f.terms.value) || 0,
      custName: f.custName.value.trim(), custAddress: f.custAddress.value.trim(), jobRef: f.jobRef.value.trim(),
      lines: lines.map(function (l) { return { description: l.description, type: l.type, qty: l.qty, unitPrice: l.unitPrice }; }),
      vat: f.vat.value, cis: f.cis.value, notes: f.notes.value.trim()
    };
  }

  function loadInvoice(inv) {
    f.number.value = inv.number || '';
    f.date.value = inv.date || today();
    f.terms.value = inv.terms != null ? inv.terms : 14;
    f.custName.value = inv.custName || '';
    f.custAddress.value = inv.custAddress || '';
    f.jobRef.value = inv.jobRef || '';
    f.vat.value = VAT[inv.vat] ? inv.vat : 'none';
    f.cis.value = CIS[inv.cis] ? inv.cis : 'none';
    f.notes.value = inv.notes || '';
    lines = (inv.lines || []).map(function (l) {
      return { id: newId(), description: l.description || '', type: TYPES[l.type] ? l.type : 'labour', qty: Number(l.qty) || 0, unitPrice: Number(l.unitPrice) || 0 };
    });
    if (!lines.length) lines = [{ id: newId(), description: '', type: 'labour', qty: 1, unitPrice: 0 }];
    rebuildLines();
  }

  function startNew() {
    editingId = null;
    loadInvoice({
      number: autoNumber(), date: today(), terms: Number(business.terms) || 14,
      vat: business.vat || (f.bizVat.value.trim() ? 'std' : 'none'), cis: business.cis || 'reg',
      lines: [{ description: '', type: 'labour', qty: 1, unitPrice: 0 }, { description: '', type: 'materials', qty: 1, unitPrice: 0 }]
    });
    renderAll();
  }

  // ---- Preview -------------------------------------------------------------

  function dueDate(inv) { return addDays(inv.date, inv.terms); }

  function renderPreview() {
    var inv = currentInvoice();
    var t = compute(inv);
    preview.textContent = '';

    var header = el('div', 'qp-header');
    var from = el('div');
    from.appendChild(el('div', 'qp-business-name', f.bizName.value.trim() || 'Your business name'));
    var addr = el('div', 'qp-business-contact', f.bizAddress.value.trim());
    addr.style.whiteSpace = 'pre-line';
    from.appendChild(addr);
    var ids = [];
    if (f.bizUtr.value.trim()) ids.push('UTR: ' + f.bizUtr.value.trim());
    if (f.bizVat.value.trim()) ids.push('VAT no: ' + f.bizVat.value.trim());
    if (ids.length) from.appendChild(el('div', 'qp-business-contact', ids.join('  ·  ')));

    var meta = el('div', 'qp-meta');
    meta.appendChild(el('div', 'qp-title', t.reverse || inv.vat !== 'none' ? 'VAT INVOICE' : 'INVOICE'));
    meta.appendChild(el('div', '', 'No: ' + (inv.number || '—')));
    meta.appendChild(el('div', '', 'Date: ' + fmtDate(inv.date)));
    meta.appendChild(el('div', '', 'Due: ' + fmtDate(dueDate(inv))));
    header.appendChild(from);
    header.appendChild(meta);
    preview.appendChild(header);

    var client = el('div', 'qp-client');
    client.appendChild(el('div', 'qp-client-label', 'Invoice to'));
    client.appendChild(el('div', 'qp-client-name', inv.custName || 'Customer name'));
    var ca = el('div', 'qp-job-desc', inv.custAddress);
    client.appendChild(ca);
    if (inv.jobRef) client.appendChild(el('div', 'qp-job-desc', 'Job: ' + inv.jobRef));
    preview.appendChild(client);

    var table = el('table', 'qp-table');
    var head = el('tr');
    ['Description', 'Qty', 'Unit price', 'Amount'].forEach(function (h) { head.appendChild(el('th', '', h)); });
    var thead = el('thead'); thead.appendChild(head); table.appendChild(thead);
    var tbody = el('tbody');
    inv.lines.forEach(function (l) {
      var tr = el('tr');
      var td = el('td');
      td.appendChild(document.createTextNode(l.description || '—'));
      if (l.type !== 'labour') td.appendChild(el('span', 'inv-type-tag', TYPES[l.type]));
      tr.appendChild(td);
      tr.appendChild(el('td', '', String(l.qty)));
      tr.appendChild(el('td', '', fmtMoney(l.unitPrice)));
      tr.appendChild(el('td', '', fmtMoney((Number(l.qty) || 0) * (Number(l.unitPrice) || 0))));
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    preview.appendChild(table);

    var totals = el('div', 'qp-totals');
    function row(label, value, cls) {
      var r = el('div', 'qp-totals-row' + (cls ? ' ' + cls : ''));
      r.appendChild(el('span', '', label));
      r.appendChild(el('span', '', value));
      totals.appendChild(r);
    }
    row('Labour', fmtMoney(t.labour), 'inv-sub');
    row('Materials, plant and other', fmtMoney(t.other), 'inv-sub');
    row('Net total', fmtMoney(t.subtotal));
    if (t.reverse) row('VAT (reverse charge)', 'Not charged');
    else if (inv.vat !== 'none') row('VAT (' + t.vatRate + '%)', fmtMoney(t.vatAdded));
    row('Invoice total', fmtMoney(t.total), 'qp-total');
    if (t.cisRate > 0) {
      row('Less CIS deduction (' + t.cisRate + '% of ' + fmtMoney(t.labour) + ' labour)', '-' + fmtMoney(t.cisAmount), 'qp-deposit');
      row('Net amount payable to you', fmtMoney(t.net), 'qp-total inv-net');
    }
    preview.appendChild(totals);

    var foot = [];
    if (t.reverse) {
      foot.push('Domestic reverse charge applies: VAT Act 1994 Section 55A. The customer must account to HMRC for the VAT. VAT due under the reverse charge: ' + fmtMoney(t.reverseVat) + ' at ' + t.vatRate + '% (not included in the total above).');
    }
    if (t.cisRate > 0) {
      foot.push('The CIS deduction is made from the labour element only. Materials, plant hire and consumables are paid in full.');
    }
    if (f.bizPayment.value.trim()) foot.push('Payment details:\n' + f.bizPayment.value.trim());
    if (inv.notes) foot.push(inv.notes);
    if (foot.length) {
      var footer = el('div', 'qp-footer', foot.join('\n\n'));
      preview.appendChild(footer);
    }
  }

  // ---- Hints ----------------------------------------------------------------

  function renderHints() {
    hintsBox.textContent = '';
    var v = f.vat.value, c = f.cis.value;
    var items = [];
    if (VAT[v].reverse && c === 'none') {
      items.push(['warn', 'The reverse charge only applies when your customer reports payments under CIS. If they aren\'t a CIS contractor, charge VAT normally.']);
    }
    if (VAT[v].reverse && !f.bizVat.value.trim()) {
      items.push(['warn', 'Add your VAT number above. A VAT invoice needs it.']);
    }
    if ((v === 'std' || v === 'red') && c !== 'none') {
      items.push(['info', 'If your customer is a VAT-registered CIS contractor, the reverse charge probably applies instead, unless they\'ve told you in writing that they\'re an end user.']);
    }
    if ((v === 'std' || v === 'red' || v === 'zero') && !f.bizVat.value.trim()) {
      items.push(['warn', 'Add your VAT number above. A VAT invoice needs it.']);
    }
    items.forEach(function (it) {
      hintsBox.appendChild(el('p', 'cis-hint cis-hint-' + it[0], it[1]));
    });
  }

  // ---- Text export -----------------------------------------------------------

  function buildText() {
    var inv = currentInvoice();
    var t = compute(inv);
    var out = [];
    out.push(f.bizName.value.trim() || 'Your business name');
    if (f.bizAddress.value.trim()) out.push(f.bizAddress.value.trim());
    if (f.bizUtr.value.trim()) out.push('UTR: ' + f.bizUtr.value.trim());
    if (f.bizVat.value.trim()) out.push('VAT no: ' + f.bizVat.value.trim());
    out.push('');
    out.push((inv.vat !== 'none' ? 'VAT INVOICE ' : 'INVOICE ') + (inv.number || ''));
    out.push('Date: ' + fmtDate(inv.date) + '   Due: ' + fmtDate(dueDate(inv)));
    out.push('');
    out.push('Invoice to: ' + (inv.custName || 'Customer name'));
    if (inv.custAddress) out.push(inv.custAddress);
    if (inv.jobRef) out.push('Job: ' + inv.jobRef);
    out.push('');
    inv.lines.forEach(function (l) {
      out.push((l.description || '—') + ' [' + TYPES[l.type] + '] — ' + l.qty + ' x ' + fmtMoney(l.unitPrice) + ' = ' + fmtMoney((Number(l.qty) || 0) * (Number(l.unitPrice) || 0)));
    });
    out.push('');
    out.push('Labour: ' + fmtMoney(t.labour));
    out.push('Materials, plant and other: ' + fmtMoney(t.other));
    out.push('Net total: ' + fmtMoney(t.subtotal));
    if (t.reverse) out.push('VAT: reverse charge, not charged');
    else if (inv.vat !== 'none') out.push('VAT (' + t.vatRate + '%): ' + fmtMoney(t.vatAdded));
    out.push('Invoice total: ' + fmtMoney(t.total));
    if (t.cisRate > 0) {
      out.push('Less CIS deduction (' + t.cisRate + '% of ' + fmtMoney(t.labour) + ' labour): -' + fmtMoney(t.cisAmount));
      out.push('Net amount payable: ' + fmtMoney(t.net));
    }
    if (t.reverse) {
      out.push('');
      out.push('Domestic reverse charge applies: VAT Act 1994 Section 55A. The customer must account to HMRC for the VAT. VAT due under the reverse charge: ' + fmtMoney(t.reverseVat) + ' at ' + t.vatRate + '% (not included in the total).');
    }
    if (f.bizPayment.value.trim()) { out.push(''); out.push('Payment details:'); out.push(f.bizPayment.value.trim()); }
    if (inv.notes) { out.push(''); out.push(inv.notes); }
    return out.join('\n') + '\n';
  }

  // ---- Saved invoices ------------------------------------------------------

  var taxYearSelect = $('tax-year');
  var savedBody = $('saved-body');

  function persistSaved() { writeJSON(INVOICES_KEY, saved); }
  function persistBusiness() {
    business.name = f.bizName.value; business.address = f.bizAddress.value; business.utr = f.bizUtr.value;
    business.vatNo = f.bizVat.value; business.payment = f.bizPayment.value; business.nextNumber = nextNumber;
    business.terms = Number(f.terms.value) || 14; business.vat = f.vat.value; business.cis = f.cis.value;
    writeJSON(BUSINESS_KEY, business);
  }

  function saveInvoice() {
    var inv = currentInvoice();
    if (!inv.custName) { f.custName.focus(); flashLabel('Add a customer name first'); return; }
    var t = compute(inv);
    var existing = editingId && saved.filter(function (s) { return s.id === editingId; })[0];
    var record = existing || { id: newId(), status: 'draft', paidDate: '' };
    record.inv = inv;
    record.totals = t;
    if (!existing) {
      saved.unshift(record);
      // keep the automatic numbering ahead of whatever number was just used
      var m = /(\d+)$/.exec(inv.number);
      if (m && Number(m[1]) >= nextNumber) nextNumber = Number(m[1]) + 1;
    }
    editingId = record.id;
    persistSaved();
    persistBusiness();
    renderSaved();
    flashLabel('Saved');
    renderEditLabel();
  }

  var flashTimer = 0;
  function flashLabel(text) {
    editLabel.textContent = text;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(renderEditLabel, 1800);
  }
  function renderEditLabel() {
    editLabel.textContent = editingId ? 'Editing a saved invoice' : 'New invoice';
  }

  function recordYear(rec) {
    return taxYearStart(rec.status === 'paid' && rec.paidDate ? rec.paidDate : rec.inv.date);
  }

  function renderYearOptions() {
    var current = taxYearStart(today());
    var years = {};
    years[current] = true;
    saved.forEach(function (r) { years[recordYear(r)] = true; });
    var keep = taxYearSelect.value;
    taxYearSelect.textContent = '';
    Object.keys(years).map(Number).sort(function (a, b) { return b - a; }).forEach(function (y) {
      var o = el('option', '', taxYearLabel(y) + (y === current ? ' (this year)' : ''));
      o.value = String(y);
      taxYearSelect.appendChild(o);
    });
    taxYearSelect.value = keep && years[keep] ? keep : String(current);
  }

  function renderYearStats() {
    var year = Number(taxYearSelect.value);
    var stats = $('year-stats');
    stats.textContent = '';
    var invoiced = 0, cisPaid = 0, received = 0, waiting = 0;
    saved.forEach(function (r) {
      if (recordYear(r) !== year) return;
      invoiced += r.totals.subtotal;
      if (r.status === 'paid') { cisPaid += r.totals.cisAmount; received += r.totals.net; }
      else if (r.status === 'sent') waiting += r.totals.net;
    });
    [
      ['Invoiced (ex VAT)', invoiced],
      ['Received (paid invoices)', received],
      ['CIS deducted (paid invoices)', cisPaid],
      ['Waiting to be paid (sent)', waiting]
    ].forEach(function (s) {
      var d = el('div', 'cis-stat');
      d.appendChild(el('dt', '', s[0]));
      d.appendChild(el('dd', '', fmtMoney(s[1])));
      stats.appendChild(d);
    });
  }

  function renderSaved() {
    renderYearOptions();
    renderYearStats();
    savedBody.textContent = '';
    $('saved-empty').hidden = saved.length > 0;
    $('saved-table').hidden = saved.length === 0;
    saved.forEach(function (rec) {
      var tr = el('tr');
      if (rec.id === editingId) tr.className = 'is-editing';
      tr.appendChild(el('td', '', rec.inv.number || '—'));
      tr.appendChild(el('td', '', fmtDate(rec.inv.date)));
      tr.appendChild(el('td', '', rec.inv.custName || '—'));
      tr.appendChild(el('td', 'num', fmtMoney(rec.totals.total)));
      tr.appendChild(el('td', 'num', rec.totals.cisAmount ? fmtMoney(rec.totals.cisAmount) : '—'));
      tr.appendChild(el('td', 'num', fmtMoney(rec.totals.net)));

      var statusCell = el('td');
      var sel = el('select', 'cis-status-select cis-status-' + rec.status);
      sel.setAttribute('aria-label', 'Status of invoice ' + (rec.inv.number || ''));
      [['draft', 'Draft'], ['sent', 'Sent'], ['paid', 'Paid']].forEach(function (p) {
        var o = el('option', '', p[1]); o.value = p[0]; sel.appendChild(o);
      });
      sel.value = rec.status;
      sel.addEventListener('change', function () {
        rec.status = sel.value;
        rec.paidDate = rec.status === 'paid' ? (rec.paidDate || today()) : '';
        persistSaved();
        renderSaved();
      });
      statusCell.appendChild(sel);
      tr.appendChild(statusCell);

      var actions = el('td', 'cis-row-actions');
      [['Edit', function () { editingId = rec.id; loadInvoice(rec.inv); renderAll(); renderEditLabel(); renderSaved(); window.scrollTo({ top: 0, behavior: 'smooth' }); }],
       ['Copy', function () { duplicate(rec); }],
       ['Delete', function () { remove(rec); }]].forEach(function (a) {
        var b = el('button', 'cis-link-btn', a[0]);
        b.type = 'button';
        b.addEventListener('click', a[1]);
        actions.appendChild(b);
      });
      tr.appendChild(actions);
      savedBody.appendChild(tr);
    });
  }

  function duplicate(rec) {
    editingId = null;
    var copy = JSON.parse(JSON.stringify(rec.inv));
    copy.number = autoNumber();
    copy.date = today();
    loadInvoice(copy);
    renderAll();
    renderEditLabel();
    renderSaved();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function remove(rec) {
    if (!window.confirm('Delete invoice ' + (rec.inv.number || '') + '? This can\'t be undone.')) return;
    saved = saved.filter(function (r) { return r.id !== rec.id; });
    if (editingId === rec.id) editingId = null;
    persistSaved();
    renderSaved();
    renderEditLabel();
  }

  // ---- CSV export --------------------------------------------------------------

  function csvCell(value) {
    var s = String(value == null ? '' : value);
    // stop spreadsheets treating text that starts with = + - @ as a formula
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function exportCsv() {
    var head = ['Number', 'Date', 'Due', 'Status', 'Paid date', 'Customer', 'Job', 'Labour', 'Materials/plant/other', 'Net total', 'VAT charged', 'Reverse charge VAT (not charged)', 'Invoice total', 'CIS rate %', 'CIS deducted', 'Net payable'];
    var rows = saved.map(function (r) {
      var t = r.totals;
      return [r.inv.number, r.inv.date, dueDate(r.inv), r.status, r.paidDate, r.inv.custName, r.inv.jobRef,
        t.labour.toFixed(2), t.other.toFixed(2), t.subtotal.toFixed(2), t.vatAdded.toFixed(2), t.reverseVat.toFixed(2), t.total.toFixed(2), t.cisRate, t.cisAmount.toFixed(2), t.net.toFixed(2)];
    });
    var csv = [head].concat(rows).map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
    var url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    var a = el('a');
    a.href = url;
    a.download = 'invoices-' + today() + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // ---- Wiring ---------------------------------------------------------------------

  function renderAll() {
    renderPreview();
    renderHints();
  }

  // Remembered business details
  f.bizName.value = business.name || '';
  f.bizAddress.value = business.address || '';
  f.bizUtr.value = business.utr || '';
  f.bizVat.value = business.vatNo || '';
  f.bizPayment.value = business.payment || '';

  [f.bizName, f.bizAddress, f.bizUtr, f.bizVat, f.bizPayment].forEach(function (input) {
    input.addEventListener('input', function () { persistBusiness(); renderAll(); });
  });
  [f.custName, f.custAddress, f.jobRef, f.number, f.date, f.terms, f.notes].forEach(function (input) {
    input.addEventListener('input', renderAll);
  });
  [f.vat, f.cis].forEach(function (input) {
    input.addEventListener('change', function () { persistBusiness(); renderAll(); });
  });

  $('add-line-btn').addEventListener('click', function () { addLine('labour'); });
  $('save-btn').addEventListener('click', saveInvoice);
  $('new-btn').addEventListener('click', function () { startNew(); renderSaved(); renderEditLabel(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  $('csv-btn').addEventListener('click', function () { if (saved.length) exportCsv(); });
  $('print-btn').addEventListener('click', function () { window.print(); });
  taxYearSelect.addEventListener('change', renderYearStats);

  $('copy-btn').addEventListener('click', function () {
    var btn = $('copy-btn');
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(buildText()).then(function () {
      var original = btn.textContent;
      btn.textContent = 'Copied';
      setTimeout(function () { btn.textContent = original; }, 1500);
    }).catch(function () {});
  });

  // Adding ?example to the address fills in a made-up invoice (used for the homepage screenshot).
  // It doesn't save anything, and it only runs when you haven't entered your own business details.
  function loadExample() {
    document.body.classList.add('cis-example');
    f.bizName.value = 'Hartley Joinery';
    f.bizAddress.value = '12 Mill Lane, Exampleton\n07700 900123';
    f.bizVat.value = 'GB 123 4567 89';
    f.bizUtr.value = '1234567890';
    f.bizPayment.value = 'Hartley Joinery, sort code 00-00-00, account 12345678';
    loadInvoice({
      number: 'INV-0007', date: today(), terms: 14,
      custName: 'Northgate Builders Ltd', custAddress: '4 Yard Road, Exampleton', jobRef: 'Plot 12, kitchen and utility fit-out',
      vat: 'rc20', cis: 'reg',
      lines: [
        { description: 'First fix joinery, 16 hrs', type: 'labour', qty: 16, unitPrice: 110 },
        { description: 'Timber and fixings', type: 'materials', qty: 1, unitPrice: 640 },
        { description: 'Scaffold tower hire', type: 'plant', qty: 1, unitPrice: 85 }
      ]
    });
    renderAll();
  }

  startNew();
  if (/[?&]example\b/.test(location.search) && !business.name) loadExample();
  renderSaved();
  renderEditLabel();

  // Exposed for testing the maths from the console; nothing in the page uses it.
  window.CISInvoice = { compute: compute, taxYearStart: taxYearStart };
})();
