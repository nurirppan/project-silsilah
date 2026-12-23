# Silsilah keluarga

> **Repo ini sudah tidak dikembangkan.** Sejak 23 Desember 2026, kode aplikasinya dilanjutkan di repo lain. Isi repo ini dibiarkan sebagai arsip.

[![Tes](https://github.com/nurirppan/project-silsilah/actions/workflows/tes.yml/badge.svg)](https://github.com/nurirppan/project-silsilah/actions/workflows/tes.yml)

Aplikasi web untuk menyusun pohon trah keluarga Indonesia. Pohonnya bernomor, bisa menjawab "aku manggil dia apa?" dalam bahasa Indonesia dan Jawa, mengumpulkan data kerabat lewat WhatsApp, dan menyiapkan cetakan untuk halal bihalal atau reuni trah.

**Coba di komputer:** jalankan `npm start`, lalu buka `http://localhost:8000/?demo` untuk melihat contoh Trah Mbah Karto yang datanya fiktif.

Aplikasinya statis (HTML, CSS, JavaScript modul): tanpa server, tanpa akun, tanpa langkah build. Bisa dipasang di layar utama HP dan tetap jalan tanpa sinyal.

![Pohon trah dengan sebutan dari sudut pandang Raka](docs/img/pohon.webp)

## Fitur

- **Pohon trah bernomor.** Kartu per orang dengan nomor trah (1.3.2 = anak ke-2 dari anak ke-3 cikal bakal) dan warna per cabang. Pasangan ikut tampil, cabang bisa dilipat, pohon bisa digeser dan di-zoom, dan ada tampilan daftar untuk layar kecil. Pencarian mengenali ejaan lama (Soekarti = Sukarti, Djoko = Joko).
- **Panel orang.** Data diri, tanggal bebas seperti "sekitar 1950" atau "12 Maret 1950", gelar, nama lain, orang tua, pasangan (termasuk cerai dan menikah lagi), serta anak kandung, angkat, tiri, dan susuan. Hubungan bisa ditandai rahasia.
- **Manggilnya apa?** Mesin kekerabatan menelusuri jalur darah dan perkawinan. Hasilnya sebutan Indonesia (Pakdhe, Sepupu, Ipar, Besan) dan Jawa (Pakdhe atau Paklik sesuai *awu*, Mas atau Dhik, Misanan, Mindhoan, sampai Canggah dan Galih asem), lengkap dengan jalurnya.
- **Weton, haul, dan selamatan.** Hari pasaran, tanggal Hijriah dan Jawa, jadwal 3, 7, 40, 100, dan 1000 hari, mendhak, serta haul berikutnya. Ada juga alat penebak tanggal lahir dari weton yang diingat keluarga.
- **Kiriman lewat WhatsApp.** Kerabat mengisi form tanpa akun. Link undangan membawa nama trah dan nama orang yang dituju, jadi form langsung menyapa dengan benar. Hasilnya pesan WA berisi kode yang tinggal ditempel pengelola. Aplikasi mencocokkan nama dan orang tua, lalu menampilkan perubahan untuk ditinjau sebelum diterapkan. Link pribadi yang diteruskan ke saudara juga dikenali.
- **Mode reuni.** Cukup dua nomor trah dari name tag untuk tahu sebutannya, tanpa data lengkap dan tanpa sinyal. Name tag bisa diberi QR yang langsung membuka jawabannya.
- **Cetak.** Spanduk pohon (SVG dan PNG), name tag A4, buku trah, dan contekan panggilan. Tanggal lahir anggota yang masih hidup, nomor WA, catatan, dan hubungan rahasia tidak ikut tercetak.
- **Data.** Cadangan JSON, ekspor dan impor GEDCOM 5.5.1 (MyHeritage, FamilySearch, Gramps), serta mode contoh dengan keluarga fiktif.

| Manggilnya apa? | Jadwal selamatan |
|---|---|
| ![Raka menyebut Pak Djoko Mbah Kakung](docs/img/panggilan.webp) | ![Panel orang dengan weton, haul, dan jadwal selamatan](docs/img/panel.webp) |

| Form kerabat di HP | Mode reuni di HP |
|---|---|
| ![Form isi data dari link undangan](docs/img/isi-hp.webp) | ![Mode reuni dari QR name tag](docs/img/reuni-hp.webp) |

![Kiriman WhatsApp yang menunggu ditinjau](docs/img/kiriman.webp)

## Alurnya untuk keluarga

1. Pengelola trah membuat pohon dari cikal bakal, atau mengimpor GEDCOM.
2. Dari menu Kiriman, pengelola membagikan link form ke grup WA keluarga. Dari panel orang, ia bisa mengirim link pribadi ke satu orang.
3. Kerabat mengisi data diri, pasangan, dan anak di HP-nya, lalu menekan "Kirim lewat WhatsApp".
4. Pengelola menempelkan pesan itu di menu Kiriman, memeriksa kecocokannya, lalu menerapkannya ke pohon.
5. Menjelang acara, pengelola mencetak spanduk pohon, name tag ber-QR, dan buku trah. Saat acara, siapa pun memindai QR di name tag kerabat untuk tahu harus memanggil apa.

## Di mana data disimpan

| Cara membuka | Penyimpanan |
|---|---|
| Web biasa, misalnya GitHub Pages | `localStorage` browser itu saja. Tidak ada yang dikirim ke server. Unduh cadangan secara berkala dari menu Data. |
| Alamat dengan `?demo` | Data contoh di memori. Tidak menyentuh data tersimpan dan hilang saat halaman ditutup. |
| Artifact Claude | Penyimpanan artifact, hanya terbaca pemilik dan Editor. Pengunjung yang hanya diberi akses lihat cukup melihat nama trah, lalu bisa mengisi form atau memakai mode reuni. |

Form kerabat dan mode reuni tidak butuh data tersimpan sama sekali, jadi keduanya jalan di HP siapa pun.

## Menjalankan di komputer sendiri

Modul JavaScript perlu dibuka lewat server, bukan dengan klik ganda berkas. Dari folder ini:

```bash
python3 -m http.server 8000
```

Lalu buka `http://localhost:8000`, atau `http://localhost:8000/?demo` untuk data contoh.

## Memasang di GitHub Pages

1. Buka **Settings** repositori, lalu **Pages**.
2. Di **Build and deployment**, pilih **Deploy from a branch**, cabang `main`, folder `/ (root)`, lalu **Save**.
3. Tunggu satu atau dua menit sampai alamatnya aktif.

Link undangan dan QR otomatis memakai alamat halaman yang sedang dibuka. Dari artifact Claude, alamat bawaannya `https://nurirppan.github.io/project-silsilah/`. Kalau aplikasinya dipasang di alamat lain, misalnya domain sendiri, isi kolom "Alamat web aplikasi" di menu Data.

## Tes

Tes unit butuh Node 20 atau lebih baru, tanpa paket tambahan:

```bash
npm test
```

Tes di browser memakai Playwright dan Chromium:

```bash
npm install
```

```bash
npx playwright install chromium
```

```bash
npm run test:e2e
```

Tes unit mencakup mesin panggilan, nomor trah, mode reuni, kalender, tanggal bebas, pencocokan nama, kode WhatsApp, link undangan, data contoh, GEDCOM, cadangan, tata letak pohon, dan daftar berkas offline. Tes browser menjalankan alur utama: mode contoh, sebutan, menerapkan kiriman, form kerabat sampai pesan WA, reuni tanpa sinyal, unduhan, dan tampilan HP. Keduanya jalan otomatis di GitHub Actions setiap ada push ke `main`.

## Struktur

| Berkas | Isi |
|---|---|
| `index.html`, `css/app.css` | Kerangka halaman dan gaya |
| `js/app.js` | Titik masuk: pilih penyimpanan, rute, mode contoh, mode offline |
| `js/store.js`, `js/state.js` | Penyimpanan (browser, artifact, atau contoh) dan operasi data |
| `js/model.js` | Model data, graf keluarga, nomor trah |
| `js/demo.js` | Data contoh Trah Mbah Karto (fiktif) beserta kiriman WA |
| `js/kinship.js` | Mesin sebutan kekerabatan Indonesia dan Jawa |
| `js/calendar.js` | Weton, Hijriah, Jawa, selamatan, haul |
| `js/names.js` | Normalisasi nama dan ejaan lama |
| `js/intake.js`, `js/links.js` | Kode kiriman WhatsApp, pencocokan, link undangan, alamat aplikasi |
| `js/layout.js`, `js/tree.js` | Tata letak dan tampilan pohon |
| `js/panel.js`, `js/views.js`, `js/isi.js` | Panel orang, menu lain, form kerabat |
| `js/exports.js` | Cetakan, GEDCOM, cadangan |
| `sw.js`, `manifest.json`, `icons/` | Mode offline, pasang di layar utama, ikon, gambar pratinjau link |
| `fonts/` | Plus Jakarta Sans, disimpan sendiri supaya jalan offline |
| `tests/`, `tests/e2e/` | Tes unit dan tes browser |

## Kapan butuh backend

Untuk tahap uji coba dengan satu pengelola per trah, aplikasi ini cukup tanpa server: data pengelola ada di browsernya atau di artifact Claude, dan kerabat cukup mengirim lewat WhatsApp. Server baru perlu kalau:

- beberapa pengelola harus mengedit pohon yang sama dari perangkat berbeda tanpa akun Claude,
- kiriman kerabat mau langsung masuk ke antrean tanpa disalin dan ditempel,
- data perlu dicadangkan otomatis atau dipulihkan saat HP pengelola hilang.

`js/store.js` sudah memisahkan penyimpanan dari tampilan, jadi server nanti bisa ditambahkan sebagai satu mode penyimpanan lagi.

## Privasi dan UU PDP

Yang sudah ada:

- tidak ada kolom NIK atau KK;
- cetakan menyembunyikan data orang yang masih hidup;
- hubungan bisa dirahasiakan;
- kiriman WA harus ditinjau dan mencatat persetujuan pengirim;
- tidak ada server, analitik, atau font dari pihak ketiga.

Yang perlu disiapkan sebelum dipakai luas atau dijual: kebijakan privasi, alur persetujuan dan permintaan hapus data untuk kerabat yang tercatat, penanganan data anak di bawah umur, serta kewajiban lain menurut UU 27/2022 tentang Pelindungan Data Pribadi dan aturan PSE. Sebagian besar orang di pohon adalah kerabat yang tidak pernah membuka aplikasi ini, jadi persetujuan satu pengguna tidak mewakili mereka.

## Komponen pihak ketiga

- `js/vendor/qrcode.js`: qrcode-generator 1.4.4 oleh Kazuhiko Arase, lisensi MIT.
- `fonts/`: Plus Jakarta Sans oleh Tokotype, SIL Open Font License 1.1 (lihat `fonts/OFL.txt`).

Semua orang, nama, dan tanggal di data contoh adalah fiktif.
