import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weton, hijriText, jawaText, selamatan, findWetonDates, nextHaul } from '../js/calendar.js';
import { canon, similarity, searchScore } from '../js/names.js';
import { parseFlexDate, formatDate } from '../js/util.js';
import { makePayload, composeMessage, extractPayloads, parseInviteHash, inviteHash, normalizeWa, planFor } from '../js/intake.js';
import { sampleData, makeGraph } from '../js/model.js';
import { toGedcom, fromGedcom, backupJson, parseBackup, parseKHash, kHash, cmpNum, treeSvg } from '../js/exports.js';
import { layoutTree } from '../js/layout.js';
import { numbering } from '../js/model.js';

test('weton: 17 Agustus 1945 Jumat Legi, 1 Sura 1555 (8 Juli 1633) juga Jumat Legi', () => {
  assert.equal(weton('1945-08-17').text, 'Jumat Legi');
  assert.equal(weton('1633-07-08').text, 'Jumat Legi');
  assert.equal(weton('1945-08-18').text, 'Sabtu Pahing');
  assert.equal(weton('1950'), null);
});

test('Hijriah dan tahun Jawa', () => {
  assert.equal(hijriText('1945-08-17'), '9 Ramadan 1364 H');
  assert.match(jawaText('1633-07-08'), /1 Sura 1555 \(taun Alip\)/);
});

test('selamatan: 7 hari, 40 hari, 100 hari, 1000 hari', () => {
  const s = selamatan('2024-01-01');
  const get = nama => s.find(x => x.nama === nama).iso;
  assert.equal(get('Mitung dina'), '2024-01-07');
  assert.equal(get('Matang puluh'), '2024-02-09');
  assert.equal(get('Nyatus'), '2024-04-09');
  assert.equal(get('Nyewu'), '2026-09-26');
  const t = selamatan('2024-01-01', false);
  assert.equal(t.find(x => x.nama === 'Mitung dina').iso, '2024-01-08');
});

test('haul berikutnya jatuh setelah tanggal acuan', () => {
  const h = nextHaul('2020-05-10', '2026-12-22');
  assert.ok(h.iso >= '2026-12-22');
  assert.equal(h.ke, 7);
});

test('tebak tanggal lahir dari weton', () => {
  const xs = findWetonDates({ hari: 5, pasaran: 0, fromYear: 1945, toYear: 1945 });
  assert.ok(xs.includes('1945-08-17'));
  for (const x of xs) assert.equal(weton(x).text, 'Jumat Legi');
});

test('tanggal fleksibel', () => {
  assert.deepEqual(parseFlexDate('sekitar 1950'), { date: '1950', approx: true });
  assert.deepEqual(parseFlexDate('12 Maret 1950'), { date: '1950-03-12', approx: false });
  assert.deepEqual(parseFlexDate('17-8-1945'), { date: '1945-08-17', approx: false });
  assert.deepEqual(parseFlexDate('12 agt 1950'), { date: '1950-08-12', approx: false });
  assert.equal(parseFlexDate('31-2-1950'), null);
  assert.equal(formatDate('1950-03-12'), '12 Mar 1950');
});

test('nama ejaan lama dianggap sama', () => {
  assert.equal(canon('H. Soekarno'), 'sukarno');
  assert.equal(canon('Djojo'), canon('Joyo'));
  assert.equal(canon('Moch. Tjokro'), canon('Muhammad Cokro'));
  assert.ok(similarity('Djojohadikoesoemo', 'Joyohadikusumo') > 0.95);
  assert.ok(similarity('Budi', 'Bambang') < 0.5);
  assert.ok(searchScore('sukar', ['Soekarno']) >= 0.9);
  // nama biasa yang mirip gelar tidak dibuang
  assert.equal(canon('Agung Bagus'), 'agung bagus');
});

test('kode WA: tulis, tempel, baca ulang', () => {
  const p = makePayload({ anchor: 'p00abc', self: { n: 'Budi Santoso', g: 'L', b: '11-2-1975', bp: 'Klaten', k: 'Budi' }, father: 'Slamet Riyadi',
    spouses: [{ n: 'Ani Rahayu', g: 'P', b: '1978' }], children: [{ n: 'Raka Aditya', g: 'L', b: '17-7-2005' }, { n: '' }], consent: true, at: 1 });
  const msg = composeMessage(p, 'Trah Mbah Karto');
  assert.match(msg, /Nama: Budi Santoso \(Budi\), laki-laki/);
  assert.match(msg, /1\. Raka Aditya, L, lahir 17 Jul 2005/);
  const wrapped = 'Pesan diteruskan\n' + msg.replace(/(SILSILAH:v1:.{20})/, '$1\n');
  const { payloads, errors } = extractPayloads(wrapped + '\n\n' + msg);
  assert.equal(errors.length, 0);
  assert.equal(payloads.length, 2);
  assert.deepEqual(payloads[0], p);
  assert.equal(payloads[0].s.b, '1975-02-11');
  assert.equal(payloads[0].c.length, 1);
  assert.ok(extractPayloads('SILSILAH:v1:abc').errors.length);
  assert.equal(extractPayloads('SILSILAH:v1:!!!!:END').errors.length, 1); // karakter asing: dianggap terpotong
  assert.ok(extractPayloads('SILSILAH:v1:QUJD:END').errors.length === 1); // cocok pola, tapi isinya rusak
});

test('rencana penerapan kiriman mengenali orang yang sudah ada', () => {
  let n = 0;
  const d = sampleData(() => 'p' + (++n).toString(36).padStart(5, '0'));
  const g = makeGraph(d);
  const p = makePayload({ self: { n: 'Budi Santoso' }, father: 'Slamet Riyadi', spouses: [{ n: 'Ani Rahayu' }], children: [{ n: 'Raka Aditya' }, { n: 'Bayu Baru' }], consent: true });
  const plan = planFor(d, g, p);
  assert.equal(d.people[plan.selfId].name, 'Budi Santoso');
  assert.ok(plan.spouse[0].match);
  assert.ok(plan.children[0].match);
  assert.equal(plan.children[1].match, null);
  // menantu yang orang tuanya belum tercatat tetap dikenali
  const menantu = planFor(d, g, makePayload({ self: { n: 'Ani Rahayu' }, father: 'Sutrisno', spouses: [{ n: 'Budi Santoso' }], children: [{ n: 'Raka Aditya' }], consent: true }));
  assert.equal(d.people[menantu.selfId].name, 'Ani Rahayu');
  assert.ok(menantu.spouse[0].match && menantu.children[0].match);
  // nama sama tapi orang tua tercatat berbeda: jangan langsung disamakan
  const lain = planFor(d, g, makePayload({ self: { n: 'Budi Santoso' }, father: 'Paimin', consent: true }));
  assert.equal(lain.selfId, null);
});

test('link undangan', () => {
  assert.deepEqual(parseInviteHash(inviteHash('p00abc', '0812-3456-7890')), { anchor: 'p00abc', wa: '081234567890' });
  assert.deepEqual(parseInviteHash('#isi'), { anchor: '', wa: '' });
  assert.equal(parseInviteHash('#pohon'), null);
  assert.equal(normalizeWa('0812-3456-7890'), '6281234567890');
  assert.equal(normalizeWa('+62 812 3456 7890'), '6281234567890');
  assert.match(inviteHash('p00abc', ''), /^#[a-z0-9-]+$/);
});

test('GEDCOM bolak-balik dan cadangan JSON', () => {
  let n = 0;
  const mk = () => 'p' + (++n).toString(36).padStart(5, '0');
  const d = sampleData(mk);
  const back = fromGedcom(toGedcom(d), mk);
  assert.equal(Object.keys(back.people).length, Object.keys(d.people).length);
  assert.equal(back.people[back.meta.rootId].name, 'Karto Sudiro');
  const anak = Object.values(back.people).find(p => p.name === 'Tono Wijaya');
  assert.ok(Object.values(back.links).some(l => l.child === anak.id && l.type === 'angkat'));
  const re = parseBackup(backupJson(d));
  assert.deepEqual(re.people, d.people);
  assert.throws(() => parseBackup('{"a":1}'));
});

test('tata letak: tidak ada kartu yang bertumpuk', () => {
  let n = 0;
  const d = sampleData(() => 'p' + (++n).toString(36).padStart(5, '0'));
  const g = makeGraph(d);
  const lay = layoutTree(g, d.meta.rootId, numbering(g, d.meta.rootId));
  const rows = new Map();
  for (const nd of lay.nodes) { if (!rows.has(nd.y)) rows.set(nd.y, []); rows.get(nd.y).push(nd.x); }
  for (const xs of rows.values()) {
    xs.sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= 176, 'kartu bertumpuk');
  }
  assert.ok(treeSvg(d).startsWith('<svg'));
});

test('hash name tag dan urutan nomor', () => {
  assert.equal(kHash('1.3.12', 'P', true), '#k-1-3-12-p-s');
  assert.deepEqual(parseKHash('#k-1-3-12-p-s'), { num: '1.3.12', g: 'P', spouse: true });
  assert.equal(parseKHash('#k-1-3'), null);
  assert.ok(cmpNum('1.2.10', '1.2.9') > 0);
  assert.ok(cmpNum('1.2', '1.2.1') < 0);
});
