package com.budiluhur.tokogame.repository;

import com.budiluhur.tokogame.model.ReturnClaim;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ReturnClaimRepository extends JpaRepository<ReturnClaim, String> {
    List<ReturnClaim> findAllByOrderByReturnDateDescIdDesc();
    List<ReturnClaim> findByStatusOrderByReturnDateDescIdDesc(String status);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<ReturnClaim> findByReceiptNumber(String receiptNumber);

    @Query("""
            select r from ReturnClaim r, SalesOrder s
            where r.receiptNumber = s.receiptNumber and s.customerId = :customerId
            order by r.returnDate desc, r.id desc
            """)
    List<ReturnClaim> findCustomerReturns(String customerId);

    @Query("""
            select count(r) from ReturnClaim r, SalesOrder s
            where r.receiptNumber = s.receiptNumber and s.customerId = :customerId and r.mediaPath = :mediaPath
            """)
    long countCustomerMedia(String customerId, String mediaPath);
}
