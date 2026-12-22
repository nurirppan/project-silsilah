// Service worker: menyimpan salinan aplikasi supaya form isi data dan mode reuni tetap terbuka
// tanpa sinyal (misalnya di gedung tempat halal bihalal). Hanya dipasang saat aplikasi dibuka di web
// biasa, tidak di Claude. Tidak menyimpan data keluarga apa pun: data tetap di localStorage browser.
//
// Strategi: coba jaringan dulu supaya versi terbaru selalu dipakai; kalau jaringan gagal atau lebih dari
// 3,5 detik, pakai salinan. Naikkan CACHE kalau daftar SHELL berubah.

const CACHE = 'silsilah-v1';
const SHELL = [
  './',
  'manifest.json',
  'css/app.css',
  'fonts/plus-jakarta-sans-latin.woff2',
  'fonts/plus-jakarta-sans-latin-ext.woff2',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'js/app.js',
  'js/calendar.js',
  'js/demo.js',
  'js/exports.js',
  'js/intake.js',
  'js/isi.js',
  'js/kinship.js',
  'js/layout.js',
  'js/links.js',
  'js/model.js',
  'js/names.js',
  'js/panel.js',
  'js/state.js',
  'js/store.js',
  'js/tree.js',
  'js/ui.js',
  'js/util.js',
  'js/views.js',
  'js/vendor/qrcode.js',
];

const scopePath = new URL(self.registration.scope).pathname;

// Satu kunci untuk halaman utama, apa pun ?query-nya (?demo, ?trah=…); berkas lain tanpa ?query.
function keyFor(url) {
  const p = url.pathname;
  if (p === scopePath || p === scopePath + 'index.html') return url.origin + scopePath;
  return url.origin + p;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(scopePath)) return;
  event.respondWith(networkThenCache(req, url));
});

async function networkThenCache(req, url) {
  const cache = await caches.open(CACHE);
  const key = keyFor(url);
  const network = fetch(req).then(res => {
    if (res.ok && res.type === 'basic') cache.put(key, res.clone()).catch(() => {});
    return res;
  });
  network.catch(() => {});
  const timeout = new Promise(resolve => setTimeout(resolve, 3500, 'timeout'));
  try {
    const first = await Promise.race([network, timeout]);
    if (first !== 'timeout') return first;
    return (await cache.match(key)) || await network;
  } catch {
    const hit = await cache.match(key);
    if (hit) return hit;
    throw new TypeError('offline');
  }
}
