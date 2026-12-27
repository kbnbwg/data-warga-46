const DB_URL = 'https://wvigytxsuwejvgcrtnue.supabase.' + 'co';
const DB_KEY = 'sb_publishable_B91Kbbv6xZsTV1JMCjo_jA_z01pckOh';

let db = null;
const state = {
  warga: [],
  pindah: [],
  wafat: [],
  tab: 'warga',
  ageFilter: null,
  showAgePanel: false,
  isUnlocked: sessionStorage.getItem('rt_admin_unlocked') === '1'
};

const AGE_GROUPS = [
  { id: 'BALITA', label: 'Balita (0-5)', min: 0, max: 5 },
  { id: 'ANAK', label: 'Anak (6-12)', min: 6, max: 12 },
  { id: 'REMAJA', label: 'Remaja (13-17)', min: 13, max: 17 },
  { id: 'DEWASA', label: 'Dewasa (18-59)', min: 18, max: 59 },
  { id: 'LANSIA', label: 'Lansia (60+)', min: 60, max: 150 }
];

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== null && v !== undefined && v !== false) node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of [].concat(children)) {
    if (c !== null && c !== undefined && c !== false) {
      node.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    }
  }
  return node;
}

function parseDateSafe(tglStr) {
  if (!tglStr) return null;
  const s = String(tglStr).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const [y, m, d] = s.substring(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)) {
    const [d, m, y] = s.split('/').map(Number);
    return new Date(y, m - 1, d);
  }
  return null;
}

function toInputDate(tglStr) {
  const dt = parseDateSafe(tglStr);
  if (!dt || isNaN(dt)) return '';
  return [dt.getFullYear(), String(dt.getMonth() + 1).padStart(2, '0'), String(dt.getDate()).padStart(2, '0')].join('-');
}

function formatDateID(tglStr) {
  const dt = parseDateSafe(tglStr);
  if (!dt || isNaN(dt)) return tglStr || '-';
  return [String(dt.getDate()).padStart(2, '0'), String(dt.getMonth() + 1).padStart(2, '0'), dt.getFullYear()].join('/');
}
function calcAge(tglStr) {
  const birth = parseDateSafe(tglStr);
  if (!birth || isNaN(birth)) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age >= 0 ? age : null;
}

function getAgeGroup(age) {
  if (age === null) return 'UNKNOWN';
  const g = AGE_GROUPS.find(x => age >= x.min && age <= x.max);
  return g ? g.id : 'UNKNOWN';
}

function isMale(jk) {
  const s = String(jk || '').trim().toUpperCase();
  return s === 'L' || s === 'LK' || s.startsWith('LAKI');
}

function isFemale(jk) {
  const s = String(jk || '').trim().toUpperCase();
  return s === 'P' || s === 'PR' || s.startsWith('PEREMPUAN');
}

window.startApp = async function () {
  if (!window.supabase) return;
  db = window.supabase.createClient(DB_URL, DB_KEY);
  bindEvents();
  updateLockUI();
  await loadData();
};

async function loadData() {
  const loader = document.getElementById('loader');
  const box = document.getElementById('contentBox');
  loader.classList.remove('hidden');
  box.classList.add('hidden');
  try {
    const [r1, r2, r3] = await Promise.all([
      db.from('warga').select('*').order('nama', { ascending: true }),
      db.from('log_pindah').select('*').order('created_at', { ascending: false }),
      db.from('log_kematian').select('*').order('created_at', { ascending: false })
    ]);
    if (r1.error) throw r1.error;
    state.warga = r1.data || [];
    state.pindah = r2.data || [];
    state.wafat = r3.data || [];
    render();
  } catch (err) {
    loader.replaceChildren(
      el('span', { className: 'text-red-600 font-semibold', text: 'Gagal memuat data: ' + err.message })
    );
  }
}

function updateLockUI() {
  const btn = document.getElementById('btnLock');
  btn.textContent = state.isUnlocked ? 'Admin Aktif' : 'PIN';
  btn.className = state.isUnlocked
    ? 'px-2.5 py-1.5 text-xs font-bold bg-emerald-500/90 text-white border border-emerald-300 rounded-xl hover:bg-emerald-600'
    : 'px-2.5 py-1.5 text-xs font-semibold bg-white/15 border border-white/25 rounded-xl hover:bg-white/25';
}

function openModal(title, contentNode) {
  document.getElementById('mTitle').textContent = title;
  document.getElementById('mBody').replaceChildren(contentNode);
  document.getElementById('modalBg').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modalBg').classList.add('hidden');
}

async function requireAdmin(callback) {
  if (state.isUnlocked) return callback();
  const input = el('input', {
    type: 'password',
    inputmode: 'numeric',
    maxlength: '6',
    placeholder: 'Masukkan PIN...',
    required: true,
    className: 'w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-center tracking-widest font-bold text-base outline-none focus:border-blue-500'
  });
  const errText = el('p', { className: 'text-xs text-red-600 hidden', text: 'PIN salah. Silakan coba lagi.' });
  const form = el('form', {
    className: 'space-y-3',
    onSubmit: async (e) => {
      e.preventDefault();
      const { data: isValid, error } = await db.rpc('verify_admin_pin', { input_pin: input.value.trim() });
      if (!error && isValid === true) {
        state.isUnlocked = true;
        sessionStorage.setItem('rt_admin_unlocked', '1');
        updateLockUI();
        closeModal();
        callback();
      } else {
        errText.classList.remove('hidden');
      }
    }
  }, [
    el('p', { className: 'text-xs text-slate-600', text: 'Masukkan PIN pengurus RT untuk mengelola data.' }),
    input,
    errText,
    el('button', { type: 'submit', className: 'w-full py-2.5 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700', text: 'Buka Akses Admin' })
  ]);
  openModal('Verifikasi PIN Admin', form);
  setTimeout(() => input.focus(), 100);
}
function render() {
  document.getElementById('loader').classList.add('hidden');
  document.getElementById('contentBox').classList.remove('hidden');

  const aktifList = state.warga.filter(w => (w.status_domisili || 'TETAP') !== 'TIDAK_AKTIF');
  const kkSet = new Set(aktifList.map(w => String(w.kk || '').trim()).filter(Boolean));
  const laki = aktifList.filter(w => isMale(w.jk)).length;
  const perempuan = aktifList.filter(w => isFemale(w.jk)).length;
  const tetap = aktifList.filter(w => (w.status_domisili || 'TETAP') === 'TETAP').length;
  const pendatang = aktifList.filter(w => w.status_domisili === 'PENDATANG').length;

  const stats = [
    { label: 'Total Warga', val: aktifList.length, sub: 'Jiwa Aktif', fn: () => { state.tab = 'warga'; state.ageFilter = null; render(); } },
    { label: 'Jumlah KK', val: kkSet.size, sub: 'Kepala Keluarga', fn: () => { state.tab = 'kk'; render(); } },
    { label: 'Laki-laki', val: laki, sub: 'Jiwa', fn: null },
    { label: 'Perempuan', val: perempuan, sub: 'Jiwa', fn: null },
    { label: 'Tetap / Dtg', val: tetap + '/' + pendatang, sub: 'Status Domisili', fn: null },
    { label: 'Kelompok Usia', val: 'Filter', sub: 'Klik lihat grafik', fn: () => { state.showAgePanel = !state.showAgePanel; render(); } }
  ];

  document.getElementById('statsGrid').replaceChildren(...stats.map(s =>
    el('div', {
      className: 'card p-3 rounded-2xl ' + (s.fn ? 'cursor-pointer hover:border-blue-400' : ''),
      onClick: s.fn
    }, [
      el('div', { className: 'text-[11px] font-semibold text-slate-500', text: s.label }),
      el('div', { className: 'text-lg font-extrabold text-blue-900 mt-0.5', text: String(s.val) }),
      el('div', { className: 'text-[10px] text-slate-400', text: s.sub })
    ])
  ));

  const agePanel = document.getElementById('agePanel');
  if (state.showAgePanel) {
    agePanel.classList.remove('hidden');
    agePanel.replaceChildren(
      el('div', { className: 'flex justify-between items-center' }, [
        el('span', { className: 'text-xs font-bold text-blue-900', text: 'Filter Kelompok Usia' }),
        el('button', { className: 'text-xs text-slate-500', text: 'Tutup', onClick: () => { state.showAgePanel = false; render(); } })
      ]),
      el('div', { className: 'grid grid-cols-2 sm:grid-cols-5 gap-2' }, AGE_GROUPS.map(g => {
        const cnt = aktifList.filter(w => getAgeGroup(calcAge(w.tgl_lahir)) === g.id).length;
        const act = state.ageFilter === g.id;
        return el('button', {
          className: 'p-2.5 rounded-xl border text-left ' + (act ? 'bg-blue-600 text-white border-blue-600' : 'bg-blue-50/60 border-blue-200 text-slate-800'),
          onClick: () => { state.tab = 'warga'; state.ageFilter = act ? null : g.id; render(); }
        }, [
          el('div', { className: 'text-[11px] font-semibold opacity-80', text: g.label }),
          el('div', { className: 'text-base font-extrabold', text: cnt + ' jiwa' })
        ]);
      }))
    );
  } else {
    agePanel.classList.add('hidden');
  }

  const banner = document.getElementById('bannerFilter');
  if (state.ageFilter) {
    const grp = AGE_GROUPS.find(g => g.id === state.ageFilter);
    banner.classList.remove('hidden');
    document.getElementById('bannerFilterText').textContent = 'Kategori usia: ' + (grp ? grp.label : state.ageFilter);
  } else {
    banner.classList.add('hidden');
  }

  const tabs = [
    { id: 'warga', label: 'Warga Aktif (' + aktifList.length + ')' },
    { id: 'kk', label: 'Per KK (' + kkSet.size + ')' },
    { id: 'pindah', label: 'Log Pindah (' + state.pindah.length + ')' },
    { id: 'wafat', label: 'Log Wafat (' + state.wafat.length + ')' }
  ];
  document.getElementById('tabBar').replaceChildren(...tabs.map(t =>
    el('button', {
      className: 'px-3 py-1.5 rounded-lg whitespace-nowrap ' + (state.tab === t.id ? 'bg-blue-600 text-white shadow-sm' : 'text-blue-900 hover:bg-blue-100'),
      text: t.label,
      onClick: () => { state.tab = t.id; render(); }
    })
  ));

  const q = document.getElementById('qSearch').value.trim().toLowerCase();
  const fStatus = document.getElementById('fStatus').value;
  const listHeader = document.getElementById('listHeader');
  const listBody = document.getElementById('listBody');

  if (state.tab === 'warga') renderWarga(q, fStatus, listHeader, listBody);
  else if (state.tab === 'kk') renderKK(q, listHeader, listBody);
  else renderLogs(q, listHeader, listBody);
}
function renderWarga(q, fStatus, listHeader, listBody) {
  const filtered = state.warga.filter(w => {
    const matchQ = !q || String(w.nama || '').toLowerCase().includes(q) || String(w.nik || '').includes(q) || String(w.kk || '').includes(q);
    const st = w.status_domisili || 'TETAP';
    const matchS = fStatus === 'SEMUA' ? st !== 'TIDAK_AKTIF' : st === fStatus;
    const matchA = !state.ageFilter || getAgeGroup(calcAge(w.tgl_lahir)) === state.ageFilter;
    return matchQ && matchS && matchA;
  });

  listHeader.replaceChildren(el('span', { text: 'Daftar Warga' }), el('span', { text: filtered.length + ' Data' }));
  if (!filtered.length) return listBody.replaceChildren(el('div', { className: 'p-8 text-center text-xs text-slate-400', text: 'Tidak ada data warga yang cocok.' }));

  listBody.replaceChildren(...filtered.map(w => {
    const age = calcAge(w.tgl_lahir);
    const male = isMale(w.jk);
    const st = w.status_domisili || 'TETAP';
    const stColor = st === 'PENDATANG' ? 'bg-amber-100 text-amber-800' : (st === 'TIDAK_AKTIF' ? 'bg-slate-200 text-slate-700' : 'bg-emerald-100 text-emerald-800');
    return el('div', { className: 'p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-blue-50/40' }, [
      el('div', { className: 'space-y-0.5' }, [
        el('div', { className: 'flex flex-wrap items-center gap-1.5' }, [
          el('span', { className: 'font-bold text-slate-900 text-sm', text: w.nama }),
          el('span', { className: 'text-[10px] px-2 py-0.5 rounded-full font-bold ' + (male ? 'bg-sky-100 text-sky-800' : 'bg-pink-100 text-pink-800'), text: male ? 'Laki-laki' : 'Perempuan' }),
          el('span', { className: 'text-[10px] px-2 py-0.5 rounded-full font-semibold ' + stColor, text: st }),
          w.shdk ? el('span', { className: 'text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600', text: w.shdk }) : null
        ]),
        el('div', { className: 'text-xs text-slate-500 font-mono', text: 'NIK: ' + (w.nik || '-') + ' • KK: ' + (w.kk || '-') }),
        el('div', { className: 'text-xs text-slate-500', text: 'Lahir: ' + (w.tmpt_lahir || '-') + ', ' + formatDateID(w.tgl_lahir) + (age !== null ? ' (' + age + ' th)' : '') + ' • ' + (w.pekerjaan || '-') })
      ]),
      el('div', { className: 'flex items-center gap-1.5 self-end sm:self-center shrink-0' }, [
        el('button', { className: 'px-2.5 py-1.5 text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-xl', text: 'Surat', onClick: () => openSurat(w) }),
        el('button', { className: 'px-2.5 py-1.5 text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 rounded-xl', text: 'Edit', onClick: () => requireAdmin(() => openForm(w)) }),
        el('button', { className: 'px-2.5 py-1.5 text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 rounded-xl', text: 'Hapus/Arsip', onClick: () => requireAdmin(() => openArchive(w)) })
      ])
    ]);
  }));
}
function getShdkRank(shdk) {
  const s = String(shdk || '').trim().toUpperCase();
  if (s.includes('KEPALA')) return 1;
  if (s.includes('ISTRI') || s.includes('SUAMI')) return 2;
  if (s.includes('ANAK')) return 3;
  if (s.includes('MENANTU')) return 4;
  if (s.includes('CUCU')) return 5;
  if (s.includes('ORANG TUA') || s.includes('MERTUA')) return 6;
  return 7;
}

function renderKK(q, listHeader, listBody) {
  const aktifList = state.warga.filter(w => (w.status_domisili || 'TETAP') !== 'TIDAK_AKTIF');
  const groups = {};
  aktifList.forEach(w => {
    const k = String(w.kk || 'TANPA_KK').trim();
    if (!groups[k]) groups[k] = [];
    groups[k].push(w);
  });

  const keys = Object.keys(groups).filter(k =>
    !q || k.includes(q) || groups[k].some(m => String(m.nama || '').toLowerCase().includes(q))
  );

  listHeader.replaceChildren(
    el('span', { text: 'Rekap Kartu Keluarga' }),
    el('span', { text: keys.length + ' KK' })
  );

  listBody.replaceChildren(...keys.map(k => {
    const members = groups[k].slice().sort((a, b) => {
      const rankDiff = getShdkRank(a.shdk) - getShdkRank(b.shdk);
      if (rankDiff !== 0) return rankDiff;
      const dA = parseDateSafe(a.tgl_lahir);
      const dB = parseDateSafe(b.tgl_lahir);
      if (dA && dB) return dA - dB;
      return String(a.nama || '').localeCompare(String(b.nama || ''));
    });

    const kepala = members.find(m => getShdkRank(m.shdk) === 1) || members[0];
    return el('div', { className: 'p-4 space-y-2' }, [
      el('div', { className: 'flex justify-between items-center' }, [
        el('div', {}, [
          el('div', { className: 'text-xs font-bold text-blue-800 font-mono', text: 'No. KK: ' + k }),
          el('div', { className: 'text-sm font-bold text-slate-900', text: 'KK: ' + (kepala ? kepala.nama : '-') })
        ]),
        el('span', { className: 'text-xs font-bold px-2.5 py-1 rounded-full bg-blue-100 text-blue-800', text: members.length + ' Anggota' })
      ]),
      el('div', { className: 'pl-3 border-l-2 border-blue-200 space-y-1' }, members.map((m, idx) =>
        el('div', { className: 'text-xs text-slate-700 flex justify-between' }, [
          el('span', { text: (idx + 1) + '. ' + m.nama + ' (' + (m.shdk || '-') + ')' }),
          el('span', { className: 'text-slate-400', text: (calcAge(m.tgl_lahir) ?? '-') + ' th' })
        ])
      ))
    ]);
  }));
}

function renderLogs(q, listHeader, listBody) {
  const isPindah = state.tab === 'pindah';
  const src = isPindah ? state.pindah : state.wafat;
  const tbl = isPindah ? 'log_pindah' : 'log_kematian';
  const list = src.filter(x => String(x.nama || '').toLowerCase().includes(q) || String(x.nik || '').includes(q));
  listHeader.replaceChildren(
    el('span', { text: isPindah ? 'Riwayat Warga Pindah' : 'Riwayat Warga Meninggal' }),
    el('span', { text: list.length + ' Log' })
  );
  if (!list.length) return listBody.replaceChildren(el('div', { className: 'p-8 text-center text-xs text-slate-400', text: 'Belum ada riwayat tercatat.' }));
  listBody.replaceChildren(...list.map(x => el('div', { className: 'p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2' }, [
    el('div', {}, [
      el('div', { className: 'font-bold text-slate-900 text-sm', text: x.nama + ' (' + (x.jk || '-') + ')' }),
      el('div', { className: 'text-xs text-slate-500', text: 'NIK: ' + (x.nik || '-') + ' • KK: ' + (x.kk || '-') }),
      el('div', {
        className: 'text-xs font-semibold mt-0.5 ' + (isPindah ? 'text-amber-700' : 'text-rose-700'),
        text: isPindah
          ? 'Tgl Pindah: ' + formatDateID(x.tgl_pindah) + ' • Tujuan: ' + (x.alamat_tujuan || '-')
          : 'Tgl Wafat: ' + formatDateID(x.tgl_wafat) + ' • Ket: ' + (x.keterangan || '-')
      })
    ]),
    el('button', {
      className: 'self-end sm:self-center px-2.5 py-1 text-[11px] font-semibold text-slate-500 border border-slate-200 rounded-lg hover:bg-red-50 hover:text-red-600',
      text: 'Hapus Log',
      onClick: () => requireAdmin(() => deleteLog(tbl, x.id))
    })
  ])));
}
function fieldBox(label, inputEl) {
  return el('div', {}, [el('label', { className: 'font-bold text-slate-700', text: label }), inputEl]);
}

function openForm(w = {}) {
  const isEdit = Boolean(w.id);
  const inp = (val, extra = {}) => el('input', { value: val || '', className: 'mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl', ...extra });
  const sel = (opts, cur) => {
    const val = String(cur || '').trim();
    const list = val && !opts.some(o => o.toUpperCase() === val.toUpperCase()) ? [val, ...opts] : opts;
    return el('select', { className: 'mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl bg-white' },
      list.map(o => el('option', { value: o, selected: val.toUpperCase() === o.toUpperCase(), text: o }))
    );
  };

  const fNama = inp(w.nama, { required: true, className: 'mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl uppercase' });
  const fNik = inp(w.nik, { inputmode: 'numeric', maxlength: '16', className: 'mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl font-mono' });
  const fKk = inp(w.kk, { inputmode: 'numeric', maxlength: '16', className: 'mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl font-mono' });
  const fJk = el('select', { className: 'mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl bg-white' }, [
    el('option', { value: 'LK', selected: isMale(w.jk), text: 'Laki-laki (LK)' }),
    el('option', { value: 'PR', selected: isFemale(w.jk), text: 'Perempuan (PR)' })
  ]);
  const fStatus = sel(['TETAP', 'PENDATANG', 'TIDAK_AKTIF'], w.status_domisili || 'TETAP');
  const fTempat = inp(w.tmpt_lahir, { className: 'mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl uppercase' });
  const fTgl = el('input', { type: 'date', value: toInputDate(w.tgl_lahir), className: 'mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl' });
  const fShdk = sel(['Kepala Keluarga', 'Istri', 'Anak', 'Mertua', 'Cucu', 'Famili Lain'], w.shdk || 'Kepala Keluarga');
  const fAgm = sel(['Islam', 'Kristen', 'Katholik', 'Hindu', 'Buddha', 'Konghucu'], w.agm || 'Islam');
  const fPrkwnn = sel(['BELUM KAWIN', 'KAWIN TERCATAT', 'KAWIN BELUM TERCATAT', 'CERAI HIDUP TERCATAT', 'CERAI MATI'], w.prkwnn || 'BELUM KAWIN');
  const fTglPrkwn = el('input', { type: 'date', value: toInputDate(w.tgl_prkwn), className: 'mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl' });
  const fPnddkn = sel([
    'TIDAK/BELUM SEKOLAH', 'BELUM TAMAT SD/SEDERAJAT', 'TAMAT SD/SEDERAJAT',
    'SLTP/SEDERAJAT', 'SLTA/SEDERAJAT', 'DIPLOMA I/II',
    'AKADEMI/DIPLOMA III/SARJANA MUDA', 'DIPLOMA IV/STRATA I', 'STRATA II', 'STRATA III'
  ], w.pnddkn || 'SLTA/SEDERAJAT');
  const fKerja = sel([
    'BELUM/TIDAK BEKERJA', 'MENGURUS RUMAH TANGGA', 'PELAJAR/MAHASISWA', 'PENSIUNAN',
    'PETANI/PEKEBUN', 'PETERNAK', 'BURUH HARIAN LEPAS', 'BURUH TANI/PERKEBUNAN',
    'KARYAWAN SWASTA', 'WIRASWASTA', 'PEDAGANG', 'PERDAGANGAN', 'INDUSTRI',
    'KONSTRUKSI', 'TRANSPORTASI', 'SOPIR', 'MEKANIK', 'TUKANG KAYU', 'TUKANG BATU',
    'PEGAWAI NEGERI SIPIL', 'GURU', 'PERAWAT', 'BIDAN', 'PERANGKAT DESA',
    'TENTARA NASIONAL INDONESIA', 'KEPOLISIAN RI', 'KARYAWAN HONORER', 'LAINNYA'
  ], w.pekerjaan || 'BELUM/TIDAK BEKERJA');
  const fGolDarah = sel(['TIDAK TAHU', 'A', 'B', 'AB', 'O', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'], w.gol_darah || 'TIDAK TAHU');
  const fWni = sel(['WNI', 'WNA'], w.kewarganegaraan || 'WNI');
  const fAyah = inp(w.ayah, { className: 'mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl uppercase' });
  const fIbu = inp(w.ibu, { className: 'mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl uppercase' });
  const fDusun = inp(w.dusun || 'DSN. KEBONBAWANG', { className: 'mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl uppercase' });
  const fKet = inp(w.ket_domisili, { placeholder: 'Opsional' });

  const form = el('form', {
    className: 'space-y-3 text-xs',
    onSubmit: async (e) => {
      e.preventDefault();
      const payload = {
        nama: fNama.value.trim().toUpperCase(),
        nik: fNik.value.trim(),
        kk: fKk.value.trim(),
        jk: fJk.value,
        status_domisili: fStatus.value,
        tmpt_lahir: fTempat.value.trim().toUpperCase(),
        tgl_lahir: fTgl.value || null,
        shdk: fShdk.value,
        agm: fAgm.value,
        prkwnn: fPrkwnn.value,
        tgl_prkwn: fTglPrkwn.value || null,
        pnddkn: fPnddkn.value,
        pekerjaan: fKerja.value,
        gol_darah: fGolDarah.value === 'TIDAK TAHU' ? '' : fGolDarah.value,
        kewarganegaraan: fWni.value,
        ayah: fAyah.value.trim().toUpperCase(),
        ibu: fIbu.value.trim().toUpperCase(),
        dusun: fDusun.value.trim().toUpperCase(),
        rt: w.rt || '004',
        rw: w.rw || '006',
        ket_domisili: fKet.value.trim()
      };
      const res = isEdit ? await db.from('warga').update(payload).eq('id', w.id) : await db.from('warga').insert([payload]);
      if (res.error) return alert('Gagal menyimpan: ' + res.error.message);
      closeModal();
      await loadData();
    }
  }, [
    fieldBox('Nama Lengkap *', fNama),
    el('div', { className: 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' }, [fieldBox('NIK (16 Digit)', fNik), fieldBox('No. KK', fKk)]),
    el('div', { className: 'grid grid-cols-2 gap-2.5' }, [fieldBox('Jenis Kelamin', fJk), fieldBox('Status Domisili', fStatus)]),
    el('div', { className: 'grid grid-cols-2 gap-2.5' }, [fieldBox('Tempat Lahir', fTempat), fieldBox('Tanggal Lahir', fTgl)]),
    el('div', { className: 'grid grid-cols-2 gap-2.5' }, [fieldBox('Hubungan (SHDK)', fShdk), fieldBox('Agama', fAgm)]),
    el('div', { className: 'grid grid-cols-2 gap-2.5' }, [fieldBox('Status Perkawinan', fPrkwnn), fieldBox('Tgl Perkawinan', fTglPrkwn)]),
    el('div', { className: 'grid grid-cols-2 gap-2.5' }, [fieldBox('Pendidikan', fPnddkn), fieldBox('Pekerjaan', fKerja)]),
    el('div', { className: 'grid grid-cols-2 gap-2.5' }, [fieldBox('Golongan Darah', fGolDarah), fieldBox('Kewarganegaraan', fWni)]),
    el('div', { className: 'grid grid-cols-2 gap-2.5' }, [fieldBox('Nama Ayah', fAyah), fieldBox('Nama Ibu', fIbu)]),
    el('div', { className: 'grid grid-cols-2 gap-2.5' }, [fieldBox('Dusun', fDusun), fieldBox('Ket. Domisili', fKet)]),
    el('div', { className: 'pt-2 flex gap-2' }, [
      el('button', { type: 'button', className: 'w-1/3 py-2.5 bg-slate-100 text-slate-700 font-bold rounded-xl', text: 'Batal', onClick: closeModal }),
      el('button', { type: 'submit', className: 'w-2/3 py-2.5 bg-blue-600 text-white font-bold rounded-xl', text: 'Simpan Data' })
    ])
  ]);
  openModal(isEdit ? 'Edit Data Warga' : 'Tambah Warga Baru', form);
}
function openArchive(w) {
  const todayISO = new Date().toISOString().split('T')[0];
  const noteLabel = el('label', { className: 'font-bold text-slate-700', text: 'Keterangan / Penyebab' });
  const arcNote = el('input', { placeholder: 'Contoh: Sakit / Usia lanjut', className: 'mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl' });
  const arcDate = el('input', { type: 'date', value: todayISO, className: 'mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl' });
  const extraBox = el('div', { className: 'space-y-2.5' }, [fieldBox('Tanggal Kejadian', arcDate), el('div', {}, [noteLabel, arcNote])]);

  const arcReason = el('select', {
    className: 'mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl bg-white font-semibold',
    onChange: () => {
      if (arcReason.value === 'HAPUS_PERMANEN') {
        extraBox.classList.add('hidden');
      } else {
        extraBox.classList.remove('hidden');
        noteLabel.textContent = arcReason.value === 'WAFAT' ? 'Keterangan / Penyebab' : 'Alamat Tujuan Pindah';
        arcNote.placeholder = arcReason.value === 'WAFAT' ? 'Contoh: Sakit / Usia lanjut' : 'Contoh: Perum Asri Blok B, Ungaran';
      }
    }
  }, [
    el('option', { value: 'WAFAT', text: 'Meninggal Dunia (Simpan ke Log Wafat)' }),
    el('option', { value: 'PINDAH', text: 'Pindah Domisili (Simpan ke Log Pindah)' }),
    el('option', { value: 'HAPUS_PERMANEN', text: 'Hapus Permanen (Salah Input)' })
  ]);

  openModal('Kelola Status / Hapus Warga', el('div', { className: 'space-y-3 text-xs' }, [
    el('div', { className: 'p-3 bg-slate-50 rounded-xl border border-slate-200' }, [
      el('div', { className: 'font-bold text-slate-900 text-sm', text: w.nama }),
      el('div', { className: 'text-slate-500', text: 'NIK: ' + (w.nik || '-') })
    ]),
    fieldBox('Alasan Penghapusan:', arcReason),
    extraBox,
    el('div', { className: 'pt-2 flex gap-2' }, [
      el('button', { type: 'button', className: 'w-1/3 py-2.5 bg-slate-100 text-slate-700 font-bold rounded-xl', text: 'Batal', onClick: closeModal }),
      el('button', {
        type: 'button',
        className: 'w-2/3 py-2.5 bg-rose-600 text-white font-bold rounded-xl',
        text: 'Proses Data',
        onClick: async () => {
          const mode = arcReason.value;
          if (mode === 'HAPUS_PERMANEN') {
            if (!confirm('Hapus permanen ' + w.nama + '?')) return;
            const { error } = await db.from('warga').delete().eq('id', w.id);
            if (error) return alert('Gagal: ' + error.message);
          } else {
            if (!arcDate.value) return alert('Pilih tanggal kejadian terlebih dahulu.');
            const { error } = await db.rpc('arsip_warga', {
              p_warga_id: w.id,
              p_jenis: mode,
              p_tanggal: arcDate.value,
              p_keterangan: arcNote.value.trim()
            });
            if (error) return alert('Gagal arsip: ' + error.message);
          }
          closeModal();
          await loadData();
        }
      })
    ])
  ]));
}

async function deleteLog(table, id) {
  if (!confirm('Hapus riwayat log ini?')) return;
  const { error } = await db.from(table).delete().eq('id', id);
  if (error) return alert('Gagal: ' + error.message);
  await loadData();
}
function openSurat(w) {
  const kepInput = el('input', { value: 'Pengurusan Administrasi Kependudukan / SKCK', className: 'mt-1 w-full px-3 py-2 border border-slate-300 rounded-xl' });
  openModal('Cetak Surat Pengantar RT', el('div', { className: 'space-y-3 text-xs' }, [
    fieldBox('Keperluan Surat', kepInput),
    el('button', {
      type: 'button',
      className: 'w-full py-2.5 bg-indigo-600 text-white font-bold rounded-xl',
      text: 'Cetak / Simpan PDF',
      onClick: () => {
        const win = window.open('', '_blank'), doc = win.document;
        doc.title = 'Surat Pengantar RT 004';
        const style = doc.createElement('style');
        style.textContent = 'body{font-family:serif;padding:40px;line-height:1.6}h2,h3{margin:0;text-align:center}hr{border:1px solid #000;margin:12px 0}table{margin:16px 0;width:100%}td{padding:4px}';
        doc.head.appendChild(style);
        const mkRow = (k, v) => {
          const tr = doc.createElement('tr'), td1 = doc.createElement('td'), td2 = doc.createElement('td');
          td1.width = '160'; td1.textContent = k; td2.textContent = ': ' + v;
          tr.append(td1, td2); return tr;
        };
        const h3 = doc.createElement('h3'); h3.textContent = 'RUKUN TETANGGA 004 / RUKUN WARGA 006';
        const h2 = doc.createElement('h2'); h2.textContent = 'DUSUN KEBONBAWANG - KECAMATAN BANYUBIRU';
        const judul = doc.createElement('p'); judul.style.cssText = 'text-align:center;font-weight:bold;text-decoration:underline'; judul.textContent = 'SURAT PENGANTAR';
        const p1 = doc.createElement('p'); p1.textContent = 'Yang bertanda tangan di bawah ini Ketua RT 004 / RW 006 Dusun Kebonbawang menerangkan bahwa:';
        const tbl = doc.createElement('table');
        tbl.append(
          mkRow('Nama Lengkap', w.nama),
          mkRow('NIK / No. KK', (w.nik || '-') + ' / ' + (w.kk || '-')),
          mkRow('Tempat, Tgl Lahir', (w.tmpt_lahir || '-') + ', ' + formatDateID(w.tgl_lahir)),
          mkRow('Jenis Kelamin', isMale(w.jk) ? 'Laki-laki' : 'Perempuan'),
          mkRow('Agama', w.agm || '-'),
          mkRow('Pekerjaan', w.pekerjaan || '-'),
          mkRow('Keperluan', kepInput.value)
        );
        const p2 = doc.createElement('p'); p2.textContent = 'Demikian surat pengantar ini dibuat untuk dapat dipergunakan sebagaimana mestinya.';
        const ttd = doc.createElement('div'); ttd.style.cssText = 'margin-top:40px;float:right;text-align:center;white-space:pre-line';
        ttd.textContent = 'Banyubiru, ' + new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) + '\nKetua RT 004 / RW 006\n\n\n\n( .................................... )';
        doc.body.append(h3, h2, doc.createElement('hr'), judul, p1, tbl, p2, ttd);
        win.focus(); win.print();
      }
    })
  ]));
}

function exportCSV() {
  const headers = ['No_KK', 'NIK', 'Nama', 'JK', 'Tempat_Lahir', 'Tgl_Lahir', 'Gol_Darah', 'Agama', 'Pendidikan', 'Pekerjaan', 'Status_Kawin', 'Tgl_Kawin', 'SHDK', 'Kewarganegaraan', 'Ayah', 'Ibu', 'Dusun', 'RT', 'RW', 'Status_Domisili', 'Ket_Domisili'];
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = state.warga.map(w => [
    '="' + (w.kk || '') + '"', '="' + (w.nik || '') + '"', q(w.nama), q(w.jk),
    q(w.tmpt_lahir), q(formatDateID(w.tgl_lahir)), q(w.gol_darah), q(w.agm),
    q(w.pnddkn), q(w.pekerjaan), q(w.prkwnn), q(w.tgl_prkwn), q(w.shdk),
    q(w.kewarganegaraan), q(w.ayah), q(w.ibu), q(w.dusun), q(w.rt), q(w.rw),
    q(w.status_domisili), q(w.ket_domisili)
  ].join(','));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + [headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' }));
  a.download = 'Data_Warga_RT004_' + new Date().toISOString().slice(0, 10) + '.csv';
  a.click();
}

function bindEvents() {
  document.getElementById('btnAdd').onclick = () => requireAdmin(() => openForm());
  document.getElementById('btnCsv').onclick = exportCSV;
  document.getElementById('btnCloseModal').onclick = closeModal;
  document.getElementById('modalBg').onclick = (e) => { if (e.target.id === 'modalBg') closeModal(); };
  document.getElementById('qSearch').oninput = render;
  document.getElementById('fStatus').onchange = render;
  document.getElementById('btnResetFilter').onclick = () => { state.ageFilter = null; render(); };
  document.getElementById('btnLock').onclick = () => {
    if (state.isUnlocked) {
      state.isUnlocked = false;
      sessionStorage.removeItem('rt_admin_unlocked');
      updateLockUI();
    } else {
      requireAdmin(() => {});
    }
  };
}
