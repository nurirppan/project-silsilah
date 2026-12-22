// Alamat web aplikasi dan link yang dibagikan ke kerabat (form isi data, QR name tag).

import { inviteHash } from './intake.js';

// Alamat GitHub Pages proyek ini. Dipakai kalau aplikasi dibuka di Claude dan alamat di menu Data kosong.
export const PUBLIC_APP_URL = 'https://nurirppan.github.io/project-silsilah/';

const clean = u => String(u || '').trim().replace(/#.*$/, '');

// Urutan: isian "Alamat web aplikasi" di menu Data, lalu alamat halaman ini kalau dibuka di web biasa,
// lalu alamat GitHub Pages bawaan.
export function appBase(meta, { loc = globalThis.location, inClaude = false } = {}) {
  const set = clean(meta?.appUrl);
  if (/^https?:\/\/[^\s]+$/i.test(set)) return set;
  if (!inClaude && loc && /^https?:$/.test(loc.protocol || '')) return loc.origin + loc.pathname;
  return PUBLIC_APP_URL;
}

// true kalau link memakai alamat bawaan karena belum ada alamat sendiri.
export function usingDefaultBase(meta, opts = {}) {
  return appBase(meta, opts) === PUBLIC_APP_URL && !clean(meta?.appUrl);
}

// Link form isi data. Nama trah dan nama orang ikut di alamat supaya form bisa menyapa dengan benar
// walau dibuka di HP kerabat yang tidak punya data silsilahnya.
export function inviteUrl(base, { anchor = '', wa = '', trah = '', nama = '' } = {}) {
  const q = new URLSearchParams();
  const t = String(trah || '').trim().slice(0, 80);
  const n = String(nama || '').trim().slice(0, 80);
  if (t) q.set('trah', t);
  if (n) q.set('nama', n);
  const qs = q.toString();
  return clean(base).replace(/\?.*$/, '') + (qs ? '?' + qs : '') + inviteHash(anchor, wa);
}

// Kebalikan inviteUrl: baca nama trah dan nama orang dari bagian ?… alamat.
export function inviteQuery(search) {
  let q;
  try { q = new URLSearchParams(String(search || '')); } catch { return { trah: '', nama: '' }; }
  const get = k => (q.get(k) || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
  return { trah: get('trah'), nama: get('nama') };
}

// Mode demo: alamat berisi ?demo (hanya di luar Claude).
export function isDemoUrl(search) {
  try { return new URLSearchParams(String(search || '')).has('demo'); } catch { return false; }
}
