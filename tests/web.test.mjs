// Tes untuk bagian versi web publik: alamat aplikasi, link undangan, data contoh, dan daftar berkas offline.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { appBase, usingDefaultBase, inviteUrl, inviteQuery, isDemoUrl, PUBLIC_APP_URL } from '../js/links.js';
import { parseInviteHash } from '../js/intake.js';
import { demoData, DEMO_EGO_NAME } from '../js/demo.js';
import { makeGraph, numbering, displayName, sampleData } from '../js/model.js';
import { planFor, makePayload } from '../js/intake.js';
import { relateAll } from '../js/kinship.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const loc = href => new URL(href);

test('alamat aplikasi: isian Data, lalu alamat halaman, lalu alamat bawaan', () => {
  const pages = loc('https://contoh.github.io/silsilah/?demo#pohon');
  assert.equal(appBase({ appUrl: 'https://trah.example.id/app/#x' }, { loc: pages }), 'https://trah.example.id/app/');
  assert.equal(appBase({ appUrl: '' }, { loc: pages }), 'https://contoh.github.io/silsilah/');
  assert.equal(appBase({ appUrl: '' }, { loc: pages, inClaude: true }), PUBLIC_APP_URL);
  assert.equal(appBase({}, { loc: loc('file:///home/a/index.html') }), PUBLIC_APP_URL);
  assert.equal(appBase({ appUrl: 'bukan alamat' }, { loc: pages, inClaude: true }), PUBLIC_APP_URL);
  assert.equal(usingDefaultBase({ appUrl: '' }, { inClaude: true }), true);
  assert.equal(usingDefaultBase({ appUrl: PUBLIC_APP_URL }, { inClaude: true }), false);
  assert.match(PUBLIC_APP_URL, /^https:\/\/[^/]+\/.+\/$/);
});

test('link undangan membawa nama trah dan nama orang, hash tetap sederhana', () => {
  const url = inviteUrl('https://contoh.github.io/silsilah/?lama=1', { anchor: 'p00abc', wa: '62800000001', trah: 'Trah Mbah Karto Sudiro', nama: 'Agus Prasetyo' });
  assert.equal(url, 'https://contoh.github.io/silsilah/?trah=Trah+Mbah+Karto+Sudiro&nama=Agus+Prasetyo#isi-p00abc-w62800000001');
  const u = new URL(url);
  assert.deepEqual(inviteQuery(u.search), { trah: 'Trah Mbah Karto Sudiro', nama: 'Agus Prasetyo' });
  assert.deepEqual(parseInviteHash(u.hash), { anchor: 'p00abc', wa: '62800000001' });
  assert.match(u.hash, /^#[a-z0-9-]+$/);
  assert.equal(inviteUrl('https://a.b/', {}), 'https://a.b/#isi');
  const long = inviteQuery('?trah=' + 'x'.repeat(200) + '&nama=%0Aa%01b');
  assert.equal(long.trah.length, 80);
  assert.equal(long.nama, 'ab');
  assert.deepEqual(inviteQuery(''), { trah: '', nama: '' });
  assert.equal(isDemoUrl('?demo'), true);
  assert.equal(isDemoUrl('?trah=demo'), false);
});

test('gelar belakang ditulis dengan koma', () => {
  assert.equal(displayName({ name: 'Djoko Santoso', post: 'S.H.' }), 'Djoko Santoso, S.H.');
  assert.equal(displayName({ pre: 'H.', name: 'Budi', post: ', S.Pd.' }), 'H. Budi, S.Pd.');
  assert.equal(displayName({ pre: 'Ki', name: 'Karto Sudiro' }), 'Ki Karto Sudiro');
  assert.equal(displayName({}), '(tanpa nama)');
});

test('link pribadi yang diteruskan ke orang lain tidak menempel ke orang yang salah', () => {
  let n = 0;
  const d = sampleData(() => 'p' + (++n).toString(36).padStart(5, '0'));
  const g = makeGraph(d);
  const id = name => Object.values(d.people).find(p => p.name === name).id;
  const budi = id('Budi Santoso');
  const own = planFor(d, g, makePayload({ anchor: budi, self: { n: 'Budi' } }));
  assert.equal(own.selfId, budi);
  assert.equal(own.anchorMismatch, undefined);
  const fwd = planFor(d, g, makePayload({ anchor: budi, self: { n: 'Ani Rahayu' }, spouses: [{ n: 'Budi Santoso' }] }));
  assert.equal(fwd.selfId, id('Ani Rahayu'));
  assert.equal(fwd.anchorMismatch, budi);
});

test('data contoh: lengkap, konsisten, dan semua kiriman cocok', () => {
  let n = 0;
  const now = Date.parse('2026-12-22T09:00:00Z');
  const d = demoData(() => 'd' + (++n).toString(36).padStart(5, '0'), now);
  const people = Object.values(d.people);
  assert.equal(people.length, 43);
  for (const l of Object.values(d.links)) assert.ok(d.people[l.parent] && d.people[l.child], 'hubungan rusak ' + l.id);
  for (const u of Object.values(d.unions)) assert.ok(d.people[u.a] && d.people[u.b], 'pernikahan rusak ' + u.id);
  const types = new Set(Object.values(d.links).map(l => l.type));
  for (const t of ['kandung', 'angkat', 'tiri', 'susuan']) assert.ok(types.has(t), 'tidak ada contoh ' + t);
  assert.ok(Object.values(d.links).some(l => l.secret), 'tidak ada hubungan rahasia');
  assert.ok(Object.values(d.unions).some(u => u.status === 'cerai'), 'tidak ada contoh cerai');
  const g = makeGraph(d);
  const num = numbering(g, d.meta.rootId);
  assert.equal(Math.max(...[...num.values()].map(v => v.depth)), 4);
  const harjono = people.find(p => p.name === 'Harjono');
  assert.equal(harjono.death.date, '2026-10-25');
  assert.ok(people.every(p => p.createdAt > 1e12), 'tanggal dibuat harus masuk akal');
  assert.ok(people.some(p => p.name === DEMO_EGO_NAME));
  // semua orang saling terhubung: cikal bakal punya sebutan untuk 42 orang lainnya
  assert.equal(relateAll(g, d.meta.rootId).size, people.length - 1);
  const inbox = Object.values(d.inbox);
  assert.equal(inbox.filter(i => i.status === 'baru').length, 3);
  for (const it of inbox) {
    const plan = planFor(d, g, it.payload);
    assert.equal(d.people[plan.selfId]?.name, it.payload.s.n, 'kiriman tidak cocok: ' + it.payload.s.n);
    assert.equal(it.payload.ok, 1);
  }
  // tanggal yang dihitung dari "sekarang" ikut bergeser, sisanya sama
  const later = demoData(() => 'x' + (++n), now + 30 * 86400000);
  assert.equal(Object.values(later.people).find(p => p.name === 'Harjono').death.date, '2026-11-24');
});

test('service worker menyimpan semua berkas aplikasi', () => {
  const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
  const shell = JSON.parse(sw.match(/const SHELL = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"').replace(/,\s*\]/, ']'));
  const files = [
    ...readdirSync(join(ROOT, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f),
    ...readdirSync(join(ROOT, 'js/vendor')).map(f => 'js/vendor/' + f),
    ...readdirSync(join(ROOT, 'css')).map(f => 'css/' + f),
    ...readdirSync(join(ROOT, 'fonts')).filter(f => f.endsWith('.woff2')).map(f => 'fonts/' + f),
  ];
  for (const f of files) assert.ok(shell.includes(f), 'belum ada di SHELL sw.js: ' + f);
  for (const f of shell) if (f !== './') assert.ok(existsSync(join(ROOT, f)), 'berkas di SHELL tidak ada: ' + f);
  const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8'));
  for (const icon of manifest.icons) assert.ok(existsSync(join(ROOT, icon.src)), 'ikon tidak ada: ' + icon.src);
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  for (const m of html.matchAll(/(?:href|src)="((?:css|js|icons|fonts)\/[^"]+)"/g)) assert.ok(existsSync(join(ROOT, m[1])), 'index.html merujuk berkas yang tidak ada: ' + m[1]);
  assert.ok(!/fonts\.googleapis|fonts\.gstatic/.test(html), 'font harus dari berkas sendiri');
});
