package com.budiluhur.tokogame.service;

import com.budiluhur.tokogame.dto.EmployeeRequest;
import com.budiluhur.tokogame.dto.OperationalExpenseRequest;
import com.budiluhur.tokogame.dto.PayrollRequest;
import com.budiluhur.tokogame.exception.BusinessValidationException;
import com.budiluhur.tokogame.exception.ResourceNotFoundException;
import com.budiluhur.tokogame.model.Employee;
import com.budiluhur.tokogame.model.OperationalExpense;
import com.budiluhur.tokogame.model.PayrollRecord;
import com.budiluhur.tokogame.repository.EmployeeRepository;
import com.budiluhur.tokogame.repository.OperationalExpenseRepository;
import com.budiluhur.tokogame.repository.PayrollRepository;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class StaffOperationsService {

    private final EmployeeRepository employeeRepository;
    private final PayrollRepository payrollRepository;
    private final OperationalExpenseRepository expenseRepository;
    private final CatalogService catalogService;
    private final SalesService salesService;
    private final PasswordEncoder passwordEncoder;

    public StaffOperationsService(
            EmployeeRepository employeeRepository,
            PayrollRepository payrollRepository,
            OperationalExpenseRepository expenseRepository,
            CatalogService catalogService,
            SalesService salesService, PasswordEncoder passwordEncoder) {
        this.employeeRepository = employeeRepository;
        this.payrollRepository = payrollRepository;
        this.expenseRepository = expenseRepository;
        this.catalogService = catalogService;
        this.salesService = salesService;
        this.passwordEncoder = passwordEncoder;
    }

    public List<Employee> getEmployees(String keyword) {
        List<Employee> all = employeeRepository.findAll(Sort.by(Sort.Direction.ASC, "id"));
        if (keyword == null || keyword.isBlank()) {
            return all;
        }
        String kw = keyword.trim().toLowerCase(Locale.ROOT);
        return all.stream()
                .filter(e -> e.getId().toLowerCase(Locale.ROOT).contains(kw)
                        || e.getUsername().toLowerCase(Locale.ROOT).contains(kw)
                        || e.getName().toLowerCase(Locale.ROOT).contains(kw)
                        || e.getRole().toLowerCase(Locale.ROOT).contains(kw)
                        || e.getPositionTitle().toLowerCase(Locale.ROOT).contains(kw))
                .toList();
    }

    @Transactional
    public Employee saveEmployee(String editId, EmployeeRequest request) {
        String role = request.getRole().trim();
        String status = request.getWorkStatus() == null ? "Aktif" : request.getWorkStatus().trim();
        if (!Set.of("Admin", "Karyawan").contains(role) || !Set.of("Aktif", "Nonaktif").contains(status)) {
            throw new BusinessValidationException("Role atau status kerja tidak valid.");
        }
        if ("KRY-001".equalsIgnoreCase(editId) && (!"Admin".equals(role) || !"Aktif".equals(status))) {
            throw new BusinessValidationException("Admin utama harus tetap aktif dengan peran Admin.");
        }
        Employee emp;
        if (editId == null || editId.isBlank()) {
            emp = new Employee();
            emp.setId(catalogService.generateNextId(employeeRepository.findAll().stream().map(Employee::getId).toList(), "KRY-"));
            if (request.getPassword() == null || request.getPassword().isBlank()) {
                throw new BusinessValidationException("Kata sandi wajib diisi untuk akun staf baru.");
            }
            emp.setPassword(passwordEncoder.encode(request.getPassword()));
        } else {
            emp = employeeRepository.findById(editId)
                    .orElseThrow(() -> new ResourceNotFoundException("Karyawan '" + editId + "' tidak ditemukan."));
            if (request.getPassword() != null && !request.getPassword().isBlank()) {
                emp.setPassword(passwordEncoder.encode(request.getPassword()));
            }
        }
        emp.setUsername(request.getUsername().trim());
        emp.setName(request.getName().trim());
        emp.setRole(role);
        emp.setPositionTitle(request.getPositionTitle().trim());
        emp.setPhone(request.getPhone());
        emp.setBaseSalary(request.getBaseSalary());
        emp.setWorkStatus(status);
        return employeeRepository.save(emp);
    }

    public void deleteEmployee(String id) {
        if ("KRY-001".equalsIgnoreCase(id)) {
            throw new BusinessValidationException("Akun Admin Utama tidak dapat dihapus.");
        }
        Employee emp = employeeRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Karyawan '" + id + "' tidak ditemukan."));
        employeeRepository.delete(emp);
    }

    public List<PayrollRecord> getPayrolls() {
        return payrollRepository.findAllByOrderByPaymentDateDescIdDesc();
    }

    @Transactional
    public PayrollRecord createPayroll(PayrollRequest request) {
        employeeRepository.findById(request.getEmployeeId())
                .orElseThrow(() -> new ResourceNotFoundException("Karyawan '" + request.getEmployeeId() + "' tidak ditemukan."));

        int allowance = request.getAllowance() == null ? 0 : request.getAllowance();
        int deduction = request.getDeduction() == null ? 0 : request.getDeduction();
        long totalSalary = Math.max(0L, (long) request.getBaseSalary() + allowance - deduction);
        if (totalSalary > Integer.MAX_VALUE) {
            throw new BusinessValidationException("Nominal gaji melebihi batas penyimpanan.");
        }

        PayrollRecord pr = new PayrollRecord();
        pr.setId(salesService.nextMonthlyCode(payrollRepository.findAll().stream().map(PayrollRecord::getId).toList(), "GAJ-"));
        pr.setPaymentDate(request.getPaymentDate() != null ? request.getPaymentDate() : LocalDate.now());
        pr.setSalaryPeriod(request.getSalaryPeriod().trim());
        pr.setEmployeeId(request.getEmployeeId().trim());
        pr.setBaseSalary(request.getBaseSalary());
        pr.setAllowance(allowance);
        pr.setDeduction(deduction);
        pr.setTotalSalary((int) totalSalary);
        pr.setPaymentMethod(request.getPaymentMethod().trim());
        String status = request.getPaymentStatus() == null ? "Lunas" : request.getPaymentStatus().trim();
        if (!Set.of("Lunas", "Diproses").contains(status)) {
            throw new BusinessValidationException("Status pembayaran gaji tidak valid.");
        }
        pr.setPaymentStatus(status);
        pr.setNotes(request.getNotes());
        return payrollRepository.save(pr);
    }

    @Transactional
    public PayrollRecord markPayrollPaid(String id) {
        PayrollRecord payroll = payrollRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Data gaji '" + id + "' tidak ditemukan."));
        if (!"Lunas".equals(payroll.getPaymentStatus())) {
            payroll.setPaymentDate(LocalDate.now());
            payroll.setPaymentStatus("Lunas");
        }
        return payroll;
    }

    public void deletePayroll(String id) {
        PayrollRecord pr = payrollRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Data gaji '" + id + "' tidak ditemukan."));
        payrollRepository.delete(pr);
    }

    public List<OperationalExpense> getExpenses() {
        return expenseRepository.findAllByOrderByExpenseDateDescIdDesc();
    }

    @Transactional
    public OperationalExpense createExpense(OperationalExpenseRequest request, String employeeId) {
        OperationalExpense exp = new OperationalExpense();
        exp.setId(salesService.nextMonthlyCode(expenseRepository.findAll().stream().map(OperationalExpense::getId).toList(), "OPS-"));
        exp.setExpenseDate(request.getExpenseDate() != null ? request.getExpenseDate() : LocalDate.now());
        exp.setCategory(request.getCategory().trim());
        exp.setDescription(request.getDescription().trim());
        exp.setAmount(request.getAmount());
        exp.setPaymentMethod(request.getPaymentMethod().trim());
        exp.setEmployeeId(employeeId);
        exp.setNotes(request.getNotes());
        return expenseRepository.save(exp);
    }

    public void deleteExpense(String id) {
        OperationalExpense exp = expenseRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Biaya operasional '" + id + "' tidak ditemukan."));
        expenseRepository.delete(exp);
    }
}
