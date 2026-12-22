// Keadaan aplikasi bersama dan operasi data tingkat tinggi (tambah anak, pasangan, hapus orang, dst).

import { emptyData, makeGraph, numbering, displayName } from './model.js';
import { uid } from './util.js';
import { lsGet, lsSet } from './store.js';

const EMPTY = emptyData();
const readJson = (k, d) => { try { return JSON.parse(lsGet(k) || '') ?? d; } catch { return d; } };

export const S = {
  store: null,
  get data() { return this.store ? this.store.data : EMPTY; },
  g: makeGraph(EMPTY),
  num: new Map(),
  view: 'pohon',
  sel: null,
  ego: lsGet('silsilah.ego') || null,
  other: null,
  reveal: lsGet('silsilah.reveal') === '1',
  showSpouses: lsGet('silsilah.spouses') !== '0',
  collapsed: new Set(readJson('silsilah.collapsed', [])),
  tree: { x: 0, y: 0, k: 1, fitted: false },
  listMode: false,
  version: 0,
};

export function derive() {
  S.g = makeGraph(S.data, { revealSecret: S.reveal });
  S.num = numbering(S.g, S.data.meta.rootId);
  if (S.ego && !S.data.people[S.ego]) S.ego = null;
  if (S.sel && !S.data.people[S.sel]) S.sel = null;
  S.version++;
}

export const canEdit = () => !!S.store?.canEdit();

// Di mode contoh, pilihan "ini saya" dan cabang yang dilipat tidak disimpan supaya tidak menimpa pilihan
// untuk data sendiri.
export function setEgo(id) {
  S.ego = id || null;
  if (!S.store?.demo) lsSet('silsilah.ego', id || '');
}

export function saveCollapsed() {
  if (!S.store?.demo) lsSet('silsilah.collapsed', JSON.stringify([...S.collapsed]));
}

export function label(id) {
  const p = S.data.people[id];
  if (!p) return '';
  const n = S.num.get(id);
  return displayName(p) + (n ? ` · ${n.num}` : '');
}

export function blankPerson(fields = {}) {
  return {
    id: uid(), name: '', nick: '', pre: '', post: '', gender: '', order: null,
    birth: { date: '', approx: false, place: '' },
    death: { dead: false, date: '', approx: false, place: '', grave: '' },
    wa: '', note: '', certainty: 'cerita', aliases: [], createdAt: Date.now(),
    ...fields,
  };
}

export function addPerson(fields) {
  const p = blankPerson(fields);
  return S.store.put('people', p) ? p.id : null;
}

export function updatePerson(id, patch) {
  const p = S.data.people[id];
  if (!p) return false;
  const next = { ...p, ...patch };
  if (patch.birth) next.birth = { ...p.birth, ...patch.birth };
  if (patch.death) next.death = { ...p.death, ...patch.death };
  return S.store.put('people', next);
}

// Apakah `a` leluhur dari `b`? (untuk mencegah lingkaran: orang jadi leluhurnya sendiri)
export function isAncestor(a, b) {
  const seen = new Set();
  const st = [b];
  while (st.length) {
    const x = st.pop();
    for (const p of S.g.parentsOf(x)) {
      if (p.id === a) return true;
      if (!seen.has(p.id)) { seen.add(p.id); st.push(p.id); }
    }
  }
  return false;
}

export function addLink(parent, child, type = 'kandung', secret = false) {
  if (!parent || !child || parent === child) return { error: 'Orang tidak bisa jadi orang tuanya sendiri.' };
  if (Object.values(S.data.links).some(l => l.parent === parent && l.child === child)) return { error: 'Hubungan ini sudah tercatat.' };
  if (isAncestor(child, parent)) return { error: 'Tidak bisa: orang ini sudah tercatat sebagai leluhurnya.' };
  const l = { id: uid(), parent, child, type, secret: !!secret };
  return S.store.put('links', l) ? { id: l.id } : { error: 'Tidak bisa menyimpan.' };
}

export function addUnion(a, b, status = 'menikah') {
  if (!a || !b || a === b) return { error: 'Pilih dua orang yang berbeda.' };
  if (Object.values(S.data.unions).some(u => (u.a === a && u.b === b) || (u.a === b && u.b === a))) return { error: 'Pernikahan ini sudah tercatat.' };
  const order = Object.values(S.data.unions).filter(u => u.a === a || u.b === a).length + 1;
  const u = { id: uid(), a, b, status, order };
  return S.store.put('unions', u) ? { id: u.id } : { error: 'Tidak bisa menyimpan.' };
}

export function removePerson(id) {
  for (const l of Object.values(S.data.links)) if (l.parent === id || l.child === id) S.store.del('links', l.id);
  for (const u of Object.values(S.data.unions)) if (u.a === id || u.b === id) S.store.del('unions', u.id);
  S.store.del('people', id);
  if (S.data.meta.rootId === id) S.store.setMeta({ rootId: '' });
  if (S.ego === id) setEgo(null);
  if (S.sel === id) S.sel = null;
}

// Urutan anak berikutnya untuk orang tua ini.
export function nextOrder(parentId) {
  const kids = S.g.childrenOf(parentId).map(c => S.data.people[c.id]).filter(Boolean);
  return kids.length ? Math.max(0, ...kids.map(k => k.order || 0)) + 1 : 1;
}

// Pasangan yang paling mungkin jadi orang tua lain untuk anak baru.
export function defaultCoParent(id) {
  const sp = S.g.spousesOf(id).filter(s => s.status !== 'cerai');
  return sp.length === 1 ? sp[0].id : sp.find(s => !s.implicit)?.id || null;
}
