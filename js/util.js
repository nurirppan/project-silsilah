// Fungsi bantu kecil yang dipakai di banyak modul. Tanpa DOM, bisa dites di Node.

export function uid(len = 10) {
  const abc = '0123456789abcdefghijklmnopqrstuvwxyz';
  const bytes = new Uint8Array(len);
  globalThis.crypto.getRandomValues(bytes);
  let s = 'p';
  for (let i = 1; i < len; i++) s += abc[bytes[i] % 36];
  return s;
}

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function slug(s) {
  return String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

const BULAN = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const pad = n => String(n).padStart(2, '0');

function validYMD(y, m, d) {
  if (m < 1 || m > 12) return false;
  if (!d) return true;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// Terima banyak bentuk tulisan tanggal Indonesia, kembalikan {date, approx}.
// date berbentuk "YYYY", "YYYY-MM" atau "YYYY-MM-DD". null kalau tidak terbaca.
export function parseFlexDate(input) {
  let s = String(input || '').trim().toLowerCase();
  if (!s) return null;
  let approx = false;
  const ap = s.match(/^(sekitar|kira-kira|kira2|kurang lebih|kl\.?|±|\+-|~|ca\.?|circa)\s*/);
  if (ap) { approx = true; s = s.slice(ap[0].length).trim(); }
  let m;
  if ((m = s.match(/^(\d{4})$/))) return { date: m[1], approx };
  if ((m = s.match(/^(\d{4})-(\d{1,2})$/)) && validYMD(+m[1], +m[2])) return { date: `${m[1]}-${pad(m[2])}`, approx };
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)) && validYMD(+m[1], +m[2], +m[3])) return { date: `${m[1]}-${pad(m[2])}-${pad(m[3])}`, approx };
  if ((m = s.match(/^(\d{1,2})[-/.](\d{4})$/)) && validYMD(+m[2], +m[1])) return { date: `${m[2]}-${pad(m[1])}`, approx };
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/)) && validYMD(+m[3], +m[2], +m[1])) return { date: `${m[3]}-${pad(m[2])}-${pad(m[1])}`, approx };
  // "12 maret 1950", "maret 1950", "12 mar 1950"
  if ((m = s.match(/^(?:(\d{1,2})\s+)?([a-z]+)\.?\s+(\d{4})$/))) {
    const w = { agt: 'agu', ags: 'agu', peb: 'feb', nop: 'nov', des: 'des' }[m[2]] || m[2];
    const i = w.length >= 3 ? BULAN.findIndex(b => b.startsWith(w) || (w.length <= 4 && b.startsWith(w.slice(0, 3)))) : -1;
    if (i >= 0) {
      if (m[1] && validYMD(+m[3], i + 1, +m[1])) return { date: `${m[3]}-${pad(i + 1)}-${pad(m[1])}`, approx };
      if (!m[1]) return { date: `${m[3]}-${pad(i + 1)}`, approx };
    }
  }
  return null;
}

export function formatDate(date, approx = false) {
  if (!date) return '';
  const [y, m, d] = date.split('-');
  let s = y;
  if (m) s = `${BLN[+m - 1]} ${y}`;
  if (d) s = `${+d} ${BLN[+m - 1]} ${y}`;
  return (approx ? '± ' : '') + s;
}

// Untuk kolom isian: kembalikan teks yang bisa diketik ulang.
export function dateInputValue(date, approx = false) {
  if (!date) return '';
  const [y, m, d] = date.split('-');
  let s = y;
  if (m) s = `${m}-${y}`;
  if (d) s = `${d}-${m}-${y}`;
  return (approx ? 'sekitar ' : '') + s;
}

export function yearOf(date) {
  return date ? +date.slice(0, 4) : null;
}

export function todayLocal() {
  const t = new Date();
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
}

export function debounce(fn, ms) {
  let t;
  const f = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  f.flush = (...a) => { clearTimeout(t); fn(...a); };
  f.cancel = () => clearTimeout(t);
  return f;
}

export function angka(n) {
  return ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh'][n] ?? String(n);
}

// base64url yang aman untuk UTF-8 (nama dengan huruf apa pun).
export function toB64url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64url(s) {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
