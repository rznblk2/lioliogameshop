package com.budiluhur.tokogame.repository;

import com.budiluhur.tokogame.model.PayrollRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface PayrollRepository extends JpaRepository<PayrollRecord, String> {
    List<PayrollRecord> findAllByOrderByPaymentDateDescIdDesc();
    List<PayrollRecord> findByEmployeeIdOrderByPaymentDateDescIdDesc(String employeeId);
    boolean existsByEmployeeIdAndSalaryPeriodIn(String employeeId, List<String> periods);
}
