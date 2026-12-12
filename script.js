'use strict';

const NEAR_DAYS = 30;
const KEY = 'meditrack-data';
const $ = (id) => document.getElementById(id);

// ---------- Data ----------
const dayOffset = (n) => {
  const d = new Date(); d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};
const sample = () => [
  { id: 1, name: 'Paracetamol 500mg', barcode: '8901234500011', batch: 'PX101', qty: 120, expiry: dayOffset(300) },
  { id: 2, name: 'Amoxicillin 250mg', barcode: '8901234500028', batch: 'AM220', qty: 40, expiry: dayOffset(18) },
  { id: 3, name: 'Cetirizine 10mg', barcode: '8901234500035', batch: 'CT330', qty: 65, expiry: dayOffset(-12) },
  { id: 4, name: 'Metformin 500mg', barcode: '8901234500042', batch: 'MF440', qty: 0, expiry: dayOffset(200) },
  { id: 5, name: 'Azithromycin 500mg', barcode: '8901234500059', batch: 'AZ550', qty: 25, expiry: dayOffset(9) },
  { id: 6, name: 'Pantoprazole 40mg', barcode: '8901234500066', batch: 'PN660', qty: 80, expiry: dayOffset(420) },
];

let meds = load();
let activeFilter = 'all';
let scannedId = null;

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(saved)) return saved;
  } catch (e) { /* ignore */ }
  return sample();
}
const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(meds)); } catch (e) { /* ignore */ }
};

// ---------- Status ----------
function daysLeft(expiry) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((new Date(expiry + 'T00:00:00') - t) / 86400000);
}
function statusOf(m) {
  const d = daysLeft(m.expiry);
  if (d < 0) return 'expired';
  if (m.qty <= 0) return 'out';
  if (d <= NEAR_DAYS) return 'near';
  return 'available';
}
const LABELS = { available: 'Available', near: 'Near expiry', expired: 'Expired', out: 'Out of stock' };

// ---------- Render ----------
function renderStats() {
  const s = meds.map(statusOf);
  $('cTotal').textContent = meds.length;
  // Available = in stock and not expired (includes near-expiry items)
  $('cAvail').textContent = meds.filter((m) => m.qty > 0 && daysLeft(m.expiry) >= 0).length;
  $('cNear').textContent = s.filter((x) => x === 'near').length;
  $('cExp').textContent = s.filter((x) => x === 'expired').length;
  $('cOut').textContent = meds.filter((m) => m.qty <= 0).length;
}

function matchesFilter(m) {
  const d = daysLeft(m.expiry);
  switch (activeFilter) {
    case 'available': return m.qty > 0 && d >= 0;
    case 'near': return d >= 0 && d <= NEAR_DAYS;
    case 'expired': return d < 0;
    case 'out': return m.qty <= 0;
    default: return true;
  }
}

function render() {
  renderStats();
  const q = $('search').value.trim().toLowerCase();
  const list = meds.filter((m) => matchesFilter(m) &&
    [m.name, m.batch, m.barcode].some((v) => (v || '').toLowerCase().includes(q)));

  $('rows').innerHTML = list.map((m) => {
    const st = statusOf(m);
    const d = daysLeft(m.expiry);
    const note = d < 0 ? `${-d}d ago` : `in ${d}d`;
    return `<tr class="${m.id === scannedId ? 'hit' : ''}">
      <td><strong>${esc(m.name)}</strong></td>
      <td>${esc(m.barcode)}</td>
      <td>${esc(m.batch || '-')}</td>
      <td>${m.qty}</td>
      <td>${m.expiry} <small>(${note})</small></td>
      <td><span class="badge b-${st}">${LABELS[st]}</span></td>
      <td>
        <button class="row-btn" data-edit="${m.id}">Edit</button>
        <button class="row-btn del" data-del="${m.id}">Delete</button>
      </td></tr>`;
  }).join('');
  $('empty').hidden = list.length > 0;

  document.querySelectorAll('.stat').forEach((b) =>
    b.classList.toggle('active', b.dataset.filter === activeFilter));
  $('filter').value = activeFilter;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), 2400);
}

// ---------- Add / edit ----------
function openForm(med, prefillCode) {
  $('formTitle').textContent = med ? 'Edit medicine' : 'Add medicine';
  $('fId').value = med ? med.id : '';
  $('fName').value = med ? med.name : '';
  $('fCode').value = med ? med.barcode : (prefillCode || '');
  $('fBatch').value = med ? med.batch : '';
  $('fQty').value = med ? med.qty : '';
  $('fExp').value = med ? med.expiry : '';
  $('formDlg').showModal();
}

$('medForm').addEventListener('submit', () => {
  const id = Number($('fId').value);
  const data = {
    name: $('fName').value.trim(),
    barcode: $('fCode').value.trim(),
    batch: $('fBatch').value.trim(),
    qty: Math.max(0, parseInt($('fQty').value, 10) || 0),
    expiry: $('fExp').value,
  };
  if (id) {
    Object.assign(meds.find((m) => m.id === id), data);
    toast('Medicine updated');
  } else {
    meds.push({ id: Date.now(), ...data });
    toast('Medicine added');
  }
  save(); render();
});

$('formCancel').onclick = () => $('formDlg').close();
$('addBtn').onclick = () => openForm();

$('rows').addEventListener('click', (e) => {
  const edit = e.target.dataset.edit, del = e.target.dataset.del;
  if (edit) openForm(meds.find((m) => m.id === Number(edit)));
  if (del && confirm('Delete this medicine?')) {
    meds = meds.filter((m) => m.id !== Number(del));
    save(); render(); toast('Medicine deleted');
  }
});

// ---------- Filters ----------
$('search').addEventListener('input', render);
$('filter').addEventListener('change', (e) => { activeFilter = e.target.value; render(); });
document.querySelectorAll('.stat').forEach((b) =>
  b.addEventListener('click', () => { activeFilter = b.dataset.filter; render(); }));

// ---------- Barcode scanner ----------
let stream = null, scanning = false;

async function startCamera() {
  const msg = $('scanMsg');
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices) {
    msg.textContent = 'Camera scanning is not supported in this browser. Type the code below or use a USB scanner.';
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    $('video').srcObject = stream;
    await $('video').play();
    const detector = new BarcodeDetector({
      formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'],
    });
    scanning = true;
    msg.textContent = 'Scanning...';
    const tick = async () => {
      if (!scanning) return;
      try {
        const found = await detector.detect($('video'));
        if (found.length) { handleCode(found[0].rawValue); return; }
      } catch (e) { /* keep trying */ }
      requestAnimationFrame(tick);
    };
    tick();
  } catch (e) {
    msg.textContent = 'Camera unavailable. Allow camera access, or type the code below.';
  }
}

function stopCamera() {
  scanning = false;
  if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
}

function closeScanner() { stopCamera(); $('scanDlg').close(); }

function handleCode(code) {
  closeScanner();
  const med = meds.find((m) => m.barcode === code);
  if (!med) {
    toast('Not in stock list. Add it now.');
    openForm(null, code);
    return;
  }
  scannedId = med.id;
  showResult(med);
  render();
}

function showResult(m) {
  const st = statusOf(m);
  $('rName').textContent = m.name;
  $('rInfo').textContent = `${LABELS[st]} · Qty ${m.qty} · Expires ${m.expiry} · Batch ${m.batch || '-'}`;
  if (!$('resultDlg').open) $('resultDlg').showModal();
}

function adjust(delta) {
  const m = meds.find((x) => x.id === scannedId);
  if (!m) return;
  m.qty = Math.max(0, m.qty + delta);
  save(); render(); showResult(m);
}

$('scanBtn').onclick = () => { $('manual').value = ''; $('scanDlg').showModal(); startCamera(); };
$('scanClose').onclick = closeScanner;
$('scanDlg').addEventListener('cancel', stopCamera);
$('manual').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && $('manual').value.trim()) handleCode($('manual').value.trim());
});
$('rPlus').onclick = () => adjust(1);
$('rMinus').onclick = () => adjust(-1);
$('rClose').onclick = () => { $('resultDlg').close(); scannedId = null; render(); };

// ---------- Init ----------
$('today').textContent = new Date().toLocaleDateString(undefined,
  { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
render();
