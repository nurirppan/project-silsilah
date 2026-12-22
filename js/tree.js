// Tampilan pohon: kartu per orang, garis keturunan, geser/zoom, cari, mode daftar, layar awal.

import { esc } from './util.js';
import { displayName, lifeYears, isDead, trahChildren, displaySpouses } from './model.js';
import { demoData } from './demo.js';
import { layoutTree, branchColor, SIZES } from './layout.js';
import { relateAll } from './kinship.js';
import { cmpNum } from './exports.js';
import { S, canEdit, saveCollapsed, addPerson, label } from './state.js';
import { $, $$, attachPicker, toast, inClaude } from './ui.js';
import { lsSet } from './store.js';
import { uid } from './util.js';

let lay = null;
let hooks = {};
const vp = () => $('#viewport');
const stage = () => $('#stage');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function apply() {
  const t = S.tree;
  stage().style.transform = `translate(${t.x}px,${t.y}px) scale(${t.k})`;
}

function zoomAt(px, py, factor) {
  const t = S.tree;
  const k2 = clamp(t.k * factor, 0.2, 2.5);
  t.x = px - (px - t.x) * (k2 / t.k);
  t.y = py - (py - t.y) * (k2 / t.k);
  t.k = k2;
  apply();
}

export function fit({ all = false } = {}) {
  if (!lay || !lay.width) return;
  const r = vp().getBoundingClientRect();
  if (!r.width) return;
  const k = clamp(Math.min((r.width - 40) / lay.width, (r.height - 40) / lay.height), 0.15, 1);
  const t = S.tree;
  if (k >= 0.45 || all) {
    t.k = k;
    t.x = (r.width - lay.width * k) / 2;
    t.y = Math.max(20, (r.height - lay.height * k) / 2);
  } else {
    // pohon besar: mulai dari cikal bakal di tengah atas
    t.k = 0.8;
    const root = lay.nodes.find(n => n.kind === 'member' && n.info?.num === '1');
    t.x = r.width / 2 - ((root?.x || 0) + SIZES.CW / 2) * t.k;
    t.y = 24;
  }
  t.fitted = true;
  apply();
}

export function focusPerson(id, { flash = true } = {}) {
  if (!lay) return;
  const n = lay.nodes.find(x => x.id === id && x.kind === 'member') || lay.nodes.find(x => x.id === id);
  if (!n) { toast('Orang ini belum tersambung ke pohon. Buka dari mode Daftar.'); return; }
  const r = vp().getBoundingClientRect();
  const t = S.tree;
  t.k = Math.max(t.k, 0.75);
  const panelW = !$('#panel').hidden && r.width > 900 ? 420 : 0;
  t.x = (r.width - panelW) / 2 - (n.x + SIZES.CW / 2) * t.k;
  t.y = r.height / 3 - (n.y + SIZES.CH / 2) * t.k;
  apply();
  if (flash) {
    const el = $(`.card[data-id="${CSS.escape(id)}"]`, stage());
    if (el) { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
  }
}

function relTerms() {
  if (!S.ego || !S.data.people[S.ego]) return new Map();
  const all = relateAll(S.g, S.ego);
  const jw = S.data.meta.culture !== 'id';
  const out = new Map();
  for (const [id, r] of all) out.set(id, jw ? r.jw.term : r.ind.term);
  out.set(S.ego, 'Saya');
  return out;
}

function cardHtml(n, terms) {
  const p = S.data.people[n.id];
  if (!p) return '';
  const member = n.kind === 'member';
  const info = member ? n.info : S.num.get(n.of);
  const col = branchColor(info?.branch || 0);
  const yrs = lifeYears(p);
  const sub = member ? `<b>${esc(n.info.num)}</b>${yrs ? ' · ' + esc(yrs) : ''}` : `${n.status === 'cerai' ? 'mantan pasangan' : 'pasangan'}${yrs ? ' · ' + esc(yrs) : ''}`;
  const rel = terms.get(n.id);
  const cls = ['card', member ? 'm' : 's', isDead(p) ? 'dead' : '', S.sel === n.id ? 'sel' : '', S.ego === n.id ? 'ego' : ''].filter(Boolean).join(' ');
  return `<button type="button" class="${cls}" data-id="${esc(n.id)}" style="left:${n.x}px;top:${n.y}px;--c:${col}" aria-label="${esc(displayName(p))}">
<span class="nm">${esc(p.name || '(tanpa nama)')}</span><span class="sub">${sub}</span>${rel ? `<span class="rel">${esc(rel)}</span>` : ''}</button>`;
}

function unconnected() {
  const shown = new Set();
  if (lay) for (const n of lay.nodes) shown.add(n.id);
  for (const id of S.num.keys()) shown.add(id);
  return Object.keys(S.data.people).filter(id => !shown.has(id));
}

function guessRoot() {
  let best = null, bestN = -1;
  for (const id of Object.keys(S.data.people)) {
    if (S.g.parentsOf(id).length) continue;
    let n = 0;
    const st = [id], seen = new Set();
    while (st.length) { const x = st.pop(); for (const c of trahChildren(S.g, x)) if (!seen.has(c)) { seen.add(c); n++; st.push(c); } }
    if (n > bestN) { best = id; bestN = n; }
  }
  return best;
}

function renderLocked(el) {
  const name = S.store.state.gate?.trahName || 'keluarga ini';
  el.innerHTML = `<h1>Silsilah ${esc(name)} bersifat pribadi</h1>
<p class="lead">Isi pohon ini hanya bisa dibuka pengelola silsilah dan Editor, karena memuat data pribadi keluarga. Kalau kamu bagian dari keluarga ini, minta pengelolanya menambahkanmu sebagai Editor lewat tombol Share.</p>
<div class="box"><h2>Yang tetap bisa kamu lakukan</h2>
<p>Kirim data keluargamu sendiri (pasangan dan anak) ke pengelola lewat WhatsApp, atau cari tahu sebutan kekerabatan dari nomor trah di name tag.</p>
<div class="row"><a class="btn pri" href="#isi">Isi data keluargaku</a><a class="btn" href="#reuni">Mode reuni</a></div></div>`;
}

function renderEmpty() {
  const el = $('#treeEmpty');
  const loading = !S.store?.loaded;
  const ro = S.store?.readOnly;
  if (S.store?.locked) { renderLocked(el); return; }
  if (loading) {
    el.innerHTML = `<h1>Memuat silsilah…</h1><p class="lead">${S.store?.state?.slow ? 'Data tersimpan belum terjangkau. Aplikasi terus mencoba menyambung.' : 'Sebentar, data yang tersimpan sedang dibuka.'}</p>`;
    return;
  }
  const web = !inClaude();
  el.innerHTML = `<h1>Mulai silsilah keluargamu</h1>
<p class="lead">Mulai dari cikal bakal trah, yaitu leluhur tertua yang mau dijadikan pangkal. Setelah itu tambahkan anak-anaknya satu per satu, atau minta kerabat mengisi sendiri lewat WhatsApp.</p>
${loading ? '<p class="callout">Memuat data yang tersimpan…</p>' : ''}
${ro ? '<p class="callout warn">Kamu hanya bisa melihat halaman ini. Data keluarga di sini hanya bisa dibaca dan diubah pemilik serta Editor.</p>' : ''}
<form id="startForm" class="box">
  <label for="startName">Nama cikal bakal</label>
  <input type="text" id="startName" placeholder="Contoh: Karto Sudiro" autocomplete="off" required>
  <div class="row" style="margin-top:10px">
    <div class="seg" id="startG" role="group" aria-label="Jenis kelamin"><button type="button" data-g="L" aria-pressed="true">Laki-laki</button><button type="button" data-g="P" aria-pressed="false">Perempuan</button></div>
    <button class="btn pri" type="submit" ${loading || ro ? 'disabled' : ''}>Mulai pohon</button>
  </div>
</form>
<div class="row">
  ${web ? '<a class="btn" href="?demo#pohon" id="openDemo">Lihat contoh: Trah Mbah Karto</a>' : `<button class="btn" type="button" id="loadSample" ${loading || ro ? 'disabled' : ''}>Lihat contoh: Trah Mbah Karto</button>`}
  <a class="btn ghost" href="#data">Pulihkan cadangan atau impor GEDCOM</a>
</div>
<p class="hint" style="margin-top:14px">${web ? 'Contoh dibuka terpisah berisi keluarga fiktif, jadi data di browser ini tidak berubah.' : 'Data contoh berisi keluarga fiktif. Bisa dihapus kapan saja dari menu Data.'}</p>
${web ? `<div class="box feat"><h2>Yang bisa dilakukan</h2><ul>
<li><b>Pohon trah bernomor.</b> Tiap keturunan dapat nomor seperti 1.3.2, berwarna per cabang, bisa dicari dengan ejaan lama.</li>
<li><b>Sebutan kekerabatan.</b> Pakdhe, Paklik, Mbah Buyut, ipar, besan, sampai mindhoan, dalam bahasa Indonesia dan Jawa.</li>
<li><b>Kerabat mengisi sendiri lewat WhatsApp.</b> Kirim link, mereka isi form, hasilnya datang sebagai pesan WA yang tinggal ditempel dan ditinjau.</li>
<li><b>Siap untuk reuni.</b> Spanduk pohon, name tag ber-QR, buku trah, serta jadwal haul dan selamatan.</li>
</ul><p class="hint">Data tersimpan di browser ini saja dan tidak dikirim ke server mana pun. Unduh cadangan secara berkala dari menu Data.</p></div>` : ''}`;
  let g = 'L';
  $$('#startG button', el).forEach(b => b.onclick = () => { g = b.dataset.g; $$('#startG button', el).forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  $('#startForm', el).onsubmit = e => {
    e.preventDefault();
    const name = $('#startName', el).value.trim();
    if (!name || !canEdit()) return;
    const id = addPerson({ name, gender: g, certainty: 'cerita' });
    if (id) { S.store.setMeta({ rootId: id, trahName: S.data.meta.trahName || `Trah ${name}` }); S.sel = id; hooks.openPanel?.(id); }
  };
  const ls = $('#loadSample', el);
  if (ls) ls.onclick = async () => {
    if (!canEdit()) return;
    const d = demoData(() => uid());
    await S.store.replaceAll(d);
    S.tree.fitted = false;
    toast('Data contoh dimuat. Ini keluarga fiktif.');
  };
}

function renderList() {
  const el = $('#treeList');
  const rows = Object.values(S.data.people).map(p => ({ p, n: S.num.get(p.id) }));
  rows.sort((a, b) => (a.n && b.n ? cmpNum(a.n.num, b.n.num) : a.n ? -1 : b.n ? 1 : (a.p.name || '').localeCompare(b.p.name || '')));
  const spouseOf = new Map();
  for (const [id] of S.num) for (const s of displaySpouses(S.g, id)) if (!S.num.has(s.id)) spouseOf.set(s.id, id);
  const tr = ({ p, n }) => {
    const so = spouseOf.get(p.id);
    const sps = displaySpouses(S.g, p.id).map(s => S.data.people[s.id]?.name).filter(Boolean).join(', ');
    return `<tr class="clk" data-id="${esc(p.id)}" tabindex="0"><td class="num" style="--c:${branchColor(n?.branch || S.num.get(so)?.branch || 0)}">${n ? esc(n.num) : so ? '<small>pasangan ' + esc(S.num.get(so).num) + '</small>' : '<small>—</small>'}</td>
<td><b>${esc(displayName(p))}</b>${p.nick ? ` <small>(${esc(p.nick)})</small>` : ''}</td><td>${esc(lifeYears(p))}</td><td>${esc(sps)}</td></tr>`;
  };
  const lone = rows.filter(r => !r.n && !spouseOf.has(r.p.id));
  const main = rows.filter(r => r.n || spouseOf.has(r.p.id));
  el.innerHTML = `<h2 style="margin-bottom:10px">Semua orang (${rows.length})</h2>
<table class="list stack"><thead><tr><th>Nomor</th><th>Nama</th><th>Tahun</th><th>Pasangan</th></tr></thead><tbody>${main.map(tr).join('')}</tbody></table>
${lone.length ? `<h2 id="loneHead" style="margin:28px 0 6px">Belum tersambung ke pohon (${lone.length})</h2><p class="muted">Orang-orang ini tidak punya jalur ke cikal bakal. Buka orangnya lalu sambungkan sebagai anak, orang tua, atau pasangan.</p>
<table class="list stack"><thead><tr><th>Nomor</th><th>Nama</th><th>Tahun</th><th>Pasangan</th></tr></thead><tbody>${lone.map(tr).join('')}</tbody></table>` : ''}`;
}

export function renderTree() {
  const people = Object.keys(S.data.people).length;
  const empty = people === 0;
  $('#treeEmpty').hidden = !empty;
  $('#treeBar').hidden = empty;
  $('#viewport').hidden = empty || S.listMode;
  $('#treeList').hidden = empty || !S.listMode;
  $('#btnList').textContent = S.listMode ? 'Pohon' : 'Daftar';
  $('#btnSpouses').textContent = S.showSpouses ? 'Pasangan: tampil' : 'Pasangan: sembunyi';
  $('#btnSpouses').setAttribute('aria-pressed', String(S.showSpouses));
  const ego = S.data.people[S.ego];
  $('#egoChip').innerHTML = ego ? `Saya: <b>${esc(ego.nick || ego.name)}</b>` : '<span class="hint">Pilih “Ini saya” di panel orang untuk melihat sebutan di kartu</span>';
  if (empty) { lay = null; renderEmpty(); return; }

  const root = S.data.meta.rootId && S.data.people[S.data.meta.rootId];
  if (!root) {
    const guess = guessRoot();
    stage().innerHTML = '';
    lay = null;
    $('#floating').innerHTML = guess ? `<div class="box" style="max-width:420px"><b>Belum ada cikal bakal.</b><p class="muted">Pohon digambar dari satu leluhur.</p><button class="btn pri" id="setGuess" type="button">Jadikan ${esc(displayName(S.data.people[guess]))} cikal bakal</button></div>` : '';
    const b = $('#setGuess');
    if (b) b.onclick = () => { S.store.setMeta({ rootId: guess }); S.tree.fitted = false; };
    if (S.listMode) renderList();
    return;
  }
  lay = layoutTree(S.g, S.data.meta.rootId, S.num, { collapsed: S.collapsed, spouses: S.showSpouses });
  const terms = relTerms();
  const { CW, CH } = SIZES;
  const svg = `<svg width="${lay.width}" height="${lay.height}" aria-hidden="true">${lay.edges.map(e => `<path d="${e.d}"/>`).join('')}${lay.marriages.map(m => `<line x1="${m.x1}" y1="${m.y}" x2="${m.x2}" y2="${m.y}"${m.status === 'cerai' ? ' class="cerai"' : ''}/>`).join('')}</svg>`;
  const toggles = lay.nodes.filter(n => n.kind === 'member' && n.hasKids).map(n => {
    const closed = n.collapsed;
    const cnt = closed ? trahChildren(S.g, n.id).length : 0;
    return `<button type="button" class="tog${closed ? ' closed' : ''}" data-tog="${esc(n.id)}" style="left:${n.x + CW / 2 - (closed ? 34 : 14)}px;top:${n.y + CH + 4}px" aria-label="${closed ? 'Buka' : 'Tutup'} keturunan ${esc(S.data.people[n.id]?.name || '')}">${closed ? `+${cnt} anak` : '−'}</button>`;
  }).join('');
  stage().innerHTML = svg + lay.nodes.map(n => cardHtml(n, terms)).join('') + toggles;
  stage().style.width = lay.width + 'px';
  stage().style.height = lay.height + 'px';
  const lone = unconnected();
  $('#floating').innerHTML = lone.length ? `<button class="pill" type="button" id="lonePill">${lone.length} orang belum tersambung</button>` : '';
  const lp = $('#lonePill');
  if (lp) lp.onclick = () => { S.listMode = true; renderTree(); $('#loneHead')?.scrollIntoView(); };
  if (S.listMode) renderList();
  else if (!S.tree.fitted) requestAnimationFrame(fit);
  else apply();
}

export function initTree(h) {
  hooks = h;
  const v = vp();
  // klik kartu / tombol buka-tutup
  stage().addEventListener('click', e => {
    if (dragged) return;
    const tog = e.target.closest('[data-tog]');
    if (tog) {
      const id = tog.dataset.tog;
      if (S.collapsed.has(id)) S.collapsed.delete(id); else S.collapsed.add(id);
      saveCollapsed();
      renderTree();
      return;
    }
    const card = e.target.closest('.card');
    if (card) hooks.openPanel?.(card.dataset.id);
  });
  $('#treeList').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) hooks.openPanel?.(tr.dataset.id); });
  $('#treeList').addEventListener('keydown', e => { if (e.key === 'Enter') { const tr = e.target.closest('tr[data-id]'); if (tr) hooks.openPanel?.(tr.dataset.id); } });

  // geser dan zoom
  const pts = new Map();
  let start = null, dragged = false, pinch = null;
  v.addEventListener('pointerdown', e => {
    if (e.target.closest('.zoom,.floating')) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragged = false;
    start = { x: S.tree.x, y: S.tree.y, px: e.clientX, py: e.clientY, id: e.pointerId };
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const r = v.getBoundingClientRect();
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: S.tree.k, x: S.tree.x, y: S.tree.y, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top };
    }
  });
  v.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const k2 = clamp(pinch.k * d / pinch.d, 0.2, 2.5);
      S.tree.x = pinch.mx - (pinch.mx - pinch.x) * (k2 / pinch.k);
      S.tree.y = pinch.my - (pinch.my - pinch.y) * (k2 / pinch.k);
      S.tree.k = k2;
      dragged = true;
      apply();
      return;
    }
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.px, dy = e.clientY - start.py;
    if (!dragged && Math.hypot(dx, dy) < 6) return;
    if (!dragged) { dragged = true; v.classList.add('drag'); try { v.setPointerCapture(e.pointerId); } catch { /* abaikan */ } }
    S.tree.x = start.x + dx; S.tree.y = start.y + dy;
    apply();
  });
  const end = e => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (start && e.pointerId === start.id) start = null;
    v.classList.remove('drag');
    setTimeout(() => { dragged = false; }, 0);
  };
  v.addEventListener('pointerup', end);
  v.addEventListener('pointercancel', end);
  v.addEventListener('wheel', e => {
    e.preventDefault();
    const r = v.getBoundingClientRect();
    if (e.ctrlKey || e.metaKey) zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.01));
    else { S.tree.x -= e.deltaX; S.tree.y -= e.deltaY; apply(); }
  }, { passive: false });
  v.addEventListener('keydown', e => {
    if (e.target !== v) return;
    const r = v.getBoundingClientRect();
    const step = 60;
    const k = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (k) { e.preventDefault(); S.tree.x += k[0]; S.tree.y += k[1]; apply(); }
    else if (e.key === '+' || e.key === '=') zoomAt(r.width / 2, r.height / 2, 1.2);
    else if (e.key === '-') zoomAt(r.width / 2, r.height / 2, 1 / 1.2);
  });
  $('#zIn').onclick = () => { const r = v.getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, 1.25); };
  $('#zOut').onclick = () => { const r = v.getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, 1 / 1.25); };
  $('#zFit').onclick = () => fit({ all: true });
  new ResizeObserver(() => { if (!S.tree.fitted && lay) fit(); }).observe(v);

  $('#btnSpouses').onclick = () => { S.showSpouses = !S.showSpouses; lsSet('silsilah.spouses', S.showSpouses ? '1' : '0'); renderTree(); };
  $('#btnList').onclick = () => { S.listMode = !S.listMode; renderTree(); };
  attachPicker($('#treeSearch'), {
    onPick: (id, input) => {
      input.value = '';
      // buka cabang yang tertutup supaya orangnya kelihatan
      let cur = S.num.get(id)?.parent;
      let changed = false;
      while (cur) { if (S.collapsed.delete(cur)) changed = true; cur = S.num.get(cur)?.parent; }
      if (changed) saveCollapsed();
      if (S.listMode) { S.listMode = false; }
      renderTree();
      requestAnimationFrame(() => focusPerson(id));
      hooks.openPanel?.(id, { noFocus: true });
    },
  });
  void label;
}
