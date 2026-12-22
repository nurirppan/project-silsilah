// Tata letak pohon keturunan: setiap anggota trah tampil bersama pasangannya,
// anak-anaknya di bawah, urut sesuai urutan lahir. Hasilnya koordinat kartu + garis (path SVG).

import { trahChildren, displaySpouses, otherParent } from './model.js';

export const SIZES = { CW: 176, CH: 66, SG: 14, HG: 26, VG: 70 };

export function layoutTree(g, rootId, numMap, { collapsed = new Set(), spouses = true, sizes = SIZES } = {}) {
  const { CW, CH, SG, HG, VG } = sizes;
  const nodes = [], marriages = [], edges = [];
  if (!rootId || !g.person(rootId)) return { nodes, marriages, edges, width: 0, height: 0 };

  const kidsOf = id => {
    if (collapsed.has(id)) return [];
    const mine = numMap.get(id);
    return trahChildren(g, id).filter(k => numMap.get(k)?.parent === id && mine);
  };
  const spousesOf = id => (spouses ? displaySpouses(g, id).filter(s => g.person(s.id)) : []);

  const meas = new Map();
  const measure = id => {
    const sp = spousesOf(id);
    const unitW = CW * (1 + sp.length) + SG * sp.length;
    const kids = kidsOf(id);
    let kidsW = 0;
    for (const k of kids) kidsW += measure(k).w;
    kidsW += Math.max(0, kids.length - 1) * HG;
    const m = { w: Math.max(unitW, kidsW), unitW, kidsW, kids, sp };
    meas.set(id, m);
    return m;
  };
  const rootM = measure(rootId);
  let maxY = 0;

  const place = (id, x0, y) => {
    const m = meas.get(id);
    const ux = x0 + (m.w - m.unitW) / 2;
    // pasangan pertama di kiri kalau pasangannya lebih dari satu, sisanya di kanan
    const left = m.sp.length >= 2 ? [m.sp[0]] : [];
    const right = m.sp.length >= 2 ? m.sp.slice(1) : m.sp;
    let cx = ux;
    const slot = new Map();
    for (const s of left) { nodes.push({ id: s.id, x: cx, y, kind: 'spouse', of: id, status: s.status }); slot.set(s.id, cx); cx += CW + SG; }
    const mx = cx;
    nodes.push({ id, x: mx, y, kind: 'member', info: numMap.get(id), collapsed: collapsed.has(id), hasKids: trahChildren(g, id).some(k => numMap.get(k)?.parent === id) });
    cx += CW + SG;
    for (const s of right) { nodes.push({ id: s.id, x: cx, y, kind: 'spouse', of: id, status: s.status }); slot.set(s.id, cx); cx += CW + SG; }
    for (const s of m.sp) {
      const sx = slot.get(s.id);
      const a = Math.min(sx, mx) + CW, b = Math.max(sx, mx);
      marriages.push({ x1: a, x2: b, y: y + CH / 2, status: s.status, adjacent: Math.abs(sx - mx) === CW + SG });
    }
    maxY = Math.max(maxY, y + CH);
    if (!m.kids.length) return;

    // titik asal garis anak: celah antara anggota dan pasangan yang jadi orang tua lainnya
    const origin = kid => {
      const op = otherParent(g, kid, id);
      if (op && slot.has(op)) {
        const sx = slot.get(op);
        if (Math.abs(sx - mx) === CW + SG) return { x: (Math.min(sx, mx) + CW + Math.max(sx, mx)) / 2, y: y + CH / 2 };
      }
      return { x: mx + CW / 2, y: y + CH };
    };
    const ky = y + CH + VG;
    let kx = x0 + (m.w - m.kidsW) / 2;
    const groups = new Map();
    for (const k of m.kids) {
      place(k, kx, ky);
      const km = meas.get(k);
      const kidLeft = m.kids.length ? kx + (km.w - km.unitW) / 2 + (km.sp.length >= 2 ? CW + SG : 0) : kx;
      const o = origin(k);
      const key = o.x + ',' + o.y;
      if (!groups.has(key)) groups.set(key, { o, xs: [] });
      groups.get(key).xs.push(kidLeft + CW / 2);
      kx += km.w + HG;
    }
    let gi = 0;
    for (const { o, xs } of groups.values()) {
      const bar = y + CH + VG / 2 - 6 + gi * 8;
      const lo = Math.min(o.x, ...xs), hi = Math.max(o.x, ...xs);
      let d = `M${o.x} ${o.y}V${bar}M${lo} ${bar}H${hi}`;
      for (const x of xs) d += `M${x} ${bar}V${ky}`;
      edges.push({ d, from: id });
      gi++;
    }
  };
  place(rootId, 0, 0);
  return { nodes, marriages, edges, width: rootM.w, height: maxY };
}

// Warna cabang: dipakai di kartu, spanduk, dan name tag.
export const BRANCH_COLORS = ['#1f7a4d', '#c2410c', '#1d4ed8', '#a21caf', '#b45309', '#0f766e', '#be123c', '#4d7c0f', '#6d28d9', '#0369a1'];
export const branchColor = b => (b ? BRANCH_COLORS[(b - 1) % BRANCH_COLORS.length] : '#5b6b63');
