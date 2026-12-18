package com.budiluhur.tokogame.controller;

import com.budiluhur.tokogame.dto.CustomerRequest;
import com.budiluhur.tokogame.dto.PublicProduct;
import com.budiluhur.tokogame.dto.SalesOrderRequest;
import com.budiluhur.tokogame.exception.BusinessValidationException;
import com.budiluhur.tokogame.model.Customer;
import com.budiluhur.tokogame.model.ReturnClaim;
import com.budiluhur.tokogame.model.SalesOrder;
import com.budiluhur.tokogame.service.CatalogService;
import com.budiluhur.tokogame.service.OnlinePaymentService;
import com.budiluhur.tokogame.service.ReturnClaimService;
import com.budiluhur.tokogame.service.SalesService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api")
public class StorefrontController {

    private final CatalogService catalogService;
    private final SalesService salesService;
    private final ReturnClaimService returnClaimService;
    private final OnlinePaymentService payments;

    @org.springframework.beans.factory.annotation.Autowired
    private com.budiluhur.tokogame.repository.CategoryRepository categoryRepository;

    public StorefrontController(
            CatalogService catalogService,
            SalesService salesService,
            ReturnClaimService returnClaimService,
            OnlinePaymentService payments) {
        this.catalogService = catalogService;
        this.salesService = salesService;
        this.returnClaimService = returnClaimService;
        this.payments = payments;
    }

    @GetMapping("/categories")
    public List<com.budiluhur.tokogame.model.Category> getCategories() {
        return categoryRepository.findAllByOrderByIdAsc();
    }

    @GetMapping("/products")
    public List<PublicProduct> getProducts(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String platform,
            @RequestParam(required = false) String conditionStatus,
            @RequestParam(required = false) String sortBy) {
        return catalogService.getProducts(keyword, category, platform, conditionStatus, sortBy)
                .stream().map(PublicProduct::new).toList();
    }

    @GetMapping("/products/{id}")
    public PublicProduct getProductById(@PathVariable String id) {
        return new PublicProduct(catalogService.getProductById(id));
    }

    @PostMapping("/store/checkout")
    public ResponseEntity<OnlinePaymentService.Checkout> checkoutOnline(@AuthenticationPrincipal String customerId,
            @RequestHeader(value = "Idempotency-Key", required = false) UUID checkoutKey,
            @Valid @RequestBody SalesOrderRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(payments.start(customerId, checkoutKey, request));
    }

    @PostMapping("/store/orders/{receiptNumber}/payment")
    public OnlinePaymentService.Checkout refreshPayment(@AuthenticationPrincipal String customerId,
            @PathVariable String receiptNumber) {
        return payments.refresh(receiptNumber, customerId);
    }

    @GetMapping("/store/orders")
    public List<SalesOrder> getBuyerOrders(@AuthenticationPrincipal String customerId) {
        return salesService.getCustomerOrders(customerId);
    }

    @GetMapping("/store/session")
    public ResponseEntity<Void> checkSession() {
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/store/returns")
    public List<ReturnClaim> getBuyerReturns(@AuthenticationPrincipal String customerId) {
        return returnClaimService.getCustomerReturns(customerId);
    }

    @PostMapping("/store/returns")
    public ResponseEntity<ReturnClaim> submitBuyerReturn(
            @AuthenticationPrincipal String customerId,
            @RequestParam String receiptNumber,
            @RequestParam String productId,
            @RequestParam Integer quantity,
            @RequestParam String reason,
            @RequestParam(defaultValue = "Tukar Unit Baru") String resolutionType,
            @RequestParam("mediaFile") MultipartFile mediaFile) {
        ReturnClaim created = returnClaimService.submitReturn(
                receiptNumber, productId, quantity, reason, resolutionType, "Diproses", LocalDate.now(), mediaFile, customerId
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/store/profile")
    public Customer updateProfile(@AuthenticationPrincipal String customerId, @Valid @RequestBody CustomerRequest request) {
        if (request.getEmail() == null || request.getEmail().isBlank()) {
            throw new BusinessValidationException("Email akun wajib diisi.");
        }
        return catalogService.saveCustomer(customerId, request);
    }

    @GetMapping("/products/media/{filename:.+}")
    public ResponseEntity<org.springframework.core.io.Resource> getProductMedia(@PathVariable String filename) {
        try {
            if (!filename.matches("[A-Za-z0-9_-]+\\.(?i:jpe?g|png|webp|gif)")) {
                return ResponseEntity.notFound().build();
            }
            java.nio.file.Path file = java.nio.file.Paths.get("uploads", "products").resolve(filename);
            org.springframework.core.io.Resource resource = new org.springframework.core.io.UrlResource(file.toUri());
            if (!resource.exists() || !resource.isReadable()) {
                return ResponseEntity.notFound().build();
            }
            String contentType = java.nio.file.Files.probeContentType(file);
            if (contentType == null) contentType = "image/png";
            return ResponseEntity.ok()
                    .header(org.springframework.http.HttpHeaders.CONTENT_TYPE, contentType)
                    .header("X-Content-Type-Options", "nosniff")
                    .body(resource);
        } catch (Exception e) {
            return ResponseEntity.notFound().build();
        }
    }
}
