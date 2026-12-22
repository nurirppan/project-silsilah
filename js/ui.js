// Bantuan DOM: dialog di dalam halaman, toast, pemilih orang, unduh berkas, salin teks.

import { esc } from './util.js';
import { searchScore } from './names.js';
import { displayName, lifeYears } from './model.js';
import { S } from './state.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const inClaude = () => typeof window.claude?.use === 'function';

export function toast(msg, { err = false, ms = 3600 } = {}) {
  const d = document.createElement('div');
  d.textContent = msg;
  if (err) d.className = 'err';
  const box = $('#toast');
  box.append(d);
  while (box.children.length > 2) box.firstElementChild.remove();
  setTimeout(() => d.remove(), ms);
}

// Pengganti confirm(): dialog di dalam halaman. typeToConfirm meminta pengguna mengetik kata tertentu.
export function ask({ title, body = '', ok = 'Ya', cancel = 'Batal', danger = false, typeToConfirm = '' }) {
  return new Promise(resolve => {
    const dlg = $('#dialog'), box = $('#dialogIn');
    const prev = document.activeElement;
    box.innerHTML = `<h2 id="dlgTitle"></h2><p class="muted" id="dlgBody"></p>
${typeToConfirm ? `<label for="dlgIn">Ketik <b>${esc(typeToConfirm)}</b> untuk melanjutkan</label><input type="text" id="dlgIn" autocomplete="off">` : ''}
<div class="row"><button class="btn" type="button" data-r="0"></button><button class="btn ${danger ? 'danger' : 'pri'}" type="button" data-r="1"></button></div>`;
    $('#dlgTitle', box).textContent = title;
    $('#dlgBody', box).textContent = body;
    const [bNo, bOk] = $$('button', box);
    bNo.textContent = cancel; bOk.textContent = ok;
    const inp = $('#dlgIn', box);
    if (inp) { bOk.disabled = true; inp.addEventListener('input', () => { bOk.disabled = inp.value.trim().toUpperCase() !== typeToConfirm.toUpperCase(); }); }
    const close = r => { dlg.hidden = true; dlg.removeEventListener('keydown', key); prev?.focus?.(); resolve(r); };
    const key = e => { if (e.key === 'Escape') close(false); };
    bNo.onclick = () => close(false);
    bOk.onclick = () => close(true);
    dlg.onclick = e => { if (e.target === dlg) close(false); };
    dlg.addEventListener('keydown', key);
    dlg.hidden = false;
    (inp || bOk).focus();
  });
}

export function findPeople(q, { filter, max = 8 } = {}) {
  const res = [];
  for (const p of Object.values(S.data.people)) {
    if (filter && !filter(p)) continue;
    const s = searchScore(q, [p.name, p.nick, displayName(p), ...(p.aliases || []).map(a => a.name)]);
    if (s >= 0.55) res.push([s, p]);
  }
  res.sort((a, b) => b[0] - a[0] || (a[1].name || '').localeCompare(b[1].name || ''));
  return res.slice(0, max).map(x => x[1]);
}

function suggestionHtml(p) {
  const n = S.num.get(p.id);
  const yrs = lifeYears(p);
  return `<button type="button" role="option" data-id="${esc(p.id)}"><span>${esc(displayName(p))}${p.nick ? ` <small>(${esc(p.nick)})</small>` : ''}</span><small>${esc([n?.num, yrs].filter(Boolean).join(' · '))}</small></button>`;
}

// Kotak pencarian orang dengan saran. Elemen .sugg harus bersaudara dengan input.
export function attachPicker(input, { onPick, filter, extra } = {}) {
  const box = input.parentElement.querySelector('.sugg');
  let items = [], idx = -1;
  const hide = () => { box.hidden = true; idx = -1; input.setAttribute('aria-expanded', 'false'); };
  const show = () => {
    const q = input.value.trim();
    if (!q) { hide(); return; }
    items = findPeople(q, { filter });
    const ex = extra?.(q) || '';
    if (!items.length && !ex) { box.innerHTML = '<div class="hint" style="padding:10px">Tidak ketemu. Coba ejaan lain atau nama panggilan.</div>'; box.hidden = false; return; }
    box.innerHTML = items.map(suggestionHtml).join('') + ex;
    idx = -1;
    box.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  };
  const mark = () => $$('button', box).forEach((b, i) => b.setAttribute('aria-selected', String(i === idx)));
  const choose = id => { hide(); onPick?.(id, input); };
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.addEventListener('input', show);
  input.addEventListener('focus', () => { if (input.value.trim()) show(); });
  input.addEventListener('keydown', e => {
    const btns = $$('button', box);
    if (e.key === 'ArrowDown' && btns.length) { e.preventDefault(); if (box.hidden) show(); idx = Math.min(btns.length - 1, idx + 1); mark(); }
    else if (e.key === 'ArrowUp' && btns.length) { e.preventDefault(); idx = Math.max(0, idx - 1); mark(); }
    else if (e.key === 'Enter') { e.preventDefault(); const b = btns[idx >= 0 ? idx : 0]; if (b && !box.hidden) b.click(); }
    else if (e.key === 'Escape') hide();
  });
  input.addEventListener('blur', () => setTimeout(hide, 180));
  box.addEventListener('mousedown', e => e.preventDefault());
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.id) choose(b.dataset.id);
    else if (b.dataset.act) { hide(); onPick?.(null, input, b.dataset.act); }
  });
  return { hide, refresh: show };
}

let dlPromise = null;
export function downloadsCap() {
  if (!inClaude()) return Promise.resolve(null);
  if (!dlPromise) dlPromise = Promise.resolve(window.claude.use('downloads')).catch(() => null);
  return dlPromise;
}

// Simpan berkas: lewat kemampuan unduhan Claude, atau unduhan biasa kalau aplikasi dibuka sendiri.
export async function saveFile(filename, data, mime = 'application/octet-stream') {
  if (inClaude()) {
    const dl = await downloadsCap();
    if (!dl) { toast('Unduhan tidak tersedia di tampilan ini. Buka artifact di browser lalu coba lagi.', { err: true }); return false; }
    try {
      await dl.save({ filename, data });
      return true;
    } catch (e) {
      const code = e?.code || 'unavailable';
      if (code === 'declined') toast('Unduhan dibatalkan.');
      else if (code === 'rate_limited') toast('Masih ada jendela unduhan yang terbuka. Coba lagi sebentar.', { err: true });
      else if (code === 'host_unavailable') toast('Aplikasi ini tidak bisa menyimpan berkas. Buka artifact di browser komputer.', { err: true });
      else toast('Unduhan gagal (' + code + ').', { err: true });
      return false;
    }
  }
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}

// Harus dipanggil dari handler klik.
export async function copyText(text, okMsg = 'Tersalin.') {
  try {
    await navigator.clipboard.writeText(text);
    toast(okMsg);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.append(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    toast(ok ? okMsg : 'Tidak bisa menyalin otomatis. Pilih teksnya lalu salin manual.', { err: !ok });
    return ok;
  }
}

export function readFileText(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}
