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
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class StaffOperationsService {

    private static final DateTimeFormatter LEGACY_PAYROLL_PERIOD = new java.time.format.DateTimeFormatterBuilder()
            .parseCaseInsensitive().appendPattern("MMMM uuuu").toFormatter(Locale.forLanguageTag("id-ID"));

    private final EmployeeRepository employeeRepository;
    private final PayrollRepository payrollRepository;
    private final OperationalExpenseRepository expenseRepository;
    private final CatalogService catalogService;
    private final SalesService salesService;
    private final PasswordEncoder passwordEncoder;
    private final AttendanceService attendance;

    public StaffOperationsService(
            EmployeeRepository employeeRepository,
            PayrollRepository payrollRepository,
            OperationalExpenseRepository expenseRepository,
            CatalogService catalogService,
            SalesService salesService, PasswordEncoder passwordEncoder, AttendanceService attendance) {
        this.employeeRepository = employeeRepository;
        this.payrollRepository = payrollRepository;
        this.expenseRepository = expenseRepository;
        this.catalogService = catalogService;
        this.salesService = salesService;
        this.passwordEncoder = passwordEncoder;
        this.attendance = attendance;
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
        String employeeId = request.getEmployeeId().trim();
        attendance.lockEmployee(employeeId);

        int allowance = request.getAllowance() == null ? 0 : request.getAllowance();
        int deduction = request.getDeduction() == null ? 0 : request.getDeduction();
        YearMonth month = parsePayrollMonth(request.getAttendanceMonth());
        String period = month == null ? request.getSalaryPeriod().trim() : month.toString();
        YearMonth periodMonth = month == null ? recognizePayrollPeriod(period) : month;
        List<String> matchingPeriods = periodMonth == null ? List.of(period)
                : List.of(periodMonth.toString(), periodMonth.format(LEGACY_PAYROLL_PERIOD));
        if (payrollRepository.existsByEmployeeIdAndSalaryPeriodIn(employeeId, matchingPeriods)) {
            throw new BusinessValidationException("Gaji karyawan untuk periode ini sudah tercatat.");
        }
        long totalAllowance = allowance;
        PayrollRecord pr = new PayrollRecord();
        if (month != null) {
            var recap = attendance.summarize(employeeId, month);
            if (recap.pendingDays() > 0) {
                throw new BusinessValidationException("Tinjau absensi terbuka atau lembur yang menunggu sebelum membuat draf.");
            }
            pr.setAttendanceMonth(period);
            pr.setFixedAllowance(allowance);
            pr.setAttendanceAllowance(recap.attendanceAmount());
            pr.setOvertimeAllowance(recap.overtimeAmount());
            totalAllowance += (long) recap.attendanceAmount() + recap.overtimeAmount();
        }
        long totalSalary = Math.max(0L, request.getBaseSalary() + totalAllowance - deduction);
        if (totalSalary > Integer.MAX_VALUE || totalAllowance > Integer.MAX_VALUE) {
            throw new BusinessValidationException("Nominal gaji melebihi batas penyimpanan.");
        }

        pr.setId(salesService.nextMonthlyCode(payrollRepository.findAll().stream().map(PayrollRecord::getId).toList(), "GAJ-"));
        pr.setPaymentDate(request.getPaymentDate() != null ? request.getPaymentDate() : LocalDate.now());
        pr.setSalaryPeriod(period);
        pr.setEmployeeId(employeeId);
        pr.setBaseSalary(request.getBaseSalary());
        pr.setAllowance((int) totalAllowance);
        pr.setDeduction(deduction);
        pr.setTotalSalary((int) totalSalary);
        pr.setPaymentMethod(request.getPaymentMethod().trim());
        String status = month != null ? "Diproses"
                : (request.getPaymentStatus() == null ? "Lunas" : request.getPaymentStatus().trim());
        if (!Set.of("Lunas", "Diproses").contains(status)) {
            throw new BusinessValidationException("Status pembayaran gaji tidak valid.");
        }
        pr.setPaymentStatus(status);
        pr.setNotes(request.getNotes());
        return payrollRepository.save(pr);
    }

    private YearMonth parsePayrollMonth(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            YearMonth month = YearMonth.parse(value);
            if (month.isAfter(YearMonth.now(AttendanceService.STORE_ZONE))) {
                throw new BusinessValidationException("Periode absensi belum dimulai.");
            }
            return month;
        } catch (DateTimeParseException ex) {
            throw new BusinessValidationException("Gunakan format bulan YYYY-MM.");
        }
    }

    private YearMonth recognizePayrollPeriod(String period) {
        var formatter = period.matches("[0-9]{4}-[0-9]{2}") ? DateTimeFormatter.ofPattern("uuuu-MM")
                : LEGACY_PAYROLL_PERIOD;
        try {
            return YearMonth.parse(period, formatter);
        } catch (DateTimeParseException ex) {
            return null;
        }
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public PayrollRecord markPayrollPaid(String id) {
        PayrollRecord payroll = payrollRepository.findForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Data gaji '" + id + "' tidak ditemukan."));
        if (!"Lunas".equals(payroll.getPaymentStatus())) {
            if (payroll.getAttendanceMonth() != null) {
                var month = YearMonth.parse(payroll.getAttendanceMonth());
                if (!month.isBefore(YearMonth.now(AttendanceService.STORE_ZONE))) {
                    throw new BusinessValidationException("Tunggu hingga bulan absensi selesai sebelum menandai lunas.");
                }
                attendance.lockEmployee(payroll.getEmployeeId());
                var recap = attendance.summarize(payroll.getEmployeeId(), month);
                if (recap.pendingDays() > 0 || !Integer.valueOf(recap.attendanceAmount()).equals(payroll.getAttendanceAllowance())
                        || !Integer.valueOf(recap.overtimeAmount()).equals(payroll.getOvertimeAllowance())) {
                    throw new BusinessValidationException("Rekap berubah atau belum selesai. Tinjau absensi dan buat ulang draf.");
                }
            }
            payroll.setPaymentDate(LocalDate.now(AttendanceService.STORE_ZONE));
            payroll.setPaymentStatus("Lunas");
        }
        return payroll;
    }

    @Transactional
    public void deletePayroll(String id) {
        PayrollRecord pr = payrollRepository.findForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Data gaji '" + id + "' tidak ditemukan."));
        if (pr.getAttendanceMonth() != null && "Lunas".equals(pr.getPaymentStatus())) {
            throw new BusinessValidationException("Gaji berbasis absensi yang sudah lunas tidak dapat dihapus.");
        }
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
