package com.budiluhur.tokogame.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import java.util.List;

@Entity
@Table(name = "master_produk")
public class Product {

    @Id
    @Column(name = "id_produk", length = 10, nullable = false)
    private String id;

    @Column(name = "nama_produk", length = 100, nullable = false)
    private String name;

    @Column(name = "kategori", length = 30)
    private String category;

    @Column(name = "platform", length = 30)
    private String platform;

    @Column(name = "kondisi", length = 20)
    private String conditionStatus;

    @Column(name = "harga_jual", nullable = false)
    private Integer sellingPrice;

    @Column(name = "harga_beli", nullable = false)
    private Integer purchasePrice;

    @Column(name = "stok", nullable = false)
    private Integer stock;

    @Column(name = "deskripsi", columnDefinition = "TEXT")
    private String description;

    @Column(name = "image_url", length = 255)
    private String imageUrl;

    @Column(name = "opsi_warna", length = 600)
    private String colorOptions;

    @Transient
    private Long soldCount = 0L;

    public Product() {
    }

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
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public List<String> getColors() {
        return colorOptions == null || colorOptions.isBlank() ? List.of() : List.of(colorOptions.split(","));
    }
    public void setColors(List<String> colors) { this.colorOptions = String.join(",", colors); }
    public Long getSoldCount() { return soldCount; }
    public void setSoldCount(Long soldCount) { this.soldCount = soldCount; }
}
