package com.budiluhur.tokogame.controller;

import com.budiluhur.tokogame.dto.SalesOrderRequest;
import com.budiluhur.tokogame.dto.PublicProduct;
import com.budiluhur.tokogame.model.SalesOrder;
import com.budiluhur.tokogame.security.StaffPrincipal;
import com.budiluhur.tokogame.service.CatalogService;
import com.budiluhur.tokogame.service.SalesService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/api/pos")
public class PosController {

    public record CustomerOption(String id, String name) {}

    private final CatalogService catalogService;
    private final SalesService salesService;

    public PosController(CatalogService catalogService, SalesService salesService) {
        this.catalogService = catalogService;
        this.salesService = salesService;
    }

    @GetMapping("/products")
    public List<PublicProduct> getPosProducts(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String category) {
        return catalogService.getProducts(keyword, category, null, null, null)
                .stream().map(PublicProduct::new).toList();
    }

    @GetMapping("/customers")
    public List<CustomerOption> getPosCustomers() {
        return catalogService.getCustomers(null, true).stream()
                .map(c -> new CustomerOption(c.getId(), c.getName()))
                .toList();
    }

    @PostMapping("/checkout")
    public ResponseEntity<SalesOrder> processPosCheckout(@Valid @RequestBody SalesOrderRequest request,
            @AuthenticationPrincipal StaffPrincipal principal) {
        request.setChannel("POS");
        SalesOrder created = salesService.createSalesOrder(request, principal.getEmployeeId());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }
}
