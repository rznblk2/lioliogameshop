package com.budiluhur.tokogame.repository;

import com.budiluhur.tokogame.model.PayrollRecord;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PayrollRepository extends JpaRepository<PayrollRecord, String> {
    List<PayrollRecord> findAllByOrderByPaymentDateDescIdDesc();
    List<PayrollRecord> findByEmployeeIdOrderByPaymentDateDescIdDesc(String employeeId);
    boolean existsByEmployeeIdAndSalaryPeriodIn(String employeeId, List<String> periods);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from PayrollRecord p where p.id = :id")
    Optional<PayrollRecord> findForUpdate(String id);
}
