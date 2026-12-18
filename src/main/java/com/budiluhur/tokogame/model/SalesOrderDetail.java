package com.budiluhur.tokogame.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "trx_detail_penjualan")
public class SalesOrderDetail {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id_detail_jual")
    private Integer id;

    @JsonIgnore
    @ManyToOne
    @JoinColumn(name = "no_nota", nullable = false)
    private SalesOrder salesOrder;

    @Column(name = "id_produk", length = 10, nullable = false)
    private String productId;

    @Column(name = "warna", length = 40)
    private String color;

    @Column(name = "qty", nullable = false)
    private Integer quantity;

    @Column(name = "harga_jual", nullable = false)
    private Integer sellingPrice;

    @JsonIgnore
    @Column(name = "harga_beli_satuan")
    private Integer unitCost;

    @Column(name = "subtotal", nullable = false)
    private Integer subtotal;

    public SalesOrderDetail() {
    }

    public Integer getId() { return id; }
    public void setId(Integer id) { this.id = id; }
    public SalesOrder getSalesOrder() { return salesOrder; }
    public void setSalesOrder(SalesOrder salesOrder) { this.salesOrder = salesOrder; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public String getColor() { return color; }
    public void setColor(String color) { this.color = color; }
    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }
    public Integer getSellingPrice() { return sellingPrice; }
    public void setSellingPrice(Integer sellingPrice) { this.sellingPrice = sellingPrice; }
    public void setUnitCost(Integer unitCost) { this.unitCost = unitCost; }
    public Integer getSubtotal() { return subtotal; }
    public void setSubtotal(Integer subtotal) { this.subtotal = subtotal; }
}
