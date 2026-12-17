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
