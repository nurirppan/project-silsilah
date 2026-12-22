// Uji ujung ke ujung di Chromium: mode contoh, sebutan, kiriman WhatsApp, form kerabat, reuni tanpa
// sinyal, dan unduhan. Jalankan dengan `npm run test:e2e` (sekali saja sebelumnya:
// `npm install` lalu `npx playwright install chromium`).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

let server, base, browser;
const opened = [];

before(async () => {
  server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = normalize(join(ROOT, path.endsWith('/') ? path + 'index.html' : path));
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(body);
    } catch { res.writeHead(404).end('tidak ada'); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
});

after(async () => {
  for (const c of opened) await c.close().catch(() => {});
  await browser?.close();
  await new Promise(r => (server ? server.close(r) : r()));
});

// Buka halaman di konteks baru (penyimpanan kosong) dan catat error konsol.
async function open(path, ctxOpts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 }, acceptDownloads: true, ...ctxOpts });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  opened.push(ctx);
  await page.goto(base + path);
  return { ctx, page, errors };
}

const pick = async (page, input, text) => {
  await page.fill(input, text);
  await page.locator(`${input} ~ .sugg button[data-id]`).first().waitFor();
  await page.keyboard.press('Enter');
};

test('mode contoh memuat trah fiktif tanpa menyentuh data tersimpan', async () => {
  const { page, errors } = await open('?demo#pohon');
  await page.locator('.card').first().waitFor();
  assert.equal(await page.locator('.card').count(), 43);
  assert.equal(await page.textContent('#saveState'), 'Data contoh');
  assert.equal(await page.textContent('#inboxBadge'), '3');
  assert.match(await page.textContent('#notice'), /Mode contoh/);
  assert.match(await page.textContent('#egoChip'), /Raka/);
  assert.equal(await page.evaluate(() => localStorage.getItem('silsilah.data.v1')), null);
  assert.deepEqual(errors, []);
});

test('sebutan: Raka memanggil adik kakeknya Mbah Kakung', async () => {
  const { page, errors } = await open('?demo#panggilan');
  await page.locator('#pB').waitFor();
  await pick(page, '#pB', 'djoko');
  await page.locator('.answer .big').waitFor();
  assert.match(await page.textContent('.answer .big'), /Mbah Kakung/);
  assert.deepEqual(errors, []);
});

test('kiriman: isian Agus menambah istri dan dua anaknya ke pohon', async () => {
  const { page, errors } = await open('?demo#kiriman');
  const item = page.locator('.inbox-item', { hasText: 'Agus Prasetyo' });
  await item.waitFor();
  await item.locator('[data-apply]').click();
  await page.waitForFunction(() => document.querySelector('#inboxBadge').textContent === '2');
  await page.click('#nav a[data-v=pohon]');
  await page.waitForFunction(() => document.querySelectorAll('.card').length === 46);
  for (const name of ['Lestari Handayani', 'Galih Prasetyo', 'Laras Ayu Prasetyo']) assert.equal(await page.locator('.card', { hasText: name }).count(), 1, name);
  // mode contoh mulai dari awal lagi setelah dimuat ulang
  await page.reload();
  await page.locator('.card').first().waitFor();
  assert.equal(await page.locator('.card').count(), 43);
  assert.deepEqual(errors, []);
});

test('form kerabat dari link undangan menghasilkan pesan WA yang bisa ditempel di Kiriman', async () => {
  const { page, errors } = await open('?trah=Trah+Uji&nama=Budi+Santoso#isi-p00abc-w620000000001');
  await page.locator('#isi-n').waitFor();
  assert.match(await page.textContent('#isiPage h1'), /Trah Uji/);
  assert.equal(await page.inputValue('#isi-n'), 'Budi Santoso');
  assert.equal(await page.textContent('#trahTitle'), 'Trah Uji');
  await page.fill('#isi-f', 'Slamet Riyadi');
  await page.fill('#isi-m', 'Ratna Kusumawati');
  await page.fill('#isi-c0n', 'Dimas Bungsu');
  await page.selectOption('#isi-c0g', 'L');
  await page.fill('#isi-c0b', '2015');
  await page.click('#isiForm button[type=submit]');
  assert.ok(await page.isVisible('#isiErr'), 'harus minta persetujuan dulu');
  await page.check('#isi-ok');
  await page.click('#isiForm button[type=submit]');
  await page.locator('#isiMsg').waitFor();
  const message = await page.textContent('#isiMsg');
  assert.match(message, /Trah Uji/);
  assert.match(message, /SILSILAH:v1:/);
  assert.ok((await page.getAttribute('#isiOut a.btn', 'href')).startsWith('https://wa.me/620000000001?text='));

  const admin = await open('?demo#kiriman');
  await admin.page.locator('#pasteBox').waitFor();
  await admin.page.fill('#pasteBox', 'Diteruskan dari WhatsApp:\n' + message);
  await admin.page.click('#pasteRead');
  const item = admin.page.locator('.inbox-item', { hasText: 'Dimas Bungsu' });
  await item.waitFor();
  await item.locator('[data-apply]').click();
  await admin.page.click('#nav a[data-v=pohon]');
  await admin.page.waitForFunction(() => document.querySelectorAll('.card').length === 44);
  assert.equal(await admin.page.locator('.card', { hasText: 'Dimas Bungsu' }).count(), 1);
  assert.deepEqual([...errors, ...admin.errors], []);
});

test('reuni dari QR name tag tetap jalan tanpa sinyal', async () => {
  const { ctx, page, errors } = await open('#pohon', { viewport: { width: 400, height: 820 } });
  await page.locator('#treeEmpty h1').waitFor();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.locator('#treeEmpty h1').waitFor();
  await ctx.setOffline(true);
  await page.goto(base + '#k-1-3-1-l');
  await page.locator('#rB').waitFor();
  assert.equal(await page.inputValue('#rB'), '1.3.1');
  await page.fill('#rA', '1.2.1.1');
  await page.click('#rAg button[data-g="L"]');
  await page.locator('#rAnswer .big').waitFor();
  assert.match(await page.textContent('#rAnswer .big'), /Paklik/);
  await ctx.setOffline(false);
  assert.deepEqual(errors, []);
});

test('unduhan cadangan JSON dan GEDCOM .ged dari web biasa', async () => {
  const { page, errors } = await open('?demo#data');
  await page.locator('#dBackup').waitFor();
  const [backup] = await Promise.all([page.waitForEvent('download'), page.click('#dBackup')]);
  assert.match(backup.suggestedFilename(), /^cadangan-.*\.json$/);
  const saved = JSON.parse(await readFile(await backup.path(), 'utf8'));
  assert.equal(saved.app, 'silsilah-keluarga');
  assert.equal(Object.keys(saved.data.people).length, 43);
  const [ged] = await Promise.all([page.waitForEvent('download'), page.click('#dGedOut')]);
  assert.match(ged.suggestedFilename(), /\.ged$/);
  assert.match(await readFile(await ged.path(), 'utf8'), /^0 HEAD/);
  assert.deepEqual(errors, []);
});

test('tampilan HP: kartu bisa dibuka dan panel tampil', async () => {
  const { page, errors } = await open('?demo#pohon', { viewport: { width: 400, height: 820 }, hasTouch: true });
  await page.locator('.card').first().waitFor();
  // kartu pertama yang terlihat di layar HP bisa diketuk
  const visible = await page.locator('.card').evaluateAll(cards => cards.findIndex(c => {
    const r = c.getBoundingClientRect();
    return r.top > 120 && r.bottom < innerHeight - 10 && r.left >= 0 && r.right <= innerWidth;
  }));
  assert.ok(visible >= 0, 'tidak ada kartu yang terlihat');
  await page.locator('.card').nth(visible).tap();
  await page.locator('#panel:not([hidden]) #pnName').waitFor();
  await page.click('#pnClose');
  await pick(page, '#treeSearch', 'raka');
  await page.locator('#panel:not([hidden]) #pnName').waitFor();
  assert.match(await page.textContent('#pnName'), /Raka Aditya/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 1, 'halaman melebar ' + overflow + 'px');
  assert.deepEqual(errors, []);
});

