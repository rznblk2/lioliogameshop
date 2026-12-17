package com.budiluhur.tokogame.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.List;

public class PurchaseOrderRequest {

    public static class PurchaseItemInput {
        @NotBlank(message = "ID produk wajib diisi")
        private String productId;

        @NotNull(message = "Jumlah masuk wajib diisi")
        @Min(value = 1, message = "Jumlah masuk minimal 1 unit")
        private Integer quantityIn;

        @NotNull(message = "Harga beli satuan wajib diisi")
        @Min(value = 500, message = "Harga beli satuan minimal Rp 500")
        private Integer unitPurchasePrice;

        public String getProductId() { return productId; }
        public void setProductId(String productId) { this.productId = productId; }
        public Integer getQuantityIn() { return quantityIn; }
        public void setQuantityIn(Integer quantityIn) { this.quantityIn = quantityIn; }
        public Integer getUnitPurchasePrice() { return unitPurchasePrice; }
        public void setUnitPurchasePrice(Integer unitPurchasePrice) { this.unitPurchasePrice = unitPurchasePrice; }
    }

    private LocalDate purchaseDate;

    @NotBlank(message = "Supplier wajib dipilih")
    private String supplierId;

    @Valid
    @NotEmpty(message = "Daftar item pembelian stok tidak boleh kosong")
    private List<@NotNull PurchaseItemInput> items;

    public LocalDate getPurchaseDate() { return purchaseDate; }
    public void setPurchaseDate(LocalDate purchaseDate) { this.purchaseDate = purchaseDate; }
    public String getSupplierId() { return supplierId; }
    public void setSupplierId(String supplierId) { this.supplierId = supplierId; }
    public List<PurchaseItemInput> getItems() { return items; }
    public void setItems(List<PurchaseItemInput> items) { this.items = items; }
}
