// Titik masuk aplikasi: pilih penyimpanan, atur rute, gambar ulang saat data berubah.

import { createStore } from './store.js';
import { S, derive } from './state.js';
import { $, $$, inClaude, toast } from './ui.js';
import { initTree, renderTree } from './tree.js';
import { initPanel, openPanel, closePanel, refreshPanel, flushPanel, panelOpenId } from './panel.js';
import { initViews, renderPanggilan, renderKiriman, renderReuni, renderCetak, renderData, reuniState, setReuniState } from './views.js';
import { renderIsi, isiState, setIsiState } from './isi.js';

const VIEWS = ['pohon', 'panggilan', 'kiriman', 'reuni', 'cetak', 'data', 'isi'];
let raf = 0;
let lateDb = null;

function routeOf(hash) {
  const h = String(hash || '').replace(/^#/, '');
  if (/^isi(-|$)/.test(h)) return 'isi';
  if (/^k-/.test(h)) return 'reuni';
  return VIEWS.includes(h) ? h : 'pohon';
}

function renderView() {
  switch (S.view) {
    case 'pohon': renderTree(); break;
    case 'panggilan': renderPanggilan(); break;
    case 'kiriman': renderKiriman(); break;
    case 'reuni': renderReuni(''); break;
    case 'cetak': renderCetak(); break;
    case 'data': renderData(); break;
    default: break;
  }
}

const PRIVATE_VIEWS = ['panggilan', 'kiriman', 'cetak', 'data'];

function renderHeader() {
  const m = S.data.meta;
  const locked = !!S.store?.locked;
  $('#trahTitle').textContent = m.trahName || (locked && S.store.state.gate?.trahName) || 'Pohon keluarga';
  document.body.classList.toggle('locked', locked);
  if (locked && PRIVATE_VIEWS.includes(S.view)) { location.hash = '#pohon'; }
  const n = Object.values(S.data.inbox).filter(i => i.status === 'baru').length;
  const b = $('#inboxBadge');
  b.hidden = !n;
  b.textContent = n;
}

function renderAll() {
  renderHeader();
  if (S.view !== 'isi') renderView();
  refreshPanel();
}

function schedule() {
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; renderAll(); });
}

function showView(v, hash = location.hash) {
  if (S.store?.locked && PRIVATE_VIEWS.includes(v)) { location.hash = '#pohon'; return; }
  if (S.view !== v) { flushPanel(); if (panelOpenId()) closePanel(); }
  S.view = v;
  for (const id of VIEWS) $('#v-' + id).hidden = id !== v;
  $$('#nav a').forEach(a => {
    if (a.dataset.v === v) { a.setAttribute('aria-current', 'page'); a.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    else a.removeAttribute('aria-current');
  });
  document.body.classList.toggle('public', v === 'isi');
  if (v === 'isi') { $('#panel').hidden = true; renderIsi(hash); }
  else if (v === 'reuni') renderReuni(hash);
  else renderView();
  if (v !== 'pohon') window.scrollTo(0, 0);
}

function statusText(st) {
  if (st.mode === 'loading' || !st.loaded) return st.slow ? 'Menunggu sambungan…' : 'Memuat…';
  if (S.store?.locked) return 'Akses terbatas';
  if (st.readOnly) return 'Hanya baca';
  if (st.mode === 'memory') return 'Belum tersimpan';
  if (st.mode === 'local') return 'Di browser ini';
  return st.inflight ? 'Menyimpan…' : 'Tersimpan';
}

function onStatus(st) {
  const el = $('#saveState');
  el.textContent = statusText(st);
  el.classList.toggle('err', !!st.error || st.mode === 'memory');
  const nt = $('#notice');
  let msg = st.error;
  if (!msg && st.slow) msg = 'Data tersimpan belum terjangkau. Aplikasi terus mencoba; perubahan baru bisa dibuat setelah data termuat.';
  if (!msg && st.mode === 'memory') msg = 'Browser ini menolak penyimpanan. Data akan hilang saat halaman ditutup, jadi unduh cadangan dari menu Data.';
  if (lateDb && st.mode !== 'db') {
    nt.hidden = false;
    nt.innerHTML = 'Penyimpanan artifact sudah tersambung. Data di sana bisa dibuka dari perangkat lain. <button class="btn sm" type="button" id="useDb">Pakai penyimpanan artifact</button>';
    $('#useDb').onclick = () => { const d = lateDb; lateDb = null; S.store.startDb(d); };
    return;
  }
  nt.hidden = !msg;
  if (msg) {
    nt.textContent = msg;
    if (st.error) {
      const b = document.createElement('button');
      b.className = 'btn sm'; b.type = 'button'; b.textContent = 'Tutup';
      b.onclick = () => S.store.clearError();
      nt.append(' ', b);
    }
  }
  schedule();
}

async function chooseBackend() {
  if (!inClaude()) { S.store.startLocal(); return; }
  const dbp = Promise.resolve().then(() => window.claude.use('db')).catch(() => null);
  const timeout = new Promise(r => setTimeout(() => r('timeout'), 6000));
  const db = await Promise.race([dbp, timeout]);
  if (db && db !== 'timeout') { S.store.startDb(db); return; }
  S.store.startLocal();
  if (db === 'timeout') {
    dbp.then(d => {
      if (!d) return;
      if (!Object.keys(S.data.people).length) S.store.startDb(d);
      else { lateDb = d; onStatus(S.store.state); }
    });
  }
}

function start(hot) {
  const ui = hot?.ui || {};
  if (ui.tree) S.tree = { ...ui.tree, fitted: true };
  if (ui.sel) S.sel = ui.sel;
  if (ui.other) S.other = ui.other;
  S.listMode = !!ui.listMode;
  setIsiState(ui.isi);
  setReuniState(ui.reuni);
  if (ui.paste) $('#pasteBox').value = ui.paste;
  window.claude?.hot?.snapshot?.(() => ({ ui: {
    tree: { x: S.tree.x, y: S.tree.y, k: S.tree.k }, sel: S.sel, other: S.other, listMode: S.listMode,
    isi: isiState(), reuni: reuniState(), paste: $('#pasteBox').value.slice(0, 20000),
  } }));

  S.store = createStore({
    onChange: () => { derive(); schedule(); },
    onStatus,
  });
  const hooks = {
    openPanel: (id, opts) => openPanel(id, opts),
    changed: () => { derive(); schedule(); },
    saveHot: () => {},
  };
  initTree(hooks);
  initPanel(hooks);
  initViews(hooks);
  addEventListener('hashchange', () => showView(routeOf(location.hash)));
  showView(routeOf(location.hash));
  chooseBackend().then(() => {
    // buka kembali orang yang tadi sedang dilihat (setelah versi baru dimuat)
    const reopen = () => { if (ui.sel && S.data.people[ui.sel] && S.view === 'pohon') openPanel(ui.sel, { noFocus: true }); };
    if (S.store.loaded) setTimeout(reopen, 50); else setTimeout(reopen, 1500);
  }).catch(e => toast('Gagal memuat penyimpanan: ' + (e?.message || e), { err: true }));
}

const hot = window.claude?.hot;
if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
