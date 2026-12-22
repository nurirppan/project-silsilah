// Pencocokan nama yang paham ejaan lama dan variasi nama Indonesia.
// Soekarno = Sukarno, Djojo = Joyo, Tjokro = Cokro, Moch. = Muhammad, Achmad = Ahmad.

// Hanya gelar yang jelas bukan nama. "Agung", "Ayu", "Bagus", "Andi", "Ida", "Rara" sengaja tidak
// masuk karena juga nama orang biasa.
const GELAR = new Set(`h hj haji hajah dr drs dra ir prof kh kyai kiai ust ustadz ustad ustazah nyai
r rm ra ray rr raden kanjeng krt kph tengku teuku cut cokorda
spd se sh st skom mm mpd mkom sag sos sip skep amd mh mt msi ssi sp sked ked mba mbak bu pak ibu bapak
mbah eyang alm almh almarhum almarhumah bin binti`.split(/\s+/));

const MUHAMMAD = new Set(['m', 'mo', 'moh', 'moch', 'mochd', 'much', 'muh', 'mohd', 'mhd', 'muhd']);

function ejaanBaru(s) {
  // Ubah ejaan lama ke bentuk kanonik. Urutan penting.
  return s
    .replace(/oe/g, 'u')
    .replace(/tj/g, 'c')
    .replace(/dj/g, 'j')
    .replace(/sj/g, 'sy')
    .replace(/nj/g, 'ny')
    .replace(/ch/g, 'kh')
    .replace(/kh/g, 'h')
    .replace(/dh/g, 'd')
    .replace(/th/g, 't')
    .replace(/y/g, 'j') // ejaan lama "j" = ejaan baru "y"; samakan keduanya
    .replace(/(.)\1+/g, '$1'); // huruf dobel: Sitti = Siti, Muhammad = Muhamad
}

export function canonTokens(name) {
  const base = String(name || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[.,'’`"()\-_/]/g, ' ');
  const out = [];
  for (let t of base.split(/\s+/)) {
    if (!t) continue;
    if (GELAR.has(t)) continue;
    if (MUHAMMAD.has(t) && out.length === 0) { out.push('muhamad'); continue; }
    t = ejaanBaru(t);
    if (/^m[ou]h?amad$/.test(t) || /^m[ou]hamed$/.test(t)) t = 'muhamad';
    if (t === 'abd') t = 'abdul';
    out.push(t);
  }
  return out;
}

export function canon(name) {
  return canonTokens(name).join(' ');
}

export function lev(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

export function ratio(a, b) {
  const m = Math.max(a.length, b.length);
  return m ? 1 - lev(a, b) / m : 1;
}

// 0..1, seberapa mirip dua nama.
export function similarity(a, b) {
  const ta = canonTokens(a), tb = canonTokens(b);
  if (!ta.length || !tb.length) return 0;
  const whole = ratio(ta.join(' '), tb.join(' '));
  let hit = 0;
  for (const x of ta) if (tb.some(y => y === x || (x.length > 3 && y.length > 3 && ratio(x, y) >= 0.8))) hit++;
  const tokens = hit / Math.max(ta.length, tb.length);
  return Math.max(whole, tokens * 0.97);
}

// Skor pencarian: query pendek boleh cocok di awal kata mana pun.
export function searchScore(query, names) {
  const q = canon(query);
  if (!q) return 0;
  let best = 0;
  for (const n of names) {
    if (!n) continue;
    const c = canon(n);
    if (!c) continue;
    if (c === q) return 1;
    if (c.startsWith(q) || c.split(' ').some(w => w.startsWith(q))) best = Math.max(best, 0.9);
    else if (c.includes(q)) best = Math.max(best, 0.8);
    else best = Math.max(best, similarity(query, n) * 0.85);
  }
  return best;
}
