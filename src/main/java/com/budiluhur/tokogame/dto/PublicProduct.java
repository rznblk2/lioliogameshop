package com.budiluhur.tokogame.dto;

import com.budiluhur.tokogame.model.Product;
import java.util.List;

public record PublicProduct(
        String id, String name, String category, String platform, String conditionStatus,
        Integer sellingPrice, Integer stock, String description, String imageUrl, Long soldCount, List<String> colors) {

    public PublicProduct(Product product) {
        this(product.getId(), product.getName(), product.getCategory(), product.getPlatform(),
                product.getConditionStatus(), product.getSellingPrice(), product.getStock(),
                product.getDescription(), product.getImageUrl(), product.getSoldCount(), product.getColors());
    }
}
