// Form isi data untuk kerabat. Tidak menyimpan apa pun di server: hasilnya pesan WhatsApp berisi kode.

import { esc, uid } from './util.js';
import { makePayload, composeMessage, parseInviteHash } from './intake.js';
import { S, canEdit } from './state.js';
import { $, $$, toast, copyText } from './ui.js';
import { lsGet, lsSet, lsDel } from './store.js';
import { inviteQuery } from './links.js';

let draft = null;
let route = { anchor: '', wa: '', trah: '', nama: '' };
const blank = () => ({ self: { n: '', k: '', g: '', b: '', bp: '' }, f: '', m: '', p: [{ n: '', b: '', d: false }], c: [{ n: '', g: '', b: '', d: false }], t: '', ok: false });

export const isiState = () => draft;
export function setIsiState(d) { if (d && d.self) draft = d; }
const saveDraft = () => lsSet('silsilah.isi', JSON.stringify(draft));

function rowsHtml(kind) {
  const list = draft[kind];
  return list.map((x, i) => kind === 'p'
    ? `<div class="kid" data-row="p" data-i="${i}">
<div class="nm"><label for="isi-p${i}n">Nama suami/istri</label><input type="text" id="isi-p${i}n" data-k="n" value="${esc(x.n)}"></div>
<div><label for="isi-p${i}b">Tanggal lahir</label><input type="text" id="isi-p${i}b" data-k="b" value="${esc(x.b)}" placeholder="sekitar 1975"></div>
<div><label class="inline" style="margin-top:22px"><input type="checkbox" id="isi-p${i}d" data-k="d"${x.d ? ' checked' : ''}> Sudah wafat</label></div>
<div><button type="button" class="btn sm ghost" data-del="p" data-i="${i}" aria-label="Hapus baris">Hapus</button></div></div>`
    : `<div class="kid" data-row="c" data-i="${i}">
<div class="nm"><label for="isi-c${i}n">Nama anak ke-${i + 1}</label><input type="text" id="isi-c${i}n" data-k="n" value="${esc(x.n)}"></div>
<div><label for="isi-c${i}g">L/P</label><select id="isi-c${i}g" data-k="g"><option value="">-</option><option value="L"${x.g === 'L' ? ' selected' : ''}>L</option><option value="P"${x.g === 'P' ? ' selected' : ''}>P</option></select></div>
<div><label for="isi-c${i}b">Tanggal lahir</label><input type="text" id="isi-c${i}b" data-k="b" value="${esc(x.b)}" placeholder="12-3-2005"></div>
<div><button type="button" class="btn sm ghost" data-del="c" data-i="${i}" aria-label="Hapus baris">Hapus</button></div>
<label class="inline" style="grid-column:1/-1;margin:0"><input type="checkbox" id="isi-c${i}d" data-k="d"${x.d ? ' checked' : ''}> Sudah wafat</label></div>`).join('');
}

export function renderIsi(hash) {
  route = { ...(parseInviteHash(hash) || { anchor: '', wa: '' }), ...inviteQuery(location.search) };
  if (!draft) { try { draft = JSON.parse(lsGet('silsilah.isi') || 'null'); } catch { draft = null; } }
  if (!draft || !draft.self) draft = blank();
  // Link pribadi membawa nama orang yang dituju: isikan kalau form masih kosong.
  if (route.nama && !draft.self.n) draft.self.n = route.nama;
  const s = draft.self;
  const trah = S.data.meta.trahName || route.trah;
  const forWho = route.anchor && route.nama ? ` Link ini dikirim pengelola silsilah untuk ${esc(route.nama)}; kalau kamu orang lain, ganti namanya.` : route.anchor ? ' Link ini khusus untukmu dari pengelola silsilah.' : '';
  $('#isiPage').innerHTML = `<h1>Isi data keluarga${trah ? `<small class="trah">${esc(trah)}</small>` : ''}</h1>
<p class="lead">Isian ini akan dikirim lewat WhatsApp ke pengelola silsilah keluargamu. Aplikasi ini tidak mengirim atau menyimpan isianmu ke server mana pun.${forWho}</p>
<form id="isiForm" autocomplete="off" novalidate>
<fieldset><legend>Data diri</legend>
  <label for="isi-n">Nama lengkap</label><input type="text" id="isi-n" value="${esc(s.n)}" required>
  <div class="f2">
    <div><label for="isi-k">Nama panggilan</label><input type="text" id="isi-k" value="${esc(s.k)}"></div>
    <div><label for="isi-g">Jenis kelamin</label><select id="isi-g"><option value="">Pilih</option><option value="L"${s.g === 'L' ? ' selected' : ''}>Laki-laki</option><option value="P"${s.g === 'P' ? ' selected' : ''}>Perempuan</option></select></div>
    <div><label for="isi-b">Tanggal lahir</label><input type="text" id="isi-b" value="${esc(s.b)}" placeholder="17-8-1975 atau sekitar 1975"></div>
    <div><label for="isi-bp">Tempat lahir</label><input type="text" id="isi-bp" value="${esc(s.bp)}"></div>
  </div>
</fieldset>
<fieldset><legend>Orang tua</legend>
  <p class="hint">Membantu pengelola menemukan posisimu di pohon.</p>
  <div class="f2">
    <div><label for="isi-f">Nama ayah</label><input type="text" id="isi-f" value="${esc(draft.f)}"></div>
    <div><label for="isi-m">Nama ibu</label><input type="text" id="isi-m" value="${esc(draft.m)}"></div>
  </div>
</fieldset>
<fieldset><legend>Suami atau istri</legend><div id="isiP">${rowsHtml('p')}</div>
  <button type="button" class="btn sm" data-add="p" style="margin-top:8px">+ Tambah pasangan</button></fieldset>
<fieldset><legend>Anak, urut dari yang tertua</legend><div id="isiC">${rowsHtml('c')}</div>
  <button type="button" class="btn sm" data-add="c" style="margin-top:8px">+ Tambah anak</button></fieldset>
<label for="isi-t">Catatan untuk pengelola (boleh kosong)</label><textarea id="isi-t" placeholder="Misalnya: anak kedua kami sudah menikah, datanya menyusul">${esc(draft.t)}</textarea>
<label class="inline" style="margin-top:16px"><input type="checkbox" id="isi-ok"${draft.ok ? ' checked' : ''}> Saya setuju data di atas dicatat dalam silsilah keluarga, dan anggota keluarga yang datanya saya tulis sudah tahu.</label>
<p class="hint">Jangan tulis NIK, nomor KK, alamat rumah, atau data sensitif lain.</p>
<p class="callout warn" id="isiErr" hidden></p>
<div class="row" style="margin-top:12px"><button type="submit" class="btn acc">Siapkan pesan WhatsApp</button><button type="button" class="btn ghost" id="isiReset">Kosongkan form</button></div>
</form>
<div id="isiOut" class="sec"></div>`;
  bind();
}

function bind() {
  const form = $('#isiForm');
  const map = { 'isi-n': ['self', 'n'], 'isi-k': ['self', 'k'], 'isi-g': ['self', 'g'], 'isi-b': ['self', 'b'], 'isi-bp': ['self', 'bp'], 'isi-f': ['f'], 'isi-m': ['m'], 'isi-t': ['t'] };
  form.addEventListener('input', e => {
    const t = e.target;
    const row = t.closest('[data-row]');
    if (row) {
      const item = draft[row.dataset.row][+row.dataset.i];
      if (item) item[t.dataset.k] = t.type === 'checkbox' ? t.checked : t.value;
    } else if (map[t.id]) {
      const [a, b] = map[t.id];
      if (b) draft[a][b] = t.value; else draft[a] = t.value;
    } else if (t.id === 'isi-ok') draft.ok = t.checked;
    saveDraft();
  });
  form.addEventListener('change', e => { if (e.target.id === 'isi-ok') { draft.ok = e.target.checked; saveDraft(); } });
  form.addEventListener('click', e => {
    const add = e.target.closest('[data-add]');
    const del = e.target.closest('[data-del]');
    if (add) {
      const k = add.dataset.add;
      draft[k].push(k === 'p' ? { n: '', b: '', d: false } : { n: '', g: '', b: '', d: false });
      $(k === 'p' ? '#isiP' : '#isiC').innerHTML = rowsHtml(k);
      $(`#isi-${k}${draft[k].length - 1}n`)?.focus();
      saveDraft();
    } else if (del) {
      const k = del.dataset.del;
      draft[k].splice(+del.dataset.i, 1);
      $(k === 'p' ? '#isiP' : '#isiC').innerHTML = rowsHtml(k);
      saveDraft();
    }
  });
  $('#isiReset').onclick = () => { draft = blank(); lsDel('silsilah.isi'); renderIsi(location.hash); toast('Form dikosongkan.'); };
  form.addEventListener('submit', e => {
    e.preventDefault();
    const err = $('#isiErr');
    const problems = [];
    if (!draft.self.n.trim()) problems.push('Nama lengkap wajib diisi.');
    if (!draft.ok) problems.push('Centang persetujuan dulu sebelum mengirim.');
    if (problems.length) { err.textContent = problems.join(' '); err.hidden = false; return; }
    err.hidden = true;
    let payload;
    try {
      payload = makePayload({
        anchor: route.anchor, self: draft.self, father: draft.f, mother: draft.m,
        spouses: draft.p, children: draft.c, note: draft.t, consent: draft.ok,
      });
    } catch (x) { err.textContent = x.message; err.hidden = false; return; }
    const msg = composeMessage(payload, S.data.meta.trahName || route.trah);
    const out = $('#isiOut');
    const adminHere = canEdit() && Object.keys(S.data.people).length > 0;
    out.innerHTML = `<div class="box"><h2>Pesan siap dikirim</h2>
<p>Tekan tombol hijau. WhatsApp akan terbuka dengan pesan ini${route.wa ? ' dan nomor pengelola sudah terisi' : '; pilih kontak pengelola silsilah keluargamu'}, lalu tekan kirim.</p>
<div class="msg" id="isiMsg"></div>
<div class="row" style="margin-top:12px"><a class="btn pri" href="https://wa.me/${route.wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Kirim lewat WhatsApp</a><button type="button" class="btn" id="isiCopy">Salin pesan</button>${adminHere ? '<button type="button" class="btn" id="isiDirect">Masukkan langsung ke Kiriman</button>' : ''}</div>
<p class="hint">Kalau WhatsApp tidak terbuka, salin pesan lalu tempel sendiri di chat. Setelah terkirim, kamu boleh mengosongkan form.</p></div>`;
    $('#isiMsg').textContent = msg;
    $('#isiCopy').onclick = () => copyText(msg, 'Pesan tersalin. Tempel di chat WhatsApp pengelola.');
    const direct = $('#isiDirect');
    if (direct) direct.onclick = () => {
      S.store.put('inbox', { id: uid(), receivedAt: Date.now(), status: 'baru', payload });
      toast('Masuk ke antrean Kiriman.');
      draft = blank(); lsDel('silsilah.isi');
      location.hash = '#kiriman';
    };
    out.scrollIntoView({ block: 'start' });
  });
}
