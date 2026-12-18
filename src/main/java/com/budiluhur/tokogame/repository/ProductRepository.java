package com.budiluhur.tokogame.repository;

import com.budiluhur.tokogame.model.Product;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProductRepository extends JpaRepository<Product, String> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Product p WHERE p.id = :id")
    Optional<Product> findByIdForUpdate(@Param("id") String id);

    @Query("SELECT p FROM Product p WHERE p.stock < 5 ORDER BY p.stock ASC, p.id ASC")
    List<Product> findLowStockProducts();

    @Query("SELECT COALESCE(SUM(d.quantity), 0) FROM SalesOrderDetail d WHERE d.productId = :productId AND d.salesOrder.paymentStatus = PAID")
    Long sumSoldQuantityByProductId(@Param("productId") String productId);

    boolean existsByCategoryIgnoreCase(String category);

    @Modifying
    @Query("update Product p set p.category = :name where lower(p.category) = lower(:oldName)")
    void renameCategory(String oldName, String name);
}
