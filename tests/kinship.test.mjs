import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGraph, sampleData, numbering, emptyData } from '../js/model.js';
import { relate, relateAll, relateNumbers, parseNum } from '../js/kinship.js';

let n = 0;
const mk = () => 'p' + (++n).toString(36).padStart(5, '0');
const data = sampleData(mk);
const g = makeGraph(data);
const id = name => Object.values(data.people).find(p => p.name === name).id;
const rel = (a, b) => relate(g, id(a), id(b));

test('orang tua, kakek, buyut', () => {
  assert.equal(rel('Raka Aditya', 'Budi Santoso').ind.term, 'Ayah');
  assert.equal(rel('Raka Aditya', 'Ratna Kusumawati').jw.term, 'Mbah Putri');
  const b = rel('Raka Aditya', 'Karto Sudiro');
  assert.equal(b.ind.term, 'Kakek buyut');
  assert.equal(b.jw.term, 'Mbah Buyut');
  assert.equal(b.path, 'ayah dari ayah dari ayahmu');
});

test('saudara kandung pakai urutan lahir', () => {
  const r = rel('Slamet Riyadi', 'Soekarti');
  assert.equal(r.ind.term, 'Kakak perempuan');
  assert.equal(r.jw.term, 'Mbakyu');
  assert.equal(r.jw.call, 'Mbak');
  assert.equal(rel('Slamet Riyadi', 'Djoko Santoso').jw.term, 'Adhi');
});

test('Pakdhe/Paklik ditentukan dari urutan lahir orang tua', () => {
  // Djoko (anak ke-3) adalah adik Slamet (anak ke-2), jadi bagi Budi dia Paklik
  assert.equal(rel('Budi Santoso', 'Djoko Santoso').jw.term, 'Paklik');
  // Soekarti (anak ke-1) adalah kakak Slamet, jadi Budhe
  assert.equal(rel('Budi Santoso', 'Soekarti').jw.term, 'Budhe');
  assert.equal(rel('Budi Santoso', 'Soekarti').ind.term, 'Bibi');
});

test('pasangan Pakdhe ikut jadi Budhe, suami Bulik jadi Paklik', () => {
  assert.equal(rel('Budi Santoso', 'Endang Sulastri').jw.term, 'Bulik');
  assert.equal(rel('Budi Santoso', 'Harjono').jw.term, 'Pakdhe');
  assert.equal(rel('Budi Santoso', 'Harjono').ind.term, 'Paman');
  assert.equal(rel('Raka Aditya', 'Endang Sulastri').ind.term, 'Nenek');
});

test('sepupu: Mas/Mbak/Dhik ikut awu, bukan umur', () => {
  // Salsa lahir 2009, Kevin lahir 2008. Tapi ayah Salsa (1.2.1) kakak dari ibu Kevin (1.2.2).
  const r = relate(g, id('Salsa Putri'), id('Kevin Ardiansyah'));
  assert.equal(r.ind.term, 'Kakak sepupu');
  assert.equal(r.jw.term, 'Sedulur misanan');
  assert.equal(r.jw.call, 'Dhik');
  assert.equal(relate(g, id('Kevin Ardiansyah'), id('Salsa Putri')).jw.call, 'Mbak');
  assert.equal(rel('Kevin Ardiansyah', 'Alya Zahra').jw.term, 'Sedulur mindhoan');
});

test('mertua, ipar, biras, besan, menantu', () => {
  assert.equal(rel('Ani Rahayu', 'Ratna Kusumawati').ind.term, 'Ibu mertua');
  assert.equal(rel('Ani Rahayu', 'Rina Wulandari').ind.term, 'Adik ipar');
  assert.equal(rel('Ani Rahayu', 'Rina Wulandari').jw.term, 'Ipe');
  assert.equal(rel('Slamet Riyadi', 'Harjono').ind.term, 'Kakak ipar');
  assert.equal(rel('Ani Rahayu', 'Doni Kurniawan').ind.term, 'Biras');
  assert.equal(rel('Slamet Riyadi', 'Ani Rahayu').ind.term, 'Menantu perempuan');
  assert.equal(rel('Karto Sudiro', 'Ani Rahayu').ind.term, 'Cucu menantu');
});

test('besan dari data kecil', () => {
  const d = emptyData();
  const P = (pid, gender) => { d.people[pid] = { id: pid, name: pid, gender, birth: {} }; };
  ['ayahA', 'anakA'].forEach((x, i) => P(x, i ? 'L' : 'L'));
  ['ibuB', 'anakB'].forEach(x => P(x, 'P'));
  d.links.l1 = { id: 'l1', parent: 'ayahA', child: 'anakA', type: 'kandung' };
  d.links.l2 = { id: 'l2', parent: 'ibuB', child: 'anakB', type: 'kandung' };
  d.unions.u1 = { id: 'u1', a: 'anakA', b: 'anakB', status: 'menikah', order: 1 };
  const gg = makeGraph(d);
  assert.equal(relate(gg, 'ayahA', 'ibuB').ind.term, 'Besan');
  assert.equal(relate(gg, 'anakB', 'ayahA').ind.term, 'Ayah mertua');
});

test('saudara seayah, ibu tiri, mantan istri', () => {
  assert.equal(rel('Yoga Pratama', 'Sekar Ayu Ningrum').ind.term, 'Adik perempuan (seayah)');
  assert.equal(rel('Yoga Pratama', 'Tutik Handayani').ind.term, 'Ibu tiri');
  assert.equal(rel('Yoga Pratama', 'Tutik Handayani').jw.term, 'Ibu kuwalon');
  assert.equal(rel('Bambang Hartono', 'Lina Marlina').ind.term, 'Mantan Istri');
  assert.equal(rel('Tutik Handayani', 'Yoga Pratama').ind.term, 'Anak tiri laki-laki');
});

test('anak angkat rahasia: terlihat di layar admin, tersembunyi kalau tidak dibuka', () => {
  const r = rel('Eko Saputro', 'Tono Wijaya');
  assert.equal(r.ind.term, 'Adik laki-laki (angkat)');
  assert.ok(r.secret);
  const hidden = relate(makeGraph(data, { revealSecret: false }), id('Eko Saputro'), id('Tono Wijaya'));
  assert.equal(hidden.ind.term, 'Adik laki-laki');
  assert.ok(!hidden.secret);
  assert.equal(hidden.notes.length, 0);
});

test('hubungan langsung angkat/tiri/susuan diberi label', () => {
  const d = emptyData();
  for (const [pid, gender] of [['ibu', 'P'], ['anak', 'L'], ['ibususu', 'P']]) d.people[pid] = { id: pid, name: pid, gender, birth: {} };
  d.links.a = { id: 'a', parent: 'ibu', child: 'anak', type: 'angkat' };
  d.links.b = { id: 'b', parent: 'ibususu', child: 'anak', type: 'susuan' };
  const gg = makeGraph(d);
  assert.equal(relate(gg, 'anak', 'ibu').ind.term, 'Ibu angkat');
  assert.equal(relate(gg, 'ibu', 'anak').ind.term, 'Anak laki-laki angkat');
  assert.equal(relate(gg, 'anak', 'ibususu').ind.term, 'Ibu susuan');
  assert.equal(relate(gg, 'anak', 'ibu').path, 'ibu angkatmu');
});

test('saudara tiri bawaan', () => {
  const d = emptyData();
  for (const [pid, gender, date] of [['ayah', 'L'], ['aku', 'L', '2000'], ['ibutiri', 'P'], ['bawaan', 'P', '1998']]) d.people[pid] = { id: pid, name: pid, gender, birth: { date: date || '' } };
  d.links.a = { id: 'a', parent: 'ayah', child: 'aku', type: 'kandung' };
  d.links.b = { id: 'b', parent: 'ibutiri', child: 'bawaan', type: 'kandung' };
  d.unions.u = { id: 'u', a: 'ayah', b: 'ibutiri', status: 'menikah', order: 2 };
  const r = relate(makeGraph(d), 'aku', 'bawaan');
  assert.equal(r.ind.term, 'Kakak perempuan tiri');
  assert.equal(r.path, 'anak perempuan dari istri dari ayahmu');
});

test('darah didahulukan daripada jalur pernikahan', () => {
  const all = relateAll(g, id('Raka Aditya'));
  assert.equal(all.size, Object.keys(data.people).length - 1);
  assert.equal(all.get(id('Budi Santoso')).rel.spouses.length, 0);
});

test('urutan lahir belum lengkap memberi catatan', () => {
  const d = emptyData();
  for (const pid of ['ortu', 'a', 'b', 'anakB']) d.people[pid] = { id: pid, name: pid, gender: 'L', birth: {} };
  d.links.x = { id: 'x', parent: 'ortu', child: 'a', type: 'kandung' };
  d.links.y = { id: 'y', parent: 'ortu', child: 'b', type: 'kandung' };
  d.links.z = { id: 'z', parent: 'b', child: 'anakB', type: 'kandung' };
  const r = relate(makeGraph(d), 'anakB', 'a');
  assert.equal(r.jw.term, 'Pakdhe/Paklik');
  assert.ok(r.notes.some(t => t.includes('Urutan lahir belum lengkap')));
});

test('nomor trah', () => {
  const num = numbering(g, data.meta.rootId);
  assert.equal(num.get(id('Raka Aditya')).num, '1.2.1.1');
  assert.equal(num.get(id('Tono Wijaya')).num, '1.3.3');
  assert.equal(num.get(id('Bambang Hartono')).branch, 5);
  assert.equal(num.has(id('Ani Rahayu')), false);
});

test('mode reuni: hitung dari nomor trah saja', () => {
  assert.deepEqual(parseNum('1.3.2'), [1, 3, 2]);
  assert.deepEqual(parseNum(' 1 3 2 '), [1, 3, 2]);
  assert.equal(parseNum('2.1'), null);
  assert.equal(parseNum('1.0'), null);
  const a = relateNumbers({ num: '1.2.1.1', g: 'L' }, { num: '1.3', g: 'L' });
  assert.equal(a.jw.call, 'Mbah Lik');
  const b = relateNumbers({ num: '1.3.1', g: 'L' }, { num: '1.2.1', g: 'L' });
  assert.equal(b.jw.call, 'Mas');
  const c = relateNumbers({ num: '1.2.1', g: 'P', spouse: true }, { num: '1.2.2', g: 'P' });
  assert.equal(c.ind.term, 'Adik ipar');
  const d = relateNumbers({ num: '1.2', g: 'L' }, { num: '1.3.1', g: 'P' });
  assert.equal(d.ind.term, 'Keponakan perempuan');
  assert.equal(relateNumbers({ num: 'x' }, { num: '1' }).found, false);
});
