package com.budiluhur.tokogame.controller;

import com.budiluhur.tokogame.service.OnlinePaymentService;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class MidtransNotificationController {
    private final OnlinePaymentService payments;

    public MidtransNotificationController(OnlinePaymentService payments) {
        this.payments = payments;
    }

    @PostMapping("/api/payments/midtrans/notification")
    public ResponseEntity<Void> notification(@RequestBody JsonNode body) {
        payments.notification(body);
        return ResponseEntity.ok().build();
    }
}
