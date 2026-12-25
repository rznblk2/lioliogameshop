-- Jalankan pada database tokogame yang sudah ada. Aman dijalankan ulang.
USE `tokogame`;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'master_produk' AND COLUMN_NAME = 'image_url'
), 'SELECT 1', 'ALTER TABLE `master_produk` ADD COLUMN `image_url` varchar(255) DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_penjualan' AND COLUMN_NAME = 'nomor_resi'
), 'SELECT 1', 'ALTER TABLE `trx_penjualan` ADD COLUMN `nomor_resi` varchar(80) DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_penjualan' AND COLUMN_NAME = 'status_pengiriman'
), 'SELECT 1', 'ALTER TABLE `trx_penjualan` ADD COLUMN `status_pengiriman` varchar(40) DEFAULT ''Menunggu Dikirim''');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_penjualan' AND COLUMN_NAME = 'nama_penerima'
), 'SELECT 1', 'ALTER TABLE `trx_penjualan` ADD COLUMN `nama_penerima` varchar(100) DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_penjualan' AND COLUMN_NAME = 'hp_penerima'
), 'SELECT 1', 'ALTER TABLE `trx_penjualan` ADD COLUMN `hp_penerima` varchar(20) DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_penjualan' AND COLUMN_NAME = 'email_penerima'
), 'SELECT 1', 'ALTER TABLE `trx_penjualan` ADD COLUMN `email_penerima` varchar(100) DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_penjualan' AND COLUMN_NAME = 'alamat_penerima'
), 'SELECT 1', 'ALTER TABLE `trx_penjualan` ADD COLUMN `alamat_penerima` text DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

CREATE TABLE IF NOT EXISTS `master_kategori` (
  `id` varchar(20) NOT NULL,
  `nama_kategori` varchar(30) NOT NULL,
  `deskripsi` varchar(200) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_kategori_nama` (`nama_kategori`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS `nomor_dokumen` (
  `awalan` varchar(20) NOT NULL,
  `nomor` int NOT NULL,
  PRIMARY KEY (`awalan`)
) ENGINE=InnoDB;

INSERT IGNORE INTO `master_kategori` (`id`, `nama_kategori`)
SELECT CONCAT('KAT-', LEFT(MD5(MIN(`kategori`)), 16)), MIN(`kategori`)
FROM `master_produk`
WHERE `kategori` IS NOT NULL AND TRIM(`kategori`) <> ''
GROUP BY `kategori`;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_detail_penjualan' AND COLUMN_NAME = 'harga_beli_satuan'
), 'SELECT 1', 'ALTER TABLE `trx_detail_penjualan` ADD COLUMN `harga_beli_satuan` int DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

UPDATE `trx_detail_penjualan` d
JOIN `master_produk` p ON p.`id_produk` = d.`id_produk`
SET d.`harga_beli_satuan` = p.`harga_beli`
WHERE d.`harga_beli_satuan` IS NULL;

CREATE OR REPLACE VIEW `v_laporan_penjualan` AS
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
JOIN `master_produk` `pr` ON `dp`.`id_produk` = `pr`.`id_produk`;

CREATE TABLE IF NOT EXISTS `trx_absensi` (
  `id_karyawan` varchar(10) NOT NULL,
  `tanggal` date NOT NULL,
  `mulai_shift` time DEFAULT NULL,
  `jam_masuk` datetime DEFAULT NULL,
  `jam_pulang` datetime DEFAULT NULL,
  `status_lembur` varchar(12) DEFAULT NULL,
  PRIMARY KEY (`id_karyawan`, `tanggal`),
  CONSTRAINT `fk_absensi_karyawan` FOREIGN KEY (`id_karyawan`) REFERENCES `master_karyawan` (`id_karyawan`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_penjualan' AND COLUMN_NAME = 'id_kasir'
), 'SELECT 1', 'ALTER TABLE `trx_penjualan` ADD COLUMN `id_kasir` varchar(10) DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_gaji' AND COLUMN_NAME = 'bulan_absensi'
), 'SELECT 1', 'ALTER TABLE `trx_gaji` ADD COLUMN `bulan_absensi` varchar(7) DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_gaji' AND COLUMN_NAME = 'tunjangan_tetap'
), 'SELECT 1', 'ALTER TABLE `trx_gaji` ADD COLUMN `tunjangan_tetap` int DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_gaji' AND COLUMN_NAME = 'uang_hadir'
), 'SELECT 1', 'ALTER TABLE `trx_gaji` ADD COLUMN `uang_hadir` int DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_gaji' AND COLUMN_NAME = 'uang_lembur'
), 'SELECT 1', 'ALTER TABLE `trx_gaji` ADD COLUMN `uang_lembur` int DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_penjualan' AND CONSTRAINT_NAME = 'fk_penjualan_kasir'
), 'SELECT 1', 'ALTER TABLE `trx_penjualan` ADD CONSTRAINT `fk_penjualan_kasir` FOREIGN KEY (`id_kasir`) REFERENCES `master_karyawan` (`id_karyawan`) ON UPDATE CASCADE');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_gaji' AND CONSTRAINT_NAME = 'uk_gaji_bulan_absensi'
), 'SELECT 1', 'ALTER TABLE `trx_gaji` ADD CONSTRAINT `uk_gaji_bulan_absensi` UNIQUE (`id_karyawan`, `bulan_absensi`)');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_penjualan' AND COLUMN_NAME = 'status_bayar'
), 'SELECT 1', 'ALTER TABLE `trx_penjualan` ADD COLUMN `status_bayar` varchar(16) NOT NULL DEFAULT ''PAID''');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_penjualan' AND COLUMN_NAME = 'midtrans_order_id'
), 'SELECT 1', 'ALTER TABLE `trx_penjualan` ADD COLUMN `midtrans_order_id` varchar(50) DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_penjualan' AND COLUMN_NAME = 'snap_token'
), 'SELECT 1', 'ALTER TABLE `trx_penjualan` ADD COLUMN `snap_token` varchar(128) DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_penjualan' AND COLUMN_NAME = 'batas_bayar'
), 'SELECT 1', 'ALTER TABLE `trx_penjualan` ADD COLUMN `batas_bayar` datetime(6) DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_penjualan' AND COLUMN_NAME = 'checkout_key'
), 'SELECT 1', 'ALTER TABLE `trx_penjualan` ADD COLUMN `checkout_key` varchar(36) DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_penjualan' AND INDEX_NAME = 'uk_penjualan_midtrans'
), 'SELECT 1', 'ALTER TABLE `trx_penjualan` ADD UNIQUE KEY `uk_penjualan_midtrans` (`midtrans_order_id`)');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_penjualan' AND INDEX_NAME = 'uk_penjualan_checkout'
), 'SELECT 1', 'ALTER TABLE `trx_penjualan` ADD UNIQUE KEY `uk_penjualan_checkout` (`id_pelanggan`, `checkout_key`)');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_penjualan' AND INDEX_NAME = 'idx_penjualan_bayar'
), 'SELECT 1', 'ALTER TABLE `trx_penjualan` ADD KEY `idx_penjualan_bayar` (`status_bayar`, `batas_bayar`)');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

CREATE OR REPLACE VIEW `v_laporan_penjualan` AS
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

CREATE OR REPLACE VIEW `v_laporan_stok` AS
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

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'master_produk' AND COLUMN_NAME = 'opsi_warna'
), 'SELECT 1', 'ALTER TABLE `master_produk` ADD COLUMN `opsi_warna` varchar(600) DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_detail_penjualan' AND COLUMN_NAME = 'warna'
), 'SELECT 1', 'ALTER TABLE `trx_detail_penjualan` ADD COLUMN `warna` varchar(40) DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

-- Absensi otomatis dan riwayat koreksi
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

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_absensi' AND COLUMN_NAME = 'selesai_shift'
), 'SELECT 1', 'ALTER TABLE trx_absensi ADD COLUMN selesai_shift time DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_absensi' AND COLUMN_NAME = 'jenis_absen'
), 'SELECT 1', 'ALTER TABLE trx_absensi ADD COLUMN jenis_absen varchar(12) DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;

SET @ddl = IF(EXISTS (
  SELECT 1 FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trx_absensi' AND COLUMN_NAME = 'nominal_lembur'
), 'SELECT 1', 'ALTER TABLE trx_absensi ADD COLUMN nominal_lembur int DEFAULT NULL');
PREPARE migration_stmt FROM @ddl;
EXECUTE migration_stmt;
DEALLOCATE PREPARE migration_stmt;
