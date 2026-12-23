const DB_URL = 'https://' + 'wvigytxsuwejvgcrtnue.supabase.co';
const DB_KEY = 'sb_publishable_B91Kbbv6xZsTV1JMCjo_jA_z01pckOh';
const ADMIN_PIN = '0406';

let db = null;
let warga = [], pindah = [], wafat = [];
let tab = 'aktif', filterMode = 'ALL', ageGroup = 'ALL', showAgeBox = false;

const $ = id => document.getElementById(id);
const el = (tag, cls, txt) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt !== undefined) n.textContent = txt;
  return n;
};

function isUnlocked() {
  return sessionStorage.getItem('rt_pin_ok') === '1';
}

function updateLockBtn() {
  const b = $('btnLock');
  if (!b) return;
  b.textContent = isUnlocked() ? 'Admin Aktif' : 'Kunci PIN';
  b.className = isUnlocked()
    ? 'px-2.5 py-1.5 text-xs font-bold bg-emerald-500 text-white rounded-xl shadow-sm'
    : 'px-2.5 py-1.5 text-xs font-semibold bg-white/15 border border-white/25 rounded-xl hover:bg-white/25';
}

function requirePin(onSuccess) {
  if (isUnlocked()) return onSuccess();
  const wrap = el('form', 'space-y-3 text-xs');
  wrap.appendChild(el('p', 'text-slate-600', 'Masukkan PIN Pengurus RT untuk menambah, mengubah, atau menghapus data warga:'));
  const inp = el('input', 'w-full p-2.5 border border-blue-200 rounded-xl text-center text-base font-bold tracking-widest outline-none');
  inp.type = 'password';
  inp.maxLength = 8;
  inp.placeholder = '••••';
  inp.required = true;
  wrap.appendChild(inp);
  const err = el('p', 'text-rose-600 font-semibold hidden', 'PIN salah. Silakan coba lagi.');
  wrap.appendChild(err);
  const btn = el('button', 'w-full py-2.5 bg-blue-600 text-white font-bold rounded-xl', 'Buka Akses Admin');
  btn.type = 'submit';
  wrap.appendChild(btn);

  wrap.onsubmit = e => {
    e.preventDefault();
    if (inp.value.trim() === ADMIN_PIN) {
      sessionStorage.setItem('rt_pin_ok', '1');
      updateLockBtn();
      closeModal();
      onSuccess();
    } else {
      err.classList.remove('hidden');
      inp.value = '';
      inp.focus();
    }
  };
  openModal('Verifikasi PIN Pengurus RT', wrap);
  setTimeout(() => inp.focus(), 100);
}

window.startApp = function() {
  if (db || !window.supabase) return;
  db = window.supabase.createClient(DB_URL, DB_KEY);
  $('btnLock').onclick = () => {
    if (isUnlocked()) {
      sessionStorage.removeItem('rt_pin_ok');
      updateLockBtn();
      alert('Mode Admin dikunci kembali.');
    } else {
      requirePin(() => alert('Akses Admin aktif untuk sesi ini.'));
    }
  };
  $('btnCsv').onclick = exportCSV;
  $('btnAdd').onclick = () => requirePin(() => openForm(null));
  $('btnResetFilter').onclick = () => resetFilters();
  $('btnCloseModal').onclick = closeModal;
  $('fStatus').onchange = render;
  $('qSearch').oninput = render;
  updateLockBtn();
  buildTabs();
  loadAll();
};
if (window.supabase) window.startApp();

function calcAge(tglStr) {
  if (!tglStr) return null;
  const p = tglStr.split('/');
  if (p.length !== 3) return null;
  const d = new Date(Number(p[2]), Number(p[1]) - 1, Number(p[0]));
  if (isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age >= 0 ? age : null;
}

function getAgeCategory(age) {
  if (age === null) return 'UNKNOWN';
  if (age <= 5) return 'BALITA';
  if (age <= 17) return 'SEKOLAH';
  if (age <= 59) return 'PRODUKTIF';
  return 'LANSIA';
}
function buildTabs() {
  const items = [
    ['aktif', 'Warga Aktif', 'bg-blue-600'],
    ['tidak_aktif', 'Tidak Aktif', 'bg-amber-600'],
    ['pindah', 'Log Pindah', 'bg-orange-600'],
    ['log', 'Log Wafat', 'bg-rose-600']
  ];
  const bar = $('tabBar');
  bar.innerHTML = '';
  items.forEach(([key, label, activeBg]) => {
    const b = el('button', 'flex-1 md:flex-none px-3.5 py-1.5 rounded-lg whitespace-nowrap transition', label);
    b.id = 't_' + key;
    b.dataset.bg = activeBg;
    b.onclick = () => setTab(key);
    bar.appendChild(b);
  });
}

async function loadAll() {
  $('loader').classList.remove('hidden');
  const [r1, r2, r3] = await Promise.all([
    db.from('warga').select('*').order('id', { ascending: true }),
    db.from('log_pindah').select('*').order('moved_at', { ascending: false }),
    db.from('log_kematian').select('*').order('deleted_at', { ascending: false })
  ]);
  $('loader').classList.add('hidden');
  if (r1.error) return alert('Error Supabase: ' + r1.error.message);
  warga = r1.data || [];
  pindah = r2.data || [];
  wafat = r3.data || [];
  $('contentBox').classList.remove('hidden');
  updateStats();
  setTab(tab);
}

function updateStats() {
  const aktif = warga.filter(w => (w.status_domisili || 'TETAP') !== 'TIDAK_AKTIF');
  const nonAktif = warga.filter(w => w.status_domisili === 'TIDAK_AKTIF');
  const kk = aktif.filter(w => (w.shdk || 'Kepala Keluarga').toLowerCase() === 'kepala keluarga');
  const lk = aktif.filter(w => w.jk === 'LK').length;
  const pr = aktif.filter(w => w.jk === 'PR').length;
  const tetap = aktif.filter(w => (w.status_domisili || 'TETAP') === 'TETAP').length;
  const pendatang = aktif.filter(w => w.status_domisili === 'PENDATANG').length;
  const lansia = aktif.filter(w => getAgeCategory(calcAge(w.tgl_lahir)) === 'LANSIA').length;

  const cards = [
    { id: 'cTotal', title: 'Warga Aktif', val: aktif.length, valCls: 'text-slate-900', sub: lk + ' LK / ' + pr + ' PR' },
    { id: 'boxKK', title: 'Jumlah KK', val: kk.length, valCls: 'text-blue-600', sub: 'Tetap: ' + tetap, pill: 'Klik KK', pillCls: 'text-blue-700 bg-blue-100', click: () => toggleKK() },
    { id: 'boxAge', title: 'Rekap Usia', val: lansia + ' Lansia', valCls: 'text-teal-700', sub: 'Klik detail usia', pill: 'Usia', pillCls: 'text-teal-800 bg-teal-100', click: () => toggleAgePanel() },
    { id: 'cPendatang', title: 'Pendatang', val: pendatang, valCls: 'text-indigo-600', sub: 'KTP Luar' },
    { id: 'cNon', title: 'Tidak Aktif', val: nonAktif.length, valCls: 'text-amber-600', sub: 'Domisili Luar', pill: 'Lihat', pillCls: 'text-amber-800 bg-amber-100', click: () => setTab('tidak_aktif') },
    { id: 'cLog', title: 'Pindah / Wafat', val: pindah.length + ' / ' + wafat.length, valCls: 'text-orange-600', sub: 'Arsip Log' }
  ];

  const grid = $('statsGrid');
  grid.innerHTML = '';
  cards.forEach(c => {
    const box = el('div', 'card p-3 rounded-2xl transition' + (c.click ? ' cursor-pointer hover:border-blue-400' : ''));
    box.id = c.id;
    if (c.click) box.onclick = c.click;
    const top = el('div', 'flex justify-between items-center');
    top.appendChild(el('p', 'text-[11px] text-slate-500 font-medium', c.title));
    if (c.pill) top.appendChild(el('span', 'text-[10px] font-bold px-1.5 py-0.5 rounded ' + c.pillCls, c.pill));
    box.appendChild(top);
    box.appendChild(el('p', 'text-xl font-bold mt-0.5 ' + c.valCls, String(c.val)));
    box.appendChild(el('p', 'text-[11px] text-slate-400', c.sub));
    grid.appendChild(box);
  });
  renderAgePanel();
}

function toggleAgePanel() {
  showAgeBox = !showAgeBox;
  $('agePanel').classList.toggle('hidden', !showAgeBox);
  renderAgePanel();
}

function renderAgePanel() {
  const panel = $('agePanel');
  if (!showAgeBox) return;
  const aktif = warga.filter(w => (w.status_domisili || 'TETAP') !== 'TIDAK_AKTIF');
  const groups = [
    ['BALITA', 'Balita (0–5 th)', 'bg-sky-50 text-sky-800 border-sky-200'],
    ['SEKOLAH', 'Anak/Sekolah (6–17 th)', 'bg-indigo-50 text-indigo-800 border-indigo-200'],
    ['PRODUKTIF', 'Produktif (18–59 th)', 'bg-blue-50 text-blue-800 border-blue-200'],
    ['LANSIA', 'Lansia (60+ th)', 'bg-teal-50 text-teal-800 border-teal-200']
  ];
  panel.innerHTML = '';
  const head = el('div', 'flex justify-between items-center');
  head.appendChild(el('span', 'text-xs font-bold text-blue-900', 'Rekap Kelompok Usia Warga Aktif (Klik kategori untuk memfilter daftar):'));
  const closeB = el('button', 'text-xs text-slate-400 hover:text-slate-700 font-bold', 'Tutup ×');
  closeB.onclick = () => { showAgeBox = false; panel.classList.add('hidden'); };
  head.appendChild(closeB);
  panel.appendChild(head);

  const row = el('div', 'grid grid-cols-2 sm:grid-cols-4 gap-2');
  groups.forEach(([key, label, cls]) => {
    const cnt = aktif.filter(w => getAgeCategory(calcAge(w.tgl_lahir)) === key).length;
    const b = el('button', 'p-2.5 rounded-xl border text-left transition ' + cls + (ageGroup === key ? ' ring-2 ring-blue-600' : ''));
    b.onclick = () => {
      if (tab !== 'aktif') setTab('aktif');
      filterMode = 'AGE';
      ageGroup = ageGroup === key ? 'ALL' : key;
      if (ageGroup === 'ALL') filterMode = 'ALL';
      renderAgePanel();
      render();
    };
    b.appendChild(el('div', 'text-[11px] font-medium', label));
    b.appendChild(el('div', 'text-lg font-bold', cnt + ' Jiwa'));
    row.appendChild(b);
  });
  panel.appendChild(row);
}

function toggleKK() {
  if (tab !== 'aktif') setTab('aktif');
  filterMode = filterMode === 'KK' ? 'ALL' : 'KK';
  ageGroup = 'ALL';
  render();
}

function resetFilters() {
  filterMode = 'ALL';
  ageGroup = 'ALL';
  renderAgePanel();
  render();
}

function setTab(t) {
  tab = t;
  if (t !== 'aktif') { filterMode = 'ALL'; ageGroup = 'ALL'; }
  ['aktif', 'tidak_aktif', 'pindah', 'log'].forEach(k => {
    const btn = $('t_' + k);
    btn.className = 'flex-1 md:flex-none px-3.5 py-1.5 rounded-lg whitespace-nowrap transition ' + (k === t ? btn.dataset.bg + ' text-white shadow-sm' : 'text-slate-600');
  });
  $('fStatus').classList.toggle('hidden', t !== 'aktif');
  render();
}
function makeBadge(st) {
  if (st === 'PENDATANG') return el('span', 'px-1.5 py-0.5 text-[10px] font-bold rounded bg-indigo-100 text-indigo-800', 'Pendatang');
  if (st === 'TIDAK_AKTIF') return el('span', 'px-1.5 py-0.5 text-[10px] font-bold rounded bg-amber-100 text-amber-800', 'Tidak Aktif');
  return el('span', 'px-1.5 py-0.5 text-[10px] font-bold rounded bg-blue-100 text-blue-800', 'Tetap');
}

function render() {
  const q = $('qSearch').value.toLowerCase();
  const hdr = $('listHeader');
  const body = $('listBody');
  hdr.innerHTML = '';
  body.innerHTML = '';

  const isFiltered = tab === 'aktif' && filterMode !== 'ALL';
  $('bannerFilter').classList.toggle('hidden', !isFiltered);

  if (tab === 'aktif' || tab === 'tidak_aktif') {
    const list = warga.filter(w => {
      const st = w.status_domisili || 'TETAP';
      if (tab === 'aktif' && st === 'TIDAK_AKTIF') return false;
      if (tab === 'tidak_aktif' && st !== 'TIDAK_AKTIF') return false;
      if (tab === 'aktif' && filterMode === 'KK' && (w.shdk || 'Kepala Keluarga').toLowerCase() !== 'kepala keluarga') return false;
      if (tab === 'aktif' && filterMode === 'AGE' && getAgeCategory(calcAge(w.tgl_lahir)) !== ageGroup) return false;
      if (tab === 'aktif' && $('fStatus').value !== 'SEMUA' && st !== $('fStatus').value) return false;
      return (w.nama || '').toLowerCase().includes(q) || (w.nik || '').includes(q) || (w.kk || '').includes(q);
    });

    if (filterMode === 'KK') $('bannerFilterText').textContent = 'Menampilkan Kepala Keluarga Aktif (' + list.length + ' KK). Klik nama untuk anggota.';
    if (filterMode === 'AGE') $('bannerFilterText').textContent = 'Filter Kelompok Usia: ' + ageGroup + ' (' + list.length + ' Warga).';

    hdr.appendChild(el('span', '', tab === 'tidak_aktif' ? 'Warga Tidak Aktif (Domisili Luar)' : (filterMode === 'KK' ? 'Daftar Kepala Keluarga Aktif' : 'Daftar Warga Aktif')));
    hdr.appendChild(el('span', '', list.length + ' Orang'));

    if (!list.length) {
      body.appendChild(el('div', 'p-8 text-center text-slate-400 text-xs', 'Data tidak ditemukan.'));
      return;
    }

    list.forEach((w, i) => {
      const age = calcAge(w.tgl_lahir);
      const jml = warga.filter(m => m.kk === w.kk && (m.status_domisili || 'TETAP') !== 'TIDAK_AKTIF').length;
      const row = el('div', 'px-4 py-3 flex items-center justify-between gap-2 hover:bg-blue-50/60 cursor-pointer');
      row.onclick = () => (tab === 'aktif' && filterMode === 'KK') ? showKK(w.kk) : showDetail(w.id);

      const left = el('div', 'flex items-center gap-3 min-w-0');
      left.appendChild(el('span', 'w-6 h-6 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold flex items-center justify-center shrink-0', String(i + 1)));

      const info = el('div', 'truncate');
      info.appendChild(el('div', 'font-bold text-slate-900 text-sm truncate', w.nama));
      const sub = el('div', 'flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5');
      sub.appendChild(el('span', '', (w.shdk || 'Kepala Keluarga') + (age !== null ? ' • ' + age + ' th' : '')));
      if (filterMode === 'KK') sub.appendChild(el('span', 'px-1.5 py-0.2 text-[10px] font-bold rounded bg-blue-100 text-blue-800', 'KK: ' + w.kk + ' (' + jml + ' Jiwa)'));
      if (w.status_domisili && w.status_domisili !== 'TETAP') sub.appendChild(makeBadge(w.status_domisili));
      info.appendChild(sub);
      left.appendChild(info);

      row.appendChild(left);
      row.appendChild(el('span', 'px-2 py-0.5 text-[11px] font-bold rounded shrink-0 ' + (w.jk === 'LK' ? 'bg-sky-100 text-sky-800' : 'bg-pink-100 text-pink-800'), w.jk));
      body.appendChild(row);
    });
  } else {
    const src = tab === 'pindah' ? pindah : wafat;
    const list = src.filter(x => (x.nama || '').toLowerCase().includes(q) || (x.nik || '').includes(q));
    hdr.appendChild(el('span', '', tab === 'pindah' ? 'Arsip Warga Pindah' : 'Arsip Warga Meninggal'));
    hdr.appendChild(el('span', '', list.length + ' Orang'));
    if (!list.length) return body.appendChild(el('div', 'p-8 text-center text-slate-400 text-xs', 'Belum ada arsip log.'));

    list.forEach(x => {
      const row = el('div', 'p-3.5 flex justify-between items-center gap-2');
      const left = el('div');
      left.appendChild(el('div', 'font-bold text-sm', x.nama + ' (' + x.jk + ')'));
      left.appendChild(el('div', 'text-[11px] font-mono text-slate-500', 'NIK: ' + x.nik + ' • KK: ' + x.kk));
      left.appendChild(el('div', 'text-xs text-slate-600 mt-0.5', tab === 'pindah' ? 'Tujuan: ' + (x.alamat_tujuan || '-') : 'Ket: ' + (x.keterangan || '-')));
      row.appendChild(left);
      row.appendChild(el('span', 'px-2.5 py-1 rounded-xl text-xs font-bold shrink-0 ' + (tab === 'pindah' ? 'bg-orange-50 text-orange-700' : 'bg-rose-50 text-rose-700'), tab === 'pindah' ? x.tgl_pindah : x.tgl_meninggal));
      body.appendChild(row);
    });
  }
}

function openModal(title, node) { $('mTitle').textContent = title; const mb = $('mBody'); mb.innerHTML = ''; mb.appendChild(node); $('modalBg').classList.remove('hidden'); }
function closeModal() { $('modalBg').classList.add('hidden'); }

function showKK(kk) {
  const mem = warga.filter(w => w.kk === kk);
  const wrap = el('div', 'space-y-2');
  mem.forEach((m, i) => {
    const item = el('div', 'p-3 rounded-xl border hover:bg-blue-50 cursor-pointer flex justify-between items-center');
    item.onclick = () => showDetail(m.id);
    const l = el('div');
    l.appendChild(el('div', 'font-bold text-sm', (i + 1) + '. ' + m.nama));
    const sub = el('div', 'flex items-center gap-1.5 text-xs text-slate-500 mt-0.5');
    sub.appendChild(el('span', '', m.shdk || 'Kepala Keluarga'));
    sub.appendChild(makeBadge(m.status_domisili));
    l.appendChild(sub);
    item.appendChild(l);
    item.appendChild(el('span', 'text-xs font-bold text-blue-700', m.jk + ' ›'));
    wrap.appendChild(item);
  });
  openModal('Kartu Keluarga: ' + kk, wrap);
}

function showDetail(id) {
  const w = warga.find(x => x.id === id);
  if (!w) return;
  const age = calcAge(w.tgl_lahir);
  const wrap = el('div', 'space-y-3 text-xs');
  const badges = el('div', 'flex gap-2');
  badges.appendChild(makeBadge(w.status_domisili));
  badges.appendChild(el('span', 'px-2 py-0.5 rounded bg-slate-100 font-bold', w.shdk || 'Kepala Keluarga'));
  wrap.appendChild(badges);

  const ids = el('div', 'p-3 rounded-xl bg-blue-50/70 font-mono space-y-1');
  ids.appendChild(el('div', '', 'NIK: ' + w.nik));
  ids.appendChild(el('div', '', 'KK : ' + w.kk));
  wrap.appendChild(ids);

  const grid = el('div', 'grid grid-cols-2 gap-2');
  [
    ['TTL / Usia', (w.tmpt_lahir || '-') + ', ' + (w.tgl_lahir || '-') + (age !== null ? ' (' + age + ' th)' : '')],
    ['JK / Agama', w.jk + ' / ' + (w.agm || '-')],
    ['Perkawinan', w.prkwnn || '-'],
    ['Pendidikan', w.pnddkn || '-'],
    ['Alamat', (w.dusun || 'DSN. KEBONBAWANG') + ' RT ' + (w.rt || '004') + '/RW ' + (w.rw || '006'), true]
  ].concat(w.ket_domisili ? [['Keterangan Domisili', w.ket_domisili, true]] : []).forEach(([lbl, val, full]) => {
    const cell = el('div', full ? 'col-span-2' : '');
    cell.appendChild(el('span', 'text-slate-400 block', lbl));
    cell.appendChild(el('b', 'text-slate-800', val));
    grid.appendChild(cell);
  });
  wrap.appendChild(grid);

  const actions = el('div', 'pt-3 border-t grid grid-cols-5 gap-1.5 text-center font-bold');
  [
    ['Surat', 'bg-indigo-600 text-white', () => openSuratModal(w)],
    ['Edit', 'bg-blue-50 text-blue-700', () => requirePin(() => openForm(w.id))],
    ['Pindah', 'bg-orange-50 text-orange-700', () => requirePin(() => openArchive(w.id, 'pindah'))],
    ['Wafat', 'bg-rose-50 text-rose-700', () => requirePin(() => openArchive(w.id, 'wafat'))],
    ['Hapus', 'bg-slate-100 text-slate-600', () => requirePin(() => delWarga(w.id, w.nama))]
  ].forEach(([txt, cls, fn]) => {
    const b = el('button', 'py-2 rounded-xl ' + cls, txt);
    b.onclick = fn;
    actions.appendChild(b);
  });
  wrap.appendChild(actions);
  openModal(w.nama, wrap);
}

function openSuratModal(w) {
  const form = el('form', 'space-y-3 text-xs');
  addInput(form, 'Nomor Surat Pengantar *', 'sNo', '001 / RT.04-RW.06 / ' + new Date().getFullYear(), true);
  addInput(form, 'Pekerjaan Warga *', 'sJob', 'Karyawan Swasta / Wiraswasta', true);
  addInput(form, 'Keperluan Surat *', 'sNeed', 'Pengurusan KTP / Kartu Keluarga / SKCK', true);
  addInput(form, 'Nama Ketua RT 004 *', 'sKetua', 'Ketua RT 004 / RW 006', true);
  const btn = el('button', 'w-full py-2.5 bg-indigo-600 text-white font-bold rounded-xl', 'Buka Format Cetak / PDF');
  btn.type = 'submit';
  form.appendChild(btn);

  form.onsubmit = e => {
    e.preventDefault();
    const tgl = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
    const win = window.open('', '_blank');
    const doc = win.document;
    doc.title = 'Surat Pengantar - ' + w.nama;
    const style = doc.createElement('style');
    style.textContent = 'body{font-family:Times New Roman,serif;padding:36px 48px;color:#000;line-height:1.5}.kop{text-align:center;border-bottom:3px double #000;padding-bottom:8px;margin-bottom:18px}.kop h2,.kop h3,.kop p{margin:2px 0}.judul{text-align:center;margin:16px 0}.judul u{font-weight:bold;font-size:15pt}table{width:100%;border-collapse:collapse;margin:12px 0}td{padding:4px 6px;vertical-align:top}.ttd{margin-top:36px;display:flex;justify-content:space-between;text-align:center}@media print{.noprint{display:none}}';
    doc.head.appendChild(style);

    const pBtn = doc.createElement('button');
    pBtn.className = 'noprint';
    pBtn.textContent = 'Cetak / Simpan PDF';
    pBtn.style.cssText = 'padding:8px 16px;background:#1d4ed8;color:#fff;border:none;border-radius:6px;cursor:pointer;margin-bottom:16px';
    pBtn.onclick = () => win.print();
    doc.body.appendChild(pBtn);

    const kop = doc.createElement('div');
    kop.className = 'kop';
    [
      ['h3', 'RUKUN TETANGGA 004 RUKUN WARGA 006'],
      ['h2', 'DUSUN KEBONBAWANG DESA KEBONBAWANG'],
      ['p', 'KECAMATAN BANYUBIRU KABUPATEN SEMARANG']
    ].forEach(([tag, txt]) => {
      const n = doc.createElement(tag);
      n.textContent = txt;
      kop.appendChild(n);
    });
    doc.body.appendChild(kop);

    const jdl = doc.createElement('div');
    jdl.className = 'judul';
    const u = doc.createElement('u');
    u.textContent = 'SURAT PENGANTAR';
    const noP = doc.createElement('div');
    noP.textContent = 'Nomor: ' + $('sNo').value;
    jdl.appendChild(u);
    jdl.appendChild(noP);
    doc.body.appendChild(jdl);

    const p1 = doc.createElement('p');
    p1.textContent = 'Yang bertanda tangan di bawah ini Ketua RT 004 RW 006 Dusun Kebonbawang, Desa Kebonbawang, Kecamatan Banyubiru, Kabupaten Semarang, menerangkan dengan sesungguhnya bahwa:';
    doc.body.appendChild(p1);

    const tbl = doc.createElement('table');
    [
      ['Nama Lengkap', ': ' + w.nama],
      ['NIK / No. KK', ': ' + w.nik + ' / ' + w.kk],
      ['Tempat, Tgl Lahir', ': ' + (w.tmpt_lahir || '-') + ', ' + (w.tgl_lahir || '-')],
      ['Jenis Kelamin', ': ' + (w.jk === 'LK' ? 'Laki-laki' : 'Perempuan')],
      ['Agama / Status', ': ' + (w.agm || '-') + ' / ' + (w.prkwnn || '-')],
      ['Pekerjaan', ': ' + $('sJob').value],
      ['Alamat', ': ' + (w.dusun || 'Dusun Kebonbawang') + ' RT 004 / RW 006, Kec. Banyubiru'],
      ['Keperluan', ': ' + $('sNeed').value]
    ].forEach(([k, v]) => {
      const tr = doc.createElement('tr');
      const td1 = doc.createElement('td');
      td1.style.width = '170px';
      td1.textContent = k;
      const td2 = doc.createElement('td');
      td2.style.fontWeight = k === 'Keperluan' ? 'bold' : 'normal';
      td2.textContent = v;
      tr.appendChild(td1);
      tr.appendChild(td2);
      tbl.appendChild(tr);
    });
    doc.body.appendChild(tbl);

    const p2 = doc.createElement('p');
    p2.textContent = 'Demikian surat pengantar ini dibuat untuk dapat dipergunakan sebagaimana mestinya.';
    doc.body.appendChild(p2);

    const ttd = doc.createElement('div');
    ttd.className = 'ttd';
    [
      ['Mengetahui,', 'Ketua RW 006', '( .............................. )'],
      ['Kebonbawang, ' + tgl, 'Ketua RT 004', $('sKetua').value]
    ].forEach(([baris1, baris2, namaTtd], idx) => {
      const col = doc.createElement('div');
      const b1 = doc.createElement('div'); b1.textContent = baris1;
      const b2 = doc.createElement('div'); b2.textContent = baris2;
      const sp = doc.createElement('div'); sp.style.height = '64px';
      const nm = doc.createElement('div'); nm.textContent = namaTtd;
      if (idx === 1) nm.style.fontWeight = 'bold';
      col.appendChild(b1); col.appendChild(b2); col.appendChild(sp); col.appendChild(nm);
      ttd.appendChild(col);
    });
    doc.body.appendChild(ttd);
  };
  openModal('Buat Surat Pengantar RT', form);
}

function addInput(parent, label, id, val, req = false, max = null) {
  const box = el('div');
  box.appendChild(el('label', 'font-bold block mb-1', label));
  const inp = el('input', 'w-full p-2 border rounded-xl outline-none');
  inp.id = id; inp.value = val || '';
  if (req) inp.required = true;
  if (max) inp.maxLength = max;
  box.appendChild(inp); parent.appendChild(box);
  return inp;
}

function addSelect(parent, label, id, opts, val) {
  const box = el('div');
  box.appendChild(el('label', 'font-bold block mb-1', label));
  const sel = el('select', 'w-full p-2 border rounded-xl bg-white outline-none');
  sel.id = id;
  opts.forEach(([v, t]) => {
    const o = el('option', '', t); o.value = v;
    if (v === val) o.selected = true;
    sel.appendChild(o);
  });
  box.appendChild(sel); parent.appendChild(box);
  return sel;
}
function openForm(id) {
  const w = id ? warga.find(x => x.id === id) : {};
  const form = el('form', 'space-y-3 text-xs');
  const r1 = el('div', 'grid grid-cols-2 gap-2');
  addSelect(r1, 'Status Domisili', 'f_st', [['TETAP', 'Warga Tetap'], ['PENDATANG', 'Pendatang (KTP Luar)'], ['TIDAK_AKTIF', 'Tidak Aktif (Domisili Luar)']], w.status_domisili || 'TETAP');
  addSelect(r1, 'Status Keluarga', 'f_shdk', ['Kepala Keluarga', 'Istri', 'Anak', 'Menantu', 'Cucu', 'Orang Tua', 'Mertua', 'Famili Lain'].map(s => [s, s]), w.shdk || 'Kepala Keluarga');
  form.appendChild(r1);
  addInput(form, 'Ket. Domisili / Asal KTP (Opsional)', 'f_ket', w.ket_domisili);
  const r2 = el('div', 'grid grid-cols-2 gap-2');
  addInput(r2, 'No. KK *', 'f_kk', w.kk, true, 16);
  addInput(r2, 'NIK *', 'f_nik', w.nik, true, 16);
  form.appendChild(r2);
  addInput(form, 'Nama Lengkap *', 'f_nama', w.nama, true);
  const r3 = el('div', 'grid grid-cols-3 gap-2');
  addSelect(r3, 'JK', 'f_jk', [['LK', 'LK'], ['PR', 'PR']], w.jk || 'LK');
  addInput(r3, 'Tempat Lahir', 'f_tmpt', w.tmpt_lahir || 'KAB. SEMARANG');
  addInput(r3, 'Tgl Lahir (DD/MM/YYYY)', 'f_tgl', w.tgl_lahir);
  form.appendChild(r3);
  const r4 = el('div', 'grid grid-cols-2 gap-2');
  addInput(r4, 'Perkawinan', 'f_prk', w.prkwnn || 'BELUM KAWIN');
  addSelect(r4, 'Agama', 'f_agm', ['Islam', 'Kristen', 'Katholik', 'Hindu', 'Buddha'].map(a => [a, a]), w.agm || 'Islam');
  form.appendChild(r4);
  const r5 = el('div', 'grid grid-cols-2 gap-2');
  addInput(r5, 'Pendidikan', 'f_pnd', w.pnddkn || 'SLTA/Sederajat');
  addInput(r5, 'Dusun', 'f_dsn', w.dusun || 'DSN. KEBONBAWANG');
  form.appendChild(r5);
  const btn = el('button', 'w-full py-2.5 bg-blue-600 text-white font-bold rounded-xl', 'Simpan Data');
  btn.type = 'submit';
  form.appendChild(btn);

  form.onsubmit = async e => {
    e.preventDefault();
    const p = {
      status_domisili: $('f_st').value, ket_domisili: $('f_st').value === 'TETAP' ? '' : $('f_ket').value.trim(),
      shdk: $('f_shdk').value, kk: $('f_kk').value.trim(), nik: $('f_nik').value.trim(),
      nama: $('f_nama').value.trim().toUpperCase(), jk: $('f_jk').value, tmpt_lahir: $('f_tmpt').value.trim().toUpperCase(),
      tgl_lahir: $('f_tgl').value.trim(), prkwnn: $('f_prk').value.trim().toUpperCase(), agm: $('f_agm').value,
      pnddkn: $('f_pnd').value.trim(), dusun: $('f_dsn').value.trim().toUpperCase(), rt: '004', rw: '006'
    };
    if (id) p.id = id;
    const { error } = await db.from('warga').upsert([p]);
    if (error) return alert('Gagal: ' + error.message);
    closeModal(); loadAll();
  };
  openModal(id ? 'Edit Data Warga' : 'Tambah Data Warga', form);
}

function openArchive(id, type) {
  const w = warga.find(x => x.id === id);
  const form = el('form', 'space-y-3 text-xs');
  form.appendChild(el('p', 'text-slate-600', 'Arsipkan ' + w.nama + ' ke log ' + type + ' dan hapus dari daftar aktif?'));
  const d = addInput(form, 'Tanggal *', 'aDate', new Date().toISOString().slice(0, 10), true);
  d.type = 'date';
  addInput(form, type === 'pindah' ? 'Alamat Tujuan *' : 'Keterangan', 'aNote', '', type === 'pindah');
  const btn = el('button', 'w-full py-2.5 text-white font-bold rounded-xl ' + (type === 'pindah' ? 'bg-orange-600' : 'bg-rose-600'), 'Proses & Arsipkan');
  btn.type = 'submit';
  form.appendChild(btn);

  form.onsubmit = async e => {
    e.preventDefault();
    const base = { kk: w.kk, nik: w.nik, nama: w.nama, dusun: w.dusun, rt: w.rt, rw: w.rw, tmpt_lahir: w.tmpt_lahir, tgl_lahir: w.tgl_lahir, jk: w.jk, agm: w.agm };
    const tbl = type === 'pindah' ? 'log_pindah' : 'log_kematian';
    const extra = type === 'pindah' ? { tgl_pindah: $('aDate').value, alamat_tujuan: $('aNote').value } : { tgl_meninggal: $('aDate').value, keterangan: $('aNote').value };
    const { error } = await db.from(tbl).insert([{ ...base, ...extra }]);
    if (error) return alert('Gagal log: ' + error.message);
    await db.from('warga').delete().eq('id', id);
    closeModal(); loadAll();
  };
  openModal(type === 'pindah' ? 'Catat Warga Pindah' : 'Catat Warga Wafat', form);
}

async function delWarga(id, nama) {
  if (!confirm('Hapus permanen "' + nama + '"?')) return;
  await db.from('warga').delete().eq('id', id);
  closeModal(); loadAll();
}

function exportCSV() {
  const h = ['No', 'Status', 'KetDomisili', 'StatusKeluarga', 'KK', 'NIK', 'Nama', 'Dusun', 'RT', 'RW', 'TmptLahir', 'TglLahir', 'JK', 'Prkwnn', 'Pnddkn', 'Agm'];
  const r = warga.map((w, i) => [i + 1, w.status_domisili || 'TETAP', '"' + (w.ket_domisili || '') + '"', '"' + (w.shdk || 'Kepala Keluarga') + '"', w.kk, w.nik, '"' + w.nama + '"', '"' + w.dusun + '"', w.rt, w.rw, '"' + w.tmpt_lahir + '"', w.tgl_lahir, w.jk, '"' + w.prkwnn + '"', '"' + w.pnddkn + '"', w.agm].join(','));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([[h.join(','), ...r].join('\n')], { type: 'text/csv' }));
  a.download = 'Data_Warga_RT4_RW6.csv';
  a.click();
}
