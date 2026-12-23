const DB_URL = 'https://' + 'wvigytxsuwejvgcrtnue.supabase.co';
const DB_KEY = 'sb_publishable_B91Kbbv6xZsTV1JMCjo_jA_z01pckOh';
let db = null;
let warga = [], pindah = [], wafat = [], tab = 'aktif', onlyKK = false;

const $ = id => document.getElementById(id);
const el = (tag, cls, txt) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (txt !== undefined) node.textContent = txt;
  return node;
};

window.startApp = function() {
  if (db || !window.supabase) return;
  db = window.supabase.createClient(DB_URL, DB_KEY);
  $('btnCsv').onclick = exportCSV;
  $('btnAdd').onclick = () => openForm(null);
  $('btnResetKK').onclick = () => toggleKK(false);
  $('btnCloseModal').onclick = closeModal;
  $('fStatus').onchange = render;
  $('qSearch').oninput = render;
  buildTabs();
  loadAll();
};
if (window.supabase) window.startApp();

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

  const cards = [
    { id: 'cTotal', title: 'Total Warga Aktif', val: aktif.length, valCls: 'text-slate-900', sub: lk + ' LK / ' + pr + ' PR' },
    { id: 'boxKK', title: 'Jumlah KK', val: kk.length, valCls: 'text-blue-600', sub: 'Tetap: ' + tetap, pill: 'Klik KK', pillCls: 'text-blue-700 bg-blue-100', click: () => toggleKK() },
    { id: 'cPendatang', title: 'Pendatang', val: pendatang, valCls: 'text-indigo-600', sub: 'KTP Luar' },
    { id: 'cNon', title: 'Tidak Aktif', val: nonAktif.length, valCls: 'text-amber-600', sub: 'Domisili Luar', pill: 'Lihat', pillCls: 'text-amber-800 bg-amber-100', click: () => setTab('tidak_aktif') },
    { id: 'cLog', title: 'Pindah / Wafat', val: pindah.length + ' / ' + wafat.length, valCls: 'text-orange-600', sub: 'Arsip Log', span: true }
  ];

  const grid = $('statsGrid');
  grid.innerHTML = '';
  cards.forEach(c => {
    const box = el('div', (c.span ? 'col-span-2 sm:col-span-1 ' : '') + 'card p-3.5 rounded-2xl transition' + (c.click ? ' cursor-pointer hover:border-blue-400' : ''));
    box.id = c.id;
    if (c.click) box.onclick = c.click;
    const top = el('div', 'flex justify-between items-center');
    top.appendChild(el('p', 'text-xs text-slate-500', c.title));
    if (c.pill) top.appendChild(el('span', 'text-[10px] font-bold px-1.5 py-0.5 rounded ' + c.pillCls, c.pill));
    box.appendChild(top);
    box.appendChild(el('p', 'text-2xl font-bold mt-0.5 ' + c.valCls, String(c.val)));
    box.appendChild(el('p', 'text-[11px] text-slate-400', c.sub));
    grid.appendChild(box);
  });
  if (onlyKK) $('boxKK').classList.add('ring-2', 'ring-blue-600');
}

function toggleKK(state = null) {
  onlyKK = state !== null ? state : !onlyKK;
  if (onlyKK && tab !== 'aktif') return setTab('aktif');
  const box = $('boxKK');
  if (box) {
    box.classList.toggle('ring-2', onlyKK);
    box.classList.toggle('ring-blue-600', onlyKK);
  }
  $('bannerKK').classList.toggle('hidden', !onlyKK);
  render();
}

function setTab(t) {
  tab = t;
  if (t !== 'aktif' && onlyKK) {
    onlyKK = false;
    $('bannerKK').classList.add('hidden');
    if ($('boxKK')) $('boxKK').classList.remove('ring-2', 'ring-blue-600');
  }
  ['aktif', 'tidak_aktif', 'pindah', 'log'].forEach(k => {
    const btn = $('t_' + k);
    const active = k === t;
    btn.className = 'flex-1 md:flex-none px-3.5 py-1.5 rounded-lg whitespace-nowrap transition ' + (active ? btn.dataset.bg + ' text-white shadow-sm' : 'text-slate-600');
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

  if (tab === 'aktif' || tab === 'tidak_aktif') {
    const list = warga.filter(w => {
      const st = w.status_domisili || 'TETAP';
      if (tab === 'aktif' && st === 'TIDAK_AKTIF') return false;
      if (tab === 'tidak_aktif' && st !== 'TIDAK_AKTIF') return false;
      if (tab === 'aktif' && onlyKK && (w.shdk || 'Kepala Keluarga').toLowerCase() !== 'kepala keluarga') return false;
      if (tab === 'aktif' && $('fStatus').value !== 'SEMUA' && st !== $('fStatus').value) return false;
      return (w.nama || '').toLowerCase().includes(q) || (w.nik || '').includes(q) || (w.kk || '').includes(q);
    });

    $('bannerKKText').textContent = 'Menampilkan Kepala Keluarga Aktif (' + list.length + ' KK). Klik nama untuk anggota keluarga.';
    hdr.appendChild(el('span', '', tab === 'tidak_aktif' ? 'Warga Tidak Aktif (Domisili Luar)' : (onlyKK ? 'Daftar Kepala Keluarga Aktif' : 'Daftar Warga Aktif')));
    hdr.appendChild(el('span', '', list.length + ' Orang'));

    if (!list.length) {
      body.appendChild(el('div', 'p-8 text-center text-slate-400 text-xs', 'Data tidak ditemukan.'));
      return;
    }

    list.forEach((w, i) => {
      const jml = warga.filter(m => m.kk === w.kk && (m.status_domisili || 'TETAP') !== 'TIDAK_AKTIF').length;
      const row = el('div', 'px-4 py-3 flex items-center justify-between gap-2 hover:bg-blue-50/60 cursor-pointer');
      row.onclick = () => (tab === 'aktif' && onlyKK) ? showKK(w.kk) : showDetail(w.id);

      const left = el('div', 'flex items-center gap-3 min-w-0');
      left.appendChild(el('span', 'w-6 h-6 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold flex items-center justify-center shrink-0', String(i + 1)));

      const info = el('div', 'truncate');
      info.appendChild(el('div', 'font-bold text-slate-900 text-sm truncate', w.nama));
      const sub = el('div', 'flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5');
      sub.appendChild(el('span', '', w.shdk || 'Kepala Keluarga'));
      if (onlyKK) sub.appendChild(el('span', 'px-1.5 py-0.5 text-[10px] font-bold rounded bg-blue-100 text-blue-800', 'KK: ' + w.kk + ' (' + jml + ' Jiwa)'));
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

    if (!list.length) {
      body.appendChild(el('div', 'p-8 text-center text-slate-400 text-xs', 'Belum ada arsip log.'));
      return;
    }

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

function openModal(title, node) {
  $('mTitle').textContent = title;
  const mb = $('mBody');
  mb.innerHTML = '';
  mb.appendChild(node);
  $('modalBg').classList.remove('hidden');
}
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
  const fields = [
    ['TTL', (w.tmpt_lahir || '-') + ', ' + (w.tgl_lahir || '-')],
    ['JK / Agama', w.jk + ' / ' + (w.agm || '-')],
    ['Perkawinan', w.prkwnn || '-'],
    ['Pendidikan', w.pnddkn || '-'],
    ['Alamat', (w.dusun || 'DSN. KEBONBAWANG') + ' RT ' + (w.rt || '004') + '/RW ' + (w.rw || '006'), true]
  ];
  if (w.ket_domisili) fields.push(['Keterangan Domisili', w.ket_domisili, true]);
  fields.forEach(([lbl, val, full]) => {
    const cell = el('div', full ? 'col-span-2' : '');
    cell.appendChild(el('span', 'text-slate-400 block', lbl));
    cell.appendChild(el('b', 'text-slate-800', val));
    grid.appendChild(cell);
  });
  wrap.appendChild(grid);

  const actions = el('div', 'pt-3 border-t grid grid-cols-4 gap-1.5 text-center font-bold');
  const btns = [
    ['Edit', 'bg-blue-50 text-blue-700', () => openForm(w.id)],
    ['Pindah', 'bg-orange-50 text-orange-700', () => openArchive(w.id, 'pindah')],
    ['Wafat', 'bg-rose-50 text-rose-700', () => openArchive(w.id, 'wafat')],
    ['Hapus', 'bg-slate-100 text-slate-600', () => delWarga(w.id, w.nama)]
  ];
  btns.forEach(([txt, cls, fn]) => {
    const b = el('button', 'py-2 rounded-xl ' + cls, txt);
    b.onclick = fn;
    actions.appendChild(b);
  });
  wrap.appendChild(actions);
  openModal(w.nama, wrap);
}

function addInput(parent, label, id, val, req = false, max = null) {
  const box = el('div');
  box.appendChild(el('label', 'font-bold block mb-1', label));
  const inp = el('input', 'w-full p-2 border rounded-xl outline-none');
  inp.id = id;
  inp.value = val || '';
  if (req) inp.required = true;
  if (max) inp.maxLength = max;
  box.appendChild(inp);
  parent.appendChild(box);
  return inp;
}

function addSelect(parent, label, id, opts, val) {
  const box = el('div');
  box.appendChild(el('label', 'font-bold block mb-1', label));
  const sel = el('select', 'w-full p-2 border rounded-xl bg-white outline-none');
  sel.id = id;
  opts.forEach(([v, t]) => {
    const o = el('option', '', t);
    o.value = v;
    if (v === val) o.selected = true;
    sel.appendChild(o);
  });
  box.appendChild(sel);
  parent.appendChild(box);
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
  addInput(r3, 'Tgl Lahir', 'f_tgl', w.tgl_lahir);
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
      status_domisili: $('f_st').value,
      ket_domisili: $('f_st').value === 'TETAP' ? '' : $('f_ket').value.trim(),
      shdk: $('f_shdk').value,
      kk: $('f_kk').value.trim(),
      nik: $('f_nik').value.trim(),
      nama: $('f_nama').value.trim().toUpperCase(),
      jk: $('f_jk').value,
      tmpt_lahir: $('f_tmpt').value.trim().toUpperCase(),
      tgl_lahir: $('f_tgl').value.trim(),
      prkwnn: $('f_prk').value.trim().toUpperCase(),
      agm: $('f_agm').value,
      pnddkn: $('f_pnd').value.trim(),
      dusun: $('f_dsn').value.trim().toUpperCase(),
      rt: '004',
      rw: '006'
    };
    if (id) p.id = id;
    const { error } = await db.from('warga').upsert([p]);
    if (error) return alert('Gagal: ' + error.message);
    closeModal();
    loadAll();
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
    closeModal();
    loadAll();
  };
  openModal(type === 'pindah' ? 'Catat Warga Pindah' : 'Catat Warga Wafat', form);
}

async function delWarga(id, nama) {
  if (!confirm('Hapus permanen "' + nama + '"?')) return;
  await db.from('warga').delete().eq('id', id);
  closeModal();
  loadAll();
}

function exportCSV() {
  const h = ['No', 'Status', 'KetDomisili', 'StatusKeluarga', 'KK', 'NIK', 'Nama', 'Dusun', 'RT', 'RW', 'TmptLahir', 'TglLahir', 'JK', 'Prkwnn', 'Pnddkn', 'Agm'];
  const r = warga.map((w, i) => [i + 1, w.status_domisili || 'TETAP', '"' + (w.ket_domisili || '') + '"', '"' + (w.shdk || 'Kepala Keluarga') + '"', w.kk, w.nik, '"' + w.nama + '"', '"' + w.dusun + '"', w.rt, w.rw, '"' + w.tmpt_lahir + '"', w.tgl_lahir, w.jk, '"' + w.prkwnn + '"', '"' + w.pnddkn + '"', w.agm].join(','));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([[h.join(','), ...r].join('\n')], { type: 'text/csv' }));
  a.download = 'Data_Warga_RT4_RW6.csv';
  a.click();
}
