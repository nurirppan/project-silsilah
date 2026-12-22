// Ekspor dan impor: cadangan JSON, GEDCOM, spanduk pohon (SVG/PNG), name tag, buku trah, contekan panggilan.
// Semua keluaran cetak menyembunyikan hal sensitif secara bawaan: tanggal lahir orang yang masih hidup,
// nomor WA, catatan, dan hubungan yang ditandai rahasia.

import { esc, formatDate, todayLocal } from './util.js';
import { displayName, shortName, isDead, lifeYears, makeGraph, numbering, displaySpouses, trahChildren, emptyData } from './model.js';
import { layoutTree, branchColor, SIZES } from './layout.js';
import { relateAll } from './kinship.js';
import { weton, nextHaul, hijriText } from './calendar.js';
import qrcode from './vendor/qrcode.js';

// ---------------- Cadangan JSON ----------------

export function backupJson(data) {
  return JSON.stringify({ app: 'silsilah-keluarga', format: 1, exportedAt: new Date().toISOString(), data }, null, 1);
}

export function parseBackup(text) {
  let obj;
  try { obj = JSON.parse(text); } catch { throw new Error('Berkas ini bukan cadangan JSON yang valid.'); }
  const d = obj?.data && obj.app === 'silsilah-keluarga' ? obj.data : obj;
  if (!d || typeof d !== 'object' || typeof d.people !== 'object') throw new Error('Berkas ini bukan cadangan dari aplikasi Silsilah.');
  const out = emptyData();
  Object.assign(out.meta, d.meta || {});
  for (const k of ['people', 'links', 'unions', 'inbox']) {
    for (const [id, v] of Object.entries(d[k] || {})) if (v && typeof v === 'object') out[k][id] = { ...v, id };
  }
  return out;
}

// ---------------- GEDCOM ----------------

const GMON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function gedDate(date, approx) {
  if (!date) return '';
  const [y, m, d] = date.split('-');
  const s = [d ? String(+d) : '', m ? GMON[+m - 1] : '', y].filter(Boolean).join(' ');
  return (approx ? 'ABT ' : '') + s;
}

const gedText = s => String(s || '').replace(/[\r\n]+/g, ' ').replace(/@/g, '@@').slice(0, 240);

export function toGedcom(data) {
  const people = data.people || {};
  const ids = Object.keys(people);
  const ref = new Map(ids.map((id, i) => [id, `@I${i + 1}@`]));
  const fams = new Map();
  const fam = (a, b) => {
    const key = [a, b].filter(Boolean).sort().join('|');
    if (!fams.has(key)) fams.set(key, { ref: `@F${fams.size + 1}@`, parents: [a, b].filter(Boolean), kids: [], div: false, union: false });
    return fams.get(key);
  };
  for (const u of Object.values(data.unions || {})) {
    if (!people[u.a] || !people[u.b]) continue;
    const f = fam(u.a, u.b);
    f.union = true;
    if (u.status === 'cerai') f.div = true;
  }
  const childOf = new Map();
  for (const l of Object.values(data.links || {})) {
    if (!people[l.parent] || !people[l.child]) continue;
    if (l.type !== 'kandung' && l.type !== 'angkat' && l.type) continue;
    if (!childOf.has(l.child)) childOf.set(l.child, []);
    childOf.get(l.child).push(l);
  }
  const famc = new Map();
  for (const [child, ls] of childOf) {
    const ps = ls.slice(0, 2);
    const f = fam(ps[0].parent, ps[1]?.parent);
    f.kids.push(child);
    famc.set(child, { f, pedi: ps.some(l => l.type === 'angkat') ? 'adopted' : 'birth' });
  }
  const famsOf = new Map();
  for (const f of fams.values()) for (const p of f.parents) { if (!famsOf.has(p)) famsOf.set(p, []); famsOf.get(p).push(f); }

  const L = ['0 HEAD', '1 SOUR SILSILAH', '2 NAME Silsilah Keluarga', '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8',
    `1 DATE ${gedDate(todayLocal())}`];
  if (data.meta?.trahName) L.push(`1 NOTE ${gedText(data.meta.trahName)}`);
  for (const id of ids) {
    const p = people[id];
    L.push(`0 ${ref.get(id)} INDI`);
    L.push(`1 NAME ${gedText(p.name || '(tanpa nama)')}`);
    if (p.pre) L.push(`2 NPFX ${gedText(p.pre)}`);
    if (p.post) L.push(`2 NSFX ${gedText(p.post)}`);
    if (p.nick) L.push(`2 NICK ${gedText(p.nick)}`);
    L.push(`1 SEX ${p.gender === 'L' ? 'M' : p.gender === 'P' ? 'F' : 'U'}`);
    if (p.birth?.date || p.birth?.place) {
      L.push('1 BIRT');
      if (p.birth.date) L.push(`2 DATE ${gedDate(p.birth.date, p.birth.approx)}`);
      if (p.birth.place) L.push(`2 PLAC ${gedText(p.birth.place)}`);
    }
    if (isDead(p)) {
      if (p.death.date || p.death.place) {
        L.push('1 DEAT');
        if (p.death.date) L.push(`2 DATE ${gedDate(p.death.date, p.death.approx)}`);
        if (p.death.place) L.push(`2 PLAC ${gedText(p.death.place)}`);
      } else L.push('1 DEAT Y');
      if (p.death.grave) { L.push('1 BURI'); L.push(`2 PLAC ${gedText(p.death.grave)}`); }
    }
    if (p.note) L.push(`1 NOTE ${gedText(p.note)}`);
    for (const f of famsOf.get(id) || []) L.push(`1 FAMS ${f.ref}`);
    const fc = famc.get(id);
    if (fc) { L.push(`1 FAMC ${fc.f.ref}`); L.push(`2 PEDI ${fc.pedi}`); }
  }
  for (const f of fams.values()) {
    L.push(`0 ${f.ref} FAM`);
    const [a, b] = f.parents;
    const pa = people[a], pb = people[b];
    let husb = null, wife = null;
    if (pa?.gender === 'P' || pb?.gender === 'L') { husb = b; wife = a; } else { husb = a; wife = b; }
    if (husb) L.push(`1 HUSB ${ref.get(husb)}`);
    if (wife) L.push(`1 WIFE ${ref.get(wife)}`);
    if (f.union) L.push('1 MARR Y');
    if (f.div) L.push('1 DIV Y');
    for (const k of f.kids) L.push(`1 CHIL ${ref.get(k)}`);
  }
  L.push('0 TRLR');
  return L.join('\r\n') + '\r\n';
}

function parseGedDate(s) {
  let t = String(s || '').trim().toUpperCase();
  let approx = false;
  const m0 = t.match(/^(ABT|EST|CAL|BEF|AFT|ABOUT|CIRCA)\.?\s+/);
  if (m0) { approx = true; t = t.slice(m0[0].length); }
  if (/^(BET|FROM)\s/.test(t)) { approx = true; t = t.replace(/^(BET|FROM)\s+/, '').split(/\s+(AND|TO)\s+/)[0]; }
  const parts = t.split(/\s+/);
  const y = parts.find(x => /^\d{4}$/.test(x));
  if (!y) return null;
  const mi = parts.findIndex(x => GMON.includes(x));
  const mm = mi >= 0 ? String(GMON.indexOf(parts[mi]) + 1).padStart(2, '0') : '';
  const dd = mi > 0 && /^\d{1,2}$/.test(parts[mi - 1]) ? String(+parts[mi - 1]).padStart(2, '0') : '';
  return { date: [y, mm, mm && dd].filter(Boolean).join('-'), approx };
}

export function fromGedcom(text, makeId) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n|\r/);
  const recs = [];
  let cur = null;
  for (const raw of lines) {
    const m = raw.match(/^\s*(\d+)\s+(@[^@]+@\s+)?(\w+)(?:\s(.*))?$/);
    if (!m) continue;
    const lvl = +m[1], xref = m[2]?.trim(), tag = m[3], val = (m[4] || '').trim();
    if (lvl === 0) { cur = { xref, tag, kids: [] }; recs.push(cur); continue; }
    if (!cur) continue;
    let parent = cur;
    for (let i = 1; i < lvl; i++) parent = parent.kids[parent.kids.length - 1] || parent;
    parent.kids.push({ tag, val, kids: [] });
  }
  const d = emptyData();
  const idOf = new Map();
  const sub = (node, tag) => node.kids.find(k => k.tag === tag);
  let n = 1;
  for (const r of recs.filter(r => r.tag === 'INDI')) {
    const id = makeId();
    idOf.set(r.xref, id);
    const nm = sub(r, 'NAME');
    const name = (nm?.val || '').replace(/\//g, ' ').replace(/\s+/g, ' ').trim();
    const sex = sub(r, 'SEX')?.val;
    const birt = sub(r, 'BIRT'), deat = sub(r, 'DEAT'), buri = sub(r, 'BURI');
    const bd = birt && parseGedDate(sub(birt, 'DATE')?.val);
    const dd = deat && parseGedDate(sub(deat, 'DATE')?.val);
    d.people[id] = {
      id, name: name || '(tanpa nama)', nick: nm && sub(nm, 'NICK')?.val || '', pre: nm && sub(nm, 'NPFX')?.val || '', post: nm && sub(nm, 'NSFX')?.val || '',
      gender: sex === 'M' ? 'L' : sex === 'F' ? 'P' : '', order: null,
      birth: { date: bd?.date || '', approx: !!bd?.approx, place: birt && sub(birt, 'PLAC')?.val || '' },
      death: { dead: !!deat, date: dd?.date || '', approx: !!dd?.approx, place: deat && sub(deat, 'PLAC')?.val || '', grave: buri && sub(buri, 'PLAC')?.val || '' },
      wa: '', note: sub(r, 'NOTE')?.val || '', certainty: 'dokumen', aliases: [], createdAt: n++,
    };
  }
  const pedi = new Map();
  for (const r of recs.filter(r => r.tag === 'INDI')) {
    for (const fc of r.kids.filter(k => k.tag === 'FAMC')) {
      const pd = sub(fc, 'PEDI')?.val?.toLowerCase();
      if (pd === 'adopted' || pd === 'foster') pedi.set(idOf.get(r.xref) + '|' + fc.val, 'angkat');
    }
  }
  for (const f of recs.filter(r => r.tag === 'FAM')) {
    const h = idOf.get(sub(f, 'HUSB')?.val), w = idOf.get(sub(f, 'WIFE')?.val);
    if (h && w) {
      const id = makeId();
      d.unions[id] = { id, a: h, b: w, status: sub(f, 'DIV') ? 'cerai' : 'menikah', order: 1 };
    }
    for (const c of f.kids.filter(k => k.tag === 'CHIL')) {
      const cid = idOf.get(c.val);
      if (!cid) continue;
      for (const pid of [h, w].filter(Boolean)) {
        const id = makeId();
        d.links[id] = { id, parent: pid, child: cid, type: pedi.get(cid + '|' + f.xref) || 'kandung', secret: false };
      }
    }
  }
  // akar: orang tanpa orang tua dengan keturunan terbanyak
  const g = makeGraph(d);
  let best = null, bestN = -1;
  for (const id of Object.keys(d.people)) {
    if (g.parentsOf(id).length) continue;
    const c = numbering(g, id).size;
    if (c > bestN) { best = id; bestN = c; }
  }
  d.meta.rootId = best || '';
  return d;
}

// ---------------- Bantuan cetak ----------------

const FONT = "'Plus Jakarta Sans', 'Segoe UI', Roboto, Arial, sans-serif";

function cut(s, n) {
  s = String(s || '');
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

// Teks tahun untuk cetakan: orang yang masih hidup tidak dicetak tahun lahirnya kecuali diizinkan.
function printYears(p, opts) {
  if (isDead(p)) return lifeYears(p);
  return opts.livingYears ? lifeYears(p) : '';
}

export function printContext(data) {
  const g = makeGraph(data, { revealSecret: false });
  const num = numbering(g, data.meta?.rootId);
  return { g, num };
}

// ---------------- Spanduk pohon (SVG) ----------------

export function treeSvg(data, opts = {}) {
  const { g, num } = printContext(data);
  const S = { ...SIZES, CW: 168, CH: 62 };
  const lay = layoutTree(g, data.meta.rootId, num, { spouses: opts.spouses !== false, sizes: S });
  const pad = 48, head = 132;
  const W = Math.max(lay.width + pad * 2, 900);
  const ox = (W - lay.width) / 2;
  const legendRows = Math.ceil(trahChildren(g, data.meta.rootId).length / 5);
  const H = head + lay.height + pad * 2 + 30 + legendRows * 26;
  const root = data.people[data.meta.rootId];
  const title = data.meta.trahName || `Trah ${shortName(root)}`;
  const o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${esc(FONT)}">`);
  o.push(`<rect width="${W}" height="${H}" fill="#ffffff"/>`);
  o.push(`<text x="${W / 2}" y="64" text-anchor="middle" font-size="40" font-weight="800" fill="#0f3d27">${esc(title)}</text>`);
  o.push(`<text x="${W / 2}" y="98" text-anchor="middle" font-size="17" fill="#4a5a52">Silsilah keturunan ${esc(displayName(root))} · ${num.size} anggota keturunan · dicetak ${esc(formatDate(todayLocal()))}</text>`);
  o.push(`<g transform="translate(${ox} ${head})">`);
  o.push(`<g fill="none" stroke="#9aa8a0" stroke-width="1.6">`);
  for (const e of lay.edges) o.push(`<path d="${e.d}"/>`);
  o.push('</g>');
  for (const m of lay.marriages) o.push(`<line x1="${m.x1}" y1="${m.y}" x2="${m.x2}" y2="${m.y}" stroke="#9aa8a0" stroke-width="1.6"${m.status === 'cerai' ? ' stroke-dasharray="4 4"' : ''}/>`);
  for (const n of lay.nodes) {
    const p = data.people[n.id];
    const member = n.kind === 'member';
    const info = member ? n.info : num.get(n.of);
    const col = branchColor(info?.branch || 0);
    const fill = member ? tint(col, 0.1) : '#ffffff';
    const yrs = printYears(p, opts);
    const lineA = cut(opts.nickFirst && p.nick ? p.nick : displayName(p), 24);
    const lineB = member ? `${n.info.num}${yrs ? '  ·  ' + yrs : ''}` : `${yrs ? yrs + '  ·  ' : ''}pasangan`;
    o.push(`<g transform="translate(${n.x} ${n.y})">`);
    o.push(`<rect width="${S.CW}" height="${S.CH}" rx="10" fill="${fill}" stroke="${member ? col : '#c9d3cd'}" stroke-width="${member ? 2 : 1.2}"${!member ? ' stroke-dasharray="0"' : ''}/>`);
    o.push(`<text x="12" y="26" font-size="14.5" font-weight="700" fill="#17231d">${esc(lineA)}</text>`);
    o.push(`<text x="12" y="46" font-size="12" fill="${member ? col : '#5b6b63'}" font-weight="${member ? 700 : 500}">${esc(lineB)}</text>`);
    if (isDead(p)) o.push(`<text x="${S.CW - 12}" y="22" text-anchor="end" font-size="11" fill="#5b6b63">alm.</text>`);
    o.push('</g>');
  }
  o.push('</g>');
  // legenda cabang
  let lx = pad, ly = head + lay.height + pad + 18;
  o.push(`<text x="${pad}" y="${ly}" font-size="13" font-weight="700" fill="#17231d">Cabang:</text>`);
  ly += 10;
  trahChildren(g, data.meta.rootId).forEach((cid, i) => {
    if (i % 5 === 0 && i) { ly += 26; lx = pad; }
    const inf = num.get(cid);
    o.push(`<rect x="${lx}" y="${ly}" width="14" height="14" rx="3" fill="${branchColor(inf?.branch)}"/>`);
    o.push(`<text x="${lx + 20}" y="${ly + 12}" font-size="13" fill="#17231d">${esc(inf?.num + ' ' + cut(displayName(data.people[cid]), 26))}</text>`);
    lx += 250;
  });
  o.push('</svg>');
  return o.join('\n');
}

function tint(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const mix = c => Math.round(255 - (255 - c) * a);
  return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
}

// Ubah SVG jadi PNG (khusus browser). Ukuran dibatasi supaya tidak melebihi batas kanvas.
export function svgToPng(svg, scale = 2) {
  return new Promise((resolve, reject) => {
    const w = +svg.match(/width="(\d+(?:\.\d+)?)"/)[1], h = +svg.match(/height="(\d+(?:\.\d+)?)"/)[1];
    const s = Math.max(0.25, Math.min(scale, 16000 / w, 16000 / h, Math.sqrt(200e6 / (w * h))));
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.round(w * s); c.height = Math.round(h * s);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(b => (b ? resolve(b) : reject(new Error('Gagal membuat PNG'))), 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Gagal membaca SVG')); };
    img.src = url;
  });
}

// ---------------- Dokumen HTML siap cetak ----------------

function htmlDoc(title, body, extraCss = '') {
  return `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:${FONT};color:#17231d;background:#fff;line-height:1.45}
.bar{position:sticky;top:0;background:#f3f6f4;border-bottom:1px solid #d8e0db;padding:10px 16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}
.bar button{font:inherit;font-weight:700;background:#155e3b;color:#fff;border:0;border-radius:8px;padding:10px 18px;cursor:pointer}
.bar span{color:#4a5a52;font-size:14px}
@media print{.bar{display:none}}
${extraCss}
</style></head><body>
<div class="bar"><button onclick="window.print()">Cetak</button><span>Tips: pilih kertas A4, skala 100%, dan aktifkan "background graphics" supaya warna ikut tercetak.</span></div>
${body}
</body></html>`;
}

export function kHash(num, gender, spouse) {
  return `#k-${num.replace(/\./g, '-')}-${gender === 'L' ? 'l' : gender === 'P' ? 'p' : 'x'}${spouse ? '-s' : ''}`;
}

export function parseKHash(hash) {
  const m = String(hash || '').replace(/^#/, '').match(/^k-((?:\d+-)*\d+)-(l|p|x)(-s)?$/);
  if (!m) return null;
  return { num: m[1].replace(/-/g, '.'), g: m[2] === 'l' ? 'L' : m[2] === 'p' ? 'P' : '', spouse: !!m[3] };
}

export function qrSvg(text, size = 96) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount(), N = n + 4;
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!q.isDark(r, c)) continue;
      let w = 1;
      while (c + w < n && q.isDark(r, c + w)) w++;
      d += `M${c + 2} ${r + 2}h${w}v1h-${w}z`;
      c += w - 1;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges"><rect width="${N}" height="${N}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

// Daftar orang untuk name tag: anggota trah (bernomor) + pasangannya.
export function tagPeople(data, { livingOnly = true } = {}) {
  const { g, num } = printContext(data);
  const rows = [];
  const sorted = [...num.entries()].sort((a, b) => cmpNum(a[1].num, b[1].num));
  for (const [id, info] of sorted) {
    const p = data.people[id];
    if (!(livingOnly && isDead(p))) rows.push({ id, num: info.num, branch: info.branch, spouseOf: null });
    for (const s of displaySpouses(g, id)) {
      const sp = data.people[s.id];
      if (num.has(s.id) || (livingOnly && isDead(sp)) || s.status === 'cerai') continue;
      rows.push({ id: s.id, num: info.num, branch: info.branch, spouseOf: id });
    }
  }
  return rows;
}

export function cmpNum(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] === undefined) return -1;
    if (y[i] === undefined) return 1;
    if (x[i] !== y[i]) return x[i] - y[i];
  }
  return 0;
}

export function nameTagsHtml(data, opts = {}) {
  const { num } = printContext(data);
  const rows = tagPeople(data, opts);
  const title = data.meta.trahName || 'Silsilah keluarga';
  const base = String(opts.base || data.meta.appUrl || '').trim().replace(/#.*$/, '');
  const cards = rows.map(r => {
    const p = data.people[r.id];
    const col = branchColor(r.branch);
    const branchHead = [...num.entries()].find(([, v]) => v.depth === 1 && v.branch === r.branch);
    const cabang = r.branch ? `Cabang ${branchHead ? esc(num.get(branchHead[0]).num + ' ' + shortName(data.people[branchHead[0]])) : r.branch}` : 'Cikal bakal';
    const who = r.spouseOf ? `Pasangan dari ${esc(r.num)}` : `Nomor trah ${esc(r.num)}`;
    const qr = opts.qr && base ? `<div class="qr">${qrSvg(base + kHash(r.num, p.gender, !!r.spouseOf), 92)}<small>Pindai: aku manggil kamu apa?</small></div>` : '';
    return `<div class="tag"><div class="top" style="background:${col}">${esc(title)}</div><div class="body"><div class="txt">
<div class="nick">${esc(cut(p.nick || shortName(p), 18))}</div><div class="full">${esc(cut(displayName(p), 40))}</div>
<div class="num" style="color:${col}">${who}</div><div class="cab">${cabang}</div></div>${qr}</div></div>`;
  }).join('\n');
  const css = `.sheet{display:grid;grid-template-columns:repeat(2,90mm);gap:6mm;padding:10mm;justify-content:center}
.tag{width:90mm;height:55mm;border:1px solid #bfcac3;border-radius:3mm;overflow:hidden;break-inside:avoid;display:flex;flex-direction:column;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.top{color:#fff;font-weight:700;font-size:10pt;padding:2mm 4mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.body{flex:1;display:flex;align-items:center;gap:3mm;padding:2mm 4mm}.txt{flex:1;min-width:0}
.nick{font-size:24pt;font-weight:800;line-height:1.05}.full{font-size:9.5pt;color:#38463f;margin-top:1mm}
.num{font-weight:800;font-size:11pt;margin-top:2mm}.cab{font-size:8.5pt;color:#4a5a52}
.qr{display:flex;flex-direction:column;align-items:center;width:27mm}.qr svg{width:25mm;height:25mm}.qr small{font-size:6.5pt;text-align:center;color:#4a5a52}
@media print{.sheet{padding:0;gap:4mm}@page{size:A4;margin:10mm}}`;
  return htmlDoc(`Name tag · ${title}`, `<div class="sheet">${cards}</div>`, css);
}

export function bukuTrahHtml(data, opts = {}) {
  const { g, num } = printContext(data);
  const root = data.people[data.meta.rootId];
  const title = data.meta.trahName || `Trah ${shortName(root)}`;
  const entries = [...num.entries()].sort((a, b) => cmpNum(a[1].num, b[1].num));
  const living = entries.filter(([id]) => !isDead(data.people[id])).length;
  const gens = Math.max(0, ...entries.map(([, v]) => v.depth)) + 1;
  const person = (p, withPlace) => {
    const bits = [];
    const showBirth = isDead(p) || opts.livingYears;
    if (showBirth && p.birth?.date) bits.push(`lahir ${formatDate(isDead(p) || opts.livingFull ? p.birth.date : p.birth.date.slice(0, 4), p.birth.approx)}${withPlace && p.birth.place ? ` di ${p.birth.place}` : ''}`);
    if (isDead(p)) bits.push(`wafat ${p.death.date ? formatDate(p.death.date, p.death.approx) : '(tanggal belum diketahui)'}`);
    if (isDead(p) && p.death.grave) bits.push(`dimakamkan di ${p.death.grave}`);
    return bits.join(', ');
  };
  const rows = entries.map(([id, info]) => {
    const p = data.people[id];
    const sps = displaySpouses(g, id).filter(s => !s.implicit || true).map(s => {
      const sp = data.people[s.id];
      const extra = person(sp, false);
      return `<div class="sp">${s.status === 'cerai' ? 'Mantan pasangan' : 'Pasangan'}: <b>${esc(displayName(sp))}</b>${extra ? ` <span>(${esc(extra)})</span>` : ''}</div>`;
    }).join('');
    const kids = trahChildren(g, id).filter(k => num.get(k)?.parent === id).length;
    const desc = person(p, true);
    return `<div class="row d${Math.min(info.depth, 6)}" style="--c:${branchColor(info.branch)}"><div class="n">${esc(info.num)}</div><div class="who">
<div><b>${esc(displayName(p))}</b>${p.nick ? ` <span class="nk">(${esc(p.nick)})</span>` : ''}${p.gender ? ` <span class="g">${p.gender}</span>` : ''}</div>
${desc ? `<div class="meta">${esc(desc)}</div>` : ''}${sps}${kids ? `<div class="meta">${kids} anak</div>` : ''}</div></div>`;
  }).join('\n');
  const today = todayLocal();
  const haul = Object.values(data.people).filter(p => isDead(p) && /^\d{4}-\d{2}-\d{2}$/.test(p.death.date || '')).map(p => {
    const h = nextHaul(p.death.date, today);
    return { p, h };
  }).filter(x => x.h).sort((a, b) => (a.h.iso < b.h.iso ? -1 : 1));
  const haulRows = haul.map(({ p, h }) => `<tr><td>${esc(displayName(p))}</td><td>${esc(formatDate(p.death.date))}<br><small>${esc(weton(p.death.date)?.text || '')} · ${esc(hijriText(p.death.date))}</small></td><td>${esc(formatDate(h.iso))}<br><small>haul ke-${h.ke} (perkiraan)</small></td></tr>`).join('');
  const css = `main{max-width:820px;margin:0 auto;padding:24px 20px 60px}h1{font-size:30px;margin:8px 0 4px;color:#0f3d27}h2{font-size:20px;margin:36px 0 10px;color:#0f3d27}
.lead{color:#4a5a52;margin:0 0 18px}.stats{display:flex;gap:28px;flex-wrap:wrap;margin:16px 0 8px}.stats div{font-size:13px;color:#4a5a52}.stats b{display:block;font-size:24px;color:#17231d}
.row{display:flex;gap:12px;padding:8px 0;border-bottom:1px solid #e3e9e5;break-inside:avoid}.n{min-width:84px;font-weight:800;color:var(--c);font-variant-numeric:tabular-nums}
.who{flex:1}.meta,.sp{font-size:14px;color:#38463f}.sp span{color:#5b6b63}.nk{color:#4a5a52}.g{font-size:12px;color:#5b6b63;border:1px solid #c9d3cd;border-radius:4px;padding:0 4px}
.d1{padding-left:0}.d2{padding-left:16px}.d3{padding-left:32px}.d4{padding-left:48px}.d5{padding-left:64px}.d6{padding-left:80px}
table{border-collapse:collapse;width:100%;font-size:14px}td,th{border-bottom:1px solid #e3e9e5;padding:8px 6px;text-align:left;vertical-align:top}small{color:#5b6b63}
.foot{margin-top:40px;font-size:13px;color:#5b6b63;border-top:1px solid #e3e9e5;padding-top:12px}`;
  const body = `<main><p class="lead">Buku trah</p><h1>${esc(title)}</h1>
<p class="lead">Keturunan ${esc(displayName(root))}${displaySpouses(g, data.meta.rootId)[0] ? ` dan ${esc(displayName(data.people[displaySpouses(g, data.meta.rootId)[0].id]))}` : ''}. Disusun ${esc(formatDate(today))}.</p>
<div class="stats"><div><b>${entries.length}</b>keturunan tercatat</div><div><b>${living}</b>masih hidup</div><div><b>${gens}</b>generasi</div><div><b>${trahChildren(g, data.meta.rootId).length}</b>cabang</div></div>
<h2>Daftar keturunan</h2><p class="lead">Nomor trah menunjukkan garis keturunan: 1.3.2 berarti anak ke-2 dari anak ke-3 cikal bakal.</p>${rows}
${haulRows ? `<h2>Haul berikutnya</h2><p class="lead">Tanggal haul mengikuti kalender Hijriah, jadi hanya perkiraan. Pastikan lagi ke tokoh keluarga.</p><table><tr><th>Nama</th><th>Wafat</th><th>Haul berikutnya</th></tr>${haulRows}</table>` : ''}
<p class="foot">Data ini milik keluarga. Mohon tidak disebarkan ke luar keluarga tanpa izin. Tanggal lahir anggota yang masih hidup sengaja tidak dicantumkan.</p></main>`;
  return htmlDoc(`Buku trah · ${title}`, body, css);
}

export const GROUP_NAMES = ['Keluarga inti', 'Orang tua dan leluhur', 'Saudara dan sepupu', 'Paman, bibi, dan kerabat generasi atas', 'Anak, cucu, dan keponakan', 'Keluarga lewat pernikahan'];

export function groupOf(rel) {
  const segs = rel.segs;
  if (segs.length === 2 && segs.every(s => s.up + s.down === 0)) return 0;
  if (segs.length !== 1) return 5;
  const { up, down } = segs[0];
  if (up + down === 1 || (up === 1 && down === 1)) return 0;
  if (down === 0) return 1;
  if (up === down) return 2;
  return up > down ? 3 : 4;
}

export function groupRelatives(all) {
  const out = GROUP_NAMES.map(name => ({ name, rows: [] }));
  for (const r of all) out[groupOf(r.rel)].rows.push(r);
  for (const grp of out) grp.rows.sort((a, b) => a.cost - b.cost);
  return out.filter(x => x.rows.length);
}

export function cheatSheetHtml(data, egoId, opts = {}) {
  const g = makeGraph(data, { revealSecret: false });
  const num = numbering(g, data.meta.rootId);
  const ego = data.people[egoId];
  const all = [...relateAll(g, egoId).entries()].map(([id, r]) => ({ id, ...r }));
  const groups = groupRelatives(all);
  const jw = opts.jw !== false;
  const body = `<main><p class="lead">Contekan panggilan</p><h1>Untuk ${esc(displayName(ego))}</h1>
<p class="lead">${esc(data.meta.trahName || '')}${num.get(egoId) ? ` · nomor trah ${esc(num.get(egoId).num)}` : ''}. Sebutan bisa beda antar daerah; ikuti kebiasaan keluarga kalau berbeda.</p>
${groups.map(gr => `<h2>${esc(gr.name)}</h2><table><tr><th>Nama</th><th>Hubungan</th>${jw ? '<th>Panggil (Jawa)</th>' : ''}<th>Panggil</th></tr>${gr.rows.map(r => {
    const p = data.people[r.id];
    return `<tr><td><b>${esc(p.nick || shortName(p))}</b><br><small>${esc(displayName(p))}${num.get(r.id) ? ' · ' + esc(num.get(r.id).num) : ''}</small></td><td>${esc(r.ind.term)}<br><small>${esc(r.path)}</small></td>${jw ? `<td>${esc(r.jw.call)}</td>` : ''}<td>${esc(r.ind.call)}</td></tr>`;
  }).join('')}</table>`).join('')}
<p class="foot">Dibuat dari data silsilah keluarga. Mohon tidak disebarkan ke luar keluarga.</p></main>`;
  const css = `main{max-width:860px;margin:0 auto;padding:24px 20px 60px}h1{font-size:28px;margin:6px 0;color:#0f3d27}h2{font-size:18px;margin:28px 0 8px;color:#0f3d27}.lead{color:#4a5a52;margin:0 0 12px}
table{border-collapse:collapse;width:100%;font-size:14px}td,th{border-bottom:1px solid #e3e9e5;padding:8px 6px;text-align:left;vertical-align:top}th{font-size:12px;color:#4a5a52}small{color:#5b6b63}
.foot{margin-top:40px;font-size:13px;color:#5b6b63;border-top:1px solid #e3e9e5;padding-top:12px}tr{break-inside:avoid}`;
  return htmlDoc(`Contekan panggilan · ${displayName(ego)}`, body, css);
}
