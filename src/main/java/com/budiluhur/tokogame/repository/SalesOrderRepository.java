package com.budiluhur.tokogame.repository;

import com.budiluhur.tokogame.model.SalesOrder;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.time.Instant;

@Repository
public interface SalesOrderRepository extends JpaRepository<SalesOrder, String> {
    List<SalesOrder> findAllByOrderBySaleDateDescReceiptNumberDesc();
    List<SalesOrder> findByCustomerIdOrderBySaleDateDescReceiptNumberDesc(String customerId);
    Optional<SalesOrder> findByCustomerIdAndCheckoutKey(String customerId, String checkoutKey);
    Optional<SalesOrder> findByProviderOrderId(String providerOrderId);
    List<SalesOrder> findTop25ByPaymentStatusAndPaymentDeadlineBeforeOrderByPaymentDeadlineAsc(
            SalesOrder.PaymentStatus status, Instant cutoff);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from SalesOrder s where s.receiptNumber = :receipt")
    Optional<SalesOrder> findForUpdate(String receipt);
}
