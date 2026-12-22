// Mesin "Manggilnya apa?": mencari jalur hubungan dua orang lalu menerjemahkannya ke sebutan
// Bahasa Indonesia dan Jawa. Paham urutan lahir (Pakdhe/Paklik), awu (senioritas garis keturunan),
// ipar, besan, biras, tiri, angkat, dan saudara sepersusuan.

import { compareAge, makeGraph } from './model.js';
import { angka } from './util.js';

const UP = 0, DOWN = 1;
const COST_S = 100, MAX_S = 3, MAX_STEPS = 14;
const pick = (g, l, p, n) => (g === 'L' ? l : g === 'P' ? p : n);
const edgeCost = t => (!t || t === 'kandung' ? 1 : 1.05);

class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  less(x, y) { return x.cost < y.cost || (x.cost === y.cost && x.steps < y.steps); }
  push(x) {
    const a = this.a; a.push(x);
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (!this.less(a[i], a[p])) break; [a[i], a[p]] = [a[p], a[i]]; i = p; }
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && this.less(a[l], a[m])) m = l;
        if (r < a.length && this.less(a[r], a[m])) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]]; i = m;
      }
    }
    return top;
  }
}

// Jalur termurah dari ego ke semua orang. Satu ruas darah = naik dulu (P) lalu turun (C);
// pernikahan (S) mahal supaya hubungan darah selalu didahulukan.
export function searchFrom(g, ego) {
  const best = new Map();
  const key = (id, ph) => id + '|' + ph;
  const heap = new Heap();
  const start = { id: ego, ph: UP, cost: 0, steps: 0, prev: null, edge: null };
  best.set(key(ego, UP), start);
  heap.push(start);
  while (heap.size) {
    const cur = heap.pop();
    if (best.get(key(cur.id, cur.ph)) !== cur || cur.steps >= MAX_STEPS) continue;
    const relax = (to, ph, cost, edge) => {
      const c = cur.cost + cost;
      if (c >= (MAX_S + 1) * COST_S) return;
      const k = key(to, ph), old = best.get(k);
      if (old && old.cost <= c) return;
      const node = { id: to, ph, cost: c, steps: cur.steps + 1, prev: cur, edge };
      best.set(k, node);
      heap.push(node);
    };
    if (cur.ph === UP) for (const p of g.parentsOf(cur.id)) relax(p.id, UP, edgeCost(p.type), { k: 'P', type: p.type, secret: p.secret });
    for (const c of g.childrenOf(cur.id)) relax(c.id, DOWN, edgeCost(c.type), { k: 'C', type: c.type, secret: c.secret });
    for (const s of g.spousesOf(cur.id)) relax(s.id, UP, COST_S, { k: 'S', status: s.status, implicit: !!s.implicit });
  }
  return best;
}

export function pathTo(best, tgt) {
  const a = best.get(tgt + '|0'), b = best.get(tgt + '|1');
  const end = a && b ? (a.cost <= b.cost ? a : b) : a || b;
  if (!end) return null;
  const steps = [];
  for (let n = end; n.prev; n = n.prev) steps.push({ ...n.edge, from: n.prev.id, to: n.id });
  return { steps: steps.reverse(), cost: end.cost };
}

function mkSeg(g, nodes, steps) {
  const gen = id => g.person(id)?.gender || '';
  const up = steps.filter(s => s.k === 'P').length, down = steps.length - up;
  const start = nodes[0], end = nodes[nodes.length - 1];
  const seg = {
    up, down, nodes, start, end,
    gens: nodes.map(gen), gEnd: gen(end),
    types: steps.map(s => s.type || 'kandung'),
    via: [...new Set(steps.map(s => s.type).filter(t => t && t !== 'kandung'))],
    secret: steps.some(s => s.secret),
    seniorE: 0, ageE: compareAge(g, end, start), half: null,
    sideG: up >= 1 ? gen(nodes[1]) : '',
  };
  if (up >= 1 && down >= 1) {
    const hS = nodes[up - 1], hE = nodes[up + 1], lca = nodes[up];
    seg.seniorE = compareAge(g, hE, hS);
    const lt = [steps[up - 1].type, steps[up].type];
    if (lt.includes('susuan')) seg.half = 'susuan';
    else if (lt.includes('tiri')) seg.half = 'tiri';
    else if (lt.includes('angkat')) seg.half = 'angkat';
    else {
      const bio = id => g.parentsOf(id).filter(p => p.type === 'kandung');
      const ps = bio(hS), pe = bio(hE);
      const shared = pe.filter(p => ps.some(q => q.id === p.id));
      // Saudara tiri sebapak/seibu hanya disebut kalau data kedua orang tua memang lengkap.
      if (ps.length >= 2 && pe.length >= 2 && shared.length === 1) seg.half = gen(lca) === 'P' ? 'seibu' : 'seayah';
    }
  }
  return seg;
}

export function relFromSteps(g, ego, steps) {
  const gen = id => g.person(id)?.gender || '';
  const segs = [], spouses = [];
  let nodes = [ego], cur = [];
  for (const s of steps) {
    if (s.k === 'S') {
      segs.push(mkSeg(g, nodes, cur));
      spouses.push({ g: gen(s.to), status: s.status, implicit: s.implicit });
      nodes = [s.to]; cur = [];
    } else { nodes.push(s.to); cur.push(s); }
  }
  segs.push(mkSeg(g, nodes, cur));
  const tgt = nodes[nodes.length - 1];
  return { ego, tgt, segs, spouses, egoG: gen(ego), tgtG: gen(tgt), ageT: compareAge(g, tgt, ego) };
}

// ---------------- Sebutan ----------------

const HALF = { seayah: 'seayah', seibu: 'seibu', tiri: 'tiri', angkat: 'angkat', susuan: 'sepersusuan' };
const sibId = (g, s) => (s < 0 ? pick(g, 'Kakak laki-laki', 'Kakak perempuan', 'Kakak') : s > 0 ? pick(g, 'Adik laki-laki', 'Adik perempuan', 'Adik') : pick(g, 'Saudara laki-laki', 'Saudara perempuan', 'Saudara'));
const T = (idT, idC, jwT, jwC, extra = {}) => ({ ind: { term: idT, call: idC }, jw: { term: jwT, call: jwC }, ...extra });
const low = s => s.charAt(0).toLowerCase() + s.slice(1);
const kali = n => (n <= 1 ? '' : ` ${angka(n)} kali`);

const DIRECT = { angkat: [' angkat', ' angkat'], tiri: [' tiri', ' kuwalon'], susuan: [' susuan', ' susuan'] };

export function bloodTerms(seg) {
  const t = bloodTermsRaw(seg);
  const q = seg.up + seg.down === 1 && DIRECT[seg.types?.[0]];
  if (q) { t.ind.term += q[0]; t.jw.term += q[1]; }
  return t;
}

function bloodTermsRaw(seg) {
  const { up, down, gEnd: g } = seg;
  const k = up - down, n = Math.min(up, down);
  const tua = seg.seniorE < 0, enom = seg.seniorE > 0;
  const older = seg.ageE < 0, younger = seg.ageE > 0;
  const kecil = pick(g, 'nama / Le', 'nama / Nduk', 'nama');
  if (up === 0 && down === 0) return T('Diri sendiri', '—', 'Awake dhewe', '—');
  if (up === 0) {
    const idT = [null, pick(g, 'Anak laki-laki', 'Anak perempuan', 'Anak'), 'Cucu', 'Cicit', 'Piut'][down] || `Keturunan generasi ke-${down}`;
    const jwT = [null, 'Anak', 'Putu', 'Buyut', 'Canggah', 'Wareng', 'Udheg-udheg', 'Gantung siwur', 'Gropak senthe', 'Debog bosok', 'Galih asem'][down] || 'Turun';
    return T(idT, 'nama', jwT, kecil);
  }
  if (down === 0) {
    const idT = [null, pick(g, 'Ayah', 'Ibu', 'Orang tua'), pick(g, 'Kakek', 'Nenek', 'Kakek/nenek'), pick(g, 'Kakek buyut', 'Nenek buyut', 'Buyut')][up] || `Leluhur generasi ke-${up}`;
    const idC = [null, pick(g, 'Bapak / Ayah', 'Ibu', '—'), pick(g, 'Kakek', 'Nenek', '—'), pick(g, 'Kakek buyut', 'Nenek buyut', 'Buyut')][up] || '—';
    const jwT = [null, pick(g, 'Bapak', 'Ibu', 'Wong tuwa'), pick(g, 'Mbah Kakung', 'Mbah Putri', 'Simbah'), 'Mbah Buyut', 'Mbah Canggah', 'Mbah Wareng', 'Udheg-udheg', 'Gantung siwur', 'Gropak senthe', 'Debog bosok', 'Galih asem'][up] || 'Leluhur';
    const jwC = [null, pick(g, 'Bapak', 'Ibu', '—'), 'Mbah', 'Mbah Buyut', 'Mbah Canggah', 'Mbah Wareng'][up] || '—';
    return T(idT, idC, jwT, jwC);
  }
  if (k === 0 && n === 1) {
    const h = seg.half && HALF[seg.half] ? ` (${HALF[seg.half]})` : '';
    const jw = tua ? pick(g, 'Kangmas', 'Mbakyu', 'Sedulur tuwa') : enom ? 'Adhi' : 'Sedulur';
    return T(sibId(g, seg.seniorE) + h, tua ? 'Kak' : enom ? 'Dik' : '—', jw + h, tua ? pick(g, 'Mas', 'Mbak', '—') : enom ? 'Dhik' : '—', { awu: true });
  }
  if (k === 0) {
    const idT = (older ? 'Kakak sepupu' : younger ? 'Adik sepupu' : 'Sepupu') + kali(n - 1);
    const jwT = [null, null, 'Sedulur misanan', 'Sedulur mindhoan', 'Sedulur mentelu'][n] || 'Sedulur adoh';
    return T(idT, older ? 'Kak' : younger ? 'Dik' : '—', jwT, tua ? pick(g, 'Mas', 'Mbak', '—') : enom ? 'Dhik' : '—', { awu: true, cousin: true });
  }
  if (k === 1) {
    const idT = pick(g, 'Paman', 'Bibi', 'Paman/bibi') + (n >= 2 ? ` (sepupu${kali(n - 1)} orang tua)` : '');
    const jwT = tua ? pick(g, 'Pakdhe', 'Budhe', 'Pakdhe/Budhe') : enom ? pick(g, 'Paklik', 'Bulik', 'Paklik/Bulik') : pick(g, 'Pakdhe/Paklik', 'Budhe/Bulik', 'Pakdhe/Paklik');
    const jwC = tua ? pick(g, 'Pakdhe / Dhe', 'Budhe / Dhe', 'Dhe') : enom ? pick(g, 'Paklik / Lik', 'Bulik / Lik', 'Lik') : jwT;
    return T(idT, pick(g, 'Om', 'Tante', 'Om/Tante'), jwT, jwC, { awu: true });
  }
  if (k === 2) {
    const idT = pick(g, 'Kakek', 'Nenek', 'Kakek/nenek') + (n === 1 ? ' (saudara kakek/nenek)' : ' (sepupu kakek/nenek)');
    return T(idT, pick(g, 'Kakek', 'Nenek', '—'), pick(g, 'Mbah Kakung', 'Mbah Putri', 'Simbah'), tua ? 'Mbah Dhe' : enom ? 'Mbah Lik' : 'Mbah', { awu: true });
  }
  if (k === 3) return T(pick(g, 'Kakek buyut', 'Nenek buyut', 'Buyut') + ' (saudara buyut)', '—', 'Mbah Buyut', 'Mbah Buyut');
  if (k >= 4) return T('Leluhur (kerabat jauh)', '—', 'Leluhur', '—');
  if (k === -1) return T(pick(g, 'Keponakan laki-laki', 'Keponakan perempuan', 'Keponakan') + (n >= 2 ? ' (anak sepupu)' : ''), 'nama', 'Ponakan' + (n >= 2 ? ' (anake sedulur)' : ''), kecil);
  if (k === -2) return T('Cucu' + (n === 1 ? ' (cucu saudara)' : ' (cucu sepupu)'), 'nama', 'Putu', kecil);
  if (k === -3) return T('Cicit', 'nama', 'Buyut', kecil);
  return T('Keturunan (kerabat jauh)', 'nama', 'Turun', kecil);
}

function ipar(g, senior) {
  return T(senior < 0 ? 'Kakak ipar' : senior > 0 ? 'Adik ipar' : 'Ipar', senior < 0 ? 'Kak' : senior > 0 ? 'Dik' : '—', 'Ipe', senior < 0 ? pick(g, 'Mas', 'Mbak', '—') : senior > 0 ? 'Dhik' : '—', { awu: true });
}

const isSeg = (s, up, down) => s.up === up && s.down === down;

// Sebutan untuk pasangan (gT) dari kerabat darah R yang jalurnya `s`.
function spouseOfRelative(s, gT) {
  if (isSeg(s, 1, 0)) return T(pick(gT, 'Ayah tiri', 'Ibu tiri', 'Orang tua tiri'), pick(gT, 'Bapak', 'Ibu', '—'), pick(gT, 'Bapak kuwalon', 'Ibu kuwalon', 'Wong tuwa kuwalon'), pick(gT, 'Bapak', 'Ibu', '—'));
  if (isSeg(s, 2, 0)) return T(pick(gT, 'Kakek tiri', 'Nenek tiri', 'Kakek/nenek tiri'), pick(gT, 'Kakek', 'Nenek', '—'), pick(gT, 'Mbah Kakung (kuwalon)', 'Mbah Putri (kuwalon)', 'Simbah kuwalon'), 'Mbah');
  if (s.down === 0) return T('Pasangan leluhur', '—', 'Garwane leluhur', '—');
  if (isSeg(s, 0, 1)) return T(pick(gT, 'Menantu laki-laki', 'Menantu perempuan', 'Menantu'), 'nama', 'Mantu', 'nama');
  if (isSeg(s, 0, 2)) return T('Cucu menantu', 'nama', 'Putu mantu', 'nama');
  if (s.up === 0) return T('Pasangan keturunan', 'nama', 'Garwane turun', 'nama');
  if (isSeg(s, 1, 1)) return ipar(gT, s.seniorE);
  const k = s.up - s.down;
  if (k >= 1) { // istri Pakdhe = Budhe, suami Bulik = Paklik
    const t = bloodTerms({ ...s, gEnd: gT });
    t.ind.term = t.ind.term.replace(/ \(.*\)$/, '');
    return t;
  }
  const base = bloodTerms(s);
  const word = pick(gT, 'Suami', 'Istri', 'Pasangan');
  if (k === 0) {
    const cousin = low(base.ind.term.replace(/^(Kakak|Adik) /, ''));
    return T(`${word} ${cousin}`, s.ageE < 0 ? 'Kak' : s.ageE > 0 ? 'Dik' : '—', `Bojone ${low(base.jw.term)}`, s.seniorE < 0 ? pick(gT, 'Mas', 'Mbak', '—') : s.seniorE > 0 ? 'Dhik' : '—', { awu: true });
  }
  return T(`${word} ${low(base.ind.term)}`, 'nama', `Bojone ${low(base.jw.term)}`, 'nama');
}

// Sebutan untuk kerabat darah dari pasangan (ikut cara pasangan memanggil).
function relativeOfSpouse(s) {
  const g = s.gEnd;
  if (isSeg(s, 1, 0)) return T(pick(g, 'Ayah mertua', 'Ibu mertua', 'Mertua'), pick(g, 'Bapak', 'Ibu', '—'), pick(g, 'Bapak maratuwa', 'Ibu maratuwa', 'Maratuwa'), pick(g, 'Bapak', 'Ibu', '—'));
  if (isSeg(s, 1, 1)) return ipar(g, s.seniorE);
  if (isSeg(s, 0, 1)) return T(pick(g, 'Anak tiri laki-laki', 'Anak tiri perempuan', 'Anak tiri'), 'nama', 'Anak kuwalon', pick(g, 'nama / Le', 'nama / Nduk', 'nama'));
  if (isSeg(s, 0, 2)) return T('Cucu tiri', 'nama', 'Putu kuwalon', 'nama');
  return { ...bloodTerms(s), inherit: true };
}

function interpret(rel) {
  const { segs, spouses } = rel;
  const gT = rel.tgtG;
  if (segs.length === 1) return bloodTerms(segs[0]);
  if (segs.length === 2) {
    const [a, b] = segs, sp = spouses[0];
    if (isSeg(a, 0, 0) && isSeg(b, 0, 0)) {
      const ex = sp.status === 'cerai' ? 'Mantan ' : '';
      return T(ex + pick(gT, 'Suami', 'Istri', 'Pasangan'), '—', ex + 'Bojo (garwa)', '—');
    }
    if (isSeg(a, 0, 0)) return relativeOfSpouse(b);
    if (isSeg(b, 0, 0)) return spouseOfRelative(a, gT);
    if (isSeg(a, 0, 1) && isSeg(b, 1, 0)) return T('Besan', '—', 'Besan', '—');
    if (isSeg(a, 1, 0) && isSeg(b, 0, 1)) {
      const s = rel.ageT || 0;
      return T(sibId(gT, s) + ' tiri', s < 0 ? 'Kak' : s > 0 ? 'Dik' : '—', 'Sedulur tiri', s < 0 ? pick(gT, 'Mas', 'Mbak', '—') : s > 0 ? 'Dhik' : '—');
    }
    return T('Kerabat lewat pernikahan', '—', 'Sedulur saka pernikahan', '—');
  }
  if (segs.length === 3 && isSeg(segs[0], 0, 0) && isSeg(segs[2], 0, 0)) {
    if (isSeg(segs[1], 1, 1)) return T('Biras', '—', 'Biras', '—');
    return { ...spouseOfRelative(segs[1], gT), inherit: true };
  }
  return T('Kerabat jauh (lewat pernikahan)', '—', 'Sedulur adoh', '—');
}

export function phrase(rel) {
  const toks = [];
  rel.segs.forEach((s, i) => {
    if (i > 0) {
      const sp = rel.spouses[i - 1];
      toks.push((sp.status === 'cerai' ? 'mantan ' : '') + pick(sp.g, 'suami', 'istri', 'pasangan'));
    }
    const { up, down, gens } = s;
    const q = j => ({ angkat: ' angkat', tiri: ' tiri', susuan: ' susuan' }[s.types[j - 1]] || '');
    const parent = j => pick(gens[j], 'ayah', 'ibu', 'orang tua') + q(j);
    const child = j => pick(gens[j], 'anak', 'anak', 'anak') + q(j) + pick(gens[j], ' laki-laki', ' perempuan', '');
    if (up >= 1 && down >= 1) {
      for (let j = 1; j < up; j++) toks.push(parent(j));
      toks.push(low(sibId(gens[up + 1], s.seniorE)) + (s.half && HALF[s.half] ? ` ${HALF[s.half]}` : ''));
      for (let j = up + 2; j < gens.length; j++) toks.push(child(j));
    } else if (down === 0) {
      for (let j = 1; j <= up; j++) toks.push(parent(j));
    } else {
      for (let j = 1; j <= down; j++) toks.push(child(j));
    }
  });
  if (!toks.length) return 'kamu sendiri';
  return toks.reverse().join(' dari ') + 'mu';
}

function notesFor(rel, t) {
  const notes = [];
  const via = [...new Set(rel.segs.flatMap(s => s.via))];
  const label = { angkat: 'angkat', tiri: 'tiri', susuan: 'sepersusuan' };
  if (via.length) notes.push(`Jalur ini lewat hubungan ${via.map(v => label[v] || v).join(' dan ')}, jadi bukan hubungan darah.`);
  if (rel.segs.some(s => s.secret)) notes.push('Ada hubungan yang ditandai rahasia di jalur ini. Jangan dibagikan ke luar.');
  if (t.awu) {
    const s = rel.segs.find(x => x.up >= 1 && x.down >= 1) || rel.segs[0];
    if (s && s.up >= 1 && s.down >= 1 && s.seniorE === 0) notes.push('Urutan lahir belum lengkap, jadi Pakdhe/Paklik atau Mas/Dhik belum bisa dipastikan. Isi tanggal lahir atau "anak ke-".');
  }
  if (t.cousin) notes.push('Di adat Jawa, Mas/Mbak/Dhik untuk sepupu ikut urutan orang tua (awu), bukan umur.');
  if (t.inherit) notes.push('Ikut cara pasanganmu memanggil.');
  return notes;
}

function finish(rel, cost = 0) {
  const t = interpret(rel);
  return { found: true, cost, rel, ind: t.ind, jw: t.jw, path: phrase(rel), notes: notesFor(rel, t), secret: rel.segs.some(s => s.secret) };
}

function spouseResult(g, ego, tgt) {
  const s = g.spousesOf(ego).find(x => x.id === tgt);
  if (!s) return null;
  const rel = relFromSteps(g, ego, [{ k: 'S', status: s.status, implicit: !!s.implicit, from: ego, to: tgt }]);
  return finish(rel, 0.5);
}

export function relate(g, ego, tgt) {
  if (!g.person(ego) || !g.person(tgt)) return { found: false };
  if (ego === tgt) return finish(relFromSteps(g, ego, []), 0);
  const sp = spouseResult(g, ego, tgt);
  if (sp) return sp;
  const p = pathTo(searchFrom(g, ego), tgt);
  if (!p) return { found: false };
  return finish(relFromSteps(g, ego, p.steps), p.cost);
}

// Semua kerabat yang terjangkau dari ego, urut dari yang paling dekat.
export function relateAll(g, ego) {
  if (!g.person(ego)) return new Map();
  const best = searchFrom(g, ego);
  const out = new Map();
  for (const id of g.ids()) {
    if (id === ego) continue;
    const sp = spouseResult(g, ego, id);
    if (sp) { out.set(id, sp); continue; }
    const p = pathTo(best, id);
    if (p) out.set(id, finish(relFromSteps(g, ego, p.steps), p.cost));
  }
  return out;
}

// ---------------- Mode reuni: hitung dari nomor trah ----------------

export function parseNum(s) {
  const t = String(s || '').trim().replace(/[\s,\-/]+/g, '.').replace(/\.+/g, '.').replace(/^\.|\.$/g, '');
  if (!/^1(\.[1-9]\d{0,2})*$/.test(t)) return null;
  const parts = t.split('.').map(Number);
  return parts.length <= 16 ? parts : null;
}

// a, b: { num: '1.3.2', g: 'L'|'P'|'', spouse: bool }. spouse = orang itu pasangan dari nomor tsb.
export function relateNumbers(a, b) {
  const na = parseNum(a.num), nb = parseNum(b.num);
  if (!na || !nb) return { found: false, error: 'Nomor trah harus diawali 1, contoh 1.3.2' };
  const data = { people: {}, links: {}, unions: {} };
  const opp = g => (g === 'L' ? 'P' : g === 'P' ? 'L' : '');
  const node = parts => {
    const id = 'n' + parts.join('-');
    if (!data.people[id]) {
      data.people[id] = { id, gender: '', order: parts.length > 1 ? parts[parts.length - 1] : null, birth: {} };
      if (parts.length > 1) {
        const pid = node(parts.slice(0, -1));
        data.links['l' + id] = { id: 'l' + id, parent: pid, child: id, type: 'kandung' };
      }
    }
    return id;
  };
  const place = (x, parts) => {
    const id = node(parts);
    if (!x.spouse) { if (x.g) data.people[id].gender = x.g; return id; }
    if (!data.people[id].gender) data.people[id].gender = opp(x.g);
    const sid = 's' + id + (x.g || 'x');
    data.people[sid] = { id: sid, gender: x.g || '', birth: {} };
    data.unions['u' + sid] = { id: 'u' + sid, a: id, b: sid, status: 'menikah', order: 1 };
    return sid;
  };
  const ego = place(a, na), tgt = place(b, nb);
  return relate(makeGraph(data), ego, tgt);
}
