package com.budiluhur.tokogame.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;
import java.util.List;

public class ProductRequest {
    @Size(max = 10)
    private String id;

    @NotBlank(message = "Nama produk wajib diisi")
    @Size(max = 100)
    private String name;

    @NotBlank(message = "Kategori produk wajib dipilih")
    private String category;

    @NotBlank(message = "Platform produk wajib dipilih")
    @Size(max = 30)
    private String platform;

    @NotBlank(message = "Kondisi produk wajib dipilih")
    @Size(max = 20)
    private String conditionStatus;

    @NotNull(message = "Harga jual wajib diisi")
    @Min(value = 1000, message = "Harga jual minimal Rp 1.000")
    private Integer sellingPrice;

    @NotNull(message = "Harga beli wajib diisi")
    @Min(value = 500, message = "Harga beli minimal Rp 500")
    private Integer purchasePrice;

    @NotNull(message = "Stok fisik wajib diisi")
    @Min(value = 0, message = "Stok tidak boleh bernilai negatif")
    private Integer stock;

    private String description;
    @Size(max = 12)
    private List<@NotBlank @Size(max = 40) @Pattern(regexp = "[^,\\r\\n]+") String> colors;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getPlatform() { return platform; }
    public void setPlatform(String platform) { this.platform = platform; }
    public String getConditionStatus() { return conditionStatus; }
    public void setConditionStatus(String conditionStatus) { this.conditionStatus = conditionStatus; }
    public Integer getSellingPrice() { return sellingPrice; }
    public void setSellingPrice(Integer sellingPrice) { this.sellingPrice = sellingPrice; }
    public Integer getPurchasePrice() { return purchasePrice; }
    public void setPurchasePrice(Integer purchasePrice) { this.purchasePrice = purchasePrice; }
    public Integer getStock() { return stock; }
    public void setStock(Integer stock) { this.stock = stock; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public List<String> getColors() { return colors; }
    public void setColors(List<String> colors) { this.colors = colors; }
}
