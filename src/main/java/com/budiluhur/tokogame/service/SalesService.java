package com.budiluhur.tokogame.service;

import com.budiluhur.tokogame.dto.PurchaseOrderRequest;
import com.budiluhur.tokogame.dto.SalesOrderRequest;
import com.budiluhur.tokogame.exception.BusinessValidationException;
import com.budiluhur.tokogame.exception.ResourceNotFoundException;
import com.budiluhur.tokogame.model.Product;
import com.budiluhur.tokogame.model.PurchaseOrder;
import com.budiluhur.tokogame.model.PurchaseOrderDetail;
import com.budiluhur.tokogame.model.SalesOrder;
import com.budiluhur.tokogame.model.SalesOrderDetail;
import com.budiluhur.tokogame.repository.CustomerRepository;
import com.budiluhur.tokogame.repository.SupplierRepository;
import com.budiluhur.tokogame.repository.ProductRepository;
import com.budiluhur.tokogame.repository.PurchaseOrderRepository;
import com.budiluhur.tokogame.repository.SalesOrderRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Comparator;
import java.util.Set;

@Service
public class SalesService {

    private static final DateTimeFormatter YM_FMT = DateTimeFormatter.ofPattern("yyyyMM");

    private final SalesOrderRepository salesOrderRepository;
    private final PurchaseOrderRepository purchaseOrderRepository;
    private final ProductRepository productRepository;
    private final CustomerRepository customerRepository;
    private final SupplierRepository supplierRepository;
    private final CatalogService catalogService;

    public SalesService(
            SalesOrderRepository salesOrderRepository,
            PurchaseOrderRepository purchaseOrderRepository,
            ProductRepository productRepository,
            CustomerRepository customerRepository,
            SupplierRepository supplierRepository,
            CatalogService catalogService) {
        this.supplierRepository = supplierRepository;
        this.salesOrderRepository = salesOrderRepository;
        this.purchaseOrderRepository = purchaseOrderRepository;
        this.productRepository = productRepository;
        this.customerRepository = customerRepository;
        this.catalogService = catalogService;
    }

    public List<SalesOrder> getAllSalesOrders() {
        return salesOrderRepository.findAllByOrderBySaleDateDescReceiptNumberDesc();
    }

    public List<SalesOrder> getCustomerOrders(String customerId) {
        return salesOrderRepository.findByCustomerIdOrderBySaleDateDescReceiptNumberDesc(customerId);
    }

    public SalesOrder getOrderByReceipt(String receiptNumber) {
        return salesOrderRepository.findById(receiptNumber)
                .orElseThrow(() -> new ResourceNotFoundException("Nota '" + receiptNumber + "' tidak ditemukan."));
    }

    public List<PurchaseOrder> getAllPurchaseOrders() {
        return purchaseOrderRepository.findAllByOrderByPurchaseDateDescInvoiceNumberDesc();
    }

    // Validasi stok fisik dengan pessimistic lock agar transaksi tidak pernah melebihi stok (tanpa pre-order).
    @Transactional
    public SalesOrder createSalesOrder(SalesOrderRequest request) {
        return createSalesOrder(request, null);
    }

    @Transactional
    public SalesOrder createSalesOrder(SalesOrderRequest request, String cashierId) {
        String channel = request.getChannel();
        boolean online = "ONLINE".equals(channel);
        String paymentMethod = request.getPaymentMethod() == null ? "" : request.getPaymentMethod().trim();
        if (!online && !Set.of("Tunai", "Debit", "QRIS", "Transfer").contains(paymentMethod)) {
            throw new BusinessValidationException("Metode pembayaran tidak valid.");
        }
        String prefix = online ? "INV-" : "NTA-";
        String receiptNumber = nextMonthlyCode(
                salesOrderRepository.findAll().stream().map(SalesOrder::getReceiptNumber).toList(),
                prefix
        );

        String customerId = request.getCustomerId() == null || request.getCustomerId().isBlank()
                ? "PLG-000" : request.getCustomerId().trim();
        if (!customerRepository.existsById(customerId)) {
            throw new ResourceNotFoundException("Pelanggan tidak ditemukan.");
        }
        SalesOrder order = new SalesOrder();
        order.setReceiptNumber(receiptNumber);
        order.setSaleDate(request.getSaleDate() != null ? request.getSaleDate() : LocalDate.now());
        order.setCustomerId(customerId);
        order.setPaymentMethod(online ? "Midtrans" : paymentMethod);
        order.setPaymentStatus(online ? SalesOrder.PaymentStatus.PENDING : SalesOrder.PaymentStatus.PAID);
        order.setChannel(channel);
        order.setCashierId(cashierId);
        if (online) {
            order.setRecipientName(requiredRecipientField(request.getCustomerName(), "Nama penerima"));
            order.setRecipientPhone(requiredRecipientField(request.getCustomerPhone(), "Nomor HP penerima"));
            order.setRecipientEmail(requiredRecipientField(request.getCustomerEmail(), "Email penerima"));
            order.setRecipientAddress(requiredRecipientField(request.getCustomerAddress(), "Alamat penerima"));
        }

        long totalPaid = 0;
        for (SalesOrderRequest.OrderItemInput itemInput : request.getItems().stream()
                .sorted(Comparator.comparing(i -> i.getProductId().trim(), String.CASE_INSENSITIVE_ORDER)).toList()) {
            Product product = productRepository.findByIdForUpdate(itemInput.getProductId().trim())
                    .orElseThrow(() -> new ResourceNotFoundException("Produk '" + itemInput.getProductId() + "' tidak ditemukan."));
            String color = resolveColor(product, itemInput.getColor(), online);

            if (itemInput.getQuantity() > product.getStock()) {
                throw new BusinessValidationException(
                        "Stok " + product.getName() + " hanya tersisa " + product.getStock()
                                + " unit."
                );
            }

            int unitPrice = product.getSellingPrice();
            long subtotal = (long) unitPrice * itemInput.getQuantity();
            totalPaid += subtotal;

            product.setStock(product.getStock() - itemInput.getQuantity());
            productRepository.save(product);

            SalesOrderDetail detail = new SalesOrderDetail();
            detail.setSalesOrder(order);
            detail.setProductId(product.getId());
            detail.setColor(color);
            detail.setQuantity(itemInput.getQuantity());
            detail.setSellingPrice(unitPrice);
            detail.setUnitCost(product.getPurchasePrice());
            detail.setSubtotal(checkedAmount(subtotal));
            order.getItems().add(detail);
        }

        order.setTotalPaid(checkedAmount(totalPaid));
        return salesOrderRepository.save(order);
    }

    private String resolveColor(Product product, String requested, boolean online) {
        if (requested == null || requested.isBlank()) {
            if (online && !product.getColors().isEmpty()) {
                throw new BusinessValidationException("Pilih warna untuk " + product.getName() + ".");
            }
            return null;
        }
        return product.getColors().stream().filter(color -> color.equalsIgnoreCase(requested.trim())).findFirst()
                .orElseThrow(() -> new BusinessValidationException("Warna yang dipilih tidak tersedia untuk " + product.getName() + "."));
    }

    @Transactional
    public PurchaseOrder createPurchaseOrder(PurchaseOrderRequest request) {
        String supplierId = supplierRepository.findById(request.getSupplierId().trim())
                .orElseThrow(() -> new BusinessValidationException("Supplier tidak ditemukan. Pilih ulang supplier."))
                .getId();
        String invoiceNumber = nextMonthlyCode(
                purchaseOrderRepository.findAll().stream().map(PurchaseOrder::getInvoiceNumber).toList(),
                "FKT-"
        );

        PurchaseOrder po = new PurchaseOrder();
        po.setInvoiceNumber(invoiceNumber);
        po.setPurchaseDate(request.getPurchaseDate() != null ? request.getPurchaseDate() : LocalDate.now());
        po.setSupplierId(supplierId);

        long total = 0;
        for (PurchaseOrderRequest.PurchaseItemInput itemInput : request.getItems().stream()
                .sorted(Comparator.comparing(i -> i.getProductId().trim(), String.CASE_INSENSITIVE_ORDER)).toList()) {
            Product product = productRepository.findByIdForUpdate(itemInput.getProductId().trim())
                    .orElseThrow(() -> new ResourceNotFoundException("Produk '" + itemInput.getProductId() + "' tidak ditemukan."));

            long subtotal = (long) itemInput.getQuantityIn() * itemInput.getUnitPurchasePrice();
            total += subtotal;

            long stock = (long) product.getStock() + itemInput.getQuantityIn();
            if (stock > Integer.MAX_VALUE) {
                throw new BusinessValidationException("Jumlah stok melebihi batas penyimpanan.");
            }
            product.setStock((int) stock);
            product.setPurchasePrice(itemInput.getUnitPurchasePrice());
            productRepository.save(product);

            PurchaseOrderDetail detail = new PurchaseOrderDetail();
            detail.setPurchaseOrder(po);
            detail.setProductId(product.getId());
            detail.setQuantityIn(itemInput.getQuantityIn());
            detail.setUnitPurchasePrice(itemInput.getUnitPurchasePrice());
            detail.setSubtotal(checkedAmount(subtotal));
            po.getItems().add(detail);
        }

        po.setTotalAmount(checkedAmount(total));
        return purchaseOrderRepository.save(po);
    }

    private String requiredRecipientField(String value, String label) {
        if (value == null || value.isBlank()) {
            throw new BusinessValidationException(label + " wajib diisi.");
        }
        return value.trim();
    }

    private int checkedAmount(long amount) {
        if (amount > Integer.MAX_VALUE) {
            throw new BusinessValidationException("Nominal transaksi melebihi batas penyimpanan.");
        }
        return (int) amount;
    }

    public String nextMonthlyCode(List<String> existingCodes, String prefixWithDash) {
        String ymPrefix = prefixWithDash + LocalDate.now().format(YM_FMT) + "-";
        return catalogService.generateNextId(existingCodes, ymPrefix);
    }
}
