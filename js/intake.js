// Kiriman data lewat WhatsApp tanpa server.
// Kerabat mengisi form -> aplikasi menyusun pesan WA yang mudah dibaca + satu baris kode.
// Admin menempelkan pesan itu ke aplikasi -> kode dibaca -> ditinjau -> disetujui.

import { formatDate, parseFlexDate } from './util.js';
import { similarity } from './names.js';
import { displayName } from './model.js';

const PREFIX = 'SILSILAH:v1:';
const SUFFIX = ':END';

function b64encode(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function b64decode(s) {
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

const clip = (v, n) => String(v ?? '').trim().slice(0, n);
const gOK = g => (g === 'L' || g === 'P' ? g : '');

function cleanPerson(x) {
  if (!x || typeof x !== 'object') return null;
  const n = clip(x.n, 120);
  if (!n) return null;
  const out = { n, g: gOK(x.g) };
  if (x.k) out.k = clip(x.k, 40);
  if (x.b) { const d = parseFlexDate(x.b); if (d) { out.b = d.date; if (d.approx || x.ba) out.ba = 1; } }
  if (x.bp) out.bp = clip(x.bp, 80);
  if (x.d) out.d = 1;
  if (x.dd) { const d = parseFlexDate(x.dd); if (d) out.dd = d.date; }
  if (x.w) out.w = clip(x.w, 20).replace(/[^\d+]/g, '');
  return out;
}

// Rapikan isian form jadi payload yang ringkas.
export function makePayload(form) {
  const p = {
    v: 1,
    a: clip(form.anchor, 40) || undefined,
    s: cleanPerson(form.self),
    f: clip(form.father, 120) || undefined,
    m: clip(form.mother, 120) || undefined,
    p: (form.spouses || []).map(cleanPerson).filter(Boolean).slice(0, 4),
    c: (form.children || []).map(cleanPerson).filter(Boolean).slice(0, 20),
    t: clip(form.note, 500) || undefined,
    ok: form.consent ? 1 : 0,
    at: form.at || Date.now(),
  };
  if (!p.s) throw new Error('Nama sendiri wajib diisi.');
  return JSON.parse(JSON.stringify(p));
}

export function encodePayload(p) {
  return PREFIX + b64encode(JSON.stringify(p)) + SUFFIX;
}

const tgl = (d, a) => (d ? formatDate(d, !!a) : '');
const gx = g => (g === 'L' ? 'laki-laki' : g === 'P' ? 'perempuan' : '');

// Pesan lengkap untuk WhatsApp: bagian yang bisa dibaca manusia + kode untuk aplikasi.
export function composeMessage(p, trahName = '') {
  const L = [];
  L.push(`Halo, ini data keluarga saya untuk ${trahName || 'silsilah keluarga'}.`);
  L.push('');
  const s = p.s;
  L.push(`Nama: ${s.n}${s.k ? ` (${s.k})` : ''}${s.g ? `, ${gx(s.g)}` : ''}`);
  const lahir = [s.bp, tgl(s.b, s.ba)].filter(Boolean).join(', ');
  if (lahir) L.push(`Lahir: ${lahir}`);
  if (p.f || p.m) L.push(`Orang tua: ${[p.f && `ayah ${p.f}`, p.m && `ibu ${p.m}`].filter(Boolean).join(', ')}`);
  for (const sp of p.p) L.push(`Pasangan: ${sp.n}${sp.b ? `, lahir ${tgl(sp.b, sp.ba)}` : ''}${sp.d ? ' (sudah wafat)' : ''}`);
  if (p.c.length) {
    L.push('Anak:');
    p.c.forEach((c, i) => L.push(`${i + 1}. ${c.n}${c.g ? `, ${c.g}` : ''}${c.b ? `, lahir ${tgl(c.b, c.ba)}` : ''}${c.d ? ', sudah wafat' : ''}`));
  }
  if (p.t) { L.push(''); L.push(`Catatan: ${p.t}`); }
  L.push('');
  L.push('Kode untuk aplikasi silsilah (mohon jangan diubah):');
  L.push(encodePayload(p));
  return L.join('\n');
}

// Cari semua kode di teks tempelan (bisa beberapa pesan sekaligus).
export function extractPayloads(text) {
  const out = [], errors = [];
  const re = /SILSILAH:v1:([A-Za-z0-9+/=\s]+?):END/g;
  let m;
  while ((m = re.exec(String(text || '')))) {
    try {
      const obj = JSON.parse(b64decode(m[1].replace(/\s+/g, '')));
      if (obj?.v !== 1 || !obj.s?.n) throw new Error('format');
      const clean = {
        v: 1, a: clip(obj.a, 40) || undefined, s: cleanPerson(obj.s), f: clip(obj.f, 120) || undefined, m: clip(obj.m, 120) || undefined,
        p: (Array.isArray(obj.p) ? obj.p : []).map(cleanPerson).filter(Boolean).slice(0, 4),
        c: (Array.isArray(obj.c) ? obj.c : []).map(cleanPerson).filter(Boolean).slice(0, 20),
        t: clip(obj.t, 500) || undefined, ok: obj.ok ? 1 : 0, at: Number(obj.at) || Date.now(),
      };
      if (!clean.s) throw new Error('format');
      out.push(JSON.parse(JSON.stringify(clean)));
    } catch {
      errors.push('Ada kode yang rusak atau terpotong. Minta kerabat mengirim ulang pesannya.');
    }
  }
  if (!out.length && !errors.length && /SILSILAH:v1:/.test(text || '')) errors.push('Kodenya terpotong (tidak ada akhiran :END). Pastikan seluruh pesan tersalin.');
  return { payloads: out, errors };
}

// Calon orang yang cocok di pohon untuk sebuah nama (abaikan yang di bawah ambang).
export function candidates(data, name, { limit = 5, min = 0.72, filter } = {}) {
  const res = [];
  for (const p of Object.values(data.people || {})) {
    if (filter && !filter(p)) continue;
    const names = [p.name, p.nick, displayName(p), ...(p.aliases || []).map(a => a.name)].filter(Boolean);
    let best = 0;
    for (const n of names) best = Math.max(best, similarity(name, n));
    if (best >= min) res.push({ id: p.id, score: best });
  }
  return res.sort((a, b) => b.score - a.score).slice(0, limit);
}

// Perkiraan rencana penerapan: siapa "diri sendiri" di pohon, dan anak/pasangan mana yang sudah ada.
export function planFor(data, g, payload) {
  const plan = { selfId: null, selfMatches: [], spouse: [], children: [] };
  if (payload.a && data.people[payload.a]) {
    // Link pribadi bisa diteruskan ke saudara atau pasangan. Jangkar hanya dipakai kalau nama pengisi
    // masih mirip orang yang dituju (nama depan saja sudah cukup); kalau tidak, cocokkan dari nama.
    const ap = data.people[payload.a];
    const sim = Math.max(similarity(payload.s.n, ap.name), ap.nick ? similarity(payload.s.n, ap.nick) : 0);
    if (sim >= 0.45) plan.selfId = payload.a;
    else plan.anchorMismatch = payload.a;
  }
  plan.selfMatches = candidates(data, payload.s.n);
  if (!plan.selfId) {
    // Nama mirip saja belum cukup (bisa ada dua "Budi Santoso"). Terima kalau nama orang tua cocok,
    // orang tuanya memang belum tercatat (biasanya menantu), atau nama pasangannya cocok.
    const pn = [payload.f, payload.m].filter(Boolean);
    for (const cand of plan.selfMatches) {
      if (cand.score < 0.9) break;
      const parents = g.parentsOf(cand.id).map(x => data.people[x.id]).filter(Boolean);
      const spouses = g.spousesOf(cand.id).map(x => data.people[x.id]).filter(Boolean);
      const parentOk = !pn.length || !parents.length || pn.some(n => parents.some(pp => similarity(n, pp.name) >= 0.8));
      const spouseHit = payload.p.some(sp => spouses.some(s => similarity(sp.n, s.name) >= 0.8));
      if (parentOk || spouseHit) { plan.selfId = cand.id; break; }
    }
  }
  const self = plan.selfId;
  const spouses = self ? g.spousesOf(self).map(s => s.id) : [];
  const kids = self ? g.childrenOf(self).map(c => c.id) : [];
  plan.spouse = payload.p.map(sp => {
    const m = spouses.map(id => ({ id, score: similarity(sp.n, data.people[id].name) })).sort((a, b) => b.score - a.score)[0];
    return m && m.score >= 0.8 ? { match: m.id } : { match: null };
  });
  plan.children = payload.c.map(c => {
    const m = kids.map(id => ({ id, score: similarity(c.n, data.people[id].name) })).sort((a, b) => b.score - a.score)[0];
    return m && m.score >= 0.8 ? { match: m.id } : { match: null };
  });
  return plan;
}

// Bagian hash link undangan: #isi, #isi-<idOrang>, #isi-<idOrang>-w62812..., #isi-w62812...
export function inviteHash(anchorId, adminWa) {
  const wa = String(adminWa || '').replace(/\D/g, '');
  return '#isi' + (anchorId ? '-' + anchorId : '') + (wa ? '-w' + wa : '');
}

export function parseInviteHash(hash) {
  const h = String(hash || '').replace(/^#/, '');
  if (!/^isi(-|$)/.test(h)) return null;
  const parts = h.split('-').slice(1);
  let anchor = '', wa = '';
  for (const part of parts) {
    if (/^w\d{6,16}$/.test(part)) wa = part.slice(1);
    else if (/^p[0-9a-z]{4,20}$/.test(part)) anchor = part;
  }
  return { anchor, wa };
}

export function normalizeWa(n) {
  let d = String(n || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '62' + d.slice(1);
  if (d.startsWith('8')) d = '62' + d;
  return d.length >= 9 && d.length <= 15 ? d : '';
}
