package com.budiluhur.tokogame.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;

public class SalesOrderRequest {

    public static class OrderItemInput {
        @NotBlank(message = "ID produk wajib diisi")
        private String productId;

        @NotNull(message = "Jumlah beli wajib diisi")
        @Min(value = 1, message = "Jumlah beli minimal 1 unit")
        private Integer quantity;

        @Size(max = 40)
        private String color;

        public String getProductId() { return productId; }
        public void setProductId(String productId) { this.productId = productId; }
        public Integer getQuantity() { return quantity; }
        public void setQuantity(Integer quantity) { this.quantity = quantity; }
        public String getColor() { return color; }
        public void setColor(String color) { this.color = color; }
    }

    private LocalDate saleDate;
    private String customerId;
    @Size(max = 100)
    private String customerName;
    @Size(max = 20)
    private String customerPhone;
    @Email(message = "Format email penerima tidak valid")
    @Size(max = 100)
    private String customerEmail;
    @Size(max = 1000)
    private String customerAddress;

    private String paymentMethod;

    private String channel = "POS";

    @Valid
    @NotEmpty(message = "Daftar produk pada transaksi tidak boleh kosong")
    private List<@NotNull OrderItemInput> items;

    public LocalDate getSaleDate() { return saleDate; }
    public void setSaleDate(LocalDate saleDate) { this.saleDate = saleDate; }
    public String getCustomerId() { return customerId; }
    public void setCustomerId(String customerId) { this.customerId = customerId; }
    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }
    public String getCustomerPhone() { return customerPhone; }
    public void setCustomerPhone(String customerPhone) { this.customerPhone = customerPhone; }
    public String getCustomerEmail() { return customerEmail; }
    public void setCustomerEmail(String customerEmail) { this.customerEmail = customerEmail; }
    public String getCustomerAddress() { return customerAddress; }
    public void setCustomerAddress(String customerAddress) { this.customerAddress = customerAddress; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public String getChannel() { return channel; }
    public void setChannel(String channel) { this.channel = channel; }
    public List<OrderItemInput> getItems() { return items; }
    public void setItems(List<OrderItemInput> items) { this.items = items; }
}
