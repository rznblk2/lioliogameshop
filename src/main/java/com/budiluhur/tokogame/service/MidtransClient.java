package com.budiluhur.tokogame.service;

import com.budiluhur.tokogame.exception.BusinessValidationException;
import com.budiluhur.tokogame.model.SalesOrder;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Map;

@Component
public class MidtransClient {
    private static final int EXPIRY_MINUTES = 60;
    private static final DateTimeFormatter MIDTRANS_TIME = DateTimeFormatter
            .ofPattern("uuuu-MM-dd HH:mm:ss xx").withZone(ZoneId.of("Asia/Jakarta"));

    public record SnapPayment(String token, String clientKey, String scriptUrl) {}
    public record Session(String token, Instant deadline) {}

    private final RestClient http;
    private final String snapApi;
    private final String statusApi;
    private final String scriptUrl;
    private final String serverKey;
    private final String clientKey;
    private final String signatureSecret;

    public MidtransClient(@Value("${midtrans.production}") boolean production,
            @Value("${midtrans.server-key}") String serverKey,
            @Value("${midtrans.client-key}") String clientKey,
            @Value("${midtrans.signature-secret}") String signatureSecret,
            @Value("${midtrans.snap-api:}") String snapApiOverride,
            @Value("${midtrans.status-api:}") String statusApiOverride) {
        this.serverKey = serverKey.trim();
        this.clientKey = clientKey.trim();
        this.signatureSecret = signatureSecret.trim();
        String domain = production ? ".midtrans.com" : ".sandbox.midtrans.com";
        this.snapApi = snapApiOverride.isBlank() ? "https://app" + domain : snapApiOverride;
        this.statusApi = statusApiOverride.isBlank() ? "https://api" + domain : statusApiOverride;
        this.scriptUrl = "https://app" + domain + "/snap/snap.js";
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(4000);
        factory.setReadTimeout(8000);
        this.http = RestClient.builder().requestFactory(factory)
                .defaultHeaders(headers -> {
                    if (!this.serverKey.isEmpty()) headers.setBasicAuth(this.serverKey, "");
                    headers.setAccept(java.util.List.of(MediaType.APPLICATION_JSON));
                }).build();
    }

    public boolean configured() {
        return !serverKey.isEmpty() && !clientKey.isEmpty();
    }

    public void requireConfiguration() {
        if (!configured()) throw new BusinessValidationException("Pembayaran online belum dikonfigurasi.");
    }

    public Session createSession(SalesOrder order) {
        var expiry = Map.of("unit", "minutes", "duration", EXPIRY_MINUTES);
        var body = Map.of(
                "transaction_details", Map.of("order_id", order.getProviderOrderId(), "gross_amount", order.getTotalPaid()),
                "customer_details", Map.of("email", order.getRecipientEmail(), "phone", order.getRecipientPhone()),
                "credit_card", Map.of("secure", true),
                "expiry", Map.of("start_time", MIDTRANS_TIME.format(Instant.now()), "unit", "minutes", "duration", EXPIRY_MINUTES),
                "page_expiry", expiry);
        try {
            JsonNode result = http.post().uri(snapApi + "/snap/v1/transactions")
                    .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(JsonNode.class);
            String token = result == null ? "" : result.path("token").asText();
            if (token.isBlank() || token.length() > 128) throw badGateway();
            return new Session(token, Instant.now().plusSeconds(EXPIRY_MINUTES * 60L));
        } catch (RestClientException ex) {
            throw badGateway();
        }
    }

    public JsonNode status(String orderId) {
        try {
            JsonNode result = http.get().uri(statusApi + "/v2/{id}/status", orderId).retrieve().body(JsonNode.class);
            if (result == null) throw badGateway();
            if ("404".equals(result.path("status_code").asText())) return null;
            return result;
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 404) return null;
            throw badGateway();
        } catch (RestClientException ex) {
            throw badGateway();
        }
    }

    public SnapPayment payment(String token) {
        return new SnapPayment(token, clientKey, scriptUrl);
    }

    public boolean validNotification(JsonNode body) {
        // Without the separate signature secret, corroborate every update via Get Status.
        if (signatureSecret.isEmpty()) return true;
        String signed = body.path("order_id").asText() + body.path("status_code").asText()
                + body.path("gross_amount").asText() + signatureSecret;
        try {
            byte[] digest = MessageDigest.getInstance("SHA-512").digest(signed.getBytes(StandardCharsets.UTF_8));
            byte[] signature = HexFormat.of().parseHex(body.path("signature_key").asText());
            return MessageDigest.isEqual(digest, signature);
        } catch (IllegalArgumentException ex) {
            return false;
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-512 tidak tersedia", ex);
        }
    }

    private ResponseStatusException badGateway() {
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Midtrans belum dapat memproses permintaan. Coba lagi.");
    }
}
