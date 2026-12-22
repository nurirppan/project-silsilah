// Model data silsilah: orang, hubungan orang tua-anak, dan pernikahan.
// Data mentah: { meta, people:{id:person}, links:{id:link}, unions:{id:union}, inbox:{id:item} }
// person: { id, name, nick, pre, post, gender:'L'|'P'|'', order, birth:{date,approx,place},
//           death:{dead,date,approx,place,grave}, wa, note, certainty, aliases:[{type,name}], createdAt }
// link:   { id, parent, child, type:'kandung'|'angkat'|'tiri'|'susuan', secret }
// union:  { id, a, b, status:'menikah'|'cerai', order }

export const LINK_TYPES = ['kandung', 'angkat', 'tiri', 'susuan'];

export function emptyData() {
  return { meta: { trahName: '', rootId: '', culture: 'jw', appUrl: '' }, people: {}, links: {}, unions: {}, inbox: {} };
}

// Gelar belakang ditulis dengan koma sesuai kebiasaan Indonesia: "Djoko Santoso, S.H.".
export function displayName(p) {
  if (!p) return '';
  const base = [p.pre, p.name].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  const post = String(p.post || '').replace(/^[\s,]+/, '').trim();
  return (base && post ? `${base}, ${post}` : base || post) || '(tanpa nama)';
}

export function shortName(p) {
  if (!p) return '';
  return p.nick || (p.name || '').split(/\s+/)[0] || '(tanpa nama)';
}

export function isDead(p) {
  return !!p?.death?.dead;
}

export function lifeYears(p, { living = true } = {}) {
  const by = p?.birth?.date?.slice(0, 4) || '';
  const dy = p?.death?.date?.slice(0, 4) || '';
  const ab = p?.birth?.approx ? '±' : '';
  if (isDead(p)) return `${by ? ab + by : '?'}–${dy || '?'}`;
  return living && by ? `l. ${ab}${by}` : '';
}

// Indeks yang dibangun ulang tiap data berubah. Pasangan tanpa catatan pernikahan tapi punya anak
// bersama dianggap pasangan juga (implicit), supaya hubungan lewat anak tetap terbaca.
// revealSecret=false: hubungan yang ditandai rahasia tampil sebagai anak kandung biasa.
export function makeGraph(data, { revealSecret = true } = {}) {
  const people = data.people || {};
  const par = new Map(), chi = new Map(), sp = new Map();
  const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const l of Object.values(data.links || {})) {
    if (!people[l.parent] || !people[l.child] || l.parent === l.child) continue;
    const hide = l.secret && !revealSecret;
    const type = hide ? 'kandung' : l.type || 'kandung';
    const secret = !!l.secret && !hide;
    push(par, l.child, { id: l.parent, type, secret, link: l.id });
    push(chi, l.parent, { id: l.child, type, secret, link: l.id });
  }
  const seen = new Set();
  const unions = Object.values(data.unions || {}).filter(u => people[u.a] && people[u.b] && u.a !== u.b);
  unions.sort((x, y) => (x.order || 0) - (y.order || 0));
  for (const u of unions) {
    const key = [u.a, u.b].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    push(sp, u.a, { id: u.b, status: u.status || 'menikah', order: u.order || 0, union: u.id });
    push(sp, u.b, { id: u.a, status: u.status || 'menikah', order: u.order || 0, union: u.id });
  }
  for (const [child, ps] of par) {
    const bio = ps.filter(p => p.type === 'kandung' || p.type === 'angkat');
    for (let i = 0; i < bio.length; i++) for (let j = i + 1; j < bio.length; j++) {
      const key = [bio[i].id, bio[j].id].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      push(sp, bio[i].id, { id: bio[j].id, status: 'menikah', order: 99, implicit: true });
      push(sp, bio[j].id, { id: bio[i].id, status: 'menikah', order: 99, implicit: true });
    }
    void child;
  }
  return {
    data,
    person: id => people[id],
    ids: () => Object.keys(people),
    parentsOf: id => par.get(id) || [],
    childrenOf: id => chi.get(id) || [],
    spousesOf: id => sp.get(id) || [],
  };
}

export function shareParent(g, a, b) {
  const pa = new Set(g.parentsOf(a).map(p => p.id));
  return g.parentsOf(b).some(p => pa.has(p.id));
}

// -1: a lebih tua dari b, 1: a lebih muda, 0: tidak diketahui.
export function compareAge(g, a, b) {
  const pa = g.person(a), pb = g.person(b);
  if (!pa || !pb || a === b) return 0;
  const da = pa.birth?.date || '', db = pb.birth?.date || '';
  if (da && db) {
    const n = Math.min(da.length, db.length);
    const x = da.slice(0, n), y = db.slice(0, n);
    if (x !== y) return x < y ? -1 : 1;
  }
  if (pa.order && pb.order && pa.order !== pb.order && shareParent(g, a, b)) return pa.order < pb.order ? -1 : 1;
  return 0;
}

const sortKey = (g, id) => {
  const p = g.person(id);
  return [p.order || 999, p.birth?.date || '9999', p.createdAt || 0, p.name || ''];
};

export function cmpKeys(a, b) {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  return 0;
}

// Anak yang dihitung sebagai keturunan dalam trah: kandung dan angkat (anak tiri dan susuan tidak).
export function trahChildren(g, id) {
  const kids = [...new Set(g.childrenOf(id).filter(c => c.type === 'kandung' || c.type === 'angkat').map(c => c.id))];
  return kids.sort((a, b) => cmpKeys(sortKey(g, a), sortKey(g, b)));
}

// Nomor trah gaya d'Aboville: akar = 1, anak ke-3 = 1.3, cucu dari anak ke-3 = 1.3.k, dst.
export function numbering(g, rootId) {
  const res = new Map();
  if (!rootId || !g.person(rootId)) return res;
  res.set(rootId, { num: '1', depth: 0, branch: 0, parent: null });
  const q = [rootId];
  while (q.length) {
    const id = q.shift();
    const info = res.get(id);
    trahChildren(g, id).forEach((cid, i) => {
      if (res.has(cid)) return;
      res.set(cid, { num: `${info.num}.${i + 1}`, depth: info.depth + 1, branch: info.depth === 0 ? i + 1 : info.branch, parent: id });
      q.push(cid);
    });
  }
  return res;
}

// Pasangan yang ditampilkan di samping orang: yang tercatat dulu (urut), lalu yang implisit.
export function displaySpouses(g, id) {
  return g.spousesOf(id).slice().sort((x, y) => (x.order || 0) - (y.order || 0));
}

export function otherParent(g, childId, parentId) {
  const ps = g.parentsOf(childId).filter(p => p.id !== parentId && (p.type === 'kandung' || p.type === 'angkat'));
  return ps[0]?.id || null;
}

export function countDescendants(g, id, limit = 100000) {
  const seen = new Set();
  const st = [id];
  while (st.length && seen.size < limit) {
    const x = st.pop();
    for (const c of trahChildren(g, x)) if (!seen.has(c)) { seen.add(c); st.push(c); }
  }
  return seen.size;
}

// ---------- Data contoh (fiktif), dimuat hanya kalau pengguna memintanya ----------
export function sampleData(makeId) {
  const d = emptyData();
  d.meta.trahName = 'Trah Mbah Karto Sudiro';
  let t = 1;
  const P = (name, gender, extra = {}) => {
    const id = makeId();
    d.people[id] = { id, name, nick: '', pre: '', post: '', gender, order: null, birth: { date: '', approx: false, place: '' },
      death: { dead: false, date: '', approx: false, place: '', grave: '' }, wa: '', note: '', certainty: 'cerita', aliases: [], createdAt: t++, ...extra };
    return id;
  };
  const kid = (parent, child, type = 'kandung', secret = false) => { const id = makeId(); d.links[id] = { id, parent, child, type, secret }; };
  const wed = (a, b, status = 'menikah', order = 1) => { const id = makeId(); d.unions[id] = { id, a, b, status, order }; };
  const b = (date, place = '', approx = false) => ({ date, approx, place });
  const dead = (date, grave = '', approx = false) => ({ dead: true, date, approx, place: '', grave });

  const karto = P('Karto Sudiro', 'L', { nick: 'Mbah Karto', birth: b('1918', 'Klaten', true), death: dead('1989-11-03', 'Makam Dusun Krajan, Klaten'), certainty: 'dokumen' });
  const siti = P('Siti Djuwariyah', 'P', { nick: 'Mbah Siti', birth: b('1924-02-14', 'Klaten'), death: dead('2008-06-21', 'Makam Dusun Krajan, Klaten') });
  wed(karto, siti);
  d.meta.rootId = karto;

  const anak = [
    ['Soekarti', 'P', '1946-05-02', 'Bu Karti'],
    ['Slamet Riyadi', 'L', '1949-08-17', 'Pak Slamet'],
    ['Djoko Santoso', 'L', '1952-01-20', 'Pak Djoko'],
    ['Sri Wahyuni', 'P', '1955-10-09', 'Bu Yuni'],
    ['Bambang Hartono', 'L', '1959-03-30', 'Pak Bambang'],
  ].map(([name, g, date, nick], i) => {
    const id = P(name, g, { nick, order: i + 1, birth: b(date, 'Klaten') });
    kid(karto, id); kid(siti, id);
    return id;
  });
  const [karti, slamet, djoko, yuni, bambang] = anak;
  d.people[slamet].death = dead('2019-04-11', 'TPU Karet Bivak, Jakarta');

  const pas = (who, name, g, date) => { const id = P(name, g, { birth: b(date) }); wed(who, id); return id; };
  const harjo = pas(karti, 'Harjono', 'L', '1942');
  d.people[harjo].birth.approx = true;
  const ratna = pas(slamet, 'Ratna Kusumawati', 'P', '1953-07-07');
  const endang = pas(djoko, 'Endang Sulastri', 'P', '1956-12-12');
  const hadi = pas(yuni, 'Hadi Purnomo', 'L', '1951-04-04');
  const lina = P('Lina Marlina', 'P', { birth: b('1962-09-19') });
  wed(bambang, lina, 'cerai', 1);
  const tutik = P('Tutik Handayani', 'P', { birth: b('1968-02-02') });
  wed(bambang, tutik, 'menikah', 2);

  const cucu = (ayah, ibu, list) => list.map(([name, g, date, nick, extra], i) => {
    const id = P(name, g, { nick: nick || '', order: i + 1, birth: b(date), ...(extra || {}) });
    kid(ayah, id); kid(ibu, id);
    return id;
  });
  const [dewi, agus] = cucu(harjo, karti, [['Dewi Lestari', 'P', '1968-03-01', 'Dewi'], ['Agus Prasetyo', 'L', '1971-06-15', 'Agus']]);
  const [budi, rina] = cucu(slamet, ratna, [['Budi Santoso', 'L', '1975-02-11', 'Budi'], ['Rina Wulandari', 'P', '1979-11-23', 'Rina']]);
  const [eko, fajar] = cucu(djoko, endang, [['Eko Saputro', 'L', '1980-01-05', 'Eko'], ['Fajar Nugroho', 'L', '1983-05-27', 'Fajar']]);
  const [nanik] = cucu(hadi, yuni, [['Nanik Suryani', 'P', '1977-08-08', 'Nanik']]);
  const [yoga] = cucu(bambang, lina, [['Yoga Pratama', 'L', '1988-10-10', 'Yoga']]);
  const [sekar] = cucu(bambang, tutik, [['Sekar Ayu Ningrum', 'P', '1997-04-21', 'Sekar']]);
  // anak angkat Pak Djoko, ditandai rahasia
  const tono = P('Tono Wijaya', 'L', { nick: 'Tono', order: 3, birth: b('1986-12-01') });
  kid(djoko, tono, 'angkat', true); kid(endang, tono, 'angkat', true);

  const ani = pas(budi, 'Ani Rahayu', 'P', '1978-05-05');
  const doni = pas(rina, 'Doni Kurniawan', 'L', '1977-03-03');
  const sari = pas(eko, 'Sari Indah', 'P', '1984-09-09');
  pas(dewi, 'Wahyu Hidayat', 'L', '1965');
  cucu(budi, ani, [['Raka Aditya', 'L', '2005-07-17', 'Raka'], ['Salsa Putri', 'P', '2009-01-30', 'Salsa']]);
  cucu(doni, rina, [['Kevin Ardiansyah', 'L', '2008-12-24', 'Kevin']]);
  cucu(eko, sari, [['Alya Zahra', 'P', '2012-06-06', 'Alya']]);
  void [agus, fajar, nanik, yoga, sekar];
  return d;
}
