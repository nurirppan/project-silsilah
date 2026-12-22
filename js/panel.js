// Panel orang: ubah data diri, kelola orang tua/pasangan/anak, kalender weton dan haul.

import { esc, parseFlexDate, formatDate, dateInputValue, todayLocal } from './util.js';
import { displayName, lifeYears, isDead, LINK_TYPES } from './model.js';
import { relate } from './kinship.js';
import { weton, hijriText, jawaText, selamatan, nextHaul, findWetonDates, HARI, PASARAN, SASI } from './calendar.js';
import { inviteHash, normalizeWa } from './intake.js';
import { S, canEdit, setEgo, addPerson, updatePerson, addLink, addUnion, removePerson, nextOrder, defaultCoParent, label } from './state.js';
import { $, $$, ask, toast, attachPicker, copyText } from './ui.js';

let hooks = {};
let cur = null;           // id orang yang sedang dibuka
let quick = null;         // jenis form tambah cepat yang terbuka
let saveTimer = null;
const X_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const LINK_LABEL = { kandung: 'Kandung', angkat: 'Angkat', tiri: 'Tiri', susuan: 'Sepersusuan' };

const P = () => S.data.people[cur];

function relText(id) {
  if (!S.ego || !S.data.people[S.ego] || id === S.ego) return id === S.ego ? 'Ini kamu' : '';
  const r = relate(S.g, S.ego, id);
  if (!r.found) return '';
  if (S.data.meta.culture === 'id' || r.jw.term === r.ind.term) return r.ind.term;
  return `${r.jw.term} (${r.ind.term})`;
}

function metaLine() {
  const p = P();
  const n = S.num.get(cur);
  const bits = [];
  if (n) bits.push(`Nomor trah ${n.num}`);
  else {
    const sp = S.g.spousesOf(cur).find(s => S.num.has(s.id));
    if (sp) bits.push(`Pasangan dari ${S.num.get(sp.id).num}`);
    else bits.push('Belum tersambung ke cikal bakal');
  }
  const yrs = lifeYears(p);
  if (yrs) bits.push(yrs);
  const rt = relText(cur);
  if (rt) bits.push(rt);
  return bits.join(' · ');
}

function formHtml() {
  return `<form id="pnForm" autocomplete="off">
<label for="f-name">Nama lengkap</label><input type="text" id="f-name">
<div class="f2">
  <div><label for="f-nick">Nama panggilan</label><input type="text" id="f-nick" placeholder="Pak Slamet, Mbah Siti"></div>
  <div><label for="f-order">Anak ke-</label><input type="number" id="f-order" min="1" max="40" inputmode="numeric"></div>
</div>
<label>Jenis kelamin</label>
<div class="seg" id="f-gender" role="group" aria-label="Jenis kelamin"><button type="button" data-g="L">Laki-laki</button><button type="button" data-g="P">Perempuan</button></div>
<div class="f2">
  <div><label for="f-bdate">Tanggal lahir</label><input type="text" id="f-bdate" placeholder="12-3-1950 atau sekitar 1950"><div class="hint" id="h-bdate"></div></div>
  <div><label for="f-bplace">Tempat lahir</label><input type="text" id="f-bplace"></div>
</div>
<label class="inline"><input type="checkbox" id="f-dead"> Sudah wafat</label>
<div id="deadBox">
  <div class="f2">
    <div><label for="f-ddate">Tanggal wafat</label><input type="text" id="f-ddate" placeholder="3-11-1989"><div class="hint" id="h-ddate"></div></div>
    <div><label for="f-dplace">Tempat wafat</label><input type="text" id="f-dplace"></div>
  </div>
  <label for="f-grave">Makam</label><input type="text" id="f-grave" placeholder="Nama makam dan desanya">
</div>
<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:600;min-height:32px">Gelar, nama lain, dan WhatsApp</summary>
  <div class="f2">
    <div><label for="f-pre">Gelar depan</label><input type="text" id="f-pre" placeholder="H., Dr., R."></div>
    <div><label for="f-post">Gelar belakang</label><input type="text" id="f-post" placeholder="S.Pd."></div>
  </div>
  <label for="f-alias">Nama lain atau ejaan lama</label><input type="text" id="f-alias" placeholder="Pisahkan dengan koma">
  <label for="f-wa">Nomor WhatsApp</label><input type="tel" id="f-wa" placeholder="0812…">
  <div class="hint">Hanya untuk mengirim link isi data. Tidak pernah ikut dicetak.</div>
</details>
<label for="f-cert">Kepastian data</label>
<select id="f-cert"><option value="dokumen">Ada dokumen (akta, KK, nisan)</option><option value="cerita">Dari cerita keluarga</option><option value="belum">Belum pasti, perlu dicek</option></select>
<label for="f-note">Catatan</label><textarea id="f-note" placeholder="Cerita singkat, pekerjaan, asal-usul nama"></textarea>
<p class="hint">Tersimpan otomatis. Jangan tulis NIK, nomor KK, atau data sensitif lain.</p>
</form>`;
}

function fillForm(force = false) {
  const p = P();
  if (!p) return;
  const set = (id, v) => {
    const el = $('#' + id);
    if (!el || (!force && document.activeElement === el)) return;
    if (el.type === 'checkbox') el.checked = !!v; else if (el.value !== String(v ?? '')) el.value = v ?? '';
  };
  set('f-name', p.name);
  set('f-nick', p.nick);
  set('f-order', p.order || '');
  set('f-bdate', dateInputValue(p.birth?.date, p.birth?.approx));
  set('f-bplace', p.birth?.place);
  set('f-dead', isDead(p));
  set('f-ddate', dateInputValue(p.death?.date, p.death?.approx));
  set('f-dplace', p.death?.place);
  set('f-grave', p.death?.grave);
  set('f-pre', p.pre);
  set('f-post', p.post);
  set('f-alias', (p.aliases || []).map(a => a.name).join(', '));
  set('f-wa', p.wa);
  set('f-cert', p.certainty || 'cerita');
  set('f-note', p.note);
  $$('#f-gender button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.g === p.gender)));
  $('#deadBox').hidden = !isDead(p);
  dateHint('f-bdate', 'h-bdate');
  dateHint('f-ddate', 'h-ddate');
  const ro = !canEdit();
  $$('#pnForm input, #pnForm select, #pnForm textarea, #pnForm button').forEach(el => { el.disabled = ro; });
}

function dateHint(inputId, hintId) {
  const v = $('#' + inputId).value.trim();
  const h = $('#' + hintId);
  if (!v) { h.textContent = ''; return; }
  const d = parseFlexDate(v);
  if (!d) { h.textContent = 'Format belum dikenali. Contoh: 17-8-1945, Agustus 1945, sekitar 1945.'; return; }
  const w = weton(d.date);
  h.textContent = formatDate(d.date, d.approx) + (w ? ` · ${w.text}` : '');
}

function readForm() {
  const p = P();
  const val = id => $('#' + id).value.trim();
  const bd = parseFlexDate(val('f-bdate'));
  const dd = parseFlexDate(val('f-ddate'));
  const order = parseInt(val('f-order'), 10);
  return {
    name: val('f-name') || p.name,
    nick: val('f-nick'),
    order: order >= 1 ? order : null,
    pre: val('f-pre'),
    post: val('f-post'),
    wa: val('f-wa'),
    certainty: $('#f-cert').value,
    note: $('#f-note').value.trim(),
    aliases: val('f-alias').split(',').map(s => s.trim()).filter(Boolean).map(name => ({ type: 'lain', name })),
    birth: { place: val('f-bplace'), ...(val('f-bdate') ? (bd ? { date: bd.date, approx: bd.approx } : {}) : { date: '', approx: false }) },
    death: {
      dead: $('#f-dead').checked, place: val('f-dplace'), grave: val('f-grave'),
      ...(val('f-ddate') ? (dd ? { date: dd.date, approx: dd.approx } : {}) : { date: '', approx: false }),
    },
  };
}

function commit() {
  clearTimeout(saveTimer); saveTimer = null;
  if (!cur || !P() || !canEdit()) return;
  updatePerson(cur, readForm());
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(commit, 700);
}

function personBtn(id, sub = '') {
  const p = S.data.people[id];
  return `<button type="button" class="who" data-open="${esc(id)}">${esc(displayName(p))}<small>${esc([S.num.get(id)?.num, lifeYears(p), sub].filter(Boolean).join(' · '))}</small></button>`;
}

function linkControls(link) {
  if (!link) return '';
  const ro = canEdit() ? '' : ' disabled';
  return `<select data-ltype="${esc(link.id)}" aria-label="Jenis hubungan"${ro}>${LINK_TYPES.map(t => `<option value="${t}"${link.type === t ? ' selected' : ''}>${LINK_LABEL[t]}</option>`).join('')}</select>
<label class="inline" title="Disembunyikan dari cetakan dan tampilan biasa"><input type="checkbox" data-lsecret="${esc(link.id)}"${link.secret ? ' checked' : ''}${ro}> rahasia</label>
<button type="button" class="btn sm ghost" data-unlink="${esc(link.id)}" aria-label="Lepas hubungan"${ro}>${X_ICON}</button>`;
}

function relationsHtml() {
  const links = Object.values(S.data.links);
  const parents = links.filter(l => l.child === cur && S.data.people[l.parent]);
  const kids = links.filter(l => l.parent === cur && S.data.people[l.child])
    .sort((a, b) => (S.data.people[a.child].order || 99) - (S.data.people[b.child].order || 99) || (S.data.people[a.child].birth?.date || '9').localeCompare(S.data.people[b.child].birth?.date || '9'));
  const unions = Object.values(S.data.unions).filter(u => (u.a === cur || u.b === cur) && S.data.people[u.a === cur ? u.b : u.a]).sort((a, b) => (a.order || 0) - (b.order || 0));
  const implicit = S.g.spousesOf(cur).filter(s => s.implicit);
  const ro = canEdit() ? '' : ' disabled';
  const li = (inner) => `<li>${inner}</li>`;
  const empty = t => `<li class="muted" style="border:0">${t}</li>`;
  return `
<h3>Orang tua</h3><ul class="rel-list">${parents.map(l => li(personBtn(l.parent) + linkControls(l))).join('') || empty('Belum dicatat.')}</ul>
<div class="row" style="margin-top:6px"><button type="button" class="btn sm" data-quick="ortu"${ro}>+ Orang tua</button></div>
<h3>Pasangan</h3><ul class="rel-list">${unions.map(u => {
    const other = u.a === cur ? u.b : u.a;
    return li(personBtn(other) + `<select data-ustatus="${esc(u.id)}" aria-label="Status pernikahan"${ro}><option value="menikah"${u.status !== 'cerai' ? ' selected' : ''}>Menikah</option><option value="cerai"${u.status === 'cerai' ? ' selected' : ''}>Bercerai</option></select>
<button type="button" class="btn sm ghost" data-ununion="${esc(u.id)}" aria-label="Hapus catatan pernikahan"${ro}>${X_ICON}</button>`);
  }).join('')}${implicit.map(s => li(personBtn(s.id, 'punya anak bersama') + `<button type="button" class="btn sm" data-wed="${esc(s.id)}"${ro}>Catat pernikahan</button>`)).join('')}${!unions.length && !implicit.length ? empty('Belum dicatat.') : ''}</ul>
<div class="row" style="margin-top:6px"><button type="button" class="btn sm" data-quick="pasangan"${ro}>+ Pasangan</button></div>
<h3>Anak</h3><ul class="rel-list">${kids.map(l => li(personBtn(l.child) + linkControls(l))).join('') || empty('Belum dicatat.')}</ul>
<div class="row" style="margin-top:6px"><button type="button" class="btn sm" data-quick="anak"${ro}>+ Anak</button></div>`;
}

function calendarHtml() {
  const p = P();
  const out = [];
  const bd = p.birth?.date || '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(bd)) {
    out.push(`<dl class="facts"><dt>Weton lahir</dt><dd>${esc(weton(bd).text)}</dd>${hijriText(bd) ? `<dt>Hijriah</dt><dd>≈ ${esc(hijriText(bd))}</dd><dt>Jawa</dt><dd>≈ ${esc(jawaText(bd))}</dd>` : ''}</dl>`);
  } else if (!isDead(p) || bd) {
    out.push(`<p class="muted">Isi tanggal lahir lengkap untuk melihat weton.${bd.length === 4 ? ' Kalau yang diingat keluarga hanya wetonnya, coba alat tebak tanggal di bawah.' : ''}</p>`);
    if (bd.length === 4 || !bd) out.push(wetonFinderHtml(bd));
  }
  const dd = p.death?.date || '';
  if (isDead(p) && /^\d{4}-\d{2}-\d{2}$/.test(dd)) {
    const countDay1 = S.data.meta.countDeathDay !== false;
    const today = todayLocal();
    const rows = selamatan(dd, countDay1).map(s => `<tr${s.iso < today ? ' class="muted"' : ''}><td>${esc(s.nama)}<br><small>${esc(s.ket)}</small></td><td>${esc(formatDate(s.iso))}<br><small>${esc(weton(s.iso)?.text || '')}</small></td></tr>`).join('');
    const h = nextHaul(dd, today);
    out.push(`<dl class="facts"><dt>Wafat</dt><dd>${esc(weton(dd).text)}${hijriText(dd) ? `, ≈ ${esc(hijriText(dd))}` : ''}</dd>${h ? `<dt>Haul berikutnya</dt><dd>≈ ${esc(formatDate(h.iso))} (ke-${h.ke})</dd>` : ''}</dl>
<details><summary style="cursor:pointer;font-weight:600;min-height:32px">Jadwal selamatan</summary><table class="list" style="margin-top:6px">${rows}</table>
<p class="hint">${countDay1 ? 'Hari wafat dihitung hari ke-1.' : 'Hari wafat tidak dihitung.'} Mendhak dan haul mengikuti kalender Hijriah/Jawa, jadi hanya perkiraan. Pastikan ke sesepuh atau kalender setempat.</p></details>`);
  }
  return out.join('');
}

function wetonFinderHtml(bd) {
  const y = bd ? +bd : '';
  return `<details><summary style="cursor:pointer;font-weight:600;min-height:32px">Tebak tanggal lahir dari weton</summary>
<div class="f2">
<div><label for="wf-h">Hari</label><select id="wf-h">${HARI.map((h, i) => `<option value="${i}">${h}</option>`).join('')}</select></div>
<div><label for="wf-p">Pasaran</label><select id="wf-p">${PASARAN.map((h, i) => `<option value="${i}">${h}</option>`).join('')}</select></div>
<div><label for="wf-s">Bulan Jawa (kalau ingat)</label><select id="wf-s"><option value="">Tidak tahu</option>${SASI.map((h, i) => `<option value="${i + 1}">${h}</option>`).join('')}</select></div>
<div><label for="wf-y">Kira-kira tahun</label><input type="number" id="wf-y" value="${esc(y)}" placeholder="1950" inputmode="numeric"></div>
</div>
<div class="row" style="margin-top:8px"><button type="button" class="btn sm" id="wf-go">Cari tanggal</button></div>
<div id="wf-out"></div></details>`;
}

function render() {
  const el = $('#panel');
  const p = P();
  if (!p) { closePanel(); return; }
  el.innerHTML = `<header><div><h2 id="pnName"></h2><div class="meta" id="pnMeta"></div></div>
<button type="button" class="btn ghost x" id="pnClose" aria-label="Tutup panel">${X_ICON}</button></header>
<div class="body" id="pnBody">
<div class="row" style="margin-top:12px">
  <button type="button" class="btn sm" id="pnEgo"></button>
  <a class="btn sm" href="#panggilan" id="pnRelate">Manggilnya apa?</a>
</div>
${formHtml()}
<div id="pnRels"></div>
<div id="pnQuick"></div>
<h3>Kalender</h3><div id="pnCal"></div>
<h3>Lainnya</h3><div id="pnMore"></div>
</div>`;
  fillForm(true);
  refreshParts();
  bindForm();
}

function moreHtml() {
  const ro = canEdit() ? '' : ' disabled';
  const isRoot = S.data.meta.rootId === cur;
  const p = P();
  const base = (S.data.meta.appUrl || '').trim().replace(/#.*$/, '');
  const wa = normalizeWa(p.wa);
  const link = base ? base + inviteHash(cur, S.data.meta.adminWa) : '';
  const msg = link ? `Halo ${p.nick || p.name}, aku sedang merapikan silsilah ${S.data.meta.trahName || 'keluarga'}. Boleh minta tolong isi data keluargamu (pasangan dan anak) lewat link ini? Isinya nanti terkirim ke aku lewat WhatsApp.\n${link}` : '';
  return `<div class="row">
${isRoot ? '<span class="tag ok">Cikal bakal pohon</span>' : `<button type="button" class="btn sm" id="pnRoot"${ro}>Jadikan cikal bakal</button>`}
${link ? `<a class="btn sm" href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Minta isi data via WA</a><button type="button" class="btn sm" id="pnCopyInv">Salin pesan undangan</button>` : ''}
<button type="button" class="btn sm danger" id="pnDel"${ro}>Hapus orang ini</button>
</div>${link ? '' : '<p class="hint">Untuk mengirim link isi data, isi dulu alamat web aplikasi di menu Data.</p>'}
<p class="hint">Dibuat ${esc(new Date(p.createdAt || Date.now()).toLocaleDateString('id-ID'))}. Kepastian: ${esc({ dokumen: 'ada dokumen', cerita: 'cerita keluarga', belum: 'belum pasti' }[p.certainty] || 'cerita keluarga')}.</p>`;
}

function refreshParts() {
  const p = P();
  $('#pnName').textContent = displayName(p);
  $('#pnMeta').textContent = metaLine();
  $('#pnEgo').textContent = S.ego === cur ? 'Bukan saya' : 'Ini saya';
  $('#pnRels').innerHTML = relationsHtml();
  $('#pnCal').innerHTML = calendarHtml();
  $('#pnMore').innerHTML = moreHtml();
  bindParts();
}

function bindForm() {
  const form = $('#pnForm');
  form.addEventListener('input', e => {
    if (e.target.id === 'f-bdate') dateHint('f-bdate', 'h-bdate');
    if (e.target.id === 'f-ddate') dateHint('f-ddate', 'h-ddate');
    if (e.target.id === 'f-dead') $('#deadBox').hidden = !e.target.checked;
    scheduleSave();
  });
  form.addEventListener('change', commit);
  form.addEventListener('submit', e => { e.preventDefault(); commit(); });
  $$('#f-gender button').forEach(b => b.onclick = () => {
    if (!canEdit()) return;
    commit();
    updatePerson(cur, { gender: P().gender === b.dataset.g ? '' : b.dataset.g });
  });
  $('#pnClose').onclick = closePanel;
  $('#pnEgo').onclick = () => { setEgo(S.ego === cur ? null : cur); hooks.changed?.(); toast(S.ego ? 'Sebutan di kartu sekarang dari sudut pandang orang ini.' : 'Pilihan “Saya” dihapus.'); };
  $('#pnRelate').onclick = () => { if (!S.ego || S.ego === cur) { S.other = null; } else S.other = cur; };
}

function bindParts() {
  const body = $('#pnBody');
  $$('[data-open]', body).forEach(b => b.onclick = () => openPanel(b.dataset.open));
  $$('[data-ltype]', body).forEach(s => s.onchange = () => { const l = S.data.links[s.dataset.ltype]; if (l) S.store.put('links', { ...l, type: s.value }); });
  $$('[data-lsecret]', body).forEach(c => c.onchange = () => { const l = S.data.links[c.dataset.lsecret]; if (l) S.store.put('links', { ...l, secret: c.checked }); });
  $$('[data-unlink]', body).forEach(b => b.onclick = async () => {
    const l = S.data.links[b.dataset.unlink];
    if (!l) return;
    const ok = await ask({ title: 'Lepas hubungan ini?', body: `${displayName(S.data.people[l.parent])} tidak lagi tercatat sebagai orang tua ${displayName(S.data.people[l.child])}. Orangnya tidak dihapus.`, ok: 'Lepas', danger: true });
    if (ok) S.store.del('links', l.id);
  });
  $$('[data-ustatus]', body).forEach(s => s.onchange = () => { const u = S.data.unions[s.dataset.ustatus]; if (u) S.store.put('unions', { ...u, status: s.value }); });
  $$('[data-ununion]', body).forEach(b => b.onclick = async () => {
    const u = S.data.unions[b.dataset.ununion];
    if (!u) return;
    const ok = await ask({ title: 'Hapus catatan pernikahan?', body: 'Kedua orangnya tetap ada. Kalau mereka punya anak bersama, aplikasi tetap menganggap mereka pasangan.', ok: 'Hapus', danger: true });
    if (ok) S.store.del('unions', u.id);
  });
  $$('[data-wed]', body).forEach(b => b.onclick = () => { const r = addUnion(cur, b.dataset.wed); if (r.error) toast(r.error, { err: true }); });
  $$('[data-quick]', body).forEach(b => b.onclick = () => openQuick(b.dataset.quick));
  const root = $('#pnRoot');
  if (root) root.onclick = () => { S.store.setMeta({ rootId: cur }); S.tree.fitted = false; toast('Pohon sekarang digambar dari orang ini.'); };
  const cp = $('#pnCopyInv');
  if (cp) cp.onclick = () => {
    const p = P();
    const base = (S.data.meta.appUrl || '').trim().replace(/#.*$/, '');
    copyText(`Halo ${p.nick || p.name}, aku sedang merapikan silsilah ${S.data.meta.trahName || 'keluarga'}. Boleh minta tolong isi data keluargamu (pasangan dan anak) lewat link ini? Isinya nanti terkirim ke aku lewat WhatsApp.\n${base + inviteHash(cur, S.data.meta.adminWa)}`, 'Pesan undangan tersalin.');
  };
  $('#pnDel').onclick = async () => {
    const p = P();
    const ok = await ask({ title: `Hapus ${displayName(p)}?`, body: 'Orang ini beserta semua hubungan orang tua, anak, dan pernikahannya akan dihapus. Anak-anaknya tetap ada.', ok: 'Hapus', danger: true });
    if (ok) { removePerson(cur); closePanel(); toast('Sudah dihapus.'); }
  };
  const go = $('#wf-go');
  if (go) go.onclick = () => {
    const y = parseInt($('#wf-y').value, 10);
    const out = $('#wf-out');
    if (!(y > 1600 && y < 2200)) { out.innerHTML = '<p class="hint">Isi perkiraan tahun dulu.</p>'; return; }
    const xs = findWetonDates({ hari: +$('#wf-h').value, pasaran: +$('#wf-p').value, sasi: $('#wf-s').value ? +$('#wf-s').value : null, fromYear: y - 1, toYear: y + 1, limit: 40 });
    out.innerHTML = xs.length ? `<p class="hint">${xs.length} tanggal cocok dalam ±1 tahun. Ketuk untuk memakai.</p><div class="row">${xs.map(d => `<button type="button" class="btn sm" data-wf="${d}">${esc(formatDate(d))}</button>`).join('')}</div>` : '<p class="hint">Tidak ada yang cocok.</p>';
    $$('[data-wf]', out).forEach(b => b.onclick = () => { if (canEdit()) updatePerson(cur, { birth: { date: b.dataset.wf, approx: false } }); });
  };
}

function quickHtml(kind) {
  const p = P();
  const og = p.gender === 'L' ? 'P' : p.gender === 'P' ? 'L' : '';
  const spouses = S.g.spousesOf(cur);
  const co = defaultCoParent(cur);
  const title = { anak: `Tambah anak ${p.nick || p.name}`, pasangan: `Tambah pasangan ${p.nick || p.name}`, ortu: `Tambah orang tua ${p.nick || p.name}` }[kind];
  return `<div class="quick" id="quickBox"><div class="row" style="justify-content:space-between"><b>${esc(title)}</b><button type="button" class="btn sm ghost" id="qClose" aria-label="Tutup">${X_ICON}</button></div>
<form id="qForm" autocomplete="off">
<label for="q-name">Nama</label><input type="text" id="q-name" required>
<div class="row" style="margin-top:8px">
  <div class="seg" id="q-g" role="group" aria-label="Jenis kelamin"><button type="button" data-g="L" aria-pressed="${kind === 'pasangan' && og === 'L'}">Laki-laki</button><button type="button" data-g="P" aria-pressed="${kind === 'pasangan' && og === 'P'}">Perempuan</button></div>
</div>
${kind === 'anak' ? `<label for="q-bdate">Tanggal lahir (boleh kosong)</label><input type="text" id="q-bdate" placeholder="sekitar 1975">
${spouses.length ? `<label for="q-co">Orang tua satunya</label><select id="q-co"><option value="">Tidak dicatat</option>${spouses.map(s => `<option value="${esc(s.id)}"${s.id === co ? ' selected' : ''}>${esc(displayName(S.data.people[s.id]))}</option>`).join('')}</select>` : ''}
<label for="q-type">Jenis hubungan</label><select id="q-type">${LINK_TYPES.map(t => `<option value="${t}">${LINK_LABEL[t]}</option>`).join('')}</select>` : ''}
${kind === 'ortu' ? `<label for="q-type">Jenis hubungan</label><select id="q-type">${LINK_TYPES.map(t => `<option value="${t}">${LINK_LABEL[t]}</option>`).join('')}</select>` : ''}
<div class="row" style="margin-top:10px"><button class="btn pri" type="submit">Tambahkan</button></div>
</form>
<div class="search" style="margin-top:12px"><label for="q-pick">Atau sambungkan dengan orang yang sudah ada</label><input type="search" id="q-pick" placeholder="Cari nama" autocomplete="off"><div class="sugg" hidden></div></div>
</div>`;
}

function openQuick(kind) {
  if (!canEdit()) return;
  commit();
  quick = kind;
  const box = $('#pnQuick');
  box.innerHTML = quickHtml(kind);
  let g = $('#q-g [aria-pressed=true]')?.dataset.g || '';
  $$('#q-g button').forEach(b => b.onclick = () => { g = g === b.dataset.g ? '' : b.dataset.g; $$('#q-g button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.g === g))); });
  $('#qClose').onclick = () => { quick = null; box.innerHTML = ''; };
  const connect = (other) => {
    let r;
    if (kind === 'anak') {
      r = addLink(cur, other, $('#q-type')?.value || 'kandung');
      const co = $('#q-co')?.value;
      if (!r.error && co && !S.g.parentsOf(other).some(x => x.id === co)) addLink(co, other, $('#q-type')?.value || 'kandung');
    } else if (kind === 'ortu') r = addLink(other, cur, $('#q-type')?.value || 'kandung');
    else r = addUnion(cur, other);
    if (r.error) toast(r.error, { err: true });
    return !r.error;
  };
  $('#qForm').onsubmit = e => {
    e.preventDefault();
    const name = $('#q-name').value.trim();
    if (!name) return;
    const fields = { name, gender: g };
    if (kind === 'anak') {
      fields.order = nextOrder(cur);
      const d = parseFlexDate($('#q-bdate').value);
      if (d) fields.birth = { date: d.date, approx: d.approx, place: '' };
    }
    const id = addPerson(fields);
    if (!id) return;
    if (connect(id)) toast(`${name} ditambahkan.`);
    $('#q-name').value = '';
    if ($('#q-bdate')) $('#q-bdate').value = '';
    $('#q-name').focus();
  };
  attachPicker($('#q-pick'), {
    filter: p => p.id !== cur,
    onPick: (id, input) => { input.value = ''; if (connect(id)) toast('Tersambung.'); },
  });
  $('#q-name').focus();
  box.scrollIntoView({ block: 'nearest' });
}

export function openPanel(id, { noFocus = false } = {}) {
  if (!S.data.people[id]) return;
  if (cur && cur !== id) commit();
  cur = id;
  S.sel = id;
  quick = null;
  const el = $('#panel');
  el.hidden = false;
  render();
  hooks.changed?.({ panelOnly: true });
  if (!noFocus) $('#pnClose').focus();
}

export function closePanel() {
  if (cur) commit();
  cur = null;
  S.sel = null;
  quick = null;
  $('#panel').hidden = true;
  $('#panel').innerHTML = '';
  hooks.changed?.({ panelOnly: true });
}

// Dipanggil setiap data berubah: tambal bagian panel tanpa mengganggu kolom yang sedang diketik.
export function refreshPanel() {
  if (!cur) return;
  if (!P()) { closePanel(); return; }
  if (!$('#pnForm')) { render(); return; }
  fillForm();
  const active = document.activeElement;
  const inParts = active && ($('#pnRels')?.contains(active) || $('#pnMore')?.contains(active) || $('#pnCal')?.contains(active));
  if (!inParts || active.tagName === 'BUTTON' || active.tagName === 'SELECT') {
    $('#pnName').textContent = displayName(P());
    $('#pnMeta').textContent = metaLine();
    $('#pnEgo').textContent = S.ego === cur ? 'Bukan saya' : 'Ini saya';
    $('#pnRels').innerHTML = relationsHtml();
    if (!$('#pnCal').contains(active)) $('#pnCal').innerHTML = calendarHtml();
    $('#pnMore').innerHTML = moreHtml();
    bindParts();
  }
}

export function panelOpenId() { return cur; }
export function flushPanel() { if (saveTimer) commit(); }

export function initPanel(h) {
  hooks = h;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && cur && $('#dialog').hidden && !e.target.closest('.search')) closePanel(); });
  void label; void quick;
}
