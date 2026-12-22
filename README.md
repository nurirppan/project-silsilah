# Silsilah keluarga

Aplikasi web untuk menyusun pohon trah keluarga Indonesia: menggambar pohon, menjawab "aku manggil dia apa?" dalam bahasa Indonesia dan Jawa, mengumpulkan data kerabat lewat WhatsApp, dan menyiapkan cetakan untuk halal bihalal atau reuni trah.

Aplikasi ini statis (HTML, CSS, JavaScript modul) tanpa server dan tanpa langkah build.

## Fitur

- **Pohon trah.** Kartu per orang dengan nomor trah (1.3.2 = anak ke-2 dari anak ke-3 cikal bakal), warna per cabang, pasangan, cabang yang bisa dilipat, geser dan zoom, serta tampilan daftar untuk layar kecil.
- **Panel orang.** Data diri, tanggal "sekitar 1950" atau "12 Maret 1950", orang tua, pasangan (termasuk cerai dan poligami), anak kandung, angkat, tiri, dan susuan. Hubungan bisa ditandai rahasia.
- **Manggilnya apa?** Mesin kekerabatan yang menelusuri jalur darah dan perkawinan. Hasilnya sebutan Indonesia (Pakdhe, Sepupu, Ipar, Besan) dan Jawa (Pakdhe/Paklik sesuai *awu*, Mas/Dhik, Misanan, Mindhoan, Canggah sampai Galih asem), lengkap dengan jalurnya.
- **Weton dan haul.** Hari pasaran, tanggal Hijriah dan Jawa, jadwal selamatan 3, 7, 40, 100, 1000 hari, mendhak, dan haul berikutnya. Ada juga pencari tanggal dari weton yang diingat keluarga.
- **Kiriman lewat WhatsApp.** Kerabat mengisi form tanpa akun. Hasilnya pesan WA berisi kode yang ditempel pengelola. Aplikasi mencocokkan nama (termasuk ejaan lama: Soekarno = Sukarno, Moch = Muhammad) dan menampilkan perubahan untuk ditinjau sebelum diterapkan.
- **Mode reuni.** Cukup dua nomor trah dari name tag untuk tahu sebutannya, tanpa data lengkap. Name tag bisa diberi QR yang langsung membuka jawabannya.
- **Cetak.** Spanduk pohon (SVG dan PNG), name tag A4, buku trah, dan contekan panggilan. Tanggal lahir anggota yang masih hidup, nomor WA, catatan, dan hubungan rahasia tidak ikut tercetak.
- **Data.** Cadangan JSON, ekspor dan impor GEDCOM 5.5.1, serta data contoh keluarga fiktif.

## Menjalankan

Modul JavaScript perlu dibuka lewat server, bukan dengan klik ganda berkas. Jalankan server statis apa pun dari folder ini:

```bash
python3 -m http.server 8000
```

Lalu buka `http://localhost:8000`.

Di luar Claude, data tersimpan di `localStorage` browser. Di dalam artifact Claude, data tersimpan di penyimpanan artifact dan hanya terbaca oleh pemilik dan Editor. Pengunjung yang hanya diberi akses lihat cukup melihat nama trah dan pesan bahwa silsilahnya pribadi, lalu bisa mengisi form kiriman atau memakai mode reuni.

## Memasang di GitHub Pages

Form isi data dan QR name tag perlu alamat web yang bisa dibuka kerabat dari HP mereka sendiri.

1. Unggah isi folder ini ke repositori GitHub.
2. Buka Settings, lalu Pages, lalu pilih cabang `main` dan folder root.
3. Salin alamatnya (misalnya `https://namamu.github.io/silsilah/`) ke menu Data, kolom "Alamat web aplikasi".

## Tes

Butuh Node 20 atau lebih baru, tanpa paket tambahan:

```bash
npm test
```

Tes mencakup mesin panggilan, nomor trah, mode reuni, kalender (weton, Hijriah, selamatan, haul), tanggal bebas, pencocokan nama, kode WhatsApp, GEDCOM, cadangan, dan tata letak pohon.

## Struktur

| Berkas | Isi |
|---|---|
| `index.html`, `css/app.css` | Kerangka halaman dan gaya |
| `js/app.js` | Titik masuk: pilih penyimpanan, rute, render ulang |
| `js/store.js`, `js/state.js` | Penyimpanan (lokal atau artifact) dan operasi data |
| `js/model.js` | Model data, graf keluarga, nomor trah, data contoh |
| `js/kinship.js` | Mesin sebutan kekerabatan Indonesia dan Jawa |
| `js/calendar.js` | Weton, Hijriah, Jawa, selamatan, haul |
| `js/names.js` | Normalisasi nama dan ejaan lama |
| `js/intake.js` | Kode kiriman WhatsApp dan pencocokan |
| `js/layout.js`, `js/tree.js` | Tata letak dan tampilan pohon |
| `js/panel.js`, `js/views.js`, `js/isi.js` | Panel orang, menu lain, form kerabat |
| `js/exports.js` | Cetakan, GEDCOM, cadangan |
| `js/vendor/qrcode.js` | qrcode-generator 1.4.4 oleh Kazuhiko Arase, lisensi MIT |

## Privasi dan UU PDP

Yang sudah ada: tidak ada kolom NIK atau KK, cetakan menyembunyikan data orang yang masih hidup, hubungan rahasia, kiriman WA harus ditinjau dan mencatat persetujuan pengirim, dan tidak ada server pihak ketiga.

Yang perlu disiapkan sebelum dipakai luas atau dijual: kebijakan privasi, alur persetujuan dan permintaan hapus data untuk kerabat yang tercatat, penanganan data anak di bawah umur, serta kewajiban lain menurut UU 27/2022 tentang Pelindungan Data Pribadi dan aturan PSE. Sebagian besar orang di pohon adalah kerabat yang tidak pernah membuka aplikasi ini, jadi persetujuan satu pengguna tidak mewakili mereka.
