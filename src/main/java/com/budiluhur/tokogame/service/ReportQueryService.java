package com.budiluhur.tokogame.service;

import com.budiluhur.tokogame.exception.BusinessValidationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.sql.Date;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class ReportQueryService {

    private final JdbcTemplate jdbcTemplate;

    public ReportQueryService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public Map<String, Object> getDashboardSummary(boolean includeProfit) {
        Map<String, Object> summary = new LinkedHashMap<>();
        Map<String, Object> salesRow = jdbcTemplate.queryForMap(
                "SELECT COALESCE(SUM(total_bayar), 0) AS revenue, COUNT(*) AS receiptCount FROM trx_penjualan WHERE status_bayar = 'PAID'");
        Integer lowStockCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM master_produk WHERE stok < 5", Integer.class);
        Integer openReturnsCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM trx_retur WHERE status_retur = 'Diproses'", Integer.class);

        summary.put("revenue", ((Number) salesRow.get("revenue")).longValue());
        summary.put("receiptCount", ((Number) salesRow.get("receiptCount")).intValue());
        if (includeProfit) {
            Long gross = jdbcTemplate.queryForObject(
                    "SELECT COALESCE(SUM(untung_rugi), 0) FROM v_laporan_penjualan", Long.class);
            Long expenses = jdbcTemplate.queryForObject(
                    "SELECT COALESCE(SUM(nominal), 0) FROM v_laporan_operasional WHERE status IN ('Lunas', 'Tercatat')", Long.class);
            summary.put("grossProfit", gross);
            summary.put("netOperationalProfit", gross - expenses);
        }
        summary.put("lowStockCount", lowStockCount == null ? 0 : lowStockCount);
        summary.put("openReturnsCount", openReturnsCount == null ? 0 : openReturnsCount);
        return summary;
    }

    public List<Map<String, Object>> getSalesReport(String paymentMethod, String startDate, String endDate) {
        StringBuilder sql = new StringBuilder(
                "SELECT no_nota, tanggal_jual, id_pelanggan, nama_pelanggan, id_produk, nama_produk, "
                        + "qty, harga_beli, harga_jual, subtotal, untung_rugi, metode_bayar "
                        + "FROM v_laporan_penjualan WHERE 1=1 ");
        List<Object> params = new ArrayList<>();
        if (paymentMethod != null && !paymentMethod.isBlank() && !"SEMUA".equalsIgnoreCase(paymentMethod)) {
            sql.append("AND metode_bayar LIKE ? ");
            params.add("%" + paymentMethod.trim() + "%");
        }
        appendDateFilter(sql, params, "tanggal_jual", startDate, endDate);
        sql.append("ORDER BY tanggal_jual DESC, no_nota DESC");
        return jdbcTemplate.queryForList(sql.toString(), params.toArray());
    }

    // Menggunakan v_laporan_retur berbasis id_pelanggan dan id_produk (sesuai revisi)
    public List<Map<String, Object>> getReturnReport(String status, String startDate, String endDate) {
        StringBuilder sql = new StringBuilder(
                "SELECT id_retur, tanggal_retur, no_nota, id_pelanggan, id_produk, qty_retur, "
                        + "alasan_retur, bukti_media, tipe_media, jenis_penyelesaian, status_retur "
                        + "FROM v_laporan_retur WHERE 1=1 ");
        List<Object> params = new ArrayList<>();
        if (status != null && !status.isBlank() && !"SEMUA".equalsIgnoreCase(status)) {
            sql.append("AND status_retur = ? ");
            params.add(status.trim());
        }
        appendDateFilter(sql, params, "tanggal_retur", startDate, endDate);
        sql.append("ORDER BY tanggal_retur DESC, id_retur DESC");
        return jdbcTemplate.queryForList(sql.toString(), params.toArray());
    }

    public List<Map<String, Object>> getStockReport(String stockStatus) {
        StringBuilder sql = new StringBuilder(
                "SELECT id_produk, nama_produk, kategori, platform, harga_beli, jumlah_faktur_beli, "
                        + "total_masuk, total_nilai_pembelian, tanggal_beli_terakhir, total_keluar, stok_akhir, status_stok "
                        + "FROM v_laporan_stok WHERE 1=1 ");
        List<Object> params = new ArrayList<>();
        if (stockStatus != null && !stockStatus.isBlank() && !"SEMUA".equalsIgnoreCase(stockStatus)) {
            if ("Menipis".equalsIgnoreCase(stockStatus)) {
                sql.append("AND stok_akhir < 5 ");
            } else {
                sql.append("AND status_stok = ? ");
                params.add(stockStatus.trim());
            }
        }
        sql.append("ORDER BY id_produk ASC");
        return jdbcTemplate.queryForList(sql.toString(), params.toArray());
    }

    public List<Map<String, Object>> getPurchaseDetailReport(String supplierId, String startDate, String endDate) {
        StringBuilder sql = new StringBuilder(
                "SELECT no_faktur_beli, tanggal_beli, id_supplier, nama_supplier, id_produk, nama_produk, "
                        + "qty_masuk, harga_beli_satuan, subtotal "
                        + "FROM v_detail_pembelian_stok WHERE 1=1 ");
        List<Object> params = new ArrayList<>();
        if (supplierId != null && !supplierId.isBlank() && !"SEMUA".equalsIgnoreCase(supplierId)) {
            sql.append("AND id_supplier = ? ");
            params.add(supplierId.trim());
        }
        appendDateFilter(sql, params, "tanggal_beli", startDate, endDate);
        sql.append("ORDER BY tanggal_beli DESC, no_faktur_beli DESC");
        return jdbcTemplate.queryForList(sql.toString(), params.toArray());
    }

    public List<Map<String, Object>> getOperationalReport(String kind) {
        StringBuilder sql = new StringBuilder(
                "SELECT id_pengeluaran, tanggal, jenis_pengeluaran, rincian, id_karyawan, nominal, metode_bayar, status "
                        + "FROM v_laporan_operasional WHERE 1=1 ");
        List<Object> params = new ArrayList<>();
        if (kind != null && !kind.isBlank() && !"SEMUA".equalsIgnoreCase(kind)) {
            sql.append("AND jenis_pengeluaran = ? ");
            params.add(kind.trim());
        }
        sql.append("ORDER BY tanggal DESC, id_pengeluaran DESC");
        return jdbcTemplate.queryForList(sql.toString(), params.toArray());
    }

    private void appendDateFilter(StringBuilder sql, List<Object> params, String column, String start, String end) {
        java.time.LocalDate from = parseDate(start);
        java.time.LocalDate to = parseDate(end);
        if (from != null && to != null && from.isAfter(to)) {
            throw new BusinessValidationException("Tanggal mulai harus sebelum atau sama dengan tanggal akhir.");
        }
        if (from != null) {
            sql.append("AND ").append(column).append(" >= ? ");
            params.add(Date.valueOf(from));
        }
        if (to != null) {
            sql.append("AND ").append(column).append(" <= ? ");
            params.add(Date.valueOf(to));
        }
    }

    private java.time.LocalDate parseDate(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            return java.time.LocalDate.parse(value.trim());
        } catch (java.time.format.DateTimeParseException ex) {
            throw new BusinessValidationException("Gunakan format tanggal YYYY-MM-DD.");
        }
    }
}
