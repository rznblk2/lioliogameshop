package com.budiluhur.tokogame.controller;

import com.budiluhur.tokogame.dto.CustomerRequest;
import com.budiluhur.tokogame.dto.EmployeeRequest;
import com.budiluhur.tokogame.dto.OperationalExpenseRequest;
import com.budiluhur.tokogame.dto.PayrollRequest;
import com.budiluhur.tokogame.dto.ProductRequest;
import com.budiluhur.tokogame.dto.PurchaseOrderRequest;
import com.budiluhur.tokogame.dto.SupplierRequest;
import com.budiluhur.tokogame.model.Customer;
import com.budiluhur.tokogame.model.Employee;
import com.budiluhur.tokogame.model.OperationalExpense;
import com.budiluhur.tokogame.model.PayrollRecord;
import com.budiluhur.tokogame.model.Product;
import com.budiluhur.tokogame.model.PurchaseOrder;
import com.budiluhur.tokogame.model.ReturnClaim;
import com.budiluhur.tokogame.model.SalesOrder;
import com.budiluhur.tokogame.model.Supplier;
import com.budiluhur.tokogame.repository.ProductRepository;
import com.budiluhur.tokogame.security.StaffPrincipal;
import com.budiluhur.tokogame.service.CatalogService;
import com.budiluhur.tokogame.service.ReportQueryService;
import com.budiluhur.tokogame.service.ReturnClaimService;
import com.budiluhur.tokogame.service.SalesService;
import com.budiluhur.tokogame.exception.BusinessValidationException;
import com.budiluhur.tokogame.exception.ResourceNotFoundException;
import com.budiluhur.tokogame.service.StaffOperationsService;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/staff")
public class StaffController {

    @org.springframework.beans.factory.annotation.Autowired
    private com.budiluhur.tokogame.repository.CategoryRepository categoryRepository;

    @org.springframework.beans.factory.annotation.Autowired
    private com.budiluhur.tokogame.repository.SalesOrderRepository salesOrderRepository;

    private final CatalogService catalogService;
    private final SalesService salesService;
    private final ReturnClaimService returnClaimService;
    private final StaffOperationsService staffOperationsService;
    private final ReportQueryService reportQueryService;
    private final ProductRepository productRepository;

    public StaffController(
            CatalogService catalogService,
            SalesService salesService,
            ReturnClaimService returnClaimService,
            StaffOperationsService staffOperationsService,
            ReportQueryService reportQueryService,
            ProductRepository productRepository) {
        this.catalogService = catalogService;
        this.salesService = salesService;
        this.returnClaimService = returnClaimService;
        this.staffOperationsService = staffOperationsService;
        this.reportQueryService = reportQueryService;
        this.productRepository = productRepository;
    }

    @GetMapping("/session")
    public ResponseEntity<Void> checkSession() {
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/dashboard")
    public Map<String, Object> getDashboard(@AuthenticationPrincipal StaffPrincipal principal) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("stats", reportQueryService.getDashboardSummary("Admin".equals(principal.getRole())));
        List<SalesOrder> orders = salesService.getAllSalesOrders();
        data.put("recentSales", orders.size() > 5 ? orders.subList(0, 5) : orders);
        data.put("lowStockProducts", productRepository.findLowStockProducts());
        data.put("openReturns", returnClaimService.getAllReturns("Diproses"));
        return data;
    }

    @GetMapping("/sales")
    public List<SalesOrder> getSalesHistory() {
        return salesService.getAllSalesOrders();
    }

    @GetMapping("/purchases")
    public List<PurchaseOrder> getPurchaseHistory() {
        return salesService.getAllPurchaseOrders();
    }

    @PostMapping("/purchases")
    public ResponseEntity<PurchaseOrder> createPurchase(@Valid @RequestBody PurchaseOrderRequest request) {
        PurchaseOrder created = salesService.createPurchaseOrder(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @GetMapping("/returns")
    public List<ReturnClaim> getAllReturns(@RequestParam(required = false) String status) {
        return returnClaimService.getAllReturns(status);
    }

    @PostMapping("/returns")
    public ResponseEntity<ReturnClaim> createReturnByStaff(
            @RequestParam String receiptNumber,
            @RequestParam String productId,
            @RequestParam Integer quantity,
            @RequestParam String reason,
            @RequestParam(defaultValue = "Tukar Unit Baru") String resolutionType,
            @RequestParam(defaultValue = "Diproses") String status,
            @RequestParam(required = false) @org.springframework.format.annotation.DateTimeFormat(
                    iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE) LocalDate returnDate,
            @RequestParam(value = "mediaFile", required = false) MultipartFile mediaFile) {
        ReturnClaim created = returnClaimService.submitReturn(
                receiptNumber, productId, quantity, reason, resolutionType, status, returnDate, mediaFile, null
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PatchMapping("/returns/{id}/status")
    public ReturnClaim updateReturnStatus(@PathVariable String id, @RequestBody Map<String, String> body) {
        String status = body.get("status");
        return returnClaimService.updateReturnStatus(id, status);
    }

    // Biaya Operasional dapat dicatat oleh Admin dan Karyawan
    @GetMapping("/expenses")
    public Map<String, Object> getExpenses(@RequestParam(required = false) String kind,
            @AuthenticationPrincipal StaffPrincipal principal) {
        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("expenses", staffOperationsService.getExpenses());
        if ("Admin".equals(principal.getRole())) {
            resp.put("combinedReport", reportQueryService.getOperationalReport(kind));
        }
        return resp;
    }

    @PostMapping("/expenses")
    public ResponseEntity<OperationalExpense> createExpense(
            @Valid @RequestBody OperationalExpenseRequest request,
            @AuthenticationPrincipal StaffPrincipal principal) {
        String empId = principal != null ? principal.getEmployeeId() : null;
        return ResponseEntity.status(HttpStatus.CREATED).body(staffOperationsService.createExpense(request, empId));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/expenses/{id}")
    public ResponseEntity<Map<String, String>> deleteExpense(@PathVariable String id) {
        staffOperationsService.deleteExpense(id);
        return ResponseEntity.ok(Map.of("message", "Biaya operasional berhasil dihapus."));
    }

    // Penggajian & User Karyawan (Role) khusus Admin
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/payrolls")
    public List<PayrollRecord> getPayrolls() {
        return staffOperationsService.getPayrolls();
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/payrolls")
    public ResponseEntity<PayrollRecord> createPayroll(@Valid @RequestBody PayrollRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(staffOperationsService.createPayroll(request));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PatchMapping("/payrolls/{id}/paid")
    public PayrollRecord markPayrollPaid(@PathVariable String id) {
        return staffOperationsService.markPayrollPaid(id);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/payrolls/{id}")
    public ResponseEntity<Map<String, String>> deletePayroll(@PathVariable String id) {
        staffOperationsService.deletePayroll(id);
        return ResponseEntity.ok(Map.of("message", "Data pembayaran gaji berhasil dihapus."));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/employees")
    public List<Employee> getEmployees(@RequestParam(required = false) String keyword) {
        return staffOperationsService.getEmployees(keyword);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/employees")
    public ResponseEntity<Employee> createEmployee(@Valid @RequestBody EmployeeRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(staffOperationsService.saveEmployee(null, request));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/employees/{id}")
    public Employee updateEmployee(@PathVariable String id, @Valid @RequestBody EmployeeRequest request) {
        return staffOperationsService.saveEmployee(id, request);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/employees/{id}")
    public ResponseEntity<Map<String, String>> deleteEmployee(@PathVariable String id) {
        staffOperationsService.deleteEmployee(id);
        return ResponseEntity.ok(Map.of("message", "User karyawan berhasil dihapus."));
    }

    // Laporan Otomatis
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/reports/sales")
    public List<Map<String, Object>> getSalesReport(
            @RequestParam(required = false) String paymentMethod,
            @RequestParam(required = false) String startDate,
            @RequestParam(required = false) String endDate) {
        return reportQueryService.getSalesReport(paymentMethod, startDate, endDate);
    }

    @GetMapping("/reports/returns")
    public List<Map<String, Object>> getReturnReport(@RequestParam(required = false) String status,
            @RequestParam(required = false) String startDate, @RequestParam(required = false) String endDate) {
        return reportQueryService.getReturnReport(status, startDate, endDate);
    }

    @GetMapping("/reports/stock")
    public Map<String, Object> getStockAndPurchaseReport(
            @RequestParam(required = false) String stockStatus,
            @RequestParam(required = false) String supplierId,
            @RequestParam(required = false) String startDate,
            @RequestParam(required = false) String endDate) {
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("stockSummary", reportQueryService.getStockReport(stockStatus));
        res.put("purchaseDetails", reportQueryService.getPurchaseDetailReport(supplierId, startDate, endDate));
        return res;
    }

    @GetMapping("/reports/csv")
    public ResponseEntity<byte[]> exportCsv(
            @RequestParam(defaultValue = "stok") String jenis,
            @RequestParam(required = false) String paymentMethod,
            @RequestParam(required = false) String startDate,
            @RequestParam(required = false) String endDate,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String stockStatus,
            @RequestParam(required = false) String supplierId,
            @AuthenticationPrincipal StaffPrincipal principal) {

        boolean isAdmin = principal != null && "Admin".equalsIgnoreCase(principal.getRole());
        if (!java.util.Set.of("stok", "pembelian", "penjualan", "retur", "operasional").contains(jenis)) {
            throw new BusinessValidationException("Jenis laporan tidak valid.");
        }
        if (("penjualan".equalsIgnoreCase(jenis) || "operasional".equalsIgnoreCase(jenis)) && !isAdmin) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        StringBuilder sb = new StringBuilder("\uFEFFsep=;\r\n");
        if ("penjualan".equalsIgnoreCase(jenis)) {
            sb.append(csvRow("No Nota", "Tanggal Jual", "ID Pelanggan", "Nama Pelanggan", "ID Produk", "Nama Produk", "Qty", "Harga Beli", "Harga Jual", "Subtotal", "Untung Rugi", "Metode Bayar"));
            for (Map<String, Object> r : reportQueryService.getSalesReport(paymentMethod, startDate, endDate)) {
                sb.append(csvRow(r.get("no_nota"), r.get("tanggal_jual"), r.get("id_pelanggan"), r.get("nama_pelanggan"),
                        r.get("id_produk"), r.get("nama_produk"), r.get("qty"), r.get("harga_beli"),
                        r.get("harga_jual"), r.get("subtotal"), r.get("untung_rugi"), r.get("metode_bayar")));
            }
        } else if ("retur".equalsIgnoreCase(jenis)) {
            sb.append(csvRow("ID Retur", "Tanggal Retur", "No Nota", "ID Pelanggan", "ID Produk", "Qty Retur", "Alasan Retur", "Tipe Bukti", "File Bukti", "Jenis Penyelesaian", "Status Retur"));
            for (Map<String, Object> r : reportQueryService.getReturnReport(status, startDate, endDate)) {
                sb.append(csvRow(r.get("id_retur"), r.get("tanggal_retur"), r.get("no_nota"), r.get("id_pelanggan"),
                        r.get("id_produk"), r.get("qty_retur"), r.get("alasan_retur"), r.get("tipe_media"),
                        r.get("bukti_media"), r.get("jenis_penyelesaian"), r.get("status_retur")));
            }
        } else if ("pembelian".equalsIgnoreCase(jenis)) {
            sb.append(csvRow("No Faktur Beli", "Tanggal Beli", "ID Supplier", "Nama Supplier", "ID Produk", "Nama Produk", "Qty Masuk", "Harga Beli Satuan", "Subtotal"));
            for (Map<String, Object> r : reportQueryService.getPurchaseDetailReport(supplierId, startDate, endDate)) {
                sb.append(csvRow(r.get("no_faktur_beli"), r.get("tanggal_beli"), r.get("id_supplier"), r.get("nama_supplier"),
                        r.get("id_produk"), r.get("nama_produk"), r.get("qty_masuk"), r.get("harga_beli_satuan"), r.get("subtotal")));
            }
        } else if ("operasional".equalsIgnoreCase(jenis)) {
            sb.append(csvRow("ID Pengeluaran", "Tanggal", "Jenis Pengeluaran", "Rincian", "ID Karyawan", "Nominal", "Metode Bayar", "Status"));
            for (Map<String, Object> r : reportQueryService.getOperationalReport(null)) {
                sb.append(csvRow(r.get("id_pengeluaran"), r.get("tanggal"), r.get("jenis_pengeluaran"), r.get("rincian"),
                        r.get("id_karyawan"), r.get("nominal"), r.get("metode_bayar"), r.get("status")));
            }
        } else {
            sb.append(csvRow("ID Produk", "Nama Produk", "Kategori", "Platform", "Harga Beli", "Jumlah Faktur Beli", "Total Masuk", "Total Nilai Pembelian", "Tanggal Beli Terakhir", "Total Keluar", "Stok Akhir", "Status Stok"));
            for (Map<String, Object> r : reportQueryService.getStockReport(stockStatus)) {
                sb.append(csvRow(r.get("id_produk"), r.get("nama_produk"), r.get("kategori"), r.get("platform"),
                        r.get("harga_beli"), r.get("jumlah_faktur_beli"), r.get("total_masuk"), r.get("total_nilai_pembelian"),
                        r.get("tanggal_beli_terakhir"), r.get("total_keluar"), r.get("stok_akhir"), r.get("status_stok")));
            }
        }

        byte[] bytes = sb.toString().getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_TYPE, "text/csv; charset=UTF-8")
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"laporan_" + jenis.toLowerCase() + "_liolio.csv\"")
                .body(bytes);
    }

    // Master Data CRUD (Admin untuk mutasi, Staf bisa membaca daftar)
    @GetMapping("/products")
    public List<Product> getMasterProducts(@RequestParam(required = false) String keyword) {
        return catalogService.getProducts(keyword, null, null, null, null);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping("/products/{id}")
    public Product getMasterProduct(@PathVariable String id) {
        return catalogService.getProductById(id);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/products")
    public ResponseEntity<Product> createMasterProduct(@Valid @RequestBody ProductRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(catalogService.createProduct(request));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/products/{id}")
    public Product updateMasterProduct(@PathVariable String id, @Valid @RequestBody ProductRequest request) {
        return catalogService.updateProduct(id, request);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/products/{id}")
    public ResponseEntity<Map<String, String>> deleteMasterProduct(@PathVariable String id) {
        catalogService.deleteProduct(id);
        return ResponseEntity.ok(Map.of("message", "Produk berhasil dihapus."));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/products/{id}/image")
    @org.springframework.transaction.annotation.Transactional
    public ResponseEntity<Product> uploadProductImage(
            @PathVariable String id,
            @RequestParam("file") MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BusinessValidationException("File foto produk tidak boleh kosong.");
        }
        try {
            Product product = productRepository.findByIdForUpdate(id)
                    .orElseThrow(() -> new ResourceNotFoundException("Produk tidak ditemukan."));
            String orig = file.getOriginalFilename() == null ? "img.png" : file.getOriginalFilename();
            String ext = orig.contains(".") ? orig.substring(orig.lastIndexOf(".")).toLowerCase() : ".png";
            if (!java.util.Set.of(".jpg", ".jpeg", ".png", ".webp", ".gif").contains(ext)) {
                throw new BusinessValidationException("Format foto produk harus JPG, PNG, WEBP, atau GIF.");
            }
            String filename = java.util.UUID.randomUUID() + ext;
            java.nio.file.Path dir = java.nio.file.Paths.get("uploads", "products").toAbsolutePath();
            java.nio.file.Files.createDirectories(dir);
            java.nio.file.Path target = dir.resolve(filename);
            try (java.io.InputStream in = file.getInputStream()) {
                java.nio.file.Files.copy(in, target, java.nio.file.StandardCopyOption.REPLACE_EXISTING);
            }
            product.setImageUrl("api/products/media/" + filename);
            return ResponseEntity.ok(productRepository.save(product));
        } catch (java.io.IOException e) {
            throw new BusinessValidationException("Gagal menyimpan foto produk: " + e.getMessage());
        }
    }

    @GetMapping("/categories")
    public List<com.budiluhur.tokogame.model.Category> getMasterCategories() {
        return categoryRepository.findAllByOrderByIdAsc();
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/categories")
    @org.springframework.transaction.annotation.Transactional
    public ResponseEntity<com.budiluhur.tokogame.model.Category> createMasterCategory(@RequestBody Map<String, String> body) {
        String name = validateCategory(body);
        if (categoryRepository.existsByNameIgnoreCase(name)) throw new BusinessValidationException("Kategori sudah ada.");
        String id = catalogService.generateNextId(categoryRepository.findAll().stream()
                .map(com.budiluhur.tokogame.model.Category::getId).toList(), "KAT-");
        com.budiluhur.tokogame.model.Category cat = new com.budiluhur.tokogame.model.Category(id, name, body.get("description"));
        return ResponseEntity.status(HttpStatus.CREATED).body(categoryRepository.save(cat));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/categories/{id}")
    @org.springframework.transaction.annotation.Transactional
    public com.budiluhur.tokogame.model.Category updateMasterCategory(@PathVariable String id, @RequestBody Map<String, String> body) {
        com.budiluhur.tokogame.model.Category cat = categoryRepository.findForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Kategori tidak ditemukan."));
        String name = validateCategory(body);
        if (!cat.getName().equalsIgnoreCase(name) && categoryRepository.existsByNameIgnoreCase(name)) {
            throw new BusinessValidationException("Kategori sudah ada.");
        }
        if (!cat.getName().equals(name)) {
            productRepository.renameCategory(cat.getName(), name);
        }
        cat.setName(name);
        cat.setDescription(body.get("description"));
        return categoryRepository.save(cat);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/categories/{id}")
    @org.springframework.transaction.annotation.Transactional
    public ResponseEntity<Map<String, String>> deleteMasterCategory(@PathVariable String id) {
        var category = categoryRepository.findForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Kategori tidak ditemukan."));
        if (productRepository.existsByCategoryIgnoreCase(category.getName())) {
            throw new BusinessValidationException("Kategori masih dipakai oleh produk.");
        }
        categoryRepository.delete(category);
        return ResponseEntity.ok(Map.of("message", "Kategori berhasil dihapus."));
    }

    private String validateCategory(Map<String, String> body) {
        String name = body.get("name") == null ? "" : body.get("name").trim();
        if (name.isEmpty() || name.length() > 30) {
            throw new BusinessValidationException("Nama kategori harus berisi 1 sampai 30 karakter.");
        }
        String description = body.get("description");
        if (description != null && description.length() > 200) {
            throw new BusinessValidationException("Deskripsi kategori maksimal 200 karakter.");
        }
        return name;
    }

    @GetMapping("/customers")
    public List<Customer> getMasterCustomers(@RequestParam(required = false) String keyword) {
        return catalogService.getCustomers(keyword, false);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/customers")
    public ResponseEntity<Customer> createMasterCustomer(@Valid @RequestBody CustomerRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(catalogService.saveCustomer(null, request));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/customers/{id}")
    public Customer updateMasterCustomer(@PathVariable String id, @Valid @RequestBody CustomerRequest request) {
        return catalogService.saveCustomer(id, request);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/customers/{id}")
    public ResponseEntity<Map<String, String>> deleteMasterCustomer(@PathVariable String id) {
        catalogService.deleteCustomer(id);
        return ResponseEntity.ok(Map.of("message", "Pelanggan berhasil dihapus."));
    }

    @GetMapping("/suppliers")
    public List<Supplier> getMasterSuppliers(@RequestParam(required = false) String keyword) {
        return catalogService.getSuppliers(keyword);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/suppliers")
    public ResponseEntity<Supplier> createMasterSupplier(@Valid @RequestBody SupplierRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(catalogService.saveSupplier(null, request));
    }

    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/suppliers/{id}")
    public Supplier updateMasterSupplier(@PathVariable String id, @Valid @RequestBody SupplierRequest request) {
        return catalogService.saveSupplier(id, request);
    }

    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/suppliers/{id}")
    public ResponseEntity<Map<String, String>> deleteMasterSupplier(@PathVariable String id) {
        catalogService.deleteSupplier(id);
        return ResponseEntity.ok(Map.of("message", "Supplier berhasil dihapus."));
    }

    @PatchMapping("/sales/{receiptNumber}/shipping")
    @org.springframework.transaction.annotation.Transactional
    public SalesOrder updateShipping(
            @PathVariable String receiptNumber,
            @RequestBody Map<String, String> body) {
        SalesOrder order = salesOrderRepository.findForUpdate(receiptNumber)
                .orElseThrow(() -> new ResourceNotFoundException("Nota penjualan tidak ditemukan."));
        String resi = body.get("trackingNumber") == null ? "" : body.get("trackingNumber").trim();
        String status = body.get("shippingStatus") == null ? "" : body.get("shippingStatus").trim();
        if (!"ONLINE".equals(order.getChannel())) {
            throw new BusinessValidationException("Pengiriman hanya tersedia untuk pesanan online.");
        }
        if (order.getPaymentStatus() != SalesOrder.PaymentStatus.PAID) {
            throw new BusinessValidationException("Konfirmasi pembayaran diperlukan sebelum pengiriman.");
        }
        if (resi.length() > 80 || !java.util.Set.of("Menunggu Dikirim", "Dikirim", "Selesai").contains(status)) {
            throw new BusinessValidationException("Nomor resi atau status pengiriman tidak valid.");
        }
        if ("Dikirim".equals(status) && resi.isEmpty()) {
            throw new BusinessValidationException("Nomor resi wajib diisi untuk pesanan yang dikirim.");
        }
        order.setTrackingNumber(resi.isEmpty() ? null : resi);
        order.setShippingStatus(status);
        return salesOrderRepository.save(order);
    }

    private String csvRow(Object... cols) {
        StringBuilder line = new StringBuilder();
        for (int i = 0; i < cols.length; i++) {
            if (i > 0) line.append(';');
            String s = cols[i] == null ? "" : String.valueOf(cols[i]);
            if (cols[i] instanceof String && s.stripLeading().matches("(?s)^[=+@-].*")) {
                s = "'" + s;
            }
            s = s.replace("\"", "\"\"");
            line.append('"').append(s).append('"');
        }
        line.append("\r\n");
        return line.toString();
    }
}
