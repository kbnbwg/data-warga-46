const SUPABASE_URL = 'https://' + 'wvigytxsuwejvgcrtnue.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_B91Kbbv6xZsTV1JMCjo_jA_z01pckOh';
let db;

let wargaList = [];
let moveList = [];
let logList = [];
let currentTab = 'aktif';
let onlyKK = false;

function initApp() {
  if (db) return;
  if (window.supabase) {
    db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    fetchAllData();
  }
}

// Jalankan otomatis jika library Supabase sudah siap saat app.js dimuat
if (window.supabase) {
  initApp();
}

async function fetchAllData() {
  document.getElementById('loadingBox').classList.remove('hidden');
  const [resWarga, resPindah, resLog] = await Promise.all([
    db.from('warga').select('*').order('id', { ascending: true }),
    db.from('log_pindah').select('*').order('moved_at', { ascending: false }),
    db.from('log_kematian').select('*').order('deleted_at', { ascending: false })
  ]);

  document.getElementById('loadingBox').classList.add('hidden');

  if (resWarga.error) {
    alert('Gagal terhubung ke Supabase: ' + resWarga.error.message);
    return;
  }

  wargaList = resWarga.data || [];
  moveList = resPindah.data || [];
  logList = resLog.data || [];
  updateStats();
  switchTab(currentTab);
}

function updateStats() {
  const total = wargaList.length;
  const kkAktifList = wargaList.filter(w =>
    (w.shdk || 'Kepala Keluarga').toLowerCase() === 'kepala keluarga' &&
    (w.status_domisili || 'TETAP') !== 'TIDAK_AKTIF'
  );
  const lk = wargaList.filter(w => w.jk === 'LK').length;
  const pr = wargaList.filter(w => w.jk === 'PR').length;
  const tetap = wargaList.filter(w => (w.status_domisili || 'TETAP') === 'TETAP').length;
  const pendatang = wargaList.filter(w => w.status_domisili === 'PENDATANG').length;
  const tidakAktif = wargaList.filter(w => w.status_domisili === 'TIDAK_AKTIF').length;

  document.getElementById('statTotal').textContent = total;
  document.getElementById('statGender').textContent = `${lk} LK / ${pr} PR`;
  document.getElementById('statKK').textContent = kkAktifList.length;
  document.getElementById('statTetap').textContent = tetap;
  document.getElementById('statPendatang').textContent = pendatang;
  document.getElementById('statTidakAktif').textContent = tidakAktif;
  document.getElementById('statPindah').textContent = moveList.length;
  document.getElementById('statMeninggal').textContent = logList.length;
}

function toggleFilterKK(forceState = null) {
  onlyKK = forceState !== null ? forceState : !onlyKK;
  if (onlyKK && currentTab !== 'aktif') switchTab('aktif');

  const card = document.getElementById('cardStatKK');
  const banner = document.getElementById('bannerFilterKK');
  const judul = document.getElementById('judulDaftarWarga');

  if (onlyKK) {
    card.classList.add('ring-2', 'ring-blue-600', 'bg-blue-50/40');
    banner.classList.remove('hidden');
    judul.textContent = 'Daftar Kepala Keluarga Aktif (Klik untuk anggota KK)';
  } else {
    card.classList.remove('ring-2', 'ring-blue-600', 'bg-blue-50/40');
    banner.classList.add('hidden');
    judul.textContent = 'Daftar Nama Warga (Klik nama untuk detail)';
  }
  renderData();
}

function switchTab(tab) {
  currentTab = tab;
  document.getElementById('sectionAktif').classList.toggle('hidden', tab !== 'aktif');
  document.getElementById('sectionPindah').classList.toggle('hidden', tab !== 'pindah');
  document.getElementById('sectionLog').classList.toggle('hidden', tab !== 'log');

  const baseClass = 'flex-1 md:flex-none px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg whitespace-nowrap transition ';
  document.getElementById('tabAktif').className = baseClass + (tab === 'aktif' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-blue-700');
  document.getElementById('tabPindah').className = baseClass + (tab === 'pindah' ? 'bg-orange-600 text-white shadow-sm' : 'text-slate-600 hover:text-blue-700');
  document.getElementById('tabLog').className = baseClass + (tab === 'log' ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-600 hover:text-blue-700');

  renderData();
}

function getStatusBadge(status) {
  if (status === 'PENDATANG') return '<span class="px-2 py-0.5 text-[10px] font-bold rounded-md bg-indigo-100 text-indigo-800">Pendatang</span>';
  if (status === 'TIDAK_AKTIF') return '<span class="px-2 py-0.5 text-[10px] font-bold rounded-md bg-amber-100 text-amber-800">Tidak Aktif</span>';
  return '<span class="px-2 py-0.5 text-[10px] font-bold rounded-md bg-blue-100 text-blue-800">Warga Tetap</span>';
}

function renderData() {
  const q = document.getElementById('searchInput').value.toLowerCase();
  const filterSt = document.getElementById('filterStatus').value;

  if (currentTab === 'aktif') {
    const filtered = wargaList.filter(w => {
      const st = w.status_domisili || 'TETAP';
      const shdk = (w.shdk || 'Kepala Keluarga').toLowerCase();
      const matchKK = !onlyKK || (shdk === 'kepala keluarga' && st !== 'TIDAK_AKTIF');
      const matchStatus = filterSt === 'SEMUA' || st === filterSt;
      const matchQuery = (w.nama || '').toLowerCase().includes(q) || (w.nik || '').includes(q) || (w.kk || '').includes(q);
      return matchKK && matchStatus && matchQuery;
    });

    document.getElementById('countFilterKK').textContent = filtered.length;
    document.getElementById('labelJumlahTampil').textContent = onlyKK ? `${filtered.length} KK Aktif` : `${filtered.length} Warga`;

    const listBox = document.getElementById('listNamaWarga');
    if (filtered.length === 0) {
      listBox.innerHTML = `<div class="p-8 text-center text-sm text-slate-400">Tidak ada data warga yang sesuai filter.</div>`;
      return;
    }

    listBox.innerHTML = filtered.map((w, i) => {
      const jmlAnggota = wargaList.filter(m => m.kk === w.kk).length;
      const clickAction = onlyKK
        ? `openKKModal('${w.kk}', '${w.nama.replace(/'/g, "\\'")}')`
        : `openDetailModal(${w.id})`;

      return `
      <div onclick="${clickAction}"
        class="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-blue-50/60 active:bg-blue-100/60 cursor-pointer transition">
        <div class="flex items-center gap-3 min-w-0">
          <span class="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold flex items-center justify-center shrink-0 border border-blue-100">
            ${i + 1}
          </span>
          <div class="truncate">
            <div class="font-bold text-slate-900 text-sm truncate">${w.nama}</div>
            <div class="flex items-center gap-1.5 mt-0.5">
              <span class="text-[11px] font-medium text-slate-500">${w.shdk || 'Kepala Keluarga'}</span>
              ${onlyKK ? `<span class="px-1.5 py-0.5 text-[10px] font-bold rounded bg-blue-100 text-blue-800">KK: ${w.kk} (${jmlAnggota} Jiwa)</span>` : ''}
              ${w.status_domisili && w.status_domisili !== 'TETAP' ? getStatusBadge(w.status_domisili) : ''}
            </div>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span class="px-2 py-0.5 text-[11px] font-bold rounded-md ${w.jk === 'LK' ? 'bg-sky-100 text-sky-800' : 'bg-pink-100 text-pink-800'}">${w.jk}</span>
          <span class="text-blue-300 text-lg font-bold">&rsaquo;</span>
        </div>
      </div>
    `;
    }).join('');
  } else if (currentTab === 'pindah') {
    const filteredMove = moveList.filter(m => (m.nama || '').toLowerCase().includes(q) || (m.nik || '').includes(q));
    const boxMove = document.getElementById('listLogPindah');
    if (filteredMove.length === 0) {
      boxMove.innerHTML = `<div class="p-8 text-center text-sm text-slate-400">Belum ada catatan warga pindah domisili.</div>`;
      return;
    }
    boxMove.innerHTML = filteredMove.map(m => `
      <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div class="flex items-center gap-2">
            <span class="font-bold text-slate-900 text-sm">${m.nama}</span>
            <span class="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">${m.jk}</span>
          </div>
          <p class="text-xs text-slate-500 font-mono mt-0.5">NIK: ${m.nik} • KK: ${m.kk}</p>
          <p class="text-xs text-slate-600 mt-1">Tujuan / Alasan: ${m.alamat_tujuan || '-'}</p>
        </div>
        <span class="inline-block px-3 py-1 rounded-xl bg-orange-50 text-orange-700 text-xs font-bold self-start sm:self-center">Pindah: ${m.tgl_pindah}</span>
      </div>
    `).join('');
  } else {
    const filteredLog = logList.filter(l => (l.nama || '').toLowerCase().includes(q) || (l.nik || '').includes(q));
    const container = document.getElementById('listLogMeninggal');
    if (filteredLog.length === 0) {
      container.innerHTML = `<div class="p-8 text-center text-sm text-slate-400">Belum ada catatan warga meninggal dunia.</div>`;
      return;
    }
    container.innerHTML = filteredLog.map(l => `
      <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div class="flex items-center gap-2">
            <span class="font-bold text-slate-900 text-sm">${l.nama}</span>
            <span class="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">${l.jk}</span>
          </div>
          <p class="text-xs text-slate-500 font-mono mt-0.5">NIK: ${l.nik} • KK: ${l.kk}</p>
          <p class="text-xs text-slate-600 mt-1">Keterangan: ${l.keterangan || '-'}</p>
        </div>
        <span class="inline-block px-3 py-1 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold self-start sm:self-center">Wafat: ${l.tgl_meninggal}</span>
      </div>
    `).join('');
  }
}
function openKKModal(kkNumber, kepalaNama) {
  const members = wargaList.filter(w => w.kk === kkNumber);
  const orderMap = { 'kepala keluarga': 1, 'istri': 2, 'anak': 3, 'menantu': 4, 'cucu': 5, 'orang tua': 6, 'mertua': 7 };
  members.sort((a, b) => {
    const oa = orderMap[(a.shdk || 'Kepala Keluarga').toLowerCase()] || 99;
    const ob = orderMap[(b.shdk || 'Kepala Keluarga').toLowerCase()] || 99;
    return oa - ob;
  });

  document.getElementById('kk_modal_kepala').textContent = kepalaNama;
  document.getElementById('kk_modal_nomor').textContent = kkNumber || '-';
  document.getElementById('kk_modal_count').textContent = `${members.length} Anggota`;

  document.getElementById('kk_modal_members').innerHTML = members.map((m, idx) => `
    <div onclick="closeKKModal(); openDetailModal(${m.id});"
      class="p-3.5 bg-white hover:bg-blue-50/60 cursor-pointer flex items-center justify-between gap-2 transition">
      <div class="min-w-0">
        <div class="flex items-center gap-1.5">
          <span class="text-xs font-bold text-blue-600">${idx + 1}.</span>
          <span class="font-bold text-slate-900 text-sm truncate">${m.nama}</span>
        </div>
        <div class="mt-0.5 flex flex-wrap items-center gap-1.5 pl-4">
          <span class="text-[11px] font-semibold text-blue-700">${m.shdk || 'Kepala Keluarga'}</span>
          <span class="text-[11px] text-slate-400 font-mono">• NIK: ${m.nik}</span>
          ${m.status_domisili && m.status_domisili !== 'TETAP' ? getStatusBadge(m.status_domisili) : ''}
        </div>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <span class="px-2 py-0.5 text-[10px] font-bold rounded ${m.jk === 'LK' ? 'bg-sky-100 text-sky-800' : 'bg-pink-100 text-pink-800'}">${m.jk}</span>
        <span class="text-blue-300 font-bold">&rsaquo;</span>
      </div>
    </div>
  `).join('');

  document.getElementById('kkModal').classList.remove('hidden');
}

function closeKKModal() {
  document.getElementById('kkModal').classList.add('hidden');
}

function openDetailModal(id) {
  const w = wargaList.find(item => item.id === id);
  if (!w) return;

  document.getElementById('det_nama').textContent = w.nama;
  document.getElementById('det_nik').textContent = w.nik || '-';
  document.getElementById('det_kk').textContent = w.kk || '-';
  document.getElementById('det_shdk').textContent = w.shdk || 'Kepala Keluarga';
  document.getElementById('det_jk').textContent = w.jk === 'LK' ? 'Laki-laki (LK)' : 'Perempuan (PR)';
  document.getElementById('det_ttl').textContent = `${w.tmpt_lahir || '-'}, ${w.tgl_lahir || '-'}`;
  document.getElementById('det_agm').textContent = w.agm || '-';
  document.getElementById('det_prkwnn').textContent = w.prkwnn || '-';
  document.getElementById('det_pnddkn').textContent = w.pnddkn || '-';
  document.getElementById('det_alamat').textContent = `${w.dusun || 'DSN. KEBONBAWANG'} RT ${w.rt || '004'} / RW ${w.rw || '006'}`;

  document.getElementById('det_badges').innerHTML = `
    ${getStatusBadge(w.status_domisili)}
    <span class="px-2 py-0.5 text-[11px] font-bold rounded-md bg-slate-100 text-slate-700">${w.shdk || 'Kepala Keluarga'}</span>
  `;

  const boxKet = document.getElementById('det_box_ket');
  if (w.ket_domisili) {
    boxKet.classList.remove('hidden');
    document.getElementById('det_ket').textContent = w.ket_domisili;
  } else {
    boxKet.classList.add('hidden');
  }

  document.getElementById('btnDetEdit').onclick = () => { closeDetailModal(); openFormModal(w.id); };
  document.getElementById('btnDetMove').onclick = () => { closeDetailModal(); openMoveModal(w.id); };
  document.getElementById('btnDetDeath').onclick = () => { closeDetailModal(); openDeathModal(w.id); };
  document.getElementById('btnDetDelete').onclick = () => { closeDetailModal(); deleteWarga(w.id, w.nama); };

  document.getElementById('detailModal').classList.remove('hidden');
}

function closeDetailModal() {
  document.getElementById('detailModal').classList.add('hidden');
}

function toggleKetDomisili() {
  const st = document.getElementById('f_status_domisili').value;
  const box = document.getElementById('boxKetDomisili');
  const label = document.getElementById('labelKetDomisili');
  if (st === 'TETAP') {
    box.classList.add('hidden');
  } else {
    box.classList.remove('hidden');
    label.textContent = st === 'PENDATANG'
      ? 'Alamat Asal Sesuai KTP (Pendatang) *'
      : 'Domisili / Tempat Tinggal Saat Ini (Tidak Aktif) *';
  }
}

function openFormModal(id = null) {
  document.getElementById('wargaForm').reset();
  document.getElementById('wargaId').value = id || '';
  document.getElementById('modalTitle').textContent = id ? 'Edit Data Warga' : 'Tambah Data Warga Baru';
  document.getElementById('f_status_domisili').value = 'TETAP';
  document.getElementById('f_ket_domisili').value = '';
  document.getElementById('f_shdk').value = 'Kepala Keluarga';

  if (id) {
    const w = wargaList.find(item => item.id === id);
    if (w) {
      document.getElementById('f_status_domisili').value = w.status_domisili || 'TETAP';
      document.getElementById('f_ket_domisili').value = w.ket_domisili || '';
      document.getElementById('f_shdk').value = w.shdk || 'Kepala Keluarga';
      document.getElementById('f_kk').value = w.kk || '';
      document.getElementById('f_nik').value = w.nik || '';
      document.getElementById('f_nama').value = w.nama || '';
      document.getElementById('f_dusun').value = w.dusun || 'DSN. KEBONBAWANG';
      document.getElementById('f_rt').value = w.rt || '004';
      document.getElementById('f_rw').value = w.rw || '006';
      document.getElementById('f_tmpt').value = w.tmpt_lahir || '';
      document.getElementById('f_tgl').value = w.tgl_lahir || '';
      document.getElementById('f_jk').value = w.jk || 'LK';
      document.getElementById('f_prkwnn').value = w.prkwnn || 'BELUM KAWIN';
      document.getElementById('f_pnddkn').value = w.pnddkn || '';
      document.getElementById('f_agm').value = w.agm || 'Islam';
    }
  }
  toggleKetDomisili();
  document.getElementById('formModal').classList.remove('hidden');
}

function closeFormModal() {
  document.getElementById('formModal').classList.add('hidden');
}

async function saveWarga(e) {
  e.preventDefault();
  const id = document.getElementById('wargaId').value;
  const st = document.getElementById('f_status_domisili').value;
  const payload = {
    status_domisili: st,
    ket_domisili: st === 'TETAP' ? '' : document.getElementById('f_ket_domisili').value.trim(),
    shdk: document.getElementById('f_shdk').value,
    kk: document.getElementById('f_kk').value.trim(),
    nik: document.getElementById('f_nik').value.trim(),
    nama: document.getElementById('f_nama').value.trim().toUpperCase(),
    dusun: document.getElementById('f_dusun').value.trim().toUpperCase(),
    rt: document.getElementById('f_rt').value.trim(),
    rw: document.getElementById('f_rw').value.trim(),
    tmpt_lahir: document.getElementById('f_tmpt').value.trim().toUpperCase(),
    tgl_lahir: document.getElementById('f_tgl').value.trim(),
    jk: document.getElementById('f_jk').value,
    prkwnn: document.getElementById('f_prkwnn').value,
    pnddkn: document.getElementById('f_pnddkn').value.trim(),
    agm: document.getElementById('f_agm').value
  };

  if (id) payload.id = Number(id);
  const { error } = await db.from('warga').upsert([payload]);

  if (error) {
    alert('Gagal menyimpan: ' + error.message);
    return;
  }
  closeFormModal();
  fetchAllData();
}

async function deleteWarga(id, nama) {
  if (!confirm(`Hapus permanen data "${nama}"? (Gunakan tombol "Pindah" atau "Wafat" agar tercatat di arsip log)`)) return;
  const { error } = await db.from('warga').delete().eq('id', id);
  if (error) return alert('Gagal menghapus: ' + error.message);
  fetchAllData();
}

function openMoveModal(id) {
  const w = wargaList.find(item => item.id === id);
  if (!w) return;
  document.getElementById('moveWargaId').value = w.id;
  document.getElementById('moveWargaName').textContent = w.nama;
  document.getElementById('moveDate').valueAsDate = new Date();
  document.getElementById('moveDest').value = '';
  document.getElementById('moveModal').classList.remove('hidden');
}

function closeMoveModal() {
  document.getElementById('moveModal').classList.add('hidden');
}

async function confirmMove(e) {
  e.preventDefault();
  const id = Number(document.getElementById('moveWargaId').value);
  const w = wargaList.find(item => item.id === id);
  if (!w) return;

  const movePayload = {
    kk: w.kk, nik: w.nik, nama: w.nama, dusun: w.dusun, rt: w.rt, rw: w.rw,
    tmpt_lahir: w.tmpt_lahir, tgl_lahir: w.tgl_lahir, jk: w.jk, agm: w.agm,
    tgl_pindah: document.getElementById('moveDate').value,
    alamat_tujuan: document.getElementById('moveDest').value.trim()
  };

  const { error: errInsert } = await db.from('log_pindah').insert([movePayload]);
  if (errInsert) return alert('Gagal mencatat log pindah: ' + errInsert.message);

  const { error: errDelete } = await db.from('warga').delete().eq('id', id);
  if (errDelete) return alert('Log tersimpan, namun gagal menghapus dari daftar aktif: ' + errDelete.message);

  closeMoveModal();
  fetchAllData();
}

function openDeathModal(id) {
  const w = wargaList.find(item => item.id === id);
  if (!w) return;
  document.getElementById('deathWargaId').value = w.id;
  document.getElementById('deathWargaName').textContent = w.nama;
  document.getElementById('deathDate').valueAsDate = new Date();
  document.getElementById('deathNote').value = '';
  document.getElementById('deathModal').classList.remove('hidden');
}

function closeDeathModal() {
  document.getElementById('deathModal').classList.add('hidden');
}

async function confirmDeath(e) {
  e.preventDefault();
  const id = Number(document.getElementById('deathWargaId').value);
  const w = wargaList.find(item => item.id === id);
  if (!w) return;

  const logPayload = {
    kk: w.kk, nik: w.nik, nama: w.nama, dusun: w.dusun, rt: w.rt, rw: w.rw,
    tmpt_lahir: w.tmpt_lahir, tgl_lahir: w.tgl_lahir, jk: w.jk, agm: w.agm,
    tgl_meninggal: document.getElementById('deathDate').value,
    keterangan: document.getElementById('deathNote').value.trim()
  };

  const { error: errInsert } = await db.from('log_kematian').insert([logPayload]);
  if (errInsert) return alert('Gagal mencatat log: ' + errInsert.message);

  const { error: errDelete } = await db.from('warga').delete().eq('id', id);
  if (errDelete) return alert('Log tersimpan, namun gagal menghapus dari daftar aktif: ' + errDelete.message);

  closeDeathModal();
  fetchAllData();
}

function exportCSV() {
  const headers = ['No','StatusDomisili','KeteranganDomisili','StatusKeluarga','KK','NIK','Nama','Dusun','RT','RW','TmptLahir','TglLahir','JK','Prkwnn','Pnddkn','Agm'];
  const rows = wargaList.map((w, i) => [
    i + 1, w.status_domisili || 'TETAP', `"${w.ket_domisili || ''}"`, `"${w.shdk || 'Kepala Keluarga'}"`, w.kk, w.nik, `"${w.nama}"`, `"${w.dusun}"`, w.rt, w.rw, `"${w.tmpt_lahir}"`, w.tgl_lahir, w.jk, `"${w.prkwnn}"`, `"${w.pnddkn}"`, w.agm
  ].join(','));
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'Data_Warga_RT4_RW6_Lengkap.csv';
  link.click();
}
