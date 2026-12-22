// Data contoh untuk mode demo dan tombol "Lihat contoh". Semua orang, nama, tempat, dan tanggal di sini
// fiktif. Dibangun di atas sampleData (yang juga dipakai tes) lalu dilengkapi: lima generasi, anak angkat
// yang dirahasiakan, ibu tiri, saudara susuan, anak kembar, cerai lalu menikah lagi, wafat baru-baru ini
// (supaya jadwal selamatan terlihat), dan kiriman WhatsApp yang menunggu ditinjau.

import { sampleData } from './model.js';
import { makePayload } from './intake.js';

const DAY = 86400000;
const iso = t => new Date(t).toISOString().slice(0, 10);

// Orang yang dianggap "aku" saat demo dibuka: cicit Mbah Karto, supaya sebutan di pohon langsung terlihat.
export const DEMO_EGO_NAME = 'Raka Aditya';

export function demoData(makeId, now = Date.now()) {
  const d = sampleData(makeId);
  const id = name => {
    const p = Object.values(d.people).find(x => x.name === name);
    if (!p) throw new Error('Data contoh tidak lengkap: ' + name);
    return p.id;
  };
  let t = Object.keys(d.people).length;
  const person = (name, gender, extra = {}) => {
    const pid = makeId();
    d.people[pid] = {
      id: pid, name, nick: '', pre: '', post: '', gender, order: null,
      birth: { date: '', approx: false, place: '' },
      death: { dead: false, date: '', approx: false, place: '', grave: '' },
      wa: '', note: '', certainty: 'cerita', aliases: [], createdAt: ++t, ...extra,
    };
    return pid;
  };
  const link = (parent, child, type = 'kandung', secret = false) => { const lid = makeId(); d.links[lid] = { id: lid, parent, child, type, secret }; };
  const marry = (a, b, status = 'menikah', order = 1) => { const uidv = makeId(); d.unions[uidv] = { id: uidv, a, b, status, order }; };
  const born = (date, place = '', approx = false) => ({ date, approx, place });
  const kids = (father, mother, list) => list.map(([name, g, date, place, extra], i) => {
    const pid = person(name, g, { order: i + 1, birth: born(date, place), ...(extra || {}) });
    if (father) link(father, pid);
    if (mother) link(mother, pid);
    return pid;
  });
  const set = (name, patch) => {
    const p = d.people[id(name)];
    for (const [k, v] of Object.entries(patch)) p[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...p[k], ...v } : v;
  };

  // ---- melengkapi orang yang sudah ada ----
  set('Karto Sudiro', { pre: 'Ki', aliases: [{ type: 'lain', name: 'Paiman' }], note: 'Nama kecil Paiman. Petani dan dalang wayang kulit di Dusun Krajan.' });
  set('Siti Djuwariyah', { note: 'Berjualan jamu gendong di Pasar Gedhe sampai 1980-an.', certainty: 'dokumen' });
  set('Soekarti', { note: 'Guru SD Krajan 1968 sampai 2001.' });
  set('Slamet Riyadi', { birth: { place: 'Klaten' }, certainty: 'dokumen' });
  set('Djoko Santoso', { post: 'S.H.', birth: { place: 'Klaten' } });
  set('Bambang Hartono', { post: 'S.T.' });
  set('Harjono', {
    certainty: 'belum', note: 'Tahun lahir menurut cerita Bu Karti, belum ada dokumen.',
    death: { dead: true, date: iso(now - 58 * DAY), approx: false, place: 'Klaten', grave: 'Makam Dusun Krajan, Klaten' },
  });
  set('Ratna Kusumawati', { birth: { place: 'Surakarta' } });
  set('Endang Sulastri', { birth: { place: 'Boyolali' } });
  set('Hadi Purnomo', { birth: { place: 'Semarang' } });
  set('Dewi Lestari', { birth: { place: 'Klaten' } });
  set('Budi Santoso', { birth: { place: 'Jakarta' } });
  set('Rina Wulandari', { birth: { place: 'Jakarta' } });
  set('Eko Saputro', { birth: { place: 'Surakarta' } });
  set('Fajar Nugroho', { birth: { place: 'Surakarta' } });
  set('Nanik Suryani', { birth: { place: 'Semarang' } });
  set('Yoga Pratama', { birth: { place: 'Jakarta' } });
  set('Sekar Ayu Ningrum', { birth: { place: 'Bekasi' } });
  set('Raka Aditya', { birth: { place: 'Jakarta' }, note: 'Pengurus muda trah, yang menyiapkan halal bihalal.' });

  // ---- cabang Bu Karti: sampai generasi kelima (canggah dari Mbah Karto) ----
  const dewi = id('Dewi Lestari');
  const wahyu = id('Wahyu Hidayat');
  const [putri, bayu] = kids(wahyu, dewi, [
    ['Putri Maharani', 'P', '1991-02-03', 'Yogyakarta'],
    ['Bayu Anggara', 'L', '1994-09-12', 'Yogyakarta'],
  ]);
  d.people[putri].nick = 'Putri';
  d.people[bayu].nick = 'Bayu';
  const rizal = person('Rizal Firmansyah', 'L', { birth: born('1989-07-30', 'Magelang') });
  marry(putri, rizal);
  kids(rizal, putri, [
    ['Kirana Ayu Larasati', 'P', '2016-05-17', 'Yogyakarta', { nick: 'Kirana' }],
    ['Arkan Maulana', 'L', '2019-11-02', 'Yogyakarta', { nick: 'Arkan' }],
  ]);

  // ---- cabang Pak Djoko: anak kembar, anak angkat yang dirahasiakan menikah ----
  const fajar = id('Fajar Nugroho');
  const maya = person('Maya Sofiana', 'P', { birth: born('1987-03-14', 'Sukoharjo') });
  marry(fajar, maya);
  kids(fajar, maya, [
    ['Hasan Fadillah', 'L', '2014-08-08', 'Surakarta', { nick: 'Hasan', note: 'Kembar dengan Husein, lahir lebih dulu.' }],
    ['Husein Fadillah', 'L', '2014-08-08', 'Surakarta', { nick: 'Husein' }],
  ]);
  const eko = id('Eko Saputro');
  // Alya anak pertama Eko (dari sampleData); Gilang anak kedua.
  kids(eko, id('Sari Indah'), [['Gilang Ramadhan', 'L', '2016-07-06', 'Surakarta', { nick: 'Gilang', order: 2 }]]);
  const tono = id('Tono Wijaya');
  const wulan = person('Wulan Sari', 'P', { birth: born('1990-01-25', 'Wonogiri') });
  marry(tono, wulan);
  kids(tono, wulan, [['Bima Satria', 'L', '2018-03-09', 'Surakarta', { nick: 'Bima' }]]);

  // ---- cabang Pak Bambang: ibu tiri dan saudara susuan ----
  const yoga = id('Yoga Pratama');
  link(id('Tutik Handayani'), yoga, 'tiri');
  link(id('Endang Sulastri'), yoga, 'susuan');
  set('Yoga Pratama', { note: 'Disusui Bu Endang waktu bayi, jadi saudara susuan Mas Eko dan Mas Fajar.' });
  const sekar = id('Sekar Ayu Ningrum');
  const dimas = person('Dimas Prakoso', 'L', { birth: born('1995-06-19', 'Bekasi'), nick: 'Dimas' });
  marry(sekar, dimas);

  // ---- tanggal dibuat yang masuk akal (urutan tetap) ----
  const all = Object.values(d.people).sort((a, b) => a.createdAt - b.createdAt);
  all.forEach((p, i) => { p.createdAt = now - 40 * DAY + i * 3600000; });

  // ---- kiriman WhatsApp yang menunggu ditinjau ----
  const inbox = (status, receivedAt, form, extra = {}) => {
    const iid = makeId();
    d.inbox[iid] = { id: iid, receivedAt, status, payload: makePayload({ ...form, consent: true, at: receivedAt }), ...extra };
  };
  const agus = id('Agus Prasetyo');
  inbox('baru', now - 2 * DAY - 5 * 3600000, {
    anchor: agus,
    self: { n: 'Agus Prasetyo', k: 'Agus', g: 'L', b: '15-6-1971', bp: 'Klaten' },
    father: 'Harjono', mother: 'Soekarti',
    spouses: [{ n: 'Lestari Handayani', b: 'sekitar 1974' }],
    children: [{ n: 'Galih Prasetyo', g: 'L', b: '2-2-2000' }, { n: 'Laras Ayu Prasetyo', g: 'P', b: '21-4-2004' }],
    note: 'Laras sekarang kuliah di Semarang. Nuwun, Mbak.',
  });
  inbox('baru', now - 26 * 3600000, {
    self: { n: 'Nanik Suryani', k: 'Nanik', g: 'P', b: '8-8-1977', bp: 'Semarang' },
    father: 'Hadi Purnomo', mother: 'Sri Wahyuni',
    spouses: [{ n: 'Teguh Wibowo', b: 'sekitar 1975' }],
    children: [{ n: 'Nabila Putri Wibowo', g: 'P', b: '14-2-2006' }],
  });
  inbox('baru', now - 3 * 3600000, {
    self: { n: 'Yoga Pratama', k: 'Yoga', g: 'L', b: '10-10-1988', bp: 'Jakarta' },
    father: 'Bambang Hartono', mother: 'Lina Marlina',
    spouses: [{ n: 'Citra Dewi Anggraini', b: '1991' }],
    children: [{ n: 'Arsya Pratama', g: 'L', b: iso(now - 120 * DAY) }],
    note: 'Anak pertama kami lahir tahun ini.',
  });
  inbox('diterapkan', now - 21 * DAY, {
    self: { n: 'Sekar Ayu Ningrum', k: 'Sekar', g: 'P', b: '21-4-1997', bp: 'Bekasi' },
    father: 'Bambang Hartono', mother: 'Tutik Handayani',
    spouses: [{ n: 'Dimas Prakoso', b: '19-6-1995' }],
  }, { doneAt: now - 20 * DAY, personId: sekar });

  d.meta.culture = 'jw';
  return d;
}
