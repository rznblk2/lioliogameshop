# ERD LioLio.id

Diagram ini mengikuti [skema instalasi](tokogame.sql) dan [migrasi database](migrasi_tokogame.sql).

```mermaid
erDiagram
    MASTER_KARYAWAN ||--o{ TRX_ABSENSI : mencatat
    TRX_ABSENSI ||..o{ RIWAYAT_KOREKSI_ABSENSI : memiliki
    MASTER_KARYAWAN ||..o{ RIWAYAT_KOREKSI_ABSENSI : mengoreksi
    MASTER_KARYAWAN ||--o{ TRX_GAJI : menerima
    MASTER_KARYAWAN o|--o{ TRX_PENJUALAN : melayani_POS
    MASTER_KARYAWAN o|--o{ TRX_OPERASIONAL : mencatat
    MASTER_PELANGGAN o|--o{ TRX_PENJUALAN : membeli
    MASTER_SUPPLIER o|--o{ TRX_PEMBELIAN : memasok
    TRX_PENJUALAN ||--o{ TRX_DETAIL_PENJUALAN : memuat
    MASTER_PRODUK ||--o{ TRX_DETAIL_PENJUALAN : dijual
    TRX_PEMBELIAN ||--o{ TRX_DETAIL_PEMBELIAN : memuat
    MASTER_PRODUK ||--o{ TRX_DETAIL_PEMBELIAN : diterima
    TRX_PENJUALAN ||--o{ TRX_RETUR : menjadi_dasar
    MASTER_PRODUK ||--o{ TRX_RETUR : diklaim
    MASTER_KATEGORI o|..o{ MASTER_PRODUK : cocok_berdasarkan_nama

    MASTER_KARYAWAN {
        varchar id_karyawan PK
        varchar username UK
        varchar role
        varchar status_kerja
        int gaji_pokok
    }
    TRX_ABSENSI {
        varchar id_karyawan PK,FK
        date tanggal PK
        time mulai_shift
        time selesai_shift
        varchar jenis_absen
        datetime jam_masuk
        datetime jam_pulang
        varchar status_lembur
        int nominal_lembur
    }
    RIWAYAT_KOREKSI_ABSENSI {
        bigint id PK
        varchar id_karyawan
        date tanggal
        varchar id_admin
        datetime waktu
        varchar alasan
        text sebelum
        text sesudah
    }
    TRX_GAJI {
        varchar id_gaji PK
        varchar id_karyawan FK
        varchar bulan_absensi
        varchar periode_gaji
        int gaji_pokok
        int tunjangan_tetap
        int uang_hadir
        int uang_lembur
        int tunjangan
        int potongan
        int total_gaji
        varchar status_bayar
    }
    TRX_PENJUALAN {
        varchar no_nota PK
        varchar id_pelanggan FK
        varchar id_kasir FK
        varchar kanal_transaksi
        varchar status_bayar
        varchar midtrans_order_id UK
        varchar checkout_key
        varchar snap_token
        datetime batas_bayar
        date tanggal_jual
        int total_bayar
    }
    TRX_DETAIL_PENJUALAN {
        int id_detail_jual PK
        varchar no_nota FK
        varchar id_produk FK
        varchar warna
        int qty
        int harga_jual
        int harga_beli_satuan
    }
    MASTER_PRODUK {
        varchar id_produk PK
        varchar kategori
        varchar opsi_warna
        int stok
        int harga_jual
    }
    MASTER_KATEGORI {
        varchar id PK
        varchar nama_kategori UK
    }
    MASTER_PELANGGAN {
        varchar id_pelanggan PK
        varchar email UK
    }
    MASTER_SUPPLIER {
        varchar id_supplier PK
    }
    TRX_PEMBELIAN {
        varchar no_faktur_beli PK
        varchar id_supplier FK
    }
    TRX_DETAIL_PEMBELIAN {
        int id_detail_beli PK
        varchar no_faktur_beli FK
        varchar id_produk FK
        int qty_masuk
    }
    TRX_RETUR {
        varchar id_retur PK
        varchar no_nota FK
        varchar id_produk FK
        varchar status_retur
    }
    TRX_OPERASIONAL {
        varchar id_operasional PK
        varchar id_karyawan FK
        int nominal
    }
    NOMOR_DOKUMEN {
        varchar awalan PK
        int nomor
    }
```

- `trx_absensi` menyimpan satu baris per karyawan dan tanggal. `mulai_shift` yang kosong menandai hari libur. Jadwal default diterapkan ketika belum ada pengaturan untuk tanggal itu.
- `trx_gaji` menyimpan hasil perhitungan saat draf dibuat. Satu karyawan dapat memiliki satu draf berbasis absensi per bulan. Rekap dihitung dari karyawan dan bulan, tanpa kunci asing ke satu baris absensi.
- `trx_penjualan.id_kasir` berasal dari sesi staf untuk nota POS baru. Kolom ini dapat kosong pada pesanan online dan nota lama.
- Pesanan Snap menyimpan ID Midtrans, batas waktu, dan status pembayaran. Kunci checkout unik per pelanggan menghindari pesanan ganda saat permintaan dikirim ulang.
- Produk menyimpan nama kategori. Garis putus-putus menunjukkan hubungan tanpa kunci asing, termasuk riwayat koreksi berdasarkan ID karyawan dan tanggal.
