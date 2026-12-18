package com.budiluhur.tokogame.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "trx_penjualan")
public class SalesOrder {

    @Id
    @Column(name = "no_nota", length = 20, nullable = false)
    private String receiptNumber;

    @Column(name = "tanggal_jual", nullable = false)
    private LocalDate saleDate;

    @Column(name = "id_pelanggan", length = 10)
    private String customerId;

    @Column(name = "metode_bayar", length = 30)
    private String paymentMethod;

    public enum PaymentStatus { PENDING, PAID, FAILED, REFUNDED, REVIEW }

    @jakarta.persistence.Enumerated(jakarta.persistence.EnumType.STRING)
    @Column(name = "status_bayar", length = 16, nullable = false)
    private PaymentStatus paymentStatus = PaymentStatus.PAID;

    @JsonIgnore
    @Column(name = "midtrans_order_id", length = 50)
    private String providerOrderId;

    @JsonIgnore
    @Column(name = "snap_token", length = 128)
    private String snapToken;

    @JsonIgnore
    @Column(name = "batas_bayar")
    private Instant paymentDeadline;

    @JsonIgnore
    @Column(name = "checkout_key", length = 36)
    private String checkoutKey;

    @Column(name = "total_bayar", nullable = false)
    private Integer totalPaid;

    @Column(name = "kanal_transaksi", length = 15, nullable = false)
    private String channel;

    @Column(name = "id_kasir", length = 10)
    private String cashierId;

    @Column(name = "nama_penerima", length = 100)
    private String recipientName;

    @Column(name = "hp_penerima", length = 20)
    private String recipientPhone;

    @Column(name = "email_penerima", length = 100)
    private String recipientEmail;

    @Column(name = "alamat_penerima", columnDefinition = "TEXT")
    private String recipientAddress;

    @OneToMany(mappedBy = "salesOrder", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    private List<SalesOrderDetail> items = new ArrayList<>();

    public SalesOrder() {
    }

    public String getReceiptNumber() { return receiptNumber; }
    public void setReceiptNumber(String receiptNumber) { this.receiptNumber = receiptNumber; }
    public LocalDate getSaleDate() { return saleDate; }
    public void setSaleDate(LocalDate saleDate) { this.saleDate = saleDate; }
    public String getCustomerId() { return customerId; }
    public void setCustomerId(String customerId) { this.customerId = customerId; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public PaymentStatus getPaymentStatus() { return paymentStatus; }
    public void setPaymentStatus(PaymentStatus paymentStatus) { this.paymentStatus = paymentStatus; }
    public String getProviderOrderId() { return providerOrderId; }
    public void setProviderOrderId(String providerOrderId) { this.providerOrderId = providerOrderId; }
    public String getSnapToken() { return snapToken; }
    public void setSnapToken(String snapToken) { this.snapToken = snapToken; }
    public Instant getPaymentDeadline() { return paymentDeadline; }
    public void setPaymentDeadline(Instant paymentDeadline) { this.paymentDeadline = paymentDeadline; }
    public String getCheckoutKey() { return checkoutKey; }
    public void setCheckoutKey(String checkoutKey) { this.checkoutKey = checkoutKey; }
    public Integer getTotalPaid() { return totalPaid; }
    public void setTotalPaid(Integer totalPaid) { this.totalPaid = totalPaid; }
    public String getChannel() { return channel; }
    public void setChannel(String channel) { this.channel = channel; }
    public String getCashierId() { return cashierId; }
    public void setCashierId(String cashierId) { this.cashierId = cashierId; }
    public String getRecipientName() { return recipientName; }
    public void setRecipientName(String recipientName) { this.recipientName = recipientName; }
    public String getRecipientPhone() { return recipientPhone; }
    public void setRecipientPhone(String recipientPhone) { this.recipientPhone = recipientPhone; }
    public String getRecipientEmail() { return recipientEmail; }
    public void setRecipientEmail(String recipientEmail) { this.recipientEmail = recipientEmail; }
    public String getRecipientAddress() { return recipientAddress; }
    public void setRecipientAddress(String recipientAddress) { this.recipientAddress = recipientAddress; }

    @Column(name = "nomor_resi", length = 80)
    private String trackingNumber;

    @Column(name = "status_pengiriman", length = 40)
    private String shippingStatus = "Menunggu Dikirim";

    public String getTrackingNumber() { return trackingNumber; }
    public void setTrackingNumber(String trackingNumber) { this.trackingNumber = trackingNumber; }
    public String getShippingStatus() { return shippingStatus; }
    public void setShippingStatus(String shippingStatus) { this.shippingStatus = shippingStatus; }
    public List<SalesOrderDetail> getItems() { return items; }
    public void setItems(List<SalesOrderDetail> items) { this.items = items; }
}
