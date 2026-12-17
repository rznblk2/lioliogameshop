package com.budiluhur.tokogame.repository;

import com.budiluhur.tokogame.model.SalesOrder;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface SalesOrderRepository extends JpaRepository<SalesOrder, String> {
    List<SalesOrder> findAllByOrderBySaleDateDescReceiptNumberDesc();
    List<SalesOrder> findByCustomerIdOrderBySaleDateDescReceiptNumberDesc(String customerId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from SalesOrder s where s.receiptNumber = :receipt")
    Optional<SalesOrder> findForUpdate(String receipt);
}
