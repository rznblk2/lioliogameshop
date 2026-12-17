# Toko Game & Konsol LioLio.id (Spring Boot 3 + JPA + JWT + Decoupled Frontend)

Aplikasi web enterprise toko game fisik, Kasir Point of Sale (POS), manajemen gudang, retur bergaransi (dengan unggah bukti foto/video), penggajian karyawan berbasis role, dan pencatatan biaya operasional menggunakan **Spring Boot 3.3.5**, **Spring Data JPA (Hibernate)**, **Bean Validation (`@Valid`)**, **Global Exception Handling (`@RestControllerAdvice`)**, **JWT Authentication (`Authorization: Bearer <token>`)**, dan **Decoupled Frontend (`fetch()` + JSON)** sesuai arsitektur materi perkuliahan dan desain **Toko Game LioLio.id**.

## Ringkasan Revisi yang Diterapkan
1. **View `v_laporan_retur` berbasis ID:** Menggunakan `id_pelanggan` dan `id_produk` (bukan nama pelanggan/produk) beserta kolom `bukti_media` dan `tipe_media`.
2. **Ajukan Retur dengan Bukti Foto/Video:** Endpoint `POST /api/store/returns` dan `POST /api/staff/returns` mendukung unggah foto (`JPG, PNG, WEBP, GIF`) serta video (`MP4, WEBM, MOV`) dengan streaming `HTTP 206 Partial Content` melalui `GET /api/returns/media/{fileName}`.
3. **Laporan Pembelian Terintegrasi di Laporan Stok:** `GET /api/staff/reports/stock` membaca `v_laporan_stok` dan `v_detail_pembelian_stok` serta menampilkannya pada tab **Laporan Stok & Pembelian** beserta ekspor CSV.
4. **Laporan Penjualan Menggunakan `harga_jual`:** Kolom `harga_satuan` pada `trx_detail_penjualan` dan `v_laporan_penjualan` diganti menjadi `harga_jual` (`Harga Jual`).
5. **User Karyawan (Role), Gaji, dan Operasional:** Tabel `master_karyawan` (`role`: `Admin` atau `Karyawan`, beserta `gaji_pokok`), `trx_gaji`, `trx_operasional`, dan view `v_laporan_operasional` dilindungi JWT + `@PreAuthorize("hasRole('ADMIN')")` untuk manajemen karyawan dan penggajian.
6. **Tanpa Sistem Pre-Order:** Seluruh produk di katalog merupakan produk rilis resmi ready stock; produk dengan stok `0` otomatis terkunci (`Stok Habis`) dan divalidasi dengan pessimistic lock (`@Lock(LockModeType.PESSIMISTIC_WRITE)`).
7. **Kasir POS Tanpa Login:** Endpoint `/api/pos/**` dan tampilan `#kasir` dapat langsung diakses tanpa perlu login.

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
   - **Kasir POS (Tanpa Login):** http://localhost:8080/#kasir
   - **Login Staf & Admin (JWT):** http://localhost:8080/#staf-login
     - Role **Admin**: `admin` / `admin123`
     - Role **Karyawan**: `karyawan1` / `staf123`

Pembeli dapat mendaftar dari menu **Masuk**. Setelah masuk, pembeli bisa checkout, melihat pesanan dan resi, serta mengajukan retur selama 7 hari sejak tanggal nota. Staf dapat memperbarui pengiriman dan retur dari **Transaksi**. Admin dapat menandai gaji yang diproses sebagai lunas.

Jika `TOKOGAME_JWT_SECRET` kosong, aplikasi membuat kunci sesi saat dijalankan dan pengguna perlu masuk kembali setelah restart. Isi variabel tersebut dengan nilai rahasia minimal 32 byte untuk mempertahankan sesi antar-restart.
