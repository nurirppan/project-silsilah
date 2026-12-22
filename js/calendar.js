// Kalender: weton Jawa, tanggal Hijriah dan Jawa (perkiraan), jadwal selamatan dan haul.
// Patokan weton: 17 Agustus 1945 = Jumat Legi.

export const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const PASARAN = ['Legi', 'Pahing', 'Pon', 'Wage', 'Kliwon'];
export const SASI = ['Sura', 'Sapar', 'Mulud', 'Bakda Mulud', 'Jumadilawal', 'Jumadilakir', 'Rejeb', 'Ruwah', 'Pasa', 'Sawal', 'Sela', 'Besar'];
export const BULAN_H = ['Muharam', 'Safar', 'Rabiulawal', 'Rabiulakhir', 'Jumadilawal', 'Jumadilakhir', 'Rajab', 'Syakban', 'Ramadan', 'Syawal', 'Zulkaidah', 'Zulhijah'];
export const WINDU = ['Alip', 'Ehe', 'Jimawal', 'Je', 'Dal', 'Be', 'Wawu', 'Jimakir'];

const DAY = 86400000;
const ANCHOR = Date.UTC(1945, 7, 17) / DAY; // Jumat Legi

export function dayNum(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY;
}

export function isoFromDayNum(n) {
  const t = new Date(n * DAY);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

export function addDays(iso, n) {
  return isoFromDayNum(dayNum(iso) + n);
}

const isFull = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso || '');

export function weton(iso) {
  if (!isFull(iso)) return null;
  const n = dayNum(iso);
  const hari = new Date(n * DAY).getUTCDay();
  const pasaran = (((n - ANCHOR) % 5) + 5) % 5;
  return { hari, pasaran, text: `${HARI[hari]} ${PASARAN[pasaran]}` };
}

let fmt = null;
function hijriFmt() {
  if (fmt === null) {
    try {
      fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
      if (fmt.resolvedOptions().calendar !== 'islamic-umalqura') fmt = false;
    } catch { fmt = false; }
  }
  return fmt;
}

export function hijriParts(iso) {
  if (!isFull(iso)) return null;
  const f = hijriFmt();
  if (!f) return null;
  const parts = f.formatToParts(new Date(dayNum(iso) * DAY));
  const get = t => parseInt(parts.find(p => p.type === t)?.value, 10);
  const y = get('year'), m = get('month'), d = get('day');
  return Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d) ? { y, m, d } : null;
}

export function hijriText(iso) {
  const h = hijriParts(iso);
  return h ? `${h.d} ${BULAN_H[h.m - 1]} ${h.y} H` : '';
}

// Tanggal Jawa mengikuti bulan Hijriah sejak 1633 (Sultan Agung); tahun Jawa = tahun Hijriah + 512.
// Batas hari bisa beda sehari dengan kalender keraton, jadi selalu ditampilkan sebagai perkiraan.
export function jawaParts(iso) {
  const h = hijriParts(iso);
  if (!h) return null;
  const tahun = h.y + 512;
  return { d: h.d, sasi: h.m, tahun, windu: (((tahun - 1555) % 8) + 8) % 8 };
}

export function jawaText(iso) {
  const j = jawaParts(iso);
  return j ? `${j.d} ${SASI[j.sasi - 1]} ${j.tahun} (taun ${WINDU[j.windu]})` : '';
}

// Cari tanggal di sekitar `iso + approxDays` yang jatuh pada tanggal Hijriah (d, m, y).
function findHijri(target, fromDay, span = 8) {
  for (const want of [target.d, target.d - 1]) {
    for (let k = -span; k <= span; k++) {
      const iso = isoFromDayNum(fromDay + k);
      const h = hijriParts(iso);
      if (h && h.y === target.y && h.m === target.m && h.d === want) return iso;
    }
  }
  return null;
}

// Jadwal selamatan Jawa setelah wafat. Banyak keluarga menghitung hari wafat sebagai hari ke-1;
// bisa dimatikan lewat countDeathDay. Mendhak dan haul memakai ulang tahun Hijriah/Jawa.
export function selamatan(deathIso, countDeathDay = true) {
  if (!isFull(deathIso)) return [];
  const off = countDeathDay ? -1 : 0;
  const out = [
    ['Nelung dina', '3 hari', 3],
    ['Mitung dina', '7 hari', 7],
    ['Matang puluh', '40 hari', 40],
    ['Nyatus', '100 hari', 100],
  ].map(([nama, ket, n]) => ({ nama, ket, iso: addDays(deathIso, n + off) }));
  const h = hijriParts(deathIso);
  if (h) {
    for (const [k, nama] of [[1, 'Mendhak pisan'], [2, 'Mendhak pindho']]) {
      const iso = findHijri({ d: h.d, m: h.m, y: h.y + k }, dayNum(deathIso) + Math.round(354.367 * k));
      if (iso) out.push({ nama, ket: `${k} tahun Jawa/Hijriah`, iso });
    }
  }
  out.push({ nama: 'Nyewu', ket: '1000 hari', iso: addDays(deathIso, 1000 + off) });
  return out.sort((a, b) => (a.iso < b.iso ? -1 : 1));
}

// Haul berikutnya (ulang tahun wafat menurut Hijriah) pada atau setelah `fromIso`.
export function nextHaul(deathIso, fromIso) {
  const h = hijriParts(deathIso);
  const now = hijriParts(fromIso);
  if (!h || !now) return null;
  for (let y = Math.max(h.y + 1, now.y - 1); y <= now.y + 2; y++) {
    const approx = dayNum(deathIso) + Math.round(354.367 * (y - h.y));
    const iso = findHijri({ d: h.d, m: h.m, y }, approx);
    if (iso && iso >= fromIso) return { iso, ke: y - h.y };
  }
  return null;
}

// Tebak tanggal lahir dari weton. hari 0-6, pasaran 0-4, sasi 1-12 atau null, windu 0-7 atau null.
export function findWetonDates({ hari, pasaran, sasi = null, windu = null, fromYear, toYear, limit = 60 }) {
  const out = [];
  if (!(toYear >= fromYear) || toYear - fromYear > 120) return out;
  let n = Date.UTC(fromYear, 0, 1) / DAY;
  const end = Date.UTC(toYear, 11, 31) / DAY;
  // maju ke hari pertama yang cocok weton-nya
  for (let i = 0; i < 35; i++, n++) {
    const w = weton(isoFromDayNum(n));
    if (w.hari === hari && w.pasaran === pasaran) break;
  }
  for (; n <= end && out.length < limit; n += 35) {
    const iso = isoFromDayNum(n);
    if (sasi || windu !== null) {
      const j = jawaParts(iso);
      if (!j) continue;
      if (sasi && j.sasi !== sasi) continue;
      if (windu !== null && j.windu !== windu) continue;
    }
    out.push(iso);
  }
  return out;
}
