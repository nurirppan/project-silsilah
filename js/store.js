// Penyimpanan. Dua mode:
// - "db": database artifact Claude (pribadi: hanya pemilik dan Editor yang bisa membaca/menulis)
// - "local": localStorage browser ini (dipakai saat aplikasi dibuka di luar Claude atau tanpa login)
// Kalau localStorage pun ditolak, mode "memory": data hilang saat halaman ditutup.
// Mode "demo" (alamat berisi ?demo): data contoh di memori saja, tidak menyentuh data tersimpan.
// Satu dokumen per orang, per hubungan, per pernikahan, per kiriman; pengaturan di meta/main.

import { emptyData } from './model.js';

const LS_KEY = 'silsilah.data.v1';
export const COLS = ['people', 'links', 'unions', 'inbox'];
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function lsGet(key) { try { return localStorage.getItem(key); } catch { return null; } }
export function lsSet(key, v) { try { localStorage.setItem(key, v); return true; } catch { return false; } }
export function lsDel(key) { try { localStorage.removeItem(key); } catch { /* abaikan */ } }

function normalize(raw) {
  const d = emptyData();
  if (!raw || typeof raw !== 'object') return d;
  Object.assign(d.meta, raw.meta || {});
  for (const c of COLS) for (const [id, v] of Object.entries(raw[c] || {})) if (v && typeof v === 'object') d[c][id] = { ...v, id };
  return d;
}

export function localSnapshot() {
  const raw = lsGet(LS_KEY);
  if (!raw) return null;
  try { return normalize(JSON.parse(raw)); } catch { return null; }
}

export function createStore({ onChange, onStatus }) {
  const st = {
    data: emptyData(), mode: 'loading', loaded: false, slow: false, readOnly: false,
    error: '', inflight: 0, db: null,
    // gate/main: penanda kecil yang boleh dibaca semua pengunjung (hanya nama trah), supaya orang
    // berakses lihat tahu silsilahnya ada tapi pribadi. metaExists: meta/main terbaca (pemilik/Editor).
    gate: null, metaExists: false,
  };
  let queued = false;
  const notify = () => { if (queued) return; queued = true; queueMicrotask(() => { queued = false; onChange?.(); }); };
  const status = () => onStatus?.(st);

  // ---------- local ----------
  let localTimer = null;
  const saveLocalNow = () => {
    clearTimeout(localTimer); localTimer = null;
    if (st.mode !== 'local') return;
    if (!lsSet(LS_KEY, JSON.stringify(st.data))) { st.mode = 'memory'; st.error = 'Browser menolak penyimpanan. Unduh cadangan sebelum menutup halaman.'; }
    status();
  };
  const saveLocal = () => { clearTimeout(localTimer); localTimer = setTimeout(saveLocalNow, 250); };
  addEventListener('pagehide', saveLocalNow);
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveLocalNow(); });

  function startLocal() {
    const snap = localSnapshot();
    if (snap) st.data = snap;
    st.mode = lsSet('silsilah.probe', '1') ? 'local' : 'memory';
    st.loaded = true;
    status(); notify();
  }

  function startDemo(data) {
    st.data = normalize(data);
    st.mode = 'demo';
    st.loaded = true;
    status(); notify();
  }

  // ---------- db ----------
  const pending = new Map(); // path -> body | null, perubahan lokal yang belum dikonfirmasi
  const queues = new Map();
  let active = 0;
  const waiters = [];
  const slot = async () => { while (active >= 4) await new Promise(r => waiters.push(r)); active++; };
  const release = () => { active--; waiters.shift()?.(); };

  function overlay(col, map) {
    for (const [path, body] of pending) {
      const [c, id] = path.split('/');
      if (c !== col) continue;
      if (body === null) delete map[id]; else map[id] = { ...body, id };
    }
    return map;
  }

  function fail(code) {
    if (code === 'invalid_argument' || code === 'not_granted') {
      st.readOnly = true;
      st.error = 'Perubahan tidak bisa disimpan: akunmu tidak punya izin mengubah data di halaman ini. Minta pemilik menjadikanmu Editor.';
    } else if (code === 'quota_exceeded') {
      st.error = 'Penyimpanan penuh. Hapus data yang tidak perlu atau unduh cadangan.';
    } else if (code === 'revoked' || code === 'capability_disabled' || code === 'capability_removed') {
      st.readOnly = true;
      st.error = 'Sambungan ke penyimpanan akun terputus. Unduh cadangan supaya perubahan tidak hilang.';
    } else {
      st.error = 'Sebagian perubahan gagal tersimpan. Coba lagi sebentar lagi.';
    }
    status();
  }

  async function refetch(col) {
    try {
      if (col === 'meta') {
        const s = await st.db.doc('meta/main').get();
        st.data.meta = { ...emptyData().meta, ...(s.exists ? s.data() : {}) };
      } else {
        const qs = await st.db.collection(col).get();
        const map = {};
        for (const d of qs.docs) if (d.exists) map[d.id] = { ...d.data(), id: d.id };
        st.data[col] = overlay(col, map);
      }
      notify();
    } catch { /* biarkan */ }
  }

  async function pump(path, q) {
    q.busy = true; st.inflight++; status();
    while (q.has) {
      const body = q.next; q.has = false;
      await slot();
      let tries = 0;
      try {
        for (;;) {
          try {
            if (body === null) await st.db.doc(path).delete();
            else await st.db.doc(path).set(body);
            break;
          } catch (e) {
            const code = e?.code || 'unavailable';
            if ((code === 'unavailable' || code === 'resource_exhausted') && tries < 3) { tries++; await sleep(500 * tries + Math.random() * 500); continue; }
            pending.delete(path); q.has = false;
            fail(code);
            refetch(path.startsWith('meta/') ? 'meta' : path.split('/')[0]);
            break;
          }
        }
      } finally { release(); }
    }
    if (!q.has) pending.delete(path);
    q.busy = false; st.inflight--; status();
  }

  function syncGate(meta, hasPeople) {
    if (st.mode !== 'db') return;
    if (!hasPeople) { if (st.gate) { st.gate = null; dbWrite('gate/main', null); } return; }
    const want = { trahName: String(meta?.trahName || '') };
    if (st.gate && st.gate.trahName === want.trahName) return;
    st.gate = want;
    dbWrite('gate/main', want);
  }
  const hasPeople = () => Object.keys(st.data.people).length > 0;

  function dbWrite(path, body) {
    pending.set(path, body);
    let q = queues.get(path);
    if (!q) { q = { busy: false, has: false, next: null }; queues.set(path, q); }
    q.next = body; q.has = true;
    if (!q.busy) pump(path, q);
  }

  function startDb(db) {
    st.db = db; st.mode = 'db'; st.loaded = false; st.data = emptyData();
    status();
    const answered = new Set();
    const timer = setTimeout(() => { if (!st.loaded) { st.slow = true; status(); } }, 10000);
    const done = key => {
      answered.add(key);
      if (!st.loaded && answered.size === COLS.length + 2) { st.loaded = true; st.slow = false; clearTimeout(timer); status(); }
    };
    const onErr = key => e => {
      const code = e?.code || 'unavailable';
      if (code === 'revoked' || code === 'not_granted' || code === 'capability_disabled' || code === 'capability_removed') fail(code);
      else if (code !== 'unavailable') fail(code);
      done(key);
      if (!st.loaded) { clearTimeout(timer); }
      notify();
    };
    for (const col of COLS) {
      db.collection(col).onSnapshot(qs => {
        const map = {};
        for (const d of qs.docs) if (d.exists) map[d.id] = { ...d.data(), id: d.id };
        st.data[col] = overlay(col, map);
        if (!qs.metadata.fromCache) done(col);
        notify();
      }, onErr(col));
    }
    db.doc('meta/main').onSnapshot(snap => {
      const m = snap.exists ? { ...snap.data() } : {};
      if (pending.has('meta/main')) Object.assign(m, pending.get('meta/main'));
      st.data.meta = { ...emptyData().meta, ...m };
      st.metaExists = snap.exists || pending.has('meta/main');
      if (!snap.metadata.fromCache) done('meta');
      notify();
    }, onErr('meta'));
    db.doc('gate/main').onSnapshot(snap => {
      if (pending.has('gate/main')) st.gate = pending.get('gate/main');
      else st.gate = snap.exists ? { trahName: String(snap.data()?.trahName || '') } : null;
      if (!snap.metadata.fromCache) done('gate');
      status(); notify();
    }, onErr('gate'));
  }

  // ---------- API ----------
  const api = {
    get data() { return st.data; },
    get mode() { return st.mode; },
    get loaded() { return st.loaded; },
    get readOnly() { return st.readOnly; },
    get state() { return st; },
    // Ada silsilah di sini, tapi akun ini tidak bisa membacanya (akses lihat saja).
    get locked() { return st.mode === 'db' && st.loaded && !!st.gate && !st.metaExists && !hasPeople(); },
    canEdit() { return st.loaded && !st.readOnly && st.mode !== 'loading' && !api.locked; },
    startLocal,
    startDb,
    startDemo,
    get demo() { return st.mode === 'demo'; },
    clearError() { st.error = ''; status(); },

    put(col, obj) {
      if (!api.canEdit()) return false;
      const body = JSON.parse(JSON.stringify(obj));
      if (JSON.stringify(st.data[col][body.id]) === JSON.stringify(body)) return true; // tidak berubah, tidak perlu menulis
      st.data[col][body.id] = body;
      if (st.mode === 'db') {
        const { id, ...rest } = body;
        dbWrite(`${col}/${id}`, { ...rest });
        if (col === 'people' && !st.gate && st.metaExists) syncGate(st.data.meta, true);
      } else saveLocal();
      notify();
      return true;
    },
    del(col, id) {
      if (!api.canEdit() || !st.data[col][id]) return false;
      delete st.data[col][id];
      if (st.mode === 'db') dbWrite(`${col}/${id}`, null); else saveLocal();
      notify();
      return true;
    },
    setMeta(patch) {
      if (!api.canEdit()) return false;
      const next = { ...st.data.meta, ...patch };
      if (JSON.stringify(next) === JSON.stringify(st.data.meta)) return true;
      st.data.meta = next;
      if (st.mode === 'db') {
        st.metaExists = true;
        dbWrite('meta/main', JSON.parse(JSON.stringify(next)));
        syncGate(next, hasPeople());
      } else saveLocal();
      notify();
      return true;
    },
    // Ganti seluruh data (pulihkan cadangan, impor, data contoh, hapus semua).
    async replaceAll(next, onProgress) {
      if (!api.canEdit()) return false;
      const nd = normalize(next);
      if (st.mode !== 'db') { st.data = nd; saveLocalNow(); notify(); return true; }
      const ops = [];
      for (const c of COLS) {
        for (const id of Object.keys(st.data[c])) if (!nd[c][id]) ops.push([`${c}/${id}`, null]);
        for (const [id, v] of Object.entries(nd[c])) { const { id: _x, ...rest } = v; void _x; ops.push([`${c}/${id}`, rest]); }
      }
      ops.push(['meta/main', nd.meta]);
      st.data = nd; st.metaExists = true; notify();
      syncGate(nd.meta, Object.keys(nd.people).length > 0);
      let n = 0;
      const total = ops.length;
      await Promise.all(ops.map(async ([path, body]) => {
        dbWrite(path, body);
        // tunggu sampai antrean dokumen ini kosong supaya progres akurat
        for (;;) { const q = queues.get(path); if (!q || !q.busy) break; await sleep(60); }
        onProgress?.(++n, total);
      }));
      return true;
    },
  };
  return api;
}
