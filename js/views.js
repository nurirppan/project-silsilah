// Tampilan Panggilan, Kiriman, Reuni, Cetak, dan Data.

import { esc, formatDate, uid, todayLocal } from './util.js';
import { displayName, shortName, isDead, emptyData } from './model.js';
import { demoData } from './demo.js';
import { relate, relateAll, relateNumbers, parseNum } from './kinship.js';
import { extractPayloads, planFor, candidates, normalizeWa } from './intake.js';
import { appBase, inviteUrl, usingDefaultBase, PUBLIC_APP_URL } from './links.js';
import { backupJson, parseBackup, toGedcom, fromGedcom, treeSvg, svgToPng, nameTagsHtml, bukuTrahHtml, cheatSheetHtml, groupRelatives, tagPeople, parseKHash, cmpNum } from './exports.js';
import { S, canEdit, setEgo, label, addPerson, updatePerson, addLink, addUnion, defaultCoParent } from './state.js';
import { $, $$, ask, toast, attachPicker, saveFile, copyText, readFileText, inClaude } from './ui.js';
import { lsGet, lsSet, localSnapshot } from './store.js';

let hooks = {};
export function initViews(h) {
  hooks = h;
  initPanggilan();
  initKiriman();
  initReuni();
  initCetak();
}

const fname = s => (String(s || 'silsilah').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'silsilah').slice(0, 50);

function answerHtml(r, { aName, bName, reverse } = {}) {
  if (!r?.found) return `<div class="answer"><div class="big">Belum tersambung</div><div class="sub">${esc(r?.error || 'Tidak ada jalur keluarga yang tercatat di antara dua orang ini. Lengkapi orang tua atau pasangan mereka.')}</div></div>`;
  const jw = S.data.meta.culture !== 'id';
  const main = jw ? r.jw : r.ind;
  const call = (c) => (c && c !== '—' ? c : '');
  return `<div class="answer">
<div class="sub">${aName ? `${esc(aName)} menyebut ${esc(bName)}:` : 'Sebutannya:'}</div>
<div class="big">${esc(main.term)}</div>
${call(main.call) ? `<div class="sub">Dipanggil: <b>${esc(main.call)}</b></div>` : ''}
<div class="terms">
  <div><small>Bahasa Indonesia</small><b>${esc(r.ind.term)}</b>${call(r.ind.call) ? `<br>panggil: ${esc(r.ind.call)}` : ''}</div>
  ${jw ? `<div><small>Bahasa Jawa</small><b>${esc(r.jw.term)}</b>${call(r.jw.call) ? `<br>panggil: ${esc(r.jw.call)}` : ''}</div>` : ''}
  ${reverse?.found ? `<div><small>Sebaliknya, ${esc(bName || 'dia')} menyebut ${esc(aName || 'kamu')}</small><b>${esc((jw ? reverse.jw : reverse.ind).term)}</b></div>` : ''}
</div>
<div class="path">Jalurnya: ${esc(r.path)}</div>
${r.notes?.length ? `<ul>${r.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
</div>`;
}

// ---------------- Panggilan ----------------

function initPanggilan() {
  attachPicker($('#pA'), { onPick: (id, input) => { setEgo(id); input.value = label(id); renderPanggilan(); hooks.changed?.(); } });
  attachPicker($('#pB'), { onPick: (id, input) => { S.other = id; input.value = label(id); renderPanggilan(); } });
  $('#pSwap').onclick = () => { const a = S.ego, b = S.other; setEgo(b); S.other = a; renderPanggilan(); hooks.changed?.(); };
}

export function renderPanggilan() {
  if (document.activeElement !== $('#pA')) $('#pA').value = S.ego && S.data.people[S.ego] ? label(S.ego) : '';
  if (document.activeElement !== $('#pB')) $('#pB').value = S.other && S.data.people[S.other] ? label(S.other) : '';
  const a = S.data.people[S.ego], b = S.data.people[S.other];
  const out = $('#pAnswer');
  if (!Object.keys(S.data.people).length) { out.innerHTML = '<p class="callout">Pohon masih kosong. Isi dulu di menu Pohon, atau coba Mode reuni yang cukup memakai nomor trah.</p>'; $('#pAll').innerHTML = ''; return; }
  if (a && b) {
    const r = relate(S.g, S.ego, S.other);
    const rev = relate(S.g, S.other, S.ego);
    out.innerHTML = answerHtml(r, { aName: a.nick || shortName(a), bName: b.nick || shortName(b), reverse: rev });
  } else out.innerHTML = `<p class="callout">${a ? 'Sekarang pilih orang kedua.' : 'Pilih dirimu di kotak “Saya”. Pilihan ini diingat di perangkat ini dan dipakai untuk label sebutan di pohon.'}</p>`;
  const all = $('#pAll');
  if (!a) { all.innerHTML = ''; return; }
  const rows = [...relateAll(S.g, S.ego).entries()].map(([id, r]) => ({ pid: id, ...r }));
  const jw = S.data.meta.culture !== 'id';
  all.innerHTML = `<div class="row" style="justify-content:space-between"><h2>Semua kerabat ${esc(a.nick || shortName(a))} (${rows.length})</h2><button class="btn" type="button" id="dlCheat">Unduh contekan</button></div>
<p class="muted">Ketuk nama untuk membandingkan. Sebutan mengikuti adat ${jw ? 'Jawa dan bahasa Indonesia' : 'bahasa Indonesia'}; ikuti kebiasaan keluarga kalau berbeda.</p>
${groupRelatives(rows.map(r => ({ ...r, id: r.pid }))).map(gr => `<h3>${esc(gr.name)}</h3><table class="list stack"><thead><tr><th>Nama</th><th>Sebutan</th><th>Panggil</th><th>Jalur</th></tr></thead><tbody>${gr.rows.map(r => {
    const p = S.data.people[r.id];
    const t = jw ? r.jw : r.ind;
    return `<tr class="clk" data-pick="${esc(r.id)}" tabindex="0"><td><b>${esc(p.nick || p.name)}</b><br><small>${esc(label(r.id))}</small></td><td>${esc(t.term)}</td><td>${esc(t.call)}</td><td><small>${esc(r.path)}</small></td></tr>`;
  }).join('')}</tbody></table>`).join('')}`;
  $$('[data-pick]', all).forEach(tr => {
    const go = () => { S.other = tr.dataset.pick; renderPanggilan(); $('#pAnswer').scrollIntoView({ block: 'start' }); };
    tr.onclick = go;
    tr.onkeydown = e => { if (e.key === 'Enter') go(); };
  });
  $('#dlCheat').onclick = () => saveFile(`contekan-panggilan-${fname(a.nick || a.name)}.html`, cheatSheetHtml(S.data, S.ego, { jw }), 'text/html');
}

// ---------------- Kiriman ----------------

const review = new Map(); // id kiriman -> pilihan admin

function baseUrl() {
  return appBase(S.data.meta, { inClaude: inClaude() });
}

function groupInvite() {
  const trah = S.data.meta.trahName || '';
  const link = inviteUrl(baseUrl(), { wa: S.data.meta.adminWa, trah });
  const msg = `Assalamu'alaikum dan salam sejahtera. Aku sedang merapikan silsilah ${trah || 'keluarga kita'}. Mohon bantuannya mengisi data keluarga masing-masing (pasangan dan anak) lewat link ini, cukup 2 menit. Hasilnya akan terkirim ke aku lewat WhatsApp:\n${link}`;
  return { link, msg };
}

function initKiriman() {
  $('#pasteRead').onclick = () => {
    const text = $('#pasteBox').value;
    const { payloads, errors } = extractPayloads(text);
    const msg = $('#pasteMsg');
    if (!canEdit()) { msg.textContent = 'Data belum bisa diubah di tampilan ini.'; return; }
    if (!payloads.length) { msg.textContent = errors[0] || 'Tidak ada kode SILSILAH di teks itu.'; return; }
    const existing = new Set(Object.values(S.data.inbox).map(i => JSON.stringify(i.payload)));
    let added = 0, dup = 0;
    for (const p of payloads) {
      const key = JSON.stringify(p);
      if (existing.has(key)) { dup++; continue; }
      existing.add(key);
      S.store.put('inbox', { id: uid(), receivedAt: Date.now(), status: 'baru', payload: p });
      added++;
    }
    $('#pasteBox').value = '';
    msg.textContent = [added && `${added} kiriman masuk antrean.`, dup && `${dup} sudah pernah ditempel.`, errors.length && errors[0]].filter(Boolean).join(' ');
    hooks.saveHot?.();
  };
}

function inviteHtml() {
  const { msg } = groupInvite();
  const dflt = inClaude() && usingDefaultBase(S.data.meta, { inClaude: true });
  return `<h2>Link form isi data</h2>
<p>Bagikan ke grup keluarga. Untuk satu orang tertentu, buka orangnya di pohon lalu pilih “Minta isi data via WA”: link pribadinya langsung tersambung ke data orang itu.</p>
<div class="msg" id="invMsg"></div>
<div class="row" style="margin-top:10px"><button class="btn pri" type="button" id="invCopy">Salin pesan</button><a class="btn" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Bagikan ke WhatsApp</a><a class="btn ghost" href="#isi">Isi bersama di perangkat ini</a></div>
${S.data.meta.adminWa ? '' : '<p class="hint">Isi nomor WA penerima di menu Data supaya kiriman langsung tertuju ke kamu.</p>'}
${dflt ? `<p class="hint">Link memakai alamat publik aplikasi ini, ${esc(PUBLIC_APP_URL)}. Kalau kamu memasangnya di alamat lain, isi di menu Data.</p>` : ''}`;
}

function fieldRows(item, selfId) {
  const p = item.payload.s;
  const cur = S.data.people[selfId];
  if (!cur) return [];
  const rows = [];
  const add = (key, labelText, now, next) => { if (next && next !== now) rows.push({ key, labelText, now, next }); };
  add('birth', 'Tanggal lahir', formatDate(cur.birth?.date, cur.birth?.approx), formatDate(p.b, p.ba));
  add('bplace', 'Tempat lahir', cur.birth?.place || '', p.bp || '');
  add('nick', 'Nama panggilan', cur.nick || '', p.k || '');
  add('gender', 'Jenis kelamin', cur.gender || '', p.g || '');
  add('wa', 'Nomor WA', cur.wa || '', p.w || '');
  return rows;
}

function choiceFor(item) {
  if (review.has(item.id)) return review.get(item.id);
  const plan = planFor(S.data, S.g, item.payload);
  const c = { self: plan.selfId || 'new', parent: '', fields: new Set(), sp: new Set(item.payload.p.map((_, i) => i)), ch: new Set(item.payload.c.map((_, i) => i)) };
  if (c.self !== 'new') for (const r of fieldRows(item, c.self)) if (!r.now) c.fields.add(r.key);
  if (c.self === 'new') c.parent = parentCandidates(item.payload)[0]?.id || '';
  review.set(item.id, c);
  return c;
}

function parentCandidates(payload) {
  const out = new Map();
  for (const n of [payload.f, payload.m].filter(Boolean)) for (const c of candidates(S.data, n, { limit: 4, min: 0.75 })) if (!out.has(c.id) || out.get(c.id).score < c.score) out.set(c.id, c);
  return [...out.values()].sort((a, b) => b.score - a.score).slice(0, 5);
}

function inboxItemHtml(item) {
  const pl = item.payload;
  const c = choiceFor(item);
  const selfOpts = candidates(S.data, pl.s.n, { limit: 5, min: 0.6 });
  if (c.self !== 'new' && !selfOpts.some(o => o.id === c.self) && S.data.people[c.self]) selfOpts.unshift({ id: c.self, score: 1 });
  const plan = c.self === 'new' ? { spouse: pl.p.map(() => ({ match: null })), children: pl.c.map(() => ({ match: null })) } : planFor(S.data, S.g, { ...pl, a: c.self });
  const ro = canEdit() ? '' : ' disabled';
  const sent = new Date(pl.at || item.receivedAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  const fields = c.self !== 'new' ? fieldRows(item, c.self) : [];
  const parents = c.self === 'new' ? parentCandidates(pl) : [];
  const person = (x) => [x.g, x.b && `lahir ${formatDate(x.b, x.ba)}`, x.d && 'sudah wafat'].filter(Boolean).join(', ');
  const mism = pl.a && S.data.people[pl.a] ? planFor(S.data, S.g, pl).anchorMismatch : null;
  return `<div class="inbox-item" data-ib="${esc(item.id)}">
<h3>${esc(pl.s.n)} <small>dikirim ${esc(sent)}</small> ${pl.ok ? '<span class="tag ok">setuju dicatat</span>' : '<span class="tag new">tanpa persetujuan</span>'}</h3>
${pl.f || pl.m ? `<p class="muted" style="margin:4px 0 8px">Orang tua: ${esc([pl.f && `ayah ${pl.f}`, pl.m && `ibu ${pl.m}`].filter(Boolean).join(', '))}</p>` : ''}
${mism ? `<p class="callout warn">Link ini dikirim untuk ${esc(displayName(S.data.people[mism]))}, tapi yang mengisi menulis nama ${esc(pl.s.n)}. Mungkin link-nya diteruskan ke saudara; pastikan pilihan di bawah benar.</p>` : ''}
<div class="chg"><div class="what"><b>Siapa dia di pohon?</b><small>Aplikasi mencocokkan nama, termasuk ejaan lama.</small></div>
<select data-self aria-label="Orang yang cocok"${ro}>${selfOpts.map(o => `<option value="${esc(o.id)}"${c.self === o.id ? ' selected' : ''}>${esc(label(o.id))} (${Math.round(o.score * 100)}% mirip)</option>`).join('')}<option value="new"${c.self === 'new' ? ' selected' : ''}>Orang baru</option></select></div>
${c.self === 'new' ? `<div class="chg"><div class="what"><b>Sambungkan sebagai anak dari</b><small>Calon dari nama orang tua yang dia tulis.</small></div><select data-parent aria-label="Orang tua"${ro}><option value="">Jangan sambungkan dulu</option>${parents.map(o => `<option value="${esc(o.id)}"${c.parent === o.id ? ' selected' : ''}>${esc(label(o.id))}</option>`).join('')}</select></div>` : ''}
${fields.map(r => `<label class="chg"><input type="checkbox" data-field="${r.key}"${c.fields.has(r.key) ? ' checked' : ''}${ro}><span class="what">${esc(r.labelText)}: ${r.now ? `<s>${esc(r.now)}</s> → ` : ''}<b>${esc(r.next)}</b>${r.now ? '<small>Data di pohon berbeda. Centang kalau usulan ini yang benar.</small>' : ''}</span></label>`).join('')}
${pl.p.map((x, i) => `<label class="chg"><input type="checkbox" data-sp="${i}"${c.sp.has(i) ? ' checked' : ''}${ro}><span class="what">Pasangan: <b>${esc(x.n)}</b> ${plan.spouse[i]?.match ? '<span class="tag ok">sudah ada</span>' : '<span class="tag new">baru</span>'}<small>${esc(person(x))}</small></span></label>`).join('')}
${pl.c.map((x, i) => `<label class="chg"><input type="checkbox" data-ch="${i}"${c.ch.has(i) ? ' checked' : ''}${ro}><span class="what">Anak ke-${i + 1}: <b>${esc(x.n)}</b> ${plan.children[i]?.match ? '<span class="tag ok">sudah ada</span>' : '<span class="tag new">baru</span>'}<small>${esc(person(x))}</small></span></label>`).join('')}
${pl.t ? `<p class="callout">Catatan: ${esc(pl.t)}</p>` : ''}
<div class="row" style="margin-top:10px"><button class="btn pri" type="button" data-apply${ro}>Terapkan ke pohon</button><button class="btn" type="button" data-reject${ro}>Tolak</button></div>
</div>`;
}

function applyItem(item) {
  const pl = item.payload, c = choiceFor(item);
  const opp = g => (g === 'L' ? 'P' : g === 'P' ? 'L' : '');
  const birthOf = x => (x.b ? { date: x.b, approx: !!x.ba, place: x.bp || '' } : undefined);
  let selfId = c.self;
  if (selfId === 'new') {
    selfId = addPerson({ name: pl.s.n, nick: pl.s.k || '', gender: pl.s.g || '', wa: pl.s.w || '', ...(birthOf(pl.s) ? { birth: birthOf(pl.s) } : {}), certainty: 'cerita' });
    if (!selfId) return false;
    if (c.parent) {
      addLink(c.parent, selfId);
      const co = defaultCoParent(c.parent);
      const otherName = S.data.people[c.parent]?.gender === 'P' ? pl.f : pl.m;
      if (co && (!otherName || candidates({ people: { [co]: S.data.people[co] } }, otherName, { min: 0.7 }).length)) addLink(co, selfId);
    }
  } else {
    const cur = S.data.people[selfId];
    const patch = {};
    if (c.fields.has('birth') && pl.s.b) patch.birth = { date: pl.s.b, approx: !!pl.s.ba };
    if (c.fields.has('bplace')) patch.birth = { ...(patch.birth || {}), place: pl.s.bp };
    if (c.fields.has('nick')) patch.nick = pl.s.k;
    if (c.fields.has('gender')) patch.gender = pl.s.g;
    if (c.fields.has('wa')) patch.wa = pl.s.w;
    if (Object.keys(patch).length) updatePerson(selfId, patch);
    void cur;
  }
  const plan = planFor(S.data, S.g, { ...pl, a: selfId });
  const self = S.data.people[selfId];
  const spouseIds = [];
  pl.p.forEach((x, i) => {
    if (!c.sp.has(i)) return;
    let id = plan.spouse[i]?.match;
    if (!id) {
      id = addPerson({ name: x.n, gender: x.g || opp(self?.gender), ...(birthOf(x) ? { birth: birthOf(x) } : {}), ...(x.d ? { death: { dead: true, date: x.dd || '', approx: false, place: '', grave: '' } } : {}) });
      if (id) addUnion(selfId, id);
    } else if (x.b && !S.data.people[id].birth?.date) updatePerson(id, { birth: { date: x.b, approx: !!x.ba } });
    if (id) spouseIds.push(id);
  });
  const co = spouseIds.length === 1 ? spouseIds[0] : (spouseIds.length ? null : defaultCoParent(selfId));
  pl.c.forEach((x, i) => {
    if (!c.ch.has(i)) return;
    const m = plan.children[i]?.match;
    if (m) {
      const p = S.data.people[m];
      const patch = {};
      if (x.b && !p.birth?.date) patch.birth = { date: x.b, approx: !!x.ba };
      if (!p.order) patch.order = i + 1;
      if (x.g && !p.gender) patch.gender = x.g;
      if (Object.keys(patch).length) updatePerson(m, patch);
      return;
    }
    const id = addPerson({ name: x.n, gender: x.g || '', order: i + 1, ...(birthOf(x) ? { birth: birthOf(x) } : {}), ...(x.d ? { death: { dead: true, date: x.dd || '', approx: false, place: '', grave: '' } } : {}) });
    if (!id) return;
    addLink(selfId, id);
    if (co) addLink(co, id);
  });
  S.store.put('inbox', { ...item, status: 'diterapkan', doneAt: Date.now(), personId: selfId });
  review.delete(item.id);
  return selfId;
}

export function renderKiriman(force = false) {
  $('#inviteBox').innerHTML = inviteHtml();
  const inv = $('#invMsg');
  if (inv) {
    const { msg } = groupInvite();
    inv.textContent = msg;
    $('#invCopy').onclick = () => copyText(msg, 'Pesan tersalin. Tempel di grup WhatsApp keluarga.');
  }
  const list = $('#inboxList');
  const active = document.activeElement;
  if (!force && active && list.contains(active) && active.tagName === 'SELECT') return; // jangan ganggu pilihan yang sedang dibuka
  const items = Object.values(S.data.inbox).sort((a, b) => (b.receivedAt || 0) - (a.receivedAt || 0));
  const fresh = items.filter(i => i.status === 'baru');
  const done = items.filter(i => i.status !== 'baru');
  list.innerHTML = `<h2>Menunggu ditinjau (${fresh.length})</h2>
${fresh.length ? fresh.map(inboxItemHtml).join('') : '<p class="muted">Belum ada kiriman. Tempel pesan WhatsApp dari kerabat di kotak di atas.</p>'}
${done.length ? `<details class="sec"><summary style="cursor:pointer;font-weight:700;min-height:40px">Riwayat (${done.length})</summary><table class="list stack"><thead><tr><th>Nama</th><th>Diterima</th><th>Status</th><th></th></tr></thead><tbody>${done.map(i => `<tr><td>${esc(i.payload?.s?.n || '')}</td><td>${esc(new Date(i.receivedAt).toLocaleDateString('id-ID'))}</td><td>${esc(i.status)}</td><td>${i.personId && S.data.people[i.personId] ? `<button class="btn sm" type="button" data-openp="${esc(i.personId)}">Buka</button>` : ''} <button class="btn sm ghost" type="button" data-delib="${esc(i.id)}"${canEdit() ? '' : ' disabled'}>Hapus</button></td></tr>`).join('')}</tbody></table></details>` : ''}`;
  for (const el of $$('.inbox-item', list)) {
    const item = S.data.inbox[el.dataset.ib];
    if (!item) continue;
    const c = choiceFor(item);
    const rerender = () => { renderKiriman(true); $(`[data-ib="${CSS.escape(item.id)}"] [data-self]`)?.focus(); };
    $('[data-self]', el).onchange = e => {
      c.self = e.target.value;
      c.fields = new Set();
      if (c.self !== 'new') { for (const r of fieldRows(item, c.self)) if (!r.now) c.fields.add(r.key); }
      else c.parent = parentCandidates(item.payload)[0]?.id || '';
      rerender();
    };
    const par = $('[data-parent]', el);
    if (par) par.onchange = e => { c.parent = e.target.value; };
    $$('[data-field]', el).forEach(cb => cb.onchange = () => { cb.checked ? c.fields.add(cb.dataset.field) : c.fields.delete(cb.dataset.field); });
    $$('[data-sp]', el).forEach(cb => cb.onchange = () => { cb.checked ? c.sp.add(+cb.dataset.sp) : c.sp.delete(+cb.dataset.sp); });
    $$('[data-ch]', el).forEach(cb => cb.onchange = () => { cb.checked ? c.ch.add(+cb.dataset.ch) : c.ch.delete(+cb.dataset.ch); });
    $('[data-apply]', el).onclick = async () => {
      if (!item.payload.ok) {
        const ok = await ask({ title: 'Pengirim belum menyatakan setuju', body: 'Kiriman ini tidak mencentang persetujuan. Sebaiknya tanyakan dulu ke yang bersangkutan sebelum datanya dicatat.', ok: 'Tetap terapkan' });
        if (!ok) return;
      }
      const id = applyItem(item);
      if (id) { toast('Kiriman diterapkan ke pohon.'); hooks.openPanel?.(id); }
    };
    $('[data-reject]', el).onclick = () => { S.store.put('inbox', { ...item, status: 'ditolak', doneAt: Date.now() }); review.delete(item.id); };
  }
  $$('[data-openp]', list).forEach(b => b.onclick = () => hooks.openPanel?.(b.dataset.openp));
  $$('[data-delib]', list).forEach(b => b.onclick = () => S.store.del('inbox', b.dataset.delib));
}

// ---------------- Reuni ----------------

const reuni = { a: '', ag: '', as: false, b: '', bg: '', bs: false };

function loadReuniMe() {
  try { Object.assign(reuni, JSON.parse(lsGet('silsilah.reuni') || '{}')); } catch { /* abaikan */ }
}

function initReuni() {
  loadReuniMe();
  const save = () => lsSet('silsilah.reuni', JSON.stringify({ a: reuni.a, ag: reuni.ag, as: reuni.as }));
  $('#rA').addEventListener('input', e => { reuni.a = e.target.value; save(); renderReuniAnswer(); });
  $('#rB').addEventListener('input', e => { reuni.b = e.target.value; renderReuniAnswer(); });
  $('#rAs').onchange = e => { reuni.as = e.target.checked; save(); renderReuniAnswer(); };
  $('#rBs').onchange = e => { reuni.bs = e.target.checked; renderReuniAnswer(); };
  for (const [seg, key] of [['#rAg', 'ag'], ['#rBg', 'bg']]) {
    $$(seg + ' button').forEach(b => b.onclick = () => {
      reuni[key] = reuni[key] === b.dataset.g ? '' : b.dataset.g;
      if (key === 'ag') save();
      renderReuniInputs(); renderReuniAnswer();
    });
  }
}

function renderReuniInputs() {
  if (document.activeElement !== $('#rA')) $('#rA').value = reuni.a;
  if (document.activeElement !== $('#rB')) $('#rB').value = reuni.b;
  $('#rAs').checked = reuni.as;
  $('#rBs').checked = reuni.bs;
  $$('#rAg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.g === reuni.ag)));
  $$('#rBg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.g === reuni.bg)));
}

function whoByNum(num, spouse) {
  for (const [id, info] of S.num) {
    if (info.num !== num) continue;
    if (!spouse) return S.data.people[id];
    const sp = S.g.spousesOf(id).filter(s => s.status !== 'cerai');
    return sp.length === 1 ? S.data.people[sp[0].id] : null;
  }
  return null;
}

function renderReuniAnswer() {
  const out = $('#rAnswer');
  if (!reuni.a.trim() || !reuni.b.trim()) { out.innerHTML = ''; return; }
  const na = parseNum(reuni.a), nb = parseNum(reuni.b);
  if (!na || !nb) { out.innerHTML = '<p class="callout warn">Nomor trah diawali 1 dan dipisah titik, contoh 1.3.2.</p>'; return; }
  const A = { num: na.join('.'), g: reuni.ag, spouse: reuni.as };
  const B = { num: nb.join('.'), g: reuni.bg, spouse: reuni.bs };
  const r = relateNumbers(A, B);
  const pa = whoByNum(A.num, A.spouse), pb = whoByNum(B.num, B.spouse);
  out.innerHTML = answerHtml(r, { aName: pa ? (pa.nick || shortName(pa)) : `Nomor ${A.num}${A.spouse ? ' (pasangan)' : ''}`, bName: pb ? (pb.nick || shortName(pb)) : `nomor ${B.num}${B.spouse ? ' (pasangan)' : ''}` })
    + (!reuni.bg ? '<p class="hint" style="margin-top:8px">Pilih jenis kelamin dia supaya sebutannya lebih tepat (misalnya Pakdhe atau Budhe).</p>' : '');
}

export function renderReuni(hash) {
  const k = parseKHash(hash);
  if (k) {
    reuni.b = k.num; reuni.bg = k.g; reuni.bs = k.spouse;
    $('#reuniLead').textContent = `Kamu memindai name tag nomor ${k.num}${k.spouse ? ' (pasangan)' : ''}. Isi nomor trahmu sendiri di kotak “Aku” untuk tahu harus memanggil apa.`;
  }
  renderReuniInputs();
  renderReuniAnswer();
  if (k && !reuni.a) setTimeout(() => $('#rA').focus(), 50);
}

export function reuniState() { return { ...reuni }; }
export function setReuniState(r) { if (r) Object.assign(reuni, r); }

// ---------------- Cetak ----------------

const printOpt = { spouses: true, livingYears: false, nickFirst: false, livingOnly: true, qr: true, contekan: null };

function initCetak() {
  $('#printCards').addEventListener('change', e => {
    const k = e.target.dataset.opt;
    if (k) { printOpt[k] = e.target.checked; renderCetak(); }
  });
}

export function renderCetak() {
  const box = $('#printCards');
  const ready = S.data.meta.rootId && S.data.people[S.data.meta.rootId];
  if (!ready) { box.innerHTML = '<p class="callout">Isi pohon dan tentukan cikal bakal dulu. Setelah itu spanduk, name tag, dan buku trah bisa diunduh di sini.</p>'; return; }
  if (box.contains(document.activeElement) && document.activeElement.type === 'search') return;
  const base = baseUrl();
  const tags = tagPeople(S.data, { livingOnly: printOpt.livingOnly });
  const cb = (k, t) => `<label class="inline"><input type="checkbox" data-opt="${k}"${printOpt[k] ? ' checked' : ''}> ${t}</label>`;
  const who = printOpt.contekan && S.data.people[printOpt.contekan] ? printOpt.contekan : S.ego && S.data.people[S.ego] ? S.ego : null;
  box.innerHTML = `
<div class="box"><h2>Spanduk pohon</h2><p class="muted">Seluruh keturunan dalam satu gambar, berwarna per cabang. Cocok dicetak di banner untuk halal bihalal atau reuni trah.</p>
${cb('spouses', 'Tampilkan pasangan')}${cb('livingYears', 'Tampilkan tahun lahir anggota yang masih hidup')}${cb('nickFirst', 'Pakai nama panggilan')}
<div class="preview" id="treePrev" hidden></div>
<div class="row"><button class="btn" type="button" id="prevTree">Pratinjau</button><button class="btn pri" type="button" id="dlSvg">Unduh SVG</button><button class="btn" type="button" id="dlPng">Unduh PNG</button></div>
<p class="hint">SVG tetap tajam saat dicetak besar. Bawa berkas SVG ke percetakan.</p></div>
<div class="box"><h2>Name tag reuni</h2><p class="muted">${tags.length} name tag, ${Math.ceil(tags.length / 8)} lembar A4. Berisi nama panggilan, nomor trah, dan cabang.</p>
${cb('livingOnly', 'Hanya anggota yang masih hidup')}${cb('qr', 'Pasang QR “aku manggil kamu apa?”')}
${printOpt.qr && !base ? '<p class="callout warn">QR butuh alamat web aplikasi yang bisa dibuka umum. Isi di menu Data, atau matikan QR.</p>' : ''}
<div class="row"><button class="btn pri" type="button" id="dlTags">Unduh name tag (HTML)</button></div>
<p class="hint">Buka berkasnya di browser lalu tekan Cetak. Ukuran tiap tag 9 × 5,5 cm.</p></div>
<div class="box"><h2>Buku trah</h2><p class="muted">Daftar keturunan bernomor beserta pasangan, ditambah jadwal haul berikutnya. Bisa dicetak atau disimpan sebagai PDF dari browser.</p>
${cb('livingYears', 'Tampilkan tahun lahir anggota yang masih hidup')}
<div class="row"><button class="btn pri" type="button" id="dlBuku">Unduh buku trah (HTML)</button></div></div>
<div class="box"><h2>Contekan panggilan</h2><p class="muted">Daftar semua kerabat satu orang beserta sebutannya. Berguna untuk anak muda sebelum Lebaran.</p>
<div class="search"><label for="ctkWho">Untuk siapa</label><input type="search" id="ctkWho" placeholder="Ketik nama" autocomplete="off" value="${who ? esc(label(who)) : ''}"><div class="sugg" hidden></div></div>
<div class="row" style="margin-top:10px"><button class="btn pri" type="button" id="dlCtk"${who ? '' : ' disabled'}>Unduh contekan (HTML)</button></div></div>
<div class="box"><h2>Cadangan dan GEDCOM</h2><p class="muted">Unduh seluruh data sebagai cadangan, atau ekspor GEDCOM untuk dibuka di aplikasi silsilah lain.</p><div class="row"><a class="btn" href="#data">Ke menu Data</a></div></div>`;
  const title = fname(S.data.meta.trahName || 'trah');
  const svg = () => treeSvg(S.data, { spouses: printOpt.spouses, livingYears: printOpt.livingYears, nickFirst: printOpt.nickFirst });
  $('#prevTree').onclick = () => {
    const pv = $('#treePrev');
    const url = URL.createObjectURL(new Blob([svg()], { type: 'image/svg+xml' }));
    pv.innerHTML = '';
    const img = new Image();
    img.alt = 'Pratinjau spanduk pohon';
    img.src = url;
    pv.append(img);
    pv.hidden = false;
  };
  $('#dlSvg').onclick = () => saveFile(`spanduk-${title}.svg`, svg(), 'image/svg+xml');
  $('#dlPng').onclick = async () => {
    const b = $('#dlPng');
    b.disabled = true; b.textContent = 'Membuat PNG…';
    try { await saveFile(`spanduk-${title}.png`, await svgToPng(svg(), 2), 'image/png'); }
    catch (e) { toast('Gagal membuat PNG: ' + e.message, { err: true }); }
    b.disabled = false; b.textContent = 'Unduh PNG';
  };
  $('#dlTags').onclick = () => saveFile(`name-tag-${title}.html`, nameTagsHtml(S.data, { livingOnly: printOpt.livingOnly, qr: printOpt.qr && !!base, base }), 'text/html');
  $('#dlBuku').onclick = () => saveFile(`buku-${title}.html`, bukuTrahHtml(S.data, { livingYears: printOpt.livingYears }), 'text/html');
  attachPicker($('#ctkWho'), { onPick: (id, input) => { printOpt.contekan = id; input.value = label(id); $('#dlCtk').disabled = false; } });
  $('#dlCtk').onclick = () => {
    const id = printOpt.contekan && S.data.people[printOpt.contekan] ? printOpt.contekan : who;
    if (!id) return;
    saveFile(`contekan-panggilan-${fname(S.data.people[id].nick || S.data.people[id].name)}.html`, cheatSheetHtml(S.data, id, { jw: S.data.meta.culture !== 'id' }), 'text/html');
  };
}

// ---------------- Data ----------------

export function renderData() {
  const page = $('#dataPage');
  const active = document.activeElement;
  if (page.contains(active) && (active.tagName === 'INPUT' || active.tagName === 'SELECT' || active.tagName === 'TEXTAREA') && $('#dSettings')) {
    renderDataStatus();
    return;
  }
  const m = S.data.meta;
  const ro = canEdit() ? '' : ' disabled';
  const root = S.data.people[m.rootId];
  page.innerHTML = `<h1>Data dan pengaturan</h1>
<p class="lead">Pengaturan trah, cadangan, impor dari aplikasi lain, dan privasi.</p>
<div class="grid2">
<form class="box" id="dSettings" autocomplete="off"><h2>Pengaturan trah</h2>
  <label for="dTrah">Nama trah</label><input type="text" id="dTrah" value="${esc(m.trahName || '')}" placeholder="Trah Mbah Karto Sudiro"${ro}>
  <div class="search"><label for="dRoot">Cikal bakal (pangkal pohon)</label><input type="search" id="dRoot" value="${root ? esc(label(root.id)) : ''}" placeholder="Cari nama" autocomplete="off"${ro}><div class="sugg" hidden></div></div>
  <label for="dCulture">Sebutan kekerabatan</label>
  <select id="dCulture"${ro}><option value="jw"${m.culture !== 'id' ? ' selected' : ''}>Bahasa Indonesia dan Jawa</option><option value="id"${m.culture === 'id' ? ' selected' : ''}>Bahasa Indonesia saja</option></select>
  <label for="dUrl">Alamat web aplikasi (untuk link form dan QR)</label><input type="url" id="dUrl" value="${esc(m.appUrl || '')}" placeholder="${esc(inClaude() ? PUBLIC_APP_URL : baseUrl())}"${ro}>
  <div class="hint">Kosongkan untuk memakai ${inClaude() ? 'alamat publik bawaan di atas' : 'alamat halaman ini'}. Isi hanya kalau aplikasinya kamu pasang di alamat lain, misalnya domain sendiri.</div>
  <label for="dWa">Nomor WA penerima kiriman</label><input type="tel" id="dWa" value="${esc(m.adminWa || '')}" placeholder="0812…"${ro}>
  <div class="hint">Ikut tertulis di link form supaya kiriman langsung tertuju ke nomor ini.</div>
  <label class="inline"><input type="checkbox" id="dDay1"${m.countDeathDay !== false ? ' checked' : ''}${ro}> Hari wafat dihitung hari ke-1 (selamatan 3, 7, 40, 100, 1000 hari)</label>
</form>
<div>
<div class="box"><h2>Penyimpanan</h2><div id="dStatus"></div>
  <div class="row" style="margin-top:10px"><button class="btn pri" type="button" id="dBackup">Unduh cadangan (JSON)</button><label class="btn" for="dRestore" style="margin:0">Pulihkan dari cadangan</label><input type="file" id="dRestore" accept=".json,application/json" hidden${ro}></div>
  <div class="row" style="margin-top:10px"><button class="btn" type="button" id="dGedOut">Ekspor GEDCOM</button><label class="btn" for="dGedIn" style="margin:0">Impor GEDCOM</label><input type="file" id="dGedIn" accept=".ged,.gedcom,.txt,text/plain" hidden${ro}></div>
  <p class="hint">GEDCOM adalah format standar aplikasi silsilah seperti MyHeritage, FamilySearch, dan Gramps. ${inClaude() ? 'Dari Claude, berkas ekspor bernama .ged.txt; hapus akhiran .txt kalau aplikasi tujuan memintanya.' : ''}</p>
  <div id="dMigrate"></div>
</div>
<div class="box"><h2>Privasi</h2>
  <label class="inline"><input type="checkbox" id="dReveal"${S.reveal ? ' checked' : ''}> Tampilkan hubungan rahasia (anak angkat, tiri) di perangkat ini</label>
  <ul style="margin:8px 0 0;padding-left:20px;font-size:15px">
    <li>Tidak ada kolom NIK atau nomor KK.</li>
    <li>Cetakan tidak memuat tanggal lahir anggota yang masih hidup, nomor WA, catatan, atau hubungan rahasia.</li>
    <li>Kiriman WA hanya diterapkan setelah kamu tinjau, dan menandai apakah pengirim setuju.</li>
    <li>${S.store?.mode === 'db' ? 'Data tersimpan di penyimpanan artifact ini dan hanya terbaca oleh pemilik dan Editor. Pengunjung lain hanya melihat nama trah.' : 'Data hanya tersimpan di browser ini. Tidak dikirim ke server mana pun.'}</li>
  </ul>
  <p class="hint" style="margin-top:10px">Sebelum dipakai keluarga besar atau dijual sebagai produk, siapkan kebijakan privasi dan alur persetujuan sesuai UU Pelindungan Data Pribadi (UU 27/2022). Sebagian besar orang di pohon adalah kerabat yang tidak pernah membuka aplikasi ini.</p>
</div>
</div>
</div>
<div class="box sec"><h2>Data contoh dan hapus semua</h2>
  <p class="muted">Data contoh adalah keluarga fiktif “Trah Mbah Karto Sudiro” untuk mencoba fitur. Memuatnya akan mengganti data yang ada.</p>
  <div class="row"><button class="btn" type="button" id="dSample"${ro}>Muat data contoh</button><button class="btn danger" type="button" id="dWipe"${ro}>Hapus semua data</button></div>
</div>`;
  renderDataStatus();
  bindData();
}

function renderDataStatus() {
  const st = S.store?.state;
  const el = $('#dStatus');
  if (!el || !st) return;
  const c = k => Object.keys(S.data[k] || {}).length;
  const mode = { db: 'Tersimpan di penyimpanan artifact (ikut akun Claude, bisa dibuka dari perangkat lain).', local: 'Tersimpan di browser ini saja. Unduh cadangan secara berkala.', memory: 'Belum tersimpan permanen: browser menolak penyimpanan. Unduh cadangan sebelum menutup halaman.', loading: 'Memuat…' }[st.mode] || '';
  el.innerHTML = `<p>${esc(mode)}</p><p class="muted">${c('people')} orang, ${c('links')} hubungan orang tua-anak, ${c('unions')} pernikahan, ${c('inbox')} kiriman.</p>`;
  const mig = $('#dMigrate');
  if (mig) {
    const local = st.mode === 'db' ? localSnapshot() : null;
    const n = local ? Object.keys(local.people).length : 0;
    mig.innerHTML = n && !c('people') && canEdit() ? `<p class="callout">Ada ${n} orang tersimpan di browser ini dari pemakaian sebelumnya. <button class="btn sm" type="button" id="dMig">Pindahkan ke penyimpanan artifact</button></p>` : '';
    const b = $('#dMig');
    if (b) b.onclick = () => runReplace(local, 'Data dari browser ini dipindahkan.');
  }
}

async function runReplace(next, doneMsg) {
  const el = $('#dStatus');
  const ok = await S.store.replaceAll(next, (i, n) => { if (el) el.innerHTML = `<p>Menyimpan ${i} dari ${n}…</p>`; });
  if (ok) { S.tree.fitted = false; S.collapsed.clear(); toast(doneMsg); }
  else toast('Data belum bisa diubah di tampilan ini.', { err: true });
  renderDataStatus();
  hooks.changed?.();
}

function bindData() {
  const setMeta = patch => { if (canEdit()) S.store.setMeta(patch); };
  $('#dTrah').onchange = e => setMeta({ trahName: e.target.value.trim() });
  $('#dCulture').onchange = e => setMeta({ culture: e.target.value });
  $('#dUrl').onchange = e => {
    let v = e.target.value.trim();
    if (v && !/^https?:\/\//i.test(v)) v = 'https://' + v;
    if (v && !/^https:\/\//i.test(v)) toast('Pakai alamat https:// supaya bisa dibuka dari HP.', { err: true });
    e.target.value = v;
    setMeta({ appUrl: v });
  };
  $('#dWa').onchange = e => { const v = normalizeWa(e.target.value); e.target.value = v; setMeta({ adminWa: v }); };
  $('#dDay1').onchange = e => setMeta({ countDeathDay: e.target.checked });
  $('#dSettings').onsubmit = e => e.preventDefault();
  attachPicker($('#dRoot'), { onPick: (id, input) => { input.value = label(id); setMeta({ rootId: id }); S.tree.fitted = false; toast('Cikal bakal diganti.'); } });
  $('#dReveal').onchange = e => { S.reveal = e.target.checked; lsSet('silsilah.reveal', S.reveal ? '1' : '0'); hooks.changed?.(); };
  $('#dBackup').onclick = () => saveFile(`cadangan-${fname(S.data.meta.trahName || 'silsilah')}-${todayLocal()}.json`, backupJson(S.data), 'application/json');
  // Di Claude unduhan .ged tidak diizinkan, jadi diberi akhiran .txt; di web biasa pakai .ged.
  $('#dGedOut').onclick = () => saveFile(`${fname(S.data.meta.trahName || 'silsilah')}.ged${inClaude() ? '.txt' : ''}`, toGedcom(S.data), inClaude() ? 'text/plain' : 'text/vnd.familysearch.gedcom');
  $('#dRestore').onchange = async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const d = parseBackup(await readFileText(f));
      const n = Object.keys(d.people).length;
      const ok = await ask({ title: `Pulihkan ${n} orang dari cadangan?`, body: 'Seluruh data yang ada sekarang akan diganti isi cadangan ini.', ok: 'Pulihkan', danger: true });
      if (ok) runReplace(d, 'Cadangan dipulihkan.');
    } catch (err) { toast(err.message, { err: true }); }
  };
  $('#dGedIn').onchange = async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const d = fromGedcom(await readFileText(f), () => uid());
      const n = Object.keys(d.people).length;
      if (!n) throw new Error('Tidak ada orang yang terbaca di berkas GEDCOM ini.');
      d.meta.trahName = S.data.meta.trahName || (d.meta.rootId ? `Trah ${d.people[d.meta.rootId].name}` : '');
      const ok = await ask({ title: `Impor ${n} orang dari GEDCOM?`, body: 'Seluruh data yang ada sekarang akan diganti. Unduh cadangan dulu kalau perlu.', ok: 'Impor', danger: true });
      if (ok) runReplace(d, `${n} orang diimpor.`);
    } catch (err) { toast(err.message || 'Berkas GEDCOM tidak terbaca.', { err: true }); }
  };
  $('#dSample').onclick = async () => {
    const has = Object.keys(S.data.people).length;
    if (has) {
      const ok = await ask({ title: 'Ganti dengan data contoh?', body: `${has} orang yang ada sekarang akan diganti keluarga fiktif. Unduh cadangan dulu kalau perlu.`, ok: 'Ganti', danger: true });
      if (!ok) return;
    }
    runReplace(demoData(() => uid()), 'Data contoh dimuat. Ini keluarga fiktif.');
  };
  $('#dWipe').onclick = async () => {
    const ok = await ask({ title: 'Hapus semua data?', body: 'Semua orang, hubungan, pernikahan, kiriman, dan pengaturan trah akan dihapus. Tidak bisa dibatalkan.', ok: 'Hapus semua', danger: true, typeToConfirm: 'HAPUS' });
    if (ok) runReplace(emptyData(), 'Semua data dihapus.');
  };
  void isDead; void cmpNum; void displayName; void relate;
}
