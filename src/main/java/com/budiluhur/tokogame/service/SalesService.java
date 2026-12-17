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
    private final CatalogService catalogService;

    public SalesService(
            SalesOrderRepository salesOrderRepository,
            PurchaseOrderRepository purchaseOrderRepository,
            ProductRepository productRepository,
            CustomerRepository customerRepository,
            CatalogService catalogService) {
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
        String channel = request.getChannel();
        boolean online = "ONLINE".equals(channel);
        if (!Set.of("Tunai", "Debit", "QRIS", "Transfer").contains(request.getPaymentMethod().trim())) {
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
        order.setPaymentMethod(request.getPaymentMethod().trim());
        order.setChannel(channel);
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
            detail.setQuantity(itemInput.getQuantity());
            detail.setSellingPrice(unitPrice);
            detail.setUnitCost(product.getPurchasePrice());
            detail.setSubtotal(checkedAmount(subtotal));
            order.getItems().add(detail);
        }

        order.setTotalPaid(checkedAmount(totalPaid));
        return salesOrderRepository.save(order);
    }

    @Transactional
    public PurchaseOrder createPurchaseOrder(PurchaseOrderRequest request) {
        String invoiceNumber = nextMonthlyCode(
                purchaseOrderRepository.findAll().stream().map(PurchaseOrder::getInvoiceNumber).toList(),
                "FKT-"
        );

        PurchaseOrder po = new PurchaseOrder();
        po.setInvoiceNumber(invoiceNumber);
        po.setPurchaseDate(request.getPurchaseDate() != null ? request.getPurchaseDate() : LocalDate.now());
        po.setSupplierId(request.getSupplierId().trim());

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
