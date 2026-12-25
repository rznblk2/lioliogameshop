package com.budiluhur.tokogame.service;

import com.budiluhur.tokogame.dto.SalesOrderRequest;
import com.budiluhur.tokogame.exception.ResourceNotFoundException;
import com.budiluhur.tokogame.model.SalesOrder;
import com.budiluhur.tokogame.model.SalesOrder.PaymentStatus;
import com.budiluhur.tokogame.model.SalesOrderDetail;
import com.budiluhur.tokogame.repository.ProductRepository;
import com.budiluhur.tokogame.repository.SalesOrderRepository;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.LoggerFactory;
import org.slf4j.Logger;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.Set;
import java.util.UUID;

@Service
public class OnlinePaymentService {
    private static final Logger LOG = LoggerFactory.getLogger(OnlinePaymentService.class);
    private static final long EXPIRY_GRACE_SECONDS = 120;
    private static final Set<String> REVERSED = Set.of("refund", "partial_refund", "chargeback", "partial_chargeback");
    private final SalesService sales;
    private final SalesOrderRepository orders;
    private final ProductRepository products;
    private final MidtransClient midtrans;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate transactions;

    public record Checkout(SalesOrder order, MidtransClient.SnapPayment payment) {}

    public OnlinePaymentService(SalesService sales, SalesOrderRepository orders, ProductRepository products,
            MidtransClient midtrans, JdbcTemplate jdbc, TransactionTemplate transactions) {
        this.sales = sales;
        this.orders = orders;
        this.products = products;
        this.midtrans = midtrans;
        this.jdbc = jdbc;
        this.transactions = transactions;
    }

    @Transactional
    public Checkout start(String customerId, UUID checkoutKey, SalesOrderRequest request) {
        midtrans.requireConfiguration();
        var locked = jdbc.queryForList("SELECT id_pelanggan FROM master_pelanggan WHERE id_pelanggan = ? FOR UPDATE",
                String.class, customerId);
        if (locked.isEmpty()) throw new ResourceNotFoundException("Pelanggan tidak ditemukan.");
        String key = checkoutKey == null ? UUID.randomUUID().toString() : checkoutKey.toString();
        var existing = orders.findByCustomerIdAndCheckoutKey(customerId, key);
        if (existing.isPresent()) return view(existing.get());

        request.setChannel("ONLINE");
        request.setCustomerId(customerId);
        request.setSaleDate(LocalDate.now(ZoneId.of("Asia/Jakarta")));
        SalesOrder order = sales.createSalesOrder(request);
        order.setCheckoutKey(key);
        order.setProviderOrderId("LIO-" + UUID.randomUUID());
        MidtransClient.Session session = midtrans.createSession(order);
        order.setSnapToken(session.token());
        order.setPaymentDeadline(session.deadline());
        return view(order);
    }

    public Checkout refresh(String receiptNumber, String customerId) {
        SalesOrder order = orders.findById(receiptNumber)
                .filter(o -> customerId.equals(o.getCustomerId()))
                .orElseThrow(() -> new ResourceNotFoundException("Pesanan tidak ditemukan."));
        return view(sync(order));
    }

    public void notification(JsonNode body) {
        String id = body.path("order_id").asText();
        if (!id.matches("LIO-[a-f0-9-]{36}")) return;
        if (!midtrans.validNotification(body)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        orders.findByProviderOrderId(id).ifPresent(this::sync);
    }

    @Scheduled(fixedDelay = 60_000)
    public void reconcileExpiredPayments() {
        if (!midtrans.configured()) return;
        var expired = orders.findTop25ByPaymentStatusAndPaymentDeadlineBeforeOrderByPaymentDeadlineAsc(
                PaymentStatus.PENDING, Instant.now().minusSeconds(EXPIRY_GRACE_SECONDS));
        for (SalesOrder order : expired) {
            try {
                sync(order);
            } catch (ResponseStatusException ex) {
                LOG.warn("Pembayaran {} belum dapat direkonsiliasi ({}).", order.getReceiptNumber(), ex.getStatusCode());
            }
        }
    }

    private SalesOrder sync(SalesOrder order) {
        if (order.getProviderOrderId() == null) return order;
        return transactions.execute(tx -> {
            SalesOrder locked = orders.findForUpdate(order.getReceiptNumber()).orElseThrow();
            midtrans.requireConfiguration();
            // Fetch after locking so an earlier response cannot overwrite a newer reconciliation.
            JsonNode remote = midtrans.status(locked.getProviderOrderId());
            Instant deadline = locked.getPaymentDeadline();
            boolean expired = deadline != null && Instant.now().isAfter(deadline.plusSeconds(EXPIRY_GRACE_SECONDS));
            if (remote != null) verifyAmount(locked, remote);
            if (remote == null && !expired) return locked;
            applyStatus(locked, remote, expired);
            return locked;
        });
    }

    private void verifyAmount(SalesOrder order, JsonNode remote) {
        try {
            if (order.getProviderOrderId().equals(remote.path("order_id").asText())
                    && new BigDecimal(remote.path("gross_amount").asText()).compareTo(BigDecimal.valueOf(order.getTotalPaid())) == 0
                    && "IDR".equals(remote.path("currency").asText("IDR"))
                    && remote.path("transaction_status").isTextual()) return;
        } catch (NumberFormatException ignored) {
            // A status with a malformed total cannot update the local order.
        }
        throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Rincian pembayaran Midtrans tidak sesuai dengan pesanan.");
    }

    private void applyStatus(SalesOrder order, JsonNode remote, boolean expired) {
        PaymentStatus previous = order.getPaymentStatus();
        String status = remote == null ? "" : remote.path("transaction_status").asText();
        String fraud = remote == null ? "" : remote.path("fraud_status").asText();
        boolean paid = ("settlement".equals(status) && !"deny".equals(fraud) && !"challenge".equals(fraud))
                || ("capture".equals(status) && "accept".equals(fraud));
        boolean cancelled = "cancel".equals(status) || "expire".equals(status);

        if (previous == PaymentStatus.PENDING) {
            if (paid) {
                order.setPaymentStatus(PaymentStatus.PAID);
                String method = remote.path("payment_type").asText();
                if (!method.isBlank() && method.length() <= 30) order.setPaymentMethod(method.replace('_', ' '));
            } else if (cancelled || (expired && (remote == null || "deny".equals(status)))) {
                releaseStock(order);
                order.setPaymentStatus(PaymentStatus.FAILED);
            } else if (REVERSED.contains(status)) {
                order.setPaymentStatus(PaymentStatus.REVIEW);
            }
        } else if (previous == PaymentStatus.PAID && (cancelled || REVERSED.contains(status) || "deny".equals(status))) {
            order.setPaymentStatus("refund".equals(status) ? PaymentStatus.REFUNDED : PaymentStatus.REVIEW);
        } else if (previous == PaymentStatus.FAILED && paid) {
            // An exceptional late capture needs review because the reservation was already released.
            order.setPaymentStatus(PaymentStatus.REVIEW);
        }
        if (order.getPaymentStatus() != PaymentStatus.PENDING) order.setSnapToken(null);
    }

    private void releaseStock(SalesOrder order) {
        for (SalesOrderDetail item : order.getItems().stream()
                .sorted(Comparator.comparing(SalesOrderDetail::getProductId, String.CASE_INSENSITIVE_ORDER)).toList()) {
            var product = products.findByIdForUpdate(item.getProductId()).orElseThrow();
            product.setStock(Math.addExact(product.getStock(), item.getQuantity()));
        }
    }

    private Checkout view(SalesOrder order) {
        var payment = midtrans.configured() && order.getPaymentStatus() == PaymentStatus.PENDING
                && order.getSnapToken() != null && order.getPaymentDeadline() != null
                && Instant.now().isBefore(order.getPaymentDeadline())
                ? midtrans.payment(order.getSnapToken()) : null;
        return new Checkout(order, payment);
    }
}
