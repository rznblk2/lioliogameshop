# Toko Game & Konsol LioLio.id (Spring Boot 3 + JPA + JWT + Decoupled Frontend)

Aplikasi web enterprise toko game fisik, Kasir Point of Sale (POS), manajemen gudang, retur bergaransi (dengan unggah bukti foto/video), penggajian karyawan berbasis role, dan pencatatan biaya operasional menggunakan **Spring Boot 3.3.5**, **Spring Data JPA (Hibernate)**, **Bean Validation (`@Valid`)**, **Global Exception Handling (`@RestControllerAdvice`)**, **JWT Authentication (`Authorization: Bearer <token>`)**, dan **Decoupled Frontend (`fetch()` + JSON)** sesuai arsitektur materi perkuliahan dan desain **Toko Game LioLio.id**.

## Ringkasan Revisi yang Diterapkan
1. **View `v_laporan_retur` berbasis ID:** Menggunakan `id_pelanggan` dan `id_produk` (bukan nama pelanggan/produk) beserta kolom `bukti_media` dan `tipe_media`.
2. **Ajukan Retur dengan Bukti Foto/Video:** Endpoint `POST /api/store/returns` dan `POST /api/staff/returns` mendukung unggah foto (`JPG, PNG, WEBP, GIF`) serta video (`MP4, WEBM, MOV`) dengan streaming `HTTP 206 Partial Content` melalui `GET /api/returns/media/{fileName}`.
3. **Laporan Pembelian Terintegrasi di Laporan Stok:** `GET /api/staff/reports/stock` membaca `v_laporan_stok` dan `v_detail_pembelian_stok` serta menampilkannya pada tab **Laporan Stok & Pembelian** beserta ekspor CSV.
4. **Laporan Penjualan Menggunakan `harga_jual`:** Kolom `harga_satuan` pada `trx_detail_penjualan` dan `v_laporan_penjualan` diganti menjadi `harga_jual` (`Harga Jual`).
5. **User Karyawan (Role), Gaji, dan Operasional:** Tabel `master_karyawan` (`role`: `Admin` atau `Karyawan`, beserta `gaji_pokok`), `trx_gaji`, `trx_operasional`, dan view `v_laporan_operasional` dilindungi JWT + `@PreAuthorize("hasRole('ADMIN')")` untuk manajemen karyawan dan penggajian.
6. **Tanpa Sistem Pre-Order:** Seluruh produk di katalog merupakan produk rilis resmi ready stock; produk dengan stok `0` otomatis terkunci (`Stok Habis`) dan divalidasi dengan pessimistic lock (`@Lock(LockModeType.PESSIMISTIC_WRITE)`).
7. **Kasir POS:** Admin dan karyawan masuk melalui portal staf. Nota POS baru menyimpan ID kasir sesuai sesi.

## Cara Menjalankan
1. Gunakan **JDK 17** dan pastikan **MySQL/MariaDB** aktif pada port `3306`. Untuk instalasi baru, impor skema dan data contoh:
   ```powershell
   Get-Content .\tokogame.sql -Raw | C:\xampp\mysql\bin\mysql.exe -u root
   ```
   Untuk database `tokogame` yang sudah berisi data, jalankan migrasi ini untuk mempertahankan transaksi dan akun lama:
   ```powershell
   Get-Content .\migrasi_tokogame.sql -Raw | C:\xampp\mysql\bin\mysql.exe -u root
   ```
   Migrasi memakai harga beli master saat ini sebagai perkiraan biaya untuk nota lama. Penjualan baru menyimpan harga beli saat transaksi.
2. Jalankan aplikasi Spring Boot:
   ```powershell
   .\mvnw.cmd spring-boot:run
   ```
3. Buka di browser:
   - **Toko Pembeli:** http://localhost:8080/
   - **Kasir POS (login staf):** http://localhost:8080/#kasir
   - **Login Staf & Admin (JWT):** http://localhost:8080/#staf-login
     - Role **Admin**: `admin` / `admin123`
     - Role **Karyawan**: `karyawan1` / `staf123`

Pembeli dapat mendaftar dari menu **Masuk**. Setelah masuk, pembeli bisa checkout, melihat pesanan dan resi, serta mengajukan retur selama 7 hari sejak tanggal nota. Staf dapat memperbarui pengiriman dan retur dari **Stok & Retur**.

## Absensi dan penggajian

1. Staf melakukan **Absen Masuk** dan **Absen Pulang** di dashboard atau **Absensi Saya**. Waktu dicatat oleh server dalam WIB. POS dapat dibuka dari dashboard.
2. Jadwal awal Senin–Jumat pukul 09.00 WIB dan Sabtu–Minggu libur. Ubah jam default dengan `APP_ATTENDANCE_SHIFT_START` atau atur jadwal per tanggal di **Rekap Absensi**. Admin juga bisa mengoreksi absen dan menyetujui atau menolak lembur hari libur.
3. Absen masuk tepat waktu dengan jam pulang tercatat menambah Rp35.000. Telat tidak mendapat uang hadir. Lembur hari libur yang lengkap dan disetujui menambah Rp50.000. Durasi 8 jam bukan syarat otomatis.
4. Di **Gaji & Operasional → Penggajian Karyawan**, admin memilih karyawan dan bulan, lalu meninjau rekap dan menyimpan draf. Tunjangan tetap awal Rp3.000.000 dapat diedit. Admin menandai pembayaran **Lunas** setelah membayar. Setiap staf dapat melihat slipnya sendiri.

Lihat [diagram ERD](ERD.md) untuk hubungan tabel.

## Pembayaran online via Midtrans Snap

Atur variabel lingkungan server `MIDTRANS_SERVER_KEY` dan `MIDTRANS_CLIENT_KEY` dengan pasangan key dari satu lingkungan Midtrans. Setel `MIDTRANS_PRODUCTION=true` untuk produksi. Nilai bawaan memakai sandbox. Simpan Server Key di konfigurasi pribadi server.

Checkout membuka popup Snap agar pembeli bisa memilih metode pembayaran yang aktif di akun Midtrans. Pesanan menunggu pembayaran sampai statusnya dikonfirmasi lewat API Midtrans. Pembeli dapat melanjutkan atau memeriksa pembayaran dari **Pesanan Saya**.

Admin dapat mengisi pilihan warna produk dari **Data Master → Produk** dengan memisahkan nama warna memakai koma. Pembeli memilih warna dari detail produk. Warna pilihan dicatat di nota, sedangkan stok dihitung bersama per produk.

Untuk menerima notifikasi di deployment, masukkan URL HTTPS publik `/api/payments/midtrans/notification` pada dashboard Midtrans. Aplikasi selalu mengambil status resmi dari API Midtrans. Jika `MIDTRANS_SIGNATURE_SECRET` diisi dengan Signature Secret Key khusus, aplikasi juga memeriksa tanda tangan notifikasi. Di localhost, tombol **Cek Status** tetap dapat dipakai.

Sesi pembayaran tersedia sekitar satu jam. Stok dicadangkan selama pembayaran menunggu, lalu dikembalikan jika Midtrans mengonfirmasi pembatalan atau kedaluwarsa. Nilai penjualan dan proses pengiriman hanya memakai pesanan dengan pembayaran terkonfirmasi.

Referensi [integrasi Snap](https://docs.midtrans.com/docs/snap-snap-integration-guide) dan [notifikasi Midtrans](https://docs.midtrans.com/docs/https-notification-webhooks).

Jika `TOKOGAME_JWT_SECRET` kosong, aplikasi membuat kunci sesi saat dijalankan dan pengguna perlu masuk kembali setelah restart. Isi variabel tersebut dengan nilai rahasia minimal 32 byte untuk mempertahankan sesi antar-restart.
