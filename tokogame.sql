-- Skema Database Toko Game LioLio.id (Revisi JavaWeb)
-- MariaDB 10.4+ / MySQL 8.0+

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";

CREATE DATABASE IF NOT EXISTS `tokogame` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE `tokogame`;

DROP VIEW IF EXISTS `v_laporan_operasional`;
DROP VIEW IF EXISTS `v_detail_pembelian_stok`;
DROP VIEW IF EXISTS `v_laporan_stok`;
DROP VIEW IF EXISTS `v_laporan_retur`;
DROP VIEW IF EXISTS `v_laporan_penjualan`;

DROP TABLE IF EXISTS `trx_operasional`;
DROP TABLE IF EXISTS `trx_gaji`;
DROP TABLE IF EXISTS `trx_retur`;
DROP TABLE IF EXISTS `trx_detail_penjualan`;
DROP TABLE IF EXISTS `trx_penjualan`;
DROP TABLE IF EXISTS `trx_detail_pembelian`;
DROP TABLE IF EXISTS `trx_pembelian`;
DROP TABLE IF EXISTS riwayat_koreksi_absensi;
DROP TABLE IF EXISTS `trx_absensi`;
DROP TABLE IF EXISTS `master_karyawan`;
DROP TABLE IF EXISTS `master_supplier`;
DROP TABLE IF EXISTS `master_produk`;
DROP TABLE IF EXISTS `master_pelanggan`;
DROP TABLE IF EXISTS `master_kategori`;
DROP TABLE IF EXISTS `nomor_dokumen`;

CREATE TABLE `master_kategori` (
  `id` varchar(20) NOT NULL,
  `nama_kategori` varchar(30) NOT NULL,
  `deskripsi` varchar(200) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_kategori_nama` (`nama_kategori`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `nomor_dokumen` (
  `awalan` varchar(20) NOT NULL,
  `nomor` int NOT NULL,
  PRIMARY KEY (`awalan`)
) ENGINE=InnoDB;

CREATE TABLE `master_pelanggan` (
  `id_pelanggan` varchar(10) NOT NULL,
  `nama_pelanggan` varchar(100) NOT NULL,
  `no_hp` varchar(20) DEFAULT NULL,
  `email` varchar(100) DEFAULT NULL,
  `kata_sandi` varchar(255) DEFAULT NULL,
  `alamat` text DEFAULT NULL,
  PRIMARY KEY (`id_pelanggan`),
  UNIQUE KEY `uk_pelanggan_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `master_produk` (
  `id_produk` varchar(10) NOT NULL,
  `nama_produk` varchar(100) NOT NULL,
  `kategori` varchar(30) DEFAULT NULL,
  `platform` varchar(30) DEFAULT NULL,
  `kondisi` varchar(20) DEFAULT NULL,
  `harga_jual` int(11) NOT NULL DEFAULT 0,
  `harga_beli` int(11) NOT NULL DEFAULT 0,
  `stok` int(11) NOT NULL DEFAULT 0,
  `deskripsi` text DEFAULT NULL,
  `image_url` varchar(255) DEFAULT NULL,
  `opsi_warna` varchar(600) DEFAULT NULL,
  PRIMARY KEY (`id_produk`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `master_supplier` (
  `id_supplier` varchar(10) NOT NULL,
  `nama_supplier` varchar(100) NOT NULL,
  `no_hp` varchar(20) DEFAULT NULL,
  `email` varchar(100) DEFAULT NULL,
  `alamat_supplier` text DEFAULT NULL,
  PRIMARY KEY (`id_supplier`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `master_karyawan` (
  `id_karyawan` varchar(10) NOT NULL,
  `username` varchar(50) NOT NULL,
  `kata_sandi` varchar(255) NOT NULL,
  `nama_karyawan` varchar(100) NOT NULL,
  `role` varchar(20) NOT NULL DEFAULT 'Karyawan',
  `jabatan` varchar(50) NOT NULL,
  `no_hp` varchar(20) DEFAULT NULL,
  `gaji_pokok` int(11) NOT NULL DEFAULT 0,
  `status_kerja` varchar(15) NOT NULL DEFAULT 'Aktif',
  PRIMARY KEY (`id_karyawan`),
  UNIQUE KEY `uk_karyawan_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `trx_absensi` (
  `id_karyawan` varchar(10) NOT NULL,
  `tanggal` date NOT NULL,
  `mulai_shift` time DEFAULT NULL,
  `jam_masuk` datetime DEFAULT NULL,
  `jam_pulang` datetime DEFAULT NULL,
  `selesai_shift` time DEFAULT NULL,
  `jenis_absen` varchar(12) DEFAULT NULL,
  `nominal_lembur` int DEFAULT NULL,
  `status_lembur` varchar(12) DEFAULT NULL,
  PRIMARY KEY (`id_karyawan`, `tanggal`),
  CONSTRAINT `fk_absensi_karyawan` FOREIGN KEY (`id_karyawan`) REFERENCES `master_karyawan` (`id_karyawan`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS riwayat_koreksi_absensi (
  id bigint NOT NULL AUTO_INCREMENT PRIMARY KEY,
  id_karyawan varchar(10) NOT NULL,
  tanggal date NOT NULL,
  id_admin varchar(10) NOT NULL,
  waktu datetime NOT NULL,
  alasan varchar(500) NOT NULL,
  sebelum text NOT NULL,
  sesudah text NOT NULL,
  KEY idx_koreksi (id_karyawan, tanggal)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `trx_pembelian` (
  `no_faktur_beli` varchar(20) NOT NULL,
  `tanggal_beli` date NOT NULL,
  `id_supplier` varchar(10) DEFAULT NULL,
  `total_pembelian` int(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (`no_faktur_beli`),
  KEY `fk_pembelian_supplier` (`id_supplier`),
  CONSTRAINT `fk_pembelian_supplier` FOREIGN KEY (`id_supplier`) REFERENCES `master_supplier` (`id_supplier`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `trx_detail_pembelian` (
  `id_detail_beli` int(11) NOT NULL AUTO_INCREMENT,
  `no_faktur_beli` varchar(20) NOT NULL,
  `id_produk` varchar(10) NOT NULL,
  `qty_masuk` int(11) NOT NULL,
  `harga_beli_satuan` int(11) NOT NULL,
  `subtotal` int(11) NOT NULL,
  PRIMARY KEY (`id_detail_beli`),
  KEY `fk_detail_beli_faktur` (`no_faktur_beli`),
  KEY `fk_detail_beli_produk` (`id_produk`),
  CONSTRAINT `fk_detail_beli_faktur` FOREIGN KEY (`no_faktur_beli`) REFERENCES `trx_pembelian` (`no_faktur_beli`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_detail_beli_produk` FOREIGN KEY (`id_produk`) REFERENCES `master_produk` (`id_produk`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `trx_penjualan` (
  `no_nota` varchar(20) NOT NULL,
  `tanggal_jual` date NOT NULL,
  `id_pelanggan` varchar(10) DEFAULT NULL,
  `metode_bayar` varchar(30) DEFAULT NULL,
  `total_bayar` int(11) NOT NULL DEFAULT 0,
  `kanal_transaksi` varchar(15) NOT NULL DEFAULT 'POS',
  `nomor_resi` varchar(80) DEFAULT NULL,
  `status_pengiriman` varchar(40) DEFAULT 'Menunggu Dikirim',
  `nama_penerima` varchar(100) DEFAULT NULL,
  `hp_penerima` varchar(20) DEFAULT NULL,
  `email_penerima` varchar(100) DEFAULT NULL,
  `alamat_penerima` text DEFAULT NULL,
  `id_kasir` varchar(10) DEFAULT NULL,
  `status_bayar` varchar(16) NOT NULL DEFAULT 'PAID',
  `midtrans_order_id` varchar(50) DEFAULT NULL,
  `snap_token` varchar(128) DEFAULT NULL,
  `batas_bayar` datetime(6) DEFAULT NULL,
  `checkout_key` varchar(36) DEFAULT NULL,
  UNIQUE KEY `uk_penjualan_midtrans` (`midtrans_order_id`),
  UNIQUE KEY `uk_penjualan_checkout` (`id_pelanggan`, `checkout_key`),
  KEY `idx_penjualan_bayar` (`status_bayar`, `batas_bayar`),
  PRIMARY KEY (`no_nota`),
  CONSTRAINT `fk_penjualan_kasir` FOREIGN KEY (`id_kasir`) REFERENCES `master_karyawan` (`id_karyawan`) ON UPDATE CASCADE,
  KEY `fk_penjualan_pelanggan` (`id_pelanggan`),
  CONSTRAINT `fk_penjualan_pelanggan` FOREIGN KEY (`id_pelanggan`) REFERENCES `master_pelanggan` (`id_pelanggan`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `trx_detail_penjualan` (
  `id_detail_jual` int(11) NOT NULL AUTO_INCREMENT,
  `no_nota` varchar(20) NOT NULL,
  `id_produk` varchar(10) NOT NULL,
  `qty` int(11) NOT NULL,
  `harga_jual` int(11) NOT NULL,
  `subtotal` int(11) NOT NULL,
  `harga_beli_satuan` int DEFAULT NULL,
  `warna` varchar(40) DEFAULT NULL,
  PRIMARY KEY (`id_detail_jual`),
  KEY `fk_detail_jual_nota` (`no_nota`),
  KEY `fk_detail_jual_produk` (`id_produk`),
  CONSTRAINT `fk_detail_jual_nota` FOREIGN KEY (`no_nota`) REFERENCES `trx_penjualan` (`no_nota`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_detail_jual_produk` FOREIGN KEY (`id_produk`) REFERENCES `master_produk` (`id_produk`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `trx_retur` (
  `id_retur` varchar(20) NOT NULL,
  `tanggal_retur` date NOT NULL,
  `no_nota` varchar(20) NOT NULL,
  `id_produk` varchar(10) NOT NULL,
  `qty_retur` int(11) NOT NULL,
  `alasan_retur` text DEFAULT NULL,
  `bukti_media` varchar(255) DEFAULT NULL,
  `tipe_media` varchar(15) DEFAULT NULL,
  `jenis_penyelesaian` varchar(30) DEFAULT NULL,
  `status_retur` varchar(20) DEFAULT NULL,
  PRIMARY KEY (`id_retur`),
  KEY `fk_retur_nota` (`no_nota`),
  KEY `fk_retur_produk` (`id_produk`),
  CONSTRAINT `fk_retur_nota` FOREIGN KEY (`no_nota`) REFERENCES `trx_penjualan` (`no_nota`) ON UPDATE CASCADE,
  CONSTRAINT `fk_retur_produk` FOREIGN KEY (`id_produk`) REFERENCES `master_produk` (`id_produk`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `trx_gaji` (
  `id_gaji` varchar(20) NOT NULL,
  `tanggal_bayar` date NOT NULL,
  `periode_gaji` varchar(25) NOT NULL,
  `id_karyawan` varchar(10) NOT NULL,
  `gaji_pokok` int(11) NOT NULL DEFAULT 0,
  `tunjangan` int(11) NOT NULL DEFAULT 0,
  `potongan` int(11) NOT NULL DEFAULT 0,
  `total_gaji` int(11) NOT NULL DEFAULT 0,
  `metode_bayar` varchar(30) NOT NULL DEFAULT 'Transfer',
  `status_bayar` varchar(20) NOT NULL DEFAULT 'Lunas',
  `keterangan` text DEFAULT NULL,
  `bulan_absensi` varchar(7) DEFAULT NULL,
  `tunjangan_tetap` int DEFAULT NULL,
  `uang_hadir` int DEFAULT NULL,
  `uang_lembur` int DEFAULT NULL,
  PRIMARY KEY (`id_gaji`),
  UNIQUE KEY `uk_gaji_bulan_absensi` (`id_karyawan`, `bulan_absensi`),
  KEY `fk_gaji_karyawan` (`id_karyawan`),
  CONSTRAINT `fk_gaji_karyawan` FOREIGN KEY (`id_karyawan`) REFERENCES `master_karyawan` (`id_karyawan`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `trx_operasional` (
  `id_operasional` varchar(20) NOT NULL,
  `tanggal_biaya` date NOT NULL,
  `kategori_biaya` varchar(40) NOT NULL,
  `deskripsi_biaya` varchar(150) NOT NULL,
  `nominal` int(11) NOT NULL DEFAULT 0,
  `metode_bayar` varchar(30) NOT NULL DEFAULT 'Tunai',
  `id_karyawan` varchar(10) DEFAULT NULL,
  `keterangan` text DEFAULT NULL,
  PRIMARY KEY (`id_operasional`),
  KEY `fk_operasional_karyawan` (`id_karyawan`),
  CONSTRAINT `fk_operasional_karyawan` FOREIGN KEY (`id_karyawan`) REFERENCES `master_karyawan` (`id_karyawan`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- View Laporan Penjualan: kolom harga_satuan diganti menjadi harga_jual
CREATE VIEW `v_laporan_penjualan` AS
SELECT
  `p`.`no_nota` AS `no_nota`,
  `p`.`tanggal_jual` AS `tanggal_jual`,
  COALESCE(`p`.`id_pelanggan`, 'PLG-000') AS `id_pelanggan`,
  COALESCE(`pl`.`nama_pelanggan`, 'Pelanggan Umum (Walk-in)') AS `nama_pelanggan`,
  `dp`.`id_produk` AS `id_produk`,
  `pr`.`nama_produk` AS `nama_produk`,
  `dp`.`qty` AS `qty`,
  COALESCE(`dp`.`harga_beli_satuan`, `pr`.`harga_beli`) AS `harga_beli`,
  `dp`.`harga_jual` AS `harga_jual`,
  `dp`.`subtotal` AS `subtotal`,
  (`dp`.`subtotal` - (`dp`.`qty` * COALESCE(`dp`.`harga_beli_satuan`, `pr`.`harga_beli`))) AS `untung_rugi`,
  `p`.`metode_bayar` AS `metode_bayar`
FROM `trx_detail_penjualan` `dp`
JOIN `trx_penjualan` `p` ON `dp`.`no_nota` = `p`.`no_nota`
LEFT JOIN `master_pelanggan` `pl` ON `p`.`id_pelanggan` = `pl`.`id_pelanggan`
JOIN `master_produk` `pr` ON `dp`.`id_produk` = `pr`.`id_produk`
WHERE `p`.`status_bayar` = 'PAID';

-- View Laporan Retur: menggunakan id_pelanggan dan id_produk (bukan nama) serta kolom bukti_media
CREATE VIEW `v_laporan_retur` AS
SELECT
  `r`.`id_retur` AS `id_retur`,
  `r`.`tanggal_retur` AS `tanggal_retur`,
  `r`.`no_nota` AS `no_nota`,
  COALESCE(`p`.`id_pelanggan`, 'PLG-000') AS `id_pelanggan`,
  `r`.`id_produk` AS `id_produk`,
  `r`.`qty_retur` AS `qty_retur`,
  `r`.`alasan_retur` AS `alasan_retur`,
  `r`.`bukti_media` AS `bukti_media`,
  `r`.`tipe_media` AS `tipe_media`,
  `r`.`jenis_penyelesaian` AS `jenis_penyelesaian`,
  `r`.`status_retur` AS `status_retur`
FROM `trx_retur` `r`
JOIN `trx_penjualan` `p` ON `r`.`no_nota` = `p`.`no_nota`;

-- View Laporan Stok (terintegrasi dengan rekap Laporan Pembelian stok masuk)
CREATE VIEW `v_laporan_stok` AS
SELECT
  `pr`.`id_produk` AS `id_produk`,
  `pr`.`nama_produk` AS `nama_produk`,
  `pr`.`kategori` AS `kategori`,
  `pr`.`platform` AS `platform`,
  `pr`.`harga_beli` AS `harga_beli`,
  COALESCE((SELECT COUNT(DISTINCT `db`.`no_faktur_beli`) FROM `trx_detail_pembelian` `db` WHERE `db`.`id_produk` = `pr`.`id_produk`), 0) AS `jumlah_faktur_beli`,
  COALESCE((SELECT SUM(`db`.`qty_masuk`) FROM `trx_detail_pembelian` `db` WHERE `db`.`id_produk` = `pr`.`id_produk`), 0) AS `total_masuk`,
  COALESCE((SELECT SUM(`db`.`subtotal`) FROM `trx_detail_pembelian` `db` WHERE `db`.`id_produk` = `pr`.`id_produk`), 0) AS `total_nilai_pembelian`,
  (SELECT MAX(`tb`.`tanggal_beli`) FROM `trx_detail_pembelian` `db` JOIN `trx_pembelian` `tb` ON `db`.`no_faktur_beli` = `tb`.`no_faktur_beli` WHERE `db`.`id_produk` = `pr`.`id_produk`) AS `tanggal_beli_terakhir`,
  COALESCE((SELECT SUM(`dj`.`qty`) FROM `trx_detail_penjualan` `dj` JOIN `trx_penjualan` `tj` ON `dj`.`no_nota` = `tj`.`no_nota` WHERE `tj`.`status_bayar` = 'PAID' AND `dj`.`id_produk` = `pr`.`id_produk`), 0) AS `total_keluar`,
  `pr`.`stok` AS `stok_akhir`,
  CASE WHEN `pr`.`stok` = 0 THEN 'Habis' WHEN `pr`.`stok` < 5 THEN 'Menipis' ELSE 'Aman' END AS `status_stok`
FROM `master_produk` `pr`;

-- View Rincian Pembelian Stok Masuk (ditampilkan di dalam halaman Laporan Stok)
CREATE VIEW `v_detail_pembelian_stok` AS
SELECT
  `tb`.`no_faktur_beli` AS `no_faktur_beli`,
  `tb`.`tanggal_beli` AS `tanggal_beli`,
  `tb`.`id_supplier` AS `id_supplier`,
  COALESCE(`s`.`nama_supplier`, '-') AS `nama_supplier`,
  `db`.`id_produk` AS `id_produk`,
  `pr`.`nama_produk` AS `nama_produk`,
  `db`.`qty_masuk` AS `qty_masuk`,
  `db`.`harga_beli_satuan` AS `harga_beli_satuan`,
  `db`.`subtotal` AS `subtotal`
FROM `trx_detail_pembelian` `db`
JOIN `trx_pembelian` `tb` ON `db`.`no_faktur_beli` = `tb`.`no_faktur_beli`
LEFT JOIN `master_supplier` `s` ON `tb`.`id_supplier` = `s`.`id_supplier`
JOIN `master_produk` `pr` ON `db`.`id_produk` = `pr`.`id_produk`;

-- View Gabungan Pengeluaran Gaji Karyawan dan Biaya Operasional
CREATE VIEW `v_laporan_operasional` AS
SELECT
  `g`.`id_gaji` AS `id_pengeluaran`,
  `g`.`tanggal_bayar` AS `tanggal`,
  'Gaji Karyawan' AS `jenis_pengeluaran`,
  CONCAT('Gaji ', `g`.`periode_gaji`, ' - ', `k`.`nama_karyawan`, ' (', `k`.`role`, ')') AS `rincian`,
  `g`.`id_karyawan` AS `id_karyawan`,
  `g`.`total_gaji` AS `nominal`,
  `g`.`metode_bayar` AS `metode_bayar`,
  `g`.`status_bayar` AS `status`
FROM `trx_gaji` `g`
JOIN `master_karyawan` `k` ON `g`.`id_karyawan` = `k`.`id_karyawan`
UNION ALL
SELECT
  `o`.`id_operasional` AS `id_pengeluaran`,
  `o`.`tanggal_biaya` AS `tanggal`,
  `o`.`kategori_biaya` AS `jenis_pengeluaran`,
  `o`.`deskripsi_biaya` AS `rincian`,
  `o`.`id_karyawan` AS `id_karyawan`,
  `o`.`nominal` AS `nominal`,
  `o`.`metode_bayar` AS `metode_bayar`,
  'Tercatat' AS `status`
FROM `trx_operasional` `o`;

-- Data Awal Pelanggan
INSERT INTO `master_pelanggan` (`id_pelanggan`, `nama_pelanggan`, `no_hp`, `email`, `kata_sandi`, `alamat`) VALUES
('PLG-000', 'Pelanggan Umum (Walk-in)', '-', NULL, NULL, 'Transaksi langsung di kasir toko'),
('PLG-001', 'Raka Pratama Wijaya', '0812-8890-1122', 'raka.wijaya@gmail.com', 'pembeli123', 'Jl. Kemang Raya No. 45, Jakarta Selatan'),
('PLG-002', 'Nadia Putri Kusuma', '0857-1123-9980', 'nadiaputri.k@yahoo.com', 'pembeli123', 'Apartemen Taman Anggrek Tower 3, Jakarta Barat'),
('PLG-003', 'Dimas Arya Saputra', '0813-4455-6677', 'dimas.gamer99@gmail.com', 'pembeli123', 'Jl. Margonda Raya No. 112, Depok'),
('PLG-004', 'Kevin Tanuwijaya', '0878-9001-2345', 'kevintanu@outlook.com', 'pembeli123', 'PIK Boulevard Blok B12, Jakarta Utara'),
('PLG-005', 'Naufa', '089409801643', 'naufa@gmail.com', 'naufa123', 'Jl. Bahagia 3, Kreo Selatan');

-- Data Awal Produk (Hanya produk rilis resmi & ready stock, tanpa sistem pre-order)
INSERT INTO `master_produk` (`id_produk`, `nama_produk`, `kategori`, `platform`, `kondisi`, `harga_jual`, `harga_beli`, `stok`, `deskripsi`) VALUES
('PRD-001', 'PlayStation 5 Slim Disc Edition (1TB)', 'Konsol', 'PS5', 'Baru', 8499000, 7750000, 8, 'Konsol PS5 Slim versi disc drive resmi 1TB kondisi baru segel. Termasuk 1 DualSense Wireless Controller, kabel HDMI 2.1, kabel daya, dan kabel USB-C.'),
('PRD-002', 'God of War Ragnarok (PS5) - Standard Edition', 'Game', 'PS5', 'Baru', 1099000, 920000, 13, 'Kaset fisik Blu-ray PS5 original segel resmi region Asia/English. Stok fisik tersedia langsung di toko tanpa pre-order.'),
('PRD-003', 'Nintendo Switch OLED White Set', 'Konsol', 'SWITCH', 'Baru', 4650000, 4150000, 3, 'Konsol Nintendo Switch layar OLED 7 inci warna putih. Paket lengkap dock TV, Joy-Con L/R putih, grip, strap, dan adaptor original.'),
('PRD-004', 'Super Mario Bros. Wonder', 'Game', 'SWITCH', 'Baru', 749000, 610000, 11, 'Cartridge fisik original Nintendo Switch kondisi baru segel. Telah dicek keaslian region dan siap dimainkan.'),
('PRD-005', 'DualSense Wireless Controller PS5 - White', 'Aksesori', 'PS5', 'Baru', 1150000, 960000, 3, 'Stik resmi PlayStation 5 dengan haptic feedback dan adaptive triggers. Kondisi baru bergaransi tukar unit 7 hari toko.'),
('PRD-006', 'PlayStation 2 Fat Retro Fullset', 'Konsol', 'PS2', 'Bekas', 850000, 600000, 6, 'Konsol PS2 Fat bekas terawat hasil uji fungsi optik dan port. Termasuk 2 stik analog, kabel AV, kabel power, dan garansi toko 7 hari.'),
('PRD-007', 'PS Vita Slim Aqua Blue + 64GB', 'Konsol', 'PS Vita', 'Bekas', 2150000, 1650000, 3, 'Handheld PS Vita PCH-2000 warna Aqua Blue bekas terawat. Layar dan tombol analog lulus uji fungsi, termasuk memori 64GB dan charger.'),
('PRD-008', 'Memory Card PS2 64MB High Speed', 'Aksesori', 'PS2', 'Baru', 95000, 65000, 18, 'Memory card kapasitas 64MB untuk penyimpanan save data konsol PlayStation 2.'),
('PRD-009', 'PlayStation 4 Pro 1TB CUH-7218B', 'Konsol', 'PS4', 'Bekas', 3450000, 2850000, 5, 'Konsol PS4 Pro seri akhir CUH-7218B 1TB bekas terawat, kipas senyap, segel utuh, termasuk 1 DualShock 4 original dan kabel lengkap.'),
('PRD-010', 'PlayStation 1 Classic Original', 'Konsol', 'PS1', 'Bekas', 650000, 450000, 2, 'Konsol PlayStation 1 koleksi retro kondisi terawat, seluruh tombol dan pembacaan unit telah diuji tim teknisi LioLio.');

INSERT IGNORE INTO `master_kategori` (`id`, `nama_kategori`)
SELECT CONCAT('KAT-', LEFT(MD5(MIN(`kategori`)), 16)), MIN(`kategori`)
FROM `master_produk`
WHERE `kategori` IS NOT NULL AND TRIM(`kategori`) <> ''
GROUP BY `kategori`;

-- Data Awal Supplier
INSERT INTO `master_supplier` (`id_supplier`, `nama_supplier`, `no_hp`, `email`, `alamat_supplier`) VALUES
('SUP-001', 'PT Sony Interactive Distribusi ID', '021-5501-8899', 'order@sonyidist-id.co.id', 'Kawasan Industri Pulogadung Kav. 14, Jakarta Timur'),
('SUP-002', 'CV Nintendo Nusantara Jaya', '021-6290-4411', 'sales@nintendonusantara.com', 'Mangga Dua Mall Lt. 3 No. 42A, Jakarta Pusat'),
('SUP-003', 'UD Retro & Preloved Console', '0812-9900-3322', 'retroconsole.bdg@gmail.com', 'Jl. Kosambi No. 19, Kota Bandung');

-- Data Awal User Karyawan (Role Admin & Karyawan beserta Gaji Pokok)
INSERT INTO `master_karyawan` (`id_karyawan`, `username`, `kata_sandi`, `nama_karyawan`, `role`, `jabatan`, `no_hp`, `gaji_pokok`, `status_kerja`) VALUES
('KRY-001', 'admin', 'admin123', 'Admin Utama LioLio', 'Admin', 'Kepala Toko & Keuangan', '0811-8000-1001', 5500000, 'Aktif'),
('KRY-002', 'karyawan1', 'staf123', 'Staf Gudang LioLio', 'Karyawan', 'Staf Gudang & Garansi', '0812-8000-1002', 3800000, 'Aktif'),
('KRY-003', 'karyawan2', 'staf123', 'Operator Kasir LioLio', 'Karyawan', 'Operator Kasir Toko', '0813-8000-1003', 3500000, 'Aktif');

-- Data Awal Pembelian Stok Masuk (konsisten: total_masuk - total_keluar = stok_akhir)
INSERT INTO `trx_pembelian` (`no_faktur_beli`, `tanggal_beli`, `id_supplier`, `total_pembelian`) VALUES
('FKT-202611-001', '2026-11-20', 'SUP-001', 88350000),
('FKT-202611-002', '2026-11-23', 'SUP-002', 28070000),
('FKT-202611-003', '2026-11-24', 'SUP-003', 27720000);

INSERT INTO `trx_detail_pembelian` (`no_faktur_beli`, `id_produk`, `qty_masuk`, `harga_beli_satuan`, `subtotal`) VALUES
('FKT-202611-001', 'PRD-001', 9, 7750000, 69750000),
('FKT-202611-001', 'PRD-002', 15, 920000, 13800000),
('FKT-202611-001', 'PRD-005', 5, 960000, 4800000),
('FKT-202611-002', 'PRD-003', 5, 4150000, 20750000),
('FKT-202611-002', 'PRD-004', 12, 610000, 7320000),
('FKT-202611-003', 'PRD-006', 6, 600000, 3600000),
('FKT-202611-003', 'PRD-007', 3, 1650000, 4950000),
('FKT-202611-003', 'PRD-008', 18, 65000, 1170000),
('FKT-202611-003', 'PRD-009', 6, 2850000, 17100000),
('FKT-202611-003', 'PRD-010', 2, 450000, 900000);

-- Data Awal Penjualan
INSERT INTO `trx_penjualan` (`no_nota`, `tanggal_jual`, `id_pelanggan`, `metode_bayar`, `total_bayar`, `kanal_transaksi`) VALUES
('NTA-202611-001', '2026-11-26', 'PLG-001', 'QRIS', 9598000, 'POS'),
('NTA-202611-002', '2026-11-28', 'PLG-002', 'Transfer', 5399000, 'ONLINE'),
('NTA-202611-003', '2026-11-30', 'PLG-003', 'Debit', 2300000, 'POS'),
('NTA-202612-004', '2026-12-01', 'PLG-000', 'QRIS', 9199000, 'POS');

INSERT INTO `trx_detail_penjualan` (`no_nota`, `id_produk`, `qty`, `harga_jual`, `subtotal`) VALUES
('NTA-202611-001', 'PRD-001', 1, 8499000, 8499000),
('NTA-202611-001', 'PRD-002', 1, 1099000, 1099000),
('NTA-202611-002', 'PRD-003', 1, 4650000, 4650000),
('NTA-202611-002', 'PRD-004', 1, 749000, 749000),
('NTA-202611-003', 'PRD-005', 2, 1150000, 2300000),
('NTA-202612-004', 'PRD-002', 1, 1099000, 1099000),
('NTA-202612-004', 'PRD-003', 1, 4650000, 4650000),
('NTA-202612-004', 'PRD-009', 1, 3450000, 3450000);

-- Data Awal Retur
INSERT INTO `trx_retur` (`id_retur`, `tanggal_retur`, `no_nota`, `id_produk`, `qty_retur`, `alasan_retur`, `bukti_media`, `tipe_media`, `jenis_penyelesaian`, `status_retur`) VALUES
('RTR-202611-002', '2026-11-29', 'NTA-202611-002', 'PRD-004', 1, 'Cartridge kaset error tidak terbaca di konsol', NULL, NULL, 'Servis Garansi', 'Selesai'),
('RTR-202612-001', '2026-12-01', 'NTA-202611-003', 'PRD-005', 1, 'Analog drift pada stik kiri saat dipakai bermain', NULL, NULL, 'Tukar Unit Baru', 'Diproses');

-- Data Awal Penggajian & Biaya Operasional
INSERT INTO `trx_gaji` (`id_gaji`, `tanggal_bayar`, `periode_gaji`, `id_karyawan`, `gaji_pokok`, `tunjangan`, `potongan`, `total_gaji`, `metode_bayar`, `status_bayar`, `keterangan`) VALUES
('GAJ-202611-001', '2026-11-30', 'November 2026', 'KRY-002', 3800000, 200000, 0, 4000000, 'Transfer', 'Lunas', 'Gaji pokok + insentif pengecekan stok gudang'),
('GAJ-202611-002', '2026-11-30', 'November 2026', 'KRY-003', 3500000, 150000, 0, 3650000, 'Transfer', 'Lunas', 'Gaji pokok + tunjangan shift kasir');

INSERT INTO `trx_operasional` (`id_operasional`, `tanggal_biaya`, `kategori_biaya`, `deskripsi_biaya`, `nominal`, `metode_bayar`, `id_karyawan`, `keterangan`) VALUES
('OPS-202612-001', '2026-12-01', 'Listrik & Internet', 'Tagihan listrik ruko dan internet fiber Desember 2026', 850000, 'Transfer', 'KRY-001', 'Pembayaran rutin awal bulan'),
('OPS-202612-002', '2026-12-02', 'Kemasan & Struk', 'Pembelian bubble wrap, kardus pengiriman, dan kertas thermal POS', 275000, 'Tunai', 'KRY-002', 'Perlengkapan packing pesanan dan kasir');

UPDATE `trx_detail_penjualan` d
JOIN `master_produk` p ON p.`id_produk` = d.`id_produk`
SET d.`harga_beli_satuan` = p.`harga_beli`
WHERE d.`harga_beli_satuan` IS NULL;

COMMIT;
